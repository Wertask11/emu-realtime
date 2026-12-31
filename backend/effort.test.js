"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const { makeFirestore } = require("./fake-firestore");
const { createEffortRouter } = require("./effort");
const express = require("express");
const parent = "sp_quest_certificates",
  path = parent + "/_effort_v1/records";
async function fixture(t) {
  const db = makeFirestore({
    [parent]: {
      ["0x" + "a".repeat(64)]: { spid: "alice", questTitle: "done" },
    },
  });
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  const env = {
    POE_PRIVATE_KEY: privateKey
      .export({ format: "der", type: "pkcs8" })
      .toString("base64"),
    POE_EMU_TOKEN: "z".repeat(43),
    POE_BRIDGE_TOKEN: "b".repeat(43),
    POE_INQUIRY_TOKEN: "i".repeat(43),
  };
  const app = express();
  let clock = 1000000;
  const requireFirebaseUser = (req, res, next) => {
    const spid = req.get("authorization")?.slice(7);
    if (!["alice", "bob"].includes(spid)) return res.sendStatus(401);
    req.identity = { account: { spid } };
    next();
  };
  const router = createEffortRouter({
    db,
    env,
    requireFirebaseUser,
    now: () => clock,
  });
  app.use(router);
  const server = app.listen(0, "127.0.0.1");
  await require("events").once(server, "listening");
  t.after(() => server.close());
  const baseURL = "http://127.0.0.1:" + server.address().port;
  async function call(url, body, user, status = 200) {
    const r = await fetch(baseURL + url, {
      headers: {
        authorization: "Bearer " + (user || "none"),
        "content-type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(r.status, status, url);
    return r.json().catch(() => null);
  }
  const grant = async (source = "inquiry", kind = "inquiry") =>
    (await call("/grants", { source, kind }, "alice")).grant;
  const event = async () => ({
    grant: await grant(),
    eventId: crypto.randomUUID(),
    kind: "inquiry",
    code: "revised",
    retainUntil: "9000000000",
    digest: "a".repeat(64),
  });
  return {
    db,
    env,
    call,
    event,
    grant,
    sweep: router.sweep,
    tick: (n) => (clock += n),
    expire: () => (clock += 600000),
    i: env.POE_INQUIRY_TOKEN,
    b: env.POE_BRIDGE_TOKEN,
    baseURL,
  };
}
const issue = "/issuers/inquiry/events";
test("authorization, scope, expiry, no free text or supplied SPID", async (t) => {
  const { call, event, b, i, expire, env } = await fixture(t);
  await call("/mine", null, null, 401);
  const e = await event();
  await call(issue, e, b, 401);
  await call(issue, { ...e, spid: "bob" }, i, 400);
  await call(
    "/issuers/bridge/events",
    { ...e, kind: "action", code: "participated" },
    b,
    403,
  );
  await call(
    issue,
    { ...e, kind: "assessment", code: "partner_responded" },
    i,
    400,
  );
  expire();
  await call(issue, e, i, 410);
  env.POE_BRIDGE_TOKEN = i;
  await call(issue, e, i, 503);
});
test("one consent, concurrent retry, replay conflict, legacy separation", async (t) => {
  const { call, event, i } = await fixture(t),
    e = await event();
  const results = await Promise.all([call(issue, e, i), call(issue, e, i)]);
  assert.equal(results.filter((r) => r.replay).length, 1);
  await call(issue, { ...e, code: "observed" }, i, 409);
  await call(issue, { ...e, eventId: crypto.randomUUID() }, i, 410);
  const mine = await call("/mine", null, "alice");
  assert.equal(mine.records.length, 1);
  assert.equal(mine.certificates.length, 1);
  assert.equal((await call("/mine", null, "bob")).records.length, 0);
});
test("owner only, signature, private fields, rotation, stop and permanent issuer revocation", async (t) => {
  const { call, event, b, i } = await fixture(t),
    e = await event(),
    { id } = await call(issue, e, i);
  const prefix = "/records/" + id,
    share = () => call(prefix + "/share", {}, "alice");
  await call(prefix + "/share", {}, "bob", 404);
  await call(prefix + "/share", {}, "alice", 403);
  await call(prefix + "/accept", {}, "alice");
  const link = await share(),
    v = await call("/verify", { token: link.token }),
    key = await call("/key");
  assert(
    crypto.verify(
      null,
      Buffer.from(v.receipt),
      crypto.createPublicKey({ key: key.jwk, format: "jwk" }),
      Buffer.from(v.signature, "base64url"),
    ),
  );
  for (const s of ["alice", e.digest, e.eventId, e.grant])
    assert(!JSON.stringify(v).includes(s));
  const next = await share();
  await call("/verify", { token: link.token }, null, 404);
  await call(prefix + "/stop", {}, "alice");
  await call("/verify", { token: next.token }, null, 404);
  const last = await share();
  await call("/issuers/bridge/" + id + "/revoke", {}, b, 404);
  await call("/issuers/inquiry/" + id + "/revoke", {}, i);
  await call("/verify", { token: last.token }, null, 404);
  await call(prefix + "/share", {}, "alice", 404);
  await call(issue, e, i, 409);
});
test("chain and evidence integrity", async (t) => {
  const { db, call, event, i } = await fixture(t);
  const a = await call(issue, await event(), i),
    b = await call(issue, await event(), i);
  const rows = db._dump(path);
  assert.equal(
    rows[b.id].prev,
    crypto.createHash("sha256").update(rows[a.id].receipt).digest("hex"),
  );
  await call("/records/" + b.id + "/accept", {}, "alice");
  const link = await call("/records/" + b.id + "/share", {}, "alice");
  await db
    .collection(path)
    .doc(b.id)
    .set({ ...db._dump(path)[b.id], digest: "b".repeat(64) });
  await call("/verify", { token: link.token }, null, 503);
});
test("server client issues all four kinds and revokes across two sources", async (t) => {
  const { effortClient } = await import("./effort-client.mjs");
  const { call, grant, baseURL, i, b } = await fixture(t);
  for (const [source, kind, code] of [
    ["bridge", "action", "participated"],
    ["bridge", "assessment", "partner_responded"],
    ["inquiry", "inquiry", "observed"],
    ["inquiry", "completion", "program_completed"],
    ["inquiry", "assessment", "teacher_checked"],
  ]) {
    const client = effortClient({
      source,
      token: source === "bridge" ? b : i,
      baseURL,
    });
    const { id } = await client.issue({
      eventId: crypto.randomUUID(),
      grant: await grant(source, kind),
      kind,
      code,
      retainUntil: 9000000000,
      evidenceBytes: new TextEncoder().encode("fixture"),
    });
    assert.equal((await call("/mine", null, "alice")).records[0].id, id);
    await client.revoke(id);
  }
});
test("old key rollover, deletion, unknown key fail closed", async (t) => {
  const { call, env, event, i, db } = await fixture(t),
    { id } = await call(issue, await event(), i);
  const prefix = "/records/" + id;
  await call(prefix + "/accept", {}, "bob", 404);
  await call(prefix + "/accept", {}, "alice");
  const { token } = await call(prefix + "/share", {}, "alice");
  const old = await call("/key");
  env.POE_PRIVATE_KEY = crypto
    .generateKeyPairSync("ed25519")
    .privateKey.export({ type: "pkcs8", format: "der" })
    .toString("base64");
  await call("/verify", { token }, null, 503);
  env.POE_PREVIOUS_KEYS = JSON.stringify([old.jwk]);
  assert.equal((await call("/keys")).keys.length, 2);
  await call("/verify", { token });
  await call(prefix + "/delete", {}, "bob", 404);
  await call(prefix + "/delete", {}, "alice");
  await call("/verify", { token }, null, 404);
  assert.equal(db._count(path), 0);
});
test("pending timeout, retention, share expiry and bounded sweep", async (t) => {
  const { call, event, i, db, tick, sweep } = await fixture(t);
  await call(issue, await event(), i);
  const { id } = await call(issue, await event(), i),
    prefix = "/records/" + id;
  await call(prefix + "/accept", {}, "alice");
  const { token } = await call(prefix + "/share", {}, "alice");
  tick(86400000);
  await sweep();
  assert.equal(db._count(path), 1);
  tick(29 * 86400000);
  await call("/verify", { token }, null, 404);
  const second = await call(prefix + "/share", {}, "alice");
  tick(9000000000);
  await call("/verify", { token: second.token }, null, 404);
  await sweep();
  assert.equal(db._count(path), 0);
});
test("issuer erase, replay prevention, 3 server adapters and scoped receipts", async (t) => {
  const { call, grant, baseURL, i, b, env } = await fixture(t);
  const { effortClient } = await import("./effort-client.mjs");
  const { inquiryEvent, bridgeEvent, emuCompletion } =
    await import("./effort-sources.mjs");
  const ctx = {
    subject: "one",
    seatId: "one",
    spid: "alice",
    consent: true,
    nonce: crypto.randomUUID(),
    retainUntil: 9000000000,
  };
  const e = {
    k: "先生の確認",
    x: "根拠の記録を自分の言葉で説明できた（確認した人：先生番号 T1）",
    at: "2026-12-27",
  };
  e.h = crypto
    .createHash("sha256")
    .update(JSON.stringify(["", e.k, e.x, e.at, "salt"]))
    .digest("hex");
  const p = {
      seatId: "one",
      classId: "C",
      salt: "salt",
      staffId: "T1",
      data: '{"done":true}',
      log: JSON.stringify([e]),
    },
    c = { id: "C", staffId: "T1", endsMs: 3000000, gone: false };
  await assert.rejects(inquiryEvent({ ...ctx, seatId: "two" }, p, c, 0));
  await assert.rejects(inquiryEvent(ctx, { ...p, data: {} }, c, 0));
  assert.throws(() => bridgeEvent(ctx, { status: "attended" }));
  assert.throws(() => emuCompletion(ctx, { spid: "bob" }));
  for (const [source, kind, token] of [
    ["bridge", "action", b],
    ["inquiry", "assessment", i],
    ["emu", "completion", env.POE_EMU_TOKEN],
  ]) {
    const client = effortClient({ source, token, baseURL });
    const input = {
      ...ctx,
      eventId: crypto.randomUUID(),
      grant: await grant(source, kind),
    };
    const data =
      source === "bridge"
        ? bridgeEvent(input, {
            individual: true,
            subject: "one",
            status: "attended",
            confirmedBy: "teacher",
            proofId: "ref",
            retainUntil: ctx.retainUntil,
          })
        : source === "emu"
          ? emuCompletion(input, {
              spid: "alice",
              id: "0x" + "a".repeat(64),
              completedAt: 1,
            })
          : await inquiryEvent(input, p, c, 0);
    const { id } = await client.issue(data);
    assert.equal((await client.issue(data)).replay, true);
    await call("/records/" + id + "/accept", {}, "alice");
    const link = await call("/records/" + id + "/share", {}, "alice");
    const result = await call("/verify", { token: link.token });
    assert.equal(JSON.parse(result.receipt).source, source);
    await client.erase(id);
    await client.erase(id);
    await call("/verify", { token: link.token }, null, 404);
    // 消した印が残るので、受取コードの期限（410）より先に、番号で断る
    await assert.rejects(client.issue(data), { status: 409 });
  }
});
test("transient failure after commit retries exact body only; bad request is not retried", async (t) => {
  const { effortClient } = await import("./effort-client.mjs");
  const { i, grant, baseURL, call } = await fixture(t);
  let n = 0;
  const old = global.fetch;
  const data = {
    grant: await grant(),
    kind: "inquiry",
    code: "question",
    eventId: crypto.randomUUID(),
    retainUntil: 8000000,
    evidenceBytes: new Uint8Array([7]),
  };
  const client = effortClient({
    source: "inquiry",
    token: i,
    baseURL,
    retryDelays: [1, 2],
  });
  t.mock.method(global, "fetch", async (...args) => {
    const r = await old(...args);
    n++;
    if (n === 1) {
      await r.text();
      throw Error("lost response");
    }
    return r;
  });
  const result = await client.issue(data);
  assert.equal(result.replay, true);
  assert.equal(n, 2);
  await assert.rejects(client.issue({ ...data, code: "bad" }), { status: 400 });
  assert.equal(n, 3);
  assert.equal((await call("/mine", null, "alice")).records.length, 1);
});
test("teacher-only pilot blocks other kinds and issuers", async (t) => {
  const { env, call, event, i } = await fixture(t);
  const e = await event();
  env.POE_ALLOWED_CODES = JSON.stringify({ inquiry: ["teacher_checked"] });
  const sources = await call("/sources");
  assert.deepEqual(sources.types, { inquiry: ["assessment"] });
  await call("/grants", { source: "bridge", kind: "action" }, "alice", 400);
  await call(issue, e, i, 400);
});
test("recordTest: a written try is one signed record, only when allowed, and a deleted one never comes back", async (t) => {
  const f = await fixture(t),
    router = createEffortRouter({ db: f.db, env: f.env, requireFirebaseUser: (_q, _r, n) => n(), now: () => 1000000 });
  const x = { spid: "alice", testKey: "city-book-1", evidence: { line: "駅まで歩いて数えた" } };
  f.env.POE_ALLOWED_CODES = '{"emu":["quest_completed"]}';
  assert.deepEqual(await router.recordTest(x), { off: true });
  f.env.POE_ALLOWED_CODES = "{}";
  assert.deepEqual(await router.recordTest(x), { off: true });
  assert.equal((await router.mine("alice")).records.length, 0);
  f.env.POE_ALLOWED_CODES = '{"emu":["quest_completed","tested"]}';
  const first = await router.recordTest(x);
  assert.equal(first.replay, false);
  assert.equal((await router.recordTest(x)).replay, true);
  assert.deepEqual(await router.recordTest({ ...x, evidence: { line: "書きかえた" } }), { kept: true });
  const { records } = await router.mine("alice");
  assert.equal(records.length, 1);
  assert.deepEqual([records[0].source, records[0].kind, records[0].code, records[0].pending], ["emu", "action", "tested", false]);
  assert.ok(!JSON.stringify(records).includes("駅まで"));
  assert.equal((await router.mine("bob")).records.length, 0);
  await assert.rejects(router.recordTest({ spid: "", testKey: "a", evidence: 1 }));
  await f.call("/records/" + first.id + "/delete", {}, "alice");
  assert.deepEqual(await router.recordTest(x), { kept: true });
  assert.equal((await router.mine("alice")).records.length, 0);
});
