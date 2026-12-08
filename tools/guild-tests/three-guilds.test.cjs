/* 2027：旧5ギルド → 新3ギルド（全12章 第3章／Q8）。

   ・承認前の本番は旧5ギルドのまま（年末の完走判定・報酬を壊さない）
   ・承認後は 2027-01-01 0:00（日本時間）から新3ギルドだけを表示
   ・Preview（…-git-…）と ?guilds=3 では承認前でも3ギルドで確かめられる
   ・記録の guildId は書き換えず、読むときに寄せる。参加は新旧を合わせて1人1回 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const G = require('../../frontend/public/schoolpark/guild-store.js');

const JAN1 = Date.parse('2027-01-01T00:00:00+09:00');
const PROD = { host: 'emu-for-schoolpark.vercel.app', search: '' };

test('承認前の本番は、1/1 を過ぎても旧5ギルドのまま', () => {
  assert.equal(G.THREE_GUILDS.approved, false, '承認前に切り替わる設定になっている');
  assert.equal(G.mode(Object.assign({ now: JAN1 + 1 }, PROD)), 'five');
  assert.deepEqual(G.current(Object.assign({ now: JAN1 + 1 }, PROD)).map(g => g.id),
    ['learn', 'work', 'play', 'connect', 'web3']);
});

test('承認されたら、2027-01-01 0:00（日本時間）から新3ギルドだけ', () => {
  assert.equal(G.mode(Object.assign({ now: JAN1 - 1, approved: true }, PROD)), 'five');
  assert.equal(G.mode(Object.assign({ now: JAN1, approved: true }, PROD)), 'three');
  assert.deepEqual(G.current(Object.assign({ now: JAN1, approved: true }, PROD)).map(g => g.short),
    ['SCHOOL', 'PARK', 'SOCIETY']);
});

test('Preview と ?guilds=3 では承認前でも3ギルド、?guilds=5 で戻せる', () => {
  assert.equal(G.mode({ host: 'emu-realtime-qzrq-git-claude-x-school-park.vercel.app', search: '', now: 0 }), 'three');
  assert.equal(G.mode({ host: 'emu-realtime-qzrq-36oggia2d-school-park.vercel.app', search: '', now: 0 }), 'three');
  assert.equal(G.mode({ host: 'schoolpark-emu.vercel.app', search: '', now: JAN1 + 1 }), 'five');
  assert.equal(G.mode({ host: PROD.host, search: '?guilds=3', now: 0 }), 'three');
  assert.equal(G.mode({ host: 'emu-realtime-qzrq-git-x.vercel.app', search: '?a=1&guilds=5', now: 0 }), 'five');
});

const THREE = { host: 'x-git-y', search: '' };

test('旧IDの議題・クエストは、対応する新ギルドに並ぶ（記録は書き換えない）', () => {
  const list = G.merge([], THREE);
  const doc = { guildId: 'connect' };
  assert.equal(G.guildIdOf(doc, list), 'park');
  assert.equal(doc.guildId, 'connect', '記録を書き換えている');
  assert.equal(G.guildIdOf({ guildId: 'learn' }, list), 'school');
  assert.equal(G.guildIdOf({ guildId: 'work' }, list), 'school');
  assert.equal(G.guildIdOf({ guildId: 'play' }, list), 'park');
  assert.equal(G.guildIdOf({ guildId: 'web3' }, list), 'society');
  assert.equal(G.guildIdOf({ guildId: 'school' }, list), 'school');
  assert.equal(G.guildIdOf({ guildId: '' }, list), '', 'ギルドの無い古い議題は未分類のまま');
  assert.equal(G.guildIdOf({ guildId: 'unknown' }, list), '');
});

test('旧5ギルドの表示では、今までどおり（寄せない）', () => {
  const list = G.merge([], PROD);
  assert.equal(G.guildIdOf({ guildId: 'connect' }, list), 'connect');
  assert.deepEqual(G.memberIdsOf(G.byId(list, 'learn')), ['learn']);
});

test('参加の数は、新ギルドと旧ギルドの記録を合わせて読む', () => {
  const list = G.merge([], THREE);
  assert.deepEqual(G.memberIdsOf(G.byId(list, 'school')), ['school', 'learn', 'work']);
  assert.deepEqual(G.memberIdsOf(G.byId(list, 'park')), ['park', 'play', 'connect']);
  assert.deepEqual(G.memberIdsOf(G.byId(list, 'society')), ['society', 'web3']);
});

test('3ギルドの表示では、旧ギルドの言葉直し（sp_guilds/learn）は出さない。新しく足したギルドは出す', () => {
  const list = G.merge([{ id: 'learn', name: 'LEARN Guild 改' }, { id: 'art', code: '04', name: 'ART Guild' }], THREE);
  assert.deepEqual(list.map(g => g.id), ['school', 'park', 'society', 'art']);
});

test('知恵カードの棚：記録の LEARN・Emu は SCHOOL の棚に、5ギルドでは今までどおり', () => {
  assert.deepEqual(G.wisdomTags(THREE), ['SCHOOL', 'PARK', 'SOCIETY']);
  assert.equal(G.wisdomTagOf('LEARN', THREE), 'SCHOOL');
  assert.equal(G.wisdomTagOf('Emu', THREE), 'SCHOOL');
  assert.equal(G.wisdomTagOf('CONNECT', THREE), 'PARK');
  assert.equal(G.wisdomTagOf('WEB3', THREE), 'SOCIETY');
  assert.equal(G.wisdomTagOf('MONEY', THREE), 'その他');
  assert.equal(G.wisdomTagOf('Emu', PROD), 'LEARN');
  assert.equal(G.wisdomTagOf('CONNECT', PROD), 'CONNECT');
});

test('名前の札：どのIDでも、いま見せている名前を返す', () => {
  assert.equal(G.shortOf('work', THREE), 'SCHOOL');
  assert.equal(G.shortOf('work', PROD), 'WORK');
  assert.equal(G.shortOf('school', PROD), 'SCHOOL');
  assert.equal(G.legacyShortOf('connect'), 'CONNECT');
});

/* ───── index.html の中身そのままで、数え方を確かめる ───── */
const INDEX = fs.readFileSync(path.join(__dirname, '../../frontend/public/index.html'), 'utf8');

function membersFn(store, threeMode) {
  const src = INDEX.slice(INDEX.indexOf('async function _spGuildMembersOf(g, sub) {'),
                          INDEX.indexOf('/* ───── 完走したクエストを、パスポート本人の名義ぜんぶで拾う'));
  assert.ok(src.length > 100, '_spGuildMembersOf が見つかりません');
  const S = Object.assign({}, G, {
    memberIdsOf: g => G.memberIdsOf(g)
  });
  const ctx = vm.createContext({
    SpGuildStore: S, Promise, Set, String, encodeURIComponent,
    _spReadAll: async p => { if (!(p in store)) return null; return store[p]; }
  });
  vm.runInContext(src + '\nthis.f = _spGuildMembersOf;', ctx);
  return ctx.f;
}

test('index.html：同じ人が LEARN と WORK に入っていても SCHOOL では1人', async () => {
  const store = {
    'sp_guild_members/school/joins': [{ id: '0xNEW' }],
    'sp_guild_members/learn/joins': [{ id: '0xA' }, { id: '0xb' }],
    'sp_guild_members/work/joins': [{ id: '0xa' }]
  };
  const f = membersFn(store);
  const school = G.byId(G.merge([], THREE), 'school');
  const rows = await f(school, 'joins');
  assert.deepEqual(JSON.parse(JSON.stringify(rows.map(r => r.id.toLowerCase()).sort())), ['0xa', '0xb', '0xnew']);
});

test('index.html：どれか1つでも読めなかったら null（0人と書かない）', async () => {
  const store = { 'sp_guild_members/school/joins': [], 'sp_guild_members/learn/joins': [] };
  const f = membersFn(store);
  const school = G.byId(G.merge([], THREE), 'school');
  assert.equal(await f(school, 'joins'), null);
});

test('index.html：#001 LEARN の判定と日程クエストの判定は、記録のままのギルドで見る', () => {
  assert.ok(INDEX.includes("qRawGuildId === 'learn'"), '#001 LEARN の判定が、寄せたあとのIDで行われている');
  assert.ok(/_spEvCandidate\(Object\.assign\(\{\}, q, \{ guildId: qRawGuildId \}\)\)/.test(INDEX));
});
