/* 2027：活動のかたち（全12章 Q7-7）。現実／オンライン／ハイブリッド・地域・場所・条件・参加費の種類。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Q = require('../../frontend/public/schoolpark/quest-store.js');
const PUB = path.join(__dirname, '../../frontend/public');

test('決まった形に整える。かたちが無ければ置かない（これまでのクエストは何も出さない）', () => {
  assert.equal(Q.normalizeActivity(null), null);
  assert.equal(Q.normalizeActivity({ area: '福岡' }), null);
  assert.equal(Q.normalizeActivity({ mode: 'space' }), null);
  assert.deepEqual(Q.normalizeActivity({ mode: 'offline', area: ' 福岡市 ', place: 'x'.repeat(500), fee: 'gold', conditions: 'a\nb' }),
    { mode: 'offline', area: '福岡市', place: 'x'.repeat(120), fee: '', conditions: 'a b' });
  assert.equal(Q.activityView({}).show, false);
});

test('表示：かたち・地域と場所・参加費の種類・条件', () => {
  const v = Q.activityView({ activity: { mode: 'hybrid', area: '福岡市', place: '中央公園', fee: 'free', conditions: '雨天中止' } });
  assert.deepEqual(v, { show: true, mode: 'ハイブリッド', where: '福岡市・中央公園', fee: '無料', conditions: '雨天中止' });
});

test('金額は持たない（料金は Pricing Master）', () => {
  assert.deepEqual(Object.keys(Q.normalizeActivity({ mode: 'online', price: 3000, fee: 'paid' })).sort(),
    ['area', 'conditions', 'fee', 'mode', 'place']);
});

async function create(data) {
  const S = new Map();
  const fb = {
    collection: (db, name) => ({ name }), doc: (a, b, c) => (typeof b === 'string' ? { path: b + '/' + c } : { path: a.name + '/new', id: 'new' }),
    runTransaction: async (db, fn) => fn({ get: async r => ({ exists: () => S.has(r.path) }), set: (r, d) => S.set(r.path, d) })
  };
  await Q.createQuest(fb, {}, Object.assign({ series: 'general', questNumber: 9, branch: 0, stage: '', title: 't' }, data));
  return S.get('sp_quests/new');
}

test('クエストを出すとき：かたちがあれば整えて置き、無ければ欄ごと置かない', async () => {
  const a = await create({ activity: { mode: 'offline', area: '福岡', fee: 'reward', extra: 'x' } });
  assert.deepEqual(a.activity, { mode: 'offline', area: '福岡', place: '', fee: 'reward', conditions: '' });
  const b = await create({ activity: { mode: '' } });
  assert.equal('activity' in b, false);
  const c = await create({});
  assert.equal('activity' in c, false);
});

test('画面：カードの札と詳細の欄、管理画面の入力欄がある', () => {
  const dao = fs.readFileSync(path.join(PUB, 'schoolpark/dao.html'), 'utf8');
  const index = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const admin = fs.readFileSync(path.join(PUB, 'membership-admin.html'), 'utf8');
  assert.match(dao, /\{\{ e\.activityMode \}\}/);
  assert.match(dao, /\{\{ cur\.activityConditions \}\}/);
  assert.match(index, /activityShow: SpQuestStore\.activityView\(q\)\.show/);
  ['aqMode', 'aqArea', 'aqPlace', 'aqFee', 'aqConditions'].forEach(id => assert.ok(admin.includes('id="' + id + '"'), id));
});
