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
  app.use('/ob', createOnboardingRouter({ db, requireFirebaseUser, requireOwner, now: () => Date.parse('2026-12-01T03:00:00Z') }).router);
  const server = app.listen(0, '127.0.0.1'); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/ob`;
  const call = async (path, { method = 'GET', body, user = 'u1', owner, addr, provider } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (provider) headers['x-test-provider'] = provider;
    if (user) headers['x-test-user'] = user; if (owner) headers['x-test-owner'] = '1'; if (addr) headers['x-test-addr'] = addr;
    const r = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  const { linkIdFor } = require('./identity');
  async function passport(user = 'u1', addr = ME, spid = 'SP-' + user) {
    await db.collection('sp_auth_links').doc(linkIdFor('fb', user)).set({ spid, subject: user, kind: 'fb' });
    await db.collection('sp_identities').doc(spid).set({ spid, links: [{ kind: 'fb', provider: 'google', subject: user }] });
    await db.collection('user_profiles').doc(addr).set({ displayName: '冒険者', avatar: 'data:image/png;base64,test' });
  }
  await passport();
  async function step(s, opts = {}) {
    const user = opts.user || 'u1', addr = opts.addr || ME;
    const record = await db.collection('sp_auth_links').doc(linkIdFor('fb', user)).get();
    if (!record.exists) await passport(user, addr);
    if (s === 's06') await db.collection('posts').doc('post-' + user).set({ address: addr, title: 'あいさつ', visibility: 'public' });
    if (s === 's07') await db.collection('posts').doc('good-' + user).set({ address: '0x' + 'c'.repeat(40), goodUsers: [addr] });
    if (s === 's08') await db.collection('emuer_v2_gift_events').doc('cheer-' + user).set({ kind: 'cheer', from: addr, amount: 1, createdAtMs: Date.parse('2026-12-01T03:00:01Z') });
    if (['s09', 's10'].includes(s)) await db.collection('sp_onboarding_actions').doc(user + '__' + s).set({ uid: user, step: s });
    if (s === 's11') await db.collection('room1_helpful').doc(user + '__text').set({ uid: user, contentId: 'text' });
    if (s === 's12') {
      await db.collection('sp_quests').doc('q001').set({ series: 'general', questNumber: 1 });
      await db.collection('sp_quests/q001/logs').doc('log-' + user).set({ author: addr, kind: 'やってみた', body: '試した記録', fromPostId: 'post-' + user });
    }
    return call('/step', { method: 'POST', body: { step: s, evidence: { questId: 'q001' } }, ...opts });
  }
  return { db, call, step, passport, close: () => server.close() };
}
const rewards = (db) => Object.values(db._dump('emuer_v2_rewards'));

test('Farewell completion is distinct from reward receipt, authenticated and idempotent across Passport logins', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('/finish', { method: 'POST', user: null })).status, 401);
    assert.equal((await t.call('/finish', { method: 'POST' })).status, 409);
    const steps = Object.fromEntries(STEPS.map(s => [s, 1]));
    await t.db.collection('sp_onboarding').doc('u1').set({ steps, gifts: { complete300: 1 }, done: true });
    const before = rewards(t.db).length;
    assert.equal((await t.call('/me?summary=1')).body.onboarding.farewellVersion, 0);
    const finished = await t.call('/finish', { method: 'POST', body: { version: 2 } });
    assert.equal(finished.status, 200); assert.equal(finished.body.onboarding.farewellVersion, 2);
    assert.equal((await t.call('/finish', { method: 'POST' })).body.already, true);
    assert.equal((await t.call('/me?summary=1')).body.onboarding.linkReviewVersion, 0, 'old clients cannot claim the new explanation was shown');
    const review = await t.call('/finish', { method: 'POST', body: { linkReviewVersion: 1 } });
    assert.equal(review.body.already, false); assert.equal(review.body.onboarding.linkReviewVersion, 1);
    assert.equal((await t.call('/finish', { method: 'POST', body: { linkReviewVersion: 1 } })).body.already, true);
    const experience = await t.call('/finish', { method: 'POST', body: { linkReviewVersion: 2 } });
    assert.equal(experience.body.already, false); assert.equal(experience.body.onboarding.linkReviewVersion, 2);
    assert.equal((await t.call('/finish', { method: 'POST', body: { linkReviewVersion: 1 } })).body.onboarding.linkReviewVersion, 2);
    await t.passport('alias', '0x' + 'b'.repeat(40), 'SP-u1');
    assert.equal((await t.call('/me?summary=1', { user: 'alias' })).body.onboarding.farewellVersion, 2);
    assert.equal((await t.call('/me?summary=1', { user: 'alias' })).body.onboarding.linkReviewVersion, 2);
    assert.equal(rewards(t.db).length, before, 'No extra rewards, deductions or transfers');
    assert.equal((await t.call('/me?summary=1')).body.onboarding.gifts.complete300, 1);
  } finally { t.close(); }
});

test('An unlinked guest cannot complete the linking explanation even with an old reward receipt', async () => {
  const t = await setup();
  try {
    await t.db.collection('sp_identities').doc('SP-u1').set({ spid: 'SP-u1', links: [{ kind: 'fb', provider: 'anonymous', subject: 'u1' }] });
    await t.db.collection('sp_onboarding').doc('u1').set({ steps: Object.fromEntries(STEPS.map(s => [s, 1])), gifts: { complete300: 1 }, farewellVersion: 2 });
    const result = await t.call('/finish', { method: 'POST', provider: 'anonymous', body: { linkReviewVersion: 1 } });
    assert.equal(result.status, 409); assert.equal(result.body.error, 'LINK_REQUIRED');
    assert.equal((await t.call('/me?summary=1', { provider: 'anonymous' })).body.onboarding.linkReviewVersion, 0);
    assert.equal(rewards(t.db).length, 0);
  } finally { t.close(); }
});

test('All activity marks without the 300 reward do not finish; storage failures remain resumable', async () => {
  const t = await setup();
  try {
    const steps = Object.fromEntries(STEPS.map(s => [s, 1]));
    await t.db.collection('sp_onboarding').doc('u1').set({ steps, done: true });
    assert.equal((await t.call('/finish', { method: 'POST' })).body.error, 'STEPS_NOT_DONE');
    t.db._breakAll('RESOURCE_EXHAUSTED');
    assert.equal((await t.call('/finish', { method: 'POST' })).status, 503);
    t.db._repair();
    assert.equal((await t.call('/me?summary=1')).body.onboarding.farewellVersion, 0);
    assert.equal(rewards(t.db).length, 0);
  } finally { t.close(); }
});

test('進み具合：場面の印を残し、全部そろうと done。ログインしていないと読めない', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('/me', { user: '' })).status, 401);
    let me = (await t.call('/me')).body;
    assert.equal(me.onboarding.done, false); assert.deepEqual(me.onboarding.steps, {});
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's99' } })).status, 400);
    for (const s of STEPS) assert.equal((await t.step(s)).status, 200);
    me = (await t.call('/me')).body;
    assert.equal(me.onboarding.done, true);
    assert.equal(me.missions.find((m) => m.id === 'tutorial').state, 'ready');
  } finally { t.close(); }
});

test('冷蔵庫くんのプレゼント：100 は ⑤〜⑦ のあと、300 は全部のあと。1人1回だけ（アプリ内EMUER＝受け取る前の報酬）', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('/gift', { method: 'POST', body: { kind: 'gift100' } })).status, 409, '⑤〜⑦ の前はもらえない');
    for (const s of ['s05', 's06', 's07']) await t.step(s);
    let r = await t.call('/gift', { method: 'POST', body: { kind: 'gift100' } });
    assert.equal(r.status, 200); assert.equal(r.body.created, true); assert.equal(r.body.amount, 100);
    r = await t.call('/gift', { method: 'POST', body: { kind: 'gift100' } });
    assert.equal(r.body.created, false, '2回目は作らない');
    assert.equal(rewards(t.db).length, 1);
    const row = rewards(t.db)[0];
    assert.equal(row.status, 'pending'); assert.equal(row.recipient, ME); assert.equal(row.amountWei, (100n * 10n ** 18n).toString());
    assert.equal(row.claimId, keccakId(JSON.stringify(['emuer-v2', 'u1', 'onboarding', 'gift100'])));
    assert.equal((await t.call('/gift', { method: 'POST', body: { kind: 'complete300' } })).status, 409);
    for (const s of STEPS) await t.step(s);
    r = await t.call('/gift', { method: 'POST', body: { kind: 'complete300' } });
    assert.equal(r.body.amount, 300); assert.equal(rewards(t.db).length, 2);
    /* 別の人は別に1回 */
    for (const s of ['s05', 's06', 's07']) await t.step(s, { user: 'u2', addr: '0x' + 'b'.repeat(40) });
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
    for (const d of ['2026-11-29', '2026-11-30', '2026-12-01']) {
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
      await t.passport(user, '0x' + String(i).repeat(40), i === 1 ? 'SP-GUEST' : 'SP-' + user);
      for (const s of ['s05', 's06', 's07']) await t.step(s, { user, addr: '0x' + String(i).repeat(40), ...G });
      const r = await t.call('/gift', { method: 'POST', body: { kind: 'gift100' }, user, ...G, addr: '0x' + String(i).repeat(40) });
      assert.equal(r.status, i <= 3 ? 200 : 429, 'ゲスト ' + i + ' 人目');
    }
    await link('g1', 'SP-GUEST', [{ kind: 'fb', provider: 'anonymous', subject: 'g1' }]);
    for (const s of STEPS) await t.step(s, { user: 'g1', ...G, addr: '0x' + '1'.repeat(40) });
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

test('未実施を飛ばせない：順番・投稿・他人への役に立った・研究の保存結果を検証', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's16' } })).body.error, 'PREVIOUS_STEP_REQUIRED');
    await t.step('s05');
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's06' } })).body.error, 'ACTION_NOT_CONFIRMED');
    await t.db.collection('posts').doc('draft').set({ address: ME, status: 'draft', goodUsers: [ME] });
    assert.equal((await t.call('/progress?step=s06')).body.completed, false);
    await t.step('s06');
    await t.db.collection('posts').doc('self').set({ address: ME, goodUsers: [ME] });
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's07' } })).body.error, 'ACTION_NOT_CONFIRMED');
    await t.step('s07'); await t.step('s08');
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's09' } })).body.error, 'ACTION_NOT_CONFIRMED');
    await t.step('s09');
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's10' } })).body.error, 'ACTION_NOT_CONFIRMED');
    assert.equal((await t.call('/me?summary=1')).body.onboarding.steps.s10, undefined);
  } finally { t.close(); }
});

test('並行受取：100は1件、回線枠も1回。別ログインでも同じPassportは再受取不可', async () => {
  const t = await setup(); const { linkIdFor } = require('./identity');
  try {
    for (const s of ['s05', 's06', 's07']) await t.step(s);
    const results = await Promise.all([1, 2, 3].map(() => t.call('/gift', { method: 'POST', body: { kind: 'gift100' }, provider: 'anonymous' })));
    assert.equal(results.filter(r => r.body.created).length, 1);
    assert.equal(rewards(t.db).length, 1);
    assert.equal(Object.values(t.db._dump('sp_onboarding_guest_gifts'))[0].n, 1);
    await t.db.collection('sp_auth_links').doc(linkIdFor('fb', 'alias')).set({ spid: 'SP-u1' });
    await t.db.collection('sp_identities').doc('SP-u1').set({ links: [{ kind: 'fb', subject: 'u1' }, { kind: 'fb', subject: 'alias', provider: 'line' }] });
    const again = await t.call('/gift', { method: 'POST', user: 'alias', body: { kind: 'gift100' } });
    assert.equal(again.status, 200); assert.equal(again.body.created, false); assert.equal(rewards(t.db).length, 1);
    assert.equal((await t.call('/me?summary=1', { user: 'alias' })).body.onboarding.steps.s07 > 0, true);
  } finally { t.close(); }
});

test('ミッションの同時受取でも合計1,000を超えない。履歴と報酬は原子的に一致', async () => {
  const t = await setup();
  try {
    await t.db.collection('sp_onboarding').doc('u1').set({ missionEarned: 950 });
    for (let i = 0; i < 5; i++) await t.db.collection('posts').doc('p' + i).set({ address: ME, title: '投稿' });
    await t.call('/config', { method: 'PUT', owner: true, body: { amounts: { post1: 100, post5: 100 } } });
    const results = await Promise.all(['post1', 'post5'].map(id => t.call('/missions/' + id + '/claim', { method: 'POST' })));
    assert.ok(results.every(r => r.status === 200));
    assert.equal(results.reduce((n, r) => n + r.body.amount, 0), 50);
    assert.equal(rewards(t.db).reduce((n, r) => n + Number(r.amount), 0), 50);
    const canonical = (await t.db.collection('sp_onboarding_passports').doc('SP-u1').get()).data();
    assert.equal(canonical.missionEarned, 1000); assert.ok(canonical.missions.post1); assert.ok(canonical.missions.post5);
    assert.equal((await t.call('/missions/post1/claim', { method: 'POST' })).body.amount, 0);
  } finally { t.close(); }
});

test('Firestore障害時は保存・贈呈を成功扱いせず、公開範囲もallへ倒さない', async () => {
  const t = await setup();
  try {
    for (const s of ['s05', 's06', 's07']) await t.step(s);
    t.db._breakAll('RESOURCE_EXHAUSTED');
    assert.equal((await t.call('/rollout', { user: '' })).status, 503);
    assert.equal((await t.call('/gift', { method: 'POST', body: { kind: 'gift100' } })).status, 500);
    assert.equal(rewards(t.db).length, 0);
    t.db._repair();
    assert.equal((await t.call('/gift', { method: 'POST', body: { kind: 'gift100' } })).body.created, true);
  } finally { t.close(); }
});

test('Questは実際の#001の本人記録だけ：別クエスト・別人・開いただけを拒否', async () => {
  const t = await setup();
  try {
    await t.db.collection('sp_quests').doc('q001').set({ series: 'general', questNumber: 1 });
    assert.equal((await t.call('/progress?step=s12&questId=q001')).body.completed, false);
    await t.db.collection('sp_quests/q001/logs').doc('other').set({ author: '0x' + 'c'.repeat(40), kind: 'やってみた', body: '試した', fromPostId: 'p1' });
    assert.equal((await t.call('/progress?step=s12&questId=q001')).body.completed, false);
    await t.step('s12'); // Seeds actual owner evidence; marking still fails without preceding steps.
    assert.equal((await t.call('/progress?step=s12&questId=q001')).body.completed, true);
    assert.equal((await t.call('/progress?step=s12&questId=../q001')).body.completed, false);
  } finally { t.close(); }
});

test('Cityは同じ日に重複加算せず、日付や回数を自己申告できない。移動なしは拒否', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('/city/walk', { method: 'POST', body: { start: { x: 0, z: 0 }, end: { x: 0, z: 0 } } })).status, 400);
    const body = { start: { x: 0, z: 0 }, end: { x: 3, z: 0 }, day: '2099-01-01', count: 999 };
    assert.equal((await t.call('/city/walk', { method: 'POST', body })).status, 200);
    assert.equal((await t.call('/city/walk', { method: 'POST', body })).status, 200);
    const row = (await t.db.collection('sp_onboarding_passports').doc('SP-u1').get()).data();
    assert.deepEqual(Object.keys(row.cityDays), ['2026-12-01']);
    const me = (await t.call('/me')).body;
    assert.equal(me.missions.find(m => m.id === 'city3').n, 1);
    assert.equal(me.missions.find(m => m.id === 'try1').reward, 50);
  } finally { t.close(); }
});

test('過去に達成した3日連続のミッションも後から受け取れる', async () => {
  const t = await setup();
  try {
    for (const day of ['2026-11-01', '2026-11-02', '2026-11-03']) {
      await t.db.collection('emuer_v2_rewards').doc(day).set({ uid: 'u1', kind: 'login', key: JSON.stringify(['emuer-v2', 'u1', 'login', day]) });
    }
    const me = (await t.call('/me')).body;
    assert.equal(me.missions.find(m => m.id === 'login3').n, 3);
    assert.equal(me.missions.find(m => m.id === 'login7').n, 3);
  } finally { t.close(); }
});

test('旧ミッション報酬がある場合も原本を保持して上限を引き継ぐ。停止されたPassportには付与しない', async () => {
  const t = await setup();
  try {
    const key = JSON.stringify(['emuer-v2', 'u1', 'mission', 'login30']);
    const legacy = { uid: 'u1', kind: 'mission', key, amount: '990', status: 'pending' };
    await t.db.collection('emuer_v2_rewards').doc(keccakId(key)).set(legacy);
    await t.db.collection('posts').doc('p1').set({ address: ME });
    assert.equal((await t.call('/missions/post1/claim', { method: 'POST' })).body.amount, 10);
    assert.deepEqual((await t.db.collection('emuer_v2_rewards').doc(keccakId(key)).get()).data(), legacy);
    await t.db.collection('sp_identities').doc('SP-u1').set({ status: 'disabled' }, { merge: true });
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's05' } })).body.error, 'PASSPORT_REQUIRED');
    assert.equal(rewards(t.db).length, 2);
  } finally { t.close(); }
});

test('Cityの日数だけ先に保存されても、別ログインの旧冒険・受取・開始日時を失わない', async () => {
  const t = await setup(); const { linkIdFor } = require('./identity');
  try {
    const steps = Object.fromEntries(STEPS.map(s => [s, 123]));
    await t.db.collection('sp_onboarding').doc('u1').set({ steps, done: true, gifts: { gift100: 123, complete300: 123 }, startedAt: 123 });
    await t.db.collection('sp_onboarding_passports').doc('SP-u1').set({ cityDays: { '2026-12-01': 456 } });
    await t.db.collection('sp_auth_links').doc(linkIdFor('fb', 'alias')).set({ spid: 'SP-u1' });
    await t.db.collection('sp_identities').doc('SP-u1').set({ links: [{ kind: 'fb', subject: 'u1' }, { kind: 'fb', subject: 'alias', provider: 'line' }] });
    const me = (await t.call('/me?summary=1', { user: 'alias' })).body;
    assert.equal(me.onboarding.done, true); assert.equal(me.onboarding.gifts.complete300, 123); assert.equal(me.onboarding.startedAt, 123);
    assert.equal((await t.call('/gift', { method: 'POST', user: 'alias', body: { kind: 'complete300' } })).body.created, false);
    assert.equal(rewards(t.db).length, 0, '旧履歴をもとに追加の報酬を作らない');
  } finally { t.close(); }
});

test('ためしてみたは冒険以外のQuestの実記録でも達成。別人・著者なし・未保存を拒否', async () => {
  const t = await setup();
  try {
    await t.db.collection('sp_quests').doc('q-any').set({ series: 'guild', questNumber: 20 });
    await t.db.collection('sp_quests/q-any/logs').doc('l1').set({ author: ME, kind: 'やってみた', body: '試した記録' });
    await t.db.collection('sp_quests/q-any/logs').doc('l2').set({ author: '0x' + 'c'.repeat(40), kind: 'やってみた', body: '他人の記録' });
    await t.db.collection('sp_quests/q-any/logs').doc('no-author').set({ kind: 'やってみた', body: '著者が無い' });
    const verify = logId => t.call('/quest/verify', { method: 'POST', body: { questId: 'q-any', logId } });
    for (const id of ['l2', 'no-author', 'absent']) assert.equal((await verify(id)).status, 409);
    assert.equal((await verify('l1')).status, 200);
    assert.equal((await t.call('/me')).body.missions.find(m => m.id === 'try1').state, 'ready');
    assert.equal((await t.call('/missions/try1/claim', { method: 'POST' })).body.amount, 50);
    assert.equal((await verify('l1')).status, 200);
    assert.equal((await t.call('/missions/try1/claim', { method: 'POST' })).body.amount, 0);
  } finally { t.close(); }
});

test('古いidentity.linksや進捗にUID・spidが欠けていても、認証リンクの原本から受取を重複させない', async () => {
  const t = await setup(); const { linkIdFor } = require('./identity');
  try {
    const steps = Object.fromEntries(['s05', 's06', 's07'].map(s => [s, 123]));
    await t.db.collection('sp_onboarding').doc('u1').set({ steps, gifts: { gift100: 123 } });
    await t.db.collection('sp_auth_links').doc(linkIdFor('fb', 'alias')).set({ spid: 'SP-u1', kind: 'fb', subject: 'alias' });
    await t.db.collection('sp_identities').doc('SP-u1').set({ links: [] });
    const me = (await t.call('/me?summary=1', { user: 'alias' })).body;
    assert.equal(me.onboarding.gifts.gift100, 123);
    assert.equal((await t.call('/gift', { method: 'POST', user: 'alias', body: { kind: 'gift100' } })).body.created, false);
    assert.equal(rewards(t.db).length, 0);
  } finally { t.close(); }
});

/* 12/1 夜 オーナー：無料の人は 9/1 から投稿・「役に立った」ができず、冒険の ⑥⑦ を通れなかった */
test('冒険の中だけ：はじめての投稿1件・「役に立った」1回をサーバーが本人の名義で書く。場面が終わったら使えない。ゲストは回線ごと1日3回', async () => {
  const t = await setup();
  try {
    let r = await t.call('/trial/post', { method: 'POST', body: { title: '', body: 'x' } });
    assert.equal(r.status, 400);
    r = await t.call('/trial/post', { method: 'POST', body: { title: 'はじめまして', body: 'よろしくね', tags: 'あいさつ', displayName: '冒険者' } });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.ok(r.body.postId);
    const post = (await t.db.collection('posts').doc(r.body.postId).get()).data();
    assert.equal(post.address, ME); assert.equal(post.visibility, 'public'); assert.equal(post.goodCount, 0); assert.equal(post.onboardingTrial, true);
    const again = await t.call('/trial/post', { method: 'POST', body: { title: 'もう一回', body: 'x' } });
    assert.equal(again.body.postId, r.body.postId, '1人1件');
    /* 役に立った：自分の投稿は不可。ほかの人の公開投稿に1回 */
    assert.equal((await t.call('/trial/good', { method: 'POST', body: { postId: r.body.postId } })).status, 409);
    await t.db.collection('posts').doc('other').set({ address: '0x' + 'b'.repeat(40), title: '先輩の知識', visibility: 'public', goodCount: 2, goodUsers: ['0x1'] });
    r = await t.call('/trial/good', { method: 'POST', body: { postId: 'other', reasons: ['わかりやすい'] } });
    assert.equal(r.status, 200);
    const other = (await t.db.collection('posts').doc('other').get()).data();
    assert.equal(other.goodCount, 3); assert.ok(other.goodUsers.includes(ME));
    assert.equal((await t.call('/trial/good', { method: 'POST', body: { postId: 'other' } })).body.already, true);
    /* 場面が終わった人は使えない */
    await t.db.collection('sp_onboarding').doc('u2').set({ steps: { s06: 1, s07: 1 } });
    assert.equal((await t.call('/trial/post', { method: 'POST', user: 'u2', body: { title: 'a', body: 'b' } })).status, 409);
    /* ゲスト：同じ回線から1日3回まで（さっきの u1 で1回使っている） */
    const codes = [];
    for (const u of ['g1', 'g2', 'g3']) codes.push((await t.call('/trial/post', { method: 'POST', user: u, provider: 'anonymous', addr: '0x' + u.slice(1).repeat(40).slice(0, 40).padEnd(40, 'd'), body: { title: 'a', body: 'b' } })).status);
    assert.deepEqual(codes, [200, 200, 429]);
    /* 12/1 夜：LINE をつないだゲスト（トークンはゲストのまま）は、回線の上限にかからない */
    const { linkIdFor } = require('./identity');
    await t.db.collection('sp_auth_links').doc(linkIdFor('fb', 'g3')).set({ spid: 'SP-G3', subject: 'g3', kind: 'fb' });
    await t.db.collection('sp_identities').doc('SP-G3').set({ spid: 'SP-G3', links: [{ kind: 'fb', provider: 'anonymous', subject: 'g3' }, { kind: 'fb', provider: 'line', subject: 'line:g3' }] });
    assert.equal((await t.call('/trial/post', { method: 'POST', user: 'g3', provider: 'anonymous', addr: '0x' + '3'.repeat(39) + 'd', body: { title: 'a', body: 'b' } })).status, 200);
  } finally { t.close(); }
});

/* 12/1 夜 オーナー「利用制限もあるからちゃんとして」：掛け合わせ（AI・1日3回）を使い切った人は ⑩ で止めない */
test('⑩：掛け合わせの今日の回数を使い切っていれば、混ぜられなくても進める（使い切っていなければ進めない）', async () => {
  const t = await setup();
  try {
    for (const s of ['s05', 's06', 's07', 's08', 's09']) await t.step(s);
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's10' } })).status, 409, 'まだ混ぜていない・回数も残っている');
    const m = require('./knowledge-lab/model');
    await t.db.collection('knowledge_lab_ai_user_usage').doc(m.id(m.hash(['2026-12-01', 'SP-u1']))).set({ analysis: 3 });
    assert.equal((await t.call('/step', { method: 'POST', body: { step: 's10' } })).status, 200);
  } finally { t.close(); }
});

test('引きつぎ券：ゲストの冒険の進みを、入り直した本人のパスポートへ（1回だけ・60分・同じパスポートには使えない。EMUER は動かさない）', async () => {
  const t = await setup();
  const { linkIdFor } = require('./identity');
  try {
    const G = { user: 'g1', provider: 'anonymous', addr: '0x' + '1'.repeat(40) };
    await t.db.collection('sp_auth_links').doc(linkIdFor('fb', 'g1')).set({ spid: 'SP-GUEST', subject: 'g1', kind: 'fb' });
    await t.db.collection('sp_identities').doc('SP-GUEST').set({ spid: 'SP-GUEST', links: [{ kind: 'fb', provider: 'anonymous', subject: 'g1' }] });
    await t.db.collection('user_profiles').doc(G.addr).set({ displayName: 'からあげ' });
    for (const s of STEPS) assert.equal((await t.step(s, G)).status, 200, s);
    assert.equal((await t.call('/carry/ticket', { method: 'POST' })).body.error, 'GUEST_ONLY', 'ふつうのログインは券を作れない');
    const ticket = (await t.call('/carry/ticket', { method: 'POST', ...G })).body.ticket;
    assert.match(ticket, /^[0-9a-f]{32}$/);
    assert.equal((await t.call('/carry', { method: 'POST', body: { ticket }, ...G })).body.error, 'SIGN_IN_REQUIRED', 'ゲストのままでは使えない');
    const before = rewards(t.db).length;
    /* u1（ふつうのログイン、まだ冒険していない）が使う */
    assert.equal((await t.call('/me')).body.onboarding.done, false);
    const r = await t.call('/carry', { method: 'POST', body: { ticket } });
    assert.equal(r.status, 200); assert.equal(r.body.onboarding.done, true);
    const me = (await t.call('/me')).body;
    assert.equal(me.onboarding.done, true); assert.deepEqual(me.onboarding.gifts, {}, 'プレゼントは引きつがない（このパスポートで受け取る）');
    assert.equal(rewards(t.db).length, before, 'EMUER は動かさない');
    const retry = await t.call('/carry', { method: 'POST', body: { ticket } });
    assert.equal(retry.status, 200, '応答を失っても、同じ本人は入り直さずに確認できる');
    assert.equal(retry.body.reused, true);
    assert.equal(rewards(t.db).length, before, '再送でEMUERは付与されない');
    await t.passport('other', '0x' + '9'.repeat(40), 'SP-OTHER');
    assert.equal((await t.call('/carry', { method: 'POST', user: 'other', body: { ticket } })).body.error, 'TICKET_INVALID', '別のパスポートへ再利用できない');
    await t.passport('u1-alias', '0x' + '8'.repeat(40), 'SP-u1');
    assert.equal((await t.call('/carry', { method: 'POST', user: 'u1-alias', body: { ticket } })).body.reused, true, '同じパスポートの別の認証方法でも確認できる');
    await t.db.collection('sp_onboarding_carry').doc(ticket).set({ expiresAt: 1 }, { merge: true });
    assert.equal((await t.call('/carry', { method: 'POST', body: { ticket } })).body.error, 'TICKET_INVALID', '再確認でも期限は延長しない');
    /* 同じパスポートへは使えない */
    const t2 = (await t.call('/carry/ticket', { method: 'POST', ...G })).body.ticket;
    assert.equal((await t.call('/carry', { method: 'POST', body: { ticket: t2 }, user: 'g1' })).body.error, 'SAME_PASSPORT');
    assert.equal((await t.call('/carry', { method: 'POST', body: { ticket: 'x' } })).body.error, 'BAD_TICKET');
    /* 300 は、入り直したパスポートで受け取れる */
    assert.equal((await t.call('/gift', { method: 'POST', body: { kind: 'complete300' } })).body.amount, 300);
  } finally { t.close(); }
});

test('Skip is authenticated, shared across the same Passport and reversible without completing actions or granting rewards', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('/skip', {method:'POST',user:null})).status,401);
    await t.step('s05');
    const before = (await t.call('/me?summary=1')).body.onboarding;
    const skipped = await t.call('/skip',{method:'POST'});
    assert.equal(skipped.status,200);assert.equal(skipped.body.onboarding.skipped,true);
    assert.deepEqual(skipped.body.onboarding.steps,before.steps);
    assert.equal(skipped.body.onboarding.done,false);assert.deepEqual(skipped.body.onboarding.gifts,{});
    assert.equal((await t.call('/gift',{method:'POST',body:{kind:'complete300'}})).status,409);
    assert.equal((await t.call('/finish',{method:'POST'})).status,409);
    await t.passport('alias','0x'+'b'.repeat(40),'SP-u1');
    assert.equal((await t.call('/me?summary=1',{user:'alias'})).body.onboarding.skipped,true);
    assert.equal((await t.call('/resume',{method:'POST',user:'alias'})).body.onboarding.skipped,false);
    assert.equal((await t.call('/me?summary=1')).body.onboarding.skipped,false,'latest preference wins over an old UID skip');
    assert.deepEqual((await t.call('/me?summary=1')).body.onboarding.steps,before.steps);
    await t.passport('other','0x'+'c'.repeat(40),'SP-other');
    assert.equal((await t.call('/me?summary=1',{user:'other'})).body.onboarding.skipped,false);
    assert.equal(rewards(t.db).length,0);
    t.db._breakAll('RESOURCE_EXHAUSTED');
    assert.equal((await t.call('/skip',{method:'POST'})).status,503);
    t.db._repair();
  } finally {t.close();}
});
