'use strict';

const { MONTHLY_CAP, UNIT } = require('../emuer-v2/policy');

function whole(value) {
  return (value / UNIT).toString();
}

// 集計だけを返す。入力に識別子があっても出力へ出さない。台帳は書かない。
function summarizeMigrationLedger(rows, chain) {
  let offchain = 0n;
  let unpaid = 0n;
  let subjects = 0;
  let unpaidCount = 0;
  for (const row of rows || []) {
    const amount = typeof row.amount === 'bigint' ? row.amount : 0n;
    if (amount <= 0n) continue;
    if (row.kind === 'offchain') { offchain += amount; subjects += 1; }
    if (row.kind === 'unpaid') { unpaid += amount; unpaidCount += 1; }
  }
  const treasury = typeof chain?.treasuryBalance === 'bigint' ? chain.treasuryBalance : null;
  const reserved = typeof chain?.reservedForRefunds === 'bigint' ? chain.reservedForRefunds : 0n;
  const available = treasury == null ? null : (treasury > reserved ? treasury - reserved : 0n);
  const liability = offchain + unpaid;
  return {
    writes: false,
    offchainWhole: whole(offchain),
    migrationSubjects: subjects,
    unpaidWhole: whole(unpaid),
    unpaidCount,
    treasuryWhole: treasury == null ? null : whole(treasury),
    availableWhole: available == null ? null : whole(available),
    reservedWhole: whole(reserved),
    liabilityExceedsAvailable: available == null ? null : liability > available,
    monthlyCapWhole: whole(MONTHLY_CAP),
    productionRowsRead: chain?.productionRowsRead === true
  };
}

module.exports = { summarizeMigrationLedger };
