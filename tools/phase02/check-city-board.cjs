'use strict';
// 2026-12-30 創業者: 依頼ボードと、総合案内のテンポ（City の中の窓で開く・住民の依頼を受ける・確かめる・City へ戻る）。
// この PC の中だけ・使い捨ての人。node tools/phase02/check-city-board.cjs [pc|mobile] [写真の出力先]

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
  // 看板の「依頼を見る」を押したときに City が出す合図。City が動いているのを見てから出す（窓を閉じた直後は、押せる状態になっていない）
  let tick=900;const sign=async id=>{for(let i=0;i<12;i++){await page.waitForFunction(()=>{const p=document.getElementById('city-panel');try{return p.hidden&&!p.dataset.closing&&JSON.parse(document.querySelector('#city iframe').contentDocument.documentElement.getAttribute('data-hub-hud')).on===1;}catch(e){return false;}},null,{timeout:20000});
   await page.evaluate(v=>{const h=document.querySelector('#city iframe').contentDocument.documentElement,d=JSON.parse(h.getAttribute('data-hub-hud'));d.bk=v;h.setAttribute('data-hub-hud',JSON.stringify(d));},'st-'+id+'.'+(++tick));if(await page.waitForFunction(()=>!document.getElementById('city-panel').hidden,null,{timeout:2500}).then(()=>true,()=>false))return;}throw Error('SIGN_NOT_SEEN');};
  const pages=()=>ctx.pages().length,closed=()=>page.waitForFunction(()=>(p=>p.hidden&&!p.dataset.closing)(document.getElementById('city-panel')));
  const me=async()=>{const f=page.frames().find(f=>/city-app/.test(f.url()));return JSON.parse(await f.evaluate(()=>document.documentElement.getAttribute('data-hub-me'))||'null');};
  const pf=page.frameLocator('#city-panel iframe'),tabs=async()=>(await pf.locator('.pe-tabs').innerText()).replace(/\s+/g,'');
  await page.waitForTimeout(2500);
  // 1. 依頼ボード: 看板で開くのと同じ入口（station）から。City の中の窓・別タブなし
  const before=pages();await sign('B-1F-01');await pf.locator('.pe-board').waitFor({timeout:30000});await pf.getByText('受けられる（30）').waitFor();
  assert.equal(pages(),before);assert.ok(await page.evaluate(()=>document.getElementById('cityEmuView')?.hidden!==false&&location.pathname==='/city'));assert.equal(await pf.locator('.pe-quest').count(),30);await shot('board');ok('board opens inside the City with the 30 requests; no other tab');
  const own=pf.locator('.pe-quest[data-q="MC-04:1"]');await own.locator('.pe-do button').first().click();await pf.getByText('受けている（1）').waitFor();assert.match(await tabs(),/受けられる（29）受けている（1）/);await pf.locator('.pe-tabs button').nth(1).click();await pf.locator('.pe-quest').first().waitFor();await shot('accepted');
  await pf.locator('.pe-quest .pe-do button').first().click();await page.waitForTimeout(1200);assert.match(await tabs(),/受けている（1）終わった（0）/);await shot('not_yet');ok('accept is saved; a request whose condition is not met is not finished');
  const rec=await page.evaluate(async()=>(await fetch('/api/phase02/city/quests')).status).catch(()=>0);console.log('   quests endpoint status '+rec);
  await page.evaluate(()=>document.getElementById('close-panel').click());await closed().catch(()=>{});ok('back to the City');
  await sign('B-1F-01');await pf.getByText('受けている（1）').waitFor({timeout:30000});ok('opened again: the accepted request is still there');await page.evaluate(()=>document.getElementById('close-panel').click());await closed();
  // 2. テンポ: 正面エントランスへ行き、歩いて近づいて話しかける
  {const names=await page.evaluate(()=>JSON.parse(document.querySelector('#city iframe').contentDocument.documentElement.getAttribute('data-hub-places')));console.log('   places '+names.filter(x=>/エントランス|PLAY|2F 本|知恵の樹/.test(x)).join(' / '));
   for(const g of ['eS｜2F 本の回廊','eS｜1F 知恵の樹アトリウム','Sol｜PLAY ドーム'])assert.ok(names.includes(g),g);
   await page.waitForTimeout(1500);await page.evaluate(n=>SPCityHud.goPlace(n),names.find(x=>/正面エントランス/.test(x)));await page.waitForTimeout(3500);console.log('   at '+JSON.stringify(await me()));
   await page.evaluate(()=>document.querySelector('#city iframe').contentWindow.focus());await page.keyboard.down('w');let m;for(let i=0;i<140;i++){await page.waitForTimeout(60);m=await me();if(m&&Math.hypot(m.p[0]-4.84*0,m.p[2]-32.4)<4.6)break;}await page.keyboard.up('w');await page.waitForTimeout(900);console.log('   at '+JSON.stringify(await me()));await shot('front');
   await page.keyboard.press('e');}   // 1 回で会話になる（説明のカードをはさまない）
  
  {await page.waitForFunction(()=>!document.getElementById('city-panel').hidden,null,{timeout:8000});await pf.locator('.pe-chs').waitFor({timeout:30000});assert.equal(await pf.locator('.pe-chs [data-pe^="g:"]').count(),7);await shot('guide');ok('talking at the information desk: 7 things to ask, inside the City');
   const again=async()=>{await page.waitForTimeout(1500);await page.evaluate(()=>document.querySelector('#city iframe').contentWindow.focus());await page.keyboard.press('e');await pf.locator('.pe-chs').waitFor({timeout:15000});};
   await pf.locator('[data-pe="g:0"]').click();await pf.locator('[data-pe="board"]').click();await pf.locator('.pe-board').waitFor({timeout:20000});await pf.getByText('受けている（1）').waitFor();await page.evaluate(()=>document.getElementById('close-panel').click());await closed();ok('the guide opens the request board');
   await again();await pf.locator('[data-pe="g:6"]').click();await pf.locator('[data-pe="open:contact"]').click();await page.waitForSelector('#emu-contact-panel.open',{timeout:8000});assert.equal(pages(),before);await shot('contact');ok('the guide opens the contact window');await page.locator('#emu-contact-panel [data-c=close]').click();
   await again();
   await pf.locator('[data-pe="g:4"]').click();await pf.locator('[data-pe="go:4"]').waitFor();await shot('answer');const p0=(await me()).p;await pf.locator('[data-pe="go:4"]').click();await closed();await page.waitForTimeout(4500);const p1=(await me()).p;assert.ok(Math.hypot(p1[0]-p0[0],p1[2]-p0[2])>15,JSON.stringify([p0,p1]));await shot('went');ok('"そこへ行く" moved the person to the PLAY dome');
}
  // 3. 2026-12-31 総合案内を 1 つにしたあと: 矢印で向きを変え、W で実際に歩く（PC だけ）
  if(!mobile){const fr=()=>page.frames().find(f=>/city-app/.test(f.url())),focus=()=>page.evaluate(()=>document.querySelector('#city iframe').contentWindow.focus()),dist=(m,x,z)=>Math.hypot(m.p[0]-x,m.p[2]-z);
   const jump=async re=>{const l=await page.evaluate(()=>JSON.parse(document.querySelector('#city iframe').contentDocument.documentElement.getAttribute('data-hub-places')));const x=l.find(v=>re.test(v));assert.ok(x,String(re));await page.evaluate(v=>SPCityHud.goPlace(v),x);await page.waitForTimeout(3500);await focus();};
   const face=async(x,z)=>{for(let i=0;i<14;i++){const m=await me(),w=Math.atan2(x-m.p[0],z-m.p[2])*180/Math.PI,d=((w-m.r+540)%360)-180;if(Math.abs(d)<5)return;const k=d>0?'ArrowRight':'ArrowLeft';await page.keyboard.down(k);await page.waitForTimeout(Math.max(30,Math.abs(d)/97*1000*.92));await page.keyboard.up(k);await page.waitForTimeout(420);}};
   // (x,z) へ歩く。近づけなくなったら、そこで止まった所を返す
   const walk=async(x,z,near=.7)=>{let m=await me(),still=0,d=dist(m,x,z);for(let k=0;k<60&&d>near&&still<5;k++){if(k%3===0||d<3)await face(x,z);await page.keyboard.down('w');await page.waitForTimeout(Math.min(900,Math.max(110,(d-.3)*150)));await page.keyboard.up('w');await page.waitForTimeout(420);m=await me();const e=dist(m,x,z);still=Math.abs(e-d)<.06?still+1:0;d=e;}return {ok:d<=near,p:m.p};};
   await jump(/正面エントランス/);let r=await walk(-4.73,37.6);console.log('   '+JSON.stringify(r));assert.ok(r.ok);await shot('gone_front');
   r=await walk(-4.73,31.6);console.log('   '+JSON.stringify(r));assert.ok(r.ok,'消した卓の場所を通れない '+JSON.stringify(r));await shot('gone_inside');r=await walk(-4.73,37.6);assert.ok(r.ok);r=await walk(-7.2,33.4);console.log('   '+JSON.stringify(r));assert.ok(r.ok);r=await walk(-1.6,34);assert.ok(r.ok);ok('walked through the place of the removed desk, in, out and across');
   r=await walk(0,37.2);assert.ok(r.ok);await face(0,30);await page.waitForTimeout(700);const mid=page.waitForFunction(()=>!document.getElementById('city-panel').hidden,null,{timeout:8000});await page.keyboard.press('e');await mid;await pf.locator('.pe-chs').waitFor({timeout:20000});ok('the guide also answers from the middle of the entrance '+JSON.stringify((await me()).p));await page.evaluate(()=>document.getElementById('close-panel').click());await closed();await page.waitForTimeout(1200);await focus();
   r=await walk(5.6,36.9);assert.ok(r.ok);r=await walk(5.0,31.4);console.log('   '+JSON.stringify(r));assert.ok(!r.ok&&r.p[2]>34,'テンポの卓を通り抜けた '+JSON.stringify(r));ok('the desk with the guide is still solid');
   await jump(/Sol トイレ（1F）/);for(const [g,b] of [[27,14],[27,30],[27,45],[31.4,45],[31.3,56]]){r=await walk(-g*Math.sin(b*Math.PI/180),-g*Math.cos(b*Math.PI/180),.8);console.log('   '+g+','+b+' '+JSON.stringify(r));}
   await face(-28.75,-16.6);await page.waitForTimeout(700);await shot('at_board');await page.keyboard.press('e');await page.waitForFunction(()=>!document.getElementById('city-panel').hidden,null,{timeout:8000});await pf.locator('.pe-board').waitFor({timeout:20000});await pf.getByText('受けている（1）').waitFor();await shot('board_by_key');ok('walked to the request board and opened it with one press of E');}
  console.log('PASS '+n);
 }catch(e){if(page&&out)await page.screenshot({path:path.join(out,'NG.jpg'),type:'jpeg'}).catch(()=>{});console.error('NG',e.message.slice(0,900));process.exitCode=1;}
 finally{await browser.close();process.exit(process.exitCode||0);}
})();
