# Setup Guide: Smartsheet App Registration

This guide walks through registering a Smartsheet app and obtaining the credentials needed by `smartsheet-integrator`.

## Prerequisites

- Node.js 18+ installed.
- A paid Smartsheet plan (Free and Pro plans cannot create OAuth apps).
- Admin or App Developer role on the Smartsheet account.
- Access to the **Develop Apps** panel under **Account -> Apps & Integrations**. If you do not see it, ask your Smartsheet workspace admin to grant developer permissions.

## Step 1: Create a Smartsheet App

1. Log in to [Smartsheet](https://app.smartsheet.com).
2. Open **Account -> Apps & Integrations -> Develop Apps**.
3. Click **Create New App**.
4. Enter your App Name, App Description, and App URL (use `http://localhost:3000` for local development).
5. Click **Save**.

### Recording App Registration Data

Record these values when you create the app. The Client Secret is shown once and cannot be retrieved later:

| Field | Where to find it | Notes |
|-------|------------------|-------|
| Client ID | App dashboard after creation | Always visible. Safe to store in config. |
| Client Secret | Shown once at creation | Store in a secrets manager immediately. Cannot be viewed again. |
| Redirect URIs | App settings -> Redirect URIs | Must match exactly (protocol, host, port, path, trailing slash). |
| App URL | App settings | Informational; not used by the OAuth flow. |
| Scopes | Passed per request via `authorizeUrl({ scopes })` | Request only the scopes your app needs (e.g., `READ_SHEETS`, `WRITE_SHEETS`). |

Store credentials using your platform's secret management:

- Local dev: `.env` file (never commit to git).
- Production: AWS Secrets Manager, GCP Secret Manager, Supabase Vault, or Firebase Secrets.
- Environment tracking: keep a mapping of environment to Client ID and redirect URIs in your internal docs. Never store Client Secrets there.

## Step 2: Configure Redirect URIs

1. In your app settings, open **Redirect URIs**.
2. Add each environment's callback URL:
   - Development: `http://localhost:3000/callback`
   - Staging: `https://staging.example.com/callback`
   - Production: `https://app.example.com/callback`
3. Save changes.

The redirect URI passed to `authorizeUrl()` must match one registered here character for character, including protocol and trailing slash.

## Step 3: Obtain Credentials

1. Copy the **Client ID** from your app dashboard.
2. Generate and copy the **Client Secret** (shown only once).
3. Set these environment variables or secrets in your deployment:
   ```bash
   SMARTSHEET_CLIENT_ID=<your-client-id>
   SMARTSHEET_CLIENT_SECRET=<your-client-secret>
   SMARTSHEET_REDIRECT_URI=http://localhost:3000/callback
   SMARTSHEET_STATE_SECRET=<generate-a-random-string>
   ```

Generate a random state secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Step 4: Choose a Token Storage Pattern

Select the recipe that matches your infrastructure:

| Pattern | Best For | Persistence |
|---------|----------|-------------|
| env-file | Local dev, demos | Memory (lost on restart) |
| sqlite | Single-server, embedded | File-based |
| postgres | Production multi-user | Database |
| firebase | Serverless GCP | Firestore |
| supabase | Supabase projects | Postgres via JS client |

See each recipe's `README.md` for setup instructions.

## Step 5: Verify Integration

1. Start your chosen recipe server.
2. Visit `/auth` to initiate OAuth.
3. Authorize the app in Smartsheet.
4. Confirm the callback stores tokens.
5. Request `/sheet/:id` with a valid sheet ID to verify API access.

## Troubleshooting

- **"Invalid redirect_uri"**: Confirm the URI matches the value registered in Smartsheet exactly.
- **"invalid_grant" on token exchange**: The authorization code expired or was already used (codes are single-use and short-lived). Restart the flow.
- **401 on API calls**: The access token expired. Recipes auto-refresh; when using the library directly, call `refreshToken()`.
- **State verification failed**: `SMARTSHEET_STATE_SECRET` changed between signing and verification, or the state is older than 10 minutes.
