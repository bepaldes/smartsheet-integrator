# AGENTS.md: smartsheet-integrator

## What this project is

A standalone, framework-agnostic Node.js (ESM) library wrapping the Smartsheet OAuth lifecycle and REST API, plus five integration *recipes* (env-file, SQLite, Postgres, Firebase, Supabase). It is a cookbook for third-party developers; no first-party app consumes it on day one.

Design plan (archived): [`docs/designs/old/2026-12-12 smartsheet-integrator.md`](docs/designs/old/2026-12-12%20smartsheet-integrator.md)

## Commands

```bash
npm test            # Vitest: pure-function unit tests for src/oauth.js and src/validation.js
npm run lint        # (add oxlint when wired)
npm pack --dry-run  # verify publishable tarball
```

Each recipe has its own `package.json` and runs independently. See `recipes/<name>/README.md`.

## Architecture

```
src/
  index.js          # public barrel export
  oauth.js          # signState, verifyState, authorizeUrl, exchangeCode, refreshToken
  api.js            # getSheet, updateRows, listItems (thin fetch wrappers)
  http.js           # internal fetchWithTimeout helper
  validation.js     # assertSmartsheetId, validateRows, MAX_ROWS
  token-store.js    # abstract TokenStore + MemoryTokenStore

recipes/<name>/     # self-contained example apps (each has its own package.json)
docs/               # setup.md, integration.md, api-reference.md, token-lifecycle.md
test/               # pure-function Vitest tests, no HTTP mocking
```

## Invariants to preserve

- **State is HMAC-signed and timing-safe compared.** Never use `===` on a MAC.
- **State expires after 10 minutes.** Reject stale states.
- **Dual token-request fallback preserved:** direct `client_secret` first, `hash=SHA256(<secret>|<code>)` fallback on 400 or 401. Old Smartsheet integrations break without this.
- **Every ID in a URL goes through `assertSmartsheetId`** (numeric string check). No raw template-literal interpolation of request data into a Smartsheet URL.
- **Row payloads are shape-checked and capped** (`MAX_ROWS = 500`) before forwarding.
- **Tokens are never logged or returned in errors.** Redact on output.
- **Core library stays dependency-free:** native `fetch` (Node 18+) and `node:crypto` only. Recipes may depend on whatever they want.

## Code restraint

- Make minimal, surgical edits. Do not refactor unrelated code.
- The core library must stay vendor-agnostic: no Podium, no VTIP, no Firebase-specific code. Recipes are where platform specifics live.
- Pure functions go in `src/` with a unit test. Anything stateful or I/O-bound is a recipe concern.

## Subagent execution

- **Never start a dev server** for a recipe unless the user explicitly asks. Verify via `npm test` and `npm pack --dry-run`.
- Each recipe writes to its own `recipes/<name>/` tree. Never share files between recipes.
- Use the **tester** persona with `test-driven-development` skill when porting `oauth.js` and `validation.js`. Use the **reviewer** persona with `requesting-code-review` before merging.

## Communication discipline

- Lead every response with BLUF (1-2 sentences).
- Procedural steps in ASD-STE100: active imperative verb first, <= 20 words per step, zero vague qualifiers.
