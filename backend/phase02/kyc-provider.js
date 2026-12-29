'use strict';

// 創業者決裁（2026-12-15）: 本人確認の第一候補はマイナウォレット株式会社。
// 事業者向け API の仕様・料金・試験環境は未受領。ここは差替用の窓口だけで、
// 外部へは接続しない。対話 KYC（backend/kyc.js）の記録は City の入場資格にしない。
const STATUSES = new Set(['unknown', 'pending', 'verified', 'revoked', 'failed']);
const FIELDS = ['status', 'subjectRef', 'checkedAt', 'expiresAt'];

function createKycProvider(adapter) {
  return {
    candidate: 'myna-wallet',
    configured: typeof adapter?.lookup === 'function',
    async lookup(subjectId) {
      if (typeof subjectId !== 'string' || !subjectId) return { status: 'unknown', configured: false };
      if (typeof adapter?.lookup !== 'function') {
        return { status: 'unknown', provider: 'myna-wallet', configured: false };
      }
      const raw = await adapter.lookup(subjectId);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { status: 'unknown', provider: 'myna-wallet', configured: true, rejected: 'shape' };
      }
      if (Object.keys(raw).some((key) => !FIELDS.includes(key)) || !STATUSES.has(raw.status)) {
        return { status: 'unknown', provider: 'myna-wallet', configured: true, rejected: 'fields' };
      }
      if (raw.status === 'verified' && (!Number.isSafeInteger(raw.expiresAt) || raw.expiresAt <= Date.now())) {
        return { status: 'unknown', provider: 'myna-wallet', configured: true, rejected: 'expiry' };
      }
      return {
        status: raw.status,
        subjectRef: typeof raw.subjectRef === 'string' ? raw.subjectRef : null,
        checkedAt: Number.isSafeInteger(raw.checkedAt) ? raw.checkedAt : null,
        expiresAt: Number.isSafeInteger(raw.expiresAt) ? raw.expiresAt : null,
        provider: 'myna-wallet',
        configured: true
      };
    }
  };
}

module.exports = { createKycProvider };
