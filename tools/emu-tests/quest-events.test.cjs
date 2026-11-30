'use strict';
/* 日程から参加するクエスト（11/30 オーナー：「CONNECT にこれはあってない」）。
   運営が日程を出す → 受ける → カレンダーで日を選ぶ（詳しくも出る）→ 会場／URL → 感想 → 運営が認めて完走。
   画面の中身（index.html の日程の欄）を取り出し、偽物の通信と記録で、ブラウザで動かして確かめる。 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { readHtml } = require('../year-goals-tests/extract.cjs');

const INDEX = readHtml('frontend/public/index.html');
const DAO = readHtml('frontend/public/schoolpark/dao.html');
const ADMIN = readHtml('frontend/public/membership-admin.html');
const START = '/* ═══ 日程から参加するクエスト（11/30 オーナー：CONNECT #004 カフェ会・勉強会） ═══';
const END = '/* ═══ ここまで：日程とカレンダー ═══ */';
const BLOCK = INDEX.slice(INDEX.indexOf(START), INDEX.indexOf(END) + END.length);
const ADMIN_JS = fs.readFileSync(path.join(__dirname, '../../frontend/public/quest-events-admin.js'), 'utf8');

let browser;
before(async () => { browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }); });
after(async () => { await browser?.close(); });

/* 来週の日付（JST）。過去にならないように、いまから日を足して作る */
const day = (n) => new Date(Date.now() + 9 * 3600000 + n * 86400000).toISOString().slice(0, 10);
const SESSIONS = () => [
  { id: 's_aaaaaaaaaa', date: day(7), start: '14:00', end: '16:00', title: 'カフェ会', what: '近況と、やってみたいこと', mode: 'real', place: '〇〇カフェ', mapUrl: 'https://maps.example.com/x', note: '初めての人も歓迎', canceled: false, joined: 2, hasUrl: false },
  { id: 's_bbbbbbbbbb', date: day(9), start: '20:00', end: '21:00', title: '勉強会', what: '', mode: 'online', place: '', mapUrl: '', note: '', canceled: false, joined: 0, hasUrl: true },
  { id: 's_cccccccccc', date: day(-3), start: '14:00', end: '16:00', title: 'カフェ会', what: '', mode: 'real', place: '駅前', mapUrl: '', note: '', canceled: false, joined: 1, hasUrl: false }
];

async function page() {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.setContent('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body></body></html>');
  await pg.evaluate(({ block, sessions }) => {
    window.__seen = { commits: {}, logs: [], deleted: 0, asked: [], alerts: [] };
    window.SpQuestStore = { isFounder: (q) => q.id === 'founder-quest-000' };
    window._emuEsc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    window.spPassportLoad = async () => ({ addr: '0xme', name: 'わたし' });
    window.emuAsk = async (t) => { __seen.asked.push(t); return true; };
    window.alert = (t) => __seen.alerts.push(String(t));
    window.emuAuthHeaders = async () => ({});
    window._spSoon = async (p) => ({ ok: true, value: await p });
    window._spMemoDrop = () => {};
    window._spPendingQuestLogs = new Map();
    window._spQuestBusy = false;
    window._spLogSave = async (qid, data) => { __seen.logs.push(data); return { id: 'l' + __seen.logs.length }; };
    window._spRestDoc = async (p) => { const id = decodeURIComponent(p.split('/').pop()); return __seen.commits[id] ? Object.assign({}, __seen.commits[id]) : null; };
    window.fbLib = { doc: (db, a, b, c, id) => ({ id }), setDoc: async (ref, row) => { __seen.commits[ref.id] = row; }, deleteDoc: async (ref) => { __seen.deleted++; delete __seen.commits[ref.id]; } };
    window.db = {};
    window.spDaoLoadQuests = async () => {};
    window.fetch = async (url) => {
      if (/\/mine$/.test(url)) return { ok: true, json: async () => ({ taken: true, session: Object.assign({}, sessions[1], { url: 'https://meet.example.com/zz' }) }) };
      return { ok: true, json: async () => ({ enabled: true, sessions, december: { name: '挑戦納めカレンダー', month: sessions[0].date.slice(0, 7), normalEmuer: 20,
        special: [{ date: sessions[0].date, name: '週末のクエストDay', emuer: 60, jpyc: 10 }] } }) };
    };
    /* index.html の日程の欄（const / let を window に出すため、そのまま script として足す） */
    const s = document.createElement('script');
    s.textContent = block + '\nwindow.__ev = { _spEvShape, _spEvIs, _spEvLabel, _spEvRender, _spCalRender, get state() { return _spEv; }, get cal() { return _spCal; } };';
    document.head.appendChild(s);
  }, { block: BLOCK, sessions: SESSIONS() });
  return { ctx, pg, errors };
}

test('CONNECT #004 は日程から参加する形。ほかのクエストは今までどおり（運営が日程を出したときだけ）', async () => {
  const { ctx, pg, errors } = await page();
  try {
    const r = await pg.evaluate(() => ({
      c004: __ev._spEvIs({ id: 'q4', series: 'general', questNumber: 4, guildId: 'connect' }, { enabled: false }),
      fest: __ev._spEvIs({ id: 'q9', series: 'special', questNumber: 2, guildId: 'connect' }, { enabled: false }),
      festOn: __ev._spEvIs({ id: 'q9', series: 'special', questNumber: 2, guildId: 'connect' }, { enabled: true }),
      work: __ev._spEvIs({ id: 'q2', series: 'general', questNumber: 2, guildId: 'work' }, { enabled: true }),
      play: __ev._spEvIs({ id: 'q3', series: 'general', questNumber: 3, guildId: 'play' }, { enabled: false }),
      playOn: __ev._spEvIs({ id: 'q3', series: 'general', questNumber: 3, guildId: 'play' }, { enabled: true })
    }));
    assert.deepEqual(r, { c004: true, fest: false, festOn: true, work: false, play: false, playOn: true }, 'PLAY も運営が日程を出したら日程から参加する形');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('受ける → カレンダーで日を選ぶ：その日の詳しい内容が出て、選ぶと受けた印に回が付き、「やってみた（どの回に出るか）」が残る', async () => {
  const { ctx, pg, errors } = await page();
  try {
    await pg.evaluate(() => window.spQuestEventOpen('q4', { state: { quests: [{ id: 'q4', title: 'カフェ会・勉強会に参加する', eventMode: true }] } }));
    await pg.waitForSelector('#spEvModal .ev-grid');
    /* 最初は、いちばん近い会の日が選ばれていて、詳しい内容が出る */
    const detail = await pg.locator('#spEvModal .ev-list').innerText();
    assert.match(detail, /14:00〜16:00　カフェ会/);
    assert.match(detail, /やること：近況と、やってみたいこと/);
    assert.match(detail, /会場：〇〇カフェ/);
    assert.match(detail, /2人が参加予定/);
    /* 12月の挑戦納めカレンダー（ログインボーナスの特別な日）も重ねて出す（11/30） */
    assert.match(detail, /🎄 週末のクエストDay：この日のログインボーナス \+60 EMUER ＋ 10 JPYC/);
    assert.equal(await pg.locator('#spEvModal .ev-d.tone-special').count(), 1);
    /* 11/30 オーナー「変。そのまま入れればいい」：告知画像と同じマス（毎日の +20 EMUER・特別な日の名前と JPYC の札・上の帯） */
    /* スマホ幅では名前と単位を隠す（中身はある）。中身で確かめる */
    const cell = await pg.locator('#spEvModal .ev-d.tone-special').textContent();
    assert.match(cell.replace(/\s+/g, ''), /週末のクエストDay.*10JPYC\+60EMUER/);
    assert.match(await pg.locator('#spEvModal .ev-d.tone-dec').first().textContent(), /\+20EMUER/);
    assert.match(await pg.locator('#spEvModal .ev-banner').innerText(), /毎日ログインで 最大 \d+ EMUER（ふだん \+1 → \+20）/);
    /* 空きのマスに .empty を使わない（絵本のテーマの .empty が当たって1段目が 220px に伸びた） */
    assert.equal(await pg.locator('#spEvModal .empty').count(), 0);
    assert.equal(await pg.locator('#spEvModal .ev-list a[href="https://maps.example.com/x"]').count(), 1, '会場の地図');
    assert.ok(await pg.locator('#spEvModal .ev-d.has').count() >= 1, '会のある日に印');
    await pg.click('#spEvModal [data-ev-join="s_aaaaaaaaaa"]');
    await pg.waitForFunction(() => __seen.alerts.length > 0);
    const seen = await pg.evaluate(() => __seen);
    assert.equal(seen.commits['0xme'].sessionId, 's_aaaaaaaaaa');
    assert.equal(seen.commits['0xme'].name, 'わたし');
    assert.ok(!('approved' in seen.commits['0xme']), '自分で認めた印は付けない');
    assert.equal(seen.logs.length, 1);
    assert.equal(seen.logs[0].kind, 'やってみた');
    assert.match(seen.logs[0].body, /^参加する回：\d+\/\d+（.） 14:00〜16:00 カフェ会（リアル：〇〇カフェ）$/);
    assert.match(seen.alerts[0], /参加する日を選びました/);
    assert.equal(await pg.locator('#spEvModal').isHidden(), true);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('日を変える：同じ受けた時刻のまま回だけ変わる。完走したあとは変えられない。終わった回・オンラインのURLは選んだ人だけ', async () => {
  const { ctx, pg } = await page();
  try {
    await pg.evaluate(() => { __seen.commits['0xme'] = { name: 'わたし', tookAt: 111, sessionId: 's_aaaaaaaaaa' }; });
    const app = { state: { quests: [{ id: 'q4', eventMode: true }] } };
    await pg.evaluate((a) => window.spQuestEventOpen('q4', a), app);
    await pg.waitForSelector('#spEvModal .ev-grid');
    assert.match(await pg.locator('#spEvModal .ev-list').innerText(), /✓ あなたの参加する回/);
    /* オンラインの日を開く：選んでいない人には URL を出さない */
    await pg.evaluate(() => { __ev.state.day = __ev.state.data.sessions[1].date; __ev._spEvRender(); });
    const online = await pg.locator('#spEvModal .ev-list').innerText();
    assert.match(online, /URLは参加する人だけに出ます/);
    assert.doesNotMatch(online, /meet\.example\.com/);
    await pg.click('#spEvModal [data-ev-join="s_bbbbbbbbbb"]');
    await pg.waitForFunction(() => __seen.alerts.length > 0);
    const s1 = await pg.evaluate(() => __seen);
    assert.equal(s1.commits['0xme'].sessionId, 's_bbbbbbbbbb');
    assert.equal(s1.commits['0xme'].tookAt, 111, '受けた時刻はそのまま');
    assert.equal(s1.deleted, 1, '本人は受けた印を書き換えられないので、外してから受け直す');
    assert.match(s1.logs[0].body, /^参加する回を変えました：/);
    /* 終わった回には「参加する」を出さない */
    await pg.evaluate((a) => window.spQuestEventOpen('q4', a), app);
    await pg.waitForSelector('#spEvModal .ev-grid');
    await pg.evaluate(() => { __ev.state.month = Number(__ev.state.data.sessions[2].date.slice(0, 4)) * 12 + Number(__ev.state.data.sessions[2].date.slice(5, 7)) - 1; __ev.state.day = __ev.state.data.sessions[2].date; __ev._spEvRender(); });
    assert.match(await pg.locator('#spEvModal .ev-list').innerText(), /終わった回です/);
    assert.equal(await pg.locator('#spEvModal [data-ev-join="s_cccccccccc"]').count(), 0);
    /* 完走したら変えられない */
    await pg.evaluate(() => { __seen.commits['0xme'].approved = true; __seen.alerts = []; });
    await pg.evaluate((a) => window.spQuestEventOpen('q4', a), app);
    await pg.waitForSelector('#spEvModal .ev-grid');
    assert.equal(await pg.locator('#spEvModal [data-ev-join]').count(), 0);
  } finally { await ctx.close(); }
});

test('詳細の欄：手順は「① 参加する日を選ぶ」「② 会に参加して、感想を出す」。選んだ回・オンラインのURL（選んだ本人に）を出す', async () => {
  const { ctx, pg } = await page();
  try {
    const r = await pg.evaluate(() => __ev._spEvShape({ id: 'q4', series: 'general', questNumber: 4, guildId: 'connect' },
      { id: '0xme', sessionId: 's_bbbbbbbbbb' }, true, false, [{ kind: 'やってみた' }]));
    assert.equal(r.eventMode, true);
    assert.deepEqual(r.reportSteps.map((x) => x.head), ['① 参加する日を選ぶ', '② 会に参加して、感想を出す']);
    assert.equal(r.reportSteps[0].markShow, 'inline');
    assert.equal(r.reportSteps[1].markShow, 'none');
    assert.match(r.evMineLabel, /20:00〜21:00 勉強会/);
    assert.equal(r.evUrl, 'https://meet.example.com/zz');
    assert.equal(r.evNext.length, 2, '終わった回は「これから」に出さない');
    assert.match(r.evNext[0].where, /🎄 週末のクエストDay$/);
    assert.equal(r.firstStepLabel, '① 参加する日を選ぶ');
    const none = await pg.evaluate(() => __ev._spEvShape({ id: 'q4', series: 'general', questNumber: 4, guildId: 'connect' }, null, false, false, []));
    assert.equal(none.evMineShow, false);
    assert.equal(none.evUrl, '');
  } finally { await ctx.close(); }
});

test('つながり：受けるボタン・① はカレンダーを開き、② は「感想を出す」。会の前には感想を出せない', () => {
  assert.ok(DAO.includes("commit: done ? this.openExp(e.id) : (e.eventMode && !on) ? this.evPick(e.id) : this.commit(e.id),"));
  assert.ok(DAO.includes("evPick(id){ return (ev) => { if(ev) ev.stopPropagation(); try { window.parent.spQuestEventOpen(id, this); } catch (e) {} }; }"));
  assert.ok(DAO.includes("if (e.eventMode) window.parent.spQuestEventOpen(e.id, this); else window.parent.spQuestLog(e.id, 'やってみた', this);"));
  assert.ok(INDEX.includes("まだ会の前です（"));
  assert.ok(DAO.includes('<sc-if value="{{ cur.eventMode }}">'));
  assert.ok(DAO.includes('evOpen: () => { try { window.parent.spQuestEventOpen(e.id, this); } catch (err) {} },'));
  assert.ok(DAO.includes('>オンラインで参加する（URLを開く）</a>'));
  assert.ok(ADMIN.includes('<script src="/quest-events-admin.js" defer></script>'));
  assert.ok(ADMIN.includes('window.questEventsAdminApi = function (path, options) { return api("/api/schoolpark/quest-events" + path, options); };'));
});

test('管理画面：CONNECT のクエストを選び、日付・時間・やること・場所を入れて足す。参加する人がいる回は「中止」だけ', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  try {
    await pg.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="tab-schoolpark"></div></body></html>');
    await pg.evaluate(() => {
      window.__puts = [];
      window.confirm = () => true;
      window.questEventsListQuests = async () => [
        { id: 'w2', guildId: 'work', series: 'general', questNumber: 2, title: '仕事' },
        { id: 'q4', guildId: 'connect', series: 'general', questNumber: 4, title: 'カフェ会・勉強会に参加する' },
        { id: 'fest', guildId: 'connect', series: 'special', questNumber: 2, title: '解剖フェス' },
        { id: 'q3', guildId: 'play', series: 'general', questNumber: 3, title: '自分の町で、ゴミを拾う' }];
      let sessions = [{ id: 's_aaaaaaaaaa', date: '2026-12-07', start: '14:00', end: '16:00', title: 'カフェ会', mode: 'real', place: '〇〇カフェ', what: '', url: '', mapUrl: '', note: '', canceled: false }];
      window.questEventsAdminApi = async (p, o) => {
        if (o && o.method === 'PUT') { __puts.push(o.body); sessions = o.body.sessions.map((s, i) => Object.assign({ id: s.id || 's_new' + i + 'xxxxx', canceled: false }, s)); return { sessions }; }
        return { sessions, people: [{ addr: '0x' + '1'.repeat(40), name: '天輝', sessionId: 's_aaaaaaaaaa', approved: false }],
          december: { name: '挑戦納めカレンダー', month: '2026-12', normalEmuer: 20, special: [{ date: '2026-12-07', name: '週末のクエストDay', emuer: 60, jpyc: 10 }] } };
      };
    });
    await pg.addScriptTag({ content: ADMIN_JS });
    await pg.click('#qevLoad');
    await pg.waitForSelector('[data-qev-edit]');
    const opts = await pg.locator('#qevQuest option').allInnerTexts();
    assert.deepEqual(opts, ['CONNECT｜一般 #004 カフェ会・勉強会に参加する', 'CONNECT｜特殊 #002 解剖フェス', 'PLAY｜一般 #003 自分の町で、ゴミを拾う'], 'PLAY と CONNECT のクエスト（WORK は出さない）。#004 が先');
    const body = await pg.locator('#qevBody').innerText();
    assert.match(body, /参加する人 1人：天輝/);
    assert.match(body, /🎄 週末のクエストDay/, '挑戦納めの特別な日に置いた回に印');
    assert.equal(await pg.locator('[data-qev-del]').count(), 0, '参加する人がいる回は消せない');
    /* 11/30 オーナー「管理画面のカレンダー小さすぎる」：日付は画面の中の大きなカレンダーで押して選ぶ */
    assert.ok(await pg.locator('#qevCal .qev-day').count() >= 28, '月の日がボタンで並ぶ');
    const h = await pg.locator('#qevCal .qev-day').first().boundingBox();
    assert.ok(h.height >= 48, '押しやすい大きさ：' + h.height);
    await pg.click('#qevCal [data-qev-month="1"]');
    const want = await pg.evaluate(() => { const t = new Date(Date.now() + 9 * 3600000); const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 14)); return d.toISOString().slice(0, 10); });
    await pg.click('#qevCal [data-qev-day="' + want + '"]');
    assert.match(await pg.locator('#qevCal .qev-picked').innerText(), /選んだ日：\d+月14日/);
    await pg.fill('#qevStart', '20:00');
    await pg.fill('#qevEnd', '21:00');
    await pg.fill('#qevTitle', '勉強会');
    await pg.click('[data-qev-mode="online"]');
    assert.equal(await pg.locator('#qevPlace').isVisible(), false, 'オンラインのときは会場の欄を隠す');
    await pg.fill('#qevUrl', 'https://meet.example.com/abc');
    await pg.click('#qevSave');
    await pg.waitForFunction(() => __puts.length === 1);
    const sent = await pg.evaluate(() => __puts[0]);
    assert.equal(sent.sessions.length, 2);
    const want2 = await pg.evaluate(() => { const t = new Date(Date.now() + 9 * 3600000); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 14)).toISOString().slice(0, 10); });
    assert.deepEqual(sent.sessions[1], { date: want2, start: '20:00', end: '21:00', title: '勉強会', what: '', mode: 'online', place: '', mapUrl: '', url: 'https://meet.example.com/abc', note: '' });
    await pg.click('[data-qev-cancel="s_aaaaaaaaaa"]');
    await pg.waitForFunction(() => __puts.length === 2);
    assert.equal(await pg.evaluate(() => __puts[1].sessions[0].canceled), true);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('Emu のカレンダー：お知らせ・ログインボーナスの日・PLAY と CONNECT の会が全部並び、会はその場で参加できる', async () => {
  const { ctx, pg, errors } = await page();
  try {
    await pg.evaluate(() => {
      const d = (n) => new Date(Date.now() + 9 * 3600000 + n * 86400000).toISOString().slice(0, 10);
      window.__idx = {
        december: { name: '挑戦納めカレンダー', month: d(5).slice(0, 7), normalEmuer: 20, special: [{ date: d(5), name: '週末のクエストDay', emuer: 60, jpyc: 10 }] },
        siteEvents: [{ id: 'e_a', date: d(5), end: '', time: '12:00〜', kind: 'notice', title: 'メンテナンスあけ', detail: '再開します' },
          { id: 'e_b', date: d(4), end: d(6), time: '', kind: 'city', title: 'City に雪', detail: '' }],
        quests: [
          { questId: 'q4', title: 'カフェ会・勉強会に参加する', guildId: 'connect', series: 'general', questNumber: 4, sessions: [{ id: 's_aaaaaaaaaa', date: d(5), start: '14:00', end: '16:00', title: 'カフェ会', mode: 'real', place: '〇〇カフェ', joined: 1, canceled: false }] },
          { questId: 'q3', title: '自分の町で、ゴミを拾う', guildId: 'play', series: 'general', questNumber: 3, sessions: [{ id: 's_pppppppppp', date: d(5), start: '9:00', end: '10:00', title: 'ゴミ拾い', mode: 'real', place: '〇〇公園', joined: 0, canceled: false }] }]
      };
      const base = window.fetch;
      window.fetch = async (url) => (/quest-events\/\?t=/.test(url) ? { ok: true, json: async () => __idx }
        : /quest-events\/q3/.test(url) ? { ok: true, json: async () => ({ enabled: true, sessions: __idx.quests[1].sessions }) } : base(url));
    });
    await pg.evaluate(() => window.spCalendarOpen(null));
    await pg.waitForSelector('#spCalModal .ev-grid');
    await pg.evaluate(() => { const d = new Date(Date.now() + 9 * 3600000 + 5 * 86400000).toISOString().slice(0, 10); __ev.cal.month = Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1; __ev.cal.day = d; __ev._spCalRender(); });
    const t = await pg.locator('#spCalModal .ev-list').innerText();
    assert.match(t, /🎄 週末のクエストDay：この日のログインボーナス \+60 EMUER ＋ 10 JPYC/);
    assert.match(t, /📢 メンテナンスあけ/);
    assert.match(t, /🏙️ City に雪/, '何日か続くお知らせも、その間の日に出る');
    assert.match(t, /CONNECT[\s\S]*カフェ会[\s\S]*PLAY[\s\S]*ゴミ拾い|PLAY[\s\S]*ゴミ拾い[\s\S]*CONNECT[\s\S]*カフェ会/);
    assert.equal(await pg.locator('#spCalModal [data-cal-join]').count(), 2, 'PLAY と CONNECT の会に、参加のボタン');
    /* PLAY の会にカレンダーからそのまま参加する（受けた印に回が付き、「やってみた」が残る） */
    await pg.click('#spCalModal [data-cal-join="s_pppppppppp"]');
    await pg.waitForFunction(() => __seen.alerts.length > 0);
    const seen = await pg.evaluate(() => __seen);
    assert.equal(seen.commits['0xme'].sessionId, 's_pppppppppp');
    assert.match(seen.logs[0].body, /^参加する回：.*ゴミ拾い（リアル：〇〇公園）$/);
    await pg.waitForFunction(() => /✓ あなたの参加する回/.test(document.querySelector('#spCalModal .ev-list').innerText));
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('入口：アカウントのメニュー・PLAY と CONNECT のギルド・キーボード（9）からカレンダーを開ける', () => {
  assert.ok(INDEX.includes('onclick="closeAccountMenu(); window.spCalendarOpen && window.spCalendarOpen()">📅 カレンダー</button>'));
  assert.equal((DAO.match(/onClick="\{\{ gs\.openCal \}\}"/g) || []).length, 2, 'PLAY と CONNECT の画面');
  assert.ok(DAO.includes("openCal: () => { try { window.parent.spCalendarOpen(this); } catch (e) {} },"));
  const KEYS = fs.readFileSync(path.join(__dirname, '../../frontend/public/shortcut-keys.js'), 'utf8');
  assert.ok(KEYS.includes("'9': 'calendar'"));
});
