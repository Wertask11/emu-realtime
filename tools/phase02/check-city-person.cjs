'use strict';
// 2026-12-27 founder's findings in the City on 3443: the Emu button goes straight to 知識を読む (also for an operator account, whose
// automatic adventure used to start), the person's own name, the passport over the City and always of the person in the City.
// Loopback emulators and throwaway people only. node tools/phase02/check-city-person.cjs [pc|mobile] [dir]     OLD_OPEN=1 shows the old failure
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ethers=require('ethers'),{randomInt}=require('node:crypto');
const mobile=process.argv[2]==='mobile',out=process.argv[3],dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=mobile?3479:3478,origin='https://localhost:'+port;
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join(''),spid='SP-'+[four(),four(),four(),four()].join('-'),NAME='運営の試験';
let shots=0,n=0;const ok=x=>{n++;console.log('OK '+x);};
(async()=>{
 const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase(),tls={certFile:dir+'/preview-cert.pem',keyFile:dir+'/preview-key.pem'};
 const EMU=Number(process.env.CHECK_EMU_PORT||3454),gate=require('./emu-test/gateway.cjs').emuTest({...tls,port:EMU,cityPort:port,reizo:false});assert.equal(await gate.ready,true);
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',ownerAddresses:[address],verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),
  staging:require('./staging-preview.cjs').stagingPreview(port),emuTest:gate,integrationBuild:require('./official-embed.cjs').loadPreviewEmbed(),readProfile:async()=>({name:NAME,avatar:'',mode:'name'}),
  readExisting:async uid=>{if(uid!=='wallet:'+address)throw Error('EXISTING_PASSPORT_REQUIRED');return {passportId:spid,addresses:[address],assetWallets:[],providers:['連携ウォレット'],qualificationStatus:'verified',legacyRecord:true};}});
 const server=require('node:https').createServer({cert:fs.readFileSync(tls.certFile),key:fs.readFileSync(tls.keyFile)},handler);await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio']});let page;
 const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(++shots).padStart(2,'0')+'_'+x+'.jpg'),type:'jpeg',quality:80});}};
 try{
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:mobile?{width:390,height:844}:{width:1600,height:860},isMobile:mobile,hasTouch:mobile,httpCredentials:{username:'founder',password:'fixture',origin}});
  await ctx.route(/emusch-2a111|onrender\.com|emu-for-schoolpark\.vercel/,r=>r.abort());
  // In the Emu copy, this person counts as an operator (like the founder's account)
  await ctx.addInitScript(p=>{if(location.port!==String(p))return;let v=[];Object.defineProperty(window,'SP_OPERATOR_ADDRS',{configurable:true,get:()=>v.concat(window.connectedAccount||localStorage.getItem('emuWallet')||[]),set:x=>{v=x;}});},EMU);
  if(process.env.OLD_OPEN==='1')await ctx.route('**/__city/open.js',async r=>{const x=await r.fetch(),b=await x.text(),c=b.replace(/return new Promise\(function \(\) \{ \}\);.*/,"return Promise.resolve(new Response('{\"rollout\":\"owner\"}',{headers:{'content-type':'application/json'}}));");assert.notEqual(b,c);await r.fulfill({response:x,body:c});});
  page=await ctx.newPage();page.setDefaultTimeout(30000);const wall=[];page.on('console',m=>{if(/HUB_WALL/.test(m.text()))wall.push(m.text());});
  const cdp=await ctx.newCDPSession(page);await cdp.send('WebAuthn.enable');await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,hasPrf:true}});
  // 1. another person signs up in the same browser, 2. the member logs in, 3. the City
  const on=s=>page.waitForFunction(s=>(document.body?.getAttribute('data-screen')||'').startsWith(s),s);
  await page.goto(origin+'/entry/?bare=1#/32/form');await on('32/form');await page.locator('#ppName').fill('テスト11');await page.locator('#ppGo').click();await on('32/issued');
  const other=await page.evaluate(async()=>(await (await fetch('/staging/api/setup/me')).json()).schoolParkId);assert.match(other,/^SP-/);assert.notEqual(other,spid);
  const post=(u,b)=>page.evaluate(async([u,b])=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return {s:r.status,j:await r.json()};},[u,b]);
  const c=(await post('/api/phase02/wallet/nonce',{address:wallet.address})).j;assert.equal((await post('/api/phase02/wallet/login',{address:wallet.address,nonce:c.nonce,signature:await wallet.signMessage(c.message)})).s,200);
  await page.goto(origin+'/city');await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:180000});ok('City entered; another passport is still signed in on this browser');
  // the passport: own number, City behind
  await page.click('#cityProfile');await page.click('#cityMenu [data-hud=passport]');await page.waitForSelector('#city-panel iframe');const pf=page.frameLocator('#city-panel iframe');await pf.locator('.spp-close').waitFor();await pf.getByText(spid).first().waitFor();
  assert.ok(!(await pf.locator('body').innerText()).includes(other));await page.waitForTimeout(700);await shot('passport');
  const look=await page.evaluate(()=>{const p=document.getElementById('city-panel'),d=p.querySelector('iframe').contentDocument,g=e=>getComputedStyle(e).backgroundColor,clear=x=>/rgba\(0, 0, 0, 0\)|transparent/.test(x);return {bk:p.classList.contains('bk'),blur:getComputedStyle(p).backdropFilter,panel:g(p),clear:[d.documentElement,d.body,d.querySelector('.bk-desk'),d.querySelector('.spp-veil')].map(e=>clear(g(e))&&getComputedStyle(e).backgroundImage==='none')};});
  assert.ok(look.bk&&/blur/.test(look.blur)&&/0\.38/.test(look.panel)&&look.clear.every(Boolean),JSON.stringify(look));ok('passport: the person in the City (not the other one), over the blurred City');
  await pf.locator('.spp-close').click();await page.waitForFunction(()=>(p=>p.hidden&&!p.dataset.closing)(document.getElementById('city-panel')));
  // Emu
  assert.equal(await page.locator('.ev-tab').count(),0);assert.ok(!/別の画面で開く|Emu for ?SchoolPark/.test(await page.evaluate(()=>document.getElementById('cityEmuView').textContent+document.getElementById('cityEmu').getAttribute('aria-label'))));ok('no "open in another screen"; the name is Emu forS');
  if(!mobile){await page.waitForFunction(()=>document.querySelector('#cityEmuView iframe'),null,{timeout:40000});assert.equal(await page.evaluate(()=>document.getElementById('cityEmuView').hidden),true);await page.waitForTimeout(12000);}
  const emu=async tag=>{const t0=Date.now();await page.click('#cityEmu');await page.waitForFunction(()=>document.querySelector('#cityEmuView:not([hidden]) iframe.is-ready'),null,{timeout:60000});const ms=Date.now()-t0;await shot('emu_'+tag);return [page.frames().find(f=>f.url().startsWith('https://localhost:'+EMU+'/')&&f.parentFrame()===page.mainFrame()),ms];};
  let [f,ms]=await emu('first');assert.ok(mobile||ms<1500,'first '+ms+'ms');
  await page.waitForTimeout(7000);await shot('emu_later');
  const st=await f.evaluate(()=>({operator:window.SP_OPERATOR_ADDRS.includes(window.connectedAccount),running:window.EmuOnboarding.isRunning(),brand:!!document.querySelector('.ob-brand-word,.ob-bookfx'),skip:!!(document.getElementById('obSkip')&&!document.getElementById('obSkip').hidden),guide:!!window.ReizoTour.running(),guides:window.ReizoTour.list().length>3,read:document.body.classList.contains('emu-knowledge-open'),name:localStorage.getItem('ches_name')}));
  assert.deepEqual(st,{operator:true,running:false,brand:false,skip:false,guide:false,guides:true,read:true,name:NAME},JSON.stringify(st));
  const side=await f.childFrames().find(x=>/knowledge\.html/.test(x.url())).evaluate(()=>document.body.innerText);assert.ok((mobile||side.includes(NAME))&&!/\bEmuer\b/.test(side),side.slice(0,300));ok('Emu button: 知識を読む in '+ms+'ms, no adventure for an operator account, own name');
  await page.click('.ev-back');await page.waitForFunction(()=>document.getElementById('cityEmuView').hidden);if(!mobile)await page.waitForTimeout(12000);
  [f,ms]=await emu('second');assert.ok(mobile||ms<1500,'second '+ms+'ms');ok('Emu button again: '+ms+'ms');await page.click('.ev-back');
  if(!mobile){await page.waitForTimeout(1700);await page.click('#cityProfile');await page.click('#cityMenu [data-hud=calendar]');await page.waitForFunction(()=>document.querySelector('#cityEmuView:not([hidden]) iframe.is-ready'),null,{timeout:60000});assert.equal(await page.frames().find(f=>f.url().startsWith('https://localhost:'+EMU+'/')&&f.parentFrame()===page.mainFrame()).evaluate(()=>document.documentElement.getAttribute('data-city-open')),'calendar');await shot('calendar');ok('another screen pressed while Emu was being prepared: that screen opens');await page.evaluate(()=>{const i=document.querySelector('#cityEmuView iframe');i.remove();document.getElementById('cityEmuView').hidden=true;document.getElementById('cityEmuView').classList.remove('ev-panel');});}
  // the operator's list
  await page.click('#cityBag');const a=page.locator('#cityBagSheet [data-owner]');await a.waitFor();assert.equal(await a.getAttribute('href'),'/pass-orders');await shot('bag');ok('operator: "送る公式パス" in the bag');await page.keyboard.press('Escape');
  // the wall
  await page.evaluate(()=>SPCityHud.pull&&SPCityHud.pull());await page.waitForTimeout(500);if(process.env.WALL!=='0'){assert.ok(wall.length,'HUB_WALL never logged');console.log(wall.at(-1));ok('the value wall got its numbers');}
  console.log('PASS '+n);
 }catch(e){if(page&&out)await page.screenshot({path:path.join(out,'NG.jpg'),type:'jpeg'}).catch(()=>{});console.error('NG',e.message.slice(0,900));process.exitCode=1;}
 finally{await browser.close();process.exit(process.exitCode||0);}
})();
