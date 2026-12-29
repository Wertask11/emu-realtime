'use strict';
// 実装した入口の全画面・全状態を 7 つの画面幅で描いて、はみ出し・切れた文字・小さすぎるボタン・例外を調べる（設計の 1,169 通りとは別の、実装の検査）
// 画面の一覧は、動いている SP.screens から取る。NODE_PATH=<playwright-core>:backend/node_modules node tools/phase02/check-widths.cjs [出力先]
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),out=process.argv[2],dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=3491,origin='https://localhost:'+port;
const REDUCE=process.env.REDUCE==='1';   // 「視差効果を減らす」の人: 動きを止めても、文字と絵が隠れたままにならないこと
/* 2026-12-28 監査 A1-012: 名前の画面に着かなかったのに、合格に数えていた。着いた画面だけを合格に数え、ログインが要る画面は「はじめから」の人・いまの会員の人（どちらも作り物の答え）でもう一度見る。
   見本の画面（設計のまま残っているもの）を本物へ送るのは正しい動きなので、別に数える。どの人でも着かなかった画面は、名前を出して不合格にする */
const HEX='0x'+'ab'.repeat(20),ME={guest:null,
 fresh:{'/staging/api/setup/me':{schoolParkId:'SP-TEST-TEST-TEST-TEST',displayName:'はなこ',innerWallet:HEX,wallets:[HEX],walletAddresses:[HEX],providers:['パスキー'],pass:'verified'},'/staging/api/phase02/shop/products':{products:[]},'/staging/api/phase02/shop/orders':{orders:[]}},
 member:{'/api/phase02/me':{account:'production-firebase',passportId:'SP-TEST-TEST-TEST-TEST',admission:'verified',walletAddresses:[HEX],providers:['LINE'],owner:false,issued:false}}};
const toReal=(t,s)=>{const [id]=t.split('/'),n=+id;return n===9||n===10||n===13||n>=15&&n<=24||n>=26&&n<=29||n===31||n===33&&/review/.test(t)||n===11&&/multi|mismatch/.test(t)?s!==null:false;};
ME.slow=ME.fresh;   // 返事が来ないまま: 途中の画面（ログイン中・紐付け中・支払い確認中）に留まらせて見る
const HOLD={'08/loading':()=>{SP.real.method='google';},'33/adding':()=>{window.ethereum={isMetaMask:true,request:()=>new Promise(()=>{})};SP.real.who='new';SP.pp.adding='ext';SP.pp.ext='MetaMask';},'06/checking':()=>{SP.real.who='new';SP.p2order.how='card';SP.real.card.go=true;}};
const CITY=/^1[24]\//;   // City そのものへ移る画面。ここでは見ない（check-entry-flow・check-city-emu・City の画面サイズの試験で見る）
const ONLY=(process.env.W||'').split(',').filter(Boolean).map(Number);
const W=REDUCE?[[390,844],[1366,768]]:[[320,640],[360,740],[390,844],[430,932],[768,1024],[1024,768],[1366,768]];
(async()=>{
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',staging:require('./staging-preview.cjs').stagingPreview(port),readExisting:async()=>{throw Error('EXISTING_PASSPORT_REQUIRED');}});
 const server=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},handler);await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'});let bad=0,seen=0,same=0;const moved=new Set();const found=new Map();
 try{
  const short=new Map(),reached=new Set(),sentOn=new Map(),all=new Set();const run=async([w,h],who='guest',only=null)=>{
   const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:w,height:h},isMobile:w<768,hasTouch:w<1024,reducedMotion:REDUCE?'reduce':'no-preference',httpCredentials:{username:'founder',password:'fixture'}});
   await ctx.route('https://**',x=>new URL(x.request().url()).hostname==='localhost'?x.continue():x.abort());
   if(ME[who])await ctx.route(u=>u.hostname==='localhost'&&ME[who][u.pathname],x=>x.fulfill({json:ME[who][new URL(x.request().url()).pathname]}));
   const page=await ctx.newPage();page.setDefaultTimeout(20000);const home=async()=>{for(let i=0;;i++)try{await page.goto(origin+'/entry/?bare=1&r='+Date.now()+'#/02');await page.waitForFunction(()=>window.SP&&SP.screens);return;}catch(e){if(i>4)throw e;await page.waitForTimeout(300);}};let errs=[];page.on('pageerror',e=>errs.push(e.message));
   await page.goto(origin+'/entry/?bare=1#/02');await page.waitForFunction(()=>window.SP&&SP.screens);
   const list=await page.evaluate(()=>Object.entries(SP.screens).flatMap(([id,s])=>{const st=s.states?(Array.isArray(s.states)?s.states.map(x=>Array.isArray(x)?x[0]:x.k):Object.keys(s.states)):[''];return st.map(x=>id+(x?'/'+x:''));}));
   for(const t of list){if(CITY.test(t)||who==='slow'&&!HOLD[t])continue;all.add(t);if(only&&!only.has(t+' '+w))continue;if(who==='slow'){await page.unroute('**/api/**').catch(()=>{});await home();await page.route('**/api/**',()=>{});await page.evaluate(HOLD[t]);}
    errs=[];const go=()=>page.evaluate(t=>{location.hash='#/'+t;},t);try{await go();}catch(e){if(!/context was destroyed|navigation/.test(e.message))throw e;await page.waitForLoadState().catch(()=>{});await home();await go();}   // 前の画面が別のページへ移る途中だったら、開き直してから見る
    await page.waitForTimeout(60);if(/^01/.test(t))await page.waitForFunction(()=>{const i=document.getElementById('logoImg');return !i||i.complete&&i.classList.contains('loaded');},null,{timeout:5000}).catch(()=>{});   // ロゴの絵が届いてから見る（届いても隠れていれば NG のまま）
    
    if(who!=='guest'){const full=()=>page.waitForFunction(()=>document.body.innerText.trim().length>1,null,{timeout:1500}).then(()=>true,()=>false);if(!await full()){await home();await go();await page.waitForTimeout(60);await full();}await page.waitForFunction(()=>!/^35/.test(document.body.getAttribute('data-screen')||'')||document.getElementById('sppNext')||/うまくいきません/.test(document.body.innerText),null,{timeout:4000}).catch(()=>{});}   // 本の画面は、記録を読み終えてから中身が出る
    let r;try{r=await page.evaluate(()=>{const vw=innerWidth,o=[],dots=[];if(document.documentElement.scrollWidth>vw+1)o.push('横にはみ出し '+document.documentElement.scrollWidth);
     for(const e of document.querySelectorAll('button,a.btn,input,select,[role=button]')){const b=e.getBoundingClientRect(),c=getComputedStyle(e);if(!b.width||c.visibility==='hidden'||c.opacity==='0'||e.closest('[hidden],[aria-hidden=true]'))continue;if(b.right>vw+1||b.left<-1){let p=e.parentElement,sc=false;while(p){if(/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)&&p!==document.body){sc=true;break;}p=p.parentElement;}if(!sc)o.push('画面の外 '+(e.innerText||e.id).slice(0,20));}
      if(e.matches('button')&&e.scrollWidth>e.clientWidth+2&&c.overflowX==='hidden')(c.textOverflow==='ellipsis'?dots:o).push('文字が切れる '+e.innerText.slice(0,20));}
     if(matchMedia('(prefers-reduced-motion: reduce)').matches)for(const e of document.querySelectorAll('#app *,#logoScreen img')){if(e.closest('[hidden],[aria-hidden=true],[disabled]'))continue;const t=e.tagName==='IMG'||[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()),b=e.getBoundingClientRect(),c=getComputedStyle(e);if(t&&b.width>4&&c.opacity==='0'&&c.visibility!=='hidden')o.push('隠れたまま '+(e.innerText||e.alt||e.className).slice(0,24));}
     return {dots,o:[...new Set(o)],s:document.body.getAttribute('data-screen'),n:document.body.innerText.trim().length};});}catch(e){if(!/context was destroyed|navigation/.test(e.message))throw e;moved.add(who+': '+t+' → 別のページ');sentOn.set(t+' '+w,[...(sentOn.get(t+' '+w)||[]),'別のページ']);await page.waitForLoadState().catch(()=>{});await home();continue;}
    for(const x of r.dots){const k=r.s+' '+x.slice(7);short.set(k,(short.get(k)||new Set()).add(w));}
    if(!page.url().includes('/entry/')){moved.add(who+': '+t+' → 別のページ');sentOn.set(t+' '+w,[...(sentOn.get(t+' '+w)||[]),'別のページ']);await home();continue;}
    if(r.s===t){seen++;same++;reached.add(t+' '+w);}else{moved.add(who+': '+t+' → '+r.s);sentOn.set(t+' '+w,[...(sentOn.get(t+' '+w)||[]),r.s]);}const e=[...r.o,...errs.map(x=>'例外 '+x.slice(0,120)),...(r.n<2&&!/^(01|14|33)/.test(t)?['空の画面']:[])];if(e.length){bad++;for(const x of e){const k=t+' '+x.replace(/\d+$/,'');found.set(k,[...(found.get(k)||[]),w]);}if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,w+'_'+t.replace(/\W/g,'_')+'.jpg'),type:'jpeg',quality:70});}}
   }
   await ctx.close();return list.length;};
  const V=ONLY.length?W.filter(x=>ONLY.includes(x[0])):W,n=[];if(ONLY.some(x=>!W.some(v=>v[0]===x)))throw Error('知らない幅: W='+process.env.W);n.push(...await Promise.all(V.map(x=>run(x))));
  const left=()=>new Set([...all].flatMap(t=>V.map(([w])=>t+' '+w)).filter(k=>!reached.has(k)));
  for(const who of ['fresh','member','slow'])await Promise.all(V.map(x=>run(x,who,left())));
  for(const [k,v] of found)console.log('NG '+k+' ['+v.join(',')+']');
  for(const [k,v] of short)console.log('「…」で縮む題（作りどおり。押せる） '+k+' ['+[...v].join(',')+']');
  const rest=[...left()],sent=rest.filter(k=>(sentOn.get(k)||[]).every(s=>toReal(k.split(' ')[0],s))),miss=[...new Set(rest.filter(k=>!sent.includes(k)).map(k=>k.split(' ')[0]))];
  if(!reached.size)throw Error('1 つも見ていない');   // 何も見ずに合格にしない
  console.log('着いて確かめた '+reached.size+'／見本なので本物の画面へ送った '+sent.length+'／着かなかった '+(rest.length-sent.length)+'（全 '+all.size*V.length+'）');
  for(const t of miss)console.log('NG 着かない '+t+' → '+[...new Set(V.flatMap(([w])=>sentOn.get(t+' '+w)||[]))].join('、'));if(miss.length)bad+=miss.length;
  console.log((bad?'NG':'PASS')+' widths '+(reached.size)+' ('+all.size+' 状態 × '+V.length+' 幅、うち見本 '+sent.length+')');if(bad)process.exitCode=1;
 }catch(e){console.log('NG '+String(e.stack||e).slice(0,600));process.exitCode=1;}
 finally{await browser.close();server.close();setTimeout(()=>process.exit(process.exitCode||0),300);}
})();
