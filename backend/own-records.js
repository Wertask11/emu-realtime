"use strict";
/* 本人のパスポートに出す記録（認められた完走・投票した議題の数）。GET /api/identity/records から呼ぶ。
   2027-01-13 から、公式パスの無い人は Firestore のクエスト・議題の一覧を読めなくなる（firestore.rules の mayRead）。
   それでも本人の証明が消えないように、本人の分だけをサーバーが返す。ほかの人の名前・本文・票の中身は返さない。
   パスのある人の画面は今までどおり直接読むので、ここは呼ばない。 */
const KEEP_MS = 5 * 60 * 1000;
const FIELDS = ["kind", "series", "questNumber", "branch", "stage", "title", "guildId", "fromProposalId", "createdAt"];
const GUILD = ["code", "short", "name", "concept", "accent"];
const pick = (v, names) => Object.fromEntries(names.filter(n => v[n] !== undefined && v[n] !== null).map(n => [n, v[n]]));

function createOwnRecords({ db, identity, now = Date.now }) {
  const kept = new Map();
  const cached = (key, run) => {
    const hit = kept.get(key); if (hit && hit.until > now()) return hit.value;
    if (kept.size > 2000) kept.clear();
    const value = run(); kept.set(key, { value, until: now() + KEEP_MS });
    value.catch(() => { if (kept.get(key)?.value === value) kept.delete(key); });   // 読めなかったことは覚えない
    return value;
  };
  const list = name => cached("list:" + name, async () => { const out = []; (await db.collection(name).get()).forEach(d => out.push({ id: d.id, v: d.data() || {} })); return out; });

  async function read(uid, account) {
    const spid = await identity.findByUid(uid), record = spid ? await identity.readIdentity(spid) : null;
    const mine = [...new Set([account.walletAddress, account.chesAddress, ...(record && record.status !== "disabled" && Array.isArray(record.addresses) ? record.addresses : [])]
      .map(a => String(a || "").toLowerCase()).filter(a => /^0x[0-9a-f]{40}$/.test(a)))];
    const own = (col, id, sub) => Promise.all(mine.map(async a => { const s = await db.collection(col).doc(id).collection(sub).doc(a).get(); return s.exists ? { id: a, ...(s.data() || {}) } : null; })).then(r => r.filter(Boolean));
    const [quests, votes] = await Promise.all([list("sp_quests"), list("sp_votes")]);
    const done = (await Promise.all(quests.map(async q => {
      const commits = (await own("sp_quests", q.id, "commits")).filter(c => c.approved === true).map(c => pick(c, ["id", "approved", "approvedAt", "lastApprovedAt", "approvedRounds"]));
      return commits.length ? { id: q.id, ...pick(q.v, FIELDS), commits } : null;
    }))).filter(Boolean);
    const voted = (await Promise.all(votes.map(v => own("sp_votes", v.id, "ballots")))).filter(b => b.length).length;
    const ids = new Set(done.map(q => q.guildId).filter(Boolean));
    const guilds = ids.size ? (await list("sp_guilds")).filter(g => ids.has(g.id)).map(g => ({ id: g.id, ...pick(g.v, GUILD) })) : [];
    return { quests: done, votes: voted, guilds };
  }
  return { mine: (uid, account = {}) => cached("uid:" + uid, () => read(uid, account)) };
}
module.exports = { createOwnRecords };
