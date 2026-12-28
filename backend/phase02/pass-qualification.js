'use strict';

// 入場は次のどれか一つが現在の保有として確認できれば足りる。
// A HEXA 内の運営確認、B 内蔵 Wallet のオンチェーン、C 外部 Wallet の署名とオンチェーン。
// paid_users は移行元の記録であり、それだけでは現在の資格にしない。
function qualifyOfficialPass(channels) {
  const rows = Array.isArray(channels) ? channels : [];
  if (rows.some((row) => row && row.status === 'verified')) {
    return { status: 'verified', methods: rows.filter((row) => row.status === 'verified').map((row) => row.method) };
  }
  if (rows.some((row) => row && (row.status === 'unknown' || row.status === 'legacy_record'))) return { status: 'unknown', methods: [] };
  if (rows.length > 0 && rows.every((row) => row && row.status === 'absent')) return { status: 'absent', methods: [] };
  return { status: 'unknown', methods: [] };
}

// HEXA の正式な保有証明 API は未確認。運営が確認した証明だけを現在の資格にする。
// 同じ NFT を別の Passport に重ねない。期限切れは確認済みにしない。
function acceptHexaProof(proof, bindings) {
  const current = bindings || {};
  if (!proof || proof.source === 'paid_users') return { accepted: false, reason: 'purchase_record_is_not_current_holding' };
  if (proof.source !== 'operator_confirmed_hexa') return { accepted: false, reason: 'proof_source' };
  if (typeof proof.passportId !== 'string' || !proof.passportId || typeof proof.tokenKey !== 'string' || !proof.tokenKey) {
    return { accepted: false, reason: 'incomplete' };
  }
  if (!Number.isSafeInteger(proof.expiresAt) || !Number.isSafeInteger(proof.now) || proof.expiresAt <= proof.now) {
    return { accepted: false, reason: 'expired' };
  }
  const owner = current[proof.tokenKey];
  if (owner && owner !== proof.passportId) return { accepted: false, reason: 'duplicate_token' };
  return {
    accepted: true,
    status: 'verified',
    display: 'hexa_custody',
    onChainBalance: 'separate',
    bindings: { ...current, [proof.tokenKey]: proof.passportId }
  };
}

module.exports = { qualifyOfficialPass, acceptHexaProof };
