# Plan: smartsheet-integrator — Standalone Smartsheet Integration Cookbook

**Date:** 2026-12-12
**Status:** Draft
**Author:** Bernardo + Claude Fable 5.2

---

## BLUF

Extract Smartsheet OAuth + REST API logic from `smartsheet-app` into a standalone, framework-agnostic Node.js library (`smartsheet-integrator`) with integration recipes for env-file, SQLite, Postgres, Firebase, and Supabase. No existing app consumes it on day one; it is a reference implementation for third-party developers.

---

## 1. Scope & Non-Scope

### In scope
- **OAuth lifecycle:** authorize URL generation, `state` signing/verification, authorization-code exchange, token refresh (with dual direct-secret / hash-fallback support).
- **REST API client:** GET sheet, PUT rows, list workspaces/folders/sheets — thin wrappers around `https://api.smartsheet.com/2.0/*`.
- **Input validation:** `assertSmartsheetId`, `validateRows`, `MAX_ROWS` cap.
- **Token storage interface:** abstract `TokenStore` contract with concrete implementations.
- **Recipes:** self-contained example apps showing integration patterns.
- **Documentation:** setup guide (Smartsheet app registration), integration guide, API reference.
- **Minimal tests:** pure-function unit tests for `signState`/`verifyState` and validation helpers.

### Out of scope
- Schedule normalization, container browsing abstractions, or any Podium-specific connector contract.
- UI components, frontend hooks, or framework-specific bindings.
- Production deployment infrastructure (CI/CD, hosting).
- Migration tooling from existing apps.
- Language ports beyond Node.js (recipes document the pattern; other languages adapt independently).

---

## 2. Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Module format | ESM (`import/export`) | Modern Node default; new project has no legacy CJS constraint. Forward-looking for consumers. |
| Database recipes | SQLite + Postgres | SQLite = zero-setup, self-contained demo. Postgres = what real teams use. Both as separate recipes. |
| Tests | Pure functions only | `signState`/`verifyState`, `assertSmartsheetId`, `validateRows`. No HTTP mocking. ~80 lines total. Trustworthiness without maintenance burden. |
| HTTP client | Native `fetch` | Zero dependencies. Node 18+ has stable global `fetch`. Recipes that need axios can swap trivially. |
| Secret handling | Adapter pattern | Core library receives credentials as plain parameters. Recipes show env-file, DB, Firebase Secret Manager, Supabase vault patterns. |
| Package name | `smartsheet-integrator` | Descriptive, searchable, not scoped to any org. |

---

## 3. Project Structure

```
smartsheet-integrator/
├── package.json # ESM, node >= 18, vitest devDep
├── README.md # Overview, quick start, link to docs
├── LICENSE # MIT
├── .env.example # Template for required env vars
│
├── src/
│ ├── index.js # Public API barrel export
│ ├── oauth.js # signState, verifyState, authorizeUrl, exchangeCode, refreshToken
│ ├── api.js # getSheet, updateRows, listItems (workspaces/folders/sheets)
│ ├── validation.js # assertSmartsheetId, validateRows, MAX_ROWS
│ └── token-store.js # TokenStore interface (JSDoc @abstract) + MemoryTokenStore
│
├── recipes/
│ ├── env-file/ # Express + dotenv, tokens in memory (dev/demo)
│ │ ├── package.json
│ │ ├── .env.example
│ │ ├── server.js
│ │ └── README.md
│ ├── sqlite/ # Express + better-sqlite3, tokens persisted
│ │ ├── package.json
│ │ ├── server.js
│ │ ├── schema.sql
│ │ └── README.md
│ ├── postgres/ # Express + pg, tokens persisted
│ │ ├── package.json
│ │ ├── server.js
│ │ ├── schema.sql
│ │ └── README.md
│ ├── firebase/ # Cloud Functions + Firestore token store
│ │ ├── package.json
│ │ ├── index.js
│ │ └── README.md
│ └── supabase/ # Supabase Edge Function + vault secret
│ ├── package.json
│ ├── index.js
│ └── README.md
│
├── test/
│ ├── oauth.test.js # signState/verifyState round-trip, expiry, tampering
│ └── validation.test.js # assertSmartsheetId, validateRows edge cases
│
└── docs/
 ├── setup.md # Register Smartsheet app, configure redirect URIs
 ├── integration.md # How to integrate into your app (decision tree)
 └── api-reference.md # Every exported function with signatures + examples
```

---

## 4. Source Mapping (what comes from where)

| Integrator module | Source file(s) | Notes |
|-------------------|----------------|-------|
| `oauth.js` | `functions/auth.js` (lines 30–100, 174–212) + `modules/pulse/src/connectors/smartsheet/oauth.ts` | Port from JS version; cross-reference TS for type clarity. Dual token-request fallback preserved. |
| `api.js` | `functions/index.js` (lines 16–120) | Strip CORS, auth middleware, Firebase specifics. Pure HTTP wrappers. |
| `validation.js` | `functions/validation.js` | Direct port. Already framework-agnostic. |
| `token-store.js` | New abstraction | Interface derived from how `auth.js:getUserAccessToken` and podium's `PulseConnections` both store/retrieve tokens. |

---

## 5. Token Store Interface

```js
/**
 * @abstract
 * Implement this to persist Smartsheet OAuth tokens in your backend.
 */
class TokenStore {
 /** @returns {Promise<{accessToken, refreshToken, expiresAt}|null>} */
 async get(userId) { throw new Error('Not implemented'); }

 /** @returns {Promise<void>} */
 async set(userId, { accessToken, refreshToken, expiresAt }) { throw new Error('Not implemented'); }

 /** @returns {Promise<void>} */
 async delete(userId) { throw new Error('Not implemented'); }
}
```

Recipes implement this for: memory (env-file), SQLite, Postgres, Firestore, Supabase.

---

## 6. Implementation Tasks

### Phase 1: Core Library
| # | Task | Agent Persona | Skills | Output |
|---|------|---------------|--------|--------|
| 1 | Scaffold project (package.json, dirs, .env.example) | claude | antislop | `smartsheet-integrator/` root |
| 2 | Port `validation.js` + write tests | tester | test-driven-development | `src/validation.js`, `test/validation.test.js` |
| 3 | Port `oauth.js` (signState, verifyState, authorizeUrl, exchangeCode, refreshToken) + write tests | tester | test-driven-development | `src/oauth.js`, `test/oauth.test.js` |
| 4 | Port `api.js` (getSheet, updateRows, listItems) | claude | karpathy-guidelines | `src/api.js` |
| 5 | Create `token-store.js` interface + MemoryTokenStore | claude | codebase-design | `src/token-store.js` |
| 6 | Create `index.js` barrel export | claude | — | `src/index.js` |
| 7 | Run tests, verify all pass | tester | verification-before-completion | Green test output |

### Phase 2: Recipes
| # | Task | Agent Persona | Skills | Output |
|---|------|---------------|--------|--------|
| 8 | Write env-file recipe (Express + dotenv) | claude | antislop | `recipes/env-file/` |
| 9 | Write SQLite recipe (Express + better-sqlite3) | database-architect | postgres-best-practices | `recipes/sqlite/` |
| 10 | Write Postgres recipe (Express + pg) | database-architect | postgres-best-practices | `recipes/postgres/` |
| 11 | Write Firebase recipe (Cloud Functions + Firestore) | cloud-engineer | — | `recipes/firebase/` |
| 12 | Write Supabase recipe (Edge Function + vault) | cloud-engineer | — | `recipes/supabase/` |

### Phase 3: Documentation
| # | Task | Agent Persona | Skills | Output |
|---|------|---------------|--------|--------|
| 13 | Write `docs/setup.md` (Smartsheet app registration) | claude | antislop-copywriting | `docs/setup.md` |
| 14 | Write `docs/integration.md` (decision tree + patterns) | claude | antislop-copywriting | `docs/integration.md` |
| 15 | Write `docs/api-reference.md` | claude | — | `docs/api-reference.md` |
| 16 | Write `README.md` | claude | antislop-copywriting | `README.md` |

### Phase 4: Verification
| # | Task | Agent Persona | Skills | Output |
|---|------|---------------|--------|--------|
| 17 | Code review entire project | reviewer | requesting-code-review | Review findings |
| 18 | Fix review findings | claude | receiving-code-review | Clean codebase |
| 19 | Final test run + lint | tester | verification-before-completion | All green |

---

## 7. Security Invariants (carried forward)

These are non-negotiable properties extracted from the source codebases:

1. **`state` is HMAC-signed with timing-safe comparison.** Never use `===` on MACs.
2. **`state` carries a timestamp and expires after 10 minutes.** Reject stale states.
3. **Dual token-request fallback** (direct secret → hash fallback) must be preserved. Dropping it breaks older Smartsheet integrations silently.
4. **All IDs validated as numeric strings** before URL interpolation. No raw template literals.
5. **Row payloads shape-checked and capped** before forwarding to Smartsheet API.
6. **Tokens never logged or returned in error responses.** Redact on output.
7. **Refresh happens inside a transactional boundary** when using a DB store. The recipe implementations must document this requirement.

---

## 8. Dependencies

### Core library
- **Zero runtime dependencies.** Uses native `fetch` (Node 18+) and `node:crypto`.

### Dev dependencies
- `vitest` — test runner

### Recipe dependencies (each recipe's own package.json)
- env-file: `express`, `dotenv`
- sqlite: `express`, `better-sqlite3`, `dotenv`
- postgres: `express`, `pg`, `dotenv`
- firebase: `firebase-functions`, `firebase-admin`
- supabase: `@supabase/functions-js` (or Deno std)

---

## 9. Open Questions (resolved)

| Question | Resolution |
|----------|------------|
| ESM vs CommonJS? | ESM. New project, modern default. |
| SQLite vs Postgres recipe? | Both. Separate recipes. |
| Include tests? | Yes, pure functions only. ~80 lines. |
| HTTP client? | Native `fetch`. Zero deps. |
| Secret handling? | Adapter pattern. Core receives plain params. |

---

## 10. Success Criteria

- [ ] `npm test` passes with zero failures
- [ ] Core library has zero runtime dependencies
- [ ] All five recipes have their own `README.md` with copy-paste setup steps
- [ ] `docs/setup.md` covers Smartsheet app registration end-to-end
- [ ] `docs/api-reference.md` documents every exported function
- [ ] Security invariants (§7) are preserved and documented
- [ ] No Podium or VTIP-specific code leaks into the core library