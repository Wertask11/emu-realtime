'use strict';
// 今の Emu の公開の知識（posts）と知恵カード（sp_wisdom）の全部が、City の本棚と知恵の木に並ぶことを確かめる。
// 本番は「ログインなしで読める公開の一覧」を 1 回読むだけ。書き込みはしない。会員・保存は この PC の試験用だけ。
// NODE_PATH=<playwright-core>:backend/node_modules node tools/phase02/check-books219.cjs [pc|mobile] [dir]
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ethers=require('ethers'),{randomInt}=require('node:crypto');
const mobile=process.argv[2]==='mobile',out=process.argv[3],dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=mobile?3474:3473,origin='https://localhost:'+port;
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join(''),spid='SP-'+[four(),four(),four(),four()].join('-');
const REST='https://firestore.googleapis.com/v1/projects/emusch-2a111/databases/(default)/documents';
const val=v=>v==null?undefined:'timestampValue' in v?{toMillis:()=>Date.parse(v.timestampValue)}:'arrayValue' in v?(v.arrayValue.values||[]).map(val):'integerValue' in v||'doubleValue' in v?Number(v.integerValue??v.doubleValue):Object.values(v)[0];
async function rows(name,fields){const all=[];let t='';do{const u=new URL(REST+'/'+name);u.searchParams.set('pageSize','300');for(const f of fields)u.searchParams.append('mask.fieldPaths',f);if(t)u.searchParams.set('pageToken',t);const r=await fetch(u);assert.equal(r.status,200,name);const j=await r.json();all.push(...(j.documents||[]));t=j.nextPageToken;}while(t);
  return all.map(d=>({id:d.name.split('/').pop(),data:()=>Object.fromEntries(Object.entries(d.fields||{}).map(([k,v])=>[k,val(v)]))}));}
let n=0;const ok=x=>{n++;console.log('OK '+x);};
(async()=>{
 const posts=await rows('posts',['title','body','tags','displayName','address','userId','visibility','status','createdAt']),cards=await rows('sp_wisdom',['fromPostId','fromPostTitle','knowledge','experiment','insight','questTitle','authorName','author','createdAt']);
 const q=docs=>({select(){return this;},onSnapshot(f){f({docs});return ()=>{};}}),library=require('./city-books.cjs').createLibrary({collection:c=>q(c==='posts'?posts:cards)});
 const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase();
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),library,
  staging:require('./staging-preview.cjs').stagingPreview(port),integrationBuild:require('./official-embed.cjs').loadPreviewEmbed(),readProfile:async()=>({name:'テスト',avatar:'',mode:'name'}),
  readExisting:async uid=>{if(uid!=='wallet:'+address)throw Error('EXISTING_PASSPORT_REQUIRED');return {passportId:spid,addresses:[address],assetWallets:[],providers:['連携ウォレット'],qualificationStatus:'verified',legacyRecord:true};}});
 const server=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},handler);await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia'},args:['--ignore-gpu-blocklist','--enable-gpu-rasterization','--use-angle=gl','--mute-audio']});let page;
 try{
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,httpCredentials:{username:'founder',password:'fixture',origin}});
  page=await ctx.newPage();page.setDefaultTimeout(60000);const logs=[];page.on('console',m=>{if(/HUB_/.test(m.text()))logs.push(m.text());});
  const shot=async x=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,x+'.jpg'),type:'jpeg',quality:82});}};
  await page.goto(origin+'/login');const call=(u,b)=>page.evaluate(async([u,b])=>{const r=await fetch(u,b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}:{cache:'no-store'});return {s:r.status,j:await r.json()};},[u,b]);
  const c=(await call('/api/phase02/wallet/nonce',{address:wallet.address})).j;assert.equal((await call('/api/phase02/wallet/login',{address:wallet.address,nonce:c.nonce,signature:await wallet.signMessage(c.message)})).s,200);
  const b=await call('/api/phase02/city/books');assert.equal(b.s,200,JSON.stringify(b).slice(0,300));const open=posts.filter(d=>{const p=d.data();return (p.visibility||'public')==='public'&&p.status!=='draft';}).length;
  assert.equal(b.j.totals.books,open);assert.equal(b.j.totals.cards,cards.length);assert.equal(b.j.books.length,open);assert.ok(!/0x[0-9a-f]{40}|SP-[0-9A-Z]{4}-/.test(JSON.stringify(b.j).replace(/"body":"[^]*?"(?=,"|})/g,'')));ok('books '+b.j.totals.books+' = public posts '+open+' (all posts '+posts.length+'), wisdom cards '+b.j.totals.cards);
  await page.goto(origin+'/city');await page.waitForFunction(()=>{const h=document.getElementById('spCityHud');return h&&!h.hidden;},null,{timeout:180000});
  for(let i=0;i<60&&!logs.some(x=>new RegExp('placed='+open+'/').test(x));i++)await page.waitForTimeout(500);
  const placed=logs.filter(x=>/HUB_BOOKS/.test(x)).pop();assert.match(placed||'none',new RegExp('placed='+open+'/'+open));ok('3D shelves: '+placed.slice(0,80));await page.waitForTimeout(2500);await shot('city');
  const start=logs.filter(x=>/SPAWN|spot/i.test(x))[0];if(start)console.log('start',start.slice(0,120));
  await page.click('#cityBag');await shot('bag');
  console.log('PASS books219 '+(mobile?'mobile ':'pc ')+n);
 }catch(e){console.log('NG '+String(e.stack||e).slice(0,900));process.exitCode=1;if(page)await page.screenshot({path:(out||'/tmp')+'/ng.jpg'}).catch(()=>{});}
 finally{await browser.close();server.close();setTimeout(()=>process.exit(process.exitCode||0),300);}
})();
