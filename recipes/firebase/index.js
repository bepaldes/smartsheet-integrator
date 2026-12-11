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

// Firestore-backed TokenStore implementation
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

const SMARTSHEET_CLIENT_ID = process.env.SMARTSHEET_CLIENT_ID;
const SMARTSHEET_CLIENT_SECRET = process.env.SMARTSHEET_CLIENT_SECRET;
const SMARTSHEET_REDIRECT_URI = process.env.SMARTSHEET_REDIRECT_URI;
const SMARTSHEET_STATE_SECRET = process.env.SMARTSHEET_STATE_SECRET;

// OAuth entry point
export const auth = onRequest(async (_req, res) => {
  const state = signState(SMARTSHEET_STATE_SECRET);
  const url = authorizeUrl({
    clientId: SMARTSHEET_CLIENT_ID,
    redirectUri: SMARTSHEET_REDIRECT_URI,
    state,
  });
  res.redirect(url);
});

// OAuth callback
export const callback = onRequest(async (req, res) => {
  try {
    verifyState(req.query.state, SMARTSHEET_STATE_SECRET);
    const tokens = await exchangeCode({
      code: req.query.code,
      clientId: SMARTSHEET_CLIENT_ID,
      clientSecret: SMARTSHEET_CLIENT_SECRET,
      redirectUri: SMARTSHEET_REDIRECT_URI,
    });
    await store.set('default-user', tokens);
    res.send('Authorization successful. Tokens persisted to Firestore.');
  } catch (err) {
    res.status(400).send(`Auth error: ${err.message}`);
  }
});

// Fetch a sheet (demo endpoint)
export const sheet = onRequest(async (req, res) => {
  try {
    const sheetId = req.query.id;
    if (!sheetId) return res.status(400).send('Missing id query parameter');

    let tokens = await store.get('default-user');
    if (!tokens) return res.status(401).send('Not authenticated');

    if (Date.now() >= tokens.expiresAt) {
      tokens = await refreshToken({
        refreshToken: tokens.refreshToken,
        clientId: SMARTSHEET_CLIENT_ID,
        clientSecret: SMARTSHEET_CLIENT_SECRET,
      });
      await store.set('default-user', tokens);
    }

    const sheetData = await getSheet(tokens.accessToken, sheetId);
    res.json(sheetData);
  } catch (err) {
    res.status(500).send(`Error: ${err.message}`);
  }
});