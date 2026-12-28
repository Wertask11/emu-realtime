"use strict";
// 完走と、ブロックチェーンに残すところ。チェーンは手元のにせもの。本物と同じコントラクトでの確かめは contracts-v2/test/effort-chain.cjs
const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto"), express = require("express"), ethers = require("ethers");
const { makeFirestore } = require("./fake-firestore"), { createEffortRouter } = require("./effort"), { openChain } = require("./effort-chain");
const W = "0x" + "a1".repeat(20), W2 = "0x" + "b2".repeat(20), BT = "b".repeat(48), BN = ethers.BigNumber.from;
function fakeChain() {
  const f = { owner: { [W]: "SP-alice", [W2]: "SP-bob" }, minted: [], byKey: new Map(), cut: 0, slow: 0, active: 0, most: 0 };
  f.contract = { tokenForCompletion: async (k) => BN(f.byKey.get(k) || 0), ownerOf: async (id) => f.minted[id - 1][0], mint: async (...a) => { f.most = Math.max(f.most, ++f.active); await new Promise((r) => setTimeout(r, 5)); f.active--; assert.ok(a[3].maxPriorityFeePerGas.gte(ethers.utils.parseUnits("25", "gwei"))); if (f.byKey.has(a[1])) throw new Error("AlreadyIssued"); f.minted.push(a); f.byKey.set(a[1], f.minted.length); return { hash: "0x" + String(f.minted.length).repeat(64).slice(0, 64) }; } };
  f.provider = { getFeeData: async () => ({}), waitForTransaction: async () => { if (f.cut) { f.cut--; throw new Error("cut"); } } }; return f;
}
async function open(t, extra = {}) {
  const f = fakeChain(), clock = { t: Date.parse("2027-01-02T00:00:00Z") }, env = { POE_CHAIN_ENABLED: "1", SP_QUEST_STAR_CONTRACT: "0x" + "c3".repeat(20), SP_QUEST_STAR_MINTER_PRIVATE_KEY: "0x" + "11".repeat(32), POE_BRIDGE_TOKEN: BT, POE_PRIVATE_KEY: crypto.generateKeyPairSync("ed25519").privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), POE_ALLOWED_CODES: '{"bridge":["participated","partner_responded","program_completed"],"emu":["quest_completed"]}', ...extra };
  const db = makeFirestore({ sp_identities: { "SP-alice": { status: "active", links: [{ kind: "firebase", subject: "x" }, { kind: "wallet", subject: W }] }, "SP-bob": { status: "active", links: [{ kind: "wallet", subject: W2 }] }, "SP-carol": { status: "active", links: [] } } });
  const user = (q, r, n) => { const u = (q.get("authorization") || "").slice(7); if (!u) return r.sendStatus(401); q.identity = { uid: u, account: { spid: "SP-" + u, walletAddress: "0x" + "ee".repeat(20) } }; n(); };
  const router = createEffortRouter({ db, identity: { findByAddress: async (a) => f.owner[a] || null }, requireFirebaseUser: user, env, now: () => clock.t, chain: openChain(env, () => f) }), app = express(); app.use(router); const srv = app.listen(0, "127.0.0.1"); await require("node:events").once(srv, "listening"); t.after(() => { srv.close(); srv.closeAllConnections(); });
  const call = async (p, body, who) => { const r = await fetch("http://127.0.0.1:" + srv.address().port + p, { method: body ? "POST" : "GET", headers: { ...(who ? { authorization: "Bearer " + who } : {}), "content-type": "application/json" }, body: body && JSON.stringify(body) }); return { s: r.status, b: await r.json().catch(() => ({})) }; };
  let n = 0; const issue = async (who, kind, code) => { const { grant } = (await call("/grants", { source: "bridge", kind }, who)).b; return call("/issuers/bridge/events", { grant, eventId: "event-" + String(++n).padStart(16, "0"), kind, code, digest: "a".repeat(64), retainUntil: String(clock.t + 729 * 864e5) }, BT); };
  const done = async (who = "alice") => { const { b } = await issue(who, "completion", "program_completed"); assert.equal((await call(`/records/${b.id}/accept`, {}, who)).s, 200); return b.id; }, mine = async (who = "alice") => (await call("/mine", null, who)).b.records, chain = (id, who = "alice", body = { sure: "1" }) => call(`/records/${id}/chain`, body, who);
  return { f, db, env, clock, router, call, issue, done, mine, chain };
}
test("Bridgeの完走は、参加とは別の受取コードがいる。プログラム以外の完走は出せない", async (t) => {
  const { call, issue, mine } = await open(t); assert.equal((await issue("alice", "completion", "quest_completed")).s, 400);
  const { grant } = (await call("/grants", { source: "bridge", kind: "action" }, "alice")).b; assert.equal((await call("/issuers/bridge/events", { grant, eventId: "event-9999999999999999", kind: "completion", code: "program_completed", digest: "a".repeat(64), retainUntil: String(Date.parse("2027-06-01")) }, BT)).s, 403, "参加のコードでは完走にできない"); assert.equal((await mine()).length, 0);
  assert.equal((await issue("alice", "completion", "program_completed")).s, 200); assert.deepEqual((await mine()).map((x) => [x.source, x.kind, x.pending]), [["bridge", "completion", true]]);
});
test("Emuのクエスト：何度呼んでも1件。別のクエストは別。本人が消したら戻らない。画面からは呼べない", async (t) => {
  const { router, call, mine } = await open(t), q = (questKey) => router.completeQuest({ spid: "SP-alice", questKey, evidence: { posts: 7 } }); await Promise.all([q("npc-1"), q("npc-1"), q("npc-1")]); await q("npc-2"); const r = await mine(); assert.equal(r.length, 2); assert.ok(r.every((x) => x.source === "emu" && x.kind === "completion" && !x.pending && x.retainUntil === null)); assert.equal((await mine("bob")).length, 0);
  await call(`/records/${r[0].id}/delete`, {}, "alice"); await q("npc-1"); await q("npc-2"); assert.equal((await mine()).length, 1); assert.equal((await call("/issuers/emu/events", { subject: "SP-alice", eventId: "event-0000000000000001", kind: "completion", code: "quest_completed", digest: "a".repeat(64) }, "x")).s, 503); await assert.rejects(router.completeQuest({ spid: "", questKey: "x", evidence: 1 }));
  const off = await open(t, { POE_ALLOWED_CODES: '{"bridge":["participated"]}' }); await assert.rejects(off.router.completeQuest({ spid: "SP-alice", questKey: "npc-1", evidence: 1 }), "許可していなければ残さない");
});
test("ブロックチェーン：本人の完走だけ。同意、受け取り、ウォレットが要る。人の情報は書かない", async (t) => {
  const { f, call, issue, done, mine, chain } = await open(t), id = await done(); assert.equal((await chain(id, "alice", {})).s, 400); assert.equal((await chain(id, "alice", { sure: "0" })).s, 400); assert.equal((await chain(id, "bob")).s, 404); assert.equal((await chain(id, "")).s, 401);
  const a = (await issue("alice", "action", "participated")).b.id; await call(`/records/${a}/accept`, {}, "alice"); assert.equal((await chain(a)).s, 403, "参加は残せない"); assert.equal((await chain((await issue("alice", "completion", "program_completed")).b.id)).s, 403, "受け取る前は残せない");
  const c = await done("carol"), no = await chain(c, "carol"); assert.deepEqual([no.s, no.b.error], [409, "WALLET_REQUIRED"], "アプリの名義には出さない"); assert.equal(f.minted.length, 0);
  const r = await chain(id); assert.equal(r.s, 200, JSON.stringify(r.b)); assert.equal(r.b.tokenId, "1"); assert.equal(f.minted[0][0], W); assert.match(f.minted[0][1], /^0x[a-f0-9]{64}$/); assert.ok(!JSON.stringify(f.minted[0]).includes("alice")); assert.ok(!JSON.stringify(f.minted[0]).includes(id), "証明の番号も書かない"); assert.deepEqual((await mine()).find((x) => x.id === id).chain, { tokenId: "1", tx: r.b.tx });
});
test("ブロックチェーン：続けて押しても、途中で切れても1つだけ。別の人とは順番に送る", async (t) => {
  const { f, done, chain } = await open(t), id = await done(), other = await done("bob"); const r = await Promise.all([chain(id), chain(id), chain(id), chain(other, "bob")]); assert.ok(r.every((x) => x.s === 200)); assert.equal(f.minted.length, 2); assert.equal(f.most, 1, "同時に送らない");
  const x = await done(); f.cut = 1; const cut = await chain(x); assert.deepEqual([cut.s, cut.b.error], [503, "CHAIN_RETRY"]); assert.equal(f.minted.length, 3); assert.equal((await chain(x)).b.tokenId, "3"); assert.equal(f.minted.length, 3);
});
test("ブロックチェーン：消す・取り消すと中身が変わる。期限では変わらない。番号を見せるのは選んだときだけ", async (t) => {
  const { f, db, call, done, chain, clock, router } = await open(t), key = (i) => f.minted[i][1], meta = async (i) => (await call("/chain/" + key(i))).b, ids = [await done(), await done(), await done()]; for (const i of ids) await chain(i);
  const s1 = (await call(`/records/${ids[0]}/share`, {}, "alice")).b.token; assert.equal((await call("/verify", { token: s1 })).b.chain, undefined); const s2 = (await call(`/records/${ids[0]}/share`, { chain: "1" }, "alice")).b.token; assert.equal((await call("/verify", { token: s2 })).b.chain.tokenId, "1"); const s3 = (await call(`/records/${ids[0]}/share`, {}, "alice")).b.token; assert.equal((await call("/verify", { token: s3 })).b.chain, undefined, "作り直すと、また見えない");
  assert.match((await meta(0)).name, /探究・WILの完走/); assert.ok(!JSON.stringify(await meta(0)).includes("alice")); await call(`/records/${ids[0]}/delete`, {}, "alice"); await call(`/issuers/bridge/${ids[1]}/revoke`, {}, BT); assert.equal((await meta(0)).attributes[0].value, "erased"); assert.equal((await meta(1)).attributes[0].value, "revoked"); assert.deepEqual(db._dump("sp_quest_certificates/_effort_v1/chain")[key(0)], { state: "erased" });
  clock.t += 800 * 864e5; await router.sweep(); assert.equal(Object.keys(db._dump("sp_quest_certificates/_effort_v1/records")).length, 0); assert.match((await meta(2)).name, /完走/); assert.equal((await call("/chain/0x" + "0".repeat(64))).s, 404); assert.equal((await call("/chain/x")).s, 404);
});
test("ブロックチェーン：上限と旗。1人は30日で5件、全員で1日30件", async (t) => {
  const { done, chain, clock, db } = await open(t); for (let i = 0; i < 5; i++) assert.equal((await chain(await done())).s, 200); const six = await done(); assert.equal((await chain(six)).b.error, "CHAIN_LIMIT"); assert.equal((await chain(await done("bob"), "bob")).s, 200); clock.t += 31 * 864e5; assert.equal((await chain(six)).s, 200);
  await db.collection("sp_quest_certificates").doc("_effort_v1").collection("chainuse").doc("all").set({ times: Array(30).fill(clock.t - 1), expiresAt: clock.t + 1e6 }); assert.equal((await chain(await done("bob"), "bob")).b.error, "CHAIN_BUSY");
  for (const x of [{ POE_CHAIN_ENABLED: "" }, { SP_QUEST_STAR_CONTRACT: "" }, { SP_QUEST_STAR_MINTER_PRIVATE_KEY: "" }]) { const o = await open(t, x); assert.equal((await o.call("/sources")).b.chain, false); assert.equal((await o.chain(await o.done())).s, 503); }
});
test("取り消せないので、送り先のウォレットは持ち主の台帳とも合わせる。食い違い・確認中・停止中のパスポートからは出さない", async (t) => {
  const { f, db, done, chain } = await open(t), id = await done(), person = db.collection("sp_identities").doc("SP-alice"), was = (await person.get()).data();
  for (const x of [{ ...was, status: "disabled" }, { ...was, duplicateReview: true }]) { await person.set(x); assert.equal((await chain(id)).s, 409); }
  await person.set(was); f.owner[W] = "SP-bob"; assert.equal((await chain(id)).s, 409, "台帳ではほかの人のもの"); delete f.owner[W]; assert.equal((await chain(id)).s, 409, "台帳に無い"); assert.equal(f.minted.length, 0);
  f.owner[W] = "SP-alice"; assert.equal((await chain(id)).s, 200); assert.equal(f.minted[0][0].toLowerCase(), W);
});
