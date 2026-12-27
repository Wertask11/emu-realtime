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
  app.use(
    createEffortRouter({ db, env, requireFirebaseUser, now: () => clock }),
  );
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
    digest: "a".repeat(64),
  });
  return {
    db,
    env,
    call,
    event,
    grant,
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
    { ...e, kind: "action", code: "tested" },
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
      evidenceBytes: new TextEncoder().encode("fixture"),
    });
    assert.equal((await call("/mine", null, "alice")).records[0].id, id);
    await client.revoke(id);
  }
});
