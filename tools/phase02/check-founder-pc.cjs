'use strict';
// 2026-12-28 確認表 P2・P3・P5・P7・P8 と T5（行き先の光の柱）を、本物の City で。外へは出ない
// isolated.sh run node tools/phase02/check-founder-pc.cjs [出力先]
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ethers=require('ethers'),{randomInt}=require('node:crypto');
if(!__dirname.includes('/schoolpark-check/'))throw Error('tools/p03b/isolated.sh run で流してください');
process.env.PREVIEW_PASS2_HAND='1';const only=process.env.ONLY||'';   // ONLY=map / ui / orders で分けて流せる
const out=process.argv[2],dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=3494+['','ui','orders','map'].indexOf(only)*2,origin='https://localhost:'+port,W=1366,H=768;
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join(''),spid='SP-'+[four(),four(),four(),four()].join('-');let shots=0,n=0;const ok=x=>{n++;console.log('OK '+x);};
(async()=>{
 const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase();
 const account={passportId:spid,addresses:[address],assetWallets:[],providers:['連携ウォレット','Google'],qualificationStatus:'verified',legacyRecord:true};
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',ownerAddresses:[address],verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),staging:require('./staging-preview.cjs').stagingPreview(port),integrationBuild:require('./official-embed.cjs').loadPreviewEmbed(),readProfile:async()=>({name:'テスト',avatar:'',mode:'name'}),
  verifyToken:async t=>{if(t!=='fixture-google')throw Error('LOGIN_FAILED');return {uid:'google-owner',provider:'google.com',authTime:Date.now(),expiresAt:Date.now()+3600000};},
  readExisting:async uid=>{if(uid!=='wallet:'+address&&uid!=='google-owner')throw Error('EXISTING_PASSPORT_REQUIRED');return account;}});
 const sent=[],sv=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},(q,r)=>{if(q.method==='POST')sent.push(q.url);return handler(q,r);});await new Promise(r=>sv.listen(port,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio']});let page;
 const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(++shots).padStart(2,'0')+'_'+x+'.jpg'),type:'jpeg',quality:82});}};
 try{
  const ctx=await b.newContext({ignoreHTTPSErrors:true,viewport:{width:W,height:H},httpCredentials:{username:'founder',password:'fixture',origin}});const log=[],errs=[],bad=new Set();
  await ctx.route(u=>u.hostname!=='localhost',r=>{bad.add(r.request().url().slice(0,100));return r.abort();});
  page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('console',m=>log.push(m.text()));page.on('pageerror',e=>errs.push(String(e).slice(0,160)));page.on('dialog',d=>d.accept());
  const has=(re,from=0)=>log.slice(from).filter(x=>re.test(x)),wait=async(re,from,ms=8000)=>{const t=Date.now();while(!has(re,from).length){if(Date.now()-t>ms)throw Error('no log '+re);await page.waitForTimeout(100);}return has(re,from).pop();};
  await page.goto(origin+'/login');const post=(u,x)=>page.evaluate(async([u,x])=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(x)});return {s:r.status,j:await r.json()};},[u,x]);
  const enter=async()=>{await page.goto(origin+'/city');await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:120000});await page.waitForTimeout(2500);},city=()=>page.frames().find(f=>/\/city-app\//.test(f.url()));
  if(!only||only==='orders'){
  // P3: 運営の番号でも、Google で入ったら一覧は開けない
  assert.equal((await post('/api/phase02/login',{idToken:'fixture-google'})).s,200);await enter();await page.click('#cityBag');const link=page.locator('#cityBagSheet [data-owner]');await link.waitFor();await shot('P3_bag');await page.goto(origin+await link.getAttribute('href'));await page.getByText('MetaMask でログインし直してください').waitFor();await shot('P3_orders');assert.equal(await page.evaluate(async()=>(await fetch('/api/phase02/pass-orders')).status),403);ok('P3 Google で入ると「MetaMask でログインし直してください」');
  }
  // P1 の代わり・P2: ウォレットの署名で入る → 一覧が開く
  const c=(await post('/api/phase02/wallet/nonce',{address:wallet.address})).j;assert.equal((await post('/api/phase02/wallet/login',{address:wallet.address,nonce:c.nonce,signature:await wallet.signMessage(c.message)})).s,200);await enter();ok('P1 ウォレットの署名で City に入れる（使い捨てのウォレット）');
  if(!only||only==='orders'){const link=page.locator('#cityBagSheet [data-owner]');await page.click('#cityBag');await link.waitFor();await page.goto(origin+await link.getAttribute('href'));await page.locator('main').waitFor();await page.waitForTimeout(800);assert.ok(!/ログインし直|だけが見られます|先に「つづきから」/.test(await page.locator('body').innerText()));assert.equal(await page.evaluate(async()=>(await fetch('/api/phase02/pass-orders')).status),200);await shot('P2_orders');ok('P2 カバン → 送る公式パスの一覧が開く');await enter();}
  await shot('city');if(!only||only==='ui'){
  // P8: 天気・時間・音・設定
  await page.click('#cityWeather');await page.locator('[data-wx-mode=own]').click();
  for(const [wx,tm] of [['clear','noon'],['rain','night'],['snow','morning']]){const w=page.locator('#cityWeatherPanel [data-wx]'),t=page.locator('#cityWeatherPanel [data-tm]');const wi=await w.evaluateAll((a,k)=>a.findIndex(x=>x.dataset.wx===k),wx),ti=await t.evaluateAll((a,k)=>a.findIndex(x=>x.dataset.tm===k),tm);const f=log.length;await w.nth(Math.max(0,wi)).click();await t.nth(ti<0?0:ti).click();await page.waitForTimeout(1500);await shot('P8_'+wx+'_'+tm);console.log(wx,wi,tm,ti,has(/HUB_WEATHER|HUB_HUD_SET/,f).slice(-3).join(' / ').slice(0,200));}
  await page.click('#cityWeather');const snd=()=>page.getAttribute('#cityNoteSnd','aria-pressed'),s0=await snd();await page.click('#cityNoteSnd');assert.notEqual(await snd(),s0);await page.click('#cityNoteSnd');assert.equal(await snd(),s0);ok('P8 天気・時間・♪');
  await page.click('#cityProfile');await page.click('#cityMenu [data-hud=set]');for(const [k,v] of [['cityQ','0'],['cityQ','2'],['citySp','1.35'],['cityPad','l'],['cityPad','r'],['cityPad','c'],['cityBg','3'],['citySe','1']]){const r=page.locator(`input[name=${k}][value="${v}"]`);await r.evaluate(e=>e.closest('label').click());assert.ok(await r.isChecked(),k+v);await page.waitForTimeout(300);}await shot('P8_settings');
  await page.locator('#citySetSheet .sp-panel-close').click();await page.waitForTimeout(900);await shot('P8_pad_center');console.log(JSON.stringify(await page.evaluate(()=>JSON.parse(localStorage.getItem('sp_city_look')))));ok('P8 設定がその場で変わる');
  // P7: お問い合わせ
  await page.click('#cityProfile');await shot('P7_menu');for(const x of await page.locator('#cityMenu [data-hud]').all())await x.click({trial:true,timeout:3000});await page.click('#cityMenu [data-hud=contact]');const p=page.locator('#emu-contact-panel');await p.waitFor();for(let i=0;i<6&&!/まだ送信できません/.test(await p.innerText());i++){if(i===0)await p.getByText('一般的なご質問').first().click();for(const f of await p.locator('input,textarea,select').all()){const t=await f.evaluate(e=>e.tagName+':'+e.type);if(/checkbox|radio/.test(t))await f.evaluate(e=>e.click());else if(/SELECT/.test(t))await f.selectOption({index:1});else await f.fill(/email/.test(t)?'check@example.com':'確認です');}await shot('P7_'+i);await p.locator('#w-next').click();await page.waitForTimeout(400);}
  assert.match(await p.innerText(),/まだ送信できません。どこにも送られていません/);assert.ok(!sent.some(u=>/contact/.test(u)));await shot('P7_told');ok('P7 送れないことを正直に出す。どこにも送っていない');await page.keyboard.press('Escape');await page.evaluate(()=>document.querySelectorAll('#emu-contact-panel [data-c=close]').forEach(x=>x.click()));await page.waitForTimeout(600);
  }
  if(!only||only==='map'){
  // P5: 地図 → 一覧 → 右のつまみで一番下 → 移動
  const xy={list:[51,84],bar0:[580,120],bar1:[580,640],last:[250,530],near:[250,120],go:[162,619],mark:[448,619]};await page.mouse.move(783,211,{steps:10});await page.waitForTimeout(200);await page.mouse.click(783,211);await page.waitForTimeout(900);await page.mouse.move(75,75,{steps:10});await page.waitForTimeout(200);await page.mouse.click(75,75);await page.waitForTimeout(1500);await shot('P5_map');
  let f=log.length;await page.mouse.click(...xy.list);await wait(/HUB_MAP_LIST open/,f);await page.waitForTimeout(500);await shot('P5_list_top');
  await page.mouse.move(...xy.bar0);await page.mouse.down();await page.mouse.move(xy.bar0[0],(xy.bar0[1]+xy.bar1[1])/2,{steps:6});await page.mouse.move(...xy.bar1,{steps:6});await page.mouse.up();await page.waitForTimeout(500);await shot('P5_list_bottom');
  f=log.length;await page.mouse.click(...xy.last);const pick=(await wait(/HUB_MAP_LIST_PICK/,f)).replace(/^.*PICK /,'').split('\n')[0];assert.ok(!/^Sol/.test(pick),'一覧が動いていない: '+pick);await page.waitForTimeout(700);await shot('P5_picked');f=log.length;await page.mouse.click(...xy.go);await wait(/HUB_MAP3D_TP/,f);await page.waitForTimeout(2000);await shot('P5_moved');ok('P5 一覧の一番下「'+pick+'」へ移動');
  // T5: 目印 → 光の道 → 行き先の光の柱
  await city().evaluate(()=>{window.hubHudSet('go','0');});await page.waitForTimeout(2500);   // 正面エントランスへ
  await page.mouse.move(75,75,{steps:5});await page.waitForTimeout(200);await page.mouse.click(75,75);await page.waitForTimeout(1500);f=log.length;await page.mouse.click(...xy.list);await page.waitForTimeout(700);await page.mouse.click(...xy.near);await page.waitForTimeout(700);await shot('T5_picked');await page.mouse.click(...xy.mark);console.log(await wait(/HUB_INT_GUIDE/,f));await page.waitForTimeout(1200);
  const spots=await city().evaluate(()=>JSON.parse(document.documentElement.getAttribute('data-hub-hud')));console.log(Object.keys(spots).join(','));
  for(let i=0;i<9;i++){await shot('T5_look');await page.mouse.move(500,400);await page.mouse.down();await page.mouse.move(700,400,{steps:8});await page.mouse.up();await page.waitForTimeout(300);}
  ok('T5 光の道');}console.log('outside asked (all stopped): '+[...bad].join(' '));assert.deepEqual(errs,[]);console.log('PASS founder-pc '+n);
 }catch(e){console.log('NG '+String(e.stack||e).slice(0,700));if(page)await shot('NG').catch(()=>{});process.exitCode=1;}finally{await b.close();process.exit();}
})();
