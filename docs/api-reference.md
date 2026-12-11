# API Reference — smartsheet-integrator

All exports from the `smartsheet-integrator` package.

---

## OAuth Lifecycle

### `signState(secret)`

Generate an HMAC-SHA256 signed state parameter for OAuth authorization requests.

- **Parameters:**
  - `secret` (`string`) — HMAC signing secret.
- **Returns:** `string` — Signed state in format `<timestamp>:<nonce>:<mac>`.
- **Example:**
  ```js
  const state = signState(process.env.SMARTSHEET_STATE_SECRET);
  ```

### `verifyState(state, secret)`

Verify a signed state parameter using timing-safe MAC comparison. Rejects states older than 10 minutes.

- **Parameters:**
  - `state` (`string`) — State string to verify.
  - `secret` (`string`) — HMAC signing secret (must match `signState`).
- **Returns:** `{ timestamp: number, nonce: string }` — Parsed state on success.
- **Throws:** `Error` on invalid format, expired state, or MAC mismatch.
- **Example:**
  ```js
  const { timestamp, nonce } = verifyState(req.query.state, process.env.SMARTSHEET_STATE_SECRET);
  ```

### `authorizeUrl(opts)`

Build the Smartsheet authorization URL.

- **Parameters:**
  - `opts.clientId` (`string`) — Smartsheet app client ID.
  - `opts.redirectUri` (`string`) — Registered redirect URI.
  - `opts.state` (`string`) — Pre-signed state from `signState()`.
  - `opts.scopes` (`string[]`, optional) — OAuth scopes. Defaults to none (Smartsheet uses app-configured scopes).
- **Returns:** `string` — Fully-formed authorization URL.
- **Example:**
  ```js
  const url = authorizeUrl({
    clientId: process.env.SMARTSHEET_CLIENT_ID,
    redirectUri: process.env.SMARTSHEET_REDIRECT_URI,
    state,
  });
  ```

### `exchangeCode(opts)`

Exchange an authorization code for access and refresh tokens. Implements dual fallback (direct secret → SHA256 hash).

- **Parameters:**
  - `opts.code` (`string`) — Authorization code from callback.
  - `opts.clientId` (`string`)
  - `opts.clientSecret` (`string`)
  - `opts.redirectUri` (`string`)
- **Returns:** `Promise<{ accessToken: string, refreshToken: string, expiresAt: number }>`
- **Throws:** `Error` on HTTP failure after both attempts.

### `refreshToken(opts)`

Refresh an access token using a refresh token. Implements dual fallback identical to `exchangeCode`.

- **Parameters:**
  - `opts.refreshToken` (`string`)
  - `opts.clientId` (`string`)
  - `opts.clientSecret` (`string`)
- **Returns:** `Promise<{ accessToken: string, refreshToken: string, expiresAt: number }>`
- **Throws:** `Error` on HTTP failure after both attempts.

---

## REST API

### `getSheet(accessToken, sheetId)`

Fetch a sheet by ID.

- **Parameters:**
  - `accessToken` (`string`) — Valid Smartsheet access token.
  - `sheetId` (`string`) — Numeric Smartsheet sheet ID.
- **Returns:** `Promise<object>` — Sheet object from Smartsheet API.
- **Throws:** `Error` if `sheetId` is not a numeric string or API returns non-2xx.

### `updateRows(accessToken, sheetId, rows)`

Update rows in a sheet. Validates payload shape and enforces MAX_ROWS cap (500).

- **Parameters:**
  - `accessToken` (`string`)
  - `sheetId` (`string`) — Numeric Smartsheet sheet ID.
  - `rows` (`object[]`) — Array of row objects, each with a `cells` array.
- **Returns:** `Promise<object>` — API response.
- **Throws:** `Error` on validation failure or API error.

### `listItems(accessToken, resource, params?)`

List workspaces, folders, or sheets.

- **Parameters:**
  - `accessToken` (`string`)
  - `resource` (`'workspaces' | 'folders' | 'sheets'`)
  - `params` (`object`, optional) — Query parameters forwarded to the API.
- **Returns:** `Promise<object[]>` — Array of items.
- **Throws:** `Error` on invalid resource type or API error.

---

## Validation

### `assertSmartsheetId(id, label?)`

Assert that a value is a valid Smartsheet ID (numeric string). Returns the validated ID.

- **Parameters:**
  - `id` (`unknown`)
  - `label` (`string`, optional) — Name used in error messages. Default: `'ID'`.
- **Returns:** `string` — The validated ID.
- **Throws:** `Error` if not a numeric string.

### `validateRows(rows)`

Validate an array of row objects before sending to Smartsheet. Checks shape and enforces MAX_ROWS.

- **Parameters:**
  - `rows` (`unknown[]`)
- **Returns:** `object[]` — The same array reference, validated.
- **Throws:** `Error` on invalid shape, empty array, or exceeding MAX_ROWS.

### `MAX_ROWS`

Constant: `500`. Maximum rows allowed in a single `updateRows` call.

---

## Token Storage

### `TokenStore` (abstract class)

Interface for persisting Smartsheet OAuth tokens. Extend this for your storage backend.

- **Methods:**
  - `get(userId)` → `Promise<{ accessToken, refreshToken, expiresAt } | null>`
  - `set(userId, tokens)` → `Promise<void>`
  - `delete(userId)` → `Promise<void>`

### `MemoryTokenStore`

In-memory implementation of `TokenStore`. Tokens are lost on process restart. Suitable for development and testing only.

- **Constructor:** `new MemoryTokenStore()`
- **Implements:** All `TokenStore` methods using a `Map`.