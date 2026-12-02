'use strict';
// Real Passport renderer, identity controls, DOM and styles. Auth/content are
// isolated fixtures; no live user, OAuth, signatures, rewards or payment.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const { grab } = require('../year-goals-tests/extract.cjs');
const PUB = path.resolve(__dirname, '../../frontend/public');
const source = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const ROOT = source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const names = ['openSpPassport','closeSpPassport','_sppRow','_sppRowHtml','_sppDate','_sppProviderLabel','_spShortAddr','_sppIdentityHtml','_sppLinkLabel','_sppNoticeHtml','_sppSyncNav','_sppPageEls','_sppCurrentPage','_sppUpdateMore','_sppCancelTurn','sppLinkLogin','escapeHtml'];
const native = names.map(n => n === 'escapeHtml' ? source.match(/function escapeHtml\(s\) \{[\s\S]*?^\}/m)[0] : grab(source, n)).join('\n');
const boot = `window.connectedAccount='0x'+'a'.repeat(40);window.auth={currentUser:{uid:'fixture',isAnonymous:false}};window.emuAuthHeaders=async()=>({});window.SP_OPERATOR_ADDRS=[];window._chesEntered=false;window.EmuObLink={status:async()=>({ok:true,schoolParkId:'SP-LOCAL-FIXTURE',methods:{line:true}}),result:()=>null,clearResult(){}};
const SPP_PAGES=[{id:'sppPage1',label:'私は誰なのか'},{id:'sppPage2',label:'私は何をしてきたのか'},{id:'sppPage3',label:'私はどんな価値を渡してきたのか'}];let _sppTurning=false,_sppTurnTimers=[];const SPP_TURN_CLASSES=['spp-out','spp-out-back','spp-in','spp-in-back'];
window._spPassport={uid:'fixture',spid:'SP-LOCAL-FIXTURE',name:'連携確認の見本',addr:window.connectedAccount,provider:'line',createdAt:1,tierLabel:'Emu for SchoolPark pro',spLive:true,spLinks:[{kind:'fb',provider:'line',subject:'line:fixture'}]};
async function spPassportLoad(){if(window.__holdIdentity)await new Promise(r=>window.__releaseIdentity=r);return window._spPassport;}window.fbLib={doc(){return {};},async getDoc(){return {exists(){return false;}};}};function _sppBindSwipe(){}
async function _spReadAll(){window.__recordsStarted=true;await new Promise(r=>window.__releaseRecords=r);return {forEach(){}};}async function spGuildDefs(){return [];}async function spCompletedQuests(){return null;}
window.SPID={async beginLink(method){window.__linkMethod=method;window.__linkPassport=window._spPassport.spid;}};
`;
const STEPS = Object.fromEntries(Array.from({length:12}, (_,i)=>['s'+String(i+5).padStart(2,'0'),1]));
let browser;
before(async()=>{browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});});
after(async()=>{await browser.close();});
async function open(width,height=740,holdIdentity=false){
 const state={giftCalls:0,finishCalls:0};
 const context=await browser.newContext({viewport:{width,height}});
 await context.addInitScript(hold=>{window.__holdIdentity=hold;},holdIdentity);
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==='emu-realtime.onrender.com'){
   let data={};
   if(u.pathname.endsWith('/rollout'))data={rollout:'owner'};
   if(u.pathname.endsWith('/me'))data={onboarding:{steps:STEPS,done:true,gifts:{complete300:1},farewellVersion:2,linkReviewVersion:0},linked:true,guest:false};
   if(u.pathname.endsWith('/gift')){state.giftCalls++;data={ok:true,created:false};}
   if(u.pathname.endsWith('/finish')){state.finishCalls++;data={ok:true,onboarding:{farewellVersion:2,linkReviewVersion:2}};}
   if(u.pathname.endsWith('/mine'))data={stars:[]};
   return route.fulfill({json:data});
  }
  if(u.origin!=='http://passport.test')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:ROOT.replace('</body>','<script>'+boot+native+'</script><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script><script src="/december-login-pill.js"></script></body>')});
  const file=path.resolve(PUB,'.'+u.pathname);
  if(!file.startsWith(PUB+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});
  return route.fulfill({contentType:({'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg'})[path.extname(file)]||'text/html',body:fs.readFileSync(file)});
 });
 const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://passport.test/', {waitUntil:'domcontentloaded'});
 await page.evaluate(()=>{const b=document.createElement('div');b.id='fixtureBonus';b.style.cssText='position:fixed;z-index:9000;top:10px;left:12px;right:12px;height:72px;background:#fffaf0';b.textContent='今日のログインボーナス';document.body.append(b);window._chesEntered=true;EmuOnboarding.run();});
 await page.locator('.ob-brand').click({noWaitAfter:true});await page.locator('.ob-bookfx').click({noWaitAfter:true});
 await page.locator('#obCoach .text',{hasText:'失くしちゃいけないから、つなげとこう'}).waitFor();await page.locator('#obCoach .primary').click();
 await page.getByRole('button',{name:'パスポートを見る',exact:true}).click().catch(async e=>{throw new Error(e.message+' ERRORS '+JSON.stringify(errors)+' COACH '+await page.locator('#obCoach').innerText().catch(()=>''));});
 return {page,context,state,errors};
}
for(const [width,height] of [[375,740],[390,740],[412,740],[768,740],[1280,800],[1440,800],[1920,900],[390,460]])test(`${width}x${height}: real Passport focuses links and returns while optional records are still pending`,async()=>{
 const {page,context,state,errors}=await open(width,height);
 try{
  await page.waitForFunction(()=>window.__recordsStarted);
  const back=page.getByRole('button',{name:'冒険にもどる',exact:true});await back.waitFor();
  const google=page.locator('#sppLink_google');await google.waitFor();
  await page.waitForFunction(()=>{const page=document.querySelector('#sppPage1');const row=Array.from(document.querySelectorAll('#spPassport .spp-row')).find(r=>r.querySelector('dt')?.textContent==='連携ログイン方法');if(!row||!page)return false;const r=row.getBoundingClientRect(),p=page.getBoundingClientRect();return r.top>=p.top-1&&r.bottom<=p.bottom+1;});
  const metrics=await page.evaluate(()=>{
   const card=document.querySelector('#spPassport .spp-card').getBoundingClientRect();const button=document.querySelector('.ob-passport-return button').getBoundingClientRect();
   const row=Array.from(document.querySelectorAll('#spPassport .spp-row')).find(r=>r.querySelector('dt')?.textContent==='連携ログイン方法');const r=row.getBoundingClientRect();const p=document.querySelector('#sppPage1').getBoundingClientRect();
   const center=document.elementFromPoint(button.x+button.width/2,button.y+button.height/2);
   return {card:{top:card.top,bottom:card.bottom},button:{top:button.top,bottom:button.bottom},row:{top:r.top,bottom:r.bottom},page:{top:p.top,bottom:p.bottom},exitHit:!!center?.closest('.ob-passport-return'),height:innerHeight};
  });
  assert.ok(metrics.card.top>=-1&&metrics.card.bottom<=height+1,JSON.stringify(metrics));
  assert.ok(metrics.exitHit,JSON.stringify(metrics));
  assert.ok(metrics.row.top>=metrics.page.top-1&&metrics.row.bottom<=metrics.page.bottom+1,JSON.stringify(metrics));
  assert.match(await page.locator('#sppPage1').innerText(),/LINE/);
  await google.click();await page.waitForFunction(()=>window.__linkMethod==='google');
  assert.equal(await page.evaluate(()=>window.__linkPassport),'SP-LOCAL-FIXTURE');
  await back.click();await page.getByRole('button',{name:'このパスポートで続ける'}).waitFor();
  assert.equal(await page.locator('#spPassport').isVisible(),false);assert.equal(await page.locator('.ob-passport-return').count(),0);
  await page.evaluate(()=>window.__releaseRecords());
  assert.deepEqual(errors,[]);assert.equal(state.giftCalls,0);assert.equal(state.finishCalls,0);
  if(width===390&&height===740){await page.getByRole('button',{name:'パスポートを見る',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#sppPage1').scrollTop>0);await page.screenshot({path:'/workspace/outputs/onboarding-passport-links-20261202/links-390.png'});await page.locator('#spPassport .spp-close').click();await page.getByRole('button',{name:'このパスポートで続ける'}).waitFor();assert.equal(await page.locator('.ob-passport-return').count(),0);}
 }finally{await context.close();}
});

test('Account switch closes the old Passport and clears the review controls',async()=>{
 const {page,context,state}=await open(390);
 try{
  await page.waitForFunction(()=>document.querySelector('#sppPage1').scrollTop>0);
  await page.evaluate(()=>{window.connectedAccount='0x'+'b'.repeat(40);window.auth.currentUser={uid:'other',isAnonymous:false};});
  await page.locator('#spPassport').waitFor({state:'hidden'});
  assert.equal(await page.locator('.ob-passport-return').count(),0);
  assert.equal(state.giftCalls,0);assert.equal(state.finishCalls,0);
 }finally{await context.close();}
});

test('Closing while identity itself is still loading immediately resumes the adventure',async()=>{
 const {page,context,state}=await open(390,740,true);
 try{
  await page.getByRole('button',{name:'冒険にもどる',exact:true}).click();
  await page.getByRole('button',{name:'このパスポートで続ける'}).waitFor({timeout:2000});
  assert.equal(await page.locator('#spPassport').isVisible(),false);
  assert.equal(await page.locator('.ob-passport-return').count(),0);
  await page.evaluate(()=>window.__releaseIdentity());
  assert.equal(state.giftCalls,0);assert.equal(state.finishCalls,0);
 }finally{await context.close();}
});
