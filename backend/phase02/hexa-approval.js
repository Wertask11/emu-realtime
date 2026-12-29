'use strict';

const { acceptHexaProof } = require('./pass-qualification');

// firestore.rules に既に書いてある運営アドレス。ここへは足さない。
const OPERATOR_ADDRESSES = new Set([
  '0xdcc687c05f130e57597a8525771299a4efb6edf7',
  '0x195f4478ee3865ee1dd360b79e121c638bdd42ac',
  '0x66a676fdb1d45914472d3e0b53c75c8d0cfd2a98',
  '0x8ab838ebb2e3bf160bc61b7182d348a8500b35f7'
]);

function isOperator(addresses) {
  return (addresses || []).some((address) => OPERATOR_ADDRESSES.has(String(address || '').toLowerCase()));
}

// 購入記録は確認の前提にできるが、それだけでは入場資格にしない。
// 承認は期限付きで、Preview の手元台帳にしか置かない。
function reviewHexaApproval(input) {
  const request = input || {};
  if (!isOperator(request.actorAddresses)) return { accepted: false, reason: 'operator_required' };
  if (request.subjectPassportId !== request.passportId) return { accepted: false, reason: 'subject_mismatch' };
  if (request.legacyRecord !== true) return { accepted: false, reason: 'legacy_record_required_for_review' };
  const proof = acceptHexaProof({
    source: 'operator_confirmed_hexa',
    passportId: request.passportId,
    tokenKey: request.tokenKey,
    expiresAt: request.expiresAt,
    now: request.now
  }, request.bindings || {});
  if (!proof.accepted) return proof;
  return {
    accepted: true,
    grantsAdmission: true,
    permanent: false,
    store: 'preview-local',
    passportId: request.passportId,
    tokenKey: request.tokenKey,
    checkedAt: request.now,
    expiresAt: request.expiresAt,
    bindings: proof.bindings,
    display: 'hexa_custody'
  };
}

function admissionFromApproval(approval, passportId, now) {
  if (!approval || approval.grantsAdmission !== true || approval.passportId !== passportId) return null;
  if (!Number.isSafeInteger(approval.checkedAt) || !Number.isSafeInteger(approval.expiresAt)) return null;
  if (approval.expiresAt <= now) {
    return { status: 'unknown', passportId, checkedAt: approval.checkedAt, expiresAt: approval.expiresAt };
  }
  return { status: 'verified', passportId, checkedAt: approval.checkedAt, expiresAt: approval.expiresAt };
}

module.exports = { OPERATOR_ADDRESSES, isOperator, reviewHexaApproval, admissionFromApproval };
