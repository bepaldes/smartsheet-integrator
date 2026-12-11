# Firebase Recipe

Smartsheet OAuth + API integration using Cloud Functions and Firestore for token storage.

## Setup

1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com).
2. Enable Firestore in the Firebase console.
3. Set environment variables via Firebase CLI:
   ```bash
   firebase functions:secrets:set SMARTSHEET_CLIENT_ID
   firebase functions:secrets:set SMARTSHEET_CLIENT_SECRET
   firebase functions:secrets:set SMARTSHEET_REDIRECT_URI
   firebase functions:secrets:set SMARTSHEET_STATE_SECRET
   ```
4. Install dependencies:
   ```bash
   npm install
   ```
5. Deploy functions:
   ```bash
   npm run deploy
   ```
6. Visit the deployed `auth` function URL to begin the OAuth flow.

## How it works

- Credentials come from Firebase Secrets Manager (not `.env`).
- Tokens persist in the `smartsheet_tokens` Firestore collection.
- `FirestoreTokenStore` implements the `TokenStore` interface using document-per-user pattern.
- Each Cloud Function (`auth`, `callback`, `sheet`) is independently deployed.
- Server timestamps track token update times.

## When to use this pattern

- Serverless architectures already on Google Cloud / Firebase.
- Applications needing automatic scaling without server management.
- Teams using Firebase Authentication alongside Smartsheet integration.