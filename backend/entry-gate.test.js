"use strict";
/* 門（entry-gate.js）。入口（live.cjs）が起動できなくても、閉めることとサブスクの停止は外れない（監査 A1R-002）。
   本物の server.js での確かめは tools/phase02/check-pass-only.cjs の PART=fail */
const { test } = require("node:test"), assert = require("node:assert/strict");
const { createEntryGate } = require("./entry-gate");
const T = s => Date.parse(s), SET = { SCHOOLPARK_ENTRY_ORIGIN: "https://example.invalid", SCHOOLPARK_ENTRY_FROM: "2027-01-01T14:12:00+09:00", SCHOOLPARK_PASS_ONLY_FROM: "2027-01-13T00:00:00+09:00" };
const db = { collection: () => ({ doc: () => ({ get: async () => ({ data: () => ({}) }) }) }) };
function gate({ on = false, at, env = SET, holds = false, trouble = false, ...more }) {
  return createEntryGate({ on: () => on, db, env, now: () => T(at), firebaseAdmin: { auth: () => ({ verifyIdToken: async () => ({ uid: "u" }) }) },
    entitlement: { holdsOfficialPass: async (_u, _a, o) => { if (trouble) o.trouble(); return holds; } }, ...more });
}
async function ask(g, path = "/api/ranking") {
  const out = { passed: false }, res = { set() {}, removeHeader() {}, status(s) { out.status = s; return this; }, json(b) { out.error = b.error; return this; } };
  await g.middleware({ method: "GET", path, headers: { authorization: "Bearer x" } }, res, () => { out.passed = true; }); return out;
}
const state = g => [g.opened(), g.closed(), g.subscriptionsPaused()];
const BEFORE = "2027-01-01T14:11:59+09:00", OPEN = "2027-01-01T14:12:00+09:00", LAST = "2027-01-12T23:59:59+09:00", CLOSE = "2027-01-13T00:00:00+09:00";

test("起動に失敗しても、閉めることとサブスクの停止は日時どおり。/ を進めるのは起動したときだけ", () => {
  for (const on of [true, false]) {
    assert.deepEqual(state(gate({ on, at: BEFORE })), [false, false, false]);
    assert.deepEqual(state(gate({ on, at: OPEN })), [on, false, true]);
    assert.deepEqual(state(gate({ on, at: LAST })), [on, false, true]);
    assert.deepEqual(state(gate({ on, at: CLOSE })), [on, true, true]);
  }
});
test("SCHOOLPARK_ENTRY_ORIGIN が無い・空白だけのときは、日時を過ぎても今のまま", async () => {
  for (const origin of [undefined, "", "  "]) for (const on of [true, false]) {
    const g = gate({ on, at: CLOSE, env: { ...SET, SCHOOLPARK_ENTRY_ORIGIN: origin } });
    assert.deepEqual(state(g), [false, false, false]); assert.equal((await ask(g)).passed, true);
  }
});
test("読めない日時では、起動に失敗していても閉めない。サブスクは on で再開できる", () => {
  const log = console.error; console.error = () => {};
  try {
    assert.deepEqual(state(gate({ at: CLOSE, env: { ...SET, SCHOOLPARK_ENTRY_FROM: "2027-01-01 14:12" } })), [false, false, false]);
    assert.deepEqual(state(gate({ at: CLOSE, env: { ...SET, SCHOOLPARK_PASS_ONLY_FROM: "2027-01-13" } })), [false, false, true]);
  } finally { console.error = log; }
  assert.deepEqual(state(gate({ at: CLOSE, env: { ...SET, SCHOOLPARK_SUBSCRIPTIONS: "on" } })), [false, true, false]);
});
test("起動に失敗し、Polygon を読めない: パスなしと決めつけず 503。読めて無ければ 403。一覧にある人は通る", async () => {
  const log = console.error; console.error = () => {};
  try {
    for (const passOnChain of [undefined, async () => null, async () => { throw Error("RPC"); }]) {
      const r = await ask(gate({ at: CLOSE, passOnChain })); assert.deepEqual([r.passed, r.status, r.error], [false, 503, "ACCESS_CHECK_FAILED"]);
      assert.equal((await ask(gate({ at: CLOSE, passOnChain, holds: true }))).passed, true);
    }
    const no = await ask(gate({ at: CLOSE, passOnChain: async () => false })); assert.deepEqual([no.status, no.error], [403, "PASS_REQUIRED"]);
    assert.equal((await ask(gate({ at: CLOSE, passOnChain: async () => true }))).passed, true);
    assert.equal((await ask(gate({ at: CLOSE, passOnChain: async () => false, trouble: true }))).status, 503);
  } finally { console.error = log; }
});
