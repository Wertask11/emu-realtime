// Login part only (no emulators needed): three skies, MetaMask refuse/accept, linked wallet page, passkey, City gate.
// Entry flow: real Passport issuing (emulators), member login with fixtures, wallet signature, passkey and City gate.
// NODE_PATH=<dir with playwright-core>:backend/node_modules node tools/phase02/check-entry-flow.cjs [pc|mobile] [screenshot dir]
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ethers=require('ethers');
const mobile=process.argv[2]==='mobile',out=process.argv[3];let shots=0,passed=0;
const ok=name=>{passed++;console.log('OK '+name);};
(async()=>{
 const port=mobile?3485:3484,origin='https://localhost:'+port,member='SP-1111-1111-1111-1111',dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215';
 const wallet=ethers.Wallet.createRandom(),stranger=ethers.Wallet.createRandom();let signer=wallet,status='verified';
 const {createWalletSignatureVerifier}=require('../../backend/wallet-signature');
 // Stand-ins: LINE account chosen by `line`, Google account chosen by `google`, Stripe API on loopback with a fake test key
 const line={sub:'U'+require('node:crypto').randomBytes(16).toString('hex')},google={uid:'g'+Date.now()},used='U'+'f'.repeat(32);let paid=true;
 const sessions={},stripe=require('node:http').createServer(async(q,a)=>{let b='';for await(const c of q)b+=c;const f=new URLSearchParams(b),id=q.url.split('/')[4]?.split('?')[0];let o;
  if(q.method==='POST'&&!id){o={id:'cs_test_'+Object.keys(sessions).length,object:'checkout.session',status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/'+Object.keys(sessions).length,metadata:{orderId:f.get('metadata[orderId]')},success:f.get('success_url'),amount:f.get('line_items[0][price_data][unit_amount]'),currency:f.get('line_items[0][price_data][currency]')};sessions[o.id]=o;}
  else{o=sessions[id];if(q.url.endsWith('/expire'))o.status='expired';}a.setHeader('content-type','application/json');a.end(JSON.stringify(o));});
 await new Promise(r=>stripe.listen(0,'127.0.0.1',r));const keyFile=path.join(require('node:os').tmpdir(),'p03b-stripe-'+process.pid);fs.writeFileSync(keyFile,'sk_test_fixture',{mode:0o600});process.env.PREVIEW_STRIPE_TEST_KEY_FILE=keyFile;process.env.PREVIEW_STRIPE_TEST_PORT=String(stripe.address().port);
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',staging:require('./staging-preview.cjs').stagingPreview(port),
  passkeys:require('./preview-passkeys.cjs').previewPasskeys(':memory:'),verifyWallet:createWalletSignatureVerifier({ethers}),
  googleLink:true,lineReady:true,lineChannelId:'1',lineRedirectUri:'https://127.0.0.1:'+port+'/login/',verifyLine:async()=>{const sub=line.sub;if(line.wait)await new Promise(r=>setTimeout(r,line.wait));return {sub};},verifyToken:async t=>{if(t!=='fixture-google')throw Error('LOGIN_FAILED');return {uid:google.uid,provider:'google.com',authTime:Date.now(),expiresAt:Date.now()+3600000};},firebaseConfig:{apiKey:'x'},
  readExisting:async uid=>{if(uid==='line:'+used)return {passportId:member,addresses:[],assetWallets:[],providers:['LINE'],qualificationStatus:'unknown',legacyRecord:false};if(uid!=='wallet:'+wallet.address.toLowerCase())throw Error('EXISTING_PASSPORT_REQUIRED');
   return {passportId:member,addresses:[wallet.address],assetWallets:[],providers:['LINE','連携ウォレット'],qualificationStatus:status,legacyRecord:status==='verified'};}});
 // One-of-one test goods: put this run's item back on the shelf, in the emulator only
 const pass=mobile?19:20,stock=()=>fetch('http://127.0.0.1:8171/v1/projects/demo-schoolpark-phase02/databases/(default)/documents/mitemiru_products/pass2-no-'+pass+'?updateMask.fieldPaths=sold&updateMask.fieldPaths=reserved',{method:'PATCH',headers:{authorization:'Bearer owner','content-type':'application/json'},body:JSON.stringify({fields:{sold:{integerValue:'0'},reserved:{integerValue:'0'}}})}).then(r=>assert.ok(r.ok));
 const server=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},handler);
 await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'});let page;
 try{
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile,httpCredentials:{username:'founder',password:'fixture'}});
  await ctx.exposeFunction('fixtureSign',hex=>signer.signMessage(ethers.utils.arrayify(hex)));await ctx.exposeFunction('fixtureAddress',()=>signer.address);
  await ctx.addInitScript(()=>{window.ethereum={isMetaMask:true,request:async({method,params})=>method==='personal_sign'?window.fixtureSign(params[0]):method==='eth_chainId'?'0x89':[await window.fixtureAddress()]};});
  await ctx.route('https://access.line.me/**',x=>{const u=new URL(x.request().url());return x.fulfill({status:302,headers:{location:u.searchParams.get('redirect_uri')+'?code=fixture&state='+encodeURIComponent(u.searchParams.get('state'))}});});
  await ctx.route('https://www.gstatic.com/firebasejs/**',x=>x.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:x.request().url().includes('app.js')?'export const getApps=()=>[];export const initializeApp=()=>({});':'export const getAuth=()=>({authStateReady:async()=>{}});export class GoogleAuthProvider{setCustomParameters(){}};export const signInWithPopup=async()=>({user:{getIdToken:async()=>"fixture-google"}});'}));
  await ctx.route('https://checkout.stripe.com/**',x=>{const o=Object.values(sessions)[x.request().url().split('/').pop()];if(paid){o.payment_status='paid';o.status='complete';o.payment_intent='pi_test';}return x.fulfill({status:302,headers:{location:o.success}});});
  page=await ctx.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('response',r=>{if(r.status()===404)errors.push('404 '+r.url());});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const cdp=await ctx.newCDPSession(page);await cdp.send('WebAuthn.enable');
  const auth=async(prf=true)=>(await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,hasPrf:prf}})).authenticatorId;
  let key=await auth();
  const sent=[];page.on('request',r=>{if(r.method()==='POST')sent.push(r.postData()||'');});
  const shot=async n=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(++shots).padStart(2,'0')+'_'+n+'.jpg'),type:'jpeg',quality:80});}};
  const on=async s=>{try{await page.waitForFunction(s=>(document.body.getAttribute('data-screen')||'').startsWith(s),s);}catch{await shot('NG');throw Error('screen '+s+' but '+await page.evaluate(()=>document.body.getAttribute('data-screen')+' '+document.querySelector('.status')?.innerText));}
   await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+s);await shot(s.replace('/','_'));ok('screen '+s);};
  const me=async p=>page.evaluate(async p=>{const r=await fetch(p);return {status:r.status,...await r.json()};},p);
  const title=async which=>{await page.goto('about:blank');await page.goto(origin+'/');await on('01');await page.locator('#logoScreen').click();
   {await page.locator('.ob-brand-word').waitFor();await page.waitForTimeout(500);await page.locator('.ob-brand-word').click();await page.locator('.ob-bookfx').waitFor();ok('Emu book');await page.waitForTimeout(800);await page.mouse.click(30,200);}
   await page.locator('[data-ss-choice="'+which+'"]').click();};
  for(const m of ['morning','day','night']){await page.goto('about:blank');await page.goto(origin+'/entry/?splash='+m);await on('01/'+m);await page.waitForTimeout(1500);assert.equal(await page.locator('#logoScreen').getAttribute('data-sky'),m);assert.equal(await page.locator('.sample-ribbon').count(),0);await shot('sky_'+m);}
  await page.goto('about:blank');ok('three skies');
  const book=n=>page.locator('#sppPage'+n);
  // --- existing member
  

  const LOGIN=async st=>{status=st;signer=wallet;await title('cont');await on('08');await page.evaluate(()=>{SP.goto('08/more');});await on('08/more');await page.locator('.auth-btn',{hasText:'MetaMask'}).click();await on('09/found');};
  // 見本だけの言葉。本物の入口のどこにも出てはいけない（第二弾の購入の見本の帯だけは別）
  const BAD=/（見本）|見本データ|SAMPLE|TBD|SP-SAMP|0x12ab|0x7c40|REQ-|MIG-|1,240|2,480|受け付けました/;
  // 押せるものを全部たどる: どの画面からどの画面へ行けるか（data-go）を、本物の補正を通して調べる
  const crawl=async(name,from,skip)=>{const seen=new Map(),todo=[...from],bad=[];
   while(todo.length){const s=todo.shift();if(seen.has(s))continue;await page.evaluate(s=>{SP.goto(s);},s);await page.waitForTimeout(120);
    for(let i=0;i<25;i++){const st=await page.evaluate(()=>document.body.getAttribute('data-screen'));if(!/\/(checking|loading)$/.test(st))break;await page.waitForTimeout(150);}
    const r=await page.evaluate(()=>({at:document.body.getAttribute('data-screen'),text:document.getElementById('app').innerText,go:[...document.querySelectorAll('#app [data-go]')].filter(b=>!b.disabled&&b.getClientRects().length).map(b=>b.getAttribute('data-go'))}));
    seen.set(s,r.at);const hit=BAD.exec(r.text);if(hit&&!/^(03|04|05|06|07|34)/.test(r.at))bad.push(s+' -> '+r.at+': '+hit[0]);
    for(const g of r.go)if(g&&!skip.test(g)&&!seen.has(g))todo.push(g);}
   console.log('  '+name+': '+[...seen].map(x=>x[0]===x[1]||x[1].startsWith(x[0]+'/')?x[0]:x[0]+'→'+x[1]).join(' '));assert.deepEqual(bad,[]);ok(name+': '+seen.size+' screens, no sample left');return seen;};
  await page.route('**/city',r=>r.fulfill({body:'CITY',contentType:'text/html'}));
  const ALL=['09/link','09/new','10','10/mismatch','10/request','10/sent','13','13/limited','15','16','17','18','19','19/outside','20/emuer','21','21/sign','21/linked','22','23','23/sign','24/success','25','26','26/submit','26/s-accepted','27','28','29','30','30/legal','30/contact','31','31/hold','33/review','11/mismatch','11/multi'];
  const SKIP=/^(12|14|08\/loading|32\/making|33\/adding|33\/linking|0[3-7]|34)/;
  await LOGIN('unknown');assert.match(await page.locator('.card.white').innerText(),/まだ見つかっていません/);ok('member without a pass: said plainly');
  await page.locator('.btn.primary').first().click();await on('33/choose');await page.locator('[data-go="11/checking"]').click();await on('11/unknown');assert.match(await page.locator('main').innerText(),/まだ確認できていません/);
  await page.locator('[data-go="08/more"]').click();await on('08/more');ok('member without a pass: next step is another way in, not the sample signature');
  await LOGIN('unknown');await crawl('member',['09/found','11/unknown',...ALL],SKIP);
  await LOGIN('unknown');await page.evaluate(()=>SP.goto('11/unknown'));await on('11/unknown');await page.locator('main [data-go="30/contact"]').click();await on('30/contact');assert.equal(await page.locator('[name=topic]').inputValue(),'nft');
  await page.locator('#rlAsk [type=submit]').click();await page.getByText('返信先のメールアドレスを確かめてください').waitFor();await page.locator('[name=email]').fill('a@example.com');await page.locator('[name=text]').fill('テスト');await page.locator('#rlAsk [type=submit]').click();await page.getByText('どこにも送っていません').waitFor();assert.equal(await page.locator('[name=text]').inputValue(),'テスト');await shot('contact');await page.locator('.topbar .back').click();await on('11/unknown');ok('contact: nothing is claimed as sent, text kept, back to where it was opened');
  await page.context().clearCookies();await page.goto('about:blank');await page.goto(origin+'/entry/#/02');await on('02');await crawl('not logged in',['02','08','08/more','32/form',...ALL],SKIP);
 }catch(e){await page.screenshot({path:path.join(out||'/tmp','NG.jpg'),type:'jpeg'}).catch(()=>{});console.log('AT',await page.evaluate(()=>document.body.getAttribute('data-screen')+' '+(document.querySelector('.bk-msg')?.innerText||'')).catch(()=>''));throw e;}finally{await browser.close();server.close();stripe.close();fs.rmSync(keyFile,{force:true});}
})().then(()=>process.exit(),e=>{console.error('NG',e.message.split('\n').slice(0,6).join(' '));process.exit(1)});
