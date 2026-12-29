'use strict';
const { createPreview } = require('./preview.cjs');
const { createIdentity } = require('../../backend/identity');
const { sessionReader } = require('../../backend/phase02/session');
const { ownerWallets } = require('../../backend/phase02/owner-wallets');
const { loadOfficialEmbed } = require('./official-embed.cjs');

const projectId = 'demo-schoolpark-phase02';
function createEmulatorPreview({chain=null,readBalances=null,proofs=null,sale=null,shelf=null}={}) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8171') throw Error('loopback_emulators_required');
  const { initializeApp } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  const { getFirestore } = require('firebase-admin/firestore');
  const app = initializeApp({ projectId }, 'phase02-local');
  const identity = createIdentity({ db: getFirestore(app) });
  const currentSession = sessionReader({ identity, verifyToken: (token, revoked) => getAuth(app).verifyIdToken(token, revoked) });
  const requests=require('../../backend/phase02/applications').applications(getFirestore(app),{migrationStart:require('../../backend/phase02/founder-policy').MIGRATION_START});
  const setup = require('./setup-service.cjs').createSetup({auth:getAuth(app),db:getFirestore(app),identity,requests,chain,readBalances,proofs,sale,shelf,
    trial:require('./trial-pay.cjs').trialPay(getFirestore(app))});
  require('./pass2-shop.cjs').seedPass2(getFirestore(app)).catch(error=>console.error('pass2 shop:',error.message));
  const tutorial = require('../../backend/phase02/tutorial').tutorialStore(getFirestore(app));
  const server = createPreview({ shop:require('./emulator-shop.cjs').emulatorShop(getFirestore(app),identity,setup,sale), setup:setup.http, tutorialInfo:tutorial.read, developerRole:async uid=>(await getAuth(app).getUser(uid)).customClaims?.developer===true, saveTutorial:tutorial.save,
    orders:async(uid,spid)=>{
      const rows=await getFirestore(app).collection('mitemiru_orders').where('uid','==',uid).limit(200).get();
      return rows.docs.map(d=>d.data()).filter(o=>!o.passportId||o.passportId===spid)
        .sort((a,b)=>(b.createdAtMs||0)-(a.createdAtMs||0)).slice(0,50)
        .map(o=>({product:o.productName||'商品',status:o.status,method:o.method}));
    },
    integrationBuild: loadOfficialEmbed(),
    currentSession:async req => {
      if(req.headers.authorization) return currentSession(req);
      try {const s=await setup.session(req);return {uid:s.uid,passportId:s.spid,expiresAt:s.expires};}
      catch {return null;}
    }, currentPass: async id => chain ? chain.ownership(id,(await ownerWallets(identity,id)).addresses) : null, currentKyc: requests.currentKyc,
    ownerWallets: id => ownerWallets(identity, id) });
  server.setup = setup;   // 隔離環境の City の入口（staging-preview.cjs の IPC）が使う
  return server;
}
if (require.main === module) createEmulatorPreview().listen(3036,'127.0.0.1');
module.exports = { createEmulatorPreview };
