/**
 * @abstract
 * Extend this class to persist Smartsheet OAuth tokens in your storage backend.
 */
export class TokenStore {
  async get(userId) {
    throw new Error('TokenStore.get() not implemented');
  }

  async set(userId, tokens) {
    throw new Error('TokenStore.set() not implemented');
  }

  async delete(userId) {
    throw new Error('TokenStore.delete() not implemented');
  }
}

/**
 * In-memory token store for development and testing. Tokens are lost on process restart.
 */
export class MemoryTokenStore extends TokenStore {
  constructor() {
    super();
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
