'use strict';

// Recheck a previously matched transfer against its canonical block at read time.
// Matching, order ownership, transfer uniqueness and fulfilment remain with the
// existing mitemiru order transaction. This diagnostic cannot mark an order paid.
function reviewBlock({ chainId, receiptHash, canonicalHash, block, head }) {
  const hash = /^0x[0-9a-f]{64}$/i;
  if (chainId !== 137 || !hash.test(receiptHash) || !hash.test(canonicalHash) ||
      !Number.isSafeInteger(block) || !Number.isSafeInteger(head) || block <= 0 || head < block) return 'unknown';
  if (receiptHash.toLowerCase() !== canonicalHash.toLowerCase()) return 'reorg';
  return head - block + 1 >= 2 ? 'confirmed_block' : 'pending';
}

// Post-return simulation only. Independently refresh the server evidence for
// remaining qualifying passes. A return receipt by itself cannot grant entry.
async function reviewReturn(request, authorize) {
  const admission = await authorize(request, 'city');
  return { mode: 'simulation', cityAccess: admission.allowed, reason: admission.reason,
    returnEnabled: false };
}
module.exports = { reviewBlock, reviewReturn };
