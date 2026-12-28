'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { verifyFirebaseIdToken } = require('./firebase-id-token');
const { reviewHexaApproval, admissionFromApproval } = require('./hexa-approval');
const { walletVerificationPlan } = require('./wallet-vendor');
const { createProtectedHandler } = require('../../tools/phase02/protected-preview.cjs');
const { requestEmbeddedWallet } = require('./crossmint-wallet');

function tokenFor(privateKey, kid, payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${body}`), privateKey).toString('base64url');
  return `${header}.${body}.${signature}`;
}

test('Firebase の ID トークンは署名と宛先が合うときだけ uid を返す', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const now = 1_700_000_000;
  const good = tokenFor(privateKey, 'kid-1', {
    aud: 'emusch-2a111', iss: 'https://securetoken.google.com/emusch-2a111', exp: now + 60, sub: 'user-1'
  });
  const verified = await verifyFirebaseIdToken(good, {
    projectId: 'emusch-2a111', certs: { 'kid-1': pem }, now: () => now * 1000
  });
  assert.equal(verified.uid, 'user-1');
  assert.equal(JSON.stringify(verified).includes('email'), false);
  const wrong = tokenFor(privateKey, 'kid-1', {
    aud: 'other', iss: 'https://securetoken.google.com/emusch-2a111', exp: now + 60, sub: 'user-1'
  });
  await assert.rejects(() => verifyFirebaseIdToken(wrong, {
    projectId: 'emusch-2a111', certs: { 'kid-1': pem }, now: () => now * 1000
  }), /aud/);
});

test('購入記録だけでは承認できず、運営の明示承認だけが期限付きで入場になる', () => {
  const now = 1_000;
  const operator = '0xdcc687c05f130e57597a8525771299a4efb6edf7';
  assert.equal(reviewHexaApproval({
    actorAddresses: [operator], subjectPassportId: 'SP-1111-1111-1111-1111', passportId: 'SP-1111-1111-1111-1111',
    tokenKey: 'first:1', legacyRecord: false, now, expiresAt: now + 10
  }).reason, 'legacy_record_required_for_review');
  assert.equal(reviewHexaApproval({
    actorAddresses: ['0x' + 'ab'.repeat(20)], subjectPassportId: 'SP-1111-1111-1111-1111', passportId: 'SP-1111-1111-1111-1111',
    tokenKey: 'first:1', legacyRecord: true, now, expiresAt: now + 10
  }).reason, 'operator_required');
  const approval = reviewHexaApproval({
    actorAddresses: [operator], subjectPassportId: 'SP-1111-1111-1111-1111', passportId: 'SP-1111-1111-1111-1111',
    tokenKey: 'first:1', legacyRecord: true, now, expiresAt: now + 10
  });
  assert.equal(approval.grantsAdmission, true);
  assert.equal(approval.permanent, false);
  assert.equal(approval.store, 'preview-local');
  assert.equal(admissionFromApproval(approval, approval.passportId, now).status, 'verified');
  assert.equal(admissionFromApproval(null, approval.passportId, now), null);
  assert.equal(admissionFromApproval(approval, approval.passportId, now + 10).status, 'unknown');
});

test('Crossmint はクライアント鍵と本人 JWT が揃うまで呼ばず、サーバー鍵は拒む', async () => {
  let called = 0;
  const unset = await requestEmbeddedWallet({ clientKey: '', userJwt: 'a.b.c', email: 'a@b.c', uid: 'u', fetchImpl: async () => { called += 1; } });
  assert.equal(unset.reason, 'crossmint_key_unset');
  assert.equal(called, 0);
  await assert.rejects(() => requestEmbeddedWallet({
    clientKey: 'sk_live', userJwt: 'a.b.c', email: 'a@b.c', uid: 'u', fetchImpl: async () => ({ ok: true, json: async () => ({}) })
  }), /server_key_forbidden/);
  const created = await requestEmbeddedWallet({
    clientKey: 'ck_test', userJwt: 'a.b.c', email: 'a@b.c', uid: 'user-1', passportId: 'SP-1111-1111-1111-1111',
    fetchImpl: async (url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body.config.delegatedSigners, undefined);
      assert.equal(body.owner, 'userId:user-1');
      assert.equal(init.headers.authorization, 'Bearer a.b.c');
      return { status: 201, ok: true, json: async () => ({ owner: 'userId:user-1', chainType: 'evm', address: '0x' + 'ab'.repeat(20) }) };
    }
  });
  assert.equal(created.connected, true);
  assert.equal(created.restored, false);
  assert.equal(created.serverCanSignAlone, false);
  const again = await requestEmbeddedWallet({
    clientKey: 'ck_test', userJwt: 'a.b.c', email: 'a@b.c', uid: 'user-1', passportId: 'SP-1111-1111-1111-1111',
    fetchImpl: async () => ({ status: 200, ok: true, json: async () => ({ owner: 'userId:user-1', chainType: 'evm', address: '0x' + 'ab'.repeat(20) }) })
  });
  assert.equal(again.restored, true);
  assert.equal(again.address, created.address);
});

test('保護付き Preview は合言葉なしを拒み、未承認では City に入れない', async () => {
  const plan = walletVerificationPlan();
  assert.equal(plan.vendorAdopted, true);
  assert.equal(plan.vendor, 'crossmint');
  assert.equal(plan.productionConnected, false);
  assert.equal(plan.serverCanSignAlone, false);
  const handler = createProtectedHandler({
    password: 'local-test-secret',
    firebaseConfig: { apiKey: 'test', authDomain: 'emusch-2a111.firebaseapp.com', projectId: 'emusch-2a111' },
    verifyToken: async () => ({ uid: 'owner-1', expiresAt: Date.now() + 3600000 }),
    readAccount: async () => ({
      passportId: 'SP-1111-1111-1111-1111',
      walletAddress: '0xdcc687c05f130e57597a8525771299a4efb6edf7',
      chesAddress: ''
    }),
    readLegacy: async () => true,
    integrationBuild: { id: 'test', assets: new Map(), stationIds: [] }
  });
  const denied = await call(handler, { method: 'GET', url: '/city', headers: {} });
  assert.equal(denied.status, 401);
  const auth = 'Basic ' + Buffer.from('founder:local-test-secret').toString('base64');
  const loggedOut = await call(handler, { method: 'GET', url: '/api/phase02/city/session', headers: { authorization: auth } });
  assert.equal(loggedOut.status, 403);
  const login = await call(handler, {
    method: 'POST', url: '/api/phase02/login', headers: { authorization: auth, 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: 'header.payload.sig' })
  });
  assert.equal(login.status, 200);
  const cookie = [].concat(login.headers['Set-Cookie']).map(c => c.split(';')[0]).join('; ');
  const before = await call(handler, { method: 'GET', url: '/api/phase02/city/session', headers: { authorization: auth, cookie } });
  assert.equal(JSON.parse(before.body).reason, 'pass_unknown');
  const approved = await call(handler, {
    method: 'POST', url: '/api/phase02/pass/approve',
    headers: { authorization: auth, cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ tokenKey: 'first:hexa:asset-1', confirmedCurrentHolding: true, expiresAt: Date.now() + 60 * 60 * 1000 })
  });
  assert.equal(approved.status, 403);
  const entered = await call(handler, { method: 'GET', url: '/api/phase02/city/session', headers: { authorization: auth, cookie } });
  assert.equal(JSON.parse(entered.body).reason, 'pass_unknown');
  const stripe = await call(handler, {
    method: 'POST', url: '/api/phase02/pay/quote',
    headers: { authorization: auth, cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ productKind: 'official_pass_nft', rail: 'stripe' })
  });
  assert.equal(JSON.parse(stripe.body).reason, 'stripe_nft_approval_required');
  const panel = await call(handler, { method: 'GET', url: '/api/setup/me', headers: { authorization: auth, cookie } });
  assert.equal(JSON.parse(panel.body).schoolParkId, 'SP-1111-1111-1111-1111');
  const crossSite = await call(handler, { method: 'POST', url: '/api/phase02/logout',
    headers: { authorization: auth, cookie, origin: 'https://evil.example', host: '127.0.0.1:3443', 'content-type': 'application/json' }, body: '{}' });
  assert.equal(crossSite.status, 403);
  const logout = await call(handler, { method: 'POST', url: '/api/phase02/logout',
    headers: { authorization: auth, cookie, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(logout.status, 200);
  const after = await call(handler, { method: 'GET', url: '/api/phase02/city/session', headers: { authorization: auth, cookie } });
  assert.equal(JSON.parse(after.body).reason, 'login_required');
  const malformed = await call(handler, { method: 'GET', url: '/api/phase02/me', headers: { authorization: auth, cookie: 'p02preview=%zz' } });
  assert.equal(malformed.status, 401);
});

test('送るパスの一覧は、運営のウォレットの署名で今回ログインした人だけ（第1回監査 A1-005）', async () => {
  const OP = '0x' + 'c'.repeat(40), other = '0x' + 'd'.repeat(40);
  for (const [uid, provider, addr, want] of [['line:u1', undefined, OP, 'owner_wallet_login'], ['g1', 'google.com', OP, 'owner_wallet_login'], ['wallet:' + OP, 'custom', OP, 'owner_wallet_login'], ['wallet:' + other, 'custom', other, 'owner_only']]) {
    const handler = createProtectedHandler({ password: 'p', ownerAddresses: [OP], firebaseConfig: { apiKey: 't', authDomain: 'emusch-2a111.firebaseapp.com', projectId: 'emusch-2a111' },
      verifyToken: async () => ({ uid, provider, expiresAt: Date.now() + 3600000 }), readAccount: async () => ({ passportId: 'SP-1111-1111-1111-1111', walletAddress: addr, chesAddress: '' }), readLegacy: async () => true, handSale: { list: async () => [{ secret: 1 }] }, passHolders: { list: async () => [{ secret: 1 }] } });
    const auth = 'Basic ' + Buffer.from('founder:p').toString('base64');
    const login = await call(handler, { method: 'POST', url: '/api/phase02/login', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify({ idToken: 'header.payload.sig' }) }); assert.equal(login.status, 200);
    const cookie = [].concat(login.headers['Set-Cookie']).map(c => c.split(';')[0]).join('; ');
    for (const url of ['/api/phase02/pass-orders', '/api/phase02/pass-holders']) { const r = await call(handler, { method: 'GET', url, headers: { authorization: auth, cookie } }); assert.equal(r.status, 403, uid + url); assert.equal(JSON.parse(r.body).error, want, uid + url); assert.ok(!/secret/.test(r.body)); }
  }
});

function call(handler, { method, url, headers, body }) {
  const req = {
    method, url, headers,
    async *[Symbol.asyncIterator]() { if (body) yield Buffer.from(body); }
  };
  return new Promise((resolve) => {
    const res = {
      status: 0, headers: {},
      setHeader(k, v) { this.headers = { ...this.headers, [k]: v }; },
      writeHead(status, headers) { this.status = status; this.headers = { ...this.headers, ...(headers || {}) }; },
      end(payload) { resolve({ status: this.status, headers: this.headers, body: payload }); }
    };
    handler(req, res);
  });
}
