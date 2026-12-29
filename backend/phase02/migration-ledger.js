'use strict';
/* EMUER の台帳（オフチェーン）から、移行の対象になる「権利」を一覧にする。読むだけで、書き込み・署名・送金の機能は持たない。
   同じ EMUER を二度数えないための決まり:
   - 旧残高（emuer_v2_unconverted_legacy）を受け取り申請に変えると emuer_v2_rewards に同じ額の行ができる → 申請側だけを数える
   - まとめ受け取り（bundled / まとめの行）は中身と二重になる → 人の確認へ回す
   - 署名を出したばかりで、まだ使われうる行 → 人の確認へ回す
   - チェーンで支払い済みの額を読めない行 → 0 と決めつけず、人の確認へ回す */
const { assessSnapshot } = require('./migration');
const { UNIT, MONTHLY_CAP } = require('../emuer-v2/policy');
const GRACE_MS = 5 * 60000;
const address = v => /^0x[0-9a-f]{40}$/.test(String(v || '').toLowerCase()) ? String(v).toLowerCase() : null;

function ledgerRights({ legacy, rewards, paid, now }) {
  const rights = [], review = [], seen = new Set(), converted = new Set();
  const hold = (id, reason, owner) => review.push({ id, reason, owner: owner || null });
  for (const r of rewards) if (r.data.kind === 'legacy-good-change') converted.add(address(r.data.legacyLedgerAddress || r.data.recipient));
  for (const r of legacy) {
    const owner = address(r.id), n = Number(r.data.unconverted || 0);
    if (r.data.status === 'converted' || converted.has(owner)) continue;
    if (!owner || r.data.status !== 'identity_pending' || !Number.isSafeInteger(n) || n < 0) { hold('legacy:' + r.id, 'legacy_unverified', owner); continue; }
    if (n) rights.push({ id: 'legacy:' + r.id, owner, state: 'eligible_legacy', grossWei: (BigInt(n) * UNIT).toString(), confirmedPaidWei: '0' });
  }
  for (const r of rewards) {
    const d = r.data, id = 'reward:' + r.id, owner = address(d.recipient);
    if (seen.has(id)) throw Error('ambiguous_source'); seen.add(id);
    if (!owner || !/^[1-9][0-9]*$/.test(String(d.amountWei || ''))) { hold(id, 'invalid_reward', owner); continue; }
    if (d.status === 'spent' || d.status === 'claimed') continue;
    if (d.status === 'bundled' || d.members) { hold(id, 'bundle', owner); continue; }
    if (d.status !== 'pending') { hold(id, 'unknown_status', owner); continue; }
    if (Number(d.authorizedUntilMs || 0) + GRACE_MS > now) { hold(id, 'signature_outstanding', owner); continue; }
    const p = paid.get(r.id);
    if (typeof p !== 'bigint') { hold(id, 'chain_unread', owner); continue; }
    if (p > BigInt(d.amountWei)) { hold(id, 'overpaid', owner); continue; }
    if (p === BigInt(d.amountWei)) continue;
    rights.push({ id, owner, state: 'eligible_reward', grossWei: String(d.amountWei), confirmedPaidWei: p.toString() });
  }
  return { rights, review };
}

// 全体の必要額・足りる額と、持ち主ごとの 1 対 1 の予定（今月ぶん・翌月以降）。月の上限と運営の残高は全体で 1 つ
function migrationPlan(input) {
  const { rights, review } = ledgerRights(input), c = input.chain;
  const total = assessSnapshot({ chainId: 137, block: c.block, cutoffMs: input.now, rights: rights.map(({ owner, ...r }) => r),
    treasuryWei: c.treasuryWei, reservedForRefundsWei: c.reservedForRefundsWei, otherOutstandingWei: '0',
    scheduledThisMonthWei: '0', paidThisMonthWei: c.paidThisMonthWei });
  let left = BigInt(total.availableThisMonthWei); const owners = new Map();
  for (const r of rights) owners.set(r.owner, (owners.get(r.owner) || 0n) + BigInt(r.grossWei) - BigInt(r.confirmedPaidWei));
  const people = [...owners].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([owner, amount]) => {
    const nowWei = amount < left ? amount : left; left -= nowWei;
    return { owner, amountWei: amount.toString(), thisMonthWei: nowWei.toString(), laterWei: (amount - nowWei).toString(), needsReview: review.some(x => x.owner === owner) };
  });
  const funded = BigInt(c.treasuryWei) - BigInt(c.reservedForRefundsWei) >= BigInt(total.eligibleWei);
  const months = Number((BigInt(total.eligibleWei) + MONTHLY_CAP - 1n) / MONTHLY_CAP);
  return { dryRun: true, writes: false, ...total, funded, monthsAtCap: months, people, review };
}
module.exports = { ledgerRights, migrationPlan };
