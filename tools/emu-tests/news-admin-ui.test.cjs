/* 運営画面の「お知らせ管理」タブ（frontend/public/news-admin.js）。書いた文字は HTML にせず出し、まだ出せない掲載先は選べないこと。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const at = f => path.join(__dirname, '../..', f);
const html = fs.readFileSync(at('frontend/public/membership-admin.html'), 'utf8'), js = fs.readFileSync(at('frontend/public/news-admin.js'), 'utf8');
const { TARGETS, LIVE_TARGETS, CATEGORIES, SERVICES } = require(at('backend/site-news.js'));

test('お問い合わせの隣にタブがあり、画面と道具がつながっている', () => {
  assert.match(html, /<button data-tab="contacts">お問い合わせ<\/button>\s*<button data-tab="news">📰 お知らせ管理<\/button>/);
  for (const x of ['<section id="tab-news" class="hide"></section>', '<script src="/news-admin.js" defer></script>', 'news: () => window.renderNews()', 'window.siteNewsAdminApi = function']) assert.ok(html.includes(x), x);
});

test('一覧では、書いた文字を HTML にしない', async () => {
  const el = { innerHTML: '', querySelector: () => ({}), querySelectorAll: () => [] };
  const ctx = { window: { addEventListener() {}, siteNewsAdminApi: async () => ({ home: 'https://example.com', categories: CATEGORIES, services: SERVICES, targets: Object.keys(TARGETS).map(id => ({ id, label: TARGETS[id], live: LIVE_TARGETS.includes(id) })),
    rows: [{ id: 'x', title: '<img src=x onerror=alert(1)>', category: 'update', state: 'public', date: '', media: [], services: [], targets: ['home'] }] }) },
    document: { getElementById: () => el, createElement: () => ({}), head: { appendChild() {} } }, localStorage: { getItem: () => null } };
  vm.runInNewContext(js, ctx); await ctx.window.renderNews();
  assert.ok(el.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;')); assert.ok(!el.innerHTML.includes('<img src=x'));
  assert.deepEqual(LIVE_TARGETS, ['home'], 'ほかのサービスは、出す側ができてから足す');
});
