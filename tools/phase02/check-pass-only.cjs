'use strict';
/* 公式パスをいま持っている人だけが Emu forS を使えること（2026-12-29 創業者の決まり）を、本物の backend/server.js と本物の画面で確かめる。
   公式パス・無料・ゲストの 3 通り。つなぐのはこの PC の試験用データベースと、Polygon の代役だけ。
   node tools/phase02/check-pass-only.cjs pc|mobile [写真の置き場所]     PART=server|free|pass|mid|fail（fail＝入口の起動に失敗したとき。画面は使わない。mid＝入口は開いたが、まだ閉めていない期間。別々に、同時に流せる。無ければ全部）
      RULES=<firestore.rules>: 別の規則で流す（1/13 の規則案を、日時だけ過去にした写しなど）
      FRONT=1: 前に Vercel の代わり（本物の middleware.js）を置く */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{fork}=require('node:child_process'),{randomBytes}=require('node:crypto');
const mobile=process.argv[2]==='mobile',out=process.argv[3],root=path.resolve(__dirname,'../..'),PART=process.env.PART||'',port=(mobile?3530:3520)+({free:2,pass:4,mid:6,fail:8}[PART]||0),origin='http://localhost:'+port,backend=process.env.FRONT?port+100:port,PROJECT='demo-schoolpark-phase02';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8171';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const {chromium}=require('playwright-core'),{initializeApp}=require('firebase-admin/app'),{getFirestore,Timestamp}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth'),ethers=require('ethers');
const app=initializeApp({projectId:PROJECT},'pass-only'),db=getFirestore(app),auth=getAuth(app);
let n=0,shots=0,server,err='',browser,page,last=()=>'',outsideAll=()=>[];const ok=x=>{n++;console.log('OK '+x);},made=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
// --- Polygon の代役。down で「読めない」、holders で「チェーンで持っている人」
const chain={down:false,holders:new Set()},rpcPort=port+200;
const rpc=http.createServer((q,s)=>{let b='';q.on('data',c=>b+=c).on('end',()=>{if(chain.down){s.writeHead(500);return s.end();}const one=m=>{const w=v=>ethers.utils.hexZeroPad(ethers.utils.hexlify(v),32).slice(2);let r=null;
  if(m.method==='eth_chainId')r='0x89';else if(m.method==='eth_blockNumber')r='0x64';else if(m.method==='eth_getBlockByNumber')r={number:'0x64',hash:'0x'+'11'.repeat(32),parentHash:'0x'+'10'.repeat(32),timestamp:'0x65000000',nonce:'0x0000000000000000',difficulty:'0x0',gasLimit:'0x1c9c380',gasUsed:'0x0',miner:'0x'+'00'.repeat(20),extraData:'0x',transactions:[]};
  else if(m.method==='eth_call'){const d=m.params[0].data,sel=d.slice(0,10),has=a=>chain.holders.has('0x'+a.slice(-40).toLowerCase())?1:0;
    if(sel==='0x4e1273f4'){const [who]=ethers.utils.defaultAbiCoder.decode(['address[]','uint256[]'],'0x'+d.slice(10));r='0x'+w(32)+w(who.length)+who.map(a=>w(has(a))).join('');}else r='0x'+w(sel==='0x00fdd58e'?has(d.slice(10,74)):0);}
  return {jsonrpc:'2.0',id:m.id,result:r};};const m=JSON.parse(b);s.setHeader('content-type','application/json');s.end(JSON.stringify(Array.isArray(m)?m.map(one):one(m)));});});
async function start(env){
  err='';server=fork(path.join(root,'tools/phase02/emu-test/backend.cjs'),[],{cwd:path.join(root,'backend'),env:{PATH:process.env.PATH,HOME:'/nonexistent',NODE_ENV:'test',APP_ENV:'staging',FIREBASE_PROJECT_ID:PROJECT,GCLOUD_PROJECT:PROJECT,PORT:String(backend),POLYGON_RPC_URL:'http://127.0.0.1:'+rpcPort,...env,
    FIRESTORE_EMULATOR_HOST:'127.0.0.1:8171',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'},stdio:['ignore','ignore','pipe','ipc']});
  for(const k of ['SCHOOLPARK_ENTRY_ORIGIN','SCHOOLPARK_ENTRY_FROM'])if(env[k])process.env[k]=env[k];else delete process.env[k];   // Vercel の代わりが見る分
  server.stderr.on('data',d=>{err+=d;});for(let i=0;i<120;i++){try{await fetch('http://127.0.0.1:'+backend+'/healthz-none');return;}catch{await wait(250);}}throw Error('server did not start '+err.slice(-500));
}
const stop=()=>new Promise(r=>{if(!server||server.exitCode!==null)return r();server.once('exit',r);server.disconnect();});
const ON={SCHOOLPARK_ENTRY_ORIGIN:origin},CLOSED={...ON,SCHOOLPARK_PASS_ONLY_FROM:'2026-01-01T00:00:00+09:00'},iso=ms=>new Date(Date.now()+ms).toISOString().replace(/\.\d+Z$/,'Z');
async function person(kind,over={}){
  const w=ethers.Wallet.createRandom(),address=w.address.toLowerCase(),uid='wallet:'+address;await auth.createUser({uid});
  await db.collection('ches_accounts').doc(uid).set({uid,walletAddress:address,provider:'wallet',displayName:kind,createdAt:Timestamp.now()});await db.collection('user_profiles').doc(address).set({displayName:kind});made.push(['ches_accounts',uid],['user_profiles',address]);
  const identity=require('../../backend/identity').createIdentity({db,ethers}),{spid}=await identity.resolveForUid(uid,{provider:'wallet',providerSub:address,signInProvider:'custom'});
  if(over.pass){await db.collection('paid_users').doc(address).set({address,test:true});made.push(['paid_users',address]);}
  const r=await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=x',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:await auth.createCustomToken(uid,{provider:'wallet',address}),returnSecureToken:true})})).json();
  return {kind,wallet:w,address,uid,spid,token:r.idToken};
}
async function call(method,p,who,body){const r=await fetch('http://127.0.0.1:'+backend+p,{method,redirect:'manual',headers:{...(who?{authorization:'Bearer '+who.token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {...await r.json().catch(()=>({})),status:r.status,loc:r.headers.get('location')};}
const nav=async(p,h={})=>{const r=await fetch(origin+p,{redirect:'manual',headers:{'sec-fetch-dest':'document','sec-fetch-site':'none',...h}});return {status:r.status,to:r.headers.get('location'),cookie:r.headers.get('set-cookie'),text:await r.text()};};
/* server.js に書いてある受け口を全部。運営だけの鍵で守られているもの以外は、パスの無い人を断るはず */
const OPENED=/^\/api\/(emu\/tickets|auth|camellia-auth|identity|phase02|contact|client-errors|schoolpark\/(entry-status|access|proofs|effort|inquiry))/;
const mounts=[...fs.readFileSync(path.join(root,'backend/server.js'),'utf8').matchAll(/^\s*app\.(use|get|post|delete)\(["'](\/(?:api|upload)[^"']*)["']/gm)].map(m=>[m[1]==='use'?'GET':m[1].toUpperCase(),m[2].replace(/:\w+/g,'x')+(m[1]==='use'?'/anything':'')]).filter(([,p])=>p!=='/api/anything');
(async()=>{
  await new Promise(r=>rpc.listen(rpcPort,'127.0.0.1',r));const file=fs.readFileSync(path.join(root,'frontend/public/index.html'),'utf8');
  try{
    {const r=await fetch('http://127.0.0.1:8171/emulator/v1/projects/'+PROJECT+':securityRules',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({rules:{files:[{name:'security.rules',content:fs.readFileSync(process.env.RULES||path.join(root,'firestore.rules'),'utf8')}]}})});assert.equal(r.status,200);}
    if(process.env.FRONT)await require('./vercel-front.cjs').front({root,port,backend});
    const pass=await person('公式パスの人',{pass:true}),free=await person('無料の人'),sub=await person('月額だけの人'),gift=await person('特典だけの人');
    const guestToken=(await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x',{method:'POST',headers:{'content-type':'application/json'},body:'{"returnSecureToken":true}'})).json()).idToken,guest={token:guestToken};
    await db.collection('subscriptions').doc(sub.uid).set({plan:'light',status:'active',currentPeriodEnd:new Date(Date.now()+9e8)});await db.collection('entitlements').doc(gift.uid).set({uid:gift.uid,plan:'plus',source:'admin',startsAt:new Date(Date.now()-1000)});made.push(['subscriptions',sub.uid],['entitlements',gift.uid]);
    if(!PART||PART==='fail'){
    // --- 0. 入口（live.cjs）の起動に失敗したとき（監査 A1R-002）。a: 起動の途中で失敗 ／ b: 住所の書きまちがい
    const open=async who=>{assert.equal((await nav('/')).text,file);assert.equal((await nav('/')).status,200);assert.notEqual((await call('GET','/api/ranking',who)).error,'PASS_REQUIRED');assert.notEqual((await call('GET','/api/ranking')).error,'PASS_REQUIRED');assert.notEqual((await call('POST','/api/billing/checkout',who,{plan:'light'})).error,'SUBSCRIPTIONS_PAUSED');assert.equal((await call('GET','/api/billing/features')).subscriptionsPaused,undefined);assert.equal((await call('GET','/api/schoolpark/entry-status',who)).entry,undefined);};
    for(const [name,bad] of [['start-up error',{...ON,LIVE_FAIL_TEST:'1'}],['wrong address in the setting',{SCHOOLPARK_ENTRY_ORIGIN:origin+'/x'}]]){
      const failed=()=>assert.match(err,/入口を始められません/);
      await start({...bad,SCHOOLPARK_ENTRY_FROM:iso(3600000),SCHOOLPARK_PASS_ONLY_FROM:iso(7200000)});failed();await open(free);assert.equal((await nav('/entry/')).status,404);await stop();ok(name+', before the opening time: as today');
      await start({...bad,SCHOOLPARK_ENTRY_FROM:iso(-3600000),SCHOOLPARK_PASS_ONLY_FROM:iso(3600000)});failed();assert.equal((await nav('/')).text,file);assert.notEqual((await call('GET','/api/ranking',free)).error,'PASS_REQUIRED');for(const p of ['checkout','change-plan'])assert.equal((await call('POST','/api/billing/'+p,free,{plan:'light'})).error,'SUBSCRIPTIONS_PAUSED');assert.equal((await call('GET','/api/billing/features')).subscriptionsPaused,true);await stop();ok(name+', opened but not closed: the plan sale is stopped, nobody is closed out, the top page does not move');
      await start({...bad,SCHOOLPARK_ENTRY_FROM:iso(-7200000),SCHOOLPARK_PASS_ONLY_FROM:iso(-3600000)});failed();assert.equal((await nav('/')).status,200);assert.equal((await nav('/')).text,file);
      for(const who of [null,guest,free,sub,gift])assert.equal((await call('GET','/api/ranking',who)).error,'PASS_REQUIRED');assert.ok(!['PASS_REQUIRED','ACCESS_CHECK_FAILED'].includes((await call('GET','/api/ranking',pass)).error));for(const who of [free,sub,pass])assert.equal((await call('POST','/api/billing/checkout',who,{plan:'light'})).error,'SUBSCRIPTIONS_PAUSED');
      for(const p of ['/api/billing/status','/api/identity/me','/api/schoolpark/proofs/mine'])assert.ok(!['PASS_REQUIRED','ACCESS_CHECK_FAILED'].includes((await call('GET',p,sub)).error),p);ok(name+', after the closing time: still closed for people without a pass, open for the pass holder, the plan sale still stopped');
      const c=await person('チェーンの人'),u=await person('読めない人');chain.holders.add(c.address);assert.ok(!['PASS_REQUIRED','ACCESS_CHECK_FAILED'].includes((await call('GET','/api/ranking',c)).error));
      chain.down=true;const x=await call('GET','/api/ranking',u);assert.equal(x.status,503,JSON.stringify(x));assert.equal(x.error,'ACCESS_CHECK_FAILED');assert.match(x.message,/確かめられませんでした/);assert.ok(!['PASS_REQUIRED','ACCESS_CHECK_FAILED'].includes((await call('GET','/api/ranking',pass)).error));chain.down=false;assert.equal((await call('GET','/api/ranking',u)).error,'PASS_REQUIRED');await stop();ok(name+', Polygon cannot be read: 503 "could not check", never "no pass"');
    }
    for(const v of [{},{SCHOOLPARK_ENTRY_ORIGIN:' '}]){await start({...v,LIVE_FAIL_TEST:'1',SCHOOLPARK_ENTRY_FROM:iso(-7200000),SCHOOLPARK_PASS_ONLY_FROM:iso(-3600000)});await open(free);await stop();}ok('no address in the setting: as today, even when the two times have passed');
    }
    if(PART!=='fail'){
    if(!PART||PART==='server'){
    // --- 1. 設定が無い間: 今のまま
    await start({});let r=await nav('/');assert.equal(r.status,200);assert.equal(r.text,file);assert.equal(r.cookie,null);assert.equal((await nav('/knowledge-lab.html')).status,200);
    assert.notEqual((await call('GET','/api/schoolpark/city/none',free)).error,'PASS_REQUIRED');assert.equal((await call('GET','/api/schoolpark/entry-status',free)).entry,undefined);assert.equal((await call('GET','/api/billing/features')).subscriptionsPaused,undefined);assert.notEqual((await call('POST','/api/billing/checkout',free,{plan:'light'})).error,'SUBSCRIPTIONS_PAUSED');ok('no setting: the top page, the pages and the server are as today');
    assert.equal((await call('POST','/api/billing/admin/founding/grant',free,{dryRun:false})).status,403);
    // 運営の人が押しても、6 か月の特典はもう付かない（記録は残る）
    {const boss=await person('運営');await db.collection('ches_accounts').doc(boss.uid).set({chesAddress:'0x66a676fdb1d45914472d3e0b53c75c8d0cfd2a98'},{merge:true});await stop();await start({SP_OWNER_ADDRESS:boss.address});const before=(await db.collection('entitlements').get()).size,g=await call('POST','/api/billing/admin/founding/grant',boss,{dryRun:false,months:6});assert.equal(g.status,410,JSON.stringify(g));assert.equal((await db.collection('entitlements').get()).size,before);assert.equal((await call('GET','/api/billing/admin/grants',boss)).status,200);ok('the six-month benefit can no longer be given; past records stay');}
    await stop();
    // --- 2. 日時の設定
    await start({...ON,SCHOOLPARK_ENTRY_FROM:iso(3600000),SCHOOLPARK_PASS_ONLY_FROM:iso(-3600000)});r=await nav('/');assert.equal(r.status,200);assert.notEqual((await call('GET','/api/ranking',free)).error,'PASS_REQUIRED');assert.notEqual((await call('POST','/api/billing/checkout',free,{plan:'light'})).error,'SUBSCRIPTIONS_PAUSED');assert.equal((await nav('/entry/')).status,200);await stop();ok('before the opening time: nothing moves yet, nobody is closed out');
    await start({...ON,SCHOOLPARK_PASS_ONLY_FROM:iso(20000)});r=await nav('/');assert.equal(r.status,307);assert.equal(r.to,origin+'/entry/');assert.notEqual((await call('GET','/api/ranking',free)).error,'PASS_REQUIRED');assert.equal((await call('GET','/api/schoolpark/entry-status',free)).usable,true);
    // 入口は開いたが、まだ閉めていない間（2027-01-01 14:12 〜 01-13 0:00）: 無料の人も入口から今の Emu を開ける。月額の新しい申し込みはもう止まっている。画面は PART=mid
    assert.equal((await call('POST','/api/billing/checkout',free,{plan:'light'})).error,'SUBSCRIPTIONS_PAUSED');ok('between opening and closing: no pass is needed yet; the plan sale is already stopped');
    await wait(20500);assert.equal((await call('GET','/api/ranking',free)).error,'PASS_REQUIRED');assert.equal((await call('GET','/api/schoolpark/entry-status',free)).usable,false);await stop();ok('the closing time is separate from the opening time, and works by itself');
    await start({...ON,SCHOOLPARK_ENTRY_FROM:'1月1日 14:12',SCHOOLPARK_PASS_ONLY_FROM:'2027-01-01 14:12'});assert.equal((await nav('/')).status,200);assert.notEqual((await call('GET','/api/ranking',free)).error,'PASS_REQUIRED');assert.match(err,/SCHOOLPARK_ENTRY_FROM を読めません/);assert.match(err,/SCHOOLPARK_PASS_ONLY_FROM を読めません/);await stop();ok('a time without a time zone is not guessed; the log says so');
    // --- 3. 閉めたあと: サーバー
    await start({...CLOSED,SCHOOLPARK_SUBSCRIPTIONS:'on'});assert.notEqual((await call('POST','/api/billing/checkout',free,{plan:'light'})).error,'SUBSCRIPTIONS_PAUSED');await stop();ok('one setting brings the plan sale back');
    await start(CLOSED);
    assert.ok(mounts.length>35,'mounts '+mounts.length);for(const [m,p] of mounts){if(OPENED.test(p))continue;for(const who of [null,guest,free,sub,gift]){const v=await call(m,p,who,m==='POST'?{}:undefined);assert.equal(v.status,403,m+' '+p+' '+(who?.kind||'guest')+' '+JSON.stringify(v));assert.equal(v.error,'PASS_REQUIRED');}}
    ok('server: every Emu address refuses guests, free, plan-only and benefit-only people ('+mounts.filter(([,p])=>!OPENED.test(p)).length+' addresses)');
    for(const [m,p] of mounts){if(OPENED.test(p))continue;const v=await call(m,p,pass,m==='POST'?{}:undefined);assert.ok(!['PASS_REQUIRED','ACCESS_CHECK_FAILED'].includes(v.error),m+' '+p+' '+JSON.stringify(v));}ok('server: the same addresses let a pass holder through');
    for(const who of [free,sub,pass])for(const p of ['checkout','change-plan']){const v=await call('POST','/api/billing/'+p,who,{plan:'light'});assert.equal(v.status,403);assert.equal(v.error,'SUBSCRIPTIONS_PAUSED');}ok('server: joining a plan and changing a plan are refused for everybody');
    {const v=await call('GET','/api/billing/status',sub);assert.equal(v.status,200);assert.equal(v.plan,'light');assert.equal(v.subscriptionsPaused,true);for(const [m,p] of [['POST','/api/billing/portal'],['POST','/api/billing/refund/request'],['GET','/api/billing/refund/status'],['POST','/api/billing/webhook'],['GET','/api/kyc/status'],['GET','/api/dialogue/my'],['GET','/api/identity/me'],['GET','/api/schoolpark/proofs/mine'],['GET','/api/schoolpark/quest-completions/stars/mine'],['GET','/api/schoolpark/quest-completions/certificates/mine']]){const x=await call(m,p,sub,m==='POST'?{}:undefined);assert.ok(!['PASS_REQUIRED','SUBSCRIPTIONS_PAUSED','ACCESS_CHECK_FAILED'].includes(x.error),p+' '+JSON.stringify(x));}
      const h=await fetch('http://127.0.0.1:'+backend+'/api/billing/webhook',{method:'POST',body:'{}'});assert.notEqual(h.status,403);ok('server: cancel, refund, payment management, Stripe notices, Passport and proofs stay open');}
    assert.equal((await call('GET','/api/ranking',{token:'broken'})).status,401);
    // 公式パスの「plus 相当」の件数は変わらない
    {const e=require('../../backend/entitlement').createEntitlement({db});const v=await e.getEntitlement(pass.uid);assert.equal(v.plan,'plus');assert.equal(v.source,'official-pass');assert.equal((await e.getEntitlement(free.uid)).plan,'guest');ok('the pass still gives the plus amounts, others still guest');}
    // 読めないとき・チェーンで見つかる人・手放した人
    {const c1=await person('チェーンの人');chain.holders.add(c1.address);const v=await call('GET','/api/schoolpark/entry-status',c1);assert.equal(v.usable,null===v.usable?null:v.usable);const w=await db.collection('sp_identities').doc(c1.spid).get();const linked=(w.data().links||[]).some(l=>l.kind==='wallet');if(linked)assert.equal(v.usable,true,'held on chain');console.log('   (wallet linked: '+linked+')');
      const c2=await person('読めない人');if(linked){chain.down=true;const x=await call('GET','/api/ranking',c2);assert.equal(x.status,503,JSON.stringify(x));assert.equal(x.error,'ACCESS_CHECK_FAILED');assert.match(x.message,/確かめられませんでした/);assert.equal((await call('GET','/api/schoolpark/entry-status',c2)).usable,null);chain.down=false;assert.equal((await call('GET','/api/ranking',c2)).error,'PASS_REQUIRED');ok('Polygon cannot be read: "could not check", never "no pass"; right again as soon as it can be read');}
      const c3=await person('手放す人',{pass:true});assert.notEqual((await call('GET','/api/ranking',c3)).error,'PASS_REQUIRED');await db.collection('paid_users').doc(c3.address).delete();await wait(61000);assert.equal((await call('GET','/api/ranking',c3)).error,'PASS_REQUIRED');ok('a person who let the pass go is refused within a minute');}
    // 行き先
    for(const [p,h,to] of [['/',{},'/entry/'],['/index.html',{},'/entry/'],['/?view=read',{},'/entry/'],['/?contact=general',{},'/entry/#/30/contact'],['/knowledge-lab.html',{},'/entry/'],['/',{'sec-fetch-site':'same-origin'},'/entry/'],['/',{cookie:'sp_emu=1'},'/entry/'],['/',{'sec-fetch-dest':''},'/entry/']]){const v=await nav(p,h);assert.equal(v.status,307,p+JSON.stringify(h));assert.equal(v.to,origin+to);}
    for(const [p,h] of [['/',{'sec-fetch-dest':'iframe'}],['/knowledge.html',{'sec-fetch-dest':'iframe'}],['/',{cookie:'a=1; sp_emu=1','sec-fetch-site':'same-origin'}],['/',{'sec-fetch-dest':'',cookie:'sp_emu_f=1'}],['/terms.html',{}],['/privacy.html',{}],['/tokushoho.html',{}],['/membership.html',{}],['/membership-plans.html',{}],['/guarantee.html',{}],['/proof.html?t=x',{}],['/ticket.html',{}]]){const v=await nav(p,h);assert.equal(v.status,200,p+JSON.stringify(h));assert.equal(v.cookie,null);}
    for(const p of ['/?code=abc&state=x','/?billing=success','/?billing=cancel','/?billing=portal-return','/?billing=mitemiru','/?oobCode=1&emailSignIn=1']){const v=await nav(p,{'sec-fetch-site':'cross-site'});assert.equal(v.status,200,p);assert.match(v.cookie,/^sp_emu=1/);}
    {const v=await nav('/',{'sec-fetch-site':'same-origin',referer:origin+'/__/auth/handler?x=1'});assert.equal(v.status,200);const rules=require('../../frontend/entry-rules.cjs');for(const p of ['/p/abc','/effort.html','/inquiry-connect.html','/entry/','/city','/login/','/camellia.html','/api/x','/entry/legal/terms.html','/city-app/index.html'])for(const dest of ['document','','empty'])assert.deepEqual(rules.decide({origin,path:p,dest,site:'none'}),{},p);}
    for(const p of ['/entry/?billing=pass2','/entry/?billing=stable','/login/?code=a&state=b'])assert.equal((await nav(p)).status,200,p);
    ok('top page goes to the entry; frames in the City, LINE, Google, payment returns, shared links and open pages do not');

    }else await start(CLOSED);
    if(PART!=='server'){
    // --- 4. 画面
    let now=free;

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
    await ctx.exposeFunction('fixtureSign',hex=>now.wallet.signMessage(ethers.utils.arrayify(hex)));await ctx.exposeFunction('fixtureAddress',()=>now.wallet.address);
    await ctx.addInitScript(()=>{if(window===top)window.ethereum={isMetaMask:true,on(){},removeListener(){},request:async({method,params})=>method==='personal_sign'?window.fixtureSign(params[0]):method==='eth_chainId'?'0x89':[await window.fixtureAddress()]};});
    page=await ctx.newPage();page.setDefaultTimeout(25000);const errors=[];page.on('pageerror',x=>errors.push(x.message));const api=[];page.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/'))r.text().then(t=>api.push(r.status()+' '+r.url().slice(origin.length)+' '+t.slice(0,160)),()=>{});});last=()=>api.slice(-4).join('\n');page.on('response',r=>{if(r.status()===404&&r.url().startsWith(origin))errors.push('404 '+r.url());});
    const cdp=await ctx.newCDPSession(page);await cdp.send('WebAuthn.enable');await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,hasPrf:true}});
    const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(++shots).padStart(2,'0')+'_'+x+'.jpg'),type:'jpeg',quality:80});}};
    const body=()=>page.evaluate(()=>document.body.innerText),screen=async s=>{await page.waitForFunction(s=>(document.body.getAttribute('data-screen')||'').startsWith(s),s,{timeout:40000}).catch(async()=>{await shot('NG');throw Error('screen '+s+' but '+page.url()+' '+(await body()).slice(0,300));});await wait(500);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+s);await shot(s.replace('/','_'));};
    const open=async h=>{await page.goto('about:blank');await page.goto(origin+'/entry/?bare=1#/'+h);},signIn=async who=>{now=who;await open('08/more');await screen('08/more');await page.locator('.auth-btn',{hasText:'MetaMask'}).click();await screen('09/found');};
    const post=(p,b)=>page.evaluate(async([p,b])=>{const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})});return {status:r.status,...await r.json().catch(()=>({}))};},[p,b]);
    if(!PART||PART==='mid'){
      await stop();await start({...ON,SCHOOLPARK_PASS_ONLY_FROM:iso(3600000)});
      await signIn(free);await page.evaluate(()=>SP.goto('30/default'));await page.locator('[data-door=home]').waitFor({timeout:40000});await page.locator('.rl-door').scrollIntoViewIfNeeded();await shot('mid_door');
      await page.locator('[data-door=home]').click();await page.waitForURL(u=>['/','/city-emu/enter'].includes(u.pathname),{timeout:60000});const other=page.locator('#yes');await Promise.race([page.waitForURL(origin+'/',{timeout:60000}),other.waitFor({timeout:60000}).then(()=>other.click())]);await page.waitForURL(u=>u.pathname==='/',{timeout:60000});
      await page.waitForFunction(u=>window.auth?.currentUser?.uid===u&&window._chesEntered,free.uid,{timeout:90000}).catch(async()=>{await shot('NG_mid');throw Error('mid '+page.url()+' '+(await body()).slice(0,200));});await wait(3000);assert.equal(new URL(page.url()).pathname,'/');assert.equal(await page.locator('#spEntryGuard').count(),0);await shot('mid_emu');
      ok('between opening and closing: a free person opens today\'s Emu from the entry');await stop();await start(CLOSED);
    }
    if(PART!=='pass'&&PART!=='mid'){
    // ゲスト
    await page.goto(origin+'/');assert.equal(new URL(page.url()).pathname,'/entry/');await shot('guest_top');await page.goto(origin+'/knowledge-lab.html');assert.equal(new URL(page.url()).pathname,'/entry/');assert.equal(await page.locator('[data-door]').count(),0);
    for(const p of ['terms','tokushoho','privacy']){await page.goto(origin+'/'+p+'.html');assert.equal(new URL(page.url()).pathname,'/'+p+'.html');}
    await open('30/default');await screen('30/default');assert.match(await body(),/公式パスが無くてもできます/);assert.equal(await page.locator('[data-door=home]').count(),0);
    await page.goto(origin+'/membership-plans.html');await page.waitForFunction(()=>document.querySelector('[data-membership-features] table'));assert.equal(await page.locator('a[href^="/membership.html?plan="]').count(),0);await shot('plans');ok('guest: the entry only, no button to join a plan');
    // 無料
    const keep=async()=>JSON.stringify([(await db.collection('ches_accounts').doc(free.uid).get()).data().walletAddress.toLowerCase(),(await db.collection('sp_identities').doc(free.spid).get()).data().addresses,(await db.collection('memo_test').doc(free.address).get()).data()]);
    await db.collection('memo_test').doc(free.address).set({title:'無料のころの記録'});made.push(['memo_test',free.address]);const before=await keep();
    await signIn(free);await page.evaluate(()=>SP.goto('11/checking'));await page.waitForFunction(()=>/^11\/(unknown|nonholder)/.test(document.body.getAttribute('data-screen')||''));await page.waitForFunction(()=>SP.real&&document.querySelector('[data-door=passport]'));await wait(1500);
    assert.equal(await page.locator('[data-door=home]').count(),0);assert.equal(await page.locator('[data-door=retry]').count(),0);await page.locator('.rl-door').scrollIntoViewIfNeeded();await shot('free_door');
    {const v=await post('/api/phase02/emu/open',{screen:'home'});assert.equal(v.status,403);assert.equal(v.error,'pass_required');}ok('free: no button to Emu, and the server refuses to open it');
    // 証明の画面。認められた完走 1 本（2 周）・投票 1 件・参加ギルド 1 つ。ほかの人の完走は出ない
    {const q='proof'+Date.now(),q2=q+'x',v='vote'+Date.now();for(const [d,x] of [['sp_quests/'+q,{title:'パスのない人の完走',series:'general',questNumber:901,guildId:'learn',status:'OPEN',createdAt:Date.now()}],['sp_quests/'+q+'/commits/'+free.address,{name:'無料の人',approved:true,approvedRounds:2,approvedAt:Date.now()}],['sp_quests/'+q2,{title:'ほかの人の完走',series:'general',questNumber:902,guildId:'learn',status:'OPEN',createdAt:Date.now()}],['sp_quests/'+q2+'/commits/'+pass.address,{name:'x',approved:true}],['sp_votes/'+v,{title:'g',kind:'free',createdAt:Date.now()}],['sp_votes/'+v+'/ballots/'+free.address,{optionId:'a'}],['sp_guild_members/learn/joins/'+free.address,{name:'n',at:1}]]){await db.doc(d).set(x);const i=d.lastIndexOf('/');made.push([d.slice(0,i),d.slice(i+1)]);}}
    await page.locator('[data-door=passport]').click();await page.waitForFunction(()=>document.querySelector('.rl-door-frame')?.classList.contains('is-open'),null,{timeout:90000}).catch(async()=>{await shot('NG_proof');throw Error('proof '+page.frames().map(f=>f.url()).join(' '));});await wait(1500);await shot('free_proof');
    {const f=page.frames().find(f=>f!==page.mainFrame()&&f.url().startsWith(origin+'/')&&!/city-emu/.test(f.url()));assert.ok(f);assert.equal(await f.evaluate(()=>[...document.querySelectorAll('.city-panel-on')].length>0),true);assert.match(await f.evaluate(()=>[...document.querySelectorAll('.city-panel-on')].map(e=>e.innerText).join(' ')),/パスポート|SP-/);
      {let t='';for(let i=0;i<80;i++){t=await f.evaluate(()=>document.getElementById('sppRecords')?.textContent||'');if(/完走したクエスト/.test(t)&&/参加ギルド/.test(t))break;await wait(500);}
      assert.match(t,/完走したクエスト2件/,t.slice(0,300));assert.match(t,/パスのない人の完走/);assert.match(t,/投票した議題[1-9]\d*件/);assert.match(t,/参加ギルドLEARN/);assert.match(t,/完走証明ページ/);assert.doesNotMatch(t,/ほかの人の完走/);ok('free: their own finished quests, votes and guilds are in the Passport, nobody else\'s');}
      await f.evaluate(()=>window.postMessage({cityOpen:'home'},location.origin));ok('free: the Passport with the proofs opens on top of the entry');}
    await page.reload();await wait(800);
    // 契約の管理
    await signIn(free);await page.evaluate(()=>SP.goto('30/default'));await page.locator('[data-door=billing]').click();await page.waitForURL('**/membership.html**',{timeout:60000});await page.waitForFunction(()=>!document.querySelector('#main').classList.contains('hide'),null,{timeout:40000}).catch(async()=>{await shot('NG_billing');throw Error('billing '+await body());});
    assert.equal(await page.locator('#subscribeBtn').isVisible(),false);assert.equal(await page.locator('#planPick').isVisible(),false);assert.equal(await page.locator('#adultRow').isVisible(),false);assert.match(await body(),/いま受け付けていません/);await shot('free_billing');ok('free: the contract page opens, nothing to buy there');
    // しるしを自分で付けて / を開いても、使えない人は入口へ
    await page.evaluate(()=>{document.cookie='sp_emu=1; Path=/';location.assign('/');});await page.waitForURL('**/entry/**',{timeout:60000});ok('free: opening the top page by hand goes back to the entry');
    // 確かめられなかったとき
    chain.down=true;await wait(16000);await signIn(free).catch(async()=>{});await page.evaluate(()=>SP.goto('30/default'));await page.locator('[data-door=retry]').waitFor({timeout:40000});assert.match(await body(),/確かめられませんでした。もう一度/);await shot('unknown');chain.down=false;await page.locator('[data-door=retry]').click();await page.waitForFunction(()=>!document.querySelector('[data-door=retry]'));assert.equal(await page.locator('[data-door=home]').count(),0);ok('could not check: says so, and asks again with one press');
    // あとで公式パスを買った
    await db.collection('paid_users').doc(free.address).set({address:free.address,test:true});made.push(['paid_users',free.address]);await wait(16000);await signIn(free);await page.evaluate(()=>SP.goto('30/default'));await page.locator('[data-door=home]').waitFor({timeout:40000});assert.equal(await keep(),before);ok('free person who then gets a pass: same person, same records, and "Emuを開く" appears');
    }
    if(PART!=='free'&&PART!=='mid'){
    // 公式パス
    await signIn(pass);await page.evaluate(()=>SP.goto('30/default'));await page.locator('[data-door=home]').waitFor({timeout:40000});await page.locator('.rl-door').scrollIntoViewIfNeeded();await shot('pass_door');
    if(process.env.SLOW_LOGIN!=='1'){await page.locator('[data-door=home]').click();await page.waitForURL(u=>['/','/city-emu/enter'].includes(u.pathname),{timeout:60000});const other=page.locator('#yes');await Promise.race([page.waitForURL(origin+'/',{timeout:60000}),other.waitFor({timeout:60000}).then(()=>other.click())]);await page.waitForURL(u=>u.pathname==='/',{timeout:60000});}
    await page.waitForFunction(u=>window.auth?.currentUser?.uid===u&&window._chesEntered,pass.uid,{timeout:90000}).catch(async()=>{await shot('NG_emu');throw Error('Emu '+page.url()+' '+(await body()).slice(0,200));});await wait(3000);assert.equal(new URL(page.url()).pathname,'/');assert.equal(await page.locator('#spEntryGuard').count(),0);await shot('pass_emu');ok('pass holder: "Emuを開く" opens today\'s Emu as the same person');
    // ログイン情報を付けずに読む所も、公式パスの人には今までどおり返る
    {const v=await page.evaluate(async()=>{const o={};for(const p of ['/api/knowledge-lab/taxonomy','/api/ranking?type=post&limit=10','/api/emu/knowledge-trials','/api/emuer/v2/guild-quest/budgets','/api/user/name/x']){const r=await fetch(p),b=await r.json().catch(()=>({}));o[p]=r.status+' '+(b.error||'');}return o;});for(const [p,x] of Object.entries(v))assert.ok(!/PASS_REQUIRED|^401/.test(x),p+' '+x);
      const w=await page.evaluate(async()=>{const f=document.createElement('iframe');f.src='/schoolpark/dao.html';document.body.appendChild(f);await new Promise(r=>f.onload=r);const r=await f.contentWindow.fetch('/api/knowledge-lab/taxonomy'),b=await r.json().catch(()=>({}));f.remove();return r.status+' '+(b.error||'');});assert.ok(!/PASS_REQUIRED|^401/.test(w),w);ok('pass holder: lists that today\'s Emu reads without a login still come back, also inside its frames');}
    await page.reload();await wait(5000);assert.equal(new URL(page.url()).pathname,'/');ok('pass holder: reading the page again stays in Emu (not sent back to the entry)');
    // 途中で確かめられなくなったら、決めつけずに聞き直せる
    await page.route('**/api/schoolpark/entry-status',r=>r.fulfill({status:503,json:{error:'x'}}));await page.reload();await page.locator('#spEntryGuard button').waitFor({timeout:40000}).catch(async()=>{await shot('NG_guard');throw Error('guard '+page.url()+' '+JSON.stringify(await page.evaluate(()=>({cookie:document.cookie.replace(/=[^;]*/g,''),guard:!!document.querySelector('#spEntryGuard'),html:document.querySelector('#spEntryGuard')?.outerHTML.slice(0,300),auth:!!window.auth,user:!!window.auth?.currentUser,script:[...document.scripts].some(x=>x.src.endsWith('/city-open.js')),top:window===parent}))));});await shot('guard_unknown');await page.unroute('**/api/schoolpark/entry-status');await page.locator('#spEntryGuard button').click();await page.waitForFunction(()=>!document.querySelector('#spEntryGuard'),null,{timeout:40000});ok('pass holder: a failed check shows "again", not the entry');
    // LINE・支払いから戻った形
    await page.evaluate(()=>location.assign('/?billing=mitemiru'));await wait(4000);assert.equal(new URL(page.url()).pathname,'/');ok('pass holder: coming back from a payment stays in Emu');
    {const c2=await browser.newContext();await c2.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());await c2.addCookies([{name:'sp_emu',value:'1',url:origin}]);   // 画面の書き換えを通さない、素のブラウザ
      const p2=await c2.newPage();await p2.goto(origin+'/');assert.equal(new URL(p2.url()).pathname,'/entry/');ok('typing the address again starts at the entry');
      await c2.addCookies([{name:'sp_emu',value:'1',url:origin}]);await p2.goto(origin+'/terms.html');const back=p2.waitForResponse(r=>new URL(r.url()).pathname==='/');await p2.evaluate(()=>{location.assign('/');});assert.equal((await back).status(),200);await p2.waitForLoadState('load');ok('moving inside Emu does not go through the entry');
      await p2.close();await c2.clearCookies();const p3=await c2.newPage();await p3.goto(origin+'/terms.html');const f=p3.waitForResponse(r=>new URL(r.url()).pathname==='/');await p3.evaluate(()=>{const f=document.createElement('iframe');f.src='/';document.body.appendChild(f);});assert.equal((await f).status(),200);ok('a frame (as in the City) gets today\'s Emu, not the entry');await c2.close();}
    }
    assert.deepEqual(outside.filter(x=>!/^GET /.test(x)&&!/walletconnect|reown|web3modal|posthog/i.test(x)),[]);
    assert.deepEqual(errors.filter(x=>!/net::|Failed to fetch|NetworkError|^404 /.test(x)),[]);ok('no page errors, nothing sent outside');
    }
    }
    // 設定を消せば元に戻る
    await stop();await start({});assert.equal((await nav('/')).text,file);assert.notEqual((await call('GET','/api/ranking',sub)).error,'PASS_REQUIRED');ok('taking the setting away brings back today\'s Emu');
    console.log('PASS_ONLY_DONE '+(PART||'all')+' '+n);
  }catch(x){if(process.env.SHOW_OUTSIDE)console.log([...new Set(outsideAll())].join('\n'));console.log('NG '+String(x.stack||x).slice(0,1500)+'\n'+last()+'\n'+err.slice(-900));process.exitCode=1;}
  finally{for(const [c,id] of made)await db.collection(c).doc(id).delete().catch(()=>{});if(browser)await browser.close();await stop();process.exit(process.exitCode||0);}
})();
