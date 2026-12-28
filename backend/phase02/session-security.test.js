'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sessionReader } = require('./session');
const { createPhase02AuthRouter } = require('./auth');
const { createIdentity } = require('../identity');
const { makeFirestore } = require('../fake-firestore');
const express = require('express');

test('cookie issuance does not bypass revocation of the original authentication', async () => {
  const stored = { uid: 'user', spid: 'SP-1', issued: 9000, authTimeMs: 1000, expires: 20000 };
  const deps = {
    now: () => 10000,
    authState: { read: async () => stored },
    identity: { findByUid: async () => 'SP-1', readIdentity: async () => ({ spid: 'SP-1', status: 'active' }) },
    getUser: async () => ({ tokensValidAfterTime: new Date(5000).toISOString() })
  };
  const read = sessionReader(deps);
  const req = { headers: { cookie: 'sp_p02_session=test' } };
  assert.equal(await read(req), null);
  stored.authTimeMs = 6000;
  assert.equal((await read(req)).passportId, 'SP-1');
  stored.authTimeMs = 11000;
  assert.equal(await read(req), null);
  delete stored.authTimeMs;
  assert.equal(await read(req), null);
  stored.authTimeMs = 6000;
  stored.keyId = 'removed-key';
  assert.equal(await read(req), null);
  deps.passkeysCollection = { doc: () => ({ get: async () => ({ exists: false }) }) };
  assert.equal(await sessionReader(deps)(req), null);
});

test('real auth router preserves Passport and rejects stale linking and cross-origin login', async t => {
  const db = makeFirestore();
  const identity = createIdentity({ db });
  const now = 1700000000000;
  let claims = { uid: 'existing', exp: now / 1000 + 3600, auth_time: now / 1000, firebase: { sign_in_provider: 'google.com' } };
  const original = await identity.resolveForUid('existing');
  const api = createPhase02AuthRouter({ db, identity, now: () => now, webauthn: {},
    env: { APP_ENV: 'production', PHASE02_ALLOWED_ORIGINS: 'https://preview.example' },
    verifyToken: async () => claims, getUser: async () => ({ disabled: false }) });
  const app = express();
  app.use(express.json());
  app.use(api.router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST',
    headers: { origin: 'https://preview.example', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  assert.equal((await post('/auth/firebase', { idToken: 'test' }, { origin: 'https://evil.example' })).status, 403);
  const login = await post('/auth/firebase', { idToken: 'test' });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).schoolParkId, original.spid);
  const cookie = login.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await post('/passport/link/ticket', {}, { cookie })).status, 200);
  claims = { ...claims, auth_time: now / 1000 - 600 };
  const stale = await post('/auth/firebase', { idToken: 'test' });
  const staleCookie = stale.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await post('/passport/link/ticket', {}, { cookie: staleCookie })).status, 401);
  assert.equal(api.isFresh({ issued: now }), false);
  assert.equal(api.isFresh({ authTimeMs: now + 1 }), false);
  assert.equal(db._count('sp_identities'), 1);
});
