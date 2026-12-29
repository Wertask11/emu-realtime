'use strict';
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {getApp,deleteApp} = require('firebase-admin/app');
const {getFirestore} = require('firebase-admin/firestore');
const {getAuth} = require('firebase-admin/auth');
const {Wallet,utils} = require('ethers');
const {createEmulatorPreview} = require('./emulator-preview.cjs');

(async()=>{
  const server=createEmulatorPreview();
  const app=getApp('phase02-local'), db=getFirestore(app);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://localhost:3036', base='http://127.0.0.1:'+server.address().port;
  let cookie='';
  async function call(path,body) {
    const headers={host:'localhost:3036',origin,'content-type':'application/json',cookie};
    return new Promise((resolve,reject)=>{
      const request=require('node:http').request(base+path,{method:body?'POST':'GET',headers},res=>{
        const cookies=res.headers['set-cookie'];
        if(cookies) cookie=cookies.map(c=>c.split(';')[0]).join('; ');
        const chunks=[];
        res.on('data',c=>chunks.push(c));
        res.on('end',()=>{try {resolve({status:res.statusCode,body:JSON.parse(Buffer.concat(chunks))});}
          catch {reject(Error(path+' returned HTTP '+res.statusCode));}});
      });
      request.on('error',reject);
      request.end(body&&JSON.stringify(body));
    });
  }
  const shop='/api/phase02/shop/', productId='test-'+randomUUID();
  try {
    assert.equal((await call(shop+'orders')).status,401);
    await db.collection('mitemiru_products').doc(productId).create({
      name:'隔離検証商品',status:'live',prices:{EMUER:1,JPYC:15,JPY:150},stock:4,sold:0,reserved:0,
      phase02TestCardGoods:true,cashAtVenue:true,fulfillmentMode:'pickup',fulfillment:'検証',cancelPolicy:'検証'
    });
    const email=randomUUID()+'@example.invalid';
    assert.equal((await call('/api/setup/signup',{email,password:randomUUID()})).status,200);
    const products=await call(shop+'products');
    assert.ok(products.body.products.some(p=>p.id===productId));
    const input={method:'jpy_cash',productId,amount:1,requestId:randomUUID()};
    const cash=await call(shop+'orders',input);
    assert.equal(cash.body.order.amount,150);
    assert.equal(cash.body.order.status,'pending_payment');
    assert.equal((await call(shop+'orders',input)).body.order.id,cash.body.order.id);
    assert.equal((await call(shop+'orders')).body.orders[0].id,cash.body.order.id);
    assert.equal((await call(shop+'orders',{method:'jpyc',productId,requestId:randomUUID()})).status,400);
    assert.equal((await call(shop+'orders',{method:'jpy_card',productId})).status,409);
    const wallet=Wallet.createRandom(), address=wallet.address.toLowerCase();
    const nonce=await call('/api/setup/wallet-options',{address});
    assert.equal((await call('/api/setup/wallet-finish',{ticket:nonce.body.ticket,signature:await wallet.signMessage(nonce.body.message)})).status,200);
    assert.equal((await call('/api/setup/payment-source',{address})).status,200);
    const jpyc=await call(shop+'orders',{method:'jpyc',productId,requestId:randomUUID()});
    assert.equal(jpyc.body.order.status,'pending_payment');
    assert.equal(jpyc.body.order.amount,15);
    assert.equal((await call(shop+'orders/'+jpyc.body.order.id+'/confirm',{txHash:'not-a-hash'})).status,400);
    const missingJpyc=await call(shop+'orders/'+jpyc.body.order.id+'/confirm',{txHash:'0x'+'ab'.repeat(32)});
    assert.ok([409,503].includes(missingJpyc.status));
    assert.equal((await call(shop+'orders')).body.orders.find(o=>o.id===jpyc.body.order.id).status,'pending_payment');
    const {uid}=await getAuth(app).getUserByEmail(email);
    await db.collection('entitlements').doc(uid).set({plan:'pro',source:'isolated-test'});
    const rewardId=utils.id(randomUUID());
    await db.collection('emuer_v2_rewards').doc(rewardId).create({uid,recipient:address,claimId:rewardId,
      amountWei:utils.parseEther('2').toString(),status:'pending',createdAt:new Date()});
    const emuerInput={method:'emuer_ledger',productId,requestId:randomUUID()};
    const emuer=await call(shop+'orders',emuerInput);
    assert.equal(emuer.body.order?.status,'paid',emuer.body.error);
    assert.equal((await call(shop+'orders',emuerInput)).body.order.id,emuer.body.order.id);
    assert.equal((await db.collection('emuer_v2_rewards').doc(rewardId).get()).get('spentOrderId'),emuer.body.order.id);
    assert.equal((await call(shop+'orders')).body.orders.length,3);
    assert.equal((await call(shop+'orders/'+cash.body.order.id+'/cancel',{})).status,200);
    assert.equal((await call(shop+'orders')).body.orders.find(o=>o.id===cash.body.order.id).status,'cancelled');
    assert.equal((await call('/api/phase02/city/session')).status,403);
    await call('/api/setup/logout',{});
    assert.equal((await call(shop+'orders')).status,401);
    console.log('PASS native Firestore shop: authenticated catalog, server-priced JPY reservation, history, reservation cancel, linked JPYC reservation, EMUER debit and retry, unchanged City denial, card checkout only with an explicit test key.');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    await db.terminate();
    await deleteApp(app);
  }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
