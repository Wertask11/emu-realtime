"use strict";

/* 運営画面の「いまの SchoolPark」（park-admin.js）。
   オーナーだけが読めること。買った人の番号・アドレスを返さないこと。できる書き込みは、コメントの手入れだけであること。 */
const test = require("node:test"), assert = require("node:assert/strict"), http = require("node:http"), express = require("express");
const { makeFirestore } = require("./fake-firestore");
const { createParkAdminRouter } = require("./park-admin");

async function setup(breakOrders) {
  const db = makeFirestore(), col = db.collection;
  // 並べ替えと大小の比べは、チャットの読み込みだけが使う
  db.collection = (name) => {
    const c = col(name); if (breakOrders && name === "mitemiru_orders") return { where: () => ({ where: () => ({ get: async () => { throw new Error("down"); } }) }) };
    const rows = (f) => ({ orderBy: (_k, dir) => ({ limit: (n) => ({ get: async () => { const docs = (await c.get()).docs.filter((d) => !f || f(d.data())).sort((a, b) => (a.data().at - b.data().at) * (dir === "desc" ? -1 : 1)).slice(0, n); return { docs }; } }) }) });
    return name === "phase02_city_chat" ? { ...c, ...rows(), doc: (id) => ({ ...c.doc(id), update: (v) => c.doc(id).set(v, { merge: true }) }), where: (_k, _o, v) => rows((x) => x.at > v) } : c;
  };
  const requireOwner = (req, res, next) => req.headers["x-test-owner"] === "1" ? next() : res.status(403).json({ error: "OWNER_ONLY" });
  const app = express(); app.use(express.json()); app.use("/p", createParkAdminRouter({ db, requireOwner }).router);
  const server = http.createServer(app); await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const call = async (path, body, owner = true) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/p${path}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(owner ? { "x-test-owner": "1" } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, b: await r.json() }; };
  const put = (c, id, v) => col(c).doc(id).set(v);
  return { db, call, put, close: () => server.close() };
}
const proof = (source, code, more = {}) => ({ spid: "SP-SECRET", receipt: JSON.stringify({ source, code }), ...more });

test("only the owner can read or act", async (t) => {
  const x = await setup(); t.after(x.close);
  assert.equal((await x.call("", null, false)).s, 403); assert.equal((await x.call("/comments", { remove: "a" }, false)).s, 403);
});

test("orders, proofs and comments are counted, without the buyer's ID or address", async (t) => {
  const x = await setup(); t.after(x.close);
  await x.put("mitemiru_orders", "o1", { method: "jpy_card", status: "paid", productId: "pass2-no-7", passportId: "SP-SECRET", passTo: "0xSECRET", email: "secret@example.com", paidAtMs: 5 });
  await x.put("mitemiru_orders", "o2", { method: "jpy_card", status: "paid", productId: "pass2-no-8", passDelivery: { to: "0xSECRET" } });
  await x.put("mitemiru_orders", "o3", { method: "jpy_card", status: "paid", productId: "cap-1" });
  await x.put("mitemiru_orders", "o4", { method: "jpy_card", status: "pending_payment", productId: "pass2-no-9" });
  await x.put("phase02_stable_orders", "s1", { status: "paid", item: 11, wallet: "0xSECRET", spid: "SP-SECRET", paidAtMs: 3, passDelay: { text: "x" } });
  await x.put("phase02_stable_orders", "s2", { status: "fulfilled", item: 12 });
  const R = "sp_quest_certificates/_effort_v1/records";
  await x.put(R, "1", proof("emu", "quest_completed", { chain: { tokenId: "3" } })); await x.put(R, "2", proof("emu", "quest_completed")); await x.put(R, "3", proof("bridge", "participated"));
  await x.put(R, "4", proof("emu", "tested", { revoked: true })); await x.put(R, "5", proof("bridge", "participated", { pending: true }));
  await x.put("phase02_city_chat", "c1", { spid: "SP-SECRET", name: "あ", text: "こんにちは", at: 1, by: [], hidden: false });
  await x.put("phase02_city_chat", "c2", { spid: "SP-OTHER", name: "い", text: "かくれた文", at: 2, by: ["p", "q"], hidden: true });
  const { s, b } = await x.call("");
  assert.equal(s, 200);
  assert.deepEqual(b.orders, { waiting: [{ item: 11, how: "stable", paidAtMs: 3, told: true }, { item: 7, how: "card", paidAtMs: 5, told: false }], sent: 2 });
  assert.deepEqual(b.proofs, { total: 3, onchain: 1, by: { "emu.quest_completed": 2, "bridge.participated": 1 }, more: false });
  assert.deepEqual(b.comments.list.map((m) => [m.id, m.hidden === true, m.reports]), [["c2", true, 2], ["c1", false, 0]]);
  assert.doesNotMatch(JSON.stringify(b), /SECRET|secret@|SP-OTHER/);
  // 手入れ
  assert.equal((await x.call("/comments", { restore: "c2" })).b.list[0].hidden, undefined);
  assert.equal((await x.call("/comments", { stop: "c2" })).b.list[0].stopped, true); assert.equal((await x.call("/comments", { unstop: "c2" })).b.list[0].stopped, undefined);
  assert.equal((await x.call("/comments", { remove: "c2" })).b.list.length, 1); assert.equal((await x.call("/comments", { remove: "c2" })).s, 404);
  for (const bad of [{ text: "運営から" }, { report: "c1" }, { remove: "c1", stop: "c1" }, { remove: 1 }, {}]) assert.equal((await x.call("/comments", bad)).s, 400, JSON.stringify(bad));
});

test("one part that cannot be read does not hide the others", async (t) => {
  const x = await setup(true); t.after(x.close); const { s, b } = await x.call("");
  assert.equal(s, 200); assert.equal(b.orders, null); assert.equal(b.proofs.total, 0); assert.deepEqual(b.comments.list, []);
});
