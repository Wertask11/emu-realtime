'use strict';

const WINDOW_MS = 30 * 86400000;
// EMUER 移行の受付開始（2026-12-25 創業者「1/1」）。日本時間 2027-01-01 0:00 から 30 日間 = 1/30 の終わりまで。その後は個別に確認
const MIGRATION_START = Date.UTC(2026, 11, 31, 15);

// 公式パスの根拠。paid_users は購入・会員の記録であり、チェーン上の保有ではない。
// 照会不能を保有にも非保有にもしない。
function classifyPassEvidence(source, chainStatus) {
  if (source === 'paid_users') return { source, chainHolding: 'unknown', cityAdmission: 'not_from_this_record' };
  if (source !== 'chain') return { source: 'unknown', chainHolding: 'unknown', cityAdmission: 'deny' };
  if (chainStatus === 'verified') return { source, chainHolding: 'held', cityAdmission: 'pass_ok' };
  if (chainStatus === 'absent') return { source, chainHolding: 'absent', cityAdmission: 'pass_absent' };
  return { source, chainHolding: 'unknown', cityAdmission: 'deny' };
}

function migrationPhase(now, start) {
  if (!Number.isSafeInteger(now) || now < 0) throw new Error('invalid_time');
  if (!Number.isSafeInteger(start)) return 'not_opened';
  if (now < start) return 'before_opening';
  if (now < start + WINDOW_MS) return 'open';
  return 'late';
}

// 返却後も、別の有効な公式パスが確認できていればパス条件は残す。
// 確認できないときは非保有にしない。この関数は NFT を動かさない。
function passAfterReturn(otherHolding) {
  if (otherHolding === 'held') return 'still_holding';
  if (otherHolding === 'absent') return 'no_remaining_pass';
  return 'unknown';
}

// 内蔵 Wallet は公開時の必須要件。2026-12-19 創業者決定で Crossmint を採用。サーバー単独署名と鍵の保存は拒否する。
function inspectWalletPlan(plan) {
  if (!plan || plan.embeddedRequired !== true) throw new Error('embedded_required');
  if (plan.vendorAdopted === true && plan.vendor !== 'crossmint') throw new Error('vendor_not_approved');
  const dumped = JSON.stringify(plan);
  if (/privateKey|mnemonic|seedPhrase|secretKey/i.test(dumped)) throw new Error('key_material');
  if (plan.serverCanSignAlone === true) throw new Error('server_signature');
  return { custodial: false, vendorAdopted: plan.vendorAdopted === true };
}

module.exports = { MIGRATION_START, WINDOW_MS, classifyPassEvidence, migrationPhase, passAfterReturn, inspectWalletPlan };
