'use strict';
const { randomBytes } = require('node:crypto');

// The caller supplies an authenticated subject and server-selected NFT.
// This proof authorizes a return request only. It cannot transfer an NFT.
function returnSignature({ state, verify, owns, now = Date.now, origin }) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin !== origin) throw Error('invalid_origin');

  async function begin(subject, asset) {
    if (!subject.uid || !subject.passportId || asset.chainId !== 137 ||
        !/^0x[0-9a-fA-F]{40}$/.test(asset.address) ||
        !/^0x[0-9a-fA-F]{40}$/.test(asset.contract) ||
        !/^(0|[1-9][0-9]*)$/.test(asset.tokenId)) throw Error('invalid_request');
    if (!await owns(subject, asset)) throw Error('ownership_unverified');
    const ticket = randomBytes(32).toString('base64url');
    const expires = now() + 120000;
    const message = [
      'SchoolPark official pass return request',
      'This signature requests review only. No asset transfer or refund is authorized.',
      'Origin: ' + origin,
      'Passport: ' + subject.passportId,
      'Chain: 137',
      'Wallet: ' + asset.address.toLowerCase(),
      'Contract: ' + asset.contract.toLowerCase(),
      'Token: ' + asset.tokenId,
      'Nonce: ' + ticket,
      'Expires: ' + expires,
    ].join('\n');
    await state.create('return', ticket, {
      uid:subject.uid, passportId:subject.passportId, asset, message, expires,
    });
    return { ticket, message, expires };
  }

  async function finish(subject, ticket, signature) {
    const challenge = await state.consume('return', ticket);
    if (!challenge || challenge.expires <= now() ||
        challenge.uid !== subject.uid || challenge.passportId !== subject.passportId)
      throw Error('invalid_challenge');
    const proof = await verify(challenge.asset.address, challenge.message, signature);
    if (!proof.ok || !await owns(subject, challenge.asset)) throw Error('ownership_unverified');
    return { status:'signed_review_pending', asset:challenge.asset, signedAt:now() };
  }
  return { begin, finish };
}
module.exports = { returnSignature };
