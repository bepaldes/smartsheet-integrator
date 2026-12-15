# API Reference: smartsheet-integrator

All exports from the `smartsheet-integrator` package.

---

## OAuth Lifecycle

### `signState(secret)`

Generate an HMAC-SHA256 signed state parameter for OAuth authorization requests.

- `secret` (`string`): HMAC signing secret.
- Returns `string`: Signed state in format `<timestamp>:<nonce>:<mac>`.

```js
const state = signState(process.env.SMARTSHEET_STATE_SECRET);
```

### `verifyState(state, secret)`

Verify a signed state parameter using timing-safe MAC comparison. Rejects states older than 10 minutes.

- `state` (`string`): State string to verify.
- `secret` (`string`): HMAC signing secret (must match `signState`).
- Returns `{ timestamp: number, nonce: string }` on success.
- Throws `Error` on invalid format, expired state, or MAC mismatch.

```js
const { timestamp, nonce } = verifyState(req.query.state, process.env.SMARTSHEET_STATE_SECRET);
```

### `authorizeUrl(opts)`

Build the Smartsheet authorization URL.

- `opts.clientId` (`string`): Smartsheet app client ID.
- `opts.redirectUri` (`string`): Registered redirect URI.
- `opts.state` (`string`): Pre-signed state from `signState()`.
- `opts.scopes` (`string[]`, optional): OAuth scopes. Omitted from the URL when empty or undefined.
- Returns `string`: Authorization URL.

```js
const url = authorizeUrl({
  clientId: process.env.SMARTSHEET_CLIENT_ID,
  redirectUri: process.env.SMARTSHEET_REDIRECT_URI,
  state,
});
```

### `exchangeCode(opts)`

Exchange an authorization code for access and refresh tokens. Tries direct `client_secret` first and falls back to `hash=SHA256(<secret>|<code>)` on 400 or 401.

- `opts.code` (`string`): Authorization code from callback.
- `opts.clientId` (`string`)
- `opts.clientSecret` (`string`)
- `opts.redirectUri` (`string`)
- Returns `Promise<{ accessToken: string, refreshToken: string, expiresAt: number }>`.
- Throws `Error` on HTTP failure after both attempts.

### `refreshToken(opts)`

Refresh an access token using a refresh token. Uses the same dual fallback as `exchangeCode` (`hash=SHA256(<secret>|<refreshToken>)`).

- `opts.refreshToken` (`string`)
- `opts.clientId` (`string`)
- `opts.clientSecret` (`string`)
- Returns `Promise<{ accessToken: string, refreshToken: string, expiresAt: number }>`.
- Throws `Error` on HTTP failure after both attempts.

---

## REST API

### `getSheet(accessToken, sheetId)`

Fetch a sheet by ID.

- `accessToken` (`string`): Valid Smartsheet access token.
- `sheetId` (`string`): Numeric Smartsheet sheet ID.
- Returns `Promise<object>`: Sheet object from Smartsheet API.
- Throws `Error` if `sheetId` is not a numeric string or the API returns non-2xx.

### `updateRows(accessToken, sheetId, rows)`

Update rows in a sheet. Validates payload shape and enforces `MAX_ROWS` (500).

- `accessToken` (`string`)
- `sheetId` (`string`): Numeric Smartsheet sheet ID.
- `rows` (`object[]`): Array of row objects, each with a `cells` array.
- Returns `Promise<object>`: API response.
- Throws `Error` on validation failure or API error.

### `listItems(accessToken, resource, params?)`

List workspaces, folders, or sheets.

- `accessToken` (`string`)
- `resource` (`'workspaces' | 'folders' | 'sheets'`)
- `params` (`object`, optional): Query parameters forwarded to the API.
- Returns `Promise<object[]>`: Array of items.
- Throws `Error` on invalid resource type or API error.

---

## Validation

### `assertSmartsheetId(id, label?)`

Assert that a value is a valid Smartsheet ID (numeric string). Returns the validated ID.

- `id` (`unknown`)
- `label` (`string`, optional): Name used in error messages. Default: `'ID'`.
- Returns `string`: The validated ID.
- Throws `Error` if not a numeric string.

### `validateRows(rows)`

Validate an array of row objects before sending to Smartsheet. Checks shape and enforces `MAX_ROWS`.

- `rows` (`unknown[]`)
- Returns `object[]`: The same array reference, validated.
- Throws `Error` on invalid shape, empty array, or exceeding `MAX_ROWS`.

### `MAX_ROWS`

Constant: `500`. Maximum rows allowed in a single `updateRows` call.

---

## Token Storage

### `TokenStore` (abstract class)

Interface for persisting Smartsheet OAuth tokens. Extend this for your storage backend.

- `get(userId)` -> `Promise<{ accessToken, refreshToken, expiresAt } | null>`
- `set(userId, tokens)` -> `Promise<void>`
- `delete(userId)` -> `Promise<void>`

### `MemoryTokenStore`

In-memory implementation of `TokenStore` backed by a `Map`. Tokens are lost on process restart. Suitable for development and testing only.
