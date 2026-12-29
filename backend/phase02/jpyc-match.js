'use strict';

// SchoolPark Pay 向けの照合区分。送金はしない。
// 本番の JPYC 確認は backend/mitemiru.js の注文確認が既に行う。
// そこでは金額が完全一致しない送金を TRANSFER_NOT_FOUND とし、
// 取引ハッシュと logIndex を mitemiru_chain_payments に一度だけ記録する。
function paymentRecordId(txHash, logIndex) {
  if (typeof txHash !== 'string' || !/^0x[0-9a-f]{64}$/.test(txHash)) throw new Error('invalid_tx');
  if (!Number.isSafeInteger(logIndex) || logIndex < 0) throw new Error('invalid_log');
  return `${txHash.toLowerCase()}:${logIndex}`;
}

function classifyJpycTransfer(quote, transfer) {
  if (!quote || quote.chainId !== 137 || typeof quote.amount !== 'bigint' || quote.amount <= 0n) return 'invalid_quote';
  if (!transfer) return 'not_found';
  if (transfer.ok !== true) return 'failed';
  if (!Number.isSafeInteger(transfer.confirmations) || transfer.confirmations < quote.confirmations) return 'pending';
  if (Number.isSafeInteger(quote.expiresAt) && quote.now > quote.expiresAt) return 'expired';
  if (transfer.from !== quote.from || transfer.to !== quote.to) return 'wrong_party';
  if (transfer.value < quote.amount) return 'underpaid';
  if (transfer.value > quote.amount) return 'overpaid';
  return 'matched';
}

module.exports = { paymentRecordId, classifyJpycTransfer };
