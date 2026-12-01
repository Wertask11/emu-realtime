'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { makeFirestore } = require('./fake-firestore');
const { createOnboardingObserver } = require('./onboarding-observer');
async function setup() {
  const db = makeFirestore(); const app = express(); app.use(express.json());
  app.use(createOnboardingObserver({ db, now: () => 100 }));
  app.post(['/api/knowledge-lab/compare', '/api/knowledge-lab/ai/mix', '/api/emu/gifts/cheer'], (req, res) => {
    if (req.body.authenticated) req.identity = { uid: 'fixture' };
    res.status(req.body.status || 200).json(req.body.reply);
  });
  const server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  const call = async (path, reply, status = 200, authenticated = true) => {
    const r = await fetch('http://127.0.0.1:' + server.address().port + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reply, status, authenticated }) });
    await r.json(); await new Promise(r => setTimeout(r, 20)); return r;
  };
  return { db, call, close: () => server.close() };
}
test('Only successful authenticated comparison/mix results issue adventure receipts; no text copied', async () => {
  const t = await setup();
  try {
    await t.db.collection('sp_onboarding').doc('fixture').set({ steps: { s08: 1 } });
    await t.call('/api/knowledge-lab/compare', { sources: [{ title: 'private must not be logged' }, {}] }, 403);
    await t.call('/api/knowledge-lab/compare', { sources: [{}, {}] }, 200, false);
    assert.deepEqual(t.db._dump('sp_onboarding_actions'), {});
    await t.call('/api/knowledge-lab/compare', { sources: [{ title: 'private must not be logged' }, {}] });
    let rows = Object.values(t.db._dump('sp_onboarding_actions')); assert.equal(rows.length, 1); assert.equal(rows[0].step, 's09');
    assert.ok(!JSON.stringify(rows).includes('private must not'));
    await t.call('/api/knowledge-lab/ai/mix', { state: 'generating', sources: [{}, {}] });
    assert.equal(Object.values(t.db._dump('sp_onboarding_actions')).length, 1);
    await t.call('/api/knowledge-lab/ai/mix', { state: 'complete', id: 'run1', sources: [{}, {}] });
    rows = Object.values(t.db._dump('sp_onboarding_actions')); assert.equal(rows.length, 2);
  } finally { t.close(); }
});
test('Gift receipt only after a completed real cheer; failed receipt storage does not change product response', async () => {
  const t = await setup();
  try {
    await t.db.collection('sp_onboarding').doc('fixture').set({ steps: { s07: 1 } });
    await t.call('/api/emu/gifts/cheer', { error: 'INSUFFICIENT_EMUER' }, 409);
    assert.equal(Object.values(t.db._dump('sp_onboarding_actions')).length, 0);
    await t.call('/api/emu/gifts/cheer', { ok: true, amount: 1 });
    assert.equal(Object.values(t.db._dump('sp_onboarding_actions')).length, 1);
    t.db._breakAll('RESOURCE_EXHAUSTED');
    assert.equal((await t.call('/api/knowledge-lab/compare', { sources: [{}, {}] })).status, 200);
    t.db._repair();
    assert.equal(Object.values(t.db._dump('sp_onboarding_actions')).length, 1);
  } finally { t.close(); }
});
test('No receipt before onboarding, after completion or for already completed chapter', async () => {
  const t = await setup();
  try {
    await t.call('/api/knowledge-lab/compare', { sources: [{}, {}] });
    await t.db.collection('sp_onboarding').doc('fixture').set({ done: true });
    await t.call('/api/knowledge-lab/compare', { sources: [{}, {}] });
    assert.deepEqual(t.db._dump('sp_onboarding_actions'), {});
  } finally { t.close(); }
});
