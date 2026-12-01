'use strict';
// Adventure-only receipts for successful existing Lab operations. No Lab model/UI/permissions are changed.
// A button click, a failed HTTP reply or a client assertion cannot create one of these receipts.
function createOnboardingObserver({ db, now = () => Date.now() }) {
  const paths = new Map([
    ['/api/knowledge-lab/compare', 's09'],
    ['/api/knowledge-lab/ai/mix', 's10'],
    ['/api/emu/gifts/cheer', 's08'],
  ]);
  return (req, res, next) => {
    const step = req.method === 'POST' && paths.get(req.path);
    if (!step || !db) return next();
    const send = res.json;
    res.json = function (body) {
      res.json = send;
      const uid = req.identity && req.identity.uid;
      /* 掛け合わせ（AI）が、利用の上限・AI の停止で使えなかったとき：押して断られたことを記録する（冒険の ⑩ で止めない） */
      if (uid && step === 's10' && body && /QUOTA|LIMIT|EXHAUSTED|AI_DISABLED|AI_PROVIDER_UNAVAILABLE|AI_MODEL_UNAVAILABLE/.test(String(body.error || ''))) {
        db.collection('sp_onboarding_actions').doc(uid + '__s10').set({ uid, step, limited: String(body.error).slice(0, 60), completedAt: now(), schemaVersion: 1 }, { merge: true }).catch(() => {});
        return send.call(res, body);
      }
      if (!uid || res.statusCode >= 400 || !body || body.error) return send.call(res, body);
      if (step === 's08') {
        if (body.ok !== true || body.already || !(Number(body.amount) > 0)) return send.call(res, body);
      } else if (!Array.isArray(body.sources) || body.sources.length < 2 || (step === 's10' && (body.state !== 'complete' || !body.id))) return send.call(res, body);
      // Existing endpoints keep their result even if the receipt cannot be saved.
      // The adventure then stays on this chapter; it never substitutes a fake success.
      (async () => {
        const state = await db.collection('sp_onboarding').doc(uid).get();
        if (!state.exists || state.data().done || (state.data().steps || {})[step]) return;
        const receipt = db.collection('sp_onboarding_actions').doc(uid + '__' + step);
        await db.runTransaction(async tx => {
          const previous = await tx.get(receipt);
          if (!previous.exists) tx.create(receipt, { uid, step, method: 'POST', path: req.originalUrl.split('?')[0], completedAt: now(), schemaVersion: 1 });
        });
      })().catch(() => { /* No user text/tokens in logs. Missing receipt remains an incomplete chapter. */ });
      return send.call(res, body);
    };
    next();
  };
}
module.exports = { createOnboardingObserver };
