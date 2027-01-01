'use strict';
/* 本番の入口（live.cjs）を、本物の backend/server.js で通す。つなぐのは この PC の試験用データベースだけ。
   node tools/phase02/check-live-entry.cjs [pc|mobile] [写真の置き場所]
   LIVE_ROOT=<npm ci した写し> を渡すと、その中のサーバーを使う（本番と同じく、部品は backend/node_modules だけ・NODE_PATH なし） */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{fork}=require('node:child_process'),{randomBytes}=require('node:crypto');
const mobile=process.argv[2]==='mobile',out=process.argv[3],root=process.env.LIVE_ROOT||path.resolve(__dirname,'../..'),port=mobile?3496:3495,origin='http://localhost:'+port,PROJECT='demo-schoolpark-phase02',backend=process.env.FRONT?port+100:port;
const DOOR=process.env.FRONT?'/api/phase02/city/session':'/city';   // 街に入れるかを決める所。Vercel が前にあるときは、/city は枠だけのページで、だれにでも出る（2026-12-31）
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8171';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const {chromium}=require('playwright-core'),{initializeApp}=require('firebase-admin/app'),{getFirestore,Timestamp}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth'),ethers=require('ethers');
const app=initializeApp({projectId:PROJECT},'live-entry'),db=getFirestore(app);
let outsideAll=()=>[],last=()=>'',n=0,shots=0,server,err='';const ok=x=>{n++;console.log('OK '+x);},made=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
async function start(on){process.env.SCHOOLPARK_ENTRY_ORIGIN=on?origin:'';
  err='';server=fork(path.join(root,'tools/phase02/emu-test/backend.cjs'),[],{cwd:path.join(root,'backend'),env:{PATH:process.env.PATH,HOME:'/nonexistent',NODE_ENV:'test',APP_ENV:'staging',FIREBASE_PROJECT_ID:PROJECT,GCLOUD_PROJECT:PROJECT,PORT:String(backend),...(on?{SCHOOLPARK_ENTRY_ORIGIN:origin}:{}),
    FIRESTORE_EMULATOR_HOST:'127.0.0.1:8171',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'},stdio:['ignore','ignore','pipe','ipc']});
  server.stderr.on('data',d=>{err+=d;});for(let i=0;i<120;i++){try{await fetch('http://127.0.0.1:'+backend+'/healthz-none');return;}catch{await wait(250);}}throw Error('server did not start '+err.slice(-500));
}
const stop=()=>new Promise(r=>{if(!server||server.exitCode!==null)return r();server.once('exit',r);server.disconnect();});
const status=async(u,o)=>(await fetch(origin+u,{redirect:'manual',...o})).status;
(async()=>{
  const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase(),uid='wallet:'+address;let browser,page;
  try{
    // --- 切っているとき: 今の Emu のまま
    // 画面からの読み書きは、この枝の本物の決まりで確かめる。試験用データベースは「全部断る」で始まるので、ほかの試験が先に入れたかに頼らない（2026-12-28）
    {const r=await fetch('http://127.0.0.1:8171/emulator/v1/projects/'+PROJECT+':securityRules',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({rules:{files:[{name:'security.rules',content:fs.readFileSync(path.join(root,'firestore.rules'),'utf8')}]}})});if(!r.ok)throw Error('RULES_REFUSED '+(await r.text()).slice(0,300));}
    // FRONT=1: 本番と同じく、前に Vercel の代わりを置いて通す（自分のファイル → 転送）。先に static-files.cjs でファイルを置いておく
    if(process.env.FRONT)await require('./vercel-front.cjs').front({root,port,backend});
    await start(false);assert.equal(await status('/entry/'),process.env.FRONT?200:404);assert.equal(await status('/staging/api/setup/me'),404);assert.equal(await status('/city-emu/enter'),404);
    const plain=await (await fetch(origin+'/')).text();assert.match(plain,/logoScreen/);await stop();ok('switched off: no entry, the existing Emu as it is');
    // --- 入れたとき
    await start(true);assert.equal(await (await fetch(origin+'/',{headers:{'sec-fetch-dest':'iframe'}})).text(),plain);{const r=await fetch(origin+'/',{redirect:'manual',headers:{'sec-fetch-dest':'document','sec-fetch-site':'none'}});assert.equal(r.status,307);assert.equal(r.headers.get('location'),origin+'/entry/');}ok('switched on: the address opens the new entry; inside the City frame the existing Emu page is byte for byte the same');
    const e=await fetch(origin+'/entry/'),h=await e.text();assert.equal(e.status,200,err.slice(-400));assert.match(h,/data-live="1"/);assert.ok(!e.headers.get('www-authenticate'));ok('entry page is served, no demo password');
    for(const d of ['terms','privacy','tokushoho'])assert.equal(await status('/entry/legal/'+d+'.html'),200);assert.equal(await status('/entry/legal/index.html'),404);ok('terms come from the published pages');
    // 監査 A1-006・008: 本番の Vercel の設定どおりの行き先で、お問い合わせが保存先に 1 件だけ残る
    {const rule=require(path.join(root,'frontend/vercel.phase02.json')).rewrites.find(r=>r.source==='/api/contact');assert.equal(rule.destination,'https://emu-realtime.onrender.com/api/contact');const mark='check '+randomBytes(8).toString('hex'),r=await fetch(origin+new URL(rule.destination).pathname,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'nft',email:'check@example.invalid',name:'試験',message:mark})}),v=await r.json();assert.equal(r.status,200,JSON.stringify(v));assert.equal(v.success,true);
     const rows=(await db.collection('contact_submissions').get()).docs.filter(d=>JSON.stringify(d.data()).includes(mark));assert.equal(rows.length,1);await rows[0].ref.delete();ok('a contact form sent through the published address is saved once and can be read back');}
    assert.equal(await status('/api/phase02/wallet/nonce',{method:'POST',headers:{'content-type':'application/json',origin:'https://evil.example'},body:JSON.stringify({address})}),403);ok('another site cannot start a login');
    assert.ok([401,403].includes(await status(DOOR)));assert.equal(await status('/api/phase02/emu/open',{method:'POST',headers:{'content-type':'application/json',origin},body:'{"screen":"home"}'}),401);ok('not logged in: City and Emu refused');
    const cfg=await (await fetch(origin+'/api/phase02/auth-config')).json();assert.equal(cfg.line,false);assert.equal(cfg.sale,false);ok('LINE and the sale stay closed until their settings exist');

    browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio']});
    const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile});
    // 2026-12-25: 画面（ブラウザ）からも、この PC の外へは出さない。通すのは部品の読み込み（GET）だけ。今の Emu の画面は本番の宛先を持っているため
    const outside=[];outsideAll=()=>outside;const LIB=/^https:\/\/(www\.gstatic\.com\/firebasejs|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)\//;
    await ctx.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname)&&/^https?:$/.test(u.protocol),r=>{const q=r.request();if(q.method()==='GET'&&LIB.test(q.url()))return r.continue();outside.push(q.method()+' '+q.url().split('?')[0].slice(0,150));return r.abort();});
    // 今の Emu の画面の宛先を、この PC のサーバーと試験用データベースに書き換えて渡す（ファイルは変えない。City とのつなぎ役 city-open.js は本番のもののまま）
    const {text:toLocal}=require('./emu-test/transform.cjs'),JS='text/javascript; charset=utf-8',from=(v,f)=>`https://www.gstatic.com/firebasejs/${v}/${f}`;
    const local={'firebase-app.js':v=>`export * from "${from(v,'firebase-app.js')}";`,
      'firebase-auth.js':v=>`import * as m from "${from(v,'firebase-auth.js')}";export * from "${from(v,'firebase-auth.js')}";const done=new WeakSet(),fix=a=>{if(!done.has(a)){done.add(a);try{m.connectAuthEmulator(a,'http://127.0.0.1:9099',{disableWarnings:true});}catch(e){console.error('EMULATOR',e.code);}}return a;};export const getAuth=app=>fix(m.getAuth(app));export const initializeAuth=(app,o)=>fix(m.initializeAuth(app,o));`,
      'firebase-firestore.js':v=>`import * as m from "${from(v,'firebase-firestore.js')}";export * from "${from(v,'firebase-firestore.js')}";const kept=new WeakMap();export const initializeFirestore=(app,s)=>{const d=m.initializeFirestore(app,{...s,host:'127.0.0.1:8171',ssl:false});kept.set(app,d);return d;};export const getFirestore=app=>kept.get(app)||initializeFirestore(app,{});`};
    await ctx.route(u=>u.origin===origin&&/^\/(__city\/firebase\/.*|[^/]*\.(html|js)|)$/.test(u.pathname),async r=>{const u=new URL(r.request().url()),m=/^\/__city\/firebase\/([\d.]+)\/(.+)$/.exec(u.pathname);
      if(m)return local[m[2]]?r.fulfill({contentType:JS,body:local[m[2]](m[1])}):r.abort();
      const a=await r.fetch({maxRedirects:0}).catch(()=>null);if(!a)return r.abort();if(a.status()!==200)return r.fulfill({response:a});
      return r.fulfill({response:a,body:toLocal(await a.text(),origin)});});
    await ctx.route(u=>u.origin===origin&&u.pathname.startsWith('/v1/projects/'),async r=>{const a=await r.fetch({url:'http://127.0.0.1:8171'+r.request().url().slice(origin.length)}).catch(()=>null);return a?r.fulfill({response:a,status:a.status()===404?200:a.status(),body:a.status()===404?'{}':await a.body()}):r.abort();});   // 文書がないときの 404 は、画面の部品の 404 と分ける
    await ctx.routeWebSocket(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),w=>{outside.push('WS '+w.url().split('?')[0]);w.close();});
    await ctx.exposeFunction('fixtureSign',hex=>wallet.signMessage(ethers.utils.arrayify(hex)));await ctx.exposeFunction('fixtureAddress',()=>wallet.address);
    await ctx.addInitScript(()=>{if(window===top)window.ethereum={isMetaMask:true,request:async({method,params})=>method==='personal_sign'?window.fixtureSign(params[0]):method==='eth_chainId'?'0x89':[await window.fixtureAddress()]};});
    page=await ctx.newPage();page.setDefaultTimeout(25000);const errors=[];page.on('pageerror',x=>{errors.push(x.message);if(process.env.WHERE)console.log('PAGEERROR '+page.url()+' '+String(x.stack).slice(0,400));});const api=[];page.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/'))r.text().then(t=>api.push(r.status()+' '+r.url().slice(origin.length)+' '+t.slice(0,160)),()=>{});});last=()=>api.slice(-4).join('\n');page.on('response',r=>{if(r.status()===404&&r.url().startsWith(origin))errors.push('404 '+r.url());});
    const cdp=await ctx.newCDPSession(page);await cdp.send('WebAuthn.enable');await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,hasPrf:true}});
    const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(++shots).padStart(2,'0')+'_'+x+'.jpg'),type:'jpeg',quality:80});}};
    const TEST=/確認用|見本|テスト用|テスト決済|試験用|3443/;
    const noWeb3=(t,s)=>{const m=/ウォレット|ブロックチェーン|NFT|Polygon|トークン|ガス代|秘密鍵|ステーブルコイン/.exec(t);assert.ok(!m,'Web3 の言葉 '+s+': '+(m&&t.slice(Math.max(0,m.index-40),m.index+40)));};   // 2026-12-31 創業者「Web3の単語は消して、ユーザーに意識させないで」
    const on=async s=>{try{await page.waitForFunction(s=>(document.body.getAttribute('data-screen')||'').startsWith(s),s);}catch{await shot('NG');throw Error('screen '+s+' but '+await page.evaluate(()=>location.pathname+' '+document.body.getAttribute('data-screen')+' '+document.body.innerText.slice(0,300)));}
      await wait(400);const t=await page.evaluate(()=>document.body.innerText),m=TEST.exec(t);assert.ok(!m,'test wording on '+s+': '+(m&&t.slice(Math.max(0,m.index-40),m.index+40)));if(!s.startsWith('30'))noWeb3(t,s);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+s);await shot(s.replace('/','_'));ok('screen '+s);};
    const get=p=>page.evaluate(async p=>{const r=await fetch(p,{cache:'no-store'});return {status:r.status,...await r.json().catch(()=>({}))};},p),post=(p,b)=>page.evaluate(async([p,b])=>{const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})});return {status:r.status,...await r.json().catch(()=>({}))};},[p,b]);
    const go=async h=>{await page.goto('about:blank');await page.goto(origin+'/entry/?bare=1#/'+h);};
    // 規約・販売準備中
    await go('30/legal');await on('30/legal');await page.locator('#lgBody h2').first().waitFor();await page.locator('[data-legal=tokushoho]').first().click();await page.waitForFunction(()=>/2,000円（税込）/.test(document.querySelector('#lgBody').innerText));await shot('legal');
    assert.ok(!/OpenSea（/.test(await page.locator('#lgBody').innerText()));assert.equal(await page.evaluate(()=>document.querySelectorAll('#lgBody script,#lgBody style,#lgBody a[href^=http]').length),0);ok('terms are read inside the screen');
    await go('06/default');await on('06');assert.match(await page.evaluate(()=>document.body.innerText),/準備中/);ok('second pass: shown as in preparation, nothing to buy');
    // --- 発行
    await go('32/form');await on('32/form');await page.locator('#ppName').fill('はなこ');await page.locator('#ppGo').click();await on('32/issued');
    const me=await get('/staging/api/setup/me');assert.match(me.schoolParkId,/^SP-/);assert.equal(me.displayName,'はなこ');assert.match(me.innerWallet,/^0x[0-9a-f]{40}$/);ok('a Passport and its own wallet are issued');
    const link=(await db.collection('sp_identities').doc(me.schoolParkId).get());assert.ok(link.exists,'identity record');ok('the Passport is in the same identity records as the existing Emu');
    assert.notEqual((await get(DOOR)).status,200);ok('no official pass: the City does not open');
    // 発行した人のウォレットに公式パスの記録があれば、City に入れる
    let tk=(await post('/staging/api/setup/city-ticket')).ticket;await post('/api/phase02/city/enter-new',{ticket:tk});assert.notEqual((await get(DOOR)).status,200);ok('a one-time ticket alone does not open the City');
    // 公式パスがない人: メイン画面・実績・今までの Emu（閉める日まで）・Inquiry OS は開ける。オープンチャットと街は開けない
    const no=await get('/api/phase02/city/session');assert.equal(no.status,403);assert.match(no.reason,/^pass_/);assert.equal((await get('/api/phase02/city/deeds')).status,200);assert.equal((await get('/api/phase02/city/chat')).status,403);
    for(const s of ['inquiry','home'])assert.match((await post('/api/phase02/emu/open',{screen:s})).url||'',/\/city-emu\/enter\?t=/);
    if(process.env.FRONT){await page.goto(origin+'/city');await page.locator('#city-hub [data-pin=city] span').waitFor({timeout:30000});await page.waitForFunction(id=>document.querySelector('.hub-id').textContent===id,me.schoolParkId);assert.match(await page.locator('[data-f=pass]').innerText(),/まだありません/);
      await page.locator('#city-hub [data-pin=city]').evaluate(b=>b.click());await page.locator('.hub-say button').first().click();await page.getByText('Emu forS に入るには、公式パスが必要です').waitFor();assert.equal(await page.locator('#city iframe').count(),0);await shot('hub_nopass');await page.locator('.hub-door a').first().click();await page.waitForURL('**/entry/#/04/p2');await page.locator('.bt-card [data-boot=enter]').waitFor({timeout:20000});await shot('pass2_nopass');}ok('without a pass: the main screen, achievements, the earlier Emu and Inquiry OS open; the City and the chat do not');
    for(const [u,b] of [['quests',{}],['quest',{what:'accept',id:'MC-04:1'}]]){const q=await post('/staging/api/setup/'+u,b);assert.ok([403,503].includes(q.status),JSON.stringify(q));}ok('without a pass, the City requests cannot be read or accepted');
    await db.collection('paid_users').doc(me.innerWallet).set({address:me.innerWallet,test:true});made.push(['paid_users',me.innerWallet]);
    tk=(await post('/staging/api/setup/city-ticket')).ticket;let en=await post('/api/phase02/city/enter-new',{ticket:tk});assert.equal(en.status,200,JSON.stringify(en));assert.equal((await get('/api/phase02/me')).passportId,me.schoolParkId);assert.equal((await get(DOOR)).status,200);ok('new member with a pass: the City opens');
    // Inquiry OS（別の担当の画面。INQUIRY_HTML で渡す）との通し: パスキーの人が City に入り、「Emu」を押し、同じブラウザで開く
    if(process.env.INQUIRY_HTML){const html=toLocal(fs.readFileSync(process.env.INQUIRY_HTML,'utf8'),origin),open=async()=>{const q=await ctx.newPage();await q.route('**/inquiry-connect.html',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));await q.goto(origin+'/inquiry-connect.html#state='+'a'.repeat(43));return q;};
      let q=await open();await q.getByText('先に、Emu forSにログインしてください').waitFor();assert.equal(await q.locator('#go').isVisible(),false);await q.close();ok('Inquiry OS page before Emu was opened: asks to log in');
      await page.goto(origin+'/city');await page.locator('#city-hub [data-pin=city] span').click({timeout:75000});await page.locator('.hub-say button').first().click();await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:75000});await page.evaluate(()=>SPCityHud.openEmu('effort'));await page.waitForFunction(()=>document.querySelector('iframe[name="city-emu"]')?.classList.contains('is-ready'),null,{timeout:60000});
      q=await open();await q.locator('#go').waitFor({timeout:20000});assert.equal((await q.locator('#go').innerText()).trim(),'Inquiry OSに入る');if(out)await q.screenshot({path:path.join(out,'inquiry.jpg'),type:'jpeg'});await q.close();await page.goto(origin+'/city-emu/leave');await page.waitForURL('**/entry/**');await page.goto(origin+'/entry/?bare=1');ok('passkey person: City, the proofs window, then the Inquiry OS page shows "Inquiry OSに入る"');}

    assert.equal((await post('/api/phase02/city/enter-new',{ticket:tk})).status,403);await post('/api/phase02/logout');ok('the ticket works once');
    await stop();await start(true);assert.equal((await get('/staging/api/setup/me')).schoolParkId,me.schoolParkId);ok('a server restart does not log people out');
    await post('/staging/api/setup/logout');assert.equal((await get('/staging/api/setup/me')).status,401);
    await go('08/default');await page.waitForFunction(()=>/^08/.test(document.body.getAttribute('data-screen')||''));await page.evaluate(()=>SP.goto('08'));await on('08/default');
    assert.equal(await page.locator('.auth-btn',{hasText:'LINE'}).first().isDisabled(),true);ok('LINE button waits for its registration');
    {const k=page.locator('.auth-btn',{hasText:/パスポート|パスキー/}).first();if(!await k.count()){await page.locator('[data-go="08/more"]').click();}await page.locator('.auth-btn',{hasText:/パスポート|パスキー/}).first().click();}
    await on('11/');assert.equal((await get('/staging/api/setup/me')).schoolParkId,me.schoolParkId);ok('signed in again with the device: the same Passport');await post('/staging/api/setup/logout');
    // --- 今の会員（公式パスを持つ人）
    await getAuth(app).createUser({uid});
    await db.collection('ches_accounts').doc(uid).set({uid,walletAddress:address,provider:'wallet',displayName:'会員の試験',createdAt:Timestamp.now()});made.push(['ches_accounts',uid]);
    await db.collection('paid_users').doc(address).set({address,test:true});made.push(['paid_users',address]);await db.collection('user_profiles').doc(address).set({displayName:'会員の試験'});made.push(['user_profiles',address]);
    const identity=require('../../backend/identity').createIdentity({db,ethers}),{spid}=await identity.resolveForUid(uid,{provider:'wallet',providerSub:address,signInProvider:'custom'});
    await go('08/more');await on('08/more');await page.locator('.auth-btn',{hasText:'MetaMask'}).click();await on('11/holder');assert.ok((await page.evaluate(()=>document.body.innerText)).includes(spid));ok('existing member: the same number as today');
    const t0=Date.now();await page.waitForURL('**/city');ok('a holder goes on to the City by itself');
    // メイン画面（地球儀）: パスポートの番号、オープンチャット、実績。本物のサーバーと試験用データベースで
    await page.locator('#city-hub [data-pin=city] span').waitFor({timeout:30000});await page.waitForFunction(id=>document.querySelector('.hub-id').textContent===id,spid);await shot('hub');
    {const book=()=>page.frames().find(f=>/card=1/.test(f.url()));noWeb3(await page.locator('#city-hub').innerText(),'main screen');await page.click('.hub-r [data-page="2"]');await page.locator('.hub-book.is-open').waitFor({timeout:30000});await page.waitForFunction(()=>{const f=document.querySelector('.hub-book iframe').contentDocument;return !!f.querySelector('.spp-page:not([hidden])');});for(const i of [2,3,4,5,1]){if(i!==2)await book().locator('.spp-dots [data-bk="go:'+i+'"],.spp-tab[data-bk="go:'+i+'"]').locator('visible=true').first().click();await wait(1000);assert.equal(await book().evaluate(()=>document.body.dataset.screen),'35/p'+i);noWeb3(await book().evaluate(()=>document.body.innerText),'passport '+i);await shot('book_'+i);}
      assert.ok((await book().evaluate(()=>document.body.innerText)).includes(spid));await book().locator('[data-bk=close]').locator('visible=true').first().click();await page.waitForFunction(()=>!document.querySelector('.hub-book').classList.contains('is-open'));ok('the passport turns its pages on the main screen, all five, with no Web3 words');}assert.equal(await page.locator('#cityEmu').count(),0);ok('the main screen shows the globe and the same Passport number');
    await page.click('[data-hub=chat]');await page.fill('.oc-card input','はじめまして。'+n);await page.click('.oc-card form button');await page.locator('.oc-card li.is-mine p').last().waitFor();made.push(...(await db.collection('phase02_city_chat').get()).docs.map(d=>['phase02_city_chat',d.id]));const talk=await get('/api/phase02/city/chat');assert.equal(talk.status,200);assert.ok(!JSON.stringify(talk).includes(spid));
    assert.equal((await post('/api/phase02/city/chat',{text:'https://example.com'})).status,400);await page.click('.oc-x');ok('open chat: free text is kept, links are refused, no Passport number is returned');
    const did=await get('/api/phase02/city/deeds');assert.equal(did.status,200);assert.ok(Array.isArray(did.emu));ok('the achievements answer');
    assert.match((await post('/api/phase02/emu/open',{screen:'inquiry'})).url||'',/\/city-emu\/enter\?t=[\w-]{43}&open=inquiry$/);ok('Inquiry OS opens as the same person');
    if(process.env.LIVE_CITY!=='0'){await page.locator('#city-hub [data-pin=city]').evaluate(b=>b.click());await page.locator('.hub-say button').first().click();const log=[];page.on('console',m=>log.push(m.type()+' '+m.text().slice(0,200)));page.on('response',r=>{if(r.status()>=400)log.push(r.status()+' '+r.url().slice(0,140));});page.on('requestfailed',r=>log.push('FAILED '+r.url().slice(0,140)+' '+r.failure()?.errorText));try{await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:75000});}catch(x){await shot('NG_city');throw Error('City did not start: '+page.url()+' '+await page.evaluate(()=>document.body.innerText.slice(0,300))+'\n'+log.slice(-25).join('\n'));}ok('pass confirmed, City entered in '+((Date.now()-t0)/1000).toFixed(1)+'s');await wait(3000);await shot('city');}
    const text=await page.evaluate(()=>document.body.innerText);assert.ok(!TEST.test(text),'test wording in the City');
    const books=await get('/api/phase02/city/books');assert.equal(books.status,200);assert.ok(Array.isArray(books.books));const feed=await get('/api/phase02/city/feed');assert.equal(feed.status,200);ok('City functions answer: books '+books.books.length);
    // --- City から今の Emu を、同じ人で
    if(process.env.LIVE_CITY!=='0'){
      const flog=[];page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')flog.push(m.text().slice(0,180));});page.on('requestfailed',r=>flog.push('FAILED '+r.url().slice(0,120)));
      await page.evaluate(()=>SPCityHud.openEmu('calendar'));const f=await (async()=>{for(let i=0;i<120;i++){const f=page.frames().find(f=>f!==page.mainFrame()&&f.url()===origin+'/');if(f)return f;await wait(500);}throw Error('Emu frame: '+page.frames().map(f=>f.url()).join(' '));})();
      await f.waitForFunction(u=>localStorage.getItem('ches_uid')===u,uid);await page.waitForFunction(()=>document.querySelector('iframe[name="city-emu"]')?.classList.contains('is-ready'),null,{timeout:30000}).catch(async x=>{await shot('NG_emu');throw Error('Emu not ready '+JSON.stringify(await f.evaluate(()=>({open:sessionStorage.getItem('cityOpen'),attr:document.documentElement.getAttribute('data-city-open'),cls:document.documentElement.className.slice(0,200),name:window.name,script:!!document.querySelector('script[src="/city-open.js"]'),fns:[typeof window.openKnowledgeHome,typeof window.fbLib,typeof window.db],body:document.body.className.slice(0,200)}))).slice(0,900)+'\n'+flog.slice(-14).join('\n'));});await wait(1500);await shot('emu');ok('the existing Emu opens over the City as the same person');
    }
    // 監査 A1-004: パスポートなどを閉じるとき、先に資格を聞き直す。失効していれば「閉じた」ではなく「終わり」を先に送る
    if(process.env.LIVE_CITY!=='0'){
      await page.reload();await page.locator('#city-hub [data-pin=city]').evaluate(b=>b.click());await page.locator('.hub-say button').first().click();await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:180000});await wait(3000);const app=page.frames().find(f=>f.url().includes('/city-app/'));await app.evaluate(()=>{window.__ops=[];addEventListener('message',e=>{if(e.data&&e.data.v===1)__ops.push(e.data.op);});});
      const asked=[];page.on('request',r=>{if(r.url().endsWith('/api/phase02/city/session'))asked.push(Date.now());});
      const openClose=async between=>{await app.evaluate(()=>{__ops.length=0;});await page.click('#cityProfile');await page.click('#cityMenu [data-hud=passport]');await app.waitForFunction(()=>__ops.includes('opened'),null,{timeout:30000});await wait(1500);await between();const n=asked.length;await app.evaluate(()=>{__ops.length=0;});await page.evaluate(()=>document.getElementById('close-panel').click());await app.waitForFunction(()=>__ops.some(x=>x==='closed'||x==='exit'),null,{timeout:20000}).catch(()=>{});return {ops:await app.evaluate(()=>__ops.slice()).catch(()=>['(frame gone)']),asked:asked.length-n};};
      let r=await openClose(async()=>{});assert.equal(r.ops.find(x=>x==='closed'||x==='exit'),'closed');assert.ok(r.asked>=1);ok('closing a panel asks the server first, then says closed');
      await page.evaluate(()=>{window.__sent=[];const f=document.querySelector('#city iframe').contentWindow,o=f.postMessage.bind(f);f.postMessage=(m,...a)=>{if(m&&m.v===1)__sent.push(m.op+(m.reason?':'+m.reason:''));return o(m,...a);};});
// 資格を確かめられない（名簿から消え、Polygon にもつながらない）: 閉じるが、確かめられるまで操作は戻らない。確かめられたら自分で戻る
      const held=await db.collection('paid_users').doc(address).get();r=await openClose(async()=>{await held.ref.delete();await page.evaluate(()=>{__sent.length=0;});});assert.equal(r.ops.find(x=>x==='closed'||x==='exit'),'closed');await wait(4000);
      const state=()=>app.evaluate(()=>__states.slice());await app.evaluate(()=>{window.__states=[];addEventListener('message',e=>{if(e.data&&e.data.op==='session')__states.push(e.data.state);});});await wait(4000);assert.ok(!(await state()).includes('entered'));await held.ref.set(held.data());await app.waitForFunction(()=>__states.includes('entered'),null,{timeout:90000});ok('the pass cannot be confirmed: the panel closes but the City stays held, and comes back by itself once it is confirmed');
      // 失効とはっきり答えたとき: 「閉じた」は送らず「終わり」を送って City を外す
      await openClose(async()=>{await page.route('**/api/phase02/city/session',x=>x.fulfill({status:403,json:{allowed:false,state:'revoked',roles:[],reason:'pass_none'}}));await page.evaluate(()=>{__sent.length=0;});});const sent=await page.evaluate(()=>__sent);assert.ok(sent.some(x=>x.startsWith('exit:')),sent.join());assert.ok(!sent.includes('closed'),sent.join());assert.equal(await page.locator('#city iframe').count(),0);await page.unroute('**/api/phase02/city/session');ok('the pass was given up while a panel was open: the City ends ('+sent.join()+'), it never says closed');
    }
    const bad=await (await fetch(origin+'/city-emu/enter?t=xxxxxxxxxxxxxxxxxxxxxxxx&open=home'));assert.equal(bad.status,403);ok('a made-up ticket does not open the Emu');
    await post('/api/phase02/logout');assert.notEqual((await get(DOOR)).status,200);ok('logged out: the City is closed again');
    assert.deepEqual(errors.filter(x=>!/net::|Failed to fetch|NetworkError/.test(x)),[]);ok('no page errors');
    console.log('LIVE_ENTRY_DONE '+n);
  }catch(x){if(process.env.SHOW_OUTSIDE)console.log('OUTSIDE\n'+[...new Set(outsideAll())].join('\n'));console.log('NG '+String(x.stack||x)  .slice(0,1500)+'\n'+last()+'\n'+err.slice(-900));process.exitCode=1;}
  finally{for(const [c,id] of made)await db.collection(c).doc(id).delete().catch(()=>{});if(browser)await browser.close();await stop();process.exit(process.exitCode||0);}
})();
