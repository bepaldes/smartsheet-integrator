# Supabase Recipe

Smartsheet OAuth + API integration using Supabase for token storage and secret management.

## Setup

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Run this SQL in the Supabase SQL Editor to create the tokens table:
 ```sql
 CREATE TABLE smartsheet_tokens (
 user_id TEXT PRIMARY KEY,
 access_token TEXT NOT NULL,
 refresh_token TEXT NOT NULL,
 expires_at BIGINT NOT NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 );

 ALTER TABLE smartsheet_tokens ENABLE ROW LEVEL SECURITY;
 ```
3. Set secrets via Supabase Dashboard → Settings → Secrets:
 - `SMARTSHEET_CLIENT_ID`
 - `SMARTSHEET_CLIENT_SECRET`
 - `SMARTSHEET_REDIRECT_URI`
 - `SMARTSHEET_STATE_SECRET`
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

- Credentials come from Supabase Secrets (vault), not `.env`.
- Tokens persist in the `smartsheet_tokens` table via the Supabase JS client.
- `SupabaseTokenStore` implements the `TokenStore` interface using upserts.
- The handler is framework-agnostic — works as a standalone Node server or adapts to Supabase Edge Functions.
- Row Level Security should be configured to restrict token access.

## When to use this pattern

- Projects already on Supabase for auth, database, or edge functions.
- Teams wanting integrated secret management without external vaults.
- Serverless or hybrid deployments needing Postgres-backed token persistence.