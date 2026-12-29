'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('approved selection, external sale and return use the common qualification login', () => {
  let click, selection, opened, destination;
  const root = { dataset: {}, querySelector: () => ({append(){}}), replaceChildren() {}, addEventListener(event, listener) { click = listener; } };
  const context = vm.createContext({
    document: { createElement: () => ({}), getElementById: () => root, documentElement: { dataset: {} } },
    SPStartSelect: { config(options) { selection = options; }, open() {} },
    location: { hash: '', pathname: '/', assign(url) { destination = url; } },
    history: { replaceState() {} }, clearTimeout() {}, setTimeout() {},
    open(url) { opened = url; }
  });
  context.window = context;
  for (const name of ['js/pass-data.js', 'js/core.js', 'js/screens-entry.js', 'start.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../tools/phase02/web', name), 'utf8'), context);
  }
  function choose(go, extra = {}) {
    click({ preventDefault() {}, target: { closest: () => ({ dataset: { go, ...extra.dataset }, href: extra.href }) } });
  }
  selection.onStart();
  choose('03');
  assert.match(root.innerHTML, /公式パスを選ぶ/);
  choose('04/p1');
  choose('05/p1', { dataset: { item: '2' } });
  const item = context.SP.data.passes[0].items[2].url;
  assert.ok(root.innerHTML.includes(item));
  choose('05/returned', { href: item });
  assert.equal(opened, item);
  assert.equal(context.location.hash, 'seller-return');
  choose('08/linkpurchase');
  assert.equal(destination, '/login');
});
