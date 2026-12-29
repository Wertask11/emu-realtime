'use strict';

// The addresses array on a legacy identity also contains display-only subjects.
// Require both the explicit wallet link and its canonical reverse mapping.
async function ownerWallets(identity, passportId) {
  const record = await identity.readIdentity(passportId);
  if (!record || record.spid !== passportId || record.status !== 'active' || record.duplicateReview)
    throw new Error('identity_unavailable');
  const addresses = new Set();
  for (const link of record.links || []) {
    if (link?.kind !== 'wallet') continue;
    const address = String(link.subject).toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(address) || await identity.findByAddress(address) !== passportId)
      throw new Error('link_unverified');
    addresses.add(address);
  }
  return { passportId, addresses: Array.from(addresses) };
}
module.exports = { ownerWallets };
