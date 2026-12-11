import 'dotenv/config';
import express from 'express';
import {
  signState,
  verifyState,
  authorizeUrl,
  exchangeCode,
  refreshToken,
  getSheet,
  MemoryTokenStore,
} from 'smartsheet-integrator';

const app = express();
const store = new MemoryTokenStore();

const {
  SMARTSHEET_CLIENT_ID,
  SMARTSHEET_CLIENT_SECRET,
  SMARTSHEET_REDIRECT_URI,
  SMARTSHEET_STATE_SECRET,
  PORT = 3000,
} = process.env;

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
    res.send('Authorization successful. Tokens stored in memory.');
  } catch (err) {
    console.error('OAuth callback error:', err);
    res.status(400).send('Authentication failed. Please try again.');
  }
});

// Fetch a sheet (demo endpoint)
app.get('/sheet/:id', async (req, res) => {
  try {
    let tokens = await store.get('default-user');
    if (!tokens) return res.status(401).send('Not authenticated');

    // Refresh if expired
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
    console.error('Sheet fetch error:', err);
    res.status(500).send('An error occurred while fetching the sheet.');
  }
});

app.listen(PORT, () => {
  console.log(`Env-file recipe running on http://localhost:${PORT}`);
  console.log(`Visit http://localhost:${PORT}/auth to start OAuth`);
});