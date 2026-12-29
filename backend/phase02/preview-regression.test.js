'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createTutorialStore } = require('./tutorial-store');
const { createLiveReaders } = require('../../tools/phase02/protected-preview.cjs');

test('preview tutorial rejects skip-ahead, altered replay, and progress after skip', () => {
  const store = createTutorialStore();
  const request = (action, step) => ({ action, step, requestId: randomUUID() });
  assert.equal(store.apply('owner', request('finish', 14)).saved, false);
  assert.equal(store.apply('owner', request('progress', 8)).saved, false);
  const first = request('progress', 1);
  assert.equal(store.apply('owner', first).saved, true);
  assert.equal(store.apply('owner', first).saved, true);
  assert.equal(store.apply('owner', { ...first, step: 2 }).saved, false);
  assert.equal(store.apply('owner', request('skip', 1)).saved, true);
  assert.equal(store.apply('owner', request('progress', 2)).saved, false);
  assert.deepEqual(store.view('owner'), { firstVisit: false });
  assert.deepEqual(store.view('other'), { firstVisit: true, tutorialStep: 1 });
});

test('live reader requires active canonical Passport, not only the account copy', async () => {
  const id = 'SP-1111-1111-1111-1111';
  const str = value => ({ stringValue: value });
  let fields = { spid: str(id), status: str('active') };
  let available = true;
  const readers = createLiveReaders(async url => {
    if (url.includes('/ches_verified_accounts/')) return { ok: true, status: 200, json: async () => ({ fields: { spid: str(id) } }) };
    assert.ok(url.endsWith('/sp_identities/' + id));
    return { ok: available, status: available ? 200 : 403, json: async () => ({ fields }) };
  });
  assert.equal((await readers.readAccount('test', 'owner')).passportId, id);
  fields = { ...fields, status: str('disabled') };
  assert.equal(await readers.readAccount('test', 'owner'), null);
  fields = { spid: str(id), status: str('active'), duplicateReview: { booleanValue: true } };
  assert.equal(await readers.readAccount('test', 'owner'), null);
  available = false;
  await assert.rejects(readers.readAccount('test', 'owner'), /passport_unreadable/);
});
