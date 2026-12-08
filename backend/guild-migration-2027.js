"use strict";

/* 旧5ギルド → 新3ギルドの移行（2027・全12章 第3章／Q8）。

   決まっていること：
     LEARN・WORK → SCHOOL ／ PLAY・CONNECT → PARK ／ WEB3 → SOCIETY
     旧名称・所属・活動履歴を内部に保存し、移行後は新3ギルドだけを表示する。
     既存ID・内容・参加・完了・成果・貢献・公開URLを守る。報酬を重複させない。
     工程：AUDIT → MAPPING → DESIGN → BACKUP → DRY RUN → VALIDATION → APPROVAL
           → MIGRATION → VERIFICATION → MONITORING（1/1 目標・条件付き）

   このやり方では、記録の guildId・知恵カードの分類は書き換えない。
   画面が読むときに寄せる（frontend/public/schoolpark/guild-store.js）。
   だから「移行」で本番に書くのは、移行前の控え（BACKUP）だけ。
   表示の切り替えは guild-store.js の THREE_GUILDS.approved（創業者の承認後）。

   ここは記録を受け取って計画と照合結果を返すだけ（読み書きしない）。
   tools/guild-migration/dry-run.cjs が、運営が書き出した JSON を渡して試す。 */

const LEGACY_TO_NEXT = Object.freeze({
  learn: "school", work: "school", play: "park", connect: "park", web3: "society"
});
const NEXT_IDS = Object.freeze(["school", "park", "society"]);
const TAG_TO_NEXT = Object.freeze({
  LEARN: "SCHOOL", WORK: "SCHOOL", PLAY: "PARK", CONNECT: "PARK", WEB3: "SOCIETY", Emu: "SCHOOL"
});

function nextOf(guildId) {
  const id = String(guildId || "");
  if (NEXT_IDS.includes(id)) return id;
  return LEGACY_TO_NEXT[id] || "";
}

function lower(v) { return String(v || "").trim().toLowerCase(); }

/* snapshot の形（運営が書き出したもの）:
   {
     takenAt: ミリ秒,
     guildMembers: { learn: { joins: [addr...], supports: [addr...] }, ... },
     votes:  [{ id, guildId }],
     quests: [{ id, guildId, series, questNumber }],
     wisdom: [{ id, tag }]
   }
   個人の名前・本文は要らない（IDと分類だけで照合できる）。 */
function plan(snapshot) {
  const snap = snapshot || {};
  const members = snap.guildMembers || {};
  const out = {
    takenAt: Number(snap.takenAt) || null,
    guilds: {},
    records: { votes: tally(snap.votes, "guildId"), quests: tally(snap.quests, "guildId") },
    wisdom: tallyTags(snap.wisdom),
    unknownGuildIds: [],
    issues: []
  };
  NEXT_IDS.forEach((n) => {
    out.guilds[n] = { legacy: Object.keys(LEGACY_TO_NEXT).filter((k) => LEGACY_TO_NEXT[k] === n),
      joins: 0, supports: 0, joinsBefore: 0, supportsBefore: 0, overlapJoins: 0, overlapSupports: 0 };
  });
  ["joins", "supports"].forEach((sub) => {
    const seen = {};
    NEXT_IDS.forEach((n) => { seen[n] = new Set(); });
    Object.keys(members).forEach((gid) => {
      const n = nextOf(gid);
      const rows = ((members[gid] || {})[sub]) || [];
      if (!n) {
        if (rows.length && !out.unknownGuildIds.includes(gid)) out.unknownGuildIds.push(gid);
        return;
      }
      const before = sub === "joins" ? "joinsBefore" : "supportsBefore";
      const overlap = sub === "joins" ? "overlapJoins" : "overlapSupports";
      rows.forEach((a) => {
        const k = lower(a);
        if (!k) return;
        out.guilds[n][before] += 1;
        if (seen[n].has(k)) out.guilds[n][overlap] += 1;
        else seen[n].add(k);
      });
    });
    NEXT_IDS.forEach((n) => { out.guilds[n][sub] = seen[n].size; });
  });
  ["votes", "quests"].forEach((k) => {
    Object.keys(out.records[k].byGuild).forEach((gid) => {
      if (gid && !nextOf(gid)) out.issues.push({ kind: "unknown-guild", collection: k, guildId: gid });
    });
  });
  return out;
}

function tally(list, field) {
  const byGuild = {};
  const byNext = { school: 0, park: 0, society: 0, unsorted: 0 };
  (list || []).forEach((r) => {
    const gid = String((r || {})[field] || "");
    byGuild[gid] = (byGuild[gid] || 0) + 1;
    const n = nextOf(gid);
    byNext[n || "unsorted"] += 1;
  });
  return { total: (list || []).length, byGuild, byNext };
}

function tallyTags(list) {
  const byTag = {};
  const byNext = { SCHOOL: 0, PARK: 0, SOCIETY: 0, その他: 0 };
  (list || []).forEach((w) => {
    const t = String((w || {}).tag || "").trim();
    byTag[t] = (byTag[t] || 0) + 1;
    const n = TAG_TO_NEXT[t] || (["SCHOOL", "PARK", "SOCIETY"].includes(t) ? t : "その他");
    byNext[n] += 1;
  });
  return { total: (list || []).length, byTag, byNext };
}

/* 照合（VALIDATION）。移行の前後で、どの記録も1つの新ギルドかつ「未分類」に
   増えていないこと、参加者が消えていないことを確かめる。 */
function validate(p) {
  const checks = [];
  const pass = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail || "" });
  ["votes", "quests"].forEach((k) => {
    const r = p.records[k];
    const mapped = r.byNext.school + r.byNext.park + r.byNext.society + r.byNext.unsorted;
    pass(k + ": 件数が変わらない", mapped === r.total, mapped + " / " + r.total);
    const unsortedBefore = r.byGuild[""] || 0;
    pass(k + ": 未分類が増えない", r.byNext.unsorted === unsortedBefore,
      "未分類 " + r.byNext.unsorted + "（移行前 " + unsortedBefore + "）");
  });
  NEXT_IDS.forEach((n) => {
    const g = p.guilds[n];
    pass(n + ": 参加者が消えない（重複のみ1人に）",
      g.joins + g.overlapJoins === g.joinsBefore, g.joins + " + 重複 " + g.overlapJoins + " = " + g.joinsBefore);
    pass(n + ": 応援が消えない（重複のみ1人に）",
      g.supports + g.overlapSupports === g.supportsBefore,
      g.supports + " + 重複 " + g.overlapSupports + " = " + g.supportsBefore);
  });
  pass("知らないギルドIDが無い", p.unknownGuildIds.length === 0 && p.issues.length === 0,
    p.unknownGuildIds.concat(p.issues.map((i) => i.guildId)).join(", "));
  return { ok: checks.every((c) => c.ok), checks };
}

/* 移行前の控え（BACKUP）。旧ギルドの所属と、どの記録がどのギルドだったかを残す。
   本番へ書くのは承認後（tools/guild-migration/dry-run.cjs は書かない）。 */
function backupDoc(snapshot, runId) {
  const snap = snapshot || {};
  const id = String(runId || "");
  if (!/^[a-z0-9-]{6,60}$/.test(id)) throw new Error("runId は英小文字・数字・ハイフンで6〜60文字");
  const members = {};
  Object.keys(snap.guildMembers || {}).forEach((gid) => {
    const m = snap.guildMembers[gid] || {};
    members[gid] = { joins: (m.joins || []).map(lower).filter(Boolean).sort(),
                     supports: (m.supports || []).map(lower).filter(Boolean).sort() };
  });
  const pick = (list) => (list || []).map((r) => ({ id: String(r.id || ""), guildId: String(r.guildId || "") }));
  return {
    runId: id,
    takenAt: Number(snap.takenAt) || null,
    mapping: LEGACY_TO_NEXT,
    members,
    votes: pick(snap.votes),
    quests: pick(snap.quests),
    wisdom: (snap.wisdom || []).map((w) => ({ id: String(w.id || ""), tag: String(w.tag || "") }))
  };
}

module.exports = { LEGACY_TO_NEXT, NEXT_IDS, TAG_TO_NEXT, nextOf, plan, validate, backupDoc };
