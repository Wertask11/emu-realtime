'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {Wallet}=require('ethers');
const {createEmulatorPreview}=require('./emulator-preview.cjs');
const {getApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
async function run(){
  const server=createEmulatorPreview();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let cookie='';
  async function api(route,body){
    return new Promise((resolve,reject)=>{
      const request=require('node:http').request({
        hostname:'127.0.0.1',port:server.address().port,path:'/api/setup/'+route,
        method:body===undefined?'GET':'POST',
        headers:{Host:'localhost:3036',Origin:'http://localhost:3036','Content-Type':'application/json',Cookie:cookie},
      },response=>{
        const cookies=response.headers['set-cookie']||[];
        if(cookies.length)cookie=cookies.map(c=>c.split(';')[0]).join('; ');
        let data='';response.on('data',chunk=>data+=chunk);
        response.on('end',()=>resolve({status:response.statusCode,data:JSON.parse(data)}));
      });
      request.on('error',reject);
      request.end(body===undefined?undefined:JSON.stringify(body));
    });
  }
  try{
    assert.equal((await api('signup',{email:randomUUID()+'@example.invalid',password:randomUUID()})).status,200);
    const addresses=[];
    for(let i=0;i<2;i++){
      const wallet=Wallet.createRandom();addresses.push(wallet.address.toLowerCase());
      const {data}=await api('wallet-options',{address:wallet.address});
      const signed={ticket:data.ticket,signature:await wallet.signMessage(data.message)};
      assert.equal((await api('wallet-finish',signed)).status,200);
      assert.equal((await api('wallet-finish',signed)).status,403);
    }
    assert.equal((await api('payment-source',{address:Wallet.createRandom().address})).status,403);
    assert.equal((await api('payment-source',{address:addresses[1]})).status,200);
    const me=(await api('me')).data;
    assert.equal(me.wallet.addresses.length,2);
    assert.equal(me.paymentSource,addresses[1]);
    const wallet=Wallet.createRandom();
    const {data}=await api('wallet-options',{address:wallet.address});
    assert.equal((await api('wallet-finish',{ticket:data.ticket,signature:await Wallet.createRandom().signMessage(data.message)})).status,403);
    console.log('PASS real EIP-191 test signatures over HTTP: two wallets, replay and wrong signer rejection, linked payment source only, owner readback. Emulator only.');
  }finally{
    await new Promise(resolve=>server.close(resolve));
    const app=getApp('phase02-local');await getFirestore(app).terminate();await deleteApp(app);
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
