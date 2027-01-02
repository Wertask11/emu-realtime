'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const PUB=path.resolve(__dirname,'../../frontend/public');
const ROOT=fs.readFileSync(path.join(PUB,'index.html'),'utf8');
const SIDE=ROOT.match(/<nav id="emuSideNav"[\s\S]*?<\/nav>/)[0];
const BOTTOM=ROOT.match(/<nav id="emuBottomNav"[\s\S]*?<\/nav>/)[0];
let browser;
before(async()=>{browser=require('./adventure-on.cjs')(await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']}));});
after(async()=>{await browser?.close();});
async function open(width=1440,date='2026-12-03T00:00:00Z'){
 const context=await browser.newContext({viewport:{width,height:900}}),external=[];
 await context.addInitScript(now=>{const real=Date.now, start=real();Date.now=()=>now+real()-start;},Date.parse(date));
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://readiness.test'){external.push({method:route.request().method(),path:u.pathname});return route.fulfill({json:{rollout:'owner'}});}
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><style>body{margin:0}#emuSideNav{position:fixed;top:0;left:0;width:240px}#emuBottomNav{position:fixed;bottom:0}#experience{margin-left:${width>700?250:0}px;width:calc(100vw - ${width>700?250:0}px);height:760px;border:0}button{min-height:40px}#emuSideNav .esn-item{display:block}</style><link rel="stylesheet" href="/onboarding/onboarding.css">${SIDE}${BOTTOM}<iframe id="experience"></iframe><script>window.auth={currentUser:{uid:'owner-a'}};window.spCalendarOpen=()=>window.__calendarCalls=(window.__calendarCalls||0)+1;</script><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script><script src="/onboarding/december-notice.js"></script>`});
  const file=path.resolve(PUB,'.'+u.pathname);
  if(!file.startsWith(PUB+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});
  return route.fulfill({contentType:({'.js':'text/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'})[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)});
 });
 const page=await context.newPage();page.setDefaultTimeout(20000);try{await page.goto('http://readiness.test/',{waitUntil:'domcontentloaded'});}catch(e){await context.close();throw e;}
 return {page,context,external};
}
for(const width of [390,1440])test(`${width}px: delayed native wisdom and replacement keep the spotlight on the actual card`,async()=>{
 const {page,context}=await open(width);
 try{
  await page.evaluate(()=>{const f=document.querySelector('#experience');f.src='/schoolpark/dao.html';window.showEmuWisdom=()=>f.contentWindow.app.setState({screen:'library'});});
  await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.app);
  await page.evaluate(()=>{const app=document.querySelector('iframe').contentWindow.app;app.setState({screen:'library',noWisdom:false,wisdom:[{id:'other',insight:'別の人の知恵',isMine:false,tag:'LEARN',reports:[]}]});EmuOnboarding.chapters.find(c=>c.step==='s13').run().catch(e=>window.__error=e.message);});
  await page.locator('#obCoach .step',{hasText:'知恵ライブラリ'}).waitFor();
  await page.frameLocator('#experience').getByRole('button',{name:'自分の知恵だけ',exact:true}).click();
  await page.locator('#obCoach .text',{hasText:'きみの知恵カードを読み込んでいるよ'}).waitFor();
  await page.waitForTimeout(8500);
  assert.equal(await page.evaluate(()=>window.__error||''),'');
  await page.evaluate(()=>{const app=document.querySelector('iframe').contentWindow.app;app.setState({wisdom:[{id:'mine',insight:'やり方は違うが、ゴールは同じ。',from:'イベントの知識',experiment:'参加して振り返った',author:'冒険者',isMine:true,tag:'LEARN',reports:[]}]});});
  await page.locator('#obCoach .step',{hasText:'きみの知恵カード'}).waitFor();
  await page.waitForFunction(()=>!document.querySelector('.ob-spot').hidden);
  // Replace the exact element being highlighted while the instruction is open.
  await page.evaluate(()=>{const doc=document.querySelector('iframe').contentDocument;const card=doc.querySelector('[data-tour="wisdom-card-container"]');const copy=card.cloneNode(true);card.replaceWith(copy);});
  await page.waitForTimeout(400);
  const spot=await page.locator('.ob-spot').boundingBox(),card=await page.frameLocator('#experience').locator('[data-tour="wisdom-card-container"]').boundingBox();
  assert.ok(Math.abs(spot.x-Math.max(0,card.x-6))<2,JSON.stringify({spot,card}));
  assert.ok(spot.width>200&&spot.height>150);
  assert.equal(await page.locator('.ob-spot-shade:not([hidden])').count(),4);
  assert.ok(!(await page.locator('.ob-spot').evaluate(e=>getComputedStyle(e).boxShadow)).includes('100vmax'));
  fs.mkdirSync('/workspace/outputs/onboarding-readiness-events-20261203',{recursive:true});
  await page.screenshot({path:`/workspace/outputs/onboarding-readiness-events-20261203/wisdom-${width}.png`});
  await page.getByRole('button',{name:'読めたよ',exact:true}).click();
  await page.locator('#obCoach .text',{hasText:'引用する'}).waitFor();
  assert.equal(await page.locator('.ob-spot-shade:not([hidden])').count(),0);
 }finally{await context.close();}
});
test('invalid, removed and offscreen spotlight targets clear all four masks',async()=>{
 const {page,context}=await open();try{
  await page.evaluate(()=>{const b=document.createElement('button');b.id='focus';b.style.cssText='position:fixed;left:400px;top:200px;width:180px;height:80px';document.body.append(b);EmuOnboarding.tools.say({text:'押してみよう',mode:'guide'});EmuOnboarding.tools.point(()=>document.querySelector('#focus'));});
  await page.locator('.ob-spot:not([hidden])').waitFor();
  await page.evaluate(()=>document.querySelector('#focus').style.top='-500px');
  await page.waitForFunction(()=>document.querySelector('.ob-spot').hidden);
  assert.equal(await page.locator('.ob-spot-shade:not([hidden])').count(),0);
  await page.evaluate(()=>document.querySelector('#focus').remove());
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#obCoach').evaluate(e=>e.style.top),'');
 }finally{await context.close();}
});
for(const width of [390,1440])test(`${width}px: actual navigation is blocked during City walking and restored afterwards; movement keys still work`,async()=>{
 const {page,context}=await open(width);try{
  await page.evaluate(()=>{document.querySelectorAll('[data-unified-view]').forEach(b=>b.onclick=()=>window.__nav=(window.__nav||0)+1);document.addEventListener('keydown',e=>{if(e.key==='w')window.__walk=(window.__walk||0)+1;});window.__unlock=EmuOnboarding.dom.lockCityNavigation();});
  const nav=page.locator(width>700?'#esnFeed':'#ebnFeed');
  const bounds=await nav.boundingBox();await page.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2); await nav.focus();await page.keyboard.press('Enter');await page.keyboard.press('Space');await page.keyboard.press('w');
  assert.equal(await page.evaluate(()=>window.__nav||0),0);assert.equal(await page.evaluate(()=>window.__walk),1);
  assert.equal(await nav.getAttribute('aria-disabled'),'true');
  await page.evaluate(()=>window.__unlock());await nav.click();
  assert.equal(await page.evaluate(()=>window.__nav),1);assert.equal(await nav.getAttribute('aria-disabled'),null);
 }finally{await context.close();}
});
test('the real knowledge library closes after a guide without discarding the composer draft',async()=>{
 const {page,context}=await open();try{
  await page.evaluate(()=>document.querySelector('#experience').src='/knowledge.html');
  await page.frameLocator('#experience').locator('#panel').waitFor({state:'attached'});
  await page.evaluate(()=>{const doc=document.querySelector('iframe').contentDocument;doc.querySelector('#panelTitle').textContent='マイライブラリー';doc.querySelector('#panel').classList.add('open');const title=doc.querySelector('#title');title.value='消さない下書き';doc.querySelector('#composer').classList.add('open');EmuOnboarding.dom.closeGuideLibrary();});
  assert.equal(await page.frameLocator('#experience').locator('#panel').evaluate(e=>e.classList.contains('open')),false);
  assert.equal(await page.frameLocator('#experience').locator('#title').inputValue(),'消さない下書き');
  assert.equal(await page.frameLocator('#experience').locator('#composer').evaluate(e=>e.classList.contains('open')),true);
 }finally{await context.close();}
});
for(const width of [390,1440])test(`${width}px: December notice waits for the adventure, opens the existing calendar only on click and remembers each account`,async()=>{
 const {page,context,external}=await open(width);try{
  await page.evaluate(()=>{window._chesEntered=true;EmuOnboarding.isRunning=()=>true;window.dispatchEvent(new CustomEvent('emu-onboarding-finished',{detail:{uid:'owner-a'}}));});
  assert.equal(await page.locator('#obDecemberNotice').count(),0);
  await page.evaluate(()=>EmuOnboarding.isRunning=()=>false);
  await page.locator('#obDecemberNotice').waitFor();
  assert.equal(await page.evaluate(()=>window.__calendarCalls||0),0);
  const box=await page.locator('#obDecemberNotice').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);
  await page.screenshot({path:`/workspace/outputs/onboarding-readiness-events-20261203/december-${width}.png`});
  await page.getByRole('button',{name:'12月の予定を見る',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__calendarCalls),1);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('emu-onboarding-finished',{detail:{uid:'owner-a'}})));
  assert.equal(await page.locator('#obDecemberNotice').count(),0);
  await page.evaluate(()=>{auth.currentUser.uid='owner-b';window.dispatchEvent(new CustomEvent('emu-onboarding-finished',{detail:{uid:'owner-b'}}));});
  await page.locator('#obDecemberNotice').waitFor();
  await page.evaluate(()=>auth.currentUser.uid='owner-a');
  await page.locator('#obDecemberNotice').waitFor({state:'detached'});
  assert.deepEqual(external.filter(r=>r.path!=='/api/emu/onboarding/rollout'),[]);
 }finally{await context.close();}
});
for(const date of ['2026-11-30T14:59:59Z','2026-12-31T15:00:00Z'])test(`${date}: December notice uses the Japan month and expires`,async()=>{
 const {page,context}=await open(390,date);try{
  await page.evaluate(now=>{Date.now=()=>now;window._chesEntered=true;window.dispatchEvent(new CustomEvent('emu-onboarding-finished',{detail:{uid:'owner-a'}}));},Date.parse(date));
  assert.equal(await page.locator('#obDecemberNotice').count(),0);
 }finally{await context.close();}
});

for (const input of ['pointer', 'Enter']) test(`SchoolPark remembers one early ${input} while its font is pending`, async () => {
  const {page, context} = await open(390);
  try {
    await page.evaluate(() => {
      window.AudioContext = undefined; window.webkitAudioContext = undefined;
      const timeout = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) => ms === 1500 ? 0 : timeout(fn, ms, ...args);
      document.fonts.load = () => new Promise(resolve => { window.__releaseFont = resolve; });
      EmuOnboarding._brand().then(() => { window.__brandAdvanced = true; });
    });
    await page.locator('.ob-brand').waitFor();
    assert.equal(await page.locator('.ob-brand-word').count(), 0, 'input occurs before font preparation finishes');
    if (input === 'pointer') await page.mouse.click(12, 12);
    else await page.locator('.ob-brand').press('Enter', {noWaitAfter:true});
    await page.evaluate(() => window.__releaseFont([]));
    await page.waitForFunction(() => window.__brandAdvanced === true);
  } finally { await context.close(); }
});
for (const width of [375,390,412,768,1280,1440,1920]) test(`${width}px: the instruction stays off its target in a short viewport`,async()=>{
 const {page,context}=await open(width);
 try{
  await page.setViewportSize({width,height:460});
  await page.evaluate(()=>{
   const button=document.createElement('button');button.id='layoutTarget';button.textContent='公開する';button.style.cssText='position:fixed;left:16px;top:180px;width:calc(100vw - 32px);height:90px;z-index:99998';button.onclick=()=>window.__clicked=true;document.body.append(button);
   EmuOnboarding.tools.say({text:'内容と引用元を読んで、届けてよいか確かめよう。'.repeat(10),mode:'guide'});EmuOnboarding.tools.point(button);
  });
  await page.waitForTimeout(400);
  const target=await page.locator('#layoutTarget').boundingBox(),coach=await page.locator('#obCoach').boundingBox();
  const overlap=Math.max(0,Math.min(target.x+target.width,coach.x+coach.width)-Math.max(target.x,coach.x))*Math.max(0,Math.min(target.y+target.height,coach.y+coach.height)-Math.max(target.y,coach.y));
  assert.equal(overlap,0,JSON.stringify({width,target,coach}));assert.ok(coach.y>=0&&coach.y+coach.height<=461);
  await page.locator('#layoutTarget').click();await page.locator('#obCoach button').click();assert.equal(await page.evaluate(()=>window.__clicked),true);
 }finally{await context.close();}
});
