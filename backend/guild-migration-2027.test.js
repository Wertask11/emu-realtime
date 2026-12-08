"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const m = require("./guild-migration-2027");

const snap = {
  takenAt: 1765000000000,
  guildMembers: {
    learn: { joins: ["0xA", "0xb"], supports: ["0xc"] },
    work: { joins: ["0xa", "0xd"], supports: [] },
    play: { joins: ["0xe"], supports: ["0xe"] },
    connect: { joins: ["0xF"], supports: [] },
    web3: { joins: [], supports: ["0xg"] }
  },
  votes: [{ id: "v1", guildId: "learn" }, { id: "v2", guildId: "connect" }, { id: "v3", guildId: "" }],
  quests: [{ id: "q1", guildId: "learn" }, { id: "q2", guildId: "work" }, { id: "q3", guildId: "web3" }, { id: "q0", guildId: "" }],
  wisdom: [{ id: "w1", tag: "LEARN" }, { id: "w2", tag: "Emu" }, { id: "w3", tag: "CONNECT" }, { id: "w4", tag: "MONEY" }]
};

test("旧5ギルドは決まったとおり新3ギルドへ寄る", () => {
  assert.equal(m.nextOf("learn"), "school");
  assert.equal(m.nextOf("work"), "school");
  assert.equal(m.nextOf("play"), "park");
  assert.equal(m.nextOf("connect"), "park");
  assert.equal(m.nextOf("web3"), "society");
  assert.equal(m.nextOf("school"), "school");
  assert.equal(m.nextOf(""), "");
  assert.equal(m.nextOf("unknown"), "");
});

test("参加は新ギルドで1人1回（LEARN と WORK の両方に入っている人は1人）", () => {
  const p = m.plan(snap);
  assert.equal(p.guilds.school.joins, 3);          // a, b, d（0xA と 0xa は同じ人）
  assert.equal(p.guilds.school.overlapJoins, 1);
  assert.equal(p.guilds.school.joinsBefore, 4);
  assert.equal(p.guilds.park.joins, 2);
  assert.equal(p.guilds.society.supports, 1);
});

test("議題・クエスト・知恵カードの件数は変わらず、未分類は増えない", () => {
  const p = m.plan(snap);
  assert.deepEqual(p.records.votes.byNext, { school: 1, park: 1, society: 0, unsorted: 1 });
  assert.deepEqual(p.records.quests.byNext, { school: 2, park: 0, society: 1, unsorted: 1 });
  assert.deepEqual(p.wisdom.byNext, { SCHOOL: 2, PARK: 1, SOCIETY: 0, その他: 1 });
  const v = m.validate(p);
  assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
});

test("知らないギルドIDがあれば照合で止める（勝手に未分類へ落とさない）", () => {
  const p = m.plan(Object.assign({}, snap, { quests: snap.quests.concat([{ id: "qx", guildId: "art" }]) }));
  const v = m.validate(p);
  assert.equal(v.ok, false);
  assert.ok(p.issues.some((i) => i.guildId === "art"));
});

test("控え（BACKUP）は旧ギルドの所属と元の guildId をそのまま残す", () => {
  const b = m.backupDoc(snap, "guilds-2027-dryrun");
  assert.deepEqual(b.members.learn.joins, ["0xa", "0xb"]);
  assert.equal(b.quests.find((q) => q.id === "q2").guildId, "work");
  assert.equal(b.wisdom.find((w) => w.id === "w2").tag, "Emu");
  assert.throws(() => m.backupDoc(snap, "x"));
});

test("plan は受け取った記録を書き換えない", () => {
  const copy = JSON.parse(JSON.stringify(snap));
  m.plan(snap); m.validate(m.plan(snap)); m.backupDoc(snap, "guilds-2027-dryrun");
  assert.deepEqual(snap, copy);
});
