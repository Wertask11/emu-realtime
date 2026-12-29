'use strict';
/* はじめての人が、入口から City に入るまでに、Vercel と Render からそれぞれ何 MB 送るかを数える（2026-12-29 創業者）。
   本物の backend/server.js の前に、Vercel と同じ順番で返す代わり（vercel-front.cjs）を置く。つなぐのは この PC の試験用データベースだけ。外へは出ない。
   先に: node tools/phase02/static-files.cjs .     使い方: node tools/phase02/measure-first-visit.cjs [pc|mobile] [写真の置き場所] */
const fs=require('node:fs'),path=require('node:path'),{fork}=require('node:child_process');
const mobile=process.argv[2]==='mobile',out=process.argv[3],root=path.resolve(__dirname,'../..'),port=mobile?3486:3485,backend=port+100,origin='http://localhost:'+port,PROJECT='demo-schoolpark-phase02';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8171';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const {chromium}=require('playwright-core'),{initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const db=getFirestore(initializeApp({projectId:PROJECT},'measure')),MB=b=>(b/1e6).toFixed(2)+'MB';let server,browser,err='',made;
(async()=>{try{
  server=fork(path.join(root,'tools/phase02/emu-test/backend.cjs'),[],{cwd:path.join(root,'backend'),env:{PATH:process.env.PATH,HOME:'/nonexistent',NODE_ENV:'test',APP_ENV:'staging',FIREBASE_PROJECT_ID:PROJECT,GCLOUD_PROJECT:PROJECT,PORT:String(backend),SCHOOLPARK_ENTRY_ORIGIN:origin,FIRESTORE_EMULATOR_HOST:'127.0.0.1:8171',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'},stdio:['ignore','ignore','pipe','ipc']});
  server.stderr.on('data',d=>{err+=d;});for(let i=0;i<120;i++){try{await fetch('http://127.0.0.1:'+backend+'/healthz-none');break;}catch{await wait(250);}}
  const f=await require('./vercel-front.cjs').front({root,port,backend});
  browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile});let page=await ctx.newPage();page.setDefaultTimeout(30000);
  const key=async p=>{const c=await ctx.newCDPSession(p);await c.send('WebAuthn.enable');await c.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,hasPrf:true}});};await key(page);
  const bad=[];page.on('response',r=>{if(r.status()===404)bad.push(r.url().slice(origin.length));});
  let from=0;const step=(name,n=6)=>{const s=f.sum(from);from=f.log.length;console.log('\n■ '+name);for(const k of ['vercel','render','render-direct','none'])if(s[k]){console.log('  '+k+' '+MB(s[k].bytes)+'（'+s[k].count+' 回）');Object.entries(s[k].paths).sort((a,b)=>b[1]-a[1]).slice(0,n).forEach(([p,b])=>console.log('     '+MB(b)+' '+p));}return s;};
  const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,x+'.jpg'),type:'jpeg',quality:75});}};
  const on=s=>page.waitForFunction(s=>(document.body.getAttribute('data-screen')||'').startsWith(s),s);
  const city=async()=>{await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:120000});await wait(1500);};
  const post=(p,b)=>page.evaluate(async([p,b])=>{const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})});return {status:r.status,...await r.json().catch(()=>({}))};},[p,b]);
  await page.goto(origin+'/entry/');await wait(5000);await page.mouse.click(200,300);await wait(3000);await shot('1_entry');step('入口（ロゴ・はじめの画面）');
  for(const h of ['02','06/default']){await page.evaluate(h=>SP.goto(h),h).catch(()=>{});await wait(2500);}await shot('2_pass');step('はじめの選ぶ画面・第二弾の公式パスの画面');
  await page.evaluate(()=>SP.goto('32/form'));await on('32/form');await page.locator('#ppName').fill('はかる');await page.locator('#ppGo').click();await on('32/issued');await wait(2500);await shot('3_issued');step('パスポートの発行');
  const me=await page.evaluate(()=>fetch('/staging/api/setup/me').then(r=>r.json()));made=me.innerWallet;await db.collection('paid_users').doc(made).set({address:made,test:true});
  const tk=(await post('/staging/api/setup/city-ticket')).ticket,en=await post('/api/phase02/city/enter-new',{ticket:tk});if(en.status!==200)throw Error('enter '+JSON.stringify(en));
  await page.goto(origin+'/city');await city();await shot('4_city');step('City に入るまで',10);
  const upto=f.sum(0);
  await page.mouse.click(mobile?195:683,300);await page.evaluate(()=>window.SPCitySound&&['door','page','step.s','rainstart'].forEach((k,i)=>setTimeout(()=>SPCitySound.play(k),2500+i*700)));await wait(30000);
  const snd=await page.evaluate(()=>window.SPCitySound&&SPCitySound.state());console.log('  効果音',JSON.stringify(snd));await shot('5_play');step('City で 30 秒（BGM・効果音）');
  const all=f.sum(0),tot=o=>['vercel','render','render-direct'].map(k=>k+' '+MB((o[k]||{bytes:0}).bytes)).join(' / ');
  console.log('\n★ 入口から City に入るまで: '+tot(upto)+'\n★ City で音が鳴るところまで: '+tot(all));
  await page.close();page=await ctx.newPage();await key(page);from=f.log.length;const t=Date.now();
  await page.goto(origin+'/entry/');await wait(4000);await page.goto(origin+'/city');await city();await page.mouse.click(mobile?195:683,300);await wait(12000);const s=step('2 回目（入口 → City → 音）',8);console.log('\n★ 2 回目: '+tot(s));
  console.log('404: '+JSON.stringify([...new Set(bad)]));const sent=[...f.log.slice(from)].filter(l=>l.from==='vercel'&&l.bytes>200000);console.log(sent.length?'NG 2 回目に大きいファイルを送り直した '+JSON.stringify(sent.map(l=>[l.path,l.status,l.bytes])):'OK 2 回目に 0.2MB を超えるファイルは送っていない');
  console.log((all.render?.bytes||0)<2e6&&!sent.length&&snd&&snd.run?'PASS measure':'NG measure');if((all.render?.bytes||0)>=2e6||sent.length||!snd?.run)process.exitCode=1;
}catch(x){console.log('NG '+String(x.stack||x).slice(0,900)+'\n'+err.slice(-600));process.exitCode=1;}
finally{if(made)await db.collection('paid_users').doc(made).delete().catch(()=>{});if(browser)await browser.close();try{server.disconnect();}catch{}process.exit(process.exitCode||0);}
})();
