# Setup Guide — Smartsheet App Registration

This guide walks through registering a Smartsheet app and obtaining the credentials needed by `smartsheet-integrator`.

## Prerequisites

- A Smartsheet account with admin or app-developer permissions.
- Node.js 18+ installed.

## Prerequisites — Developer Access

You need **Smartsheet developer access** before creating apps:

- A paid Smartsheet plan (Free/Pro plans cannot create OAuth apps).
- Admin or App Developer role on the Smartsheet account.
- Access to the **Develop Apps** panel under Account → Apps & Integrations.

If you don't see "Develop Apps", contact your Smartsheet workspace admin to grant developer permissions.

## Step 1: Create a Smartsheet App

1. Log in to [Smartsheet](https://app.smartsheet.com).
2. Navigate to **Account → Apps & Integrations → Develop Apps**.
3. Click **Create New App**.
4. Fill in:
 - **App Name**: Your application name (e.g., "My Integration").
 - **App Description**: Brief description of what your app does.
 - **App URL**: Your production URL (or `http://localhost:3000` for development).
5. Click **Save**.

### Tracking App Registration Data

Record these values when you create the app. They are shown once and cannot be retrieved later:

| Field | Where to find it | Notes |
|-------|------------------|-------|
| Client ID | App dashboard after creation | Always visible. Safe to store in config. |
| Client Secret | Shown once at creation | Store in a secrets manager immediately. Cannot be viewed again. |
| Redirect URIs | App settings → Redirect URIs | Must match exactly (protocol, host, port, path, trailing slash). |
| App URL | App settings | Informational; not used by OAuth flow. |
| Scopes | App settings → Permissions | Configured at app level, not per-request. |

Store credentials using your platform's secret management:
- **Local dev:** `.env` file (never commit to git).
- **Production:** AWS Secrets Manager, GCP Secret Manager, Supabase Vault, Firebase Secrets, or similar.
- **Tracking:** Maintain a registry (spreadsheet, Notion page, or internal wiki) mapping each environment to its Client ID and redirect URIs. Never store Client Secrets in tracking documents.

## Step 2: Configure Redirect URIs

1. In your app settings, locate **Redirect URIs**.
2. Add each environment's callback URL:
 - Development: `http://localhost:3000/callback`
 - Staging: `https://staging.example.com/callback`
 - Production: `https://app.example.com/callback`
3. Save changes.

> **Important:** The redirect URI used in `authorizeUrl()` must exactly match one registered here, including protocol and trailing slash.

## Step 3: Obtain Credentials

1. Copy the **Client ID** from your app dashboard.
2. Generate and copy the **Client Secret** (shown only once — store it securely).
3. Set these as environment variables or secrets in your deployment:
 ```bash
 SMARTSHEET_CLIENT_ID=<your-client-id>
 SMARTSHEET_CLIENT_SECRET=<your-client-secret>
 SMARTSHEET_REDIRECT_URI=http://localhost:3000/callback
 SMARTSHEET_STATE_SECRET=<generate-a-random-string>
 ```

Generate a strong state secret:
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
4. Confirm the callback stores tokens successfully.
5. Hit `/sheet/:id` with a valid sheet ID to verify API access.

## Troubleshooting

- **"Invalid redirect_uri"**: Ensure the URI matches exactly what's registered in Smartsheet.
- **"invalid_grant" on token exchange**: The authorization code expired (codes are single-use and short-lived). Restart the flow.
- **401 on API calls**: Token may be expired. The recipes auto-refresh; if using the library directly, call `refreshToken()`.
- **State verification failed**: The `SMARTSHEET_STATE_SECRET` changed between signing and verification, or the state is older than 10 minutes.