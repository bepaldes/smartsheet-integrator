import { onRequest } from 'firebase-functions/v2/https';
import admin from 'firebase-admin';
import {
  signState,
  verifyState,
  authorizeUrl,
  exchangeCode,
  refreshToken,
  getSheet,
  TokenStore,
} from 'smartsheet-integrator';

admin.initializeApp();
const db = admin.firestore();

const SECRETS = [
  'SMARTSHEET_CLIENT_ID',
  'SMARTSHEET_CLIENT_SECRET',
  'SMARTSHEET_REDIRECT_URI',
  'SMARTSHEET_STATE_SECRET',
];

class FirestoreTokenStore extends TokenStore {
  constructor(firestore) {
    super();
    this._collection = firestore.collection('smartsheet_tokens');
  }

  async get(userId) {
    const doc = await this._collection.doc(userId).get();
    if (!doc.exists) return null;
    const data = doc.data();
    return { accessToken: data.accessToken, refreshToken: data.refreshToken, expiresAt: data.expiresAt };
  }

  async set(userId, tokens) {
    await this._collection.doc(userId).set({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }

  async delete(userId) {
    await this._collection.doc(userId).delete();
  }
}

const store = new FirestoreTokenStore(db);

export const auth = onRequest({ secrets: SECRETS }, async (_req, res) => {
  const state = signState(process.env.SMARTSHEET_STATE_SECRET);
  const url = authorizeUrl({
    clientId: process.env.SMARTSHEET_CLIENT_ID,
    redirectUri: process.env.SMARTSHEET_REDIRECT_URI,
    state,
  });
  res.redirect(url);
});

export const callback = onRequest({ secrets: SECRETS }, async (req, res) => {
  try {
    verifyState(req.query.state, process.env.SMARTSHEET_STATE_SECRET);
    const tokens = await exchangeCode({
      code: req.query.code,
      clientId: process.env.SMARTSHEET_CLIENT_ID,
      clientSecret: process.env.SMARTSHEET_CLIENT_SECRET,
      redirectUri: process.env.SMARTSHEET_REDIRECT_URI,
    });
    await store.set('default-user', tokens);
    res.send('Authorization successful. Tokens persisted to Firestore.');
  } catch (err) {
    console.error('OAuth callback error:', err.message);
    res.status(400).send('Authentication failed. Please try again.');
  }
});

export const sheet = onRequest({ secrets: SECRETS }, async (req, res) => {
  try {
    const sheetId = req.query.id;
    if (!sheetId) return res.status(400).send('Missing id query parameter');

    let tokens = await store.get('default-user');
    if (!tokens) return res.status(401).send('Not authenticated');

    if (Date.now() >= tokens.expiresAt) {
      tokens = await refreshToken({
        refreshToken: tokens.refreshToken,
        clientId: process.env.SMARTSHEET_CLIENT_ID,
        clientSecret: process.env.SMARTSHEET_CLIENT_SECRET,
      });
      await store.set('default-user', tokens);
    }

    const sheetData = await getSheet(tokens.accessToken, sheetId);
    res.json(sheetData);
  } catch (err) {
    console.error('Sheet fetch error:', err.message);
    res.status(500).send('An error occurred while fetching the sheet.');
  }
});
