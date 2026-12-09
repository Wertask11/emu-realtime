/* 2027：SchoolPark の3事業・20サービス（全12章 第3〜6章）。
   名前・数・提供状況・入口・本番の出し方を、本物のファイルで確かめる。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../../frontend/public/schoolpark/services-2027.js');
const PUB = path.join(__dirname, '../../frontend/public');
const PAGE_JS = fs.readFileSync(path.join(PUB, 'schoolpark/services-page.js'), 'utf8');
const INDEX = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const ANALYTICS = fs.readFileSync(path.join(PUB, 'emu-analytics.js'), 'utf8');

test('3事業のサービスは 4＋5＋11＝20（Method・Festival・Research は数えない）', () => {
  assert.deepEqual(S.BUSINESSES.map(b => b.id), ['school', 'park', 'society']);
  assert.deepEqual(S.BUSINESSES.map(b => b.services.length), [4, 5, 11]);
  assert.equal(S.counted().length, 20);
  assert.equal(S.byId('method').counted, false);
  assert.equal(S.byId('festival').counted, false);
});

test('採用されたサービス名（第4〜6章）', () => {
  const names = S.counted().map(s => s.name);
  assert.deepEqual(names, [
    'SchoolPark Bridge', 'SchoolPark Quest', 'SchoolPark WIL', 'SchoolPark Craft',
    'Journey', 'Lounge', 'Moments', 'Studio', 'Space',
    'EMUER', 'SchoolPark Passport', 'SchoolPark Wallet', 'SchoolPark DAO', 'SchoolPark Pay',
    'SchoolPark Partner', 'SchoolPark Finance', '冷蔵庫くん', 'SchoolPark AI Market', 'SchoolPark API', 'SchoolPark Next'
  ]);
  assert.deepEqual(S.BRANDS.map(b => b.name), ['Camellia', 'Heartoo']);
});

test('事業はギルドと対応する（ギルドと事業サービスは別のもの）', () => {
  assert.deepEqual(S.BUSINESSES.map(b => b.guild), ['school', 'park', 'society']);
});

test('暫定の価格は載せない（Pricing Master で一元管理）', () => {
  const text = JSON.stringify(S) + PAGE_JS;
  assert.ok(!/[0-9０-９,，]+\s*円/.test(text), '価格らしき表記がある');
  assert.ok(!/月額|年額/.test(text));
});

test('提供状況：Finance は研究、Heartoo は販売前（購入・予約を受け付けない）', () => {
  assert.equal(S.byId('finance').state, 'research');
  assert.equal(S.byId('heartoo').state, 'preparing');
  assert.match(S.byId('heartoo').note, /購入・予約を受け付けない/);
  assert.equal(S.byId('camellia').state, 'independent');
  assert.deepEqual(S.byId('camellia').entries, [], 'Camellia を Emu の会員・導線に統合している');
  ['wallet', 'pay', 'partner', 'api'].forEach(id => assert.notEqual(S.byId(id).state, 'available', id + ' を提供中にしている'));
});

test('WIL：必要な金銭報酬を EMUER で代わりにしない、を書いている', () => {
  assert.match(S.byId('wil').note, /EMUER で代わりにしない/);
  assert.deepEqual(S.WIL_STAGES, ['DISCOVER', 'SIMULATE', 'EXPERIENCE', 'PRACTICE', 'REFLECT', 'PORTFOLIO', 'EVOLVE']);
  assert.deepEqual(S.METHOD.map(m => m.en), ['WONDER', 'QUESTION', 'EXPLORE', 'IMAGINE', 'TRY', 'VERIFY', 'REFLECT', 'SHARE', 'EVOLVE']);
});

test('入口はすべて、画面の側に開き方がある', () => {
  const keys = new Set();
  S.all().concat(S.BRANDS).forEach(s => (s.entries || []).forEach(k => keys.add(k)));
  keys.forEach(k => assert.ok(PAGE_JS.includes('    ' + k + ': {'), k + ' の開き方が無い'));
});

test('入口が呼ぶ親の関数は、Emu に実在する', () => {
  const PUBJS = INDEX + fs.readFileSync(path.join(PUB, 'unified-navigation.js'), 'utf8')
    + fs.readFileSync(path.join(PUB, 'knowledge-lab/integration.js'), 'utf8')
    + fs.readFileSync(path.join(PUB, 'economy/entry.js'), 'utf8')
    + fs.readFileSync(path.join(PUB, 'reizo/mode-switch.js'), 'utf8');
  [/window\.openEmuKnowledgeLab\s*=/, /function openSpRoom\(/, /existing\b/, /window\.showEmuCity\s*=/,
   /window\.spCalendarOpen\s*=/, /function openSpPassport\(/, /id="myWalletButton"/, /window\.ReizoMode\s*=/,
   /window\.openReizoRequest\s*=/, /function closeSpRoom\(/, /window\.spGuildOpen\s*=/].forEach(re =>
    assert.match(PUBJS, re));
});

test('本番では承認まで出さない。Preview と ?sp2027=1 では出す', () => {
  assert.equal(S.RELEASE.approved, false);
  assert.equal(S.enabled({ host: 'emu-for-schoolpark.vercel.app', search: '' }), false);
  assert.equal(S.enabled({ host: 'emu-realtime-qzrq-git-claude-x-school-park.vercel.app', search: '' }), true);
  assert.equal(S.enabled({ host: 'emu-realtime-qzrq-36oggia2d-school-park.vercel.app', search: '' }), true);
  assert.equal(S.enabled({ host: 'schoolpark-emu.vercel.app', search: '' }), false);
  assert.equal(S.enabled({ host: 'emu-for-schoolpark.vercel.app', search: '?sp2027=1' }), true);
  assert.equal(S.enabled({ host: 'x-git-y', search: '?sp2027=0' }), false);
  assert.equal(S.enabled({ host: 'emu-for-schoolpark.vercel.app', search: '', approved: true }), true);
});

test('Emu の入口は、はじめは隠れている（hidden）。見せるのは _sp2027Reveal だけ', () => {
  const tags = INDEX.match(/<[a-z]+[^>]*data-sp2027[^>]*>/g) || [];
  assert.equal(tags.length, 7, 'サイドバー2・タブ・スマホのメニュー2・ホームの3事業・これからの予定');
  tags.forEach(t => assert.match(t, /\shidden[\s>]/, '最初から見えている: ' + t));
  assert.match(fs.readFileSync(path.join(PUB, 'emu-theme.css'), 'utf8'), /\[data-sp2027\]\[hidden\]\{display:none!important\}/);
});

test('計測は決まった語だけ（サービスID・入口）。全サービスIDが許可されている', () => {
  S.all().concat(S.BRANDS).forEach(s => assert.ok(ANALYTICS.includes("'" + s.id + "'"), s.id + ' が計測の許可にない'));
});

test('ホームの「これからの予定」：今日以降を日付順に3件。ログボ・中止の回・過去は出さない', () => {
  const vm = require('node:vm');
  const a = INDEX.indexOf('function sp2027AgendaPick(');
  const b = INDEX.indexOf('async function sp2027HomeAgenda(');
  const ctx = vm.createContext({ SP_CAL_KIND: { notice: '📢', bonus: '🎁', city: '🏙️' },
    _spCalGuild: () => ({ color: '#C2703D' }), String });
  vm.runInContext(INDEX.slice(a, b) + ';this.f=sp2027AgendaPick;', ctx);
  const idx = {
    siteEvents: [
      { date: '2026-12-01', end: '2026-12-31', kind: 'notice', title: '冬の投稿' },
      { date: '2026-12-09', kind: 'bonus', title: 'ログボ' },
      { date: '2026-12-05', kind: 'city', title: '過去' },
      { date: '2026-12-20', kind: 'city', title: '屋台の夜' }
    ],
    quests: [{ title: 'カフェ会', guildId: 'connect', sessions: [
      { date: '2026-12-12', start: '14:00' }, { date: '2026-12-10', start: '10:00', canceled: true }] }]
  };
  const got = JSON.parse(JSON.stringify(ctx.f(idx, '2026-12-08', 3)));
  assert.deepEqual(got.map(x => x.title), ['冬の投稿', 'カフェ会 の会', '屋台の夜']);
  assert.equal(got[0].date, '2026-12-08', '期間中のお知らせは今日の日付で並べる');
});

test('Passport の10分類と専門AI 10種（第6章）', () => {
  assert.deepEqual(S.PASSPORT_10.map(x => x.en), ['Identity', 'Experience', 'Knowledge & Wisdom', 'Skills', 'Achievements',
    'Credentials', 'Contribution', 'Portfolio', 'Endorsements', 'Rights']);
  S.PASSPORT_10.forEach(x => {
    if (x.state === 'available') assert.ok(x.page >= 1 && x.page <= 3, x.id + ' は記録のあるページを持つ');
    else assert.equal(x.page, 0, x.id + ' は準備中なのにページへ移れる');
  });
  assert.equal(S.AI_AGENTS.length, 10);
  assert.equal(S.AI_AGENTS[9].id, 'orchestrator');
});

test('Passport の10の記録は、承認前の本番では出さない', () => {
  const vm = require('node:vm');
  const a = INDEX.indexOf('function _spp2027TenHtml() {');
  const b = INDEX.indexOf('const SPP_PAGES = [');
  const run = enabled => {
    const ctx = vm.createContext({ window: { SpServices2027: Object.assign({}, S, { enabled: () => enabled }) },
      SpServices2027: Object.assign({}, S, { enabled: () => enabled }), String });
    vm.runInContext(INDEX.slice(a, b) + ';this.f=_spp2027TenHtml;', ctx);
    return ctx.f();
  };
  assert.equal(run(false), '');
  const html = run(true);
  assert.equal((html.match(/class="spp10-item"/g) || []).length, 10);
  assert.equal((html.match(/ disabled>/g) || []).length, 5, '準備中の5分類は押せない');
});
