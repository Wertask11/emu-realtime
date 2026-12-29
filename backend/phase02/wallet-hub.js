'use strict';

// Passport 内の管理窓口。外部 Wallet と、未採用の内蔵 Wallet を同じ住所で二重計上しない。
// 署名文は所有確認だけ。資産は動かさない。事業者は未採用。
function walletHub(links) {
  const byAddress = new Map();
  for (const link of links || []) {
    const address = String(link?.address || '').toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(address)) continue;
    if (link.kind !== 'external' && link.kind !== 'embedded') continue;
    const previous = byAddress.get(address);
    byAddress.set(address, {
      address,
      kinds: [...new Set([...(previous?.kinds || []), link.kind])],
      verified: Boolean(previous?.verified || link.verified === true)
    });
  }
  return {
    vendorAdopted: false,
    serverCanSignAlone: false,
    links: [...byAddress.values()],
    challenge(passportId, address, target) {
      if (target !== 'parent') throw new Error('parent_only');
      const key = String(address || '').toLowerCase();
      if (!byAddress.has(key) || typeof passportId !== 'string' || !passportId) throw new Error('unknown_wallet');
      return [
        'SchoolPark wallet ownership',
        'Passport: ' + passportId,
        'Wallet: ' + key,
        'This signature does not move assets.',
        'Do not send keys or tokens to Unity.'
      ].join('\n');
    }
  };
}

module.exports = { walletHub };
