import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  signState,
  verifyState,
  authorizeUrl,
  exchangeCode,
  refreshToken,
  getSheet,
  TokenStore,
} from 'smartsheet-integrator';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

class SupabaseTokenStore extends TokenStore {
  constructor(client) {
    super();
    this._client = client;
  }

  async get(userId) {
    const { data, error } = await this._client
      .from('smartsheet_tokens')
      .select('access_token, refresh_token, expires_at')
      .eq('user_id', userId)
      .single();

    if (error || !data) return null;
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Number(data.expires_at),
    };
  }

  async set(userId, tokens) {
    const { error } = await this._client.from('smartsheet_tokens').upsert({
      user_id: userId,
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      expires_at: tokens.expiresAt,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      throw new Error(`Failed to save tokens: ${error.message}`);
    }
  }

  async delete(userId) {
    const { error } = await this._client
      .from('smartsheet_tokens')
      .delete()
      .eq('user_id', userId);
    if (error) {
      throw new Error(`Failed to delete tokens: ${error.message}`);
    }
  }
}

const store = new SupabaseTokenStore(supabase);

const SMARTSHEET_CLIENT_ID = process.env.SMARTSHEET_CLIENT_ID;
const SMARTSHEET_CLIENT_SECRET = process.env.SMARTSHEET_CLIENT_SECRET;
const SMARTSHEET_REDIRECT_URI = process.env.SMARTSHEET_REDIRECT_URI;
const SMARTSHEET_STATE_SECRET = process.env.SMARTSHEET_STATE_SECRET;

export async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;

  if (path === '/auth') {
    const state = signState(SMARTSHEET_STATE_SECRET);
    const authUrl = authorizeUrl({
      clientId: SMARTSHEET_CLIENT_ID,
      redirectUri: SMARTSHEET_REDIRECT_URI,
      state,
    });
    res.writeHead(302, { Location: authUrl });
    return res.end();
  }

  if (path === '/callback') {
    try {
      verifyState(url.searchParams.get('state'), SMARTSHEET_STATE_SECRET);
      const tokens = await exchangeCode({
        code: url.searchParams.get('code'),
        clientId: SMARTSHEET_CLIENT_ID,
        clientSecret: SMARTSHEET_CLIENT_SECRET,
        redirectUri: SMARTSHEET_REDIRECT_URI,
      });
      await store.set('default-user', tokens);
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('Authorization successful. Tokens persisted to Supabase.');
    } catch (err) {
      console.error('OAuth callback error:', err.message);
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      return res.end('Authentication failed. Please try again.');
    }
  }

  if (path === '/sheet') {
    try {
      const sheetId = url.searchParams.get('id');
      if (!sheetId) {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        return res.end('Missing id query parameter');
      }

      let tokens = await store.get('default-user');
      if (!tokens) {
        res.writeHead(401, { 'Content-Type': 'text/plain' });
        return res.end('Not authenticated');
      }

      if (Date.now() >= tokens.expiresAt) {
        tokens = await refreshToken({
          refreshToken: tokens.refreshToken,
          clientId: SMARTSHEET_CLIENT_ID,
          clientSecret: SMARTSHEET_CLIENT_SECRET,
        });
        await store.set('default-user', tokens);
      }

      const sheetData = await getSheet(tokens.accessToken, sheetId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(sheetData));
    } catch (err) {
      console.error('Sheet fetch error:', err.message);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      return res.end('An error occurred while fetching the sheet.');
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  import('node:http').then(({ createServer }) => {
    const PORT = process.env.PORT || 3000;
    createServer(handler).listen(PORT, () => {
      console.log(`Supabase recipe running on http://localhost:${PORT}`);
      console.log(`Visit http://localhost:${PORT}/auth to start OAuth`);
    });
  });
}
