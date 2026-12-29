'use strict';
// Runs the unmodified backend/server.js against the loopback emulators only.
// No real credential is read: the parent passes a fixed environment, and the key below is thrown away.
const net=require('node:net'), http=require('node:http'), crypto=require('node:crypto');
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8171'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('loopback_emulators_required');
// 2026-12-21 founder: "冷蔵庫くんを 3444 につないで良い（既存 Emu と同じ）". Only then the Gemini key is allowed, and the only outside host is Gemini.
const REIZO=process.env.REIZO_LINK==='gemini';
for(const name of ['STRIPE_SECRET_KEY','OPERATOR_PRIVATE_KEY','EMUER_V2_AUTHORIZER_PRIVATE_KEY','NOTION_TOKEN','GOOGLE_APPLICATION_CREDENTIALS','GEMINI_API_KEY','LINE_CHANNEL_SECRET'])
  if(process.env[name]&&!(REIZO&&name==='GEMINI_API_KEY'))throw Error('secret_not_allowed:'+name);
const local=h=>!h||h==='localhost'||h==='127.0.0.1'||h==='::1'||REIZO&&h==='generativelanguage.googleapis.com';
const connect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){
  const first=Array.isArray(args[0])?args[0][0]:args[0];
  const host=first&&typeof first==='object'?(first.path?'':first.host):typeof first==='number'?(typeof args[1]==='string'?args[1]:''):'';
  if(!local(host)){const s=this;process.nextTick(()=>s.destroy(Object.assign(Error('TEST_NETWORK_CLOSED'),{code:'ECONNREFUSED'})));return this;}
  return connect.apply(this,args);
};
// server.js listens on every interface in production. Keep the test copy on this computer.
const listen=http.Server.prototype.listen;
http.Server.prototype.listen=function(port,...rest){return listen.call(this,port,'127.0.0.1',...rest.filter(x=>typeof x==='function'));};
// Scheduled batches (airdrop, ranking, ledger checks) must not start here.
const cron=require.resolve('node-cron',{paths:[require('node:path').resolve(__dirname,'../../../backend')]});
require.cache[cron]={id:cron,filename:cron,loaded:true,exports:{schedule:()=>({start(){},stop(){}}),validate:()=>true}};
const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
process.env.FIREBASE_SERVICE_ACCOUNT=JSON.stringify({type:'service_account',project_id:'demo-schoolpark-phase02',private_key_id:'test',
  private_key:privateKey,client_email:'test@demo-schoolpark-phase02.iam.gserviceaccount.com'});
process.on('unhandledRejection',e=>console.error('rejection',e&&e.message));
if(process.env.LIVE_SALE_TEST==='1')require('./live-sale.cjs');
// 入口が起動できないとき（check-pass-only.cjs の PART=fail）。live.cjs を、呼ぶと失敗するものに替える
if(process.env.LIVE_FAIL_TEST==='1'){const live=require.resolve('../live.cjs');require.cache[live]={id:live,filename:live,loaded:true,exports:{createLive(){throw Error('LIVE_FAIL_TEST');}}};}
// LINE の代わり（check-pass-only.cjs の PART=door）。外へは出ず、合図のコードをそのまま LINE の番号として返す
if(process.env.LIVE_LINE_TEST==='1'){process.env.LINE_CHANNEL_SECRET='fixture';const real=globalThis.fetch;globalThis.fetch=(u,o)=>{const m=/^https:\/\/api\.line\.me\/oauth2\/v2\.1\/(token|verify)$/.exec(String(u));if(!m)return real(u,o);const q=new URLSearchParams(o.body);return Promise.resolve(Response.json(m[1]==='token'?{id_token:q.get('code')}:{sub:q.get('id_token'),name:'LINEの人'}));};}
process.on('disconnect',()=>process.exit(0));
require('../../../backend/server.js');
