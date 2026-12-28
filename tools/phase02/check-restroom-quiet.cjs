'use strict';
/* 公開用の City で、トイレに入って個室まで行き出てくるまで、端末の診断ログと通信に 個室・非常ボタン・位置・操作 が出ないこと（2026-12-28 第1回監査 A1-009）。
   この PC の中だけ。node tools/phase02/check-restroom-quiet.cjs [写真の置き場所]
   WC=28 のように番号を渡すと、場所探しを飛ばす（28 = eS 1階。まっすぐ歩くと化粧席まで入れる）。直す前の版（p02-embed-20261227-1748）を同じ歩き方で流すと HUB_RR_ENTER などが出て NG になる */
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ethers=require('ethers');
const out=process.argv[2],dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=3487,origin='https://localhost:'+port;let shots=0;const ok=x=>console.log('OK '+x);
(async()=>{
 const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase();
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),
  staging:require('./staging-preview.cjs').stagingPreview(port),integrationBuild:require('./official-embed.cjs').loadPreviewEmbed(),readProfile:async()=>({name:'試験',avatar:'',mode:'name'}),
  readExisting:async uid=>{if(uid!=='wallet:'+address)throw Error('EXISTING_PASSPORT_REQUIRED');return {passportId:'SP-AAAA-BBBB-CCCC-DDDD',addresses:[address],assetWallets:[],providers:['連携ウォレット'],qualificationStatus:'verified',legacyRecord:true};}});
 const server=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},handler);await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio']});let page;
 try{
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:768},httpCredentials:{username:'founder',password:'fixture',origin}});await ctx.route(u=>u.hostname!=='localhost',r=>r.abort());
  page=await ctx.newPage();page.setDefaultTimeout(30000);const log=[],net=[];page.on('console',m=>log.push(m.type()+' '+m.text()));page.on('request',r=>{if(!/\.(js|css|png|jpg|webp|m4a|mp3|woff2?|unityweb)(\?|$)/.test(r.url()))net.push(r.method()+' '+new URL(r.url()).pathname+' '+(r.postData()||'').slice(0,300));});
  await page.goto(origin+'/entry/?bare=1#/02');
  const post=(u,b)=>page.evaluate(async([u,b])=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return {s:r.status,j:await r.json()};},[u,b]);
  const c=(await post('/api/phase02/wallet/nonce',{address:wallet.address})).j;assert.equal((await post('/api/phase02/wallet/login',{address:wallet.address,nonce:c.nonce,signature:await wallet.signMessage(c.message)})).s,200);
  await page.goto(origin+'/city');await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:180000});await page.waitForTimeout(3000);
  const app=page.frames().find(f=>/\/city-app\//.test(f.url())),go=i=>app.evaluate(i=>window.hubHudSet('go',String(i)),i),shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(++shots).padStart(2,'0')+'_'+x+'.jpg'),type:'jpeg',quality:80});}};
  // 場所の一覧から、トイレの入口を探す（公開用の地図には出ない。試験だけが番号で行く）
  const wc=(process.env.WC||'').split(',').filter(Boolean).map(i=>[+i,'場所'+i]);if(!wc.length)for(let i=0;i<120;i++){const n=log.length;await go(i);await page.waitForTimeout(120);const m=log.slice(n).map(x=>/HUB_SPOT (.*トイレ.*)/.exec(x)).find(Boolean);if(m)wc.push([i,m[1]]);}
  console.log('トイレの入口 '+wc.map(x=>x.join(':')).join(' / '));assert.ok(wc.length);const all=[];
  for(const [i,name] of (wc.slice(0,process.env.ALL?99:1))){
   await go(i);await page.waitForTimeout(700);await page.mouse.click(683,384);await page.waitForTimeout(200);await shot('out');let a=log.length,b=net.length;
   for(let k=0;k<7;k++){await page.keyboard.down('w');await page.waitForTimeout(700);await page.keyboard.up('w');await page.keyboard.press('e');await page.waitForTimeout(350);if(k===0){a=log.length;b=net.length;}if(k===2||k===6)await shot('in'+k);}
   const L=log.slice(a),N=net.slice(b);all.push(...L,...N);console.log(name+' ログ '+L.length+' 通信 '+N.length+(L.length?'\n  '+[...new Set(L)].slice(0,8).join('\n  '):'')+(N.length?'\n  '+[...new Set(N)].slice(0,6).join('\n  '):''));
  }
  const bad=all.filter(x=>/HUB_RR|HUB_PRIV|HUB_AT|HUB_POS|stall|restroom|トイレ|個室|非常|\bpos=|HUB_INT|HUB_TAP|"(pos|x|y|z)"/i.test(x));assert.deepEqual(bad,[]);ok('restroom: nothing about the room, the stall, the button or the position reaches the log or the network');
 }catch(e){console.log('NG '+String(e.stack||e).slice(0,900));process.exitCode=1;}finally{await browser.close();server.close();process.exit();}
})();
