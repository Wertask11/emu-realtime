'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {getApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {createEmulatorPreview}=require('./emulator-preview.cjs');
const {tutorialStore}=require('../../backend/phase02/tutorial');
const {applications}=require('../../backend/phase02/applications');
async function run(){
  createEmulatorPreview();
  const app=getApp('phase02-local'),db=getFirestore(app);
  try{
    const spid='SP-'+randomUUID().toUpperCase();
    let now=4000000;
    const req=applications(db,{now:()=>now,migrationStart:now});
    const buy=await Promise.all([1,2,3].map(()=>req.intent(spid,'purchase','second')));
    assert.equal(new Set(buy.map(r=>r.id)).size,1);
    assert.equal(buy[0].status,'sale_pending');
    await assert.rejects(req.intent(spid,'purchase','unknown'));
    await assert.rejects(req.cancelPurchase(spid+'OTHER','second',buy[0].id));
    await Promise.all([1,2,3].map(()=>req.cancelPurchase(spid,'second',buy[0].id)));
    const renewed=await req.intent(spid,'purchase','second');
    assert.notEqual(renewed.id,buy[0].id);
    await assert.rejects(req.cancelPurchase(spid,'second',buy[0].id));
    const events=await db.collection('phase02_requests').doc(spid).collection('events').get();
    assert.equal(events.size,3);
    assert.equal((await req.read(spid))[0].id,renewed.id);
    assert.equal((await req.intent(spid,'return')).status,'terms_pending');
    assert.equal((await req.intent(spid,'migration')).status,'awaiting_reconciliation');
    now+=30*86400000;
    assert.equal((await req.intent(spid+'B','migration')).status,'individual_review');
    await Promise.all([req.startKyc(spid),req.startKyc(spid)]);
    const row=(await db.collection('phase02_requests').doc(spid).collection('items').doc('kyc').get()).data();
    const verify={verify:async r=>r}; // synthetic issuer, not a remote eKYC proof
    const proof={spid,ref:row.ref,revision:1,status:'verified',expiresAt:now+5000};
    assert.equal(await req.receive(verify,{...proof,ref:'wrong-subject'}),false);
    assert.equal(await req.receive(verify,proof),true);
    assert.equal(await req.receive(verify,proof),false);
    assert.equal((await req.currentKyc(spid)).status,'verified');
    now+=5001; assert.equal((await req.currentKyc(spid)).status,'revoked');
    const store=tutorialStore(db), event={action:'progress',step:2,requestId:randomUUID()};
    assert.deepEqual(await store.read(spid),{firstVisit:true,step:1});
    assert.ok(await store.save(spid,event));assert.ok(await store.save(spid,event));
    assert.equal(await store.save(spid,{...event,step:8}),false);
    assert.ok(await store.save(spid,{...event,requestId:randomUUID(),action:'skip'}));
    assert.equal(await store.save(spid,{...event,requestId:randomUUID()}),false);
    console.log('PASS Firestore transactions: concurrent purchase intents, unknown series, held return, 30-day boundary, KYC wrong subject / verified / replay / expired (synthetic issuer), tutorial resume / repeat / skip / late progress.');
  }finally{await db.terminate();await deleteApp(app);}
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
