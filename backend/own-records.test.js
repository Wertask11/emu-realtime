"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const { createOwnRecords } = require("./own-records"), { makeFirestore } = require("./fake-firestore");
const A = "0x" + "a".repeat(40), B = "0x" + "b".repeat(40), OLD = "0x" + "c".repeat(40);
const seed = () => ({
  sp_quests: { q1: { title: "一", series: "general", questNumber: 1, guildId: "learn", owner: "0xsecret", body: "本文" }, q2: { title: "二" }, q3: { title: "三", guildId: "new" }, q4: { title: "四" } },
  "sp_quests/q1/commits": { [A]: { name: "私", approved: true, approvedRounds: 2, lastApprovedAt: 9, approvedAt: 5, approvedBy: "0xboss" }, [B]: { name: "他人", approved: true } },
  "sp_quests/q2/commits": { [A]: { name: "私", approved: false } },
  "sp_quests/q3/commits": { [OLD]: { name: "私", approved: true } },
  "sp_quests/q4/commits": { [B]: { name: "他人", approved: true } },
  sp_votes: { v1: { title: "議題" }, v2: { title: "議題2" } }, "sp_votes/v1/ballots": { [A]: { optionId: "x" }, [B]: { optionId: "y" } }, "sp_votes/v2/ballots": { [B]: { optionId: "y" } },
  sp_guilds: { new: { name: "NEW Guild", short: "NEW", accent: "#123456", secret: 1 }, other: { name: "OTHER" } }
});
const identity = { findByUid: async uid => uid === "u" ? "SP-1" : null, readIdentity: async () => ({ status: "active", addresses: [A.toUpperCase().replace("0X", "0x"), OLD] }) };

test("本人の認められた完走と投票の数だけを返す。他人の名前・本文は出ない", async () => {
  const r = await createOwnRecords({ db: makeFirestore(seed()), identity }).mine("u", { walletAddress: A, chesAddress: A });
  assert.deepEqual(r.quests.map(q => q.id).sort(), ["q1", "q3"]); assert.equal(r.votes, 1);
  assert.deepEqual(r.quests.find(q => q.id === "q1").commits, [{ id: A, approved: true, approvedAt: 5, lastApprovedAt: 9, approvedRounds: 2 }]);
  assert.deepEqual(r.guilds, [{ id: "new", short: "NEW", name: "NEW Guild", accent: "#123456" }]);
  assert.doesNotMatch(JSON.stringify(r), /他人|本文|secret|boss|optionId/);
});
test("番号の無い人は自分の名義だけ。何も無ければ 0 件", async () => {
  const r = createOwnRecords({ db: makeFirestore(seed()), identity });
  assert.deepEqual((await r.mine("x", { walletAddress: OLD })).quests.map(q => q.id), ["q3"]);
  assert.deepEqual(await r.mine("y", { walletAddress: "0x" + "d".repeat(40) }), { quests: [], votes: 0, guilds: [] });
});
test("読めなかったら失敗を返し、0 件とは言わない。直ればすぐ読める", async () => {
  const db = makeFirestore(seed()), r = createOwnRecords({ db, identity }); db._breakAll("DOWN");
  await assert.rejects(r.mine("u", { walletAddress: A })); db._repair(); assert.equal((await r.mine("u", { walletAddress: A })).votes, 1);
});
