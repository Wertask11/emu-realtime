'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAccess } = require('./access');
const { assessSnapshot } = require('./migration');
const { passCatalog } = require('./pass-catalog');
const { MONTHLY_CAP } = require('../emuer-v2/policy');
const { createPreview } = require('../../tools/phase02/preview.cjs');

const session = { uid: 'fixture', passportId: 'P1', expiresAt: 200 };
const verified = { passportId: 'P1', checkedAt: 80, expiresAt: 150, status: 'verified' };
function adapters(overrides = {}) {
  return { now: () => 100, currentSession: async () => session, currentPass: async () => verified,
    currentKyc: async () => verified, ...overrides };
}
test('City はログインと公式パスを要し、本人確認の未実施では拒まない', async () => {
  for (const record of [null, { ...verified, status: 'revoked' }, { ...verified, checkedAt: 101 },
    { ...verified, expiresAt: 100 }, { ...verified, passportId: 'P2' }]) {
    const gate = createAccess(adapters({ currentPass: async () => record }));
    assert.equal((await gate({}, 'city')).allowed, false);
  }
  for (const record of [null, { ...verified, status: 'pending' }, { ...verified, status: 'revoked' }]) {
    const city = await createAccess(adapters({ currentKyc: async () => record }))({}, 'city');
    assert.equal(city.allowed, true);
    assert.notEqual(city.kyc, 'verified');
  }
  const regulated = await createAccess(adapters({ currentKyc: async () => null }))({}, 'regulated');
  assert.equal(regulated.reason, 'kyc_unknown');
  assert.equal((await createAccess(adapters())({}, 'city')).allowed, true);
});
test('照会中の本人切替と依存先障害を拒否', async () => {
  let calls = 0;
  const gate = createAccess(adapters({ currentSession: async () => calls++ ? { ...session, uid: 'other' } : session }));
  assert.equal((await gate({}, 'city')).reason, 'session_changed');
  const offline = createAccess(adapters({ currentPass: async () => { throw Error(); } }));
  assert.equal((await offline({}, 'city')).reason, 'verification_unavailable');
});
test('外部Walletは本人のみ、パス・KYC不要', async () => {
  const gate = createAccess(adapters({ currentPass: async () => null, currentKyc: async () => null }));
  assert.equal((await gate({}, 'wallet/outside')).allowed, true);
  assert.equal((await gate({}, 'wallet')).allowed, true);
  assert.equal((await gate({}, 'city')).allowed, false);
  assert.equal((await createAccess(adapters({ currentSession: async () => null }))({}, 'wallet/outside')).allowed, false);
});
test('販売リンクと在庫不明を区別', () => {
  const rows = passCatalog();
  assert.equal(new Set(rows[0].externalListings).size, 5);
  assert.deepEqual(rows.map(r => r.reportedQuantity), [5,19,15,5]);
  assert.ok(rows.every(r => !r.directSaleEnabled && r.liveQuantity === null));
});
const right = { id: 'a', state: 'eligible_legacy', grossWei: '90', confirmedPaidWei: '10' };
const snapshot = { chainId: 137, block: 123, cutoffMs: 100, rights: [right], treasuryWei: '100',
  reservedForRefundsWei: '5', otherOutstandingWei: '20', scheduledThisMonthWei: '5', paidThisMonthWei: '0' };
test('移行乾式計算は部分既払・予約・月上限を控除、副作用なし', () => {
  const result = assessSnapshot(snapshot);
  assert.deepEqual([result.eligibleWei, result.availableThisMonthWei, result.deferredWei], ['80','75','5']);
  assert.equal(assessSnapshot({ ...snapshot, paidThisMonthWei: String(MONTHLY_CAP - 7n) }).availableThisMonthWei, '2');
  for (const state of ['spent','settled','bundle_summary','onchain'])
    assert.equal(assessSnapshot({ ...snapshot, rights: [{ ...right, state }] }).eligibleWei, '0');
});
test('未照合の権利・重複・誤チェーンを拒否', () => {
  for (const overrides of [{ rights: [right,right] }, { rights: [{ ...right, state: 'pending' }] },
    { chainId: 1 }, { treasuryWei: '-1' }, { scheduledThisMonthWei: '25' }])
    assert.throws(() => assessSnapshot({ ...snapshot, ...overrides }));
});
test('HTTP模擬入口は匿名拒否・状態変更不可', async t => {
  const server = createPreview();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(base + '/city', { headers: { 'x-passport-id': 'P1' } })).status, 403);
  assert.equal((await fetch(base + '/catalog')).status, 200);
  assert.equal((await fetch(base + '/return', { method: 'POST' })).status, 405);
});

const { sessionReader } = require('./session');
const { reviewBlock, reviewReturn } = require('./reconciliation');
test('既存の本人IDのみ読み取り、失効確認・重複審査・匿名拒否', async () => {
  const record = { spid: 'P1', status: 'active' };
  const claims = { uid: 'u', exp: 5, firebase: { sign_in_provider: 'google.com' } };
  const reader = sessionReader({ now: () => 1000, verifyToken: async (token, revoke) => {
    assert.equal(token, 'test'); assert.equal(revoke, true); return claims;
  }, identity: { findByUid: async uid => uid === 'u' ? 'P1' : null, readIdentity: async () => record } });
  const req = { headers: { authorization: 'Bearer test' } };
  assert.equal((await reader(req)).passportId, 'P1');
  record.duplicateReview = true;
  assert.equal(await reader(req), null);
  record.duplicateReview = false;
  claims.firebase.sign_in_provider = 'anonymous';
  assert.equal(await reader(req), null);
  assert.equal(await reader({ headers: {} }), null);
});
test('JPYC照合補助は再編・未確定・不明を区別', () => {
  const hash = '0x' + 'f'.repeat(64);
  const view = { chainId: 137, receiptHash: hash, canonicalHash: hash, block: 10, head: 11 };
  assert.equal(reviewBlock(view), 'confirmed_block');
  assert.equal(reviewBlock({ ...view, head: 10 }), 'pending');
  assert.equal(reviewBlock({ ...view, canonicalHash: '0x' + '0'.repeat(64) }), 'reorg');
  assert.equal(reviewBlock({ ...view, chainId: 1 }), 'unknown');
});
test('返却後は残る有効パスを再照会、模擬処理では返却不可', async () => {
  for (const available of [false, true]) {
    const gate = createAccess(adapters({ currentPass: async () => available ? verified : null }));
    const review = await reviewReturn({}, gate);
    assert.equal(review.cityAccess, available);
    assert.equal(review.returnEnabled, false);
  }
});
