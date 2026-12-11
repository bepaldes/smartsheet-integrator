/**
 * Smartsheet OAuth lifecycle helpers.
 * Pure functions for state signing/verification; thin fetch wrappers for token exchange.
 * Zero runtime dependencies — uses native fetch and node:crypto only.
 */

import { createHmac, createHash, timingSafeEqual, randomBytes } from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const FETCH_TIMEOUT_MS = 30_000; // 30 seconds
const SMARTSHEET_AUTH_URL = 'https://app.smartsheet.com/b/apps/authorize';
const SMARTSHEET_TOKEN_URL = 'https://api.smartsheet.com/2.0/token';

/**
 * Execute a fetch request with an AbortController timeout.
 * @param {string} url
 * @param {object} opts - Fetch options.
 * @returns {Promise<Response>}
 */
async function fetchWithTimeout(url, opts) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sign an OAuth state parameter with HMAC-SHA256.
 * Format: `<timestamp>:<nonce>:<mac>`
 * @param {string} secret - HMAC signing secret.
 * @returns {string} Signed state string.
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
 * Verify a signed state parameter. Timing-safe MAC comparison.
 * Rejects stale states (>10 min) and tampered MACs.
 * @param {string} state - The state string to verify.
 * @param {string} secret - HMAC signing secret.
 * @returns {{ timestamp: number, nonce: string }} Parsed state on success.
 * @throws {Error} On invalid format, expired state, or MAC mismatch.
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
 * @param {object} opts
 * @param {string} opts.clientId
 * @param {string} opts.redirectUri
 * @param {string} opts.state - Pre-signed state from signState().
 * @param {string[]} [opts.scopes] - OAuth scopes. Defaults to READ_WRITE_SHEETS.
 * @returns {string} Fully-formed authorization URL.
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
 * Implements dual fallback: direct client_secret first, SHA256 hash fallback on 400/401.
 * @param {object} opts
 * @param {string} opts.code - Authorization code from callback.
 * @param {string} opts.clientId
 * @param {string} opts.clientSecret
 * @param {string} opts.redirectUri
 * @returns {Promise<{accessToken: string, refreshToken: string, expiresAt: number}>}
 */
export async function exchangeCode({ code, clientId, clientSecret, redirectUri }) {
  const baseBody = {
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
  };

  // Attempt 1: direct client_secret
  let response = await fetchWithTimeout(SMARTSHEET_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...baseBody, client_secret: clientSecret }).toString(),
  });

  // Attempt 2: SHA256(<secret>|<code>) fallback on 400/401
  if (response.status === 400 || response.status === 401) {
    const hash = createHash('sha256')
      .update(`${clientSecret}|${code}`)
      .digest('hex');

    response = await fetchWithTimeout(SMARTSHEET_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...baseBody, client_secret: hash }).toString(),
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
 * Implements dual fallback identical to exchangeCode.
 * @param {object} opts
 * @param {string} opts.refreshToken
 * @param {string} opts.clientId
 * @param {string} opts.clientSecret
 * @returns {Promise<{accessToken: string, refreshToken: string, expiresAt: number}>}
 */
export async function refreshToken({ refreshToken: rt, clientId, clientSecret }) {
  const baseBody = {
    grant_type: 'refresh_token',
    refresh_token: rt,
    client_id: clientId,
  };

  // Attempt 1: direct client_secret
  let response = await fetchWithTimeout(SMARTSHEET_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...baseBody, client_secret: clientSecret }).toString(),
  });

  // Attempt 2: SHA256(<secret>|<refreshToken>) fallback on 400/401
  if (response.status === 400 || response.status === 401) {
    const hash = createHash('sha256')
      .update(`${clientSecret}|${rt}`)
      .digest('hex');

    response = await fetchWithTimeout(SMARTSHEET_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...baseBody, client_secret: hash }).toString(),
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