'use strict';

// Adapters are server-owned. The request body, browser wallet, and Unity
// messages never supply the identity or either attestation.
function createAccess({ currentSession, currentPass, currentKyc, now = Date.now }) {
  const ownerOnly = new Set(['wallet/outside', 'migration/request', 'contract/manage']);
  // 2026-12-15 決裁: 公開時の City 入場に独自 KYC は要らない。公式パスは要る。
  // Passport・Wallet・Pay はパスが無くても資産管理に使う。KYC 未実施は未確認のままで、確認済みにはしない。
  const passRequired = new Set(['city']);
  const kycRequired = new Set(['regulated']);
  const memberOnly = new Set(['city', 'passport', 'wallet', 'pay', 'regulated']);
  function active(session, time) {
    return session && typeof session.uid === 'string' && session.uid.length > 0 &&
      typeof session.passportId === 'string' && session.passportId.length > 0 &&
      Number.isSafeInteger(session.expiresAt) && session.expiresAt > time;
  }

  function status(record, subject, time, negative) {
    if (!record || record.passportId !== subject || !Number.isSafeInteger(record.checkedAt) ||
        !Number.isSafeInteger(record.expiresAt) || record.checkedAt > time || record.expiresAt <= time) return 'unknown';
    if (record.status === 'verified' || record.status === negative || record.status === 'revoked') return record.status;
    return 'unknown';
  }

  return async function authorize(request, target) {
    if (!ownerOnly.has(target) && !memberOnly.has(target)) return { allowed: false, reason: 'unknown_target' };
    try {
      const session = await currentSession(request);
      if (!active(session, now())) return { allowed: false, reason: 'login_required' };
      // Only the server-selected subject is returned to the private handler.
      const admitted = { allowed: true, passportId: session.passportId, kyc: 'not_checked' };
      if (ownerOnly.has(target)) return admitted;
      const pass = passRequired.has(target) ? await currentPass(session.passportId, session.uid) : null;
      const kyc = kycRequired.has(target) ? await currentKyc(session.passportId) : null;
      const latest = await currentSession(request);
      const time = now();
      if (!active(latest, time) || latest.uid !== session.uid || latest.passportId !== session.passportId)
        return { allowed: false, reason: 'session_changed' };
      if (passRequired.has(target)) {
        const ownership = status(pass, session.passportId, time, 'absent');
        if (ownership !== 'verified') return { allowed: false, reason: 'pass_' + ownership };
      }
      let identity = 'not_required';
      if (kycRequired.has(target)) {
        identity = status(kyc, session.passportId, time, 'pending');
        if (identity !== 'verified') return { allowed: false, reason: 'kyc_' + identity };
      }
      const deadlines = [latest.expiresAt];
      if (passRequired.has(target)) deadlines.push(pass.expiresAt);
      if (kycRequired.has(target)) deadlines.push(kyc.expiresAt);
      return { ...admitted, uid: latest.uid, kyc: identity, expiresAt: Math.min(...deadlines) };
    } catch {
      return { allowed: false, reason: 'verification_unavailable' };
    }
  };
}

module.exports = { createAccess };
