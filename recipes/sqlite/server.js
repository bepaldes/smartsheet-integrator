import 'dotenv/config';
import express from 'express';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import {
  signState,
  verifyState,
  authorizeUrl,
  exchangeCode,
  refreshToken,
  getSheet,
  TokenStore,
} from 'smartsheet-integrator';

const app = express();

const {
  SMARTSHEET_CLIENT_ID,
  SMARTSHEET_CLIENT_SECRET,
  SMARTSHEET_REDIRECT_URI,
  SMARTSHEET_STATE_SECRET,
  PORT = 3000,
} = process.env;

// Initialize SQLite and create schema
const db = new Database('tokens.db');
db.pragma('journal_mode = WAL');
const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
db.exec(schema);

// SQLite-backed TokenStore implementation
class SqliteTokenStore extends TokenStore {
  constructor(database) {
    super();
    this._db = database;
    this._getStmt = database.prepare('SELECT access_token, refresh_token, expires_at FROM smartsheet_tokens WHERE user_id = ?');
    this._setStmt = database.prepare(
      'INSERT INTO smartsheet_tokens (user_id, access_token, refresh_token, expires_at, updated_at) VALUES (?, ?, ?, ?, strftime(\'%s\', \'now\')) ON CONFLICT(user_id) DO UPDATE SET access_token = excluded.access_token, refresh_token = excluded.refresh_token, expires_at = excluded.expires_at, updated_at = excluded.updated_at'
    );
    this._deleteStmt = database.prepare('DELETE FROM smartsheet_tokens WHERE user_id = ?');
  }

  async get(userId) {
    const row = this._getStmt.get(userId);
    if (!row) return null;
    return { accessToken: row.access_token, refreshToken: row.refresh_token, expiresAt: row.expires_at };
  }

  async set(userId, tokens) {
    this._setStmt.run(userId, tokens.accessToken, tokens.refreshToken, tokens.expiresAt);
  }

  async delete(userId) {
    this._deleteStmt.run(userId);
  }
}

const store = new SqliteTokenStore(db);

// Start OAuth flow
app.get('/auth', (_req, res) => {
  const state = signState(SMARTSHEET_STATE_SECRET);
  const url = authorizeUrl({
    clientId: SMARTSHEET_CLIENT_ID,
    redirectUri: SMARTSHEET_REDIRECT_URI,
    state,
  });
  res.redirect(url);
});

// OAuth callback
app.get('/callback', async (req, res) => {
  try {
    verifyState(req.query.state, SMARTSHEET_STATE_SECRET);
    const tokens = await exchangeCode({
      code: req.query.code,
      clientId: SMARTSHEET_CLIENT_ID,
      clientSecret: SMARTSHEET_CLIENT_SECRET,
      redirectUri: SMARTSHEET_REDIRECT_URI,
    });
    await store.set('default-user', tokens);
    res.send('Authorization successful. Tokens persisted to SQLite.');
  } catch (err) {
    res.status(400).send(`Auth error: ${err.message}`);
  }
});

// Fetch a sheet (demo endpoint)
app.get('/sheet/:id', async (req, res) => {
  try {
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

    const sheet = await getSheet(tokens.accessToken, req.params.id);
    res.json(sheet);
  } catch (err) {
    res.status(500).send(`Error: ${err.message}`);
  }
});

app.listen(PORT, () => {
  console.log(`SQLite recipe running on http://localhost:${PORT}`);
  console.log(`Visit http://localhost:${PORT}/auth to start OAuth`);
});