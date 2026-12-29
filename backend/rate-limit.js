'use strict';
/* 回数の制限（このサーバーの中だけで数える）。
   req.ip は使わない。Render の手前には中継が何段もあり、req.ip は「中継の番号」になる。
   それで数えると、別々の人が同じ枠を分け合い、混んだときに何もしていない人まで断ってしまう（2026-12-29 本番で確かめた）。
   1. ログイン済みなら会員番号、まだなら訪問者の番号（x-forwarded-for の先頭）で数える。
   2. 先頭の番号は、書き換えて送ることもできる。すり抜けを止めるため、つないできた相手の番号でも、大きめの枠（SHARED 倍）で数える。 */
const SHARED = 25;

function visitorIp(req) {
  const first = String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim();
  return (first && first.length <= 45 && first) || req.ip || 'unknown';
}
function hopIp(req) {
  return String((req.headers && req.headers['cf-connecting-ip']) || req.ip || 'unknown').slice(0, 45);
}

function createRateLimit({ now = Date.now } = {}) {
  const buckets = new Map();
  function hit(key, windowMs, t) {
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= t) bucket = { count: 0, resetAt: t + windowMs };
    bucket.count += 1;
    buckets.set(key, bucket);
    return bucket;
  }
  return function rateLimit({ windowMs, max, key, by }) {
    return (req, res, next) => {
      const t = now();
      if (buckets.size > 5000) for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
      const who = (by && by(req)) || req.identity?.uid;
      let over = null;
      if (!who) {
        const shared = hit(`${key}:hop:${hopIp(req)}`, windowMs, t);
        if (shared.count > max * SHARED) over = shared;
      }
      if (!over) {
        const own = hit(`${key}:${who || visitorIp(req)}`, windowMs, t);
        if (own.count > max) over = own;
      }
      if (over) return res.status(429).json({ error: 'RATE_LIMITED', retryAfterMs: over.resetAt - t });
      next();
    };
  };
}

module.exports = { createRateLimit, visitorIp, hopIp, SHARED };
