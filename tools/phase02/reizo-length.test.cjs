'use strict';
/* 冷蔵庫くんへの質問は、1000 字まで最後の 1 字まで届く（2026-12-28 第1回監査 A1-011）。画面の部品の組み立てをそのまま取り出して動かす */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, 'web/hud/reizo-agent.js'), 'utf8'), a = src.indexOf('  var FLOORS ='), b = src.indexOf('  window.SPReizoAgent = {');
const context = new Function('known', src.slice(a, b) + '; return context;');
test('1・400・401・870・1000 字の質問が、施設の質問でも、最後まで入る。全体は 1000 字まで', () => {
  assert.ok(a > 0 && b > a);
  const places = [{ id: 'a', name: 'テーマ展示', b: 'eS', f: '1F', text: 'テーマ展示が見られるよ' }, { id: 'b', name: '知恵の樹', b: 'eS', f: '1F', text: '水やりができるよ' }];
  for (const list of [[], places]) for (const head of ['', '施設の一覧 ']) for (const n of [1, 400, 401, 870, 990, 1000]) {
    const q = (head + 'あ'.repeat(1000)).slice(0, Math.max(0, n - 4)) + 'おわり？'.slice(0, Math.min(4, n)), out = context(() => list)(q);
    assert.ok(out.endsWith(q), n + head); assert.ok(out.length <= 1000, String(out.length)); if (list.length && n <= 401) assert.match(out, /^【参考/);
  }
});
