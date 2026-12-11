# Env-File Recipe

Smartsheet OAuth + API integration using environment variables and in-memory token storage.

## Setup

1. Copy `.env.example` to `.env` and fill in your Smartsheet app credentials.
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
- Tokens are stored in a `MemoryTokenStore` (lost on restart).
- The `/auth` endpoint redirects to Smartsheet's authorization page.
- The `/callback` endpoint exchanges the authorization code for tokens.
- The `/sheet/:id` endpoint fetches a sheet, refreshing tokens if expired.

## When to use this pattern

- Local development and demos.
- Prototyping before choosing a persistent store.
- Single-user CLI tools where token persistence isn't needed.