"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("fs");
const path = require("path");
const express = require("express");
const crypto = require("crypto");
const { acceptUnityMessage, createParentBridge, sessionMessage } = require("./protocol");
const { decideAdmission } = require("./admission");
const { createPayLedger, createMigrationDesk, createPassReturnDesk } = require("./economy-gates");
const { createPhase02Router, BUILD_ID } = require("./router");

const EMBED = path.join(__dirname, "..", "..", "frontend", "phase02", "embed");
const ENV = {
  APP_ENV: "test",
  PHASE02_FIXTURES: "1",
  PHASE02_KYC_PROVIDER_APPROVED: "1",
  PHASE02_DEVELOPER_UIDS: "fixture:held-verified"
};

function uuid() { return crypto.randomUUID(); }

function unity(op, seq, extra) {
  return { v: 1, op, requestId: uuid(), seq, ...extra };
}

async function start(env) {
  const app = express();
  app.use(express.json());
  const phase = createPhase02Router({ env: env || ENV, embedRoot: EMBED });
  app.use(phase.router);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  return {
    base,
    close: () => new Promise((resolve) => server.close(resolve)),
    async call(method, urlPath, options) {
      const headers = { ...(options && options.headers) };
      let body;
      if (options && options.body) {
        body = JSON.stringify(options.body);
        headers["Content-Type"] = "application/json";
      }
      const response = await fetch(base + urlPath, { method, headers, body });
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch (_error) { json = null; }
      return { status: response.status, headers: response.headers, text, json };
    }
  };
}

test("admission keeps unknown, non-holder, pending and developer apart", () => {
  const base = { authenticated: true, sessionValid: true, uid: "fixture:held-verified" };
  assert.equal(decideAdmission({ ...base, pass: "unknown", kyc: "verified" }, ENV).state, "error");
  assert.equal(decideAdmission({ ...base, pass: "absent", kyc: "verified" }, ENV).state, "revoked");
  assert.equal(decideAdmission({ ...base, pass: "mismatch", kyc: "verified" }, ENV).state, "revoked");
  const pending = decideAdmission({ ...base, pass: "held", kyc: "pending" }, ENV);
  assert.equal(pending.state, "entered");
  assert.notEqual(pending.kyc, "verified");
  const unknownKyc = decideAdmission({ ...base, pass: "held", kyc: "unknown" }, ENV);
  assert.equal(unknownKyc.state, "entered");
  assert.notEqual(unknownKyc.kyc, "verified");
  assert.equal(decideAdmission({ authenticated: false, pass: "held", kyc: "verified" }, ENV).state, "expired");
  const entered = decideAdmission({ ...base, pass: "held", kyc: "verified", firstVisit: true, tutorialStep: 1 }, ENV);
  assert.equal(entered.state, "entered");
  assert.deepEqual(entered.roles, ["developer"]);
  const pendingDev = decideAdmission({ ...base, pass: "held", kyc: "pending" }, ENV);
  assert.equal(pendingDev.state, "entered");
  assert.deepEqual(pendingDev.roles, ["developer"]);
  const unapproved = decideAdmission({ ...base, pass: "held", kyc: "verified" }, { ...ENV, PHASE02_KYC_PROVIDER_APPROVED: "0" });
  assert.equal(unapproved.state, "entered");
  assert.notEqual(unapproved.kyc, "verified");
  assert.equal(decideAdmission({ ...base, pass: "held", kyc: "verified" }, { ...ENV, APP_ENV: "production", PHASE02_KYC_PROVIDER_APPROVED: "1" }).state, "entered");
});

test("unity messages reject strings, extra keys, stale sequence and the wrong build", () => {
  const ctx = { rxMax: 0, buildId: BUILD_ID, stationIds: [] };
  assert.equal(acceptUnityMessage(JSON.stringify(unity("ready", 1, { build: BUILD_ID })), ctx).ok, false);
  assert.equal(acceptUnityMessage([unity("ready", 1, { build: BUILD_ID })], ctx).ok, false);
  const extra = unity("ready", 1, { build: BUILD_ID, token: "no" });
  const rejected = acceptUnityMessage(extra, ctx);
  assert.equal(rejected.ok, false);
  assert.equal(rejected.rxMax, 0);
  const ready = acceptUnityMessage(unity("ready", 1, { build: BUILD_ID }), ctx);
  assert.equal(ready.ok, true);
  assert.equal(ready.rxMax, 1);
  assert.equal(acceptUnityMessage(unity("status", 1, { reason: "visible" }), { ...ctx, rxMax: 1 }).reason, "stale_seq");
  assert.equal(acceptUnityMessage(unity("ready", 2, { build: "other-build" }), ctx).reason, "build_mismatch");
  assert.equal(acceptUnityMessage(unity("open", 2, { target: "passport", from: { stationId: "plaza" } }), ctx).reason, "station");
  const huge = unity("status", 2, { reason: "visible" });
  huge.reason = "v".repeat(2100);
  assert.equal(acceptUnityMessage(huge, ctx).reason, "size");
});

test("parent bridge answers ready once, keeps the existing panel, and exits after revocation", async () => {
  const sent = [];
  let current = { state: "entered", roles: ["developer"], expiresInSec: 120, firstVisit: true, tutorialStep: 1 };
  let panel = "";
  let mounted = false;
  const bridge = createParentBridge({
    buildId: BUILD_ID,
    stationIds: [],
    createRequestId: uuid,
    fetchSession: async () => current,
    send: (message) => sent.push(message),
    record: () => {},
    showGate: () => {},
    showPanel: (target) => { panel = target; },
    hidePanel: () => { panel = ""; },
    mountFrame: () => { mounted = true; },
    unmountFrame: () => { mounted = false; },
    frameMounted: () => mounted,
    saveTutorial: async () => ({ saved: true })
  });
  assert.equal(bridge.mountIfAdmitted(current), true);
  const ready = unity("ready", 1, { build: BUILD_ID });
  await bridge.onUnityMessage(ready);
  await bridge.onUnityMessage(ready);
  assert.equal(sent.filter((message) => message.op === "session").length, 1);
  assert.equal(sent[0].requestId, ready.requestId);
  assert.equal(sent[0].roles[0], "developer");
  const open = unity("open", 2, { target: "passport", from: {} });
  await bridge.onUnityMessage(open);
  assert.equal(panel, "passport");
  assert.equal(sent.at(-1).op, "opened");
  const other = unity("open", 3, { target: "wallet", from: {} });
  await bridge.onUnityMessage(other);
  assert.equal(panel, "passport");
  assert.equal(sent.at(-1).op, "closed");
  assert.equal(sent.at(-1).requestId, other.requestId);
  assert.deepEqual(sent.at(-1).refresh, ["session", "membership"]);
  current = { state: "revoked", roles: [] };
  await bridge.closePanel();
  assert.equal(panel, "");
  assert.equal(mounted, false);
  assert.equal(sent.at(-1).op, "exit");
  assert.equal(sent.at(-1).reason, "revoked");
  const session = sessionMessage({
    state: "error", requestId: uuid(), seq: 1, roles: ["developer"], expiresInSec: 10, firstVisit: true
  });
  assert.equal(session.state, "error");
  assert.deepEqual(session.roles, []);
  assert.equal(session.expiresInSec, undefined);
});

test("http gate serves the unmodified child page and withholds the build", async () => {
  const server = await start();
  try {
    const anon = await server.call("GET", "/api/phase02/city/session");
    assert.equal(anon.json.state, "expired");
    assert.equal(anon.headers.get("cache-control"), "no-store");
    const index = await server.call("GET", "/city-app/index.html");
    assert.equal(index.status, 200);
    assert.match(index.text, /SchoolParkCity は SchoolPark の入口から開いてください/);
    assert.equal(index.headers.get("cache-control"), "no-cache");
    const loader = await server.call("GET", "/city-app/Build/web_city_embed.loader.js");
    assert.equal(loader.status, 401);
    const wasm = await server.call("GET", "/city-app/Build/web_city_embed.wasm.unityweb");
    assert.equal(wasm.status, 401);
    const entered = await server.call("GET", "/api/phase02/city/session", { headers: { "x-phase02-fixture": "held-verified" } });
    assert.equal(entered.json.state, "entered");
    assert.equal(entered.json.firstVisit, true);
    assert.deepEqual(entered.json.roles, ["developer"]);
    const cookie = entered.headers.get("set-cookie");
    assert.match(cookie, /sp_city_asset=/);
    assert.match(cookie, /HttpOnly/);
    const build = await server.call("GET", "/city-app/Build/web_city_embed.loader.js", { headers: { cookie: cookie.split(";")[0] } });
    assert.equal(build.status, 200);
    assert.equal(build.headers.get("content-type"), "application/javascript");
    const wasmOk = await server.call("GET", "/city-app/Build/web_city_embed.wasm.unityweb", { headers: { cookie: cookie.split(";")[0] } });
    assert.equal(wasmOk.status, 200);
    assert.equal(wasmOk.headers.get("content-encoding"), "br");
    assert.equal(wasmOk.headers.get("content-type"), "application/wasm");
    const disk = fs.readFileSync(path.join(EMBED, "city-app", "index.html"));
    assert.equal(index.text, disk.toString("utf8"));
    const city = await server.call("GET", "/city");
    assert.equal(city.status, 200);
    assert.match(city.text, /56%/);
    assert.doesNotMatch(city.text, /<iframe/);
    const outside = await server.call("GET", "/phase02/outside");
    assert.match(outside.text, /City には入りません/);
  } finally {
    await server.close();
  }
});

test("fixture header does not admit anyone when fixtures are off, and tutorial does not change admission", async () => {
  const server = await start({ APP_ENV: "production", PHASE02_FIXTURES: "1", PHASE02_KYC_PROVIDER_APPROVED: "1" });
  try {
    const blocked = await server.call("GET", "/api/phase02/city/session", { headers: { "x-phase02-fixture": "held-verified" } });
    assert.equal(blocked.json.state, "expired");
    assert.equal(blocked.json.roles.length, 0);
  } finally {
    await server.close();
  }
  const isolated = await start();
  try {
    const headers = { "x-phase02-fixture": "pass-absent" };
    const before = await isolated.call("GET", "/api/phase02/city/session", { headers });
    assert.equal(before.json.state, "revoked");
    const saved = await isolated.call("POST", "/api/phase02/city/tutorial", {
      headers,
      body: { requestId: uuid(), action: "progress", step: 1 }
    });
    assert.equal(saved.json.saved, true);
    const again = await isolated.call("POST", "/api/phase02/city/tutorial", {
      headers,
      body: { requestId: saved.json && uuid(), action: "progress", step: 8 }
    });
    assert.equal(again.json.saved, false);
    const after = await isolated.call("GET", "/api/phase02/city/session", { headers });
    assert.equal(after.json.state, "revoked");
    const anon = await isolated.call("POST", "/api/phase02/pay/orders", { body: { id: "order-1", method: "jpy", amount: 2000, currency: "jpy" } });
    assert.equal(anon.status, 401);
  } finally {
    await isolated.close();
  }
});

test("pay, migration and pass return do not move assets and reject a second proof", async () => {
  const server = await start();
  try {
    const headers = { "x-phase02-fixture": "pass-absent" };
    const created = await server.call("POST", "/api/phase02/pay/orders", {
      headers,
      body: { id: "order-7", method: "jpy", amount: 2000, currency: "jpy" }
    });
    assert.equal(created.json.executes, false);
    assert.equal(created.json.order.state, "pending_payment");
    const paid = await server.call("POST", "/api/phase02/pay/orders/order-7/confirm", { headers, body: { proof: "proof-a" } });
    assert.equal(paid.json.state, "paid");
    assert.equal(paid.json.replayed, false);
    const replay = await server.call("POST", "/api/phase02/pay/orders/order-7/confirm", { headers, body: { proof: "proof-a" } });
    assert.equal(replay.json.replayed, true);
    const conflict = await server.call("POST", "/api/phase02/pay/orders/order-7/confirm", { headers, body: { proof: "proof-b" } });
    assert.equal(conflict.status, 409);
    const live = await server.call("POST", "/api/phase02/pay/orders", { headers, body: { id: "order-8", execute: true } });
    assert.equal(live.status, 403);
    const move = await server.call("POST", "/api/phase02/migration/applications/app-1/execute", { headers, body: {} });
    assert.equal(move.status, 403);
    assert.equal(move.json.moved, false);
    const back = await server.call("POST", "/api/phase02/pass-return/ret-1/settle", { headers, body: {} });
    assert.equal(back.status, 403);
    assert.equal(back.json.passChanged, false);
    const ledger = createPayLedger();
    ledger.begin({ id: "local", method: "jpyc", amount: 1, currency: "jpyc" });
    assert.equal(ledger.confirm("local", "once").replayed, false);
    assert.equal(ledger.confirm("local", "once").replayed, true);
    assert.equal(createMigrationDesk().execute().code, "NOT_APPROVED");
    assert.equal(createPassReturnDesk().settle().passChanged, false);
  } finally {
    await server.close();
  }
});
