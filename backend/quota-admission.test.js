'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { quotaReadGate } = require('./verified-platform');
async function serve() {
  let unavailable = true, downstream = 0;
  const app = express();
  app.use('/api', quotaReadGate({ status: () => ({ maintenance: unavailable, retryAt: 10000 }), now: () => 1000 }));
  app.use('/api', (req, res) => { downstream++; res.json({ ok: true, path: req.path }); });
  const server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  return { base: 'http://127.0.0.1:' + server.address().port, count: () => downstream, recover: () => { unavailable = false; }, close: () => new Promise(r => server.close(r)) };
}
test('Known quota: UI reads, account creation and tracking fail fast without touching their DB handlers', async () => {
  const t = await serve();
  try {
    for (const [method, path] of [['GET','/emu/gifts/inbox'],['GET','/billing/status'],['GET','/emu/onboarding/me'],['POST','/auth/account'],['POST','/activity/brand']]) {
      const r = await fetch(t.base + '/api' + path, { method });
      assert.equal(r.status, 503); assert.equal(r.headers.get('retry-after'), '9');
      assert.equal(r.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await r.json(), { error: 'SERVICE_MAINTENANCE', retryAt: 10000 });
    }
    assert.equal(t.count(), 0);
  } finally { await t.close(); }
});
test('Status, preflight, webhooks and existing write/recovery handlers remain reachable', async () => {
  const t = await serve();
  try {
    for (const [method,path] of [['GET','/auth/status'],['OPTIONS','/emu/gifts/inbox'],['POST','/billing/webhook'],['POST','/economy/refunds/reconcile']]) {
      assert.equal((await fetch(t.base + '/api' + path, { method })).status, 200);
    }
    assert.equal(t.count(), 4);
  } finally { await t.close(); }
});
test('After quota recovery, the same logged-in request reaches its existing handler again', async () => {
  const t = await serve();
  try {
    assert.equal((await fetch(t.base + '/api/emu/gifts/inbox')).status, 503);
    t.recover();
    assert.equal((await fetch(t.base + '/api/emu/gifts/inbox')).status, 200);
    assert.equal(t.count(), 1);
  } finally { await t.close(); }
});
