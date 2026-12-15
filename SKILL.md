# smartsheet-integrator Agent Skill

Use this skill when integrating Smartsheet OAuth and REST API into a Node.js project, or when an agent needs to scaffold, extend, or debug a Smartsheet integration.

## When to load

- User asks to "add Smartsheet integration", "connect to Smartsheet", or "implement Smartsheet OAuth".
- User references `smartsheet-integrator` by name.
- Agent is working on a recipe or extending the core library.
- Debugging Smartsheet token exchange, refresh, or API errors.

## What this skill provides

### Core library (`src/`)

Zero-dependency ESM modules for Smartsheet OAuth and REST API:

| Module | Exports | Purpose |
|--------|---------|---------|
| `oauth.js` | `signState`, `verifyState`, `authorizeUrl`, `exchangeCode`, `refreshToken` | Full OAuth lifecycle with HMAC-signed state and dual token-request fallback. |
| `api.js` | `getSheet`, `updateRows`, `listItems` | Thin fetch wrappers with ID validation and row capping. |
| `validation.js` | `assertSmartsheetId`, `validateRows`, `MAX_ROWS` | Input guards. All IDs must be numeric strings. Rows capped at 500. |
| `token-store.js` | `TokenStore` (abstract), `MemoryTokenStore` | Storage interface. Recipes implement concrete stores. |
| `http.js` | `fetchWithTimeout` (internal) | Shared `fetch` wrapper with 30-second `AbortController` timeout. |
| `index.js` | Barrel re-export of public API | Single import point. |

### Security invariants (non-negotiable)

1. State is HMAC-SHA256 signed with `timingSafeEqual` comparison. Never `===` a MAC.
2. State expires after 10 minutes. Reject stale states.
3. Dual token-request fallback: direct `client_secret` first, `hash=SHA256(<secret>|<code>)` on 400 or 401.
4. Every ID in a URL passes through `assertSmartsheetId`. No raw template-literal interpolation.
5. Row payloads are shape-checked and capped at `MAX_ROWS = 500`.
6. Tokens are never logged or returned in errors.
7. All `fetch()` calls use `AbortController` with a 30-second timeout.

### Recipes (`recipes/`)

Five self-contained example apps. Each has its own `package.json`, `README.md`, and `TokenStore` implementation:

| Recipe | Stack | Token Storage | File |
|--------|-------|---------------|------|
| env-file | Express + dotenv | Memory (lost on restart) | `recipes/env-file/` |
| sqlite | Express + better-sqlite3 | SQLite file (`tokens.db`) | `recipes/sqlite/` |
| postgres | Express + pg | PostgreSQL table | `recipes/postgres/` |
| firebase | Cloud Functions + Firestore | Firestore document | `recipes/firebase/` |
| supabase | Supabase JS client | Postgres via Supabase | `recipes/supabase/` |

Recipes are isolated. Never share files between recipes. Core `src/` stays vendor-agnostic.

### Documentation (`docs/`)

| File | Content |
|------|---------|
| `setup.md` | Smartsheet app registration, credential acquisition, redirect URI configuration. |
| `integration.md` | Decision tree for choosing a recipe, security checklist, common pitfalls. |
| `api-reference.md` | Every exported function with signatures, parameters, return types, examples. |
| `token-lifecycle.md` | Token storage schema per recipe, expiration policy, refresh rotation, multi-instance safety. |

## How to use in a new project

1. Install: `npm install smartsheet-integrator`
2. Read `docs/setup.md` to register a Smartsheet app and obtain credentials.
3. Read `docs/integration.md` to choose a token storage pattern.
4. Import from `smartsheet-integrator` and follow the OAuth flow documented in `docs/api-reference.md`.
5. Reference `docs/token-lifecycle.md` for expiration handling and refresh token rotation.

## Testing

```bash
npm test            # Vitest: 24 pure-function tests (oauth + validation)
npm pack --dry-run  # Verify publishable tarball
```

No HTTP mocking. No dev servers. Tests cover `signState`/`verifyState` round-trip, expiry, tampering, `authorizeUrl` construction, `assertSmartsheetId`, `validateRows` edge cases, and `MAX_ROWS` cap.

## Constraints

- Node.js >= 18 (native `fetch` required).
- Core library has zero runtime dependencies.
- Recipes may depend on anything. Core `src/` must not.
- No Podium, VTIP, Firebase, or Supabase code in `src/`. Platform specifics live in recipes only.
