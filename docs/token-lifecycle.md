# Token Lifecycle: Storage, Expiration & Refresh Policy

This document defines how Smartsheet OAuth tokens are stored, when they expire, and how refresh works across all recipes.

## Smartsheet Token Behavior

Smartsheet issues two tokens during OAuth:

| Token | Lifetime | Notes |
|-------|----------|-------|
| Access Token | ~7 days (varies) | Used for API calls. Expires silently. |
| Refresh Token | Indefinite (until revoked) | Used to obtain new access tokens. Rotated on each refresh. |

Smartsheet rotates the refresh token on every use. Always persist the new refresh token returned by `refreshToken()`, because the old one becomes invalid immediately.

## Expiration Detection

All recipes check expiration before API calls:

```js
if (Date.now() >= tokens.expiresAt) {
  tokens = await refreshToken({ ... });
  await store.set(userId, tokens);
}
```

`expiresAt` is computed at exchange time as `Date.now() + (expires_in * 1000)`. Because this is a client-side estimate, the server may reject tokens slightly before this timestamp.

## Storage Per Recipe

| Recipe | Storage | Concurrency & Write Behavior |
|--------|---------|------------------------------|
| `env-file` | In-memory `Map` (lost on restart) | Single-process only. |
| `sqlite` | `tokens.db` with WAL mode | Atomic upsert via `ON CONFLICT DO UPDATE`. Writes serialize in SQLite. |
| `postgres` | `smartsheet_tokens` table via `pg.Pool` | Atomic upsert via `ON CONFLICT (user_id) DO UPDATE`. |
| `firebase` | `smartsheet_tokens` Firestore collection | One document per user; `doc.set()` overwrites atomically. |
| `supabase` | `smartsheet_tokens` table via Supabase JS client | `.upsert()` maps to Postgres `ON CONFLICT DO UPDATE`. |

### SQLite notes

Checkpoint WAL files (`-wal`, `-shm`) before copying `tokens.db` for backup. Note that `ON CONFLICT DO UPDATE` makes the database write atomic, but two concurrent requests in the same process can still read the same expired token and race on `refreshToken()`. Deduplicate in-flight refreshes per `userId` in memory if your server handles concurrent requests for the same user.

### Postgres notes

To serialize concurrent refreshes across instances, lock the user's row with `SELECT ... FOR UPDATE` on a dedicated `pg` client, check whether another instance already refreshed it, call `refreshToken()` if still expired, and update using that same `client` before `COMMIT`:

```js
const client = await pool.connect();
try {
  await client.query('BEGIN');
  const { rows } = await client.query(
    'SELECT access_token, refresh_token, expires_at FROM smartsheet_tokens WHERE user_id = $1 FOR UPDATE',
    [userId]
  );
  let tokens = {
    accessToken: rows[0].access_token,
    refreshToken: rows[0].refresh_token,
    expiresAt: Number(rows[0].expires_at),
  };

  if (Date.now() >= tokens.expiresAt) {
    tokens = await refreshToken({
      refreshToken: tokens.refreshToken,
      clientId,
      clientSecret,
    });
    await client.query(
      `UPDATE smartsheet_tokens
       SET access_token = $2, refresh_token = $3, expires_at = $4, updated_at = NOW()
       WHERE user_id = $1`,
      [userId, tokens.accessToken, tokens.refreshToken, tokens.expiresAt]
    );
  }
  await client.query('COMMIT');
} catch (err) {
  await client.query('ROLLBACK');
  throw err;
} finally {
  client.release();
}
```

### Firebase notes

Restrict Firestore security rules on `smartsheet_tokens` to service accounts or authenticated server contexts only. Do not call `refreshToken()` inside `db.runTransaction()`, because Firestore retries transactions on contention and Smartsheet refresh tokens are single-use. Instead, use the catch-and-reread pattern under Multi-Instance Safety below.

### Supabase notes

Enable Row Level Security and restrict access to `service_role`:

```sql
ALTER TABLE smartsheet_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_only" ON smartsheet_tokens
  FOR ALL USING (auth.role() = 'service_role');
```

Store `SMARTSHEET_CLIENT_SECRET` in Supabase Secrets or Vault, not in code.

## Refresh Token Rotation

Smartsheet returns a new refresh token with every token response and invalidates the old one immediately. Failing to persist the new refresh token breaks the next refresh and forces the user to re-authorize.

## Multi-Instance Safety

When running multiple server instances behind a load balancer:

1. Do not use `MemoryTokenStore`, because tokens are not shared across instances.
2. Use a shared store (Postgres, Firestore, or Supabase).
3. Handle concurrent refresh races: if two instances detect expiration at the same time, one succeeds and the other fails because the refresh token was already consumed. Re-read from the store on refresh failure:
   ```js
   try {
     tokens = await refreshToken({ ... });
     await store.set(userId, tokens);
   } catch (err) {
     tokens = await store.get(userId);
     if (!tokens || Date.now() >= tokens.expiresAt) {
       throw new Error('Token refresh failed across instances');
     }
   }
   ```

## Token Deletion

Call `store.delete(userId)` when:

- A user revokes access from Smartsheet account settings.
- Your app receives a webhook indicating token revocation.
- A user logs out and you want to force re-authorization.
- A cleanup job removes abandoned sessions (for example, tokens not refreshed in 90 days).
