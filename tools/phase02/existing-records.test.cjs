'use strict';
// Passport records, value profile and starfield counts: read only, and "could not be read" is never shown as 0.
const test = require('node:test'), assert = require('node:assert');
const { recordsReader, ticketReader } = require('./existing-records.cjs');
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), Z = '0x' + 'c'.repeat(40);
// A fake Firestore without any write method. data: { 'path': { id: doc } }; names in `down` refuse to be read.
function fake(data, down = []) {
  const reads = { n: 0 }, snap = (id, v) => ({ id, exists: v !== undefined, data: () => v });
  const col = path => {
    const q = (test, max) => ({ where: (f, op, v) => q(d => test(d) && (op === '==' ? d[f] === v : op === 'in' ? v.includes(d[f]) : (d[f] || []).some(x => v.includes(x))), max), limit: n => q(test, n), select: () => q(test, max),
      get: async () => { reads.n++; if (down.some(x => path.startsWith(x))) throw new Error('down'); return { docs: Object.entries(data[path] || {}).filter(([, d]) => test(d)).slice(0, max).map(([id, d]) => snap(id, d)) }; } });
    return { ...q(() => true), doc: id => ({ get: async () => { reads.n++; if (down.some(x => path.startsWith(x))) throw new Error('down'); return snap(id, (data[path] || {})[id]); }, collection: sub => col(`${path}/${id}/${sub}`) }) };
  };
  return { db: { collection: col }, reads };
}
const owner = (over = {}) => async () => ({ passportId: 'P', walletAddress: A, chesAddress: B, addresses: [A, B], qualificationStatus: 'verified', ...over });
const data = () => ({
  posts: { 1: { address: A, title: 'k1', good: 25, goodCount: 3, changeCount: 1, acceptedChangeCount: 1, goodUsers: [Z, Z.toUpperCase()], createdAt: 5 }, 2: { address: Z, title: 'k2', goodUsers: [B], tags: 'a, b' } },
  post_changes: { 1: { fromAddress: B, status: 'accepted', postTitle: 'k2' }, 2: { fromAddress: B, status: 'open', postTitle: 'k2' } }, knowledge_answers: { 1: { answerAuthor: A, knowledge: 'x' } },
  post_good_impacts: { 1: { postAuthor: A, postTitle: 'k1', fromAddress: Z, reasons: ['r'], note: 'n', createdAt: 9 } }, user_profiles: { [Z]: { displayName: 'reader' } }, discussion_conclusions: { 1: { author: A, createdAt: 1 }, 2: { author: A, createdAt: 2 } },
  sp_votes: { v1: {}, v2: {} }, ['sp_votes/v1/ballots']: { [B]: {} }, sp_stars: { s: { spid: 'P', starId: 'x', label: 'L' }, o: { spid: 'other', starId: 'x' } }, ches_accounts: { u: { createdAt: 1700000000000 } },
  sp_quests: { q1: { title: 'Q1' }, q2: { title: 'Q2' } }, 'sp_quests/q1/commits': { [B]: { approved: true, approvedRounds: 2, approvedAt: 7 } }, 'sp_quests/q2/commits': { [B]: { approved: false }, [Z]: { approved: true } } });
test('counts only the owner’s own records', async () => {
  const r = await recordsReader(fake(data()).db, owner(), { tickets: async () => 2 })('u', 'P');
  assert.equal(r.votes, 1); assert.deepEqual(r.quests.map(q => [q.title, q.rounds]), [['Q1', 2]]); assert.equal(r.limited.length, 1);
  assert.deepEqual({ ...r.value, events: 0 }, { people: 1, helpful: 3, adopted: 1, given: 2, accepted: 1, learned: 1, delivered: 1, elevated: 1, events: 0, read: true });
  assert.equal(r.voices[0].who, 'reader'); assert.equal(JSON.stringify(r).includes(Z), false);   // other people's addresses never leave the server
  assert.equal(r.stars.nft, 2); assert.equal(r.stars.post, 2); assert.equal(r.stars.discussion, 1); assert.equal(r.starsRead, true); assert.match(r.tier, /plus$/); assert.equal(r.internal, B.slice(0, 6) + '…' + B.slice(-4));
});
test('what could not be read is null, not 0', async () => {
  const r = await recordsReader(fake(data(), ['posts', 'sp_votes', 'sp_guild_members', 'sp_quests']).db, owner())('u', 'P');
  assert.equal(r.votes, null); assert.equal(r.guilds, null); assert.equal(r.quests, null); assert.equal(r.library, null); assert.equal(r.value.people, null); assert.equal(r.value.learned, null); assert.equal(r.value.given, 2); assert.equal(r.value.read, false); assert.equal(r.starsRead, false);
});
test('a changed passport is refused, and answers are kept for ten minutes', async () => {
  const f = fake(data()); let t = 0; const read = recordsReader(f.db, owner(), { now: () => t });
  await assert.rejects(read('u', 'Q'), /IDENTITY_REVIEW_REQUIRED/);
  await read('u', 'P'); const n = f.reads.n; await read('u', 'P'); assert.equal(f.reads.n, n); t = 600001; await read('u', 'P'); assert.ok(f.reads.n > n);
  await assert.rejects(read('u', 'Q'), /IDENTITY_REVIEW_REQUIRED/);
});
test('a passport without a pass or plan is a visitor', async () => {
  assert.equal((await recordsReader(fake({}).db, owner({ qualificationStatus: 'unknown', walletAddress: '', chesAddress: '', addresses: [] }))('u', 'P')).tier, '見学（無料）');
});
test('no experience ticket contract means unknown', async () => {
  const eth = a => ({ Contract: class { async emuNFT() { return a; } async balanceOf() { return 3; } } });
  assert.equal(await ticketReader(eth('0x' + '0'.repeat(40)), {}, A)([A]), null); assert.equal(await ticketReader(eth(Z), {}, A)([A, B]), 6);
});
