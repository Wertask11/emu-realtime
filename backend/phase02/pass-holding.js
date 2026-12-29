'use strict';

// 購入記録では入場しない。一覧が未確認の間は RPC を呼ばず unknown。
// HEXA 保管のように接続ウォレットの残高だけでは所有を言い切れない系列は、0 を非保有にしない。
function combineHoldings(parts) {
  if (!Array.isArray(parts) || parts.length === 0) return 'unknown';
  if (parts.includes('verified')) return 'verified';
  if (parts.every((part) => part === 'absent')) return 'absent';
  return 'unknown';
}

async function queryOfficialPass({ registry, readSeries, addresses }) {
  if (!registry || registry.founderConfirmed !== true || registry.admissionEnabled !== true) {
    return { status: 'unknown', reason: 'registry_unconfirmed' };
  }
  if (!Array.isArray(addresses) || addresses.length === 0) return { status: 'unknown', reason: 'no_linked_wallet' };
  const parts = [];
  for (const series of registry.series) {
    if (series && series.contract === null) { parts.push('unknown'); continue; }
    let balances;
    try { balances = await readSeries(series, addresses); }
    catch { parts.push('unknown'); continue; }
    if (!balances || balances.some((row) => row.amount == null)) { parts.push('unknown'); continue; }
    if (balances.some((row) => BigInt(row.amount) > 0n)) { parts.push('verified'); continue; }
    parts.push(series.holderWalletProvesOwnership === true ? 'absent' : 'unknown');
  }
  return { status: combineHoldings(parts), reason: 'chain' };
}

module.exports = { combineHoldings, queryOfficialPass };
