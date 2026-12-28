'use strict';
// Talking to a resident on the real City page, on the built-in graphics chip (not the NVIDIA one): the window, the request, the way to the writing window, speed.
// Needs the loopback emulators. A throwaway wallet logs in with a real signature; production is never contacted.
// NODE_PATH=<dir with playwright-core>:backend/node_modules node tools/phase02/check-city-talk.cjs [pc|mobile] [dir]
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ethers=require('ethers'),{randomInt}=require('node:crypto');
const mobile=process.argv[2]==='mobile',out=process.argv[3],dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=mobile?3479:3478,origin='https://localhost:'+port;
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join(''),spid='SP-'+[four(),four(),four(),four()].join('-');
let shots=0,n=0;const ok=x=>{n++;console.log('OK '+x);};
(async()=>{
 const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase(),tls={certFile:dir+'/preview-cert.pem',keyFile:dir+'/preview-key.pem'};
const EMU=Number(process.env.CHECK_EMU_PORT||3444),emu3444=require('./emu-test/gateway.cjs').emuTest({...tls,port:EMU,cityPort:port,reizo:false});assert.equal(await emu3444.ready,true);
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),
  staging:require('./staging-preview.cjs').stagingPreview(port),emuTest:emu3444,integrationBuild:require('./official-embed.cjs').loadPreviewEmbed(),readProfile:async()=>({name:'テスト',avatar:'',mode:'name'}),
  readExisting:async uid=>{if(uid!=='wallet:'+address)throw Error('EXISTING_PASSPORT_REQUIRED');return {passportId:spid,addresses:[address],assetWallets:[],providers:['連携ウォレット'],qualificationStatus:'verified',legacyRecord:true};}});
 const server=require('node:https').createServer({cert:fs.readFileSync(tls.certFile),key:fs.readFileSync(tls.keyFile)},handler);await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:process.env,args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio']});let page;
 try{
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:mobile?{width:390,height:844}:{width:1853,height:961},isMobile:mobile,hasTouch:mobile,httpCredentials:{username:'founder',password:'fixture',origin}});
  const bad=new Set(),failed=[];ctx.on('request',r=>{if(/emusch-2a111|onrender\.com|emu-for-schoolpark|schoolpark-emu/.test(r.url()+(r.postData()||'')))bad.add(r.url().slice(0,120));});
  ctx.on('response',r=>{if(r.status()>=500||r.status()===404&&new URL(r.url()).port===String(port))failed.push(r.status()+' '+r.url().slice(0,140));});
  page=await ctx.newPage();page.setDefaultTimeout(60000);page.on('dialog',d=>{console.log('DIALOG',d.message().slice(0,160));d.accept();});
  const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(++shots).padStart(2,'0')+'_'+x+'.jpg'),type:'jpeg',quality:80});}};
  page._shot=shot;await page.goto(origin+'/login');
  assert.equal(await page.evaluate(async()=>(await fetch('/api/phase02/emu/open',{method:'POST',headers:{'content-type':'application/json'},body:'{"screen":"home"}'})).status),401);ok('not logged in: the Emu cannot be opened');
  const post=(u,b)=>page.evaluate(async([u,b])=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return {s:r.status,j:await r.json()};},[u,b]);
  const c=(await post('/api/phase02/wallet/nonce',{address:wallet.address})).j;assert.equal((await post('/api/phase02/wallet/login',{address:wallet.address,nonce:c.nonce,signature:await wallet.signMessage(c.message)})).s,200);
  assert.equal((await post('/api/phase02/emu/open',{screen:'../admin',uid:'x'})).s,400);ok('unknown screen refused');
  const direct=await (await browser.newContext({ignoreHTTPSErrors:true})).newPage();assert.equal((await direct.goto('https://localhost:'+EMU+'/')).status(),403);ok('without the City ticket: refused');
  // 冷蔵庫くん: without the key it says "off" and the HUD answers from the usual questions (the same as the existing Emu when the AI is not reachable)
  const rz=await page.evaluate(async()=>{const a=await fetch('/api/phase02/city/reizo',{cache:'no-store'});const b=await fetch('/api/phase02/city/reizo',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message:'こんにちは',history:[{role:'user',text:'x'},{role:'bad',text:'y'}]})});return [a.status,await a.json(),b.status,await b.json()];});
  assert.deepEqual(rz,[200,{enabled:false},503,{category:'disabled'}]);assert.equal((await post('/api/phase02/city/reizo',{message:''})).s,400);ok('冷蔵庫くん: AI off without the key file, through the existing /api/reizo of server.js');
  await page.goto(origin+'/city');await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:180000});await page.waitForTimeout(3000);await shot('city');ok('City entered');

  // 住民と話す窓: 3D を隠さない・小さい・押せる。速さは、この PC の内蔵グラフィックで測る
  const city=()=>page.frames().find(f=>/\/city-app\//.test(f.url()));
  const fps=()=>page.evaluate(()=>new Promise(r=>{let n=0;const t=performance.now();(function k(){n++;performance.now()-t<4000?requestAnimationFrame(k):r(Math.round(n/4*10)/10);})();}));
  await page.waitForTimeout(3000);console.log('FPS auto',await fps(),await city().evaluate(()=>{const c=document.querySelector('canvas');return c.width+'x'+c.height;}));
  if(!mobile)assert.ok(await city().evaluate(()=>Math.min(document.querySelector('canvas').width,document.querySelector('canvas').height)>=700),'phone layout on a PC');
  await page.evaluate(()=>{const o=SPCityHud.take;SPCityHud.take=()=>{SPCityHud.take=o;return {page:1,act:'',who:'NPC-10'};};});
  await city().evaluate(()=>window.hubHudOpen('passport'));
  const talk=async()=>{for(let i=0;i<100;i++){const f=page.frames().find(f=>/talk=1/.test(f.url()));if(f&&await f.locator('.pe-bub').count())return f;await page.waitForTimeout(100);}throw Error('talk window');};
  const f=await talk();await f.locator('[data-pe="do:accept:NPC-10:1"]').waitFor();await page.waitForTimeout(500);await shot('talk');
  const see=await f.evaluate(()=>{const r=document.querySelector('.pe-mh').getBoundingClientRect();return {html:getComputedStyle(document.documentElement).backgroundColor,body:getComputedStyle(document.body).backgroundColor,h:Math.round(r.height),w:Math.round(r.width),gap:Math.round(innerHeight-r.bottom)};});
  console.log(JSON.stringify(see));assert.equal(see.html,'rgba(0, 0, 0, 0)');assert.equal(see.body,'rgba(0, 0, 0, 0)');assert.ok(see.h<(mobile?400:260)&&see.gap>=0&&see.gap<60);ok('talk window: the City stays visible around a small bubble at the bottom');
  await f.locator('[data-pe="do:accept:NPC-10:1"]').click();await f.locator('[data-pe="do:finish:NPC-10:1"]').waitFor();await page.waitForTimeout(1700);await shot('accepted');await f.locator('[data-pe="do:finish:NPC-10:1"]').click();await f.getByText('まだ終わっていません').waitFor();await shot('refused');assert.ok(await f.evaluate(()=>{const e=document.getElementById('app');return e.scrollHeight<=e.clientHeight+1;}),'the talk window has a scroll bar');ok('request accepted; the button alone is refused');
  await f.locator('[data-pe="open:post"]').click();await page.waitForFunction(()=>{const v=document.getElementById('cityEmuView');return v&&!v.hidden&&v.querySelector('iframe.is-ready');},null,{timeout:60000});await page.waitForTimeout(700);await shot('write');ok('the writing window of the existing Emu opens from the request');
  await page.click('#cityEmuView .ev-back').catch(()=>{});await page.waitForFunction(()=>document.getElementById('cityEmuView').hidden,null,{timeout:10000}).catch(async()=>{await page.evaluate(()=>0);});
  if(await page.evaluate(()=>!document.getElementById('cityEmuView').hidden))await page.keyboard.press('Escape');
  await page.waitForTimeout(600);await page.click('#cityReizo');await page.fill('#spReizoInput','NPCの依頼受けたい');await page.keyboard.press('Enter');await page.waitForTimeout(500);assert.match(await page.locator('#spReizoMessages').innerText(),/住民から直接受けられる/);await shot('reizo');ok('冷蔵庫くん explains the residents\' requests');
 }catch(e){if(page)await page._shot?.('NG').catch(()=>{});console.log('NG '+e.message.slice(0,600));process.exitCode=1;}
 finally{await browser.close();server.close();process.exit();}
})();
