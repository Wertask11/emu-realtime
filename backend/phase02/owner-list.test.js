'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
test('the City and the Emu have the same operators', () => {
  const src = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8'), from = src.indexOf('const SP_OWNER_ADDRESSES'), to = src.indexOf('\n', src.indexOf('SP_OWNER_ADDRESSES.push', from));
  const emu = [...src.slice(from, to).matchAll(/0x[0-9a-f]{40}/gi)].map(x => x[0].toLowerCase()).sort();
  const { OWNER_ADDRESSES } = require('../../tools/phase02/protected-preview.cjs');
  assert.equal(emu.length, 4); assert.deepEqual([...OWNER_ADDRESSES].map(a => a.toLowerCase()).sort(), emu);
});
