'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { createRateLimit, SHARED } = require('./rate-limit');

function world() {
  let t = 1000;
  const limit = createRateLimit({ now: () => t });
  const go = (mw, req) => {
    let status = 200, body = null;
    mw({ headers: {}, ip: '10.0.0.1', ...req }, { status(s) { status = s; return this; }, json(b) { body = b; } }, () => {});
    return { status, body };
  };
  return { limit, go, pass: ms => { t += ms; } };
}
const from = (first, hop = '76.76.21.9') => ({ headers: { 'x-forwarded-for': `${first}, ${hop}, 10.0.0.1`, 'cf-connecting-ip': hop } });

test('同じ中継を通る別々の人は、枠を分け合わない', () => {
  const w = world(), mw = w.limit({ windowMs: 60000, max: 20, key: 'login' });
  for (let p = 1; p <= 20; p++) for (let i = 0; i < 20; i++) assert.equal(w.go(mw, from('203.0.113.' + p)).status, 200);
});
test('中継の番号が途中で変わっても、同じ人は同じ枠で数える', () => {
  const w = world(), mw = w.limit({ windowMs: 60000, max: 4, key: 'login' });
  const r = [1, 2, 3, 4, 5].map(i => w.go(mw, { ...from('203.0.113.1'), ip: '10.0.0.' + i }).status);
  assert.deepEqual(r, [200, 200, 200, 200, 429]);
});
test('時間がたてば、また使える。残り時間を返す', () => {
  const w = world(), mw = w.limit({ windowMs: 60000, max: 1, key: 'form' }), a = from('203.0.113.1');
  assert.equal(w.go(mw, a).status, 200); w.pass(1000);
  assert.deepEqual(w.go(mw, a), { status: 429, body: { error: 'RATE_LIMITED', retryAfterMs: 59000 } });
  w.pass(59000); assert.equal(w.go(mw, a).status, 200);
});
test('先頭の番号を毎回書き換えても、つないできた相手の枠で止まる', () => {
  const w = world(), mw = w.limit({ windowMs: 60000, max: 2, key: 'form' });
  let ok = 0; for (let i = 0; i < 200; i++) if (w.go(mw, from('198.51.100.' + i, '192.0.2.7')).status === 200) ok++;
  assert.equal(ok, 2 * SHARED);
  assert.equal(w.go(mw, from('203.0.113.1', '192.0.2.8')).status, 200);
});
test('ログイン済みは会員番号で数える。場所が変わっても同じ枠、同じ場所の別の会員は別の枠', () => {
  const w = world(), mw = w.limit({ windowMs: 60000, max: 1, key: 'x' });
  assert.equal(w.go(mw, { ...from('203.0.113.1'), identity: { uid: 'a' } }).status, 200);
  assert.equal(w.go(mw, { ...from('203.0.113.2'), identity: { uid: 'a' } }).status, 429);
  assert.equal(w.go(mw, { ...from('203.0.113.1'), identity: { uid: 'b' } }).status, 200);
});
test('用途ごとに別の枠。番号の見出しがなければ req.ip、by があれば by', () => {
  const w = world(), a = w.limit({ windowMs: 60000, max: 1, key: 'a' }), b = w.limit({ windowMs: 60000, max: 1, key: 'b' }), c = w.limit({ windowMs: 60000, max: 1, key: 'c', by: r => r.k });
  assert.equal(w.go(a, {}).status, 200); assert.equal(w.go(b, {}).status, 200); assert.equal(w.go(a, {}).status, 429);
  assert.equal(w.go(c, { k: '1' }).status, 200); assert.equal(w.go(c, { k: '2' }).status, 200); assert.equal(w.go(c, { k: '1' }).status, 429);
});
test('server.js は、使う所より前で作る（後で作ると、サーバーが起動できない）', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, 'server.js'), 'utf8');
  const made = s.indexOf('const rateLimit = require("./rate-limit").createRateLimit()');
  assert.ok(made > 0); assert.equal(s.search(/\brateLimit\b/) > made, true);
});
