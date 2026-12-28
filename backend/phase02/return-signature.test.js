'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const ethers = require('ethers');
const { returnSignature } = require('./return-signature');
const { createWalletSignatureVerifier } = require('../wallet-signature');

test('return review proof binds owner and NFT, expires, rejects replay and lost ownership', async () => {
  const wallet = ethers.Wallet.createRandom();
  const rows = new Map();
  let now = 1000, owned = true;
  const state = {
    create:async (kind,key,value)=>rows.set(key,value),
    consume:async (kind,key)=>{const value=rows.get(key);rows.delete(key);return value;},
  };
  const service = returnSignature({state, now:()=>now, origin:'https://preview.example.test',
    verify:createWalletSignatureVerifier({ethers}), owns:async()=>owned});
  const subject = {uid:'fixture',passportId:'SP-FIXTURE'};
  const asset = {chainId:137,address:wallet.address,contract:ethers.Wallet.createRandom().address,tokenId:'1'};
  const first = await service.begin(subject,asset);
  const signature = await wallet.signMessage(first.message);
  assert.equal((await service.finish(subject,first.ticket,signature)).status,'signed_review_pending');
  await assert.rejects(service.finish(subject,first.ticket,signature));
  const wrong = await service.begin(subject,asset);
  await assert.rejects(service.finish({...subject,uid:'other'},wrong.ticket,await wallet.signMessage(wrong.message)));
  const expired = await service.begin(subject,asset);
  now = expired.expires;
  await assert.rejects(service.finish(subject,expired.ticket,await wallet.signMessage(expired.message)));
  const lost = await service.begin(subject,asset);
  owned=false;
  await assert.rejects(service.finish(subject,lost.ticket,await wallet.signMessage(lost.message)));
});
