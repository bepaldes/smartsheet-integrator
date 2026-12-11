/**
 * Abstract TokenStore interface and in-memory implementation.
 * Recipes implement this for SQLite, Postgres, Firestore, Supabase, etc.
 */

/**
 * @abstract
 * Implement this to persist Smartsheet OAuth tokens in your backend.
 */
export class TokenStore {
 /**
 * Retrieve tokens for a user.
 * @param {string} userId
 * @returns {Promise<{accessToken: string, refreshToken: string, expiresAt: number}|null>}
 */
 async get(userId) {
 throw new Error('TokenStore.get() not implemented');
 }

 /**
 * Store tokens for a user.
 * @param {string} userId
 * @param {{accessToken: string, refreshToken: string, expiresAt: number}} tokens
 * @returns {Promise<void>}
 */
 async set(userId, tokens) {
 throw new Error('TokenStore.set() not implemented');
 }

 /**
 * Delete tokens for a user.
 * @param {string} userId
 * @returns {Promise<void>}
 */
 async delete(userId) {
 throw new Error('TokenStore.delete() not implemented');
 }
}

/**
 * In-memory token store for development and testing.
 * Tokens are lost on process restart.
 */
export class MemoryTokenStore extends TokenStore {
 constructor() {
 super();
 /** @type {Map<string, {accessToken: string, refreshToken: string, expiresAt: number}>} */
 this._store = new Map();
 }

 async get(userId) {
 return this._store.get(userId) ?? null;
 }

 async set(userId, tokens) {
 this._store.set(userId, { ...tokens });
 }

 async delete(userId) {
 this._store.delete(userId);
 }
}