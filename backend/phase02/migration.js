'use strict';

const { claimable, MONTHLY_CAP } = require('../emuer-v2/policy');

function units(text) {
  if (typeof text !== 'string' || !/^(0|[1-9][0-9]{0,77})$/.test(text)) throw new Error('invalid_base_units');
  return BigInt(text);
}

// Input is a reconciled export, not an arbitrary account balance. Each source
// right appears once. Unresolved bundle membership or outstanding signatures
// hold the whole plan for review. This function cannot write or authorize claims.
function assessSnapshot(snapshot) {
  if (!snapshot || snapshot.chainId !== 137 || !Number.isSafeInteger(snapshot.block) || snapshot.block <= 0 ||
      !Number.isSafeInteger(snapshot.cutoffMs) || snapshot.cutoffMs <= 0 ||
      !Array.isArray(snapshot.rights)) throw new Error('invalid_snapshot');
  const seen = new Set();
  let eligible = 0n;
  for (const right of snapshot.rights) {
    if (!right || typeof right.id !== 'string' || !right.id || seen.has(right.id))
      throw new Error('ambiguous_source');
    seen.add(right.id);
    if (!['eligible_legacy','eligible_reward','spent','settled','onchain','bundle_summary'].includes(right.state))
      throw new Error('review_required');
    const gross = units(right.grossWei), paid = units(right.confirmedPaidWei);
    if (paid > gross) throw new Error('inconsistent_payment');
    if (right.state === 'eligible_legacy' || right.state === 'eligible_reward') eligible += gross - paid;
  }
  const treasury = units(snapshot.treasuryWei), reserve = units(snapshot.reservedForRefundsWei);
  const promised = units(snapshot.otherOutstandingWei), paidThisMonth = units(snapshot.paidThisMonthWei);
  const scheduled = units(snapshot.scheduledThisMonthWei);
  if (scheduled > promised || reserve > treasury || paidThisMonth + scheduled > MONTHLY_CAP) throw new Error('inconsistent_capacity');
  const available = treasury - reserve;
  const funded = available > promised ? available - promised : 0n;
  const amount = claimable({ remaining: eligible, allocated: eligible, availableTreasury: funded, paidThisMonth: paidThisMonth + scheduled });
  return { block: snapshot.block, cutoffMs: snapshot.cutoffMs, eligibleWei: eligible.toString(),
    availableThisMonthWei: amount.toString(), deferredWei: (eligible - amount).toString(), dryRun: true };
}

module.exports = { assessSnapshot };
