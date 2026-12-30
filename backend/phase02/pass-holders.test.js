'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { makeFirestore } = require('../fake-firestore'), { passHolders } = require('./pass-holders'), { createEntitlement } = require('../entitlement');
const W = '0x' + 'aa'.repeat(20), N = '0x' + 'bb'.repeat(20), H = '0x' + 'cc'.repeat(20);
function make() {
  const made = makeFirestore(), db = made.db || made, s = { at: [6], down: false, t: 1e6 };
  const identity = { readIdentity: async () => ({ links: [{ kind: 'fb', subject: 'passkey:x' }, { kind: 'wallet', subject: W }] }) };
  passHolders.useReader(db, async w => { if (s.down) throw Error('down'); return w === W ? s.at : []; });
  return { db, s, h: passHolders(db, { identity, now: () => s.t }), row: async a => (await db.collection('paid_users').doc(a).get()).exists };
}
test('second pass: the wallet and the login name are listed on arrival, and both go when the pass moves', async () => {
  const { db, s, h, row } = make(); await db.collection('ches_accounts').doc('passkey:x').set({ walletAddress: N, chesAddress: N });
  await h.arrived('SP-1', W, 6); assert.ok(await row(W)); assert.ok(await row(N)); assert.equal(await h.holds(N), true);
  assert.deepEqual(Object.keys((await db.collection('paid_users').doc(N).get()).data()).sort(), ['addedAtMs', 'source']);   // 誰のウォレットかは公開しない
  s.at = []; assert.equal(await h.holds(N), true);   // 60 秒は覚える
  s.t += 61000; assert.equal(await h.holds(N), false); assert.equal(await row(W), false); assert.equal(await row(N), false);
});
test('a buyer who has not opened Emu yet is listed under the name Emu will give them', async () => {
  const { h, row } = make(); await h.arrived('SP-1', W, 6); assert.ok(await row(require('../verified-platform').deriveAddress('passkey:x').toLowerCase()));
});
test('Polygon unreadable: not treated as holding, and nothing is removed', async () => {
  const { s, h, row } = make(); await h.arrived('SP-1', W, 6); s.t += 61000; s.down = true; assert.equal(await h.holds(W), false); assert.equal(await h.sweep(), 0); assert.ok(await row(W)); s.down = false; assert.equal(await h.holds(W), true);
});
test('a record the operator made is never touched by the automatic check', async () => {
  const { db, s, h, row } = make(); await db.collection('paid_users').doc(W).set({ memo: 'hexa' }); await h.arrived('SP-1', W, 6); s.at = []; s.t += 61000; assert.equal(await h.sweep(), 1);
  assert.deepEqual((await db.collection('paid_users').doc(W).get()).data(), { memo: 'hexa' }); assert.ok(await row(W));
});
test('operator removes a past holder, both spellings, and can put it back', async () => {
  const { db, h, row } = make(), U = '0x' + 'CC'.repeat(20); await db.collection('paid_users').doc(H).set({ a: 1 }); await db.collection('paid_users').doc(U).set({ a: 2 });
  await db.collection('phase02_pass_figures').doc(H).set({ skins: ['p1-1'] }); await db.collection('phase02_pass_figures').doc(W).set({ skins: ['p3'] }); assert.deepEqual((await h.all()).figures, { [H]: ['p1-1'] });
  assert.deepEqual((await h.all()).ledger, [H]); await h.release(H, 'SP-O'); assert.equal(await row(H), false); assert.equal(await row(U), false);
  assert.equal((await db.collection('phase02_pass_figures').doc(H).get()).exists, false);   // 手放した人は姿も消える
  await h.restore(H); assert.deepEqual((await db.collection('paid_users').doc(U).get()).data(), { a: 2 }); await assert.rejects(h.release(W), /holder_not_found/);
});
test('existing Emu reads the list only; City asks Polygon; the sweep takes a moved pass off and clears what was remembered', async () => {
  const { db, s } = make(); await db.collection('ches_accounts').doc('u').set({ walletAddress: N, chesAddress: N }); await db.collection('ches_accounts').doc('passkey:x').set({ walletAddress: N });
  const real = Date.now, h = passHolders(db, { identity: { readIdentity: async () => ({ links: [{ kind: 'fb', subject: 'passkey:x' }] }) } }), e = createEntitlement({ db }), live = { live: true };
  try { assert.equal((await e.getEntitlement('u')).plan, 'guest'); await h.arrived('SP-1', W, 6, 'o1'); await h.arrived('SP-1', W, 6, 'o1'); assert.equal((await e.getEntitlement('u')).plan, 'plus');   // 覚え置きが残らない
    assert.deepEqual((await db.collection('phase02_pass_holders').doc(W).get()).data().orders, ['o1']); assert.equal(await e.holdsOfficialPass('u', null, live), true);
    Date.now = () => real() + 61000; s.down = true; assert.equal(await e.holdsOfficialPass('u'), true); assert.equal(await e.holdsOfficialPass('u', null, live), false);
    s.down = false; s.at = []; assert.equal(await h.sweep(), 1); assert.equal((await e.getEntitlement('u')).plan, 'guest');
  } finally { Date.now = real; } await db.collection('paid_users').doc(N).set({ memo: 1 }); assert.equal(await e.holdsOfficialPass('u', null, live), true);
});
