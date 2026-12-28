// Runs only against the isolated demo project. Creates disposable test users.
'use strict';
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { createEmulatorPreview } = require('./emulator-preview.cjs');
const { getApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { createIdentity } = require('../../backend/identity');

async function run() {
  const server = createEmulatorPreview();
  const app = getApp('phase02-local');
  const db = getFirestore(app), identity = createIdentity({ db });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  try {
    const uidSet = [];
    for (let i=0;i<2;i++) {
      const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({email:randomUUID()+'@example.invalid',password:randomUUID(),returnSecureToken:true}) });
      assert.equal(response.status,200);
      const { localId:uid, idToken:token } = await response.json();
      const { spid } = await identity.resolveForUid(uid,{signInProvider:'password'});
      const addr = '0x' + randomBytes(20).toString('hex');
      await identity.registerWalletLink(spid,addr,{source:'emulator-fixture'});
      uidSet.push({uid,spid,addr,token});
    }
    assert.notEqual(uidSet[0].spid,uidSet[1].spid);
    const request = (user,path) => fetch(url+path,{ headers:{Authorization:'Bearer '+user.token} });
    for (const user of uidSet) {
      for (let i=0;i<2;i++) {
        const response = await request(user,'/wallet/outside');
        assert.equal(response.status,200);
        assert.deepEqual((await response.json()).wallet,{passportId:user.spid, addresses:[user.addr]});
      }
      assert.equal((await request(user,'/city')).status,403);
      assert.equal((await request(user,'/wallet/outside?passportId='+uidSet[0].spid)).status,404);
    }
    await getAuth(app).updateUser(uidSet[0].uid,{disabled:true});
    assert.equal((await request(uidSet[0],'/wallet/outside')).status,403);
    console.log('PASS: Auth + Firestore emulators, two distinct SchoolPark IDs, repeat owner reads, subject isolation, City denial, disabled user denial.');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await db.terminate(); await deleteApp(app);
  }
}
run().catch(e=>{console.error(e.code || e.message);process.exitCode=1;});
