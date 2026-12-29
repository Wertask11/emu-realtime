'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ethers = require('ethers');
const { makeFirestore } = require('../fake-firestore');
const { linkIdFor } = require('../identity');
const { existingAccounts } = require('../../tools/phase02/existing-auth.cjs');
const { createProtectedHandler } = require('../../tools/phase02/protected-preview.cjs');
const { createWalletSignatureVerifier } = require('../wallet-signature');

const auth = 'Basic ' + Buffer.from('founder:test-password').toString('base64');
async function call(handler, url, body, cookie = '') {
  let headers = {};
  let status;
  let result;
  const req = { url, method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: auth, cookie, host: '127.0.0.1:3443', origin: 'https://127.0.0.1:3443', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)); } };
  const res = { setHeader(k,v) { headers[k] = v; }, writeHead(s,h) { status=s; headers={...headers,...h}; },
    end(data) { result = JSON.parse(data); } };
  await handler(req,res);
  return { status, body: result, cookie: [].concat(headers['Set-Cookie'] || []).find(c => !c.startsWith('p02gate='))?.split(';')[0] };
}

test('signed existing wallet inherits Passport and operator registry with zero database writes; replay and nonholder denied', async () => {
  const holder = ethers.Wallet.createRandom(), outsider = ethers.Wallet.createRandom();
  const ids = ['SP-1111-1111-1111-1111', 'SP-2222-2222-2222-2222'];
  const seed = { sp_auth_links: {}, sp_identities: {}, paid_users: { [holder.address]: { label: 'existing operator record' } } };
  for (const [i,w] of [holder, outsider].entries()) {
    const address = w.address.toLowerCase(), uid = 'wallet:' + address;
    seed.sp_auth_links[linkIdFor('fb', uid)] = { spid: ids[i] };
    seed.sp_auth_links[linkIdFor('wallet', address)] = { spid: ids[i] };
    seed.sp_identities[ids[i]] = { spid: ids[i], status: 'active', addresses: [address], links: [{ kind: 'wallet', subject: address }] };
  }
  const db = makeFirestore(seed);
  // Fail if any path tries to issue/repair/modify an identity or qualification.
  const collection = db.collection.bind(db);
  db.collection = name => {
    const c = collection(name), doc = c.doc.bind(c);
    c.doc = id => { const d = doc(id); for (const op of ['set','create','delete']) d[op] = () => { throw new Error('FORBIDDEN_WRITE'); }; return d; };
    c.add = () => { throw new Error('FORBIDDEN_WRITE'); };
    return c;
  };
  db.runTransaction = () => { throw new Error('FORBIDDEN_TRANSACTION'); };
  const readExisting = existingAccounts(db);
  const handler = createProtectedHandler({ password: 'test-password', readExisting,
    verifyWallet: createWalletSignatureVerifier({ ethers, provider: null }),
    integrationBuild: { id: 'test', assets: new Map(), stationIds: [] } });
  for (const [i,w] of [holder, outsider].entries()) {
    const nonce = await call(handler, '/api/phase02/wallet/nonce', { address: w.address });
    assert.equal(nonce.status, 200);
    const body = { address: w.address, nonce: nonce.body.nonce, signature: await w.signMessage(nonce.body.message) };
    const login = await call(handler, '/api/phase02/wallet/login', body, nonce.cookie);
    assert.equal(login.status, 200);
    assert.equal(login.body.passportId, ids[i]);
    const me = await call(handler, '/api/phase02/me', undefined, login.cookie);
    assert.equal(me.body.admission, i === 0 ? 'verified' : 'unknown');
    assert.deepEqual(me.body.walletAddresses, [w.address.toLowerCase()]);
    const city = await call(handler, '/api/phase02/city/session', undefined, login.cookie);
    assert.equal(city.status, i === 0 ? 200 : 403);
    assert.equal((await call(handler, '/api/phase02/wallet/login', body, nonce.cookie)).status, 403);
    assert.equal((await call(handler, '/api/phase02/pass/approve', {}, login.cookie)).status, 403);
  }
  await assert.rejects(readExisting('wallet:' + ethers.Wallet.createRandom().address.toLowerCase()), /EXISTING_PASSPORT_REQUIRED/);
  assert.equal(db._count('sp_identities'), 2);
});

test('Google custody address is included in the read-only pass lookup', async () => {
  const uid = 'google-existing';
  const custody = '0x' + 'ab'.repeat(20);
  const passportId = 'SP-3333-3333-3333-3333';
  const seen = [];
  const db = makeFirestore({
    sp_auth_links: { [linkIdFor('fb', uid)]: { spid: passportId } },
    sp_identities: { [passportId]: { spid: passportId, status: 'active', addresses: [custody], links: [{ kind: 'fb', subject: uid, provider: 'google.com' }] } },
    ches_accounts: { [uid]: { spid: passportId, walletAddress: custody, chesAddress: custody } },
    ches_verified_accounts: { [uid]: { spid: passportId, walletAddress: custody, chesAddress: custody } }
  });
  const account = await existingAccounts(db, async (_id, addresses) => {
    seen.push(addresses);
    return { status: 'unknown' };
  })(uid);
  assert.deepEqual(seen, [[custody]]);
  assert.deepEqual(account.assetWallets, [custody]);
  assert.equal(account.qualificationStatus, 'unknown');
  assert.equal(account.legacyRecord, false);
});

test('login page allows WalletConnect and omits email guidance', async () => {
  const handler = createProtectedHandler({ password: 'test-password' });
  let headers = {};
  let body = '';
  await handler({ url: '/login', method: 'GET', headers: { authorization: auth } }, {
    setHeader() {},
    writeHead(_status, next) { headers = next; },
    end(data) { body = String(data); }
  });
  const csp = headers['Content-Security-Policy'];
  assert.match(csp, /script-src[^;]*https:\/\/verify\.walletconnect\.org/);
  assert.match(csp, /connect-src[^;]*https:\/\/rpc\.walletconnect\.org|connect-src[^;]*https:\/\/\*\.walletconnect\.org/);
  assert.match(csp, /connect-src[^;]*https:\/\/api\.web3modal\.org/);
  assert.match(csp, /frame-src[^;]*https:\/\/verify\.walletconnect\.org/);
  assert.equal(body.includes('メール専用アカウント'), false);
  assert.match(body, /id="hashport"/);
  assert.match(body, /id="line"/);
  assert.match(body, /リンクを入力して接続/);
  assert.match(body, /id="hashport-uri"/);
});

test('LINE callback with the registered trailing slash still serves the login page', async () => {
  const handler = createProtectedHandler({ password: 'test-password' });
  let status = 0;
  let body = '';
  await handler({ url: '/login/?code=abc&state=xyz', method: 'GET', headers: { authorization: auth } }, {
    setHeader() {},
    writeHead(next) { status = next; },
    end(data) { body = String(data); }
  });
  assert.equal(status, 200);
  assert.match(body, /id="line"/);
});

test('pay history stays login-only and does not invent orders without a reader', async () => {
  const handler = createProtectedHandler({ password: 'test-password',
    verifyToken: async () => ({ uid: 'user', expiresAt: Date.now() + 60000 }),
    readExisting: async () => ({ passportId: 'SP-1111-1111-1111-1111', addresses: [], legacyRecord: false }) });
  assert.equal((await call(handler, '/api/phase02/pay/history')).status, 403);
  const login = await call(handler, '/api/phase02/login', { idToken: 'test' });
  const history = await call(handler, '/api/phase02/pay/history', undefined, login.cookie);
  assert.equal(history.status, 503);
  assert.deepEqual(history.body.orders, []);
});

test('wallet session can request a Firebase custom token only for the signed-in uid', async () => {
  const seen = [];
  const handler = createProtectedHandler({ password: 'test-password',
    readExisting: async uid => ({ passportId: 'SP-1111-1111-1111-1111', addresses: [], legacyRecord: false, uid }),
    createCustomToken: async uid => { seen.push(uid); return 'custom-token-fixture'; },
    verifyToken: async () => ({ uid: 'wallet:abc', expiresAt: Date.now() + 60000 }) });
  assert.equal((await call(handler, '/api/phase02/wallet/firebase-token', {})).status, 401);
  const login = await call(handler, '/api/phase02/login', { idToken: 'test' });
  const issued = await call(handler, '/api/phase02/wallet/firebase-token', {}, login.cookie);
  assert.equal(issued.status, 200);
  assert.equal(issued.body.customToken, 'custom-token-fixture');
  assert.deepEqual(seen, ['wallet:abc']);
});

test('wallet challenge is browser bound and cannot admit an invalid signature', async () => {
  const wallet = ethers.Wallet.createRandom();
  let reads = 0;
  const handler = createProtectedHandler({ password: 'test-password', readExisting: async () => { reads++; },
    verifyWallet: createWalletSignatureVerifier({ ethers, provider: null }) });
  const nonce = await call(handler, '/api/phase02/wallet/nonce', { address: wallet.address });
  const body = { address: wallet.address, nonce: nonce.body.nonce, signature: await wallet.signMessage(nonce.body.message) };
  assert.equal((await call(handler, '/api/phase02/wallet/login', body, 'p02challenge=other')).status, 403);
  const next = await call(handler, '/api/phase02/wallet/nonce', { address: wallet.address });
  assert.equal((await call(handler, '/api/phase02/wallet/login', { ...body, nonce: next.body.nonce, signature: '0x00' }, next.cookie)).status, 401);
  assert.equal(reads, 0);
});

test('LINE binds browser state and reuses the existing uid, without token minting', async () => {
  let verified = 0;
  const handler = createProtectedHandler({ password: 'test-password', lineReady: true,
    lineChannelId: 'test-channel', lineRedirectUri: 'https://127.0.0.1:3443/login/',
    verifyLine: async input => { verified++; assert.equal(input.redirectUri, 'https://127.0.0.1:3443/login/'); return { sub: 'existing-line' }; },
    readExisting: async uid => { assert.equal(uid, 'line:existing-line'); return { passportId: 'SP-1111-1111-1111-1111', addresses: [], legacyRecord: false }; } });
  const start = await call(handler, '/api/phase02/line/start', {});
  const state = new URL(start.body.url).searchParams.get('state');
  const login = await call(handler, '/api/phase02/line/login', { state, code: 'code' }, start.cookie);
  assert.equal(login.status, 200);
  assert.equal((await call(handler, '/api/phase02/line/login', { state, code: 'code' }, start.cookie)).status, 403);
  const other = await call(handler, '/api/phase02/line/start', {});
  assert.equal((await call(handler, '/api/phase02/line/login', { state: new URL(other.body.url).searchParams.get('state'), code: 'code' }, 'p02challenge=other')).status, 403);
  assert.equal(verified, 1);
});

test('missing read access never falls back to the mutating production login API', async () => {
  const handler = createProtectedHandler({ password: 'test-password' });
  const config = await call(handler, '/api/phase02/auth-config');
  assert.equal(config.body.wallet, false);
  assert.equal(config.body.line, false);
  assert.equal((await call(handler, '/api/phase02/wallet/nonce', { address: ethers.Wallet.createRandom().address })).status, 503);
  assert.equal((await call(handler, '/api/phase02/line/start', {})).status, 503);
});

test('wallet balances resolve current owner links and reject changed Passport', async () => {
  const passportId = 'SP-1111-1111-1111-1111';
  const address = '0x' + '12'.repeat(20);
  let currentId = passportId;
  const handler = createProtectedHandler({
    password: 'test-password', verifyToken: async () => ({ uid: 'user', expiresAt: Date.now()+60000 }),
    readExisting: async () => ({ passportId: currentId, addresses: [], assetWallets: [address] }),
    readBalances: async addresses => { assert.deepEqual(addresses, [address]); return { block: 42, balances: [] }; }
  });
  const url = '/api/phase02/wallet/balances';
  assert.equal((await call(handler, url)).status, 401);
  const login = await call(handler, '/api/phase02/login', { idToken: 'test' });
  assert.equal((await call(handler, url, undefined, login.cookie)).body.block, 42);
  currentId = 'SP-2222-2222-2222-2222';
  assert.equal((await call(handler, url, undefined, login.cookie)).status, 403);
});

test('staging wallet reservation binds one owner per Passport across retries', () => {
  const links = require('../../tools/phase02/embedded-links.cjs').embeddedLinks(':memory:');
  try {
    assert.ok(links.reserve('passport-a','owner-a'));
    assert.ok(links.reserve('passport-a','owner-a'));
    assert.equal(links.reserve('passport-a','owner-b'), false);
    assert.equal(links.reserve('passport-b','owner-a'), false);
    assert.equal(links.attach('passport-a','owner-b','wallet'), false);
    assert.ok(links.attach('passport-a','owner-a','wallet'));
    assert.equal(links.attach('passport-a','owner-a','other-wallet'), false);
    assert.ok(links.reserve('passport-b','owner-b'));
    assert.throws(() => links.attach('passport-b','owner-b','wallet'));
    assert.equal(links.get('passport-a').address,'wallet');
  } finally { links.close(); }
});

test('staging wallet mapping survives a process reopening the database', t => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phase02-links-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const open = () => require('../../tools/phase02/embedded-links.cjs').embeddedLinks(path.join(dir, 'links.sqlite'));
  const before = open();
  try {
    assert.ok(before.reserve('passport','owner'));
    assert.ok(before.attach('passport','owner','address'));
  } finally { before.close(); }
  const after = open();
  try {
    assert.equal(after.get('passport').address,'address');
    assert.equal(after.reserve('passport','other-owner'), false);
  } finally { after.close(); }
});
