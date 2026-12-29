"use strict";
// 完走と、ブロックチェーンに残すところ。チェーンは手元のにせもの。本物と同じコントラクトでの確かめは contracts-v2/test/effort-chain.cjs
const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto"), express = require("express"), ethers = require("ethers");
const { makeFirestore } = require("./fake-firestore"), { createEffortRouter } = require("./effort"), { openChain } = require("./effort-chain");
const W = "0x" + "a1".repeat(20), W2 = "0x" + "b2".repeat(20), BT = "b".repeat(48), BN = ethers.BigNumber.from;
// にせのチェーン。署名ずみの取引を受け取り、番号（nonce）ごとに1件だけ通す
function fakeChain() {
  const f = { owner: { [W]: "SP-alice", [W2]: "SP-bob" }, minted: [], byKey: new Map(), done: new Map(), pool: new Set(), nonce: 0, gas: 250000, base: "50", balance: "4", cut: 0, lost: 0, hold: null, sends: 0, active: 0, most: 0, wrong: null, block: null };
  const C = "0x" + "c3".repeat(20), I = new ethers.utils.Interface(["function tokenForCompletion(bytes32) view returns (uint256)", "function ownerOf(uint256) view returns (address)", "function mint(address,bytes32,string) returns (uint256)"]), gwei = (n) => ethers.utils.parseUnits(n, "gwei");
  f.mine = (raw) => { const x = ethers.utils.parseTransaction(raw); if (x.nonce !== f.nonce) return false; assert.equal(x.chainId, 137); assert.equal(x.to.toLowerCase(), C); f.nonce++; const a = I.decodeFunctionData("mint", x.data), dup = f.byKey.has(a[1]); if (!dup) { f.minted.push([a[0].toLowerCase(), a[1], a[2]]); f.byKey.set(a[1], f.minted.length); } f.done.set(x.hash, dup ? 0 : 1); return true; };
  f.provider = new (class extends ethers.providers.BaseProvider {
    constructor() { super({ chainId: 137, name: "matic" }); }
    async detectNetwork() { return { chainId: 137, name: "matic" }; }
    async perform(m, q) {
      if (m === "call") { const [n, a] = [q.transaction.data.slice(0, 10), q.transaction.data]; if (n === I.getSighash("tokenForCompletion")) return I.encodeFunctionResult("tokenForCompletion", [f.byKey.get(I.decodeFunctionData("tokenForCompletion", a)[0]) || 0]); return I.encodeFunctionResult("ownerOf", [f.wrong || f.minted[I.decodeFunctionData("ownerOf", a)[0].toNumber() - 1][0]]); }
      if (m === "getBalance") return ethers.utils.parseEther(f.balance); if (m === "estimateGas") return BN(f.gas); if (m === "getBlockNumber") return 100; throw new Error(m);
    }
    async getTransactionCount() { return f.nonce; }
    async getFeeData() { return { lastBaseFeePerGas: gwei(f.base), maxPriorityFeePerGas: gwei("1") }; }
    async send(m, [q, at]) {
      const hex = (v) => ethers.utils.hexValue(v); if (f.down) throw new Error("down"); if (m === "eth_blockNumber") return hex(100); if (m === "eth_getTransactionCount") return hex(Number(at) <= 68 ? (f.deep ?? f.nonce) : f.nonce);
      if (m === "eth_getTransactionByHash") return f.pool.has(q) ? { hash: q } : null;
      if (m === "eth_getTransactionReceipt") { if (f.cut && f.done.has(q)) { f.cut--; throw new Error("cut"); } return f.done.has(q) && !f.blind ? { status: hex(f.done.get(q)), blockNumber: hex(90), gasUsed: hex(200000), effectiveGasPrice: gwei("80").toHexString() } : null; }
      assert.equal(m, "eth_sendRawTransaction"); f.sends++; const x = ethers.utils.parseTransaction(q); assert.ok(x.maxPriorityFeePerGas.gte(gwei("25"))); f.most = Math.max(f.most, ++f.active); if (f.block) await f.block(); await new Promise((r) => setTimeout(r, 5)); f.active--; if (f.lost) { f.lost--; throw new Error("network"); } if (f.hold) { f.hold.push(q); f.pool.add(x.hash); return; } if (!f.done.has(x.hash) && !f.mine(q)) throw new Error("nonce too low");
    }
  })(); return f;
}
async function open(t, extra = {}) {
  const f = fakeChain(), clock = { t: Date.parse("2027-01-02T00:00:00Z") }, env = { POE_CHAIN_ENABLED: "1", SP_QUEST_STAR_CONTRACT: "0x" + "c3".repeat(20), SP_QUEST_STAR_MINTER_PRIVATE_KEY: "0x" + "11".repeat(32), POE_BRIDGE_TOKEN: BT, POE_PRIVATE_KEY: crypto.generateKeyPairSync("ed25519").privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), POE_ALLOWED_CODES: '{"bridge":["participated","partner_responded","program_completed"],"emu":["quest_completed"]}', ...extra };
  const db = makeFirestore({ sp_identities: { "SP-alice": { status: "active", links: [{ kind: "firebase", subject: "x" }, { kind: "wallet", subject: W }] }, "SP-bob": { status: "active", links: [{ kind: "wallet", subject: W2 }] }, "SP-carol": { status: "active", links: [] } } });
  const user = (q, r, n) => { const u = (q.get("authorization") || "").slice(7); if (!u) return r.sendStatus(401); q.identity = { uid: u, account: { spid: "SP-" + u, walletAddress: "0x" + "ee".repeat(20) } }; n(); };
  const router = createEffortRouter({ db, identity: { findByAddress: async (a) => f.owner[a] || null }, requireFirebaseUser: user, env, now: () => clock.t, chain: openChain(env, () => f.provider, { wait: 25, step: 5 }) }), app = express(); app.use(router); const srv = app.listen(0, "127.0.0.1"); await require("node:events").once(srv, "listening"); t.after(() => { srv.close(); srv.closeAllConnections(); });
  const call = async (p, body, who) => { const r = await fetch("http://127.0.0.1:" + srv.address().port + p, { method: body ? "POST" : "GET", headers: { ...(who ? { authorization: "Bearer " + who } : {}), "content-type": "application/json" }, body: body && JSON.stringify(body) }); return { s: r.status, b: await r.json().catch(() => ({})) }; };
  let n = 0; const issue = async (who, kind, code) => { const { grant } = (await call("/grants", { source: "bridge", kind }, who)).b; return call("/issuers/bridge/events", { grant, eventId: "event-" + String(++n).padStart(16, "0"), kind, code, digest: "a".repeat(64), retainUntil: String(clock.t + 729 * 864e5) }, BT); };
  const done = async (who = "alice") => { const { b } = await issue(who, "completion", "program_completed"); assert.equal((await call(`/records/${b.id}/accept`, {}, who)).s, 200); return b.id; }, mine = async (who = "alice") => (await call("/mine", null, who)).b.records, chain = (id, who = "alice", body = { sure: "1" }) => call(`/records/${id}/chain`, body, who);
  const used = () => db._dump("sp_quest_certificates/_effort_v1/chainuse"), row = (id) => db._dump("sp_quest_certificates/_effort_v1/records")[id];
  return { f, db, env, clock, router, call, issue, done, mine, chain, used, row };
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
  const x = await done(); f.cut = 99; const cut = await chain(x); f.cut = 0; assert.deepEqual([cut.s, cut.b.error], [503, "CHAIN_RETRY"]); assert.equal(f.minted.length, 3); const again = await chain(x); assert.equal(again.b.tokenId, "3"); assert.match(again.b.tx, /^0x[a-f0-9]{64}$/, "監査08：途中で切れても、取引番号は残る"); assert.ok(f.done.has(again.b.tx)); assert.equal(f.minted.length, 3);
});
test("ブロックチェーン：消す・取り消すと中身が変わる。期限では変わらない。番号を見せるのは選んだときだけ", async (t) => {
  const { f, db, call, done, chain, clock, router } = await open(t), key = (i) => f.minted[i][1], meta = async (i) => (await call("/chain/" + key(i))).b, ids = [await done(), await done(), await done()]; for (const i of ids) await chain(i);
  const s1 = (await call(`/records/${ids[0]}/share`, {}, "alice")).b.token; assert.equal((await call("/verify", { token: s1 })).b.chain, undefined); const s2 = (await call(`/records/${ids[0]}/share`, { chain: "1" }, "alice")).b.token; assert.equal((await call("/verify", { token: s2 })).b.chain.tokenId, "1"); const s3 = (await call(`/records/${ids[0]}/share`, {}, "alice")).b.token; assert.equal((await call("/verify", { token: s3 })).b.chain, undefined, "作り直すと、また見えない");
  assert.match((await meta(0)).name, /探究・WILの完走/); assert.ok(!JSON.stringify(await meta(0)).includes("alice")); await call(`/records/${ids[0]}/delete`, {}, "alice"); await call(`/issuers/bridge/${ids[1]}/revoke`, {}, BT); assert.equal((await meta(0)).attributes[0].value, "erased"); assert.equal((await meta(1)).attributes[0].value, "revoked"); assert.deepEqual(db._dump("sp_quest_certificates/_effort_v1/chain")[key(0)], { state: "erased" });
  clock.t += 800 * 864e5; await router.sweep(); assert.equal(Object.keys(db._dump("sp_quest_certificates/_effort_v1/records")).length, 0); assert.match((await meta(2)).name, /完走/); assert.equal((await call("/chain/0x" + "0".repeat(64))).s, 404); assert.equal((await call("/chain/x")).s, 404);
});
test("ブロックチェーン：上限と旗。1人は30日で5件、全員で1日30件", async (t) => {
  const { done, chain, clock, db } = await open(t); for (let i = 0; i < 5; i++) assert.equal((await chain(await done())).s, 200); const six = await done(); assert.equal((await chain(six)).b.error, "CHAIN_LIMIT"); assert.equal((await chain(await done("bob"), "bob")).s, 200); clock.t += 31 * 864e5; assert.equal((await chain(six)).s, 200);
  const all = (sends) => db.collection("sp_quest_certificates").doc("_effort_v1").collection("chainuse").doc("all").set({ sends, expiresAt: clock.t + 1e6 }), bob = async () => (await chain(await done("bob"), "bob")).b; await all(Array(30).fill({ n: "x", at: clock.t - 1, cost: 0.001 })); assert.equal((await bob()).error, "CHAIN_BUSY");
  for (const x of [{ POE_CHAIN_ENABLED: "" }, { SP_QUEST_STAR_CONTRACT: "" }, { SP_QUEST_STAR_MINTER_PRIVATE_KEY: "" }]) { const o = await open(t, x); assert.equal((await o.call("/sources")).b.chain, false); assert.equal((await o.chain(await o.done())).s, 503); }
});
test("取り消せないので、送り先のウォレットは持ち主の台帳とも合わせる。食い違い・確認中・停止中のパスポートからは出さない", async (t) => {
  const { f, db, done, chain } = await open(t), id = await done(), person = db.collection("sp_identities").doc("SP-alice"), was = (await person.get()).data();
  for (const x of [{ ...was, status: "disabled" }, { ...was, duplicateReview: true }]) { await person.set(x); assert.equal((await chain(id)).s, 409); }
  await person.set(was); f.owner[W] = "SP-bob"; assert.equal((await chain(id)).s, 409, "台帳ではほかの人のもの"); delete f.owner[W]; assert.equal((await chain(id)).s, 409, "台帳に無い"); assert.equal(f.minted.length, 0);
  f.owner[W] = "SP-alice"; assert.equal((await chain(id)).s, 200); assert.equal(f.minted[0][0].toLowerCase(), W);
});
test("監査01：送る前に消したら、発行しない。送ったあとは、終わるまで消せない。終わったら消せて、中身も変わる", async (t) => {
  const { f, call, done, chain, mine, router, clock } = await open(t), del = (id) => call(`/records/${id}/delete`, {}, "alice"), pay = f.provider.getBalance; const a = await done(); let gone; f.provider.getBalance = async (...x) => { gone = await del(a); return pay.apply(f.provider, x); }; assert.equal((await chain(a)).s, 404); assert.equal(gone.s, 200); assert.equal(f.minted.length, 0); assert.equal(f.sends, 0); f.provider.getBalance = pay;
  const b = await done(); let mid; f.block = async () => { f.block = null; mid = [await del(b), await call(`/issuers/bridge/${b}/revoke`, {}, BT), await call(`/issuers/bridge/${b}/erase`, {}, BT)]; }; assert.equal((await chain(b)).s, 200); assert.deepEqual(mid.map((x) => [x.s, x.b.error]), Array(3).fill([409, "CHAIN_SENDING"])); assert.equal((await del(b)).s, 200); assert.equal((await call("/chain/" + f.minted[0][1])).b.attributes[0].value, "erased");
  const c = await done(); f.hold = []; assert.equal((await chain(c)).b.error, "CHAIN_RETRY"); assert.equal((await mine())[0].sending, true); assert.equal((await del(c)).s, 409, "まだ分からない間は消せない"); f.mine(f.hold[0]); assert.equal((await del(c)).s, 200, "届いたと分かれば、すぐ消せる"); assert.equal((await call("/chain/" + f.minted[1][1])).b.attributes[0].value, "erased");
  const d = await done(); f.hold = []; await chain(d); clock.t += 25 * 36e5; const sends = f.sends; await router.sweep(); assert.equal(f.sends, sends, "掃除は、送らない"); assert.equal((await del(d)).s, 200, "1日たっても分からなければ、消せる"); f.hold = null; assert.equal(f.minted.length, 2);
});
test("監査01：送る直前に落ちても、押せば続きから終わる。掃除は送らない。別の取引と入れかわったら、時間をあけて2回確かめてから、もう一度送れる", async (t) => {
  const { f, done, chain, mine, clock, router, row } = await open(t), a = await done(); f.lost = 1; assert.equal((await chain(a)).b.error, "CHAIN_RETRY"); assert.equal(f.minted.length, 0); clock.t += 3 * 6e4; await router.sweep(); assert.equal(f.minted.length, 0, "監査11・14：掃除は読むだけ"); assert.equal((await chain(a)).b.tokenId, "1"); assert.equal((await mine())[0].chain.tokenId, "1"); assert.equal(row(a).flight, undefined);
  const b = await done(); f.lost = 1; await chain(b); f.nonce++; const n = f.sends; for (let i = 0; i < 3; i++) assert.equal((await chain(b)).s, 503, "1回目の答えでは決めない"); assert.equal(f.sends, n, "入れかわったかもしれない分は、送り直さない"); clock.t += 6 * 6e4; assert.equal((await chain(b)).b.tokenId, "2"); assert.equal(f.minted.length, 2);
  const c = await done(); f.hold = []; await chain(c); const [raw] = f.hold; f.hold = null; f.pool.clear(); f.nonce++; for (let i = 0; i < 3; i++) { clock.t += 6 * 6e4; await router.sweep(); } assert.ok(row(c).chain.last); assert.equal(row(c).flight, undefined); f.nonce--; f.mine(raw); const late = await chain(c); assert.equal(late.b.tokenId, "3", "あとから届いていた分は、そのまま使う"); assert.equal(late.b.tx, ethers.utils.keccak256(raw)); assert.equal(f.minted.length, 3);
});
test("監査02：上限は、実際に送った数で数える。予約だけの分は数えない。手数料にも上限がある", async (t) => {
  const o = await open(t), { f, done, chain, clock, used, db } = o, ids = []; for (let i = 0; i < 6; i++) ids.push(await done()); f.provider.estimateGas = async () => { throw new Error("down"); }; for (const i of ids.slice(0, 5)) assert.equal((await chain(i)).s, 503); assert.equal(used().all, undefined, "送っていない分は数えない"); delete f.provider.estimateGas; clock.t += 31 * 864e5;
  const r = []; for (const i of ids) r.push((await chain(i)).s); assert.deepEqual(r, [200, 200, 200, 200, 200, 429]); assert.equal(f.minted.length, 5); const s = used().all.sends; assert.equal(s.length, 5); assert.ok(s.every((x) => Math.abs(x.cost - 0.016) < 1e-9), "実際の手数料に直す"); assert.ok(!JSON.stringify(used()).includes("alice")); assert.ok(!JSON.stringify(used()).includes(f.minted[0][1]), "人と証明を結びつけない");
  const bob = async () => (await chain(await done("bob"), "bob")).b.error, all = (sends) => db.collection("sp_quest_certificates").doc("_effort_v1").collection("chainuse").doc("all").set({ sends, expiresAt: clock.t + 1e6 }); f.base = "600"; assert.equal(await bob(), "CHAIN_FEE"); f.base = "50"; f.balance = "1.02"; assert.equal(await bob(), "CHAIN_BUDGET"); f.balance = "4";
  await all([{ n: "x", at: clock.t - 1, cost: 0.99 }]); assert.equal(await bob(), "CHAIN_BUSY"); await all([{ n: "x", at: clock.t - 2 * 864e5, cost: 2.99 }]); assert.equal(await bob(), "CHAIN_BUDGET"); await all([{ n: "x", at: clock.t - 31 * 864e5, cost: 2.99 }]); assert.equal(await bob(), undefined); assert.equal(f.minted.length, 6);
});
test("監査02：同時に6件押しても、30日で5件まで", async (t) => {
  const { f, done, chain } = await open(t), ids = []; for (let i = 0; i < 6; i++) ids.push(await done()); const r = await Promise.all(ids.map((i) => chain(i))); assert.equal(r.filter((x) => x.s === 200).length, 5); assert.equal(f.minted.length, 5); assert.equal(f.most, 1);
});
test("監査03：発行後の持ち主がちがえば、成功にしない。もう一度押しても発行しない", async (t) => {
  const { f, call, done, chain, mine } = await open(t), id = await done(); f.wrong = W2; for (let i = 0; i < 2; i++) { const r = await chain(id); assert.deepEqual([r.s, r.b.error], [409, "CHAIN_CHECK"]); } assert.equal(f.minted.length, 1); assert.equal((await mine())[0].chain, null); assert.equal((await call(`/records/${id}/delete`, {}, "alice")).s, 200);
});
test("監査03：並んでいる間にウォレットをつなぎかえたら、送らない", async (t) => {
  const { f, db, done, chain } = await open(t), id = await done(), p = db.collection("sp_identities").doc("SP-alice"), was = f.provider.getBalance; f.provider.getBalance = async (...a) => { await p.set({ status: "active", links: [{ kind: "wallet", subject: W2 }] }); return was.apply(f.provider, a); }; assert.equal((await chain(id)).b.error, "WALLET_REQUIRED"); assert.equal(f.sends, 0);
});
test("監査05：クエストの証明書と同じ列に並ぶ。別のサーバーが札を持っている間は、送らない", async (t) => {
  const { f, db, done, chain } = await open(t), { createMintLine } = require("./mint-line"), other = createMintLine(db), id = await done(), log = []; let go; const first = other(() => new Promise((r) => { go = () => { log.push("quest"); r(); }; })); const mine = chain(id).then((x) => { log.push("poe"); return x; }); await new Promise((r) => setTimeout(r, 40)); assert.equal(f.sends, 0); go(); await first; assert.equal((await mine).s, 200); assert.deepEqual(log, ["quest", "poe"]);
  const line = db.collection("sp_quest_certificates").doc("_effort_v1").collection("chainuse").doc("line"), quick = createMintLine(db, { wait: 30, step: 10 }); await line.set({ by: "server-b", until: Date.now() + 6e4 }); await assert.rejects(quick(async () => 1), { code: "MINT_LINE_BUSY" }); await line.set({ by: "server-b", until: Date.now() - 1 }); assert.equal(await quick(async () => 1), 1, "落ちたサーバーの札は、期限で外れる");
  const x = await done(), get = f.provider.getBalance; f.provider.getBalance = async (...a) => { await line.set({ by: "server-b", until: Date.now() + 6e4 }); return get.apply(f.provider, a); }; const n = f.sends; assert.equal((await chain(x)).s, 503, "札をなくしていたら送らない"); assert.equal(f.sends, n); await line.set({ by: "", until: 0 });
});
test("監査06：発行を止めると、ブロックチェーンにも出ない。消すことと、送りかけの確かめは続く", async (t) => {
  const { f, env, call, done, chain, clock, router, row } = await open(t), a = await done(), b = await done(); f.hold = []; await chain(b); env.POE_ALLOWED_CODES = "{}"; assert.equal((await chain(a)).s, 503); assert.equal(f.minted.length, 0); f.mine(f.hold[0]); clock.t += 3 * 6e4; await router.sweep(); assert.equal(row(b).chain.tokenId, "1"); assert.equal((await call(`/records/${a}/delete`, {}, "alice")).s, 200);
  const o = await open(t, { POE_CHAIN_ENABLED: "" }); assert.equal((await o.call("/sources")).b.chain, false);
});
test("監査10：何日も終わらなかった分も、上限に入れて数える。続きから送るときも、上限を確かめ直す", async (t) => {
  const { f, done, chain, clock, router, used } = await open(t), old = await done(), all = () => used().all.sends; f.lost = 1; await chain(old); clock.t += 31 * 864e5; await router.sweep(); assert.equal(all().length, 1, "終わっていない分は、30日たっても残る"); const ids = []; for (let i = 0; i < 5; i++) ids.push(await done());
  f.nonce++; const r = []; for (const i of ids) r.push((await chain(i)).s); assert.deepEqual(r, [200, 200, 200, 200, 429]); assert.equal(f.minted.length, 4); f.nonce--; f.deep = 0;
  const x = await open(t), a = []; for (let i = 0; i < 6; i++) a.push(await x.done()); x.f.lost = 1; await x.chain(a[0]); x.clock.t += 31 * 864e5; const mine = Object.keys(x.used()).find((k) => k !== "all" && k !== "line"), col = x.db.collection("sp_quest_certificates").doc("_effort_v1").collection("chainuse"); await col.doc(mine).set({ sends: Array.from({ length: 5 }, (_, i) => ({ n: "o" + i, at: x.clock.t, open: false })), expiresAt: x.clock.t + 1e6 }); const n = x.f.sends; assert.equal((await x.chain(a[0])).b.error, "CHAIN_LIMIT", "続きからでも、上限をこえたら送らない"); assert.equal(x.f.sends, n);
  const y = await open(t), z = await y.done(); y.f.hold = []; await y.chain(z); await y.db.collection("sp_quest_certificates").doc("_effort_v1").collection("chainuse").doc("all").delete(); y.f.mine(y.f.hold[0]); y.clock.t += 40 * 864e5; await y.router.sweep(); assert.equal(y.used().all.sends.length, 1, "記録が消えていても、終わったときに書き足す");
});
test("監査11：発行を止めたら、送っていない分は、押しても掃除しても送られない", async (t) => {
  const { f, env, done, chain, clock, router } = await open(t), a = await done(); f.lost = 1; await chain(a); const n = f.sends; env.POE_ALLOWED_CODES = "{}"; for (let i = 0; i < 4; i++) { clock.t += 20 * 6e4; await router.sweep(); assert.equal((await chain(a)).s, 503); } assert.equal(f.sends, n); assert.equal(f.minted.length, 0);
});
test("監査12：1日たった分を続きから送るときも、消すのと重ならない。消えていたら送らない", async (t) => {
  const { f, call, done, chain, clock, row } = await open(t), del = (id) => call(`/records/${id}/delete`, {}, "alice"), a = await done(); f.lost = 1; await chain(a); clock.t += 25 * 36e5; let mid; f.block = async () => { f.block = null; mid = await del(a); }; const r = await chain(a); assert.equal(r.s, 200); assert.deepEqual([mid.s, mid.b.error], [409, "CHAIN_SENDING"]); assert.ok(row(a)); assert.equal(f.minted.length, 1);
  const b = await done(); f.lost = 1; await chain(b); clock.t += 25 * 36e5; const send = f.provider.send, n = f.sends; let gone; f.provider.send = async (m, q) => { if (!gone && m === "eth_getTransactionByHash") { gone = 1; gone = await del(b); } return send.call(f.provider, m, q); }; assert.equal((await chain(b)).s, 404); assert.equal(gone.s, 200); assert.equal(f.sends, n); assert.equal(f.minted.length, 1);
});
test("監査13：「送る」と記録したあとで札をなくしたら、送らない。動いている間は札の期限をのばす", async (t) => {
  const { f, db, done, chain, row } = await open(t), id = await done(), line = db.collection("sp_quest_certificates").doc("_effort_v1").collection("chainuse").doc("line"), send = f.provider.send; f.provider.send = async (m, q) => { if (m === "eth_getTransactionReceipt" && row(id).flight) { f.provider.send = send; await line.set({ by: "server-b", until: Date.now() + 6e4 }); } return send.call(f.provider, m, q); }; assert.equal((await chain(id)).s, 503); assert.equal(f.sends, 0); await line.set({ by: "", until: 0 }); assert.equal((await chain(id)).s, 200); assert.equal(f.minted.length, 1);
  const { createMintLine } = require("./mint-line"), short = createMintLine(db, { lease: 100 }), other = createMintLine(db, { lease: 100, wait: 20, step: 5 }); let ok = 0; await short(async (held) => { await new Promise((r) => setTimeout(r, 350)); await held(); ok = 1; }); assert.equal(ok, 1); await other(async () => {});
});
test("監査14：本人の操作と、掃除が重なっても、送るのは1か所だけ", async (t) => {
  const { f, done, chain, clock, router } = await open(t), id = await done(); f.lost = 1; await chain(id); clock.t += 3 * 6e4; const n = f.sends; f.most = 0; await Promise.all([router.sweep(), chain(id), router.sweep(), router.sweep(), chain(id)]); assert.equal(f.most, 1); assert.equal(f.sends, n + 1); assert.equal(f.minted.length, 1); assert.equal((await chain(id)).b.tokenId, "1");
});
test("監査15：チェーンの答えが食いちがう間は、終わったことにしない。消すのも待つ", async (t) => {
  const { f, call, done, chain, clock, router, row } = await open(t), del = (id) => call(`/records/${id}/delete`, {}, "alice"), a = await done(); f.hold = []; await chain(a); f.pool.clear(); f.nonce = 1; assert.equal((await del(a)).s, 409, "1回だけ「入れかわった」と言われても、消さない"); f.nonce = 0; await router.sweep(); clock.t += 6 * 6e4; await router.sweep(); f.nonce = 1; await router.sweep(); assert.equal((await del(a)).s, 409, "答えが戻ったら、数え直す"); assert.ok(row(a).chain.sent); f.nonce = 0; f.deep = 0; f.mine(f.hold[0]); f.blind = true; assert.equal((await del(a)).s, 200, "発行ずみと読めたら消せる"); assert.equal(f.minted.length, 1);
  const o = await open(t), b = await o.done(); o.f.hold = []; await o.chain(b); o.f.pool.clear(); o.f.nonce = 1; o.f.deep = 0; for (let i = 0; i < 3; i++) { o.clock.t += 6 * 6e4; await o.router.sweep(); } assert.ok(o.row(b).chain.sent, "32ブロック前の番号が進むまでは、決めない");
});
test("監査16：終わった分の時刻と手数料は、30日で消える。ほかの人の発行が続いても", async (t) => {
  const { done, chain, clock, router, used } = await open(t); await chain(await done()); clock.t += 20 * 864e5; await chain(await done("bob"), "bob"); assert.equal(used().all.sends.length, 2); clock.t += 11 * 864e5; await router.sweep(); assert.equal(used().all.sends.length, 1); clock.t += 20 * 864e5; await router.sweep(); assert.equal(used().all, undefined); assert.deepEqual(Object.keys(used()), ["line"]);
});
test("監査15：確認が重なっても、あいだに「まだ分からない」があれば、2回続けてとは数えない", async (t) => {
  // look の答えと、終わる順番を、試験から決める
  const { f, done, chain, clock, router, row } = await open(t), id = await done(); f.hold = []; await chain(id); f.pool.clear(); const [raw] = f.hold; f.hold = null; const send = f.provider.send.bind(f.provider); let gate = null; const until = () => { let go; const p = new Promise((r) => (go = r)); return { p, go }; };
  f.provider.send = async (m, a) => { const g = gate; if (m === "eth_getTransactionByHash" && g && !g.used) { g.used = true; const v = await send(m, a); g.at.go(); await g.p.p; return g.open ? { hash: a[0] } : v; } return send(m, a); };
  const slow = (open) => { gate = { open, at: until(), p: until() }; const g = gate, run = router.sweep(); return { reach: g.at.p, end: async () => { g.p.go(); await run; } }; };
  clock.t += 3 * 6e4; f.nonce = 1; // 番号は、別の取引が使ったように見える
  // 先に始めた「まだ分からない」が、あとから終わる
  const a = slow(true); await a.reach; await router.sweep(); assert.ok(row(id).chain.sent.goneAt, "1回目"); await a.end(); assert.equal(row(id).chain.sent.goneAt, 0, "重なっていても、印を消す"); clock.t += 6 * 6e4; await router.sweep(); assert.ok(row(id).chain.sent, "ここが、あらためて1回目"); assert.ok(row(id).chain.sent.goneAt);
  // 先に始めた「入れかわった」が、「まだ分からない」のあとに終わる
  const b = slow(false); await b.reach; f.pool.add(row(id).chain.sent.tx); await router.sweep(); f.pool.clear(); assert.equal(row(id).chain.sent.goneAt, 0); clock.t += 6 * 6e4; await b.end(); assert.equal(row(id).chain.sent.goneAt, 0, "古い答えは数えない"); assert.ok(row(id).chain.sent);
  // 間があいていないものは、2回目に数えない。続けて2回なら、決める
  await router.sweep(); const c = slow(false); await c.reach; clock.t += 6 * 6e4; await c.end(); assert.ok(row(id).chain.sent, "始めたのが早すぎる"); await router.sweep(); assert.equal(row(id).chain.sent, undefined); assert.ok(row(id).chain.last); assert.equal(f.minted.length, 0); f.nonce = 0; f.mine(raw); assert.equal((await chain(id)).b.tokenId, "1"); assert.equal(f.minted.length, 1);
});
test("監査16：手数料は、証明の中には残さない。あとから届いた分は、チェーンの額で数える", async (t) => {
  const { f, done, chain, clock, router, row, used } = await open(t), id = await done(); f.hold = []; await chain(id); const [raw] = f.hold; f.hold = null; f.pool.clear(); f.nonce++; for (let i = 0; i < 3; i++) { clock.t += 6 * 6e4; await router.sweep(); }
  assert.deepEqual(Object.keys(row(id).chain.last).sort(), ["n", "to", "tx"]); clock.t += 31 * 864e5; await router.sweep(); assert.equal(used().all, undefined); assert.ok(!JSON.stringify(row(id)).includes("cost"), "30日たてば、手数料はどこにも残らない");
  f.nonce--; f.mine(raw); assert.equal((await chain(id)).b.tokenId, "1"); assert.equal(used().all.sends[0].cost, 0.016); assert.ok(!JSON.stringify(row(id)).includes("cost"));
});
