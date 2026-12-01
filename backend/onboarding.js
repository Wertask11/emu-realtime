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
   - だれに出すか（rollout）：ふだんは全員（12/1 オーナー「全員にやらせる（スキップ不可）」）。止めたいときは運営が 'owner' にする。 */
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
  { id: 'tutorial', title: 'はじめの一歩', desc: 'はじめての冒険をさいごまで', goal: 1, reward: 0, count: 'tutorial' }
];
const MISSION_CAP = 1000;
const UNIT = 10n ** 18n;

function keccakId(key) {
  /* emuer-v2 と同じ claimId（ethers.utils.keccak256(toUtf8Bytes(key))）。ethers が無いテストでも同じ値を出す */
  try { return require('ethers').utils.keccak256(require('ethers').utils.toUtf8Bytes(key)); }
  catch (_) { return '0x' + crypto.createHash('sha3-256').update(key).digest('hex'); }
}

function createOnboardingRouter({ db, requireFirebaseUser, requireOwner, now = () => Date.now() }) {
  const express = require('express');
  const router = express.Router();
  const ref = (uid) => db.collection('sp_onboarding').doc(uid);
  const cfgRef = () => db.collection('sp_onboarding_config').doc('main');
  const rewardRef = (id) => db.collection('emuer_v2_rewards').doc(id);
  const addrOf = (req) => String((req.identity && req.identity.walletAddress) || '').toLowerCase();

  async function config() {
    try { const s = await cfgRef().get(); return s.exists ? (s.data() || {}) : {}; } catch (_) { return {}; }
  }
  function missionList(cfg) {
    const amounts = (cfg && cfg.amounts) || {};
    return MISSIONS.map((m) => ({ ...m, reward: Number.isFinite(Number(amounts[m.id])) ? Math.max(0, Math.min(1000, Math.floor(Number(amounts[m.id])))) : m.reward }));
  }

  /* 数える：ログインの日数・連続日数（今日かきのうまで）、投稿、役に立った、応援 */
  async function counts(req, state) {
    const uid = req.identity.uid, addr = addrOf(req), out = { loginDays: 0, loginStreak: 0, posts: 0, goods: 0, cheers: 0, tutorial: state && state.done ? 1 : 0 };
    const jobs = [];
    jobs.push(db.collection('emuer_v2_rewards').where('uid', '==', uid).limit(400).get().then((s) => {
      const days = new Set();
      s.docs.forEach((d) => { const v = d.data() || {}; if (v.kind !== 'login') return; try { const k = JSON.parse(v.key); days.add(String(k[k.length - 1])); } catch (_) {} });
      out.loginDays = days.size;
      const sorted = [...days].filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
      let best = 0, run = 0, prev = null;
      sorted.forEach((d) => { run = prev && Date.parse(d) - Date.parse(prev) === 86400000 ? run + 1 : 1; best = Math.max(best, run); prev = d; });
      out.loginStreak = best;
    }).catch(() => {}));
    if (/^0x[0-9a-f]{40}$/.test(addr)) {
      jobs.push(db.collection('posts').where('address', '==', addr).limit(50).get().then((s) => { out.posts = s.docs.filter((d) => { const v = d.data() || {}; return !v.deleted && v.status !== 'draft'; }).length; }).catch(() => {}));
      jobs.push(db.collection('posts').where('goodUsers', 'array-contains', addr).limit(50).get().then((s) => { out.goods = s.size; }).catch(() => {}));
      jobs.push(db.collection('emuer_v2_gift_events').where('from', '==', addr).limit(50).get().then((s) => { out.cheers = s.docs.filter((d) => (d.data() || {}).kind === 'cheer').length; }).catch(() => {}));
    }
    await Promise.all(jobs);
    return out;
  }

  /* 受け取る前の報酬（アプリ内EMUER）を1回だけ作る。すでにあれば何もしない */
  async function grant(req, name, amount, kind) {
    const uid = req.identity.uid, recipient = addrOf(req);
    if (!/^0x[0-9a-f]{40}$/.test(recipient)) { const e = new Error('PASSPORT_REQUIRED'); e.status = 400; throw e; }
    const key = JSON.stringify(['emuer-v2', uid, kind, name]), id = keccakId(key);
    let created = false;
    await db.runTransaction(async (tx) => {
      const prev = await tx.get(rewardRef(id));
      if (prev.exists) return;
      tx.create(rewardRef(id), { schema: 'emuer-v2-reward-v1', kind, key, claimId: id, uid, recipient,
        amountWei: (BigInt(amount) * UNIT).toString(), amount: String(amount), status: 'pending', label: name, createdAt: new Date(now()), updatedAt: new Date(now()) });
      created = true;
    });
    return { created, amount, claimId: id };
  }

  async function state(uid) {
    const s = await ref(uid).get();
    return s.exists ? (s.data() || {}) : {};
  }
  function view(st) {
    const steps = st.steps || {};
    const done = STEPS.every((k) => steps[k]);
    return { steps, done: !!st.done || done, gifts: st.gifts || {}, startedAt: st.startedAt || null };
  }

  router.get('/me', requireFirebaseUser, async (req, res) => {
    try {
      const st = await state(req.identity.uid), v = view(st), cfg = await config();
      const c = await counts(req, v);
      const claimed = st.missions || {};
      const missions = missionList(cfg).map((m) => {
        const n = Math.min(m.goal, Number(c[m.count] || 0));
        return { id: m.id, title: m.title, desc: m.desc, goal: m.goal, reward: m.reward, n, state: claimed[m.id] ? 'claimed' : n >= m.goal ? 'ready' : 'open' };
      });
      return res.json({ ok: true, onboarding: v, missions, earned: Number(st.missionEarned || 0), cap: MISSION_CAP, rollout: cfg.rollout || 'all' });
    } catch (e) { return res.status(500).json({ error: 'ONBOARDING_READ_FAILED' }); }
  });

  router.post('/step', requireFirebaseUser, async (req, res) => {
    const step = String((req.body && req.body.step) || '');
    if (!STEPS.includes(step)) return res.status(400).json({ error: 'BAD_STEP' });
    try {
      const uid = req.identity.uid;
      await db.runTransaction(async (tx) => {
        const s = await tx.get(ref(uid)), v = s.exists ? (s.data() || {}) : {};
        const steps = { ...(v.steps || {}) };
        if (!steps[step]) steps[step] = now();
        const patch = { steps, updatedAt: now() };
        if (!v.startedAt) patch.startedAt = now();
        if (STEPS.every((k) => steps[k])) patch.done = true;
        tx.set(ref(uid), patch, { merge: true });
      });
      return res.json({ ok: true, onboarding: view(await state(uid)) });
    } catch (e) { return res.status(500).json({ error: 'ONBOARDING_WRITE_FAILED' }); }
  });

  /* 冷蔵庫くんからのプレゼント（⑧ 100・⑰ 300）。その前の場面が終わっているときだけ */
  router.post('/gift', requireFirebaseUser, async (req, res) => {
    const name = String((req.body && req.body.kind) || ''), g = GIFTS[name];
    if (!g) return res.status(400).json({ error: 'BAD_GIFT' });
    try {
      const uid = req.identity.uid, st = view(await state(uid));
      if (!g.needs.every((k) => st.steps[k])) return res.status(409).json({ error: 'STEPS_NOT_DONE', needs: g.needs.filter((k) => !st.steps[k]) });
      const r = await grant(req, name, g.amount, 'onboarding');
      await ref(uid).set({ gifts: { [name]: now() } }, { merge: true });
      return res.json({ ok: true, ...r });
    } catch (e) { return res.status(e.status || 500).json({ error: e.status ? e.message : 'GIFT_FAILED' }); }
  });

  /* ミッションの報酬を受け取る（サーバーが数えて、達成していれば1回だけ） */
  router.post('/missions/:id/claim', requireFirebaseUser, async (req, res) => {
    try {
      const cfg = await config(), m = missionList(cfg).find((x) => x.id === req.params.id);
      if (!m) return res.status(404).json({ error: 'NO_MISSION' });
      const uid = req.identity.uid, st = await state(uid);
      if ((st.missions || {})[m.id]) return res.json({ ok: true, already: true, amount: 0 });
      const c = await counts(req, view(st));
      if (Number(c[m.count] || 0) < m.goal) return res.status(409).json({ error: 'NOT_YET', n: Number(c[m.count] || 0), goal: m.goal });
      const left = Math.max(0, MISSION_CAP - Number(st.missionEarned || 0)), amount = Math.min(m.reward, left);
      let r = { created: false, amount: 0 };
      if (amount > 0) r = await grant(req, m.id, amount, 'mission');
      await db.runTransaction(async (tx) => {
        const s = await tx.get(ref(uid)), v = s.exists ? (s.data() || {}) : {};
        if ((v.missions || {})[m.id]) return;
        tx.set(ref(uid), { missions: { ...(v.missions || {}), [m.id]: now() }, missionEarned: Number(v.missionEarned || 0) + (r.created ? amount : 0) }, { merge: true });
      });
      return res.json({ ok: true, amount: r.created ? amount : 0, capped: amount < m.reward });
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
  router.get('/rollout', async (req, res) => { const cfg = await config(); res.set('Cache-Control', 'public, max-age=60'); return res.json({ rollout: cfg.rollout || 'all' }); });

  return { router };
}

module.exports = { createOnboardingRouter, STEPS, GIFTS, MISSIONS, MISSION_CAP, keccakId };
