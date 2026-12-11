# Postgres Recipe

Smartsheet OAuth + API integration with persistent token storage in PostgreSQL.

## Setup

1. Copy `.env.example` from the project root to this directory as `.env`.
2. Add your `DATABASE_URL` (e.g., `postgresql://user:pass@localhost:5432/mydb`).
3. Fill in Smartsheet credentials.
4. Install dependencies:
   ```bash
   npm install
   ```
5. Start the server:
   ```bash
   npm start
   ```
6. Visit `http://localhost:3000/auth` to begin the OAuth flow.

## How it works

- Credentials come from `.env` via `dotenv`.
- Tokens persist in the `smartsheet_tokens` table (auto-created at startup).
- `PostgresTokenStore` implements the `TokenStore` interface using parameterized queries.
- Token refresh uses `ON CONFLICT ... DO UPDATE` for atomic upserts.
- Connection pooling via `pg.Pool` handles concurrent requests.

## When to use this pattern

- Production deployments with existing Postgres infrastructure.
- Multi-user applications requiring durable token storage.
- Environments where transactional integrity matters (token refresh inside DB transactions).