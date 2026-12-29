'use strict';

const { paymentRecordId, classifyJpycTransfer } = require('./jpyc-match');

// みてみるが使っている現行 JPYC。旧 JPYC は受けない。送金はしない。
const JPYC = '0xe7c3d8c9a439fede00d2600032d5db0be71c3c29';

function quoteJpyc(order) {
  if (!order || typeof order.orderId !== 'string' || !order.orderId) throw new Error('invalid_order');
  if (typeof order.amount !== 'bigint' || order.amount <= 0n) throw new Error('invalid_amount');
  for (const key of ['from', 'to']) {
    if (typeof order[key] !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(order[key])) throw new Error('invalid_wallet');
  }
  return {
    chainId: 137,
    token: JPYC,
    orderId: order.orderId,
    from: order.from.toLowerCase(),
    to: order.to.toLowerCase(),
    amount: order.amount,
    expiresAt: order.expiresAt,
    confirmations: 2,
    execute: false
  };
}

function reviewJpycPayment(quote, transfer, usedBy) {
  const verdict = classifyJpycTransfer(quote, transfer);
  if (verdict !== 'matched') return { settle: false, verdict };
  const id = paymentRecordId(transfer.txHash, transfer.logIndex);
  if (usedBy && usedBy !== quote.orderId) return { settle: false, verdict: 'already_used', id };
  return { settle: false, verdict, id, reason: 'execution_disabled' };
}

// 見積が一致しても、ここでは商品を渡さず返金もしない。
// 2026-12-19 創業者決定: 公式パスのカード払いは Stripe。Stripe は自社発行 NFT の販売を事前承認制にしているため、承認が記録されるまで本番では渡さない。
function planPayOutcome(order) {
  const request = order || {};
  if (request.productKind === 'official_pass_nft' && request.rail === 'stripe' && request.stripeNftApproved !== true) {
    return { provide: false, refund: false, reason: 'stripe_nft_approval_required' };
  }
  if (request.paymentVerdict !== 'matched') return { provide: false, refund: false, reason: request.paymentVerdict || 'unconfirmed' };
  if (request.alreadyFulfilled === true) return { provide: false, refund: false, reason: 'already_fulfilled' };
  if (request.fulfillmentFailed === true && request.alreadyRefunded === true) return { provide: false, refund: false, reason: 'already_refunded' };
  if (request.fulfillmentFailed === true) return { provide: false, refund: false, wouldRefund: true, reason: 'execution_disabled' };
  return { provide: false, refund: false, wouldProvide: true, reason: 'execution_disabled' };
}

module.exports = { JPYC, quoteJpyc, reviewJpycPayment, planPayOutcome };
