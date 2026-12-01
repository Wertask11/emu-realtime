'use strict';
/* はじめての冒険とミッションクエスト（12/1 オーナー。docs/plans/09-onboarding-and-missions.md） */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { makeFirestore } = require('./fake-firestore');
const { createOnboardingRouter, STEPS, keccakId } = require('./onboarding');

const ME = '0x' + 'a'.repeat(40);
async function setup() {
  const db = makeFirestore();
  const requireFirebaseUser = (req, res, next) => {
    const who = req.headers['x-test-user'];
    if (!who) return res.status(401).json({ error: 'AUTH_REQUIRED' });
    req.identity = { uid: who, walletAddress: req.headers['x-test-addr'] || ME, signInProvider: req.headers['x-test-provider'] || 'google.com' };
    next();
  };
  const requireOwner = (req, res, next) => req.headers['x-test-owner'] === '1' ? next() : res.status(403).json({ error: 'OWNER_ONLY' });
  const app = express(); app.use(express.json());
  app.use('/ob', createOnboardingRouter({ db, requireFirebaseUser, requireOwner, now: () => 1000 }).router);
  const server = app.listen(0, '127.0.0.1'); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/ob`;
  const call = async (path, { method = 'GET', body, user = 'u1', owner, addr, provider } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (provider) headers['x-test-provider'] = provider;
    if (user) headers['x-test-user'] = user; if (owner) headers['x-test-owner'] = '1'; if (addr) headers['x-test-addr'] = addr;
    const r = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  return { db, call, close: () => server.close() };
}
const rewards = (db) => Object.values(db._dump('emuer_v2_rewards'));

test('進み具合：場面の印を残し、全部そろうと done。ログインしていないと読めない', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('/me', { user: '' })).status, 401);
    let me = (await t.call('/me')).body;
    assert.equal(me.onboarding.done, false); assert.deepEqual(me.onboarding.steps, {});
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's99' } })).status, 400);
    for (const s of STEPS) assert.equal((await t.call('/step', { method: 'POST', body: { step: s } })).status, 200);
    me = (await t.call('/me')).body;
    assert.equal(me.onboarding.done, true);
    assert.equal(me.missions.find((m) => m.id === 'tutorial').state, 'ready');
  } finally { t.close(); }
});

test('冷蔵庫くんのプレゼント：100 は ⑤〜⑦ のあと、300 は全部のあと。1人1回だけ（アプリ内EMUER＝受け取る前の報酬）', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('/gift', { method: 'POST', body: { kind: 'gift100' } })).status, 409, '⑤〜⑦ の前はもらえない');
    for (const s of ['s05', 's06', 's07']) await t.call('/step', { method: 'POST', body: { step: s } });
    let r = await t.call('/gift', { method: 'POST', body: { kind: 'gift100' } });
    assert.equal(r.status, 200); assert.equal(r.body.created, true); assert.equal(r.body.amount, 100);
    r = await t.call('/gift', { method: 'POST', body: { kind: 'gift100' } });
    assert.equal(r.body.created, false, '2回目は作らない');
    assert.equal(rewards(t.db).length, 1);
    const row = rewards(t.db)[0];
    assert.equal(row.status, 'pending'); assert.equal(row.recipient, ME); assert.equal(row.amountWei, (100n * 10n ** 18n).toString());
    assert.equal(row.claimId, keccakId(JSON.stringify(['emuer-v2', 'u1', 'onboarding', 'gift100'])));
    assert.equal((await t.call('/gift', { method: 'POST', body: { kind: 'complete300' } })).status, 409);
    for (const s of STEPS) await t.call('/step', { method: 'POST', body: { step: s } });
    r = await t.call('/gift', { method: 'POST', body: { kind: 'complete300' } });
    assert.equal(r.body.amount, 300); assert.equal(rewards(t.db).length, 2);
    /* 別の人は別に1回 */
    for (const s of ['s05', 's06', 's07']) await t.call('/step', { method: 'POST', body: { step: s }, user: 'u2' });
    assert.equal((await t.call('/gift', { method: 'POST', body: { kind: 'gift100' }, user: 'u2', addr: '0x' + 'b'.repeat(40) })).body.created, true);
    assert.equal(rewards(t.db).length, 3);
  } finally { t.close(); }
});

test('ミッション：サーバーが記録から数える。達成前は受け取れず、達成したら1回だけ。運営は額を変えられる', async () => {
  const t = await setup();
  try {
    let r = await t.call('/missions/post1/claim', { method: 'POST' });
    assert.equal(r.status, 409, '投稿していないうちは受け取れない');
    await t.db.collection('posts').doc('p1').set({ address: ME, title: 'あいさつ' });
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-03']) {
      const key = JSON.stringify(['emuer-v2', 'u1', 'login', d]);
      await t.db.collection('emuer_v2_rewards').doc(keccakId(key)).set({ kind: 'login', key, uid: 'u1', recipient: ME, amount: '20', status: 'pending' });
    }
    await t.db.collection('posts').doc('p2').set({ address: '0x' + 'c'.repeat(40), goodUsers: [ME] });
    let me = (await t.call('/me')).body;
    const st = Object.fromEntries(me.missions.map((m) => [m.id, m.state + ':' + m.n]));
    assert.equal(st.post1, 'ready:1'); assert.equal(st.login3, 'ready:3'); assert.equal(st.login7, 'open:3'); assert.equal(st.good10, 'open:1');
    r = await t.call('/missions/post1/claim', { method: 'POST' });
    assert.equal(r.body.amount, 30);
    r = await t.call('/missions/post1/claim', { method: 'POST' });
    assert.equal(r.body.already, true, '2回目は無し');
    assert.equal((await t.call('/missions/login7/claim', { method: 'POST' })).status, 409);
    /* 額の変更は運営だけ */
    assert.equal((await t.call('/config', { method: 'PUT', body: { amounts: { login3: 50 } } })).status, 403);
    r = await t.call('/config', { method: 'PUT', body: { amounts: { login3: 50 }, rollout: 'all' }, owner: true });
    assert.equal(r.body.missions.find((m) => m.id === 'login3').reward, 50);
    assert.equal((await t.call('/rollout', { user: '' })).body.rollout, 'all');
    r = await t.call('/missions/login3/claim', { method: 'POST' });
    assert.equal(r.body.amount, 50);
    me = (await t.call('/me')).body;
    assert.equal(me.earned, 80);
    assert.equal(me.missions.find((m) => m.id === 'login3').state, 'claimed');
  } finally { t.close(); }
});

test('ゲストのパスポート：⑧の100は同じ回線から1日3回まで。300とミッションは LINE・Google・メール・ウォレットをつないでから。別のログインでやり直させない', async () => {
  const t = await setup();
  const { linkIdFor } = require('./identity');
  const link = async (uid, spid, links) => {
    await t.db.collection('sp_auth_links').doc(linkIdFor('fb', uid)).set({ spid, subject: uid, kind: 'fb' });
    await t.db.collection('sp_identities').doc(spid).set({ spid, links });
  };
  try {
    const G = { provider: 'anonymous' };
    for (let i = 1; i <= 4; i++) {
      const user = 'g' + i;
      for (const s of ['s05', 's06', 's07']) await t.call('/step', { method: 'POST', body: { step: s }, user, ...G });
      const r = await t.call('/gift', { method: 'POST', body: { kind: 'gift100' }, user, ...G, addr: '0x' + String(i).repeat(40) });
      assert.equal(r.status, i <= 3 ? 200 : 429, 'ゲスト ' + i + ' 人目');
    }
    await link('g1', 'SP-GUEST', [{ kind: 'fb', provider: 'anonymous', subject: 'g1' }]);
    for (const s of STEPS) await t.call('/step', { method: 'POST', body: { step: s }, user: 'g1', ...G });
    let me = (await t.call('/me', { user: 'g1', ...G })).body;
    assert.equal(me.guest, true); assert.equal(me.linked, false);
    let r = await t.call('/gift', { method: 'POST', body: { kind: 'complete300' }, user: 'g1', ...G });
    assert.equal(r.status, 409); assert.equal(r.body.error, 'LINK_REQUIRED');
    assert.equal((await t.call('/missions/tutorial/claim', { method: 'POST', user: 'g1', ...G })).body.error, 'LINK_REQUIRED');
    await link('g1', 'SP-GUEST', [{ kind: 'fb', provider: 'anonymous', subject: 'g1' }, { kind: 'fb', provider: 'line', subject: 'line:abc' }]);
    me = (await t.call('/me', { user: 'g1', ...G })).body;
    assert.equal(me.linked, true);
    r = await t.call('/gift', { method: 'POST', body: { kind: 'complete300' }, user: 'g1', ...G });
    assert.equal(r.status, 200); assert.equal(r.body.amount, 300);
    /* つないだ LINE で入り直した（別の uid・同じパスポート）：冒険はやり直さない */
    await link('line:abc', 'SP-GUEST', []);
    me = (await t.call('/me', { user: 'line:abc', provider: 'custom' })).body;
    assert.equal(me.onboarding.done, true);
    /* 運営・ふつうのログイン（Google など）は今までどおり */
    me = (await t.call('/me', { user: 'u9' })).body;
    assert.equal(me.guest, false); assert.equal(me.linked, true); assert.equal(me.onboarding.done, false);
  } finally { t.close(); }
});
