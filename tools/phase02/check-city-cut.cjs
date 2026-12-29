'use strict';
// 通信が切れても City が止まらないこと: 資格の確認が返らない・エラーになる間は操作を止め、戻ったら読み直しなしで続きから。資格がないと答えたときだけ終える
// Needs the loopback emulators. A throwaway wallet logs in with a real signature; production is never contacted.
// NODE_PATH=<dir with playwright-core>:backend/node_modules node tools/phase02/check-city-emu.cjs [pc|mobile] [dir]
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ethers=require('ethers'),{randomInt}=require('node:crypto');
const mobile=process.argv[2]==='mobile',out=process.argv[3],dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=mobile?3487:3486,origin='https://localhost:'+port;
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join(''),spid='SP-'+[four(),four(),four(),four()].join('-');
let shots=0,n=0,T0=Date.now();const ok=x=>{n++;console.log('OK '+x);};
(async()=>{
 const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase(),tls={certFile:dir+'/preview-cert.pem',keyFile:dir+'/preview-key.pem'};
const EMU=Number(process.env.CHECK_EMU_PORT||3444),emu3444=require('./emu-test/gateway.cjs').emuTest({...tls,port:EMU,cityPort:port,reizo:false});assert.equal(await emu3444.ready,true);
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),
  staging:require('./staging-preview.cjs').stagingPreview(port),emuTest:emu3444,integrationBuild:require('./official-embed.cjs').loadPreviewEmbed(),readProfile:async()=>({name:'テスト',avatar:'',mode:'name'}),
  readExisting:async uid=>{if(uid!=='wallet:'+address)throw Error('EXISTING_PASSPORT_REQUIRED');return {passportId:spid,addresses:[address],assetWallets:[],providers:['連携ウォレット'],qualificationStatus:'verified',legacyRecord:true};}});
 const server=require('node:https').createServer({cert:fs.readFileSync(tls.certFile),key:fs.readFileSync(tls.keyFile)},handler);await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio']});let page;
 try{
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:mobile?{width:390,height:844}:{width:1856,height:960},isMobile:mobile,hasTouch:mobile,httpCredentials:{username:'founder',password:'fixture',origin}});
  const bad=new Set(),failed=[];ctx.on('request',r=>{if(/emusch-2a111|onrender\.com|emu-for-schoolpark|schoolpark-emu/.test(r.url()+(r.postData()||'')))bad.add(r.url().slice(0,120));});
  ctx.on('response',r=>{if(r.status()>=500||r.status()===404&&new URL(r.url()).port===String(port))failed.push(r.status()+' '+r.url().slice(0,140));});
  page=await ctx.newPage();const L=[];page.on('console',m=>{const t=m.text();if(/HUB_/.test(t)){L.push(t);if(/GATE|BRIDGE state/.test(t))console.log('  ',Math.round((Date.now()-T0)/1000)+'s',t.trim().slice(0,160));}});page.setDefaultTimeout(60000);page.on('dialog',d=>{console.log('DIALOG',d.message().slice(0,160));d.accept();});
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

 const has=(re,from=0)=>L.slice(from).some(x=>re.test(x)),until=async(re,from,ms)=>{const t=Date.now();while(!has(re,from)){if(Date.now()-t>ms)throw Error('no '+re);await page.waitForTimeout(200);}};
 T0=Date.now();const calls=[];let mode='ok';
 await page.route('**/api/phase02/city/session',async r=>{calls.push(Date.now()-T0);if(mode==='hang')return;if(mode==='down')return r.fulfill({status:403,contentType:'application/json',body:'{"allowed":false,"state":"error","roles":[],"reason":"verification_unavailable"}'});if(mode==='revoked')return r.fulfill({status:403,contentType:'application/json',body:'{"allowed":false,"state":"revoked","roles":[]}'});return r.continue();});
 // 1) ふつう: 60 秒の期限の前に確かめ直すので、操作が止まらない
 let m=L.length;await page.waitForTimeout(66000);assert.equal(L.slice(m).filter(x=>/BRIDGE rx op=session.*accepted/.test(x)).length>=1,true);assert.ok(calls.length>=1);const gate=L.slice(m).filter(x=>/HUB_GATE show/.test(x)).length;ok('60s renewal: asked the server '+calls.length+' time(s), gate shown '+gate);
 // 2) 返事が来ない（USB の抜き差しと同じ）→ 止める → 戻ったら自分で続き
 m=L.length;mode='hang';await until(/HUB_GATE show.*offline/,m,110000);assert.equal(has(/state=lost/,m),false);assert.equal(await page.evaluate(()=>!!document.querySelector('#city iframe')&&document.getElementById('city-end').hidden),true);await shot('cut');ok('no answer: the City stays, input stopped, no "reload the page"');
 mode='down';await page.waitForTimeout(8000);assert.equal(await page.evaluate(()=>document.getElementById('city-end').hidden),true);const k=L.length;mode='ok';await until(/HUB_GATE hide/,k,40000);await shot('back');ok('connection back: goes on by itself');
 // 3) 資格がないとサーバーが答えたら終える
 mode='revoked';await page.waitForFunction(()=>!document.getElementById('city-end').hidden,null,{timeout:60000});assert.match(await page.locator('#city-status').innerText(),/資格を確認できませんでした/);ok('a refusal still ends the City');
 console.log('PASS',n);
 }catch(e){console.log('NG',e.message.slice(0,400));if(page)await page.screenshot({path:'/tmp/ng_cut.jpg',type:'jpeg'}).catch(()=>{});process.exitCode=1;}finally{await browser.close();process.exit();}
})();
