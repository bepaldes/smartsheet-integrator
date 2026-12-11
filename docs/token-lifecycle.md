# Token Lifecycle — Storage, Expiration & Refresh Policy

This document defines how Smartsheet OAuth tokens are stored, when they expire, and how refresh works across all recipes.

## Smartsheet Token Behavior

Smartsheet issues two tokens during OAuth:

| Token | Lifetime | Notes |
|-------|----------|-------|
| Access Token | ~7 days (varies) | Used for API calls. Expires silently. |
| Refresh Token | Indefinite (until revoked) | Used to obtain new access tokens. Rotated on each refresh. |

> **Important:** Smartsheet rotates the refresh token on every use. Always persist the new refresh token returned by `refreshToken()` — the old one becomes invalid immediately.

## Expiration Detection

All recipes check expiration before API calls:

```js
if (Date.now() >= tokens.expiresAt) {
  tokens = await refreshToken({ ... });
  await store.set(userId, tokens); // persist rotated refresh token
}
```

The `expiresAt` field is computed at exchange time: `Date.now() + (expires_in * 1000)`. This is a client-side estimate; the server may reject tokens slightly before this timestamp.

## Storage Per Recipe

### env-file (MemoryTokenStore)

- **Where:** In-memory `Map`. Lost on process restart.
- **Schema:** None.
- **Concurrency:** Single-process only. No locking needed.
- **Refresh safety:** Safe for single-user demos. Not safe for multi-instance deployments.
- **When tokens are lost:** Every restart requires re-authorization.

### sqlite (SqliteTokenStore)

- **Where:** `tokens.db` SQLite file in the recipe directory.
- **Schema:**
  ```sql
  CREATE TABLE smartsheet_tokens (
    user_id TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
  );
  ```
- **Concurrency:** WAL journal mode allows concurrent reads. Writes are serialized by SQLite.
- **Refresh safety:** UPSERT (`ON CONFLICT DO UPDATE`) ensures atomic token replacement. No race condition on concurrent refresh.
- **Backup:** Copy `tokens.db` file. WAL files (`-wal`, `-shm`) should be checkpointed first.

### postgres (PostgresTokenStore)

- **Where:** `smartsheet_tokens` table in your Postgres database.
- **Schema:**
  ```sql
  CREATE TABLE smartsheet_tokens (
    user_id TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    expires_at BIGINT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ```
- **Concurrency:** Connection pool (`pg.Pool`). Parameterized queries prevent injection.
- **Refresh safety:** `ON CONFLICT (user_id) DO UPDATE` provides atomic upsert. For stricter guarantees, wrap refresh + set in a transaction:
  ```js
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const newTokens = await refreshToken({ ... });
    await store.set(userId, newTokens); // uses same pool, runs inside transaction
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  ```
- **Cleanup:** Add a periodic job to delete rows where `expires_at` is far past and no refresh has occurred (indicates abandoned sessions).

### firebase (FirestoreTokenStore)

- **Where:** `smartsheet_tokens` collection in Firestore. One document per user.
- **Document shape:**
  ```json
  {
    "accessToken": "...",
    "refreshToken": "...",
    "expiresAt": 1702400000000,
    "updatedAt": "<server timestamp>"
  }
  ```
- **Concurrency:** Firestore provides optimistic concurrency. Concurrent writes to the same document are serialized server-side.
- **Refresh safety:** `doc.set()` overwrites atomically. For stronger guarantees, use a Firestore transaction:
  ```js
  await db.runTransaction(async (tx) => {
    const doc = tx.get(collection.doc(userId));
    // read, refresh, write inside transaction
    tx.set(collection.doc(userId), newTokens);
  });
  ```
- **Security rules:** Restrict read/write to authenticated users or service accounts only.

### supabase (SupabaseTokenStore)

- **Where:** `smartsheet_tokens` table via Supabase JS client.
- **Schema:** Same as Postgres recipe above.
- **Concurrency:** Supabase client handles connection pooling internally.
- **Refresh safety:** `.upsert()` maps to Postgres `ON CONFLICT DO UPDATE`. Atomic.
- **Row Level Security:** Enable RLS and restrict access:
  ```sql
  ALTER TABLE smartsheet_tokens ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "service_only" ON smartsheet_tokens
    FOR ALL USING (auth.role() = 'service_role');
  ```
- **Secrets:** Store `SMARTSHEET_CLIENT_SECRET` in Supabase Vault, not in code.

## Refresh Token Rotation

Smartsheet returns a **new refresh token** with every token response. The old refresh token is invalidated immediately. All recipes handle this by calling `store.set()` after every `refreshToken()` call.

Failure to persist the new refresh token causes a cascade: next API call fails → refresh with stale token fails → user must re-authorize.

## Multi-Instance Safety

When running multiple server instances behind a load balancer:

1. **Never use MemoryTokenStore.** Tokens won't be shared across instances.
2. **Use a shared store** (Postgres, Firestore, Supabase).
3. **Race condition:** Two instances may simultaneously detect expiration and both call `refreshToken()`. Only one will succeed (the other gets an error because the refresh token was already consumed). Handle this gracefully:
   ```js
   try {
     tokens = await refreshToken({ ... });
     await store.set(userId, tokens);
   } catch (err) {
     // Another instance already refreshed. Re-read from store.
     tokens = await store.get(userId);
     if (!tokens || Date.now() >= tokens.expiresAt) {
       throw new Error('Token refresh failed across instances');
     }
   }
   ```

## Token Deletion

Call `store.delete(userId)` when:
- A user revokes access from Smartsheet's account settings.
- Your app receives a webhook indicating token revocation.
- A user logs out and you want to force re-authorization.
- Periodic cleanup of abandoned sessions (e.g., tokens not refreshed in 90 days).