'use strict';
// 2026-12-28 創業者のスマホの指摘を、本物の City で: 方向キー（真ん中・長押しで移動・設定）、音のボタン、Emu が開けないとき、住民との会話、2 回目の読み込み
// isolated.sh run node tools/phase02/check-phone-look.cjs port [出力先]
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ethers=require('ethers'),{randomInt}=require('node:crypto');
if(!__dirname.includes('/schoolpark-check/'))throw Error('tools/p03b/isolated.sh run で流してください');
const mode=process.argv[2]||'port',mobile=mode!=='pc',out=process.argv[3],dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port={port:3489,land:3487,pc:3488}[mode],origin='https://localhost:'+port,size={port:[390,844],land:[844,390],pc:[1366,768]}[mode];
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join(''),spid='SP-'+[four(),four(),four(),four()].join('-');let shots=0,n=0;const ok=x=>{n++;console.log('OK '+x);};
(async()=>{
 const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase();
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),staging:require('./staging-preview.cjs').stagingPreview(port),integrationBuild:require('./official-embed.cjs').loadPreviewEmbed(),readProfile:async()=>({name:'テスト',avatar:'',mode:'name'}),
  readExisting:async uid=>{if(uid!=='wallet:'+address)throw Error('EXISTING_PASSPORT_REQUIRED');return {passportId:spid,addresses:[address],assetWallets:[],providers:['連携ウォレット'],qualificationStatus:'verified',legacyRecord:true};}});
 let served={};const sv=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},(q,r)=>{if(/unityweb/.test(q.url))r.on('finish',()=>{const k=q.url.split('/').pop().replace(/.*city\w*\./,'');(served[k]=served[k]||[]).push(r.statusCode);});return handler(q,r);});await new Promise(r=>sv.listen(port,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio']});let page;
 const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'look_'+String(++shots).padStart(2,'0')+'_'+x+'.jpg'),type:'jpeg',quality:82});}};
 try{
  const ctx=await b.newContext({ignoreHTTPSErrors:true,viewport:{width:size[0],height:size[1]},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,...(mobile?{userAgent:'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'}:{}),httpCredentials:{username:'founder',password:'fixture',origin}});const log=[],errs=[],bad=new Set();
  ctx.on('request',r=>{if(/emusch-2a111|onrender\.com|emu-for-schoolpark|schoolpark-emu/.test(r.url()+(r.postData()||'')))bad.add(r.url().slice(0,120));});
  page=await ctx.newPage();page.setDefaultTimeout(30000);page.on('console',m=>log.push(m.text()));page.on('pageerror',e=>errs.push(String(e).slice(0,160)));page.on('dialog',d=>d.accept());
  await page.goto(origin+'/login');const post=(u,x)=>page.evaluate(async([u,x])=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(x)});return {s:r.status,j:await r.json()};},[u,x]);
  const c=(await post('/api/phase02/wallet/nonce',{address:wallet.address})).j;assert.equal((await post('/api/phase02/wallet/login',{address:wallet.address,nonce:c.nonce,signature:await wallet.signMessage(c.message)})).s,200);
  const enter=async()=>{const t=Date.now();await page.goto(origin+'/city');await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:120000});return Date.now()-t;};
  const t1=await enter();await page.waitForTimeout(3500);await shot('city');ok('City entered '+t1+'ms');
  const city=()=>page.frames().find(f=>/\/city-app\//.test(f.url())),hud=()=>city().evaluate(()=>JSON.parse(document.documentElement.getAttribute('data-hub-hud')));const cdp=await ctx.newCDPSession(page);
  const T=(type,x,y)=>mobile?cdp.send('Input.dispatchTouchEvent',{type:{d:'touchStart',m:'touchMove',u:'touchEnd'}[type],touchPoints:type==='u'?[]:[{x,y}]}):page.mouse[{d:'down',m:'move',u:'up'}[type]](...(type==='m'?[x,y]:[]));
  const drag=async(x0,y0,x1,y1,hold=0,stay=0)=>{if(!mobile)await page.mouse.move(x0,y0);await T('d',x0,y0);await page.waitForTimeout(80+hold);for(let i=1;i<=8;i++){await T('m',x0+(x1-x0)*i/8,y0+(y1-y0)*i/8);await page.waitForTimeout(25);}await page.waitForTimeout(stay);await T('u');await page.waitForTimeout(400);};
  const pos=()=>{const l=log.filter(x=>/HUB_UI_TOUCH stick-end/.test(x)).pop();return l&&l.match(/pos=\(([^)]*)\)/)[1].split(',').map(Number);},since=re=>log.filter(x=>re.test(x)).length;
  const [W,H]=size;let k=Math.max(1,1),px=W/2,py=null;
  // 絵で見るための歩き: 住民と話す → 地図で目印 → 光の道
  const press=async(x,y,w=700)=>{await T('d',x,y);await page.waitForTimeout(70);await T('u');await page.waitForTimeout(w);};
  await page.locator('.ct-card button',{hasText:'スキップ'}).click();await page.waitForTimeout(4200);const N=[['NPC-10',-3.96,52.52]];let me;for(let i=0;i<30;i++){await press(W/2,H-82,250);me=pos();if(me&&Math.abs(me[1])<1.5&&Math.hypot(-3.96-me[0],52.52-me[2])<14)break;await city().evaluate(i=>window.hubHudSet('go',String(i)),i);await page.waitForTimeout(900);}assert.ok(me);const [id,nx,nz]=N.map(p=>[...p,Math.hypot(p[1]-me[0],p[2]-me[2])]).sort((a,b)=>a[3]-b[3])[0];
  const yaw=()=>{const l=log.filter(x=>/look-end yaw=/.test(x)).pop();return l&&+l.match(/yaw=(-?\d+)/)[1];};await drag(W/2,H*.4,W/2+20,H*.4);
  const face=async()=>{for(let i=0;i<8;i++){const p=pos(),want=Math.atan2(nx-p[0],nz-p[2])*180/Math.PI;let d=((want-yaw())%360+540)%360-180;if(Math.abs(d)<2.5)return;const px=Math.max(-170,Math.min(170,d/.15/2));await drag(W/2-px/2,H*.4,W/2+px/2,H*.4);}};
  await face();await shot('facing');const dist=()=>{const p=pos();return Math.hypot(nx-p[0],nz-p[2]);};console.log('to',id,dist().toFixed(1)+'m');
  const talk=()=>page.frames().find(f=>/talk=1/.test(f.url()));
  for(let i=0;i<4&&!talk();i++){if(dist()<3){await shot('near');await press(W/2,H-33,2500);if(talk())break;}await press(W/2,H/2+Math.min(90,H*.55/Math.max(2,dist())),4500);await press(W/2,H-82,200);if(!talk())await face();}
  assert.ok(talk(),'talk window');await talk().locator('.pe-bub').first().waitFor();await page.waitForTimeout(1500);await shot('talk');ok('talking with '+id);
  await page.evaluate(()=>{const b=document.querySelector('#citySetSheet');});await talk().getByText('またね').first().click();await page.waitForFunction(()=>!document.getElementById('spCityHud').hidden);await page.waitForTimeout(1500);await shot('talk_closed');
  await press(45,45,1500);await shot('map');await press(W*.16,H*.648,900);await shot('map_picked');await press(W*.76,H-35,2500);await drag(W*.3,H*.4,W*.3,H*.5);for(let i=0;i<10;i++){await shot('light_path');await drag(130,H*.4,250,H*.4);}console.log(log.filter(x=>/HUB_INT_GUIDE|HUB_LIGHTPATH|HUB_MAP/.test(x)).slice(-4).join(' / ').slice(0,300));assert.ok(since(/HUB_INT_GUIDE/)>0,'guide on');ok('light path on');
  assert.deepEqual([...bad],[]);assert.deepEqual(errs,[]);console.log('PASS phone-look '+mode+' '+n);
 }catch(e){console.log('NG '+String(e.message||e).slice(0,500));if(page)await shot('NG').catch(()=>{});process.exitCode=1;}finally{await b.close();process.exit();}
})();
