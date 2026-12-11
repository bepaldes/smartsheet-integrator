import 'dotenv/config';
import express from 'express';
import pg from 'pg';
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
  DATABASE_URL,
  PORT = 3000,
} = process.env;

// Initialize Postgres pool and apply schema
const pool = new pg.Pool({ connectionString: DATABASE_URL });
const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
await pool.query(schema);

// Postgres-backed TokenStore implementation
class PostgresTokenStore extends TokenStore {
  constructor(pgPool) {
    super();
    this._pool = pgPool;
  }

  async get(userId) {
    const { rows } = await this._pool.query(
      'SELECT access_token, refresh_token, expires_at FROM smartsheet_tokens WHERE user_id = $1',
      [userId]
    );
    if (rows.length === 0) return null;
    const row = rows[0];
    return { accessToken: row.access_token, refreshToken: row.refresh_token, expiresAt: Number(row.expires_at) };
  }

  async set(userId, tokens) {
    await this._pool.query(
      `INSERT INTO smartsheet_tokens (user_id, access_token, refresh_token, expires_at, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         access_token = EXCLUDED.access_token,
         refresh_token = EXCLUDED.refresh_token,
         expires_at = EXCLUDED.expires_at,
         updated_at = NOW()`,
      [userId, tokens.accessToken, tokens.refreshToken, tokens.expiresAt]
    );
  }

  async delete(userId) {
    await this._pool.query('DELETE FROM smartsheet_tokens WHERE user_id = $1', [userId]);
  }
}

const store = new PostgresTokenStore(pool);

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
    res.send('Authorization successful. Tokens persisted to Postgres.');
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
  console.log(`Postgres recipe running on http://localhost:${PORT}`);
  console.log(`Visit http://localhost:${PORT}/auth to start OAuth`);
});