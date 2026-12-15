# smartsheet-integrator

Framework-agnostic Node.js (ESM) library for Smartsheet OAuth and REST API, with integration recipes for five storage backends.

## What it includes

- OAuth lifecycle helpers: state signing and verification, authorization URL generation, code exchange, and token refresh.
- Dual token-request fallback: sends direct `client_secret` first, then falls back to `hash=SHA256(<secret>|<code>)` on 400 or 401 so older Smartsheet integrations keep working.
- REST API wrappers (`getSheet`, `updateRows`, `listItems`) with numeric ID validation and a 500-row payload cap.
- Abstract `TokenStore` interface with an in-memory default (`MemoryTokenStore`) and concrete examples in each recipe.
- Zero runtime dependencies: uses native `fetch` (Node 18+) and `node:crypto` only.

## How it works

This library implements OAuth 2.0 authorization against Smartsheet's API. It does not create permissions or grant new access. It delegates access to sheets that the authorizing user already has access to in Smartsheet.

The flow has two phases:

1. **App registration (admin or developer):** Register an app in the Smartsheet developer portal to obtain a Client ID and Client Secret. This identifies your integration to Smartsheet but grants no data access by itself. See [docs/setup.md](docs/setup.md).
2. **User authorization (end user):** Each user approves access on Smartsheet's authorization screen. Your app then receives tokens scoped to that user's existing Smartsheet permissions.

```mermaid
sequenceDiagram
    participant App as Your App
    participant SS as Smartsheet
    participant User as End User

    App->>SS: 1. Redirect (authorizeUrl with signed state)
    SS->>User: 2. Show authorization screen
    User->>SS: 3. Click "Allow"
    SS-->>App: 4. Redirect back with auth code + state
    App->>SS: 5. Verify state, exchange code (exchangeCode)
    SS-->>App: 6. Return access_token + refresh_token
    Note over App: Store tokens via TokenStore
    App->>SS: 7. API call with access_token (getSheet, etc.)
    SS-->>App: 8. Return sheet data (scoped to user's permissions)
```

Tokens store only authentication credentials (`accessToken`, `refreshToken`, `expiresAt`). Permissions are evaluated by Smartsheet on every API call. If a user loses access to a sheet, API calls fail even with valid tokens.

## Quick Start

```bash
npm install smartsheet-integrator
```

```js
import { signState, authorizeUrl, verifyState, exchangeCode, getSheet } from 'smartsheet-integrator';

const state = signState(process.env.SMARTSHEET_STATE_SECRET);
const url = authorizeUrl({
  clientId: process.env.SMARTSHEET_CLIENT_ID,
  redirectUri: process.env.SMARTSHEET_REDIRECT_URI,
  state,
});

// In your callback handler:
verifyState(req.query.state, process.env.SMARTSHEET_STATE_SECRET);
const tokens = await exchangeCode({
  code: req.query.code,
  clientId: process.env.SMARTSHEET_CLIENT_ID,
  clientSecret: process.env.SMARTSHEET_CLIENT_SECRET,
  redirectUri: process.env.SMARTSHEET_REDIRECT_URI,
});

const sheet = await getSheet(tokens.accessToken, '1234567890');
```

## Recipes

Self-contained example apps showing integration patterns for different storage backends:

| Recipe | Stack | Token Storage | Best For |
|--------|-------|---------------|----------|
| [env-file](recipes/env-file/) | Express + dotenv | Memory | Local dev, demos |
| [sqlite](recipes/sqlite/) | Express + better-sqlite3 | SQLite file | Single-server, embedded |
| [postgres](recipes/postgres/) | Express + pg | PostgreSQL | Production multi-user |
| [firebase](recipes/firebase/) | Cloud Functions + Firestore | Firestore | Serverless GCP |
| [supabase](recipes/supabase/) | Supabase JS client | Postgres via Supabase | Supabase projects |

Each recipe has its own `package.json`, `README.md`, and setup instructions.

## Documentation

- [Setup Guide](docs/setup.md): Developer access requirements, Smartsheet app registration, and credential tracking.
- [Integration Guide](docs/integration.md): Pattern selection, security checklist, and common pitfalls.
- [Token Lifecycle](docs/token-lifecycle.md): Storage schema per recipe, expiration policy, refresh rotation, and multi-instance safety.
- [API Reference](docs/api-reference.md): Every exported function with signatures and examples.

## Requirements

- Node.js >= 18
- A registered Smartsheet app with Client ID and Client Secret ([docs/setup.md](docs/setup.md))

## Security

1. State is HMAC-SHA256 signed and compared with `timingSafeEqual` (never `===`).
2. State expires after 10 minutes.
3. Token requests try direct `client_secret` first and fall back to `hash=SHA256(<secret>|<code>)` on 400 or 401.
4. All IDs are validated as numeric strings via `assertSmartsheetId` before URL interpolation.
5. Row payloads are shape-checked and capped at 500 rows before forwarding.
6. Tokens are never logged or returned in errors.

See [docs/integration.md](docs/integration.md#security-checklist) for the full security checklist.

## License

MIT
