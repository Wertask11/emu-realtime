'use strict';
/* はじめての冒険（チュートリアル①〜⑰）とミッションクエスト（12/1 オーナー。docs/plans/09-onboarding-and-missions.md）。

   - 進み具合：sp_onboarding/{uid} に、終わった場面の印（s05〜s16）と、受け取った報酬を残す。
     LINE・Google のログインで画面が移っても、続きから始められる。
   - 冷蔵庫くんからのプレゼント（⑧ 100 EMUER・⑰ 300 EMUER）とミッションの報酬は、アプリ内EMUER。
     「受け取る前の報酬」（emuer_v2_rewards の pending）として1人（パスポート）1回だけ作る。
     鍵が決まっている（["emuer-v2", uid, "onboarding"|"mission", 名前]）ので、何度押しても1つ。
     応援・公式ショップでそのまま使え、あとでウォレットへ移せる（ログインボーナスの「アプリ内EMUERで受け取る」と同じ）。
   - ミッションの達成は、サーバーが記録から数える（自分で「できた」と言っても受け取れない）。
   - 額は運営が管理画面で変えられる（sp_onboarding_config/main）。1人の合計の上限 1,000（チュートリアルの 400 は別）。
   - だれに出すか（rollout）：ふだんは全員。スキップは完了と区別し、パスポートに保存する。止めたいときは運営が 'owner' にする。
   - ゲストのパスポート（12/1 夜 オーナー：はじめにパスポートを作り、最後に LINE・Google・メール・ウォレットでつなぐ）：
     ゲスト（Firebase の匿名ログイン）は作り直しが簡単なので、もらい直しを防ぐ。
       ⑧ の 100 は、同じ回線から1日に GUEST_GIFTS_PER_DAY 回まで。
       ⑰ の 300 とミッションの報酬は、パスポートに LINE・Google・メール・ウォレットのどれかがつながってから。
   - 同じパスポートの別のログインで入ったとき（つないだ LINE で入り直した など）は、終わった冒険をやり直させない。 */
const crypto = require('crypto');

const STEPS = ['s05', 's06', 's07', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15', 's16'];
const GIFTS = { gift100: { amount: 100, needs: ['s05', 's06', 's07'] }, complete300: { amount: 300, needs: STEPS } };
const MISSIONS = [
  { id: 'login3', title: '3日つづけて', desc: 'ログインボーナスを3日つづけて受け取る', goal: 3, reward: 30, count: 'loginStreak' },
  { id: 'login7', title: '7日の旅', desc: 'ログインボーナスを通算7日受け取る', goal: 7, reward: 70, count: 'loginDays' },
  { id: 'login30', title: '30日の旅', desc: 'ログインボーナスを通算30日受け取る', goal: 30, reward: 300, count: 'loginDays' },
  { id: 'post1', title: 'はじめての知識', desc: '知識を1件とどける', goal: 1, reward: 30, count: 'posts' },
  { id: 'post5', title: '知識の種まき', desc: '知識を5件とどける', goal: 5, reward: 100, count: 'posts' },
  { id: 'good10', title: 'ありがとうの人', desc: '「役に立った」を10回おくる', goal: 10, reward: 30, count: 'goods' },
  { id: 'cheer3', title: '応援団', desc: '応援を3回する', goal: 3, reward: 30, count: 'cheers' },
  { id: 'try1', title: 'ためしてみた', desc: 'クエストに「やってみた」を1件残す', goal: 1, reward: 50, count: 'tried' },
  { id: 'city3', title: '街のひと', desc: 'Cityで3日歩く', goal: 3, reward: 30, count: 'cityDays' },
  { id: 'tutorial', title: 'はじめの一歩', desc: 'はじめての冒険をさいごまで', goal: 1, reward: 0, count: 'tutorial' }
];
const MISSION_CAP = 1000;
const GUEST_GIFTS_PER_DAY = 3;
const UNIT = 10n ** 18n;

function keccakId(key) {
  const { utils } = require('ethers');
  return utils.keccak256(utils.toUtf8Bytes(key));
}

function createOnboardingRouter({ db, requireFirebaseUser, requireOwner, now = () => Date.now() }) {
  const { linkIdFor, LINK_COL, ID_COL } = require('./identity');
  const express = require('express');
  const router = express.Router();
  const ref = (uid) => db.collection('sp_onboarding').doc(uid);
  const cfgRef = () => db.collection('sp_onboarding_config').doc('main');
  const rewardRef = (id) => db.collection('emuer_v2_rewards').doc(id);
  const addrOf = (req) => String((req.identity && req.identity.walletAddress) || '').toLowerCase();

  async function config() {
    const s = await cfgRef().get(); return s.exists ? (s.data() || {}) : {};
  }
  function missionList(cfg) {
    const amounts = (cfg && cfg.amounts) || {};
    return MISSIONS.map((m) => ({ ...m, reward: m.id === 'tutorial' ? 0 : Number.isFinite(Number(amounts[m.id])) ? Math.max(0, Math.min(1000, Math.floor(Number(amounts[m.id])))) : m.reward }));
  }

  /* 数える：ログインの日数・連続日数（今日かきのうまで）、投稿、役に立った、応援 */
  async function counts(req, state, only) {
    const uid = req.identity.uid, addr = addrOf(req), out = { loginDays: 0, loginStreak: 0, posts: 0, goods: 0, cheers: 0, tried: state && (state.triedQuest || (state.verified && state.verified.s12)) ? 1 : 0, cityDays: Object.keys((state && state.cityDays) || {}).length, tutorial: state && state.done ? 1 : 0 };
    const jobs = [];
    if (!only || ['loginDays', 'loginStreak'].includes(only)) jobs.push(db.collection('emuer_v2_rewards').where('uid', '==', uid).limit(400).get().then((s) => {
      const days = new Set();
      s.docs.forEach((d) => { const v = d.data() || {}; if (v.kind !== 'login') return; try { const k = JSON.parse(v.key); const day = String(k[k.length - 1]); if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))) days.add(day); } catch (_) {} });
      out.loginDays = days.size;
      const sorted = [...days].sort();
      let run = 0, previous = null;
      for (const day of sorted) {
        run = previous && Date.parse(day) - Date.parse(previous) === 86400000 ? run + 1 : 1;
        out.loginStreak = Math.max(out.loginStreak, run); previous = day;
      }

    }));
    if (/^0x[0-9a-f]{40}$/.test(addr)) {
      if (!only || only === 'posts') jobs.push(db.collection('posts').where('address', '==', addr).limit(50).get().then((s) => { out.posts = s.docs.filter((d) => { const v = d.data() || {}; return publicPost(v); }).length; }));
      if (!only || only === 'goods') jobs.push(db.collection('posts').where('goodUsers', 'array-contains', addr).limit(50).get().then((s) => { out.goods = s.docs.filter(d => publicPost(d.data()) && String(d.data().address || '').toLowerCase() !== addr).length; }));
      if (!only || only === 'cheers') jobs.push(db.collection('emuer_v2_gift_events').where('from', '==', addr).limit(50).get().then((s) => { out.cheers = s.docs.filter((d) => (d.data() || {}).kind === 'cheer').length; }));
    }
    await Promise.all(jobs);
    // Legacy tutorial marks were client assertions. Only an actual #001 report makes the mission eligible.
    if ((!only || only === 'tried') && !out.tried && state && state.steps && state.steps.s12) {
      const quests = await db.collection('sp_quests').where('questNumber', '==', 1).limit(10).get();
      for (const quest of quests.docs) {
        if (quest.data().series !== 'general' || quest.data().parentQuestId) continue;
        const logs = await quest.ref.collection('logs').where('author', '==', addr).limit(30).get();
        if (logs.docs.some(row => row.data().kind === 'やってみた' && String(row.data().body || '').trim())) { out.tried = 1; break; }
      }
    }
    return out;
  }

  // 報酬・上限・回線枠の更新は同じ取引で確定する。ログイン方法が違っても同じ Passport は1回。
  async function grant(req, name, requestedAmount, kind, needs = []) {
    const uid = req.identity.uid, recipient = addrOf(req), passport = await passportOf(uid);
    if (!passport.spid || !/^0x[0-9a-f]{40}$/.test(recipient)) throw Object.assign(new Error('PASSPORT_REQUIRED'), { status: 409 });
    const ids = await passportUids(passport, uid);
    const scope = db.collection('sp_onboarding_passports').doc(passport.spid);
    const key = JSON.stringify(['emuer-v2', uid, kind, name]), id = keccakId(key);
    const day = new Date(now() + 9 * 3600000).toISOString().slice(0, 10);
    const ipKey = crypto.createHash('sha256').update('emu-ob-guest:' + String(req.ip || 'unknown')).digest('hex').slice(0, 32) + '_' + day;
    const ipRef = db.collection('sp_onboarding_guest_gifts').doc(ipKey);
    /* 12/1 夜：回線ごとの上限は「どこにもつないでいないゲスト」だけ。LINE・ウォレットでつないだゲストはトークンがゲストのままなので、つないだかどうかで見る */
    const limited = name === 'gift100' && isGuest(req) && !(await guestLinked(req));
    return db.runTransaction(async tx => {
      const [canonical, ...old] = await Promise.all([tx.get(scope), ...ids.map(x => tx.get(ref(x)))]);
      const v = mergeStates([canonical.exists ? canonical.data() : {}, ...old.map(x => x.exists ? x.data() : {})]);
      if (canonical.exists && canonical.data().accountingVersion === 1) v.missionEarned = Number(canonical.data().missionEarned || 0);
      else {
        // One-time bounded reconciliation of legacy rewards; never invent/modify past reward rows.
        const missionRewards = await Promise.all(ids.flatMap(x => MISSIONS.map(m => tx.get(rewardRef(keccakId(JSON.stringify(['emuer-v2', x, 'mission', m.id])))))));
        const actual = missionRewards.reduce((sum, row) => sum + (row.exists ? Number(row.data().amount || 0) : 0), 0);
        const recorded = old.reduce((sum, row) => sum + Number(row.exists ? row.data().missionEarned || 0 : 0), 0);
        v.missionEarned = Math.max(actual, recorded);
      }
      if (!needs.every(step => (v.steps || {})[step])) throw Object.assign(new Error('STEPS_NOT_DONE'), { status: 409 });
      const field = kind === 'mission' ? 'missions' : 'gifts';
      const legacy = await Promise.all(ids.map(x => tx.get(rewardRef(keccakId(JSON.stringify(['emuer-v2', x, kind, name]))))));
      if ((v[field] || {})[name] || legacy.some(x => x.exists)) {
        tx.set(scope, { ...v, schemaVersion: 2, accountingVersion: 1, [field]: { ...(v[field] || {}), [name]: now() } }, { merge: true });
        return { created: false, already: true, amount: 0, claimId: id };
      }
      const amount = kind === 'mission' ? Math.min(requestedAmount, Math.max(0, MISSION_CAP - Number(v.missionEarned || 0))) : requestedAmount;
      let ipCount = null;
      if (limited) {
        const ip = await tx.get(ipRef); ipCount = Number(ip.exists ? ip.data().n : 0);
        if (ipCount >= GUEST_GIFTS_PER_DAY) throw Object.assign(new Error('GUEST_GIFT_LIMIT'), { status: 429 });
      }
      if (amount > 0) tx.create(rewardRef(id), { schema: 'emuer-v2-reward-v1', kind, key, claimId: id, uid, recipient,
        amountWei: (BigInt(amount) * UNIT).toString(), amount: String(amount), status: 'pending', label: name, schoolParkId: passport.spid,
        createdAt: new Date(now()), updatedAt: new Date(now()) });
      const patch = { ...v, schemaVersion: 2, accountingVersion: 1, spid: passport.spid, [field]: { ...(v[field] || {}), [name]: now() }, updatedAt: now() };
      if (kind === 'mission') patch.missionEarned = Number(v.missionEarned || 0) + amount;
      if (name === 'tutorial') patch.title = 'Emuのたまご';
      tx.set(scope, patch, { merge: true }); tx.set(ref(uid), patch, { merge: true });
      if (ipCount !== null) tx.set(ipRef, { n: ipCount + 1, day, updatedAt: now() });
      return { created: amount > 0, amount, claimId: id, capped: amount < requestedAmount };
    });
  }
  function mergeStates(rows) {
    const result = { steps: {}, gifts: {}, missions: {}, missionEarned: 0, verified: {}, cityDays: {} };
    for (const row of rows) {
      Object.assign(result.cityDays, row.cityDays || {}); Object.assign(result.verified, row.verified || {});
      Object.assign(result.steps, row.steps || {}); Object.assign(result.gifts, row.gifts || {}); Object.assign(result.missions, row.missions || {});
      result.missionEarned = Math.max(result.missionEarned, Number(row.missionEarned || 0));
      if (Number(row.startedAt) > 0) result.startedAt = Math.min(result.startedAt || Infinity, Number(row.startedAt));
      if (row.title) result.title = row.title;
      if (row.triedQuest) result.triedQuest = row.triedQuest;
      if (Number(row.farewellVersion || 0) > Number(result.farewellVersion || 0)) {
        result.farewellVersion = Number(row.farewellVersion); result.farewellAt = row.farewellAt || null;
      }
      if (Number(row.skipState?.revision || 0) > Number(result.skipState?.revision || 0)) result.skipState = row.skipState;
      result.linkReviewVersion = Math.max(Number(result.linkReviewVersion || 0), Number(row.linkReviewVersion || 0));
    }
    result.done = STEPS.every(s => result.steps[s]);
    return result;
  }
  async function state(uid) {
    const s = await ref(uid).get();
    return s.exists ? (s.data() || {}) : {};
  }

  /* ゲストかどうか（Firebase が付ける値。ブラウザから名乗り変えられない） */
  const isGuest = (req) => String((req.identity && req.identity.signInProvider) || '') === 'anonymous';
  async function mixExhausted(uid) {
    try {
      const p = await passportOf(uid);
      if (!p.spid) return false;
      const m = require('./knowledge-lab/model');
      const ref = (col, key) => db.collection('knowledge_lab_' + col).doc(m.id(key));
      const usage = await require('./knowledge-lab/ai-budget').createBudget({ db, ref, now }).usage({ spid: p.spid }, 'analysis');
      return usage.remaining === 0;
    } catch (_) { return false; }
  }
  async function passportOf(uid) {
    try {
      const l = await db.collection(LINK_COL).doc(linkIdFor('fb', uid)).get();
      const spid = l.exists ? String((l.data() || {}).spid || '') : '';
      if (!spid) return { spid: '', links: [] };
      const i = await db.collection(ID_COL).doc(spid).get();
      if (!i.exists || (i.data().status && i.data().status !== 'active')) return { spid: '', links: [] };
      return { spid, links: i.exists && Array.isArray((i.data() || {}).links) ? i.data().links : [] };
    } catch (error) { throw error; }
  }
  /* ゲストのパスポートに、LINE・Google・メール・ウォレットのどれかがつながっているか */
  async function guestLinked(req) {
    if (!isGuest(req)) return true;
    const p = await passportOf(req.identity.uid);
    return p.links.some((l) => l && (l.kind === 'wallet' || (l.kind === 'fb' && l.subject !== req.identity.uid && ['line', 'google', 'email', 'wallet'].includes(String(l.provider || '')))));
  }
  function guestBlocked(res) { return res.status(409).json({ error: 'LINK_REQUIRED', message: 'パスポートを LINE・Google・メール・ウォレットのどれかにつなぐと受け取れます。' }); }
  async function passportUids(passport, uid) {
    // Legacy identity.links can be incomplete. Use the server-owned bindings as well,
    // including old states that predate sp_onboarding.spid. Never issue the gift again for that reason.
    const bindings = await db.collection(LINK_COL).where('spid', '==', passport.spid).limit(64).get();
    const subjects = bindings.docs.map(d => d.data() || {}).filter(v => v.kind === 'fb').map(v => v.subject);
    const ids = [...new Set([uid, ...passport.links.filter(l => l.kind === 'fb').map(l => l.subject), ...subjects])].filter(Boolean);
    if (bindings.docs.length >= 64 || ids.length > 30) throw Object.assign(new Error('PASSPORT_REVIEW_REQUIRED'), { status: 409 });
    return ids;
  }
  async function stateOrCarried(uid) {
    const p = await passportOf(uid), st = await state(uid);
    if (!p.spid) return st;
    const canonical = await db.collection('sp_onboarding_passports').doc(p.spid).get();
    if (canonical.exists && canonical.data().schemaVersion === 2) return mergeStates([st, canonical.data()]);
    const ids = (await passportUids(p, uid)).filter(id => id !== uid);
    const rows = await Promise.all(ids.map(state));
    return mergeStates([st, ...rows, canonical.exists ? canonical.data() : {}]);
  }
  function view(st) {
    const steps = st.steps || {};
    const done = STEPS.every((k) => steps[k]);
    return { steps, done: !!st.done || done, skipped: !!st.skipState?.skipped, gifts: st.gifts || {}, startedAt: st.startedAt || null, carried: !!st.carried,
      farewellVersion: Number(st.farewellVersion || 0), farewellAt: st.farewellAt || null, linkReviewVersion: Number(st.linkReviewVersion || 0) };
  }

  async function completed(req, step) {
    const uid = req.identity.uid, address = addrOf(req);
    if (step === 's05') {
      const p = await passportOf(uid);
      const profile = await db.collection('user_profiles').doc(address).get();
      return !!(p.spid && profile.exists && String(profile.data().displayName || '').trim());
    }
    const postId = String(req.body && req.body.evidence && req.body.evidence.postId || '');
    if (['s06', 's07'].includes(step) && /^[A-Za-z0-9_-]{1,100}$/.test(postId)) {
      const doc = await db.collection('posts').doc(postId).get(), row = doc.exists && doc.data();
      if (!row || !publicPost(row)) return false;
      return step === 's06' ? String(row.address || '').toLowerCase() === address
        : String(row.address || '').toLowerCase() !== address && (row.goodUsers || []).includes(address);
    }
    if (step === 's06') {
      const q = await db.collection('posts').where('address', '==', address).limit(50).get();
      return q.docs.some(d => publicPost(d.data()));
    }
    if (step === 's07') {
      const q = await db.collection('posts').where('goodUsers', 'array-contains', address).limit(30).get();
      return q.docs.some(d => publicPost(d.data()) && String(d.data().address || '').toLowerCase() !== address);
    }
    if (step === 's08') {
      const proof = await db.collection('sp_onboarding_actions').doc(uid + '__s08').get();
      if (proof.exists) return true;
      const q = await db.collection('emuer_v2_gift_events').where('from', '==', address).limit(30).get();
      const st = await state(req.identity.uid);
      return q.docs.some(d => d.data().kind === 'cheer' && Number(d.data().amount) > 0 && Number(d.data().createdAtMs || 0) >= Number((st.steps || {}).s07 || 0));
    }
    if (['s09', 's10'].includes(step)) {
      const proof = await db.collection('sp_onboarding_actions').doc(uid + '__' + step).get();
      if (proof.exists) return true;
      /* 12/1 夜 オーナー「利用制限もあるからちゃんとして」：掛け合わせ（AI）は1人1日3回。今日の分を使い切った人は、⑩で止めない */
      if (step === 's10') return mixExhausted(uid);
      return false;
    }
    if (step === 's12') {
      const questId = String((req.body && req.body.evidence && req.body.evidence.questId) || req.query.questId || '');
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(questId)) return false;
      const quest = await db.collection('sp_quests').doc(questId).get();
      if (!quest.exists || quest.data().series !== 'general' || Number(quest.data().questNumber) !== 1 || quest.data().parentQuestId) return false;
      const rows = await db.collection('sp_quests').doc(questId).collection('logs').where('author', '==', address).limit(30).get();
      return rows.docs.some(row => row.data().kind === 'やってみた' && String(row.data().body || '').trim() && row.data().fromPostId);
    }
    if (step === 's11') return (await db.collection('room1_helpful').where('uid', '==', uid).limit(1).get()).docs.length > 0;
    return true; // 閲覧・移動の操作はガイドで判定。報酬対象となる投稿・応援・研究は上で保存結果を照合。
  }
  function publicPost(v) { return !v.deleted && !v.questOnly && !(v.knowledgeLab && v.knowledgeLab.tombstone) && !['draft', 'scheduled', 'private', 'deleted'].includes(v.status) && v.visibility !== 'private'; }
  /* ───── 冒険の中だけの「はじめての投稿」と「はじめての役に立った」（12/1 夜 オーナー「なんとかして」）─────
     9/1 から、投稿と「役に立った」は light 以上（Firestore のルール）。無料の人は ⑥⑦ を通れなかった。
     冒険の ⑥ の投稿1件と、⑦ の「役に立った」1回だけ、サーバーが本人の名義で書く（ルールは変えない）。
       - その場面がまだ終わっていない人だけ。1人（uid）1回ずつ（同じ要求を送り直しても1件）。
       - ゲスト（作り直しが簡単）は、同じ回線から1日に TRIAL_PER_DAY 回まで。
       - 回数の記録（plan_usage）には数えない。中身の長さはルールと同じ上限。 */
  const TRIAL_PER_DAY = 3;
  const trialRef = (uid, kind) => db.collection('sp_onboarding_actions').doc(uid + '__trial_' + kind);
  function ipDayId(req, kind) {
    const ip = String(req.ip || (req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim() || 'unknown';
    const day = new Date(now() + 9 * 3600000).toISOString().slice(0, 10);
    return crypto.createHash('sha256').update('emu-ob-trial-' + kind + ':' + ip).digest('hex').slice(0, 32) + '_' + day;
  }
  async function trialGate(req, res, kind, step) {
    const st = await state(req.identity.uid);
    if ((st.steps || {})[step]) { res.status(409).json({ error: 'STEP_DONE' }); return false; }
    if (!/^0x[0-9a-f]{40}$/.test(addrOf(req))) { res.status(400).json({ error: 'PASSPORT_REQUIRED' }); return false; }
    return true;
  }
  router.post('/trial/post', requireFirebaseUser, async (req, res) => {
    try {
      const b = req.body || {}, uid = req.identity.uid, address = addrOf(req);
      const prev = await trialRef(uid, 'post').get();
      if (prev.exists) return res.json({ ok: true, postId: prev.data().postId, already: true });
      if (!(await trialGate(req, res, 'post', 's06'))) return;
      const title = String(b.title || '').trim(), body = String(b.body || '').trim(), tags = String(b.tags || '').trim(), displayName = String(b.displayName || '').trim();
      if (!title || !body) return res.status(400).json({ error: 'EMPTY' });
      if (title.length > 400 || body.length > 40000 || tags.length > 600 || displayName.length > 80) return res.status(400).json({ error: 'TOO_LONG' });
      const newId = crypto.randomBytes(15).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
      const postRef = db.collection('posts').doc(newId);
      const ipRef = db.collection('sp_onboarding_trial_ip').doc(ipDayId(req, 'post'));
      let postId = newId, already = false;
      const limited = isGuest(req) && !(await guestLinked(req));
      await db.runTransaction(async (tx) => {
        const [p, ip] = await Promise.all([tx.get(trialRef(uid, 'post')), tx.get(ipRef)]);
        if (p.exists) { postId = p.data().postId; already = true; return; }
        const n = ip.exists ? Number(ip.data().n || 0) : 0;
        if (limited && n >= TRIAL_PER_DAY) throw Object.assign(new Error('TRIAL_LIMIT'), { status: 429 });
        const at = new Date(now());
        tx.set(postRef, { title, body, tags, userType: 'free', address, displayName, userId: address, createdAt: at, updatedAt: at,
          goodCount: 0, changeCount: 0, goodUsers: [], changeUsers: [], visibility: 'public', onboardingTrial: true });
        tx.set(trialRef(uid, 'post'), { postId, uid, address, createdAt: now() });
        tx.set(ipRef, { n: n + 1, updatedAt: now() }, { merge: true });
      });
      return res.json({ ok: true, postId, already });
    } catch (e) { return res.status(e.status || 500).json({ error: e.status ? e.message : 'TRIAL_POST_FAILED' }); }
  });
  router.post('/trial/good', requireFirebaseUser, async (req, res) => {
    try {
      const uid = req.identity.uid, address = addrOf(req), postId = String((req.body || {}).postId || '');
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(postId)) return res.status(400).json({ error: 'BAD_POST' });
      const prev = await trialRef(uid, 'good').get();
      if (prev.exists) return res.json({ ok: true, postId: prev.data().postId, already: true });
      if (!(await trialGate(req, res, 'good', 's07'))) return;
      const postRef = db.collection('posts').doc(postId);
      const ipRef = db.collection('sp_onboarding_trial_ip').doc(ipDayId(req, 'good'));
      const reasons = Array.isArray((req.body || {}).reasons) ? req.body.reasons.slice(0, 5).map((x) => String(x).slice(0, 40)) : [];
      const note = String((req.body || {}).note || '').slice(0, 500);
      let already = false;
      const limited = isGuest(req) && !(await guestLinked(req));
      await db.runTransaction(async (tx) => {
        const [p, ip, post] = await Promise.all([tx.get(trialRef(uid, 'good')), tx.get(ipRef), tx.get(postRef)]);
        if (p.exists) { already = true; return; }
        const row = post.exists ? (post.data() || {}) : null;
        if (!row || !publicPost(row)) throw Object.assign(new Error('NO_POST'), { status: 404 });
        if (String(row.address || '').toLowerCase() === address) throw Object.assign(new Error('OWN_POST'), { status: 409 });
        const users = Array.isArray(row.goodUsers) ? row.goodUsers : [];
        if (users.map((x) => String(x).toLowerCase()).includes(address)) { already = true; tx.set(trialRef(uid, 'good'), { postId, uid, address, createdAt: now() }); return; }
        const n = ip.exists ? Number(ip.data().n || 0) : 0;
        if (limited && n >= TRIAL_PER_DAY) throw Object.assign(new Error('TRIAL_LIMIT'), { status: 429 });
        tx.set(postRef, { goodUsers: users.concat([address]), goodCount: Number(row.goodCount || 0) + 1 }, { merge: true });
        tx.set(db.collection('post_good_impacts').doc(crypto.randomBytes(15).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 20)), { postId, postTitle: String(row.title || ''), postAuthor: String(row.address || '').toLowerCase(), fromAddress: address, reasons, note, createdAt: new Date(now()), onboardingTrial: true });
        tx.set(trialRef(uid, 'good'), { postId, uid, address, createdAt: now() });
        tx.set(ipRef, { n: n + 1, updatedAt: now() }, { merge: true });
      });
      return res.json({ ok: true, postId, already });
    } catch (e) { return res.status(e.status || 500).json({ error: e.status ? e.message : 'TRIAL_GOOD_FAILED' }); }
  });

  router.post('/quest/verify', requireFirebaseUser, async (req, res) => {
    const { questId, logId } = req.body || {}, valid = /^[A-Za-z0-9_-]{1,100}$/;
    if (typeof questId !== 'string' || typeof logId !== 'string' || !valid.test(questId) || !valid.test(logId)) return res.status(400).json({ error: 'BAD_EVIDENCE' });
    try {
      const passport = await passportOf(req.identity.uid);
      if (!passport.spid) return res.status(409).json({ error: 'PASSPORT_REQUIRED' });
      const quest = db.collection('sp_quests').doc(questId), [q, log] = await Promise.all([quest.get(), quest.collection('logs').doc(logId).get()]);
      const row = log.exists && log.data();
      const addresses = [addrOf(req), String(req.identity.account && req.identity.account.chesAddress || '').toLowerCase()].filter(a => /^0x[0-9a-f]{40}$/.test(a));
      if (!q.exists || q.data().deleted || !row || row.kind !== 'やってみた' || !String(row.body || '').trim() || !addresses.includes(String(row.author || '').toLowerCase())) return res.status(409).json({ error: 'ACTION_NOT_CONFIRMED' });
      const target = db.collection('sp_onboarding_passports').doc(passport.spid);
      await db.runTransaction(async tx => {
        const previous = await tx.get(target);
        if (previous.exists && previous.data().triedQuest) return;
        tx.set(target, { triedQuest: { questId, logId, verifiedAt: now() }, updatedAt: now() }, { merge: true });
      });
      return res.json({ ok: true });
    } catch (_) { return res.status(503).json({ error: 'QUEST_PROGRESS_UNAVAILABLE' }); }
  });
  // City movement is client-observed (the world has no authoritative physics server).
  // This endpoint validates the movement sample and records at most one server-dated day per Passport.
  // It cannot prove that a human performed the movement; no arbitrary dates/counts are accepted.
  router.post('/city/walk', requireFirebaseUser, async (req, res) => {
    const { start, end } = req.body || {};
    if (![start && start.x, start && start.z, end && end.x, end && end.z].every(v => Number.isFinite(v) && Math.abs(v) <= 10000)
        || Math.hypot(end.x - start.x, end.z - start.z) < 1.5) return res.status(400).json({ error: 'MOVEMENT_REQUIRED' });
    try {
      const passport = await passportOf(req.identity.uid);
      if (!passport.spid) return res.status(409).json({ error: 'PASSPORT_REQUIRED' });
      const target = db.collection('sp_onboarding_passports').doc(passport.spid), day = new Date(now() + 9 * 3600000).toISOString().slice(0, 10);
      await db.runTransaction(async tx => {
        const previous = await tx.get(target), days = previous.exists ? previous.data().cityDays || {} : {};
        if (days[day] || Object.keys(days).length >= 3) return;
        tx.set(target, { cityDays: { ...days, [day]: now() }, updatedAt: now() }, { merge: true });
      });
      return res.json({ ok: true });
    } catch (_) { return res.status(503).json({ error: 'CITY_PROGRESS_UNAVAILABLE' }); }
  });
  router.get('/progress', requireFirebaseUser, async (req, res) => {
    const step = String(req.query.step || '');
    if (!STEPS.includes(step)) return res.status(400).json({ error: 'BAD_STEP' });
    try { return res.json({ ok: true, completed: await completed(req, step) }); }
    catch (_) { return res.status(503).json({ error: 'PROGRESS_UNAVAILABLE' }); }
  });
  router.get('/me', requireFirebaseUser, async (req, res) => {
    try {
      const st = await stateOrCarried(req.identity.uid), v = view(st), cfg = await config();
      const c = req.query.summary === '1' ? null : await counts(req, st);
      const claimed = st.missions || {};
      const missions = missionList(cfg).map((m) => {
        const n = Math.min(m.goal, Number((c && c[m.count]) || 0));
        return { id: m.id, title: m.title, desc: m.desc, goal: m.goal, reward: m.reward, n, state: claimed[m.id] ? 'claimed' : n >= m.goal ? 'ready' : 'open' };
      });
      return res.json({ ok: true, onboarding: v, missions, earned: Number(st.missionEarned || 0), cap: MISSION_CAP, rollout: cfg.rollout || 'all',
        guest: isGuest(req), linked: await guestLinked(req), title: st.title || null });
    } catch (e) { return res.status(500).json({ error: 'ONBOARDING_READ_FAILED' }); }
  });

  // Skipping changes only the guide preference. It never completes actions or issues gifts.
  async function setSkipped(req, res, skipped) {
    try {
      const uid = req.identity.uid, spid = (await passportOf(uid)).spid;
      if (!spid) return res.status(409).json({ error: 'PASSPORT_REQUIRED' });
      const inherited = await stateOrCarried(uid), canonicalRef = db.collection('sp_onboarding_passports').doc(spid);
      await db.runTransaction(async tx => {
        const own = await tx.get(ref(uid)), canonical = await tx.get(canonicalRef);
        const merged = mergeStates([inherited, own.exists ? own.data() : {}, canonical.exists ? canonical.data() : {}]);
        const skipState = { skipped, revision: Number(merged.skipState?.revision || 0) + 1, at: now() };
        tx.set(ref(uid), { spid, skipState, updatedAt: now(), schemaVersion: 2 }, { merge: true });
        tx.set(canonicalRef, { ...merged, spid, skipState, updatedAt: now(), schemaVersion: 2 }, { merge: true });
      });
      return res.json({ ok: true, onboarding: view(await stateOrCarried(uid)) });
    } catch (_) { return res.status(503).json({ error: 'ONBOARDING_WRITE_FAILED' }); }
  }
  router.post('/skip', requireFirebaseUser, (req, res) => setSkipped(req, res, true));
  router.post('/resume', requireFirebaseUser, (req, res) => setSkipped(req, res, false));

  router.post('/step', requireFirebaseUser, async (req, res) => {
    const step = String((req.body && req.body.step) || '');
    if (!STEPS.includes(step)) return res.status(400).json({ error: 'BAD_STEP' });
    try {
      const uid = req.identity.uid, spid = (await passportOf(uid)).spid;
      if (!spid) return res.status(409).json({ error: 'PASSPORT_REQUIRED' });
      const inherited = await stateOrCarried(uid);
      const needs = STEPS.slice(0, STEPS.indexOf(step));
      if (!needs.every(k => (inherited.steps || {})[k])) return res.status(409).json({ error: 'PREVIOUS_STEP_REQUIRED' });
      if (!(inherited.verified || {})[step] && !(await completed(req, step))) return res.status(409).json({ error: 'ACTION_NOT_CONFIRMED' });
      await db.runTransaction(async (tx) => {
        const s = await tx.get(ref(uid)), v = s.exists ? (s.data() || {}) : {};
        const canonicalRef = spid && db.collection('sp_onboarding_passports').doc(spid);
        const canonical = canonicalRef ? await tx.get(canonicalRef) : null;
        const saved = canonical && canonical.exists ? canonical.data() : {};
        const steps = { ...(inherited.steps || {}), ...(saved.steps || {}), ...(v.steps || {}) };
        if (!steps[step]) steps[step] = now();
        const patch = { steps, verified: { ...(inherited.verified || {}), ...(saved.verified || {}), [step]: now() }, updatedAt: now(), schemaVersion: 2 };
        if (spid) patch.spid = spid;
        patch.startedAt = saved.startedAt || v.startedAt || inherited.startedAt || now();
        if (STEPS.every((k) => steps[k])) patch.done = true;
        tx.set(ref(uid), patch, { merge: true });
        if (canonicalRef) tx.set(canonicalRef, { ...inherited, ...saved, ...patch }, { merge: true });
      });
      return res.json({ ok: true, onboarding: view(await state(uid)) });
    } catch (e) { return res.status(500).json({ error: 'ONBOARDING_WRITE_FAILED' }); }
  });

  /* 冷蔵庫くんからのプレゼント（⑧ 100・⑰ 300）。その前の場面が終わっているときだけ */
  /* 12/1 夜 オーナー「俺なんだけど」「ウォレット以外のログインというか連携もちゃんとして」：
     ゲストでつなごうとした方法が、もう本人の別のパスポートのものだったとき、そのパスポートで入り直して冒険の進みを引きつぐ。
     - ゲストが「引きつぎ券」を作る（60分・1回だけ）。進み（steps・verified・cityDays・triedQuest）だけを写す。EMUER・投稿・ミッションは動かさない
     - 入り直したパスポート（ゲストではない）が券を使うと、そのパスポートの記録に足す（もうある進みは消さない） */
  const carryRef = (id) => db.collection('sp_onboarding_carry').doc(id);
  router.post('/carry/ticket', requireFirebaseUser, async (req, res) => {
    if (!isGuest(req)) return res.status(409).json({ error: 'GUEST_ONLY' });
    try {
      const uid = req.identity.uid, passport = await passportOf(uid);
      if (!passport.spid) return res.status(409).json({ error: 'PASSPORT_REQUIRED' });
      const st = await stateOrCarried(uid), id = crypto.randomBytes(16).toString('hex');
      await carryRef(id).set({ fromUid: uid, fromSpid: passport.spid, steps: st.steps || {}, verified: st.verified || {}, cityDays: st.cityDays || {},
        triedQuest: st.triedQuest || null, createdAt: now(), expiresAt: now() + 60 * 60000, used: false });
      return res.json({ ok: true, ticket: id });
    } catch (_) { return res.status(500).json({ error: 'CARRY_FAILED' }); }
  });
  router.post('/carry', requireFirebaseUser, async (req, res) => {
    const id = String((req.body && req.body.ticket) || '');
    if (!/^[0-9a-f]{32}$/.test(id)) return res.status(400).json({ error: 'BAD_TICKET' });
    if (isGuest(req)) return res.status(409).json({ error: 'SIGN_IN_REQUIRED' });
    try {
      const uid = req.identity.uid, spid = (await passportOf(uid)).spid;
      if (!spid) return res.status(409).json({ error: 'PASSPORT_REQUIRED' });
      const inherited = await stateOrCarried(uid);
      const reused = await db.runTransaction(async (tx) => {
        const t = await tx.get(carryRef(id)), canonicalRef = db.collection('sp_onboarding_passports').doc(spid), c = await tx.get(canonicalRef);
        const v = t.exists ? t.data() : null;
        if (!v || Number(v.expiresAt) < now()) throw Object.assign(new Error('TICKET_INVALID'), { status: 409 });
        if (v.used) {
          if (v.toSpid === spid) return true; // lost acknowledgement, same authenticated Passport
          throw Object.assign(new Error('TICKET_INVALID'), { status: 409 });
        }
        if (v.fromSpid === spid) throw Object.assign(new Error('SAME_PASSPORT'), { status: 409 });
        const saved = c.exists ? c.data() : {};
        const steps = { ...(v.steps || {}), ...(inherited.steps || {}), ...(saved.steps || {}) };
        const patch = { steps, verified: { ...(v.verified || {}), ...(inherited.verified || {}), ...(saved.verified || {}) }, cityDays: { ...(v.cityDays || {}), ...(inherited.cityDays || {}), ...(saved.cityDays || {}) },
          spid, schemaVersion: 2, updatedAt: now(), carriedFrom: v.fromSpid, startedAt: saved.startedAt || inherited.startedAt || now() };
        if (!saved.triedQuest && !inherited.triedQuest && v.triedQuest) patch.triedQuest = v.triedQuest;
        if (STEPS.every((k) => steps[k])) patch.done = true;
        tx.set(canonicalRef, { ...inherited, ...saved, ...patch }, { merge: true });
        tx.set(ref(uid), { steps, verified: patch.verified, spid, schemaVersion: 2, updatedAt: now(), ...(patch.done ? { done: true } : {}) }, { merge: true });
        tx.set(carryRef(id), { used: true, usedAt: now(), toSpid: spid }, { merge: true });
      });
      return res.json({ ok: true, reused: !!reused, onboarding: view(await stateOrCarried(uid)) });
    } catch (e) { return res.status(e.status || 500).json({ error: e.status ? e.message : 'CARRY_FAILED' }); }
  });

  router.post('/gift', requireFirebaseUser, async (req, res) => {
    const name = String((req.body && req.body.kind) || ''), g = GIFTS[name];
    if (!g) return res.status(400).json({ error: 'BAD_GIFT' });
    try {
      const uid = req.identity.uid, st = view(await stateOrCarried(uid));
      if (!g.needs.every((k) => st.steps[k])) return res.status(409).json({ error: 'STEPS_NOT_DONE', needs: g.needs.filter((k) => !st.steps[k]) });
      if (name === 'complete300' && !(await guestLinked(req))) return guestBlocked(res);
      const r = await grant(req, name, g.amount, 'onboarding', g.needs);
      return res.json({ ok: true, ...r });
    } catch (e) { return res.status(e.status || 500).json({ error: e.status ? e.message : 'GIFT_FAILED' }); }
  });

  /* ミッションの報酬を受け取る（サーバーが数えて、達成していれば1回だけ） */
  // The reward receipt does not mean the mission explanation/farewell was seen.
  // This separate idempotent receipt never creates or modifies an EMUER reward.
  router.post('/finish', requireFirebaseUser, async (req, res) => {
    try {
      const uid = req.identity.uid, p = await passportOf(uid);
      if (!p.spid) return res.status(409).json({ error: 'PASSPORT_REQUIRED' });
      const reviewVersion = req.body && [1, 2].includes(req.body.linkReviewVersion) ? req.body.linkReviewVersion : 0;
      const reviewed = reviewVersion > 0;
      if (reviewed && !(await guestLinked(req))) return guestBlocked(res);
      const inherited = await stateOrCarried(uid), canonical = db.collection('sp_onboarding_passports').doc(p.spid);
      const result = await db.runTransaction(async tx => {
        const [a, b] = await Promise.all([tx.get(canonical), tx.get(ref(uid))]);
        const st = mergeStates([inherited, a.exists ? a.data() : {}, b.exists ? b.data() : {}]);
        if (!STEPS.every(s => st.steps[s]) || !st.gifts.complete300) throw Object.assign(new Error('STEPS_NOT_DONE'), { status: 409 });
        if (Number(st.farewellVersion || 0) >= 2 && (!reviewed || Number(st.linkReviewVersion || 0) >= reviewVersion)) return { already: true, onboarding: view(st) };
        const patch = { farewellVersion: 2, farewellAt: now() };
        if (reviewed) patch.linkReviewVersion = reviewVersion;
        tx.set(canonical, patch, { merge: true }); tx.set(ref(uid), patch, { merge: true });
        return { already: false, onboarding: view({ ...st, ...patch }) };
      });
      return res.json({ ok: true, ...result });
    } catch (e) { return res.status(e.status || 503).json({ error: e.status ? e.message : 'FINISH_UNAVAILABLE' }); }
  });

  router.post('/missions/:id/claim', requireFirebaseUser, async (req, res) => {
    try {
      const cfg = await config(), m = missionList(cfg).find((x) => x.id === req.params.id);
      if (!m) return res.status(404).json({ error: 'NO_MISSION' });
      const uid = req.identity.uid, st = await stateOrCarried(uid);
      if ((st.missions || {})[m.id]) return res.json({ ok: true, already: true, amount: 0 });
      if (!(await guestLinked(req))) return guestBlocked(res);
      const c = await counts(req, st, m.count);
      if (Number(c[m.count] || 0) < m.goal) return res.status(409).json({ error: 'NOT_YET', n: Number(c[m.count] || 0), goal: m.goal });
      const result = await grant(req, m.id, m.reward, 'mission');
      return res.json({ ok: true, ...result });
    } catch (e) { return res.status(e.status || 500).json({ error: e.status ? e.message : 'MISSION_CLAIM_FAILED' }); }
  });

  /* 運営：額と、だれに出すか（owner：運営だけ／all：全員） */
  router.get('/config', requireOwner, async (req, res) => {
    const cfg = await config();
    return res.json({ ok: true, rollout: cfg.rollout || 'all', missions: missionList(cfg), gifts: GIFTS });
  });
  router.put('/config', requireOwner, async (req, res) => {
    const body = req.body || {}, patch = {};
    if (['owner', 'all'].includes(body.rollout)) patch.rollout = body.rollout;
    if (body.amounts && typeof body.amounts === 'object') {
      patch.amounts = {};
      MISSIONS.forEach((m) => { if (body.amounts[m.id] != null && Number.isFinite(Number(body.amounts[m.id]))) patch.amounts[m.id] = Math.max(0, Math.min(1000, Math.floor(Number(body.amounts[m.id])))); });
    }
    await cfgRef().set({ ...patch, updatedAt: now() }, { merge: true });
    const cfg = await config();
    return res.json({ ok: true, rollout: cfg.rollout || 'all', missions: missionList(cfg) });
  });
  /* だれに出すか（ログイン前でも読める。中身は「owner」か「all」だけ） */
  router.get('/rollout', async (req, res) => { try { const cfg = await config(); res.set('Cache-Control', 'public, max-age=60'); return res.json({ rollout: cfg.rollout || 'all' }); } catch (_) { return res.status(503).json({ error: 'CONFIG_UNAVAILABLE', rollout: 'owner' }); } });

  return { router };
}

module.exports = { createOnboardingRouter, STEPS, GIFTS, MISSIONS, MISSION_CAP, GUEST_GIFTS_PER_DAY, keccakId };
