# Integration Guide: Choosing Your Pattern

This guide helps you decide how to integrate `smartsheet-integrator` into your application.

## Decision Tree

```
Do you need persistent token storage?
├── No -> Use MemoryTokenStore (env-file recipe)
└── Yes
    ├── Already on Firebase/GCP? -> Firestore recipe
    ├── Already on Supabase? -> Supabase recipe
    ├── Have Postgres infrastructure? -> Postgres recipe
    └── Single-server / embedded? -> SQLite recipe
```

## Core Library Usage

All patterns share the same core API:

```js
import {
  signState, verifyState, authorizeUrl,
  exchangeCode, refreshToken,
  getSheet, updateRows, listItems,
} from 'smartsheet-integrator';
```

### OAuth Flow

1. Generate signed state before redirecting to Smartsheet:
   ```js
   const state = signState(process.env.SMARTSHEET_STATE_SECRET);
   ```

2. Build the authorization URL and redirect the user:
   ```js
   const url = authorizeUrl({
     clientId: process.env.SMARTSHEET_CLIENT_ID,
     redirectUri: process.env.SMARTSHEET_REDIRECT_URI,
     state,
   });
   res.redirect(url);
   ```

3. Verify state and exchange the code in your callback handler:
   ```js
   verifyState(req.query.state, process.env.SMARTSHEET_STATE_SECRET);
   const tokens = await exchangeCode({
     code: req.query.code,
     clientId: process.env.SMARTSHEET_CLIENT_ID,
     clientSecret: process.env.SMARTSHEET_CLIENT_SECRET,
     redirectUri: process.env.SMARTSHEET_REDIRECT_URI,
   });
   await store.set(userId, tokens);
   ```

4. Refresh expired tokens before API calls:
   ```js
   if (Date.now() >= tokens.expiresAt) {
     tokens = await refreshToken({
       refreshToken: tokens.refreshToken,
       clientId: process.env.SMARTSHEET_CLIENT_ID,
       clientSecret: process.env.SMARTSHEET_CLIENT_SECRET,
     });
     await store.set(userId, tokens);
   }
   ```

### Token Store Interface

Extend `TokenStore` for your storage backend:

```js
import { TokenStore } from 'smartsheet-integrator';

class MyTokenStore extends TokenStore {
  async get(userId) { /* return tokens or null */ }
  async set(userId, tokens) { /* persist tokens */ }
  async delete(userId) { /* remove tokens */ }
}
```

See each recipe's source for concrete implementations.

## Security Checklist

- [ ] `SMARTSHEET_STATE_SECRET` is a cryptographically random string (>= 32 bytes).
- [ ] State is verified with `verifyState()` before every token exchange.
- [ ] Tokens are never logged, returned in error responses, or exposed to clients.
- [ ] Concurrent token refreshes for the same user are serialized or handle rotation races.
- [ ] All sheet, folder, and workspace IDs pass through `assertSmartsheetId()` before URL interpolation.
- [ ] Row payloads are validated with `validateRows()` before sending to the API.

## Common Pitfalls

| Symptom | Cause | Fix |
|---------|-------|-----|
| "State verification failed" | Secret mismatch or state > 10 min old | Use the same secret for sign and verify; restart the flow |
| "invalid_grant" on exchange | Code expired or already used | Authorization codes are single-use; re-authorize |
| 401 on API call after refresh | Refresh token rotated but not persisted | Always call `store.set()` after `refreshToken()` |
| "rows exceeds maximum of 500" | Batch too large | Split into chunks <= 500 rows |
| "ID must be a numeric string" | Non-numeric ID passed to API | Validate input; Smartsheet IDs are always numeric strings |
