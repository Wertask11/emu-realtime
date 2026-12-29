'use strict';
const {fork} = require('node:child_process');
const {randomBytes} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const scope = '/staging';
const documents = new Map([['/', '/setup.html'], ['/app.css','/app.css'], ['/fonts.css','/fonts.css'],
  ['/js/setup.js','/js/setup.js'], ['/webauthn.js','/webauthn.js']]);

// Isolate Admin SDK emulator variables and cookies from live read-only authentication.
function stagingPreview(port = 3443, publicOrigin = '') {
  const origin = /^https:\/\/[a-z0-9-]+\.(?:trycloudflare\.com|(?:app\.)?lhr\.life)$/.test(publicOrigin) ? publicOrigin : `https://localhost:${port}`;   // 確認専用の公開入口だけ別のアドレス
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'schoolpark-staging-'));
  const socketPath = path.join(dir,'preview.sock');
  const worker = fork(__filename,[socketPath],{env:{
    NODE_PATH:path.resolve(__dirname,'../../backend/node_modules'),
    FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8171',
    PREVIEW_STRIPE_TEST_KEY_FILE:process.env.PREVIEW_STRIPE_TEST_KEY_FILE || '',PREVIEW_STRIPE_TEST_PORT:process.env.PREVIEW_STRIPE_TEST_PORT || '',
    PREVIEW_STBLPAY_KEY_FILE:process.env.PREVIEW_STBLPAY_KEY_FILE || '',PREVIEW_STBLPAY_PORT:process.env.PREVIEW_STBLPAY_PORT || '',
    GCLOUD_PROJECT:'demo-schoolpark-phase02',PHASE02_SETUP_ORIGIN:origin,PHASE02_RESTORE_SALES:process.env.PHASE02_RESTORE_SALES||'',PHASE02_RESTORE_LOG:process.env.PHASE02_RESTORE_LOG||'',PREVIEW_PASS2_HAND:process.env.PREVIEW_PASS2_HAND||'',PREVIEW_PASS2_HAND_AUTO:process.env.PREVIEW_PASS2_HAND_AUTO||''
  },stdio:['ignore','ignore','ignore','ipc']});
  const waiting=new Map();
  const ready=new Promise(resolve=>{
    worker.on('message',value=>{if(value==='ready')resolve(true);else waiting.get(value?.kept||value?.questDone)?.(value);});
    worker.once('exit',()=>resolve(false));
    worker.once('error',()=>resolve(false));
  });
  worker.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
  // Hand a verified LINE / Google account to the worker over IPC. A browser can never reach this.
  async function prove(proof) {
    if(!await ready || !worker.connected) throw Error('STAGING_UNAVAILABLE');
    const code=randomBytes(32).toString('base64url');
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{waiting.delete(code);reject(Error('STAGING_UNAVAILABLE'));},5000);
      waiting.set(code,()=>{clearTimeout(timer);waiting.delete(code);resolve();});
      worker.send({proof,code});
    });
    return code;
  }
  // Resident requests of an existing member, in the emulator only. The SchoolPark ID comes from the 3443 session, never from the browser.
  // 今の Emu の本と知恵カード（読むだけの写し）。変わったときだけ渡す
  let given=null;
  async function mirror(library) { if(!await ready || !worker.connected) throw Error('STAGING_UNAVAILABLE'); if(given&&given.posts===library.posts&&given.wisdom===library.wisdom) return; given=library; worker.send({library}); }
  async function quest(spid,body,who=null,op='quest',v='') {
    if(!await ready || !worker.connected) throw Error('STAGING_UNAVAILABLE');
    const code=randomBytes(16).toString('base64url');
    const reply=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{waiting.delete(code);reject(Error('STAGING_UNAVAILABLE'));},8000);
      waiting.set(code,v=>{clearTimeout(timer);waiting.delete(code);resolve(v);});
      worker.send({quest:{spid:String(spid),body,op:String(op),v:String(v||'').slice(0,40),who:who&&{uid:String(who.uid||''),owner:who.owner===true,name:typeof who.name==='string'?who.name.slice(0,40):null,addresses:(who.addresses||[]).filter(a=>typeof a==='string').slice(0,10)}},code});
    });
    if(reply.error) throw Object.assign(Error(reply.error),{status:reply.status});
    return {state:reply.state};
  }
  async function serve(req,res) {
    const raw = req.url.slice(scope.length);
    const tail = raw === '/?billing=mitemiru' ? '/' : raw;
    const api = /^\/api\/(setup\/[a-z-]+|phase02\/(pay\/history|shop\/(orders|products|orders\/[a-f0-9]{40}\/(confirm|cancel))))$/.test(tail);
    const asset=/^\/fonts\/[a-z0-9-]+\.woff2$/.test(tail) || tail==='/assets/ehon/paper-grain.webp';
    const target = documents.get(tail) || ((api || asset) && tail);
    if (!target || !['GET','POST'].includes(req.method)) {res.writeHead(404);return res.end();}
    if (req.headers.host !== new URL(origin).host) {
      if(req.method==='GET' && tail==='/'){res.writeHead(303,{Location:origin+scope+'/'});return res.end();}
      res.writeHead(403);return res.end();
    }
    if(req.method==='POST' && (!api || req.headers.origin!==origin)){res.writeHead(403);return res.end();}
    if (!await ready || !worker.connected) {res.writeHead(503);return res.end();}
    const cookie=String(req.headers.cookie||'').split(/; */).filter(c=>/^sp_(session|challenge)=/.test(c)).join('; ');
    const headers={host:'localhost:3036',cookie};
    if(req.method==='POST'){headers.origin=origin;headers['content-type']='application/json';}
    const call=http.request({socketPath,path:target,method:req.method,headers,timeout:15000},up=>{
      const outgoing={'cache-control':'no-store','content-type':up.headers['content-type']||'text/plain','x-content-type-options':'nosniff'};
      if(up.headers['content-security-policy'])outgoing['content-security-policy']=up.headers['content-security-policy'];
      if(up.headers['set-cookie'])outgoing['set-cookie']=up.headers['set-cookie'].filter(c=>/^sp_(session|challenge)=/.test(c))
        .map(c=>c.replace('Path=/;', 'Path=/staging/; Secure;'));
      res.writeHead(up.statusCode,outgoing);
      up.pipe(res);
    });
    call.on('timeout',()=>call.destroy());
    call.on('error',()=>{if(!res.headersSent)res.writeHead(503);res.end();});
    req.pipe(call);
  }
  // 新しく発行した人の City 入場: 券の受け取りと、パスの保有の確かめ直し（テスト用の網）
  async function city(op,data) {
    if(!await ready || !worker.connected) throw Error('STAGING_UNAVAILABLE');
    const code=randomBytes(16).toString('base64url');
    const reply=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{waiting.delete(code);reject(Error('STAGING_UNAVAILABLE'));},8000);
      waiting.set(code,v=>{clearTimeout(timer);waiting.delete(code);resolve(v);});
      worker.send({city:{op:String(op),release:/^0x[0-9a-fA-F]{40}$/.test(data.release||'')?data.release:'',restore:/^0x[0-9a-fA-F]{40}$/.test(data.restore||'')?data.restore:'',by:String(data.by||'').slice(0,30),ticket:typeof data.ticket==='string'?data.ticket.slice(0,64):'',spid:typeof data.spid==='string'?data.spid:'',uid:typeof data.uid==='string'?data.uid.slice(0,128):'',send:/^[a-f0-9]{40}$/.test(data.send||'')?data.send:'',delay:data.delay||null},code});
    });
    if(reply.error) throw Object.assign(Error(reply.error),{status:reply.status});
    return reply.state;
  }
  return Object.assign(serve,{prove,quest,city,mirror});
}
if(require.main===module){
  const ethers=require('ethers');
  const kept=new Map(), proofs={take(code){const p=kept.get(code);kept.delete(code);return p && p.expires>Date.now()?p:null;}};
  let questDb=null,library=null;
  process.on('message',m=>{if(m?.library) library=m.library;});
  process.on('message',async({quest,code}={})=>{
    if(!quest) return;
    try {
      if(!/^SP-[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(quest.spid)) throw Object.assign(Error('invalid_passport'),{status:400});
      if(!questDb){const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');questDb=getFirestore(initializeApp({projectId:'demo-schoolpark-phase02'},'member-quests'));}
      const state=await require('./city-actions.cjs').run(questDb,quest.op||'quest',{...(quest.who||{}),spid:quest.spid},quest.body||null,{mirror:library,v:quest.v});
      process.send({questDone:code,state});
    } catch(error) { process.send({questDone:code,error:error.message,status:error.status||409}); }
  });
  process.on('message',({proof,code}={})=>{
    for(const [k,v] of kept) if(v.expires<=Date.now()) kept.delete(k);
    if(proof && kept.size<500) {kept.set(code,{...proof,expires:Date.now()+120000});process.send({kept:code});}
  });
  const provider=new ethers.providers.JsonRpcProvider({url:'https://polygon-bor-rpc.publicnode.com',timeout:12000});
  // 第二弾の購入: この隔離環境では、パスの保有はテスト用の網（sale-chain.cjs）で確かめる。本物の Polygon の保有は使わない
  require('./sale-chain.cjs').startSaleChain({ethers,items:require('./pass2-items.json').items,hand:process.env.PREVIEW_PASS2_HAND==='1'}).catch(e=>{console.error('sale chain:',e.message);return null;}).then(sale=>{
    const chain=sale&&require('../../backend/phase02/chain-reader').chainReader(ethers,sale.provider,sale.registry);
    const server=require('./emulator-preview.cjs').createEmulatorPreview({proofs,chain,sale,shelf:()=>library,readBalances:testBalances(require('./balances.cjs').balanceReader(ethers,provider))});
    if(process.env.PHASE02_RESTORE_SALES==='1') server.setup.restoreSales().then(n=>'restored '+n,e=>'restore failed: '+e.message).then(t=>{if(process.env.PHASE02_RESTORE_LOG)require('node:fs').appendFileSync(process.env.PHASE02_RESTORE_LOG,new Date().toISOString()+' '+t+'\n');});
    // 隔離環境で買った JPYC・公式パスは「テスト用の網」にあるので、そちらから読む（EMUER は本物の Polygon のまま）。読めないものは null のまま
    function testBalances(polygon){if(!sale)return polygon;return async addresses=>{
      const real=await Promise.race([polygon(addresses).catch(()=>null),new Promise(r=>setTimeout(r,5000,null))])   /* 本物の Polygon が遅いときは EMUER だけ「取得できません」にする */,T=sale._test,out=[];
      for(const address of addresses){
        out.push(...((real&&real.balances)||[]).filter(r=>r.address===address&&r.name==='EMUER'));
        if(!real) out.push({address,name:'EMUER',amount:null});
        try{out.push({address,name:'JPYC',amount:ethers.utils.formatUnits(await T.jpyc.balanceOf(address),18)});}catch{out.push({address,name:'JPYC',amount:null});}
        for(const a of sale.registry.assets){try{const n=(await T.pass.balanceOf(address,a.tokenId)).toNumber();if(n)out.push({address,name:a.name,amount:String(n)});}catch{out.push({address,name:a.name,amount:null});}}
      }
      return {block:real&&real.block,balances:out,testNetwork:true};
    };}
    process.on('message',async({city,code}={})=>{
      if(!city) return;
      try {
        if(city.op==='redeem') return process.send({questDone:code,state:server.setup.redeemCityTicket(city.ticket)});
        if(city.op==='profile'&&/^SP-[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(city.spid)&&city.uid) return process.send({questDone:code,state:await server.setup.profileOf(city.spid,city.uid)});
        if(city.op==='pass'&&/^SP-[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(city.spid)) return process.send({questDone:code,state:await server.setup.passOf(city.spid)});
        if(city.op==='pass-orders') return process.send({questDone:code,state:await server.setup.passOrders(city.send,city.delay)});   // 運営かどうかは 3443 が確かめる
        if(city.op==='pass-holders') return process.send({questDone:code,state:await server.setup.passHolders(city)});
        throw Object.assign(Error('bad_city_op'),{status:400});
      } catch(e) { process.send({questDone:code,error:e.message,status:e.status||409}); }
    });
    server.listen(process.argv[2],()=>process.send('ready'));
  });
  process.on('disconnect',()=>process.exit(0));
}
module.exports={stagingPreview};
