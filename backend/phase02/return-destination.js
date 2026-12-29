'use strict';

const { passAfterReturn } = require('./founder-policy');

// 創業者が決裁した運営 Wallet。省略形は設定に使わない。
// EMUER v2 の treasury() と照合した公開アドレス。実移転の承認ではない。
const DECIDED_RETURN_ADDRESS = '0x1c156b6a8caa6772430eda2cbb0d20cf41b9cfe4';

function decidedReturnConfig() {
  return { officialPassReturnAddress: DECIDED_RETURN_ADDRESS, transferApproved: false };
}

// 返却先はサーバーの承認済み設定だけ。クライアントの指定は受けない。
// アドレスが未指定、または移転の実行承認が無い間は NFT を動かさない。
function resolveReturnDestination(serverConfig, clientDestination) {
  if (clientDestination !== undefined && clientDestination !== null) throw new Error('client_destination');
  const address = serverConfig && serverConfig.officialPassReturnAddress;
  if (typeof address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(address)) {
    return { transfer: false, reason: 'address_unset' };
  }
  if (serverConfig.transferApproved !== true) {
    return { transfer: false, reason: 'transfer_not_approved', address: address.toLowerCase() };
  }
  return { transfer: false, reason: 'execution_not_enabled', address: address.toLowerCase() };
}

// 再認証、署名、二重処理、残るパス、資産保全を見る。NFT は動かさない。
// HEXA の紐付け解除は移転完了にしない。
function reviewPassReturn(input) {
  const request = input || {};
  if (request.clientDestination !== undefined && request.clientDestination !== null) throw new Error('client_destination');
  const kept = { transfer: false, assetsPreserved: true, creditPreserved: true, historyPreserved: true, unlinkCompletesTransfer: false };
  if (request.reauthenticated !== true) return { ...kept, reason: 'reauth_required' };
  if (request.signed !== true) return { ...kept, reason: 'signature_required' };
  if (request.consumed === true) return { ...kept, reason: 'already_consumed' };
  const destination = resolveReturnDestination(request.serverConfig, undefined);
  const eligibility = passAfterReturn(request.otherHolding);
  if (request.custody === 'hexa') {
    return { ...kept, reason: 'hexa_withdrawal_unavailable', destination, eligibility };
  }
  return { ...kept, reason: destination.reason, address: destination.address, eligibility };
}

module.exports = { DECIDED_RETURN_ADDRESS, decidedReturnConfig, resolveReturnDestination, reviewPassReturn };
