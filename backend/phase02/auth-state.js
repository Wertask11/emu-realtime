'use strict';
const { createHash } = require('node:crypto');

// Store only hashes of bearer values. Transactional consume works across workers.
function authState(db, now = Date.now) {
  const collection = db.collection('phase02_auth_state');
  const reference = (kind, token) => collection.doc(kind + '_' +
    createHash('sha256').update(token).digest('hex'));

  async function remove(kind, token) {
    if (typeof token === 'string' && token) await reference(kind, token).delete();
  }

  async function read(kind, token) {
    if (typeof token !== 'string' || !token) return null;
    const snapshot = await reference(kind, token).get();
    const value = snapshot.data();
    return value && value.expires > now() ? value : null;
  }

  async function consume(kind, token) {
    if (typeof token !== 'string' || !token) return null;
    const ref = reference(kind, token);
    return db.runTransaction(async tx => {
      const snapshot = await tx.get(ref);
      const value = snapshot.data();
      if (snapshot.exists) tx.delete(ref);
      return value && value.expires > now() ? value : null;
    });
  }

  async function create(kind, token, value) {
    if (!Number.isFinite(value.expires) || value.expires <= now()) {
      throw new Error('invalid_expiry');
    }
    await reference(kind, token).create(value);
  }

  return { create, read, consume, remove };
}
module.exports = { authState };
