'use strict';

// Crossmint は staging の技術検証だけ。サーバー鍵では呼ばない。
// 委任署名者は付けない。秘密鍵は受け取らない。
async function requestEmbeddedWallet({ clientKey, userJwt, email, uid, passportId, fetchImpl }) {
  const refused = { connected: false, serverCanSignAlone: false, vendorAdopted: false };
  if (typeof clientKey !== 'string' || !clientKey) return { ...refused, reason: 'crossmint_key_unset' };
  if (clientKey.startsWith('sk_')) throw new Error('server_key_forbidden');
  if (typeof userJwt !== 'string' || userJwt.split('.').length !== 3) return { ...refused, reason: 'user_jwt_required' };
  if (typeof email !== 'string' || !email.includes('@')) return { ...refused, reason: 'email_required' };
  if (typeof uid !== 'string' || !uid) return { ...refused, reason: 'user_required' };
  if (!/^SP-[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(passportId)) return { ...refused, reason: 'passport_required' };
  const operation = require('node:crypto').createHash('sha256').update('schoolpark-staging-wallet:' + passportId).digest('hex');
  const body = {
    chainType: 'evm',
    owner: `userId:${uid}`,
    config: { recoveryMethods: [{ type: 'email', email }] }
  };
  if (body.config.delegatedSigners || body.adminSigner) throw new Error('server_signer');
  const res = await fetchImpl('https://staging.crossmint.com/api/2025-06-09/wallets', {
    method: 'POST',
    redirect: 'error',
    headers: { 'x-idempotency-key': operation, 'content-type': 'application/json', 'x-api-key': clientKey, authorization: `Bearer ${userJwt}` },
    body: JSON.stringify(body)
  });
  if (res.status !== 200 && res.status !== 201) return { ...refused, reason: 'crossmint_rejected' };
  const wallet = await res.json();
  if (wallet.owner !== body.owner || wallet.chainType !== 'evm') return { ...refused, reason: 'wallet_owner_mismatch' };
  if (typeof wallet.address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(wallet.address)) return { ...refused, reason: 'address_missing' };
  return {
    ...refused,
    connected: true,
    restored: res.status === 200,
    reason: 'staging',
    chain: 'polygon',
    address: wallet.address.toLowerCase()
  };
}

module.exports = { requestEmbeddedWallet };
