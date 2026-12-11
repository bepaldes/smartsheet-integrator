import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';
import { signState, verifyState, authorizeUrl } from '../src/oauth.js';

const SECRET = 'test-hmac-secret-for-unit-tests';

describe('signState / verifyState', () => {
  it('round-trips successfully with the same secret', () => {
    const state = signState(SECRET);
    const result = verifyState(state, SECRET);
    expect(result).toHaveProperty('timestamp');
    expect(result).toHaveProperty('nonce');
    expect(typeof result.timestamp).toBe('number');
    expect(typeof result.nonce).toBe('string');
    expect(result.nonce).toHaveLength(32); // 16 bytes hex
  });

  it('produces unique states on each call', () => {
    const a = signState(SECRET);
    const b = signState(SECRET);
    expect(a).not.toBe(b);
  });

  it('rejects state signed with a different secret', () => {
    const state = signState(SECRET);
    expect(() => verifyState(state, 'wrong-secret')).toThrow(/verification failed/i);
  });

  it('rejects tampered MAC', () => {
    const state = signState(SECRET);
    const parts = state.split(':');
    parts[2] = 'deadbeef'.padEnd(parts[2].length, '0');
    const tampered = parts.join(':');
    expect(() => verifyState(tampered, SECRET)).toThrow(/verification failed/i);
  });

  it('rejects tampered timestamp', () => {
    const state = signState(SECRET);
    const parts = state.split(':');
    parts[0] = '9999999999999'; // far future — but MAC won't match
    const tampered = parts.join(':');
    expect(() => verifyState(tampered, SECRET)).toThrow(/verification failed/i);
  });

  it('rejects expired state (>10 minutes)', () => {
    const state = signState(SECRET);
    const parts = state.split(':');
    // Set timestamp to 11 minutes ago
    const expiredTs = (Date.now() - 11 * 60 * 1000).toString();
    // Recompute MAC for the expired timestamp so format is valid but time check fails
    const mac = createHmac('sha256', SECRET)
      .update(`${expiredTs}:${parts[1]}`)
      .digest('hex');
    const expiredState = `${expiredTs}:${parts[1]}:${mac}`;
    expect(() => verifyState(expiredState, SECRET)).toThrow(/expired/i);
  });

  it('rejects invalid format (wrong number of parts)', () => {
    expect(() => verifyState('only:two', SECRET)).toThrow(/Invalid state format/);
    expect(() => verifyState('one', SECRET)).toThrow(/Invalid state format/);
    expect(() => verifyState('', SECRET)).toThrow(/Invalid state format/);
  });

  it('rejects non-string input', () => {
    expect(() => verifyState(null, SECRET)).toThrow(/must be a string/);
    expect(() => verifyState(123, SECRET)).toThrow(/must be a string/);
  });
});

describe('authorizeUrl', () => {
  it('builds correct URL with required params', () => {
    const url = authorizeUrl({
      clientId: 'my-client-id',
      redirectUri: 'http://localhost:3000/callback',
      state: 'signed-state-value',
    });
    expect(url).toContain('https://app.smartsheet.com/b/apps/authorize');
    expect(url).toContain('response_type=code');
    expect(url).toContain('client_id=my-client-id');
    expect(url).toContain('redirect_uri=');
    expect(url).toContain('state=signed-state-value');
  });

  it('includes scopes when provided', () => {
    const url = authorizeUrl({
      clientId: 'cid',
      redirectUri: 'http://localhost/cb',
      state: 's',
      scopes: ['READ_SHEETS', 'WRITE_SHEETS'],
    });
    expect(url).toContain('scope=READ_SHEETS+WRITE_SHEETS');
  });

  it('omits scope param when scopes array is empty', () => {
    const url = authorizeUrl({
      clientId: 'cid',
      redirectUri: 'http://localhost/cb',
      state: 's',
      scopes: [],
    });
    expect(url).not.toContain('scope=');
  });
});