'use strict';
// The records shown in the existing Emu passport, value profile and starfield (index.html: openSpPassport,
// spCompletedQuests, loadEmuValueProfile, emuLoadGoodVoices, _emuSendStarCounts). Read only: nothing is written,
// and what could not be read is null ("could not be read"), never 0.
const Guilds = require('./emu/guild-store.js'), Quests = require('./emu/quest-store.js');   // byte copies of the existing Emu files
const PLANS = { light: 1, plus: 2, pro: 3 }, LIVE = ['active', 'trialing', 'past_due'];
const LABEL = { light: 'Emu forS light', plus: 'Emu forS plus', pro: 'Emu forS pro' };
const ms = v => !v ? 0 : typeof v.toMillis === 'function' ? v.toMillis() : v.seconds ? v.seconds * 1000 : typeof v._seconds === 'number' ? v._seconds * 1000 : new Date(v).getTime() || 0;
const text = (v, n) => String(v || '').trim().slice(0, n), num = v => Math.max(0, Number(v) || 0);
const color = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : '';

function recordsReader(db, readExisting, { tickets, ttl = 600000, now = Date.now } = {}) {
  const cache = new Map();
  const rows = async query => (await query.get()).docs.map(d => ({ id: d.id, ...d.data() }));
  const doc = async (path, id) => { const d = await db.collection(path).doc(id).get(); return d.exists ? d.data() || {} : null; };
  const soft = fn => Promise.resolve().then(fn).catch(() => null);

  async function quests(ids) {
    const list = await rows(db.collection('sp_quests')), guilds = Guilds.merge(await rows(db.collection('sp_guilds')).catch(() => []));
    const out = (await Promise.all(list.map(async q => {
      const mine = (await rows(db.collection('sp_quests').doc(q.id).collection('commits').select('approved', 'approvedRounds', 'lastApprovedAt', 'approvedAt')))
        .filter(r => ids.includes(r.id.toLowerCase()) && r.approved === true);
      if (!mine.length) return null;
      const founder = Quests.isFounder(q), g = founder ? null : Guilds.byId(guilds, Guilds.guildIdOf(q, guilds));
      return { label: founder ? '' : text(Quests.fullLabel(q), 60), title: text(q.title, 120) || '（題名なし）', founder, guild: g ? text(g.short, 20) : '', guildId: g ? g.id : '',
        color: g ? color(g.accent) : '', order: g ? guilds.indexOf(g) : 999, rounds: mine.reduce((n, r) => n + Math.max(1, num(r.approvedRounds)), 0), at: Math.max(...mine.map(r => ms(r.lastApprovedAt || r.approvedAt))) };
    }))).filter(Boolean);
    return out.sort((a, b) => b.at - a.at);
  }
  async function guildsOf(addr) {
    const guilds = Guilds.merge(await rows(db.collection('sp_guilds')).catch(() => []));
    const has = (g, what) => db.collection('sp_guild_members').doc(g.id).collection(what).doc(addr).get().then(d => d.exists);
    const pairs = await Promise.all(guilds.map(g => Promise.all([has(g, 'joins'), has(g, 'supports')])));
    return { joined: guilds.filter((g, i) => pairs[i][0]).map(g => g.short), supported: guilds.filter((g, i) => pairs[i][1]).map(g => g.short) };
  }
  async function votes(addr) {
    const list = await rows(db.collection('sp_votes').select());
    return (await Promise.all(list.map(v => db.collection('sp_votes').doc(v.id).collection('ballots').doc(addr).get()))).filter(d => d.exists).length;
  }
  async function plan(uid, hasPass) {
    const [sub, grant, account] = await Promise.all([doc('subscriptions', uid), doc('entitlements', uid), doc('ches_accounts', uid)]), t = now(), found = [];
    if (sub && LIVE.includes(sub.status)) found.push(sub.plan);
    if (grant && !(ms(grant.startsAt) > t) && !(grant.expiresAt && ms(grant.expiresAt) <= t)) found.push(grant.plan);
    if (hasPass) found.push('plus');
    const best = found.filter(p => PLANS[p]).sort((a, b) => PLANS[b] - PLANS[a])[0] || (PLANS[account?.membership?.tier] ? account.membership.tier : '');
    return best ? LABEL[best] : '見学（無料）';
  }

  async function read(uid, passportId) {
    const owner = await readExisting(uid);
    if (owner.passportId !== passportId) throw new Error('IDENTITY_REVIEW_REQUIRED');
    const ids = [...new Set([owner.walletAddress, owner.chesAddress, ...owner.addresses].filter(a => /^0x[0-9a-f]{40}$/i.test(a || '')).map(a => a.toLowerCase()))].slice(0, 10);
    const addr = String(owner.chesAddress || owner.walletAddress || ids[0] || '').toLowerCase(), pass = owner.qualificationStatus === 'verified', none = !ids.length;
    const q = (path, field, op, n) => none ? [] : rows(db.collection(path).where(field, op, ids).limit(n));
    const [posts, changes, learned, answers, impacts, talks, stars, done, guilds, voted, tier, account, camellia, nft] = await Promise.all([
      soft(() => q('posts', 'address', 'in', 500)), soft(() => q('post_changes', 'fromAddress', 'in', 200)), soft(() => q('posts', 'goodUsers', 'array-contains-any', 200)),
      soft(() => q('knowledge_answers', 'answerAuthor', 'in', 100)), soft(() => q('post_good_impacts', 'postAuthor', 'in', 100)), soft(() => q('discussion_conclusions', 'author', 'in', 200)),
      soft(() => rows(db.collection('sp_stars').where('spid', '==', passportId).limit(200))), soft(() => quests(ids)), soft(() => guildsOf(addr)), soft(() => votes(addr)),
      soft(() => plan(uid, pass)), soft(() => doc('ches_accounts', uid)), soft(() => doc('camellia_users', uid)), soft(() => tickets ? tickets(ids) : null)]);
    const title = p => text(p.title, 80) || '題名のない知識', size = r => r && r.length, sum = (r, f) => r && r.reduce((n, p) => n + num(f(p)), 0);
    const people = new Set(); (posts || []).forEach(p => (Array.isArray(p.goodUsers) ? p.goodUsers : []).forEach(a => a && people.add(String(a).toLowerCase())));
    const events = [];
    (posts || []).map(p => ({ t: title(p), g: num(p.goodCount), c: num(p.changeCount) })).filter(p => p.g || p.c).sort((a, b) => b.g + b.c - a.g - a.c).slice(0, 5)
      .forEach(p => events.push([`「${p.t}」が誰かに届いた`, `${[p.g && p.g + ' Good', p.c && p.c + ' Change'].filter(Boolean).join('・')}が、この知識の価値として残っています。`]));
    (changes || []).slice(-3).reverse().forEach(c => { const t = text(c.postTitle, 80) || '知識'; events.push([c.status === 'accepted' ? `「${t}」の改善が採用された` : `「${t}」の改善に参加した`, text(c.suggestion, 90) || '具体的なChangeを投稿者へ渡しました。']); });
    (learned || []).slice(0, 3).forEach(p => { const tags = String(p.tags || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 5); events.push([`「${title(p)}」から学びを受け取った`, tags.length ? `テーマ：${tags.join('・')}` : 'Goodを通じて、役立った知識として残しました。']); });
    (answers || []).slice(-3).reverse().forEach(a => events.push([a.status === 'accepted' ? '届けた知識が採用された' : '知識を必要な人へ届けた', text(a.knowledge, 100)]));
    const voices = impacts && impacts.map(v => ({ title: text(v.postTitle, 80) || '題名のない知識', from: String(v.fromAddress || '').toLowerCase(), reasons: (Array.isArray(v.reasons) ? v.reasons : []).map(r => text(r, 40)).filter(Boolean).slice(0, 6), note: text(v.note, 600), at: ms(v.createdAt) })).sort((a, b) => b.at - a.at).slice(0, 30);
    if (voices) {
      const names = {}; await Promise.all([...new Set(voices.map(v => v.from))].filter(a => /^0x[0-9a-f]{40}$/.test(a)).map(async a => { names[a] = text((await soft(() => doc('user_profiles', a)))?.displayName, 30); }));
      voices.forEach(v => { v.who = names[v.from] || '読んでくれた人'; delete v.from; });
    }
    const guildStars = done && Object.values(done.filter(d => !d.founder && d.guildId && d.color).reduce((o, d) => { (o[d.guildId] ||= { key: 'quest:' + d.guildId, label: d.guild + '星', color: d.color, order: d.order, count: 0 }).count += d.rounds; return o; }, {})).sort((a, b) => a.order - b.order);
    const limited = stars && Object.values(stars.filter(s => s.starId).reduce((o, s) => { (o[s.starId] ||= { key: 'limited:' + s.starId, label: text(s.label, 40) || '限定星', color: color(s.color) || '#D4A843', count: 0 }).count++; return o; }, {}));
    return {
      joined: ms(account?.createdAt), provider: uid.startsWith('wallet:') ? 'ウォレット' : uid.startsWith('line:') ? 'LINE' : '', tier, internal: addr ? addr.slice(0, 6) + '…' + addr.slice(-4) : '', camelliaId: text(camellia?.camelliaId, 40),
      votes: voted, guilds, quests: done && done.map(({ guildId, order, ...d }) => d), limited: stars && stars.map(s => ({ label: text(s.label, 40) || '限定星', color: color(s.color) || '#D4A843', at: ms(s.createdAt) })).slice(0, 10),
      value: { people: posts && people.size, helpful: sum(posts, p => p.goodCount), adopted: sum(posts, p => p.acceptedChangeCount), given: size(changes), accepted: changes && changes.filter(c => c.status === 'accepted').length,
        learned: size(learned), delivered: size(answers), elevated: posts && posts.filter(p => num(p.acceptedChangeCount) > 0).length, events, read: !!(posts && changes && learned && answers) },
      voices, library: posts && posts.map(p => ({ title: title(p), body: text(p.body || p.content || p.text, 100), at: ms(p.createdAt || p.timestamp), good: num(p.goodCount), change: num(p.changeCount) })).sort((a, b) => b.at - a.at).slice(0, 50),
      stars: posts || learned || changes || talks || done ? { post: Math.floor(num(sum(posts, p => p.good)) / 10), nft: num(nft), discussion: new Set((talks || []).map(t => ms(t.createdAt)).filter(Boolean).map(t => new Date(t + 324e5).toISOString().slice(0, 10))).size,
        learning: num(size(learned)), change: (changes || []).filter(c => c.status === 'accepted').length, guilds: guildStars || [], limited: limited || [] } : null,
      starsRead: !!(posts && learned && changes && talks && done && stars && nft !== null)
    };
  }
  return async (uid, passportId) => {
    const hit = cache.get(uid); if (hit && hit.id === passportId && hit.until > now()) return hit.value;
    const value = await read(uid, passportId); if (cache.size > 50) cache.clear(); cache.set(uid, { id: passportId, until: now() + ttl, value }); return value;
  };
}
// Experience tickets in hand, counted from the chain like the existing _emuOwnedNftCount.
function ticketReader(ethers, provider, emuer) {
  return async ids => {
    const nft = await new ethers.Contract(emuer, ['function emuNFT() view returns (address)'], provider).emuNFT();
    if (/^0x0{40}$/i.test(nft)) return null;
    const token = new ethers.Contract(nft, ['function balanceOf(address) view returns (uint256)'], provider);
    return (await Promise.all(ids.map(a => token.balanceOf(a)))).reduce((n, b) => n + Number(b), 0);
  };
}
module.exports = { recordsReader, ticketReader };
