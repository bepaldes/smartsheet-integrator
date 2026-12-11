# SQLite Recipe

Smartsheet OAuth + API integration with persistent token storage in SQLite.

## Setup

1. Copy `.env.example` from the project root to this directory as `.env` and fill in credentials.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Visit `http://localhost:3000/auth` to begin the OAuth flow.

## How it works

- Credentials come from `.env` via `dotenv`.
- Tokens persist in `tokens.db` (SQLite file, auto-created on first run).
- Schema is applied from `schema.sql` at startup using WAL journal mode.
- `SqliteTokenStore` implements the `TokenStore` interface with prepared statements.
- Token refresh uses UPSERT to atomically update expired tokens.

## When to use this pattern

- Single-server deployments without external database infrastructure.
- Embedded applications or desktop tools needing persistent auth.
- Development environments where Postgres is overkill but memory storage loses tokens on restart.