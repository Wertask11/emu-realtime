"use strict";
/* パスポートで Inquiry OS に入る券と、その番号（subject）で証明を受け取る・消す・鍵を替える、の検査 */
const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path"), express = require("express");
const { makeFirestore } = require("./fake-firestore"), { createInquiryLinkRouter } = require("./inquiry-link"), { createEffortRouter } = require("./effort"), { createIdentity } = require("./identity"), { createEntitlement } = require("./entitlement");
const S = (c) => c.repeat(43), LINK = "l".repeat(48), POE = "i".repeat(48), sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const newKey = () => crypto.generateKeyPairSync("ed25519").privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
async function open(t, extra = {}) {
  const w = (c) => "0x" + c.repeat(40), db = makeFirestore({ ches_accounts: { alice: { walletAddress: w("1"), name: "ありす", email: "alice@example.invalid" }, bob: { walletAddress: w("2") }, guest: {} }, paid_users: { [w("2")]: { ok: true } } });
  const identity = createIdentity({ db }), entitlement = createEntitlement({ db, identity, ownerAddresses: [] });
  const env = { INQUIRY_LINK_ENABLED: "1", INQUIRY_LINK_TOKEN: LINK, INQUIRY_SUBJECT_KEY: "k".repeat(48), POE_INQUIRY_TOKEN: POE, POE_BRIDGE_TOKEN: "b".repeat(48), POE_PRIVATE_KEY: newKey(), POE_ALLOWED_CODES: JSON.stringify({ inquiry: ["question", "observed", "revised", "reflected", "tested", "retried"], bridge: ["participated"] }), ...extra }, clock = { t: Date.parse("2027-01-02T00:00:00Z") };
  const requireFirebaseUser = async (req, res, next) => { const uid = (req.get("authorization") || "").slice(7), s = uid && await db.collection("ches_accounts").doc(uid).get(); if (!s || !s.exists) return res.status(401).json({ error: "AUTH_REQUIRED" }); req.identity = { uid, account: s.data(), signInProvider: uid === "guest" ? "anonymous" : "custom" }; next(); };
  const app = express(), now = () => clock.t; const parts = [createInquiryLinkRouter({ db, identity, entitlement, requireFirebaseUser, env, now }), createEffortRouter({ db, requireFirebaseUser, env, now })]; app.use("/inquiry", parts[0]); app.use("/effort", parts[1]);
  const sweep = async () => { for (const r of parts) await r.sweep(); };
  const srv = app.listen(0, "127.0.0.1"); await require("node:events").once(srv, "listening"); t.after(() => { srv.close(); srv.closeAllConnections(); });
  const call = async (p, body, who) => { const r = await fetch("http://127.0.0.1:" + srv.address().port + p, { method: body ? "POST" : "GET", headers: { authorization: "Bearer " + (who || "none"), "content-type": "application/json" }, body: body && JSON.stringify(body) }); return { s: r.status, b: await r.json().catch(() => ({})) }; };
  const enter = async (uid) => { const r = await call("/inquiry/ticket", { state: S("s") }, uid); assert.equal(r.s, 200, JSON.stringify(r.b)); return call("/inquiry/exchange", { ticket: r.b.ticket, state: S("s") }, LINK); };
  const send = (subject, x = {}) => call("/effort/issuers/inquiry/events", { subject, eventId: "event-0000000000001", kind: "inquiry", code: "observed", digest: "a".repeat(64), ...x }, POE);
  return { db, env, clock, call, enter, send, identity, sweep };
}
test("券：本人のログインと合言葉が要る。1回だけ。5分で切れる。stateが違うと使えない", async (t) => {
  const { call, clock, enter } = await open(t), T = async () => (await call("/inquiry/ticket", { state: S("s") }, "alice")).b.ticket;
  assert.equal((await call("/inquiry/ticket", { state: S("s") })).s, 401); assert.deepEqual((await call("/inquiry/ticket", { state: S("s") }, "guest")).b, { ok: false, error: "SIGN_IN_REQUIRED" });
  for (const b of [{}, { state: "x" }, { state: S("s"), return: "https://evil.example" }]) assert.equal((await call("/inquiry/ticket", b, "alice")).s, 400);
  let k = await T(); assert.equal((await call("/inquiry/exchange", { ticket: k, state: S("s") }, POE)).s, 401, "証明の合言葉では引き換えられない"); assert.equal((await call("/inquiry/exchange", { ticket: k, state: S("s") }, LINK)).s, 200); assert.equal((await call("/inquiry/exchange", { ticket: k, state: S("s") }, LINK)).s, 410);
  k = await T(); const two = await Promise.all([1, 2, 3].map(() => call("/inquiry/exchange", { ticket: k, state: S("s") }, LINK))); assert.equal(two.filter((r) => r.s === 200).length, 1, "同時に来ても1回");
  k = await T(); assert.equal((await call("/inquiry/exchange", { ticket: k, state: S("z") }, LINK)).s, 410); assert.equal((await call("/inquiry/exchange", { ticket: k, state: S("s") }, LINK)).s, 410);
  k = await T(); clock.t += 5 * 60e3; assert.equal((await call("/inquiry/exchange", { ticket: k, state: S("s") }, LINK)).s, 410); assert.equal((await enter("alice")).s, 200);
});
test("渡すのは専用の番号と段だけ。同じ人は同じ番号、別の人は別の番号", async (t) => {
  const { call, enter, db, identity } = await open(t), a = await enter("alice"), a2 = await enter("alice"), b = await enter("bob");
  assert.deepEqual(Object.keys(a.b).sort(), ["ok", "pass", "plan", "subject"]); assert.match(a.b.subject, /^eio_[a-f0-9]{64}$/); assert.equal(a.b.subject, a2.b.subject); assert.notEqual(a.b.subject, b.b.subject);
  const spid = await identity.findByUid("alice"); assert.ok(spid); assert.ok(!JSON.stringify(a.b).includes(spid)); assert.notEqual(a.b.subject, "eio_" + sha(spid), "番号だけからは作れない");
  assert.deepEqual([a.b.plan, a.b.pass, b.b.plan, b.b.pass], ["guest", false, "plus", true]); assert.ok(!JSON.stringify(db._dump("sp_inquiry_tickets")).includes(S("s")));
  const st = (s) => call("/inquiry/status", { subject: s }, LINK); assert.deepEqual((await st(b.b.subject)).b, { ok: true, active: true, plan: "plus", pass: true }); assert.equal((await st("eio_" + "0".repeat(64))).b.active, false); assert.equal((await call("/inquiry/status", { subject: b.b.subject }, "bob")).s, 401);
  await db.collection("sp_identities").doc(spid).set({ status: "suspended" }, { merge: true }); assert.equal((await st(a.b.subject)).b.active, false); assert.equal((await call("/inquiry/ticket", { state: S("s") }, "alice")).s, 403);
});
test("証明：番号の持ち主にだけ届く。確認と完走は個人から送れない。2回送っても1件", async (t) => {
  const { call, enter, send, env, db } = await open(t); await enter("bob"); const a = (await enter("alice")).b.subject; const mine = async (u) => (await call("/effort/mine", null, u)).b.records;
  assert.equal((await send("eio_" + "0".repeat(64))).s, 403); assert.equal((await send(a, { kind: "completion", code: "program_completed" })).s, 400, "許可した種類だけ"); assert.equal((await send(a, { kind: "assessment", code: "teacher_checked" })).s, 403); assert.equal((await send(a, { grant: S("g") })).s, 400); assert.equal((await send(a, { note: "x" })).s, 400);
  const r = await Promise.all([1, 2, 3].map(() => send(a))); assert.ok(r.every((x) => x.s === 200)); assert.equal(r[0].b.id, sha(JSON.stringify(["inquiry", "event-0000000000001"]))); assert.equal((await mine("alice")).length, 1); assert.equal((await mine("bob")).length, 0); assert.equal((await send(a, { code: "revised" })).s, 409);
  const e = { subject: a, eventId: "event-0000000000009", kind: "action", code: "tested", digest: "b".repeat(64) }; assert.equal((await call("/effort/issuers/bridge/events", e, env.POE_BRIDGE_TOKEN)).s, 403, "Bridgeは受取コードだけ");
  assert.equal((await call("/effort/grants", { source: "inquiry", kind: "inquiry" }, "alice")).s, 403, "受取コードは出さない"); assert.equal((await call("/effort/grants", { source: "bridge", kind: "action" }, "alice")).s, 200); { const { sources, linked } = (await call("/effort/sources")).b; assert.deepEqual([sources, linked], [["bridge"], ["inquiry"]]); }
  env.INQUIRY_LINK_ENABLED = ""; assert.equal((await send(a, { eventId: "event-0000000000002" })).s, 403); assert.deepEqual((await call("/effort/sources")).b.sources, ["bridge", "inquiry"]); assert.equal(Object.keys(db._dump("sp_inquiry_links")).length, 2);
});
test("消す：本人も発行元も消せる。共有リンクも閉じる。先に「消す」が着いても、あとから入らない", async (t) => {
  const { call, enter, send, env, db } = await open(t); await enter("bob"); const a = (await enter("alice")).b.subject, dump = () => db._dump("sp_quest_certificates/_effort_v1/records"); const one = async (n) => (await send(a, { eventId: "event-000000000000" + n })).b.id, x = await one(1), y = await one(2), z = await one(3);
  const link = (await call(`/effort/records/${x}/share`, {}, "alice")).b.token; assert.equal((await call("/effort/verify", { token: link })).s, 200); assert.equal((await call(`/effort/records/${x}/delete`, {}, "bob")).s, 404); assert.equal((await call(`/effort/issuers/bridge/${x}/erase`, {}, env.POE_BRIDGE_TOKEN)).s, 404); assert.equal((await call(`/effort/issuers/inquiry/${x}/erase`, {}, "alice")).s, 401);
  assert.equal((await call(`/effort/records/${x}/delete`, {}, "alice")).s, 200); assert.equal((await call("/effort/verify", { token: link })).s, 404); assert.equal(dump()[x], undefined); assert.deepEqual(Object.keys(db._dump("sp_quest_certificates/_effort_v1/revocations")["inquiry." + x]), ["erasedAt"], "残すのは番号と時刻だけ"); assert.equal((await send(a, { eventId: "event-0000000000001" })).s, 409);
  for (const op of ["share", "stop"]) assert.equal((await call(`/effort/records/${x}/${op}`, {}, "alice")).s, 404); for (let i = 0; i < 2; i++) assert.equal((await call(`/effort/issuers/inquiry/${y}/erase`, {}, POE)).s, 200);
  const late = sha(JSON.stringify(["inquiry", "event-0000000000007"])); assert.equal((await call(`/effort/issuers/inquiry/${late}/erase`, {}, POE)).s, 200); assert.equal((await send(a, { eventId: "event-0000000000007" })).s, 409); assert.equal((await call(`/effort/records/${"0".repeat(64)}/delete`, {}, "alice")).s, 404);
  assert.deepEqual((await call("/effort/mine", null, "alice")).b.records.map((r) => r.id), [z]); assert.equal((await call(`/effort/records/${z}/share`, {}, "alice")).s, 200, "ほかの記録の確認は壊れない");
});
test("鍵を替えても、前の公開鍵を残せば古い記録を確かめられる", async (t) => {
  const { call, enter, send, env } = await open(t), a = (await enter("alice")).b.subject; const { b } = await send(a), old = (await call("/effort/key")).b.jwk, link = (await call(`/effort/records/${b.id}/share`, {}, "alice")).b.token;
  env.POE_PRIVATE_KEY = newKey(); assert.equal((await call("/effort/verify", { token: link })).s, 503); env.POE_PREVIOUS_KEYS = JSON.stringify([old]); const v = await call("/effort/verify", { token: link }), k = (await call("/effort/keys")).b; assert.equal(v.s, 200); assert.equal(k.keys.length, 2); assert.ok(k.keys.every((x) => !x.jwk.d)); assert.equal((await send(a, { eventId: "event-0000000000002" })).s, 200); assert.equal((await call("/effort/mine", null, "alice")).b.records.length, 2);
});
test("設定がそろわない・合言葉が同じときは動かない。旗とルールと戻り先", async (t) => {
  for (const x of [{ INQUIRY_LINK_TOKEN: "short" }, { INQUIRY_SUBJECT_KEY: "" }, { INQUIRY_LINK_TOKEN: POE }, { INQUIRY_SUBJECT_KEY: LINK }]) { const { call } = await open(t, x); assert.equal((await call("/inquiry/ticket", { state: S("s") }, "alice")).s, 503); }
  const rd = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8"), server = rd("backend/server.js"), at = (s) => { const i = server.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('app.use("/api/schoolpark/inquiry"') < at('app.use("/api/schoolpark",'), "一覧のAPIより前"); assert.match(server, /if \(process\.env\.INQUIRY_LINK_ENABLED === "1"\) \{\s+const link = /); assert.match(server, /if \(process\.env\.POE_ENABLED === "1" && process\.env\.POE_ALLOWED_CODES\)/);
  const rules = rd("firestore.rules"); assert.match(rules, /function legacyOpenCollection\(coll\) \{\s+return false;/, "決めていない置き場所は、画面から開かない"); assert.ok(!rules.includes("match /sp_inquiry"));
  const page = rd("frontend/public/inquiry-connect.html"); assert.ok(!/URLSearchParams|[?&]return/.test(page)); assert.match(page, /BACK='https:\/\/emu-inquiry-os\.onrender\.com\/'/); assert.match(page, /\$\('go'\)\.onclick=async/);
});
test("期限：個人の記録は消すまで残る。共有リンクは30日。使われなかった券と受取コードは掃除で消える", async (t) => {
  const { call, enter, send, clock, sweep, db, env } = await open(t), a = (await enter("alice")).b.subject, id = (await send(a)).b.id, DAY = 864e5;
  const mine = async () => (await call("/effort/mine", null, "alice")).b.records; assert.deepEqual([(await mine())[0].pending, (await mine())[0].retainUntil], [false, null], "受け取る操作は要らない");
  const s = (await call(`/effort/records/${id}/share`, {}, "alice")).b; assert.equal(s.shareUntil, clock.t + 30 * DAY); await call("/inquiry/ticket", { state: S("s") }, "alice"); await call("/effort/grants", { source: "bridge", kind: "action" }, "alice");
  await sweep(); assert.equal(Object.keys(db._dump("sp_inquiry_tickets")).length, 1, "期限内の券は消さない"); clock.t += 30 * DAY; assert.equal((await call("/effort/verify", { token: s.token })).s, 404); await sweep();
  assert.equal(Object.keys(db._dump("sp_inquiry_tickets")).length, 0); for (const c of ["grants", "shares"]) assert.equal(Object.keys(db._dump("sp_quest_certificates/_effort_v1/" + c)).length, 0, c);
  clock.t += 3000 * DAY; await sweep(); assert.equal((await mine()).length, 1); assert.equal((await call(`/effort/records/${id}/share`, {}, "alice")).s, 200); env.POE_ALLOWED_CODES = '{"inquiry":["question"]}'; assert.equal((await send(a, { eventId: "event-0000000000005" })).s, 400, "止めた種類は出せない");
});
test("書式：照合用の値と番号に、文を入れられない（受取コードでも）", async (t) => {
  const { call, enter, send, env, clock } = await open(t), a = (await enter("alice")).b.subject; for (const x of [{ digest: "ぼくの文" }, { eventId: "短い" }, { eventId: "文 が 入 る 番 号 は だ め で す" }, { retainUntil: "1" }]) assert.equal((await send(a, x)).s, 400);
  const g = (await call("/effort/grants", { source: "bridge", kind: "action" }, "alice")).b.grant, e = { grant: g, eventId: "event-0000000000008", kind: "action", code: "participated", digest: "b".repeat(64), retainUntil: String(clock.t + 864e5) }; assert.equal((await call("/effort/issuers/bridge/events", { ...e, digest: "名前" }, env.POE_BRIDGE_TOKEN)).s, 400); assert.equal((await call("/effort/issuers/bridge/events", e, env.POE_BRIDGE_TOKEN)).s, 200);
  const r = (await call("/effort/mine", null, "alice")).b.records[0]; assert.equal(r.pending, true); assert.equal((await call(`/effort/records/${r.id}/share`, {}, "alice")).s, 403, "受け取るまで共有できない"); clock.t += 864e5; assert.equal((await call("/effort/mine", null, "alice")).b.records.length, 0);
});
test("監査03：Bridgeの「消す」が発行より先に着いても、あとから入らない。ほかの発行元の番号は止められない", async (t) => {
  const { call, enter, send, env, clock, sweep, db } = await open(t), a = (await enter("alice")).b.subject; const grant = async () => (await call("/effort/grants", { source: "bridge", kind: "action" }, "alice")).b.grant;
  const ev = async (n) => ({ grant: await grant(), eventId: "event-000000000000" + n, kind: "action", code: "participated", digest: "b".repeat(64), retainUntil: String(clock.t + 30 * 864e5) }), post = (e) => call("/effort/issuers/bridge/events", e, env.POE_BRIDGE_TOKEN), id = (src, n) => sha(JSON.stringify([src, "event-000000000000" + n]));
  for (const [n, op] of [[1, "erase"], [2, "revoke"]]) { const e = await ev(n); assert.equal((await call(`/effort/issuers/bridge/${id("bridge", n)}/${op}`, {}, env.POE_BRIDGE_TOKEN)).s, 200); assert.equal((await post(e)).s, 409, op); }
  const e3 = await ev(3), r = await post(e3); assert.equal(r.s, 200); assert.equal((await call(`/effort/issuers/bridge/${r.b.id}/erase`, {}, env.POE_BRIDGE_TOKEN)).s, 200); assert.equal((await post({ ...e3, grant: await grant() })).s, 409, "消したあとの出し直しも入らない");
  assert.equal((await call(`/effort/issuers/bridge/${id("inquiry", 5)}/erase`, {}, env.POE_BRIDGE_TOKEN)).s, 200); assert.equal((await send(a, { eventId: "event-0000000000005" })).s, 200, "Bridgeの合言葉で、Inquiry OSの証明は止められない");
  const marks = () => Object.values(db._dump("sp_quest_certificates/_effort_v1/revocations")); assert.ok(marks().every((m) => Object.keys(m).every((k) => ["erasedAt", "expiresAt"].includes(k))), "人の情報を残さない"); clock.t += 731 * 864e5; await sweep(); assert.equal(marks().length, 0, "期限が来たら印も消える");
});
test("発行だけを止める（POE_ALLOWED_CODES={}）と、新しい証明は入らないが、消すほうは動く", async (t) => {
  const { call, enter, send, env } = await open(t), a = (await enter("alice")).b.subject, g = (await call("/effort/grants", { source: "bridge", kind: "action" }, "alice")).b.grant;
  const ev = { grant: g, eventId: "event-0000000000009", kind: "action", code: "participated", digest: "c".repeat(64), retainUntil: String(Date.parse("2027-02-01")) }, br = await call("/effort/issuers/bridge/events", ev, env.POE_BRIDGE_TOKEN), iq = await send(a); assert.equal(br.s, 200); assert.equal(iq.s, 200);
  env.POE_ALLOWED_CODES = "{}"; assert.notEqual((await send(a, { eventId: "event-0000000000010" })).s, 200); assert.notEqual((await call("/effort/issuers/bridge/events", { ...ev, eventId: "event-0000000000011" }, env.POE_BRIDGE_TOKEN)).s, 200);
  assert.equal((await call(`/effort/issuers/bridge/${br.b.id}/revoke`, {}, env.POE_BRIDGE_TOKEN)).s, 200); assert.equal((await call(`/effort/issuers/inquiry/${iq.b.id}/erase`, {}, POE)).s, 200); assert.equal((await call("/effort/mine", null, "alice")).b.records.length, 0);
});
test("設定で「参加した」だけにもできる。画面にも「協力先の返答」は出ず、送られても入らない", async (t) => {
  const { call, enter, env } = await open(t); await enter("alice"); const s = (await call("/effort/sources")).b; assert.deepEqual(s.types.bridge, ["action"]);
  const r = await call("/effort/grants", { source: "bridge", kind: "assessment" }, "alice"); assert.notEqual(r.s, 200); assert.ok(!r.b.grant); const g = (await call("/effort/grants", { source: "bridge", kind: "action" }, "alice")).b.grant; assert.ok(g);
  const ev = { grant: g, eventId: "event-0000000000012", digest: "d".repeat(64), retainUntil: String(Date.parse("2027-02-01")) }, post = (x) => call("/effort/issuers/bridge/events", { ...ev, ...x }, env.POE_BRIDGE_TOKEN), n = async () => (await call("/effort/mine", null, "alice")).b.records.length;
  assert.notEqual((await post({ kind: "assessment", code: "partner_responded" })).s, 200); assert.equal(await n(), 0); assert.equal((await post({ kind: "action", code: "participated" })).s, 200); assert.equal(await n(), 1);
});
