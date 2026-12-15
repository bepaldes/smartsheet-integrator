import { createHmac, createHash, timingSafeEqual, randomBytes } from 'node:crypto';
import { fetchWithTimeout } from './http.js';

const STATE_TTL_MS = 10 * 60 * 1000;
const SMARTSHEET_AUTH_URL = 'https://app.smartsheet.com/b/apps/authorize';
const SMARTSHEET_TOKEN_URL = 'https://api.smartsheet.com/2.0/token';

/**
 * Sign an OAuth state parameter with HMAC-SHA256.
 * Format: `<timestamp>:<nonce>:<mac>`
 */
export function signState(secret) {
  const timestamp = Date.now().toString();
  const nonce = randomBytes(16).toString('hex');
  const mac = createHmac('sha256', secret)
    .update(`${timestamp}:${nonce}`)
    .digest('hex');
  return `${timestamp}:${nonce}:${mac}`;
}

/**
 * Verify a signed state parameter using timing-safe MAC comparison.
 * Rejects states older than 10 minutes or with invalid signatures.
 */
export function verifyState(state, secret) {
  if (typeof state !== 'string') {
    throw new Error('state must be a string');
  }

  const parts = state.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid state format');
  }

  const [timestampStr, nonce, providedMac] = parts;
  const timestamp = Number(timestampStr);

  if (!Number.isFinite(timestamp)) {
    throw new Error('Invalid state timestamp');
  }

  if (Date.now() - timestamp > STATE_TTL_MS) {
    throw new Error('State has expired');
  }

  const expectedMac = createHmac('sha256', secret)
    .update(`${timestampStr}:${nonce}`)
    .digest('hex');

  const providedBuf = Buffer.from(providedMac, 'utf8');
  const expectedBuf = Buffer.from(expectedMac, 'utf8');

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    throw new Error('State verification failed');
  }

  return { timestamp, nonce };
}

/**
 * Build the Smartsheet authorization URL.
 * Omits the `scope` parameter when `scopes` is omitted or empty.
 */
export function authorizeUrl({ clientId, redirectUri, state, scopes }) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
  });
  if (scopes && scopes.length > 0) {
    params.set('scope', scopes.join(' '));
  }
  return `${SMARTSHEET_AUTH_URL}?${params.toString()}`;
}

/**
 * Exchange an authorization code for tokens.
 * Tries direct client_secret first, then falls back to SHA256(secret|code) hash on 400/401.
 */
export async function exchangeCode({ code, clientId, clientSecret, redirectUri }) {
  const baseBody = {
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
  };

  let response = await fetchWithTimeout(SMARTSHEET_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...baseBody, client_secret: clientSecret }).toString(),
  });

  // Older Smartsheet integrations reject direct client_secret and require hash=SHA256(secret|code).
  if (response.status === 400 || response.status === 401) {
    const hash = createHash('sha256')
      .update(`${clientSecret}|${code}`)
      .digest('hex');

    response = await fetchWithTimeout(SMARTSHEET_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...baseBody, hash }).toString(),
    });
  }

  if (!response.ok) {
    throw new Error(`Token exchange failed: ${response.status}`);
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (data.expires_in * 1000),
  };
}

/**
 * Refresh an access token using a refresh token.
 * Tries direct client_secret first, then falls back to SHA256(secret|refreshToken) hash on 400/401.
 */
export async function refreshToken({ refreshToken: rt, clientId, clientSecret }) {
  const baseBody = {
    grant_type: 'refresh_token',
    refresh_token: rt,
    client_id: clientId,
  };

  let response = await fetchWithTimeout(SMARTSHEET_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...baseBody, client_secret: clientSecret }).toString(),
  });

  // Older Smartsheet integrations reject direct client_secret and require hash=SHA256(secret|refreshToken).
  if (response.status === 400 || response.status === 401) {
    const hash = createHash('sha256')
      .update(`${clientSecret}|${rt}`)
      .digest('hex');

    response = await fetchWithTimeout(SMARTSHEET_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...baseBody, hash }).toString(),
    });
  }

  if (!response.ok) {
    throw new Error(`Token refresh failed: ${response.status}`);
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (data.expires_in * 1000),
  };
}
