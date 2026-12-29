'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {ownerWallets} = require('./owner-wallets');
const a = '0x'+'ab'.repeat(20), b = '0x'+'cd'.repeat(20);
function links(reverse) {
  return { readIdentity: async spid => ({ spid,status:'active', addresses:['display-only'],
    links:[a,b,a].map(subject=>({kind:'wallet',subject})) }),findByAddress:reverse };
}
test('本人へ逆引きできる複数リンクだけ返し重複をまとめる',async()=>{
  assert.deepEqual((await ownerWallets(links(async()=> 'P'),'P')).addresses,[a,b]);
});
test('別人・逆引き不能のアドレスがあれば照合不能',async()=>{
  for(const result of ['other',null]) await assert.rejects(ownerWallets(links(async()=> result),'P'),/unverified/);
});
