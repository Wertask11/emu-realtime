'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPanelFixture } = require('./panel-fixture.cjs');
function setup(extra = {}) {
  const frame = {};
  const origin = 'https://fixture.invalid';
  const event = { origin, source: frame, data: { from: 'unity', v: 1, op: 'panel.open',
    target: 'passport', requestId: '00000000-0000-4000-8000-000000000001' } };
  const fixture = createPanelFixture({ origin, frame, checkAdmission: async () => true,
    pauseInput: async () => true, resumeInput: async () => true, ...extra });
  return { event, fixture };
}
test('候補の受信元・形・対象を照合し、旧契約と重複を拒否', async () => {
  const { fixture, event } = setup();
  for (const change of [{ origin: 'null' }, { source: {} }, { data: { ...event.data, returnTo: {} } },
    { data: { ...event.data, target: { type: 'textShelf' } } }])
    assert.equal(await fixture.receive({ ...event, ...change }), false);
  assert.equal(await fixture.receive(event), true);
  assert.equal(await fixture.close(), true);
  assert.equal(await fixture.receive(event), false);
});
test('資格失効後は復帰しない', async () => {
  let active = true;
  let resumed = false;
  const { fixture, event } = setup({ checkAdmission: async () => active, resumeInput: () => { resumed = true; } });
  await fixture.receive(event);
  active = false;
  assert.equal(await fixture.close(), false);
  assert.equal(resumed, false);
});
test('入力停止応答前には開かず、旧フレームの遅延応答を破棄', async () => {
  let acknowledge;
  const { fixture, event } = setup({ pauseInput: () => new Promise(resolve => { acknowledge = resolve; }) });
  const result = fixture.receive(event);
  await Promise.resolve();
  assert.equal(fixture.snapshot().panel, null);
  fixture.dispose();
  acknowledge(true);
  assert.equal(await result, false);
  assert.equal(fixture.snapshot().state, 'blocked');
});
