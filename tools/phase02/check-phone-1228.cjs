'use strict';
// 2026-12-28 創業者のスマホの指摘: 発行のときに写真を選ぶ・パスポートをスワイプでめくる・Emu が開けなくても City に戻れる・方向キーの場所の設定
// isolated.sh run node tools/phase02/check-phone-1228.cjs [出力先]
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
if(!__dirname.includes('/schoolpark-check/'))throw Error('tools/p03b/isolated.sh run で流してください');
const port=3484,origin='https://localhost:'+port,dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',out=process.argv[2];let n=0;const ok=x=>{n++;console.log('OK '+x);};
process.env.DEMO_PORT=port;process.env.DEMO_HTTP_PORT=port+1;process.env.PHASE02_DEMO_AUTHN='1';
(async()=>{
 const sv=require('node:https').createServer({key:fs.readFileSync(dir+'/preview-key.pem'),cert:fs.readFileSync(dir+'/preview-cert.pem')},require('./protected-preview.cjs').createProtectedHandler({port,entry:true,publicOrigin:origin,formGate:true,password:'fixture',host:'127.0.0.1',googleLink:false,lineReady:false,
  readExisting:async()=>{throw Error('EXISTING_PASSPORT_REQUIRED');},staging:require('./staging-preview.cjs').stagingPreview(port,origin,'fixture'),integrationBuild:require('./official-embed.cjs').loadPreviewEmbed()}));
 await new Promise(r=>sv.listen(port,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--use-angle=gl','--mute-audio']});let page,shots=0;
 const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(++shots).padStart(2,'0')+'_'+x+'.jpg'),type:'jpeg',quality:80});}};
 try{
  const ctx=await b.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true});page=await ctx.newPage();page.setDefaultTimeout(60000);const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,160)));
  const on=s=>page.waitForFunction(s=>document.body&&(document.body.getAttribute('data-screen')||'').startsWith(s),s);
  await page.goto(origin+'/entry/');await page.fill('input[name=password]','fixture');await page.click('button');await page.waitForLoadState('load');
  await page.goto(origin+'/entry/?bare=1#/32');await on('32/form');
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=400;const g=c.getContext('2d');g.fillStyle='#2a8f5a';g.fillRect(0,0,600,400);g.fillStyle='#ffd24a';g.beginPath();g.arc(300,200,120,0,7);g.fill();return c.toDataURL('image/png').split(',')[1];});
  {const [f]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),page.locator('#ppPic').click({position:{x:20,y:20},force:true})]);assert.ok(f);assert.equal(await page.getByText('写真を選ぶ',{exact:true}).count(),0);ok('tapping the picture itself opens the photo chooser; no separate button');}
  await page.setInputFiles('#ppFile',{name:'a.txt.png',mimeType:'image/png',buffer:Buffer.from('not a picture')});await page.waitForFunction(()=>/読み込めません/.test(document.getElementById('ppPicErr').textContent));ok('broken picture: told, not used');
  await page.setInputFiles('#ppFile',{name:'a.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.waitForFunction(()=>document.getElementById('ppPic').src.startsWith('data:image/jpeg'));await page.fill('#ppName','写真さん');await shot('issue_picture');
  await page.click('#ppClear');assert.ok(!(await page.getAttribute('#ppPic','src')).startsWith('data:'));await page.setInputFiles('#ppFile',{name:'a.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.waitForFunction(()=>document.getElementById('ppPic').src.startsWith('data:image/jpeg'));ok('picture chosen, cleared, chosen again');
  await page.click('#ppGo');await on('32/issued');assert.ok((await page.getAttribute('.pp-card img','src')).startsWith('data:image/jpeg'));await shot('issued');ok('issued card shows the picture');
  const me=await page.evaluate(async()=>{for(const u of ['/staging/api/setup/me','/api/setup/me']){const r=await fetch(u);if(r.ok)return r.json();}return null;});assert.ok(me&&me.avatar.startsWith('data:image/jpeg'),JSON.stringify(me&&Object.keys(me)));ok('saved on the server with the name: '+me.displayName);
  const bad=await page.evaluate(async()=>{const o=[];for(const a of ['data:text/html;base64,AAAA','https://x/y.png','data:image/png;base64,'+'A'.repeat(200001),'data:image/png;base64,AA"onerror=1',5]){const r=await fetch('/staging/api/setup/profile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({displayName:'x',avatar:a})});o.push(r.status);}return o;});assert.ok(bad.every(s=>s===400||s===413),JSON.stringify(bad));ok('wrong pictures refused '+bad);
  // パスポートの本: スワイプ
  await page.click('[data-bk="open:1"]');await page.waitForSelector('#spPassport .spp-tab[aria-selected=true]');await page.waitForTimeout(1500);await shot('passport_1');
  const cur=()=>page.evaluate(()=>[...document.querySelectorAll('#spPassport .spp-tab')].findIndex(t=>t.getAttribute('aria-selected')==='true')+1);const cdp=await ctx.newCDPSession(page);
  const swipe=async(x0,y0,x1,y1)=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y:y0}]});for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+(x1-x0)*i/6,y:y0+(y1-y0)*i/6}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(1300);};
  const t=await page.evaluate(()=>{const e=document.querySelector('#spPassport .spp-title'),l=parseFloat(getComputedStyle(e).lineHeight),h=document.querySelector('#spPassport .spp-head').getBoundingClientRect(),c=document.querySelector('#spPassport .spp-close').getBoundingClientRect(),r=e.getBoundingClientRect();return {lines:Math.round(r.height/l),over:e.scrollWidth>e.clientWidth+1,hit:r.right>c.left,w:h.width};});assert.deepEqual([t.lines,t.over,t.hit],[1,false,false],JSON.stringify(t));ok('title in one line, not under the close button');
  assert.equal(await cur(),1);await swipe(330,520,90,530);assert.equal(await cur(),2);await swipe(330,520,90,530);assert.equal(await cur(),3);await shot('passport_3');await swipe(80,520,320,510);assert.equal(await cur(),2);ok('swipe left = next, right = back');
  await swipe(200,650,190,300);assert.equal(await cur(),2);await swipe(200,520,175,522);assert.equal(await cur(),2);ok('vertical scroll and a small move do not turn');
  await swipe(80,520,320,510);await swipe(80,520,320,510);assert.equal(await cur(),1);ok('first page: swiping back stays');
  {const w=swipe(330,520,90,530);await page.evaluate(()=>new Promise(r=>{document.addEventListener('touchend',()=>setTimeout(()=>{SP.book.paint();r();},150),{once:true});}));await w;assert.equal(await cur(),2);await swipe(80,520,320,510);assert.equal(await cur(),1);ok('records arriving while a page turns do not cancel the turn');}
  console.log('ERRORS '+JSON.stringify(errs));assert.equal(errs.length,0);console.log('PASS phone-1228 entry '+n);
 }catch(e){console.log('NG '+String(e.message||e).slice(0,600));if(page)await shot('NG').catch(()=>{});process.exitCode=1;}finally{await b.close();process.exit();}
})();
