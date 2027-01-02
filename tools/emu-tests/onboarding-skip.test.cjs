'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const PUB=path.resolve(__dirname,'../../frontend/public');
let browser;
before(async()=>{browser=require('./adventure-on.cjs')(await chromium.launch({args:['--no-sandbox']}));});
after(async()=>{await browser?.close();});
async function open({width=390,loggedIn=true,skipFailure=false}={}){
  const state={steps:Object.fromEntries(['s05','s06','s07','s08'].map(s=>[s,1])),gifts:{},skipped:false};
  const calls={skip:0,resume:0,step:0,gift:0,verify:0};
  const ctx=await browser.newContext({viewport:{width,height:740},reducedMotion:'reduce'});
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.hostname==='emu-realtime.onrender.com'){
      const p=u.pathname.replace('/api/emu/onboarding','');let data={rollout:'all'},status=200;
      if(p==='/me')data={onboarding:structuredClone(state),guest:false,linked:true};
      if(p==='/skip'){calls.skip++;if(skipFailure){status=503;data={error:'UNAVAILABLE'};}else{state.skipped=true;data={ok:true,onboarding:structuredClone(state)};}}
      if(p==='/resume'){calls.resume++;state.skipped=false;data={ok:true,onboarding:structuredClone(state)};}
      if(p==='/quest/verify'){calls.verify++;data={ok:true};}
      if(p==='/step'){calls.step++;data={error:'UNEXPECTED_STEP'};status=409;}
      if(p==='/gift'){calls.gift++;data={error:'UNEXPECTED_GIFT'};status=409;}
      return route.fulfill({status,json:data});
    }
    if(u.origin!=='https://skip.test')return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="logoScreen">Emu</div><div id="walletScreen" style="display:none">LINE Google メール ウォレット</div><button id="outside" onclick="window.outsideClicks++">ほかの画面</button><iframe id="lab" style="width:100%;height:400px;border:0"></iframe><script>
window.outsideClicks=0;window.SP_OPERATOR_ADDRS=[];window.auth={currentUser:${loggedIn?"{uid:'skip-user',isAnonymous:false}":'null'}};window.connectedAccount=${loggedIn?"'0x'+'a'.repeat(40)":"''"};window._chesEntered=${loggedIn};window.emuAuthHeaders=async()=>({Authorization:'Bearer isolated'});window.showEmuFeed=()=>{};
window.openEmuKnowledgeLab=()=>{document.getElementById('lab').srcdoc='<div id="researchFields"><label><input type="checkbox" value="field-money">お金</label><label><input type="checkbox" value="field-law">法律</label></div>';};
window.login=()=>{window.auth.currentUser={uid:'skip-user',isAnonymous:false};window.connectedAccount='0x'+'a'.repeat(40);window._chesEntered=true;};
</script><link rel="stylesheet" href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script><script src="/onboarding/missions.js"></script>`});
    const f=path.resolve(PUB,'.'+u.pathname);
    if(!f.startsWith(PUB+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory())return route.fulfill({status:404,body:''});
    return route.fulfill({body:fs.readFileSync(f),contentType:({'.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream'});
  });
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.goto('https://skip.test/',{waitUntil:'domcontentloaded'});
  return {page,ctx,state,calls,errors};
}
async function intro(page){
  await page.locator('#logoScreen').click();
  await page.locator('.ob-brand').press('Enter',{noWaitAfter:true});
  await page.locator('.ob-bookfx').waitFor();
  const r=await page.locator('.ob-bookfx').boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);
}
async function research(page){
  for(const text of ['ちがう人の経験','研究は3つ']){
    await page.locator('#obCoach .text',{hasText:text}).waitFor();
    await page.locator('#obCoach .primary').click();
  }
  await page.locator('#obCoach .step',{hasText:'⑨ ① 分野を選ぶ'}).waitFor();
}
for(const width of [320,390,1440])test(`${width}px: blocked native adventure can be skipped, stays skipped on reload and resumes from settings`,async()=>{
  const x=await open({width});
  try{
    await intro(x.page);await research(x.page);
    await x.page.locator('#outside').click({force:true});assert.equal(await x.page.evaluate(()=>outsideClicks),0);
    const b=await x.page.locator('#obSkip').boundingBox();assert.ok(b.x>=0&&b.x+b.width<=width&&b.height>=44);
    await x.page.locator('#obSkip').click();
    await x.page.waitForFunction(()=>!EmuOnboarding.isRunning());
    await x.page.locator('#outside').click();assert.equal(await x.page.evaluate(()=>outsideClicks),1);
    await x.page.evaluate(()=>dispatchEvent(new CustomEvent('emu-quest-report-saved',{detail:{questId:'q1',logId:'log1'}})));
    await x.page.waitForTimeout(700);
    assert.equal(x.calls.verify,1,'normal voluntary quest records still work after skipping');
    assert.equal(x.calls.skip,1);assert.equal(x.calls.step,0);assert.equal(x.calls.gift,0);
    assert.equal(await x.page.locator('#obCoach:visible,.ob-spot:visible,.ob-spot-shade:visible,.ob-dim:visible').count(),0);
    await x.page.reload();await x.page.waitForTimeout(900);
    assert.equal(await x.page.locator('.ob-brand:visible,#obCoach:visible').count(),0);
    await x.page.evaluate(()=>{void EmuOnboarding.resume();});
    await introAfterResume(x.page);await research(x.page);
    assert.equal(x.calls.resume,1);assert.deepEqual(x.errors,[]);
  }finally{await x.ctx.close();}
});
async function introAfterResume(page){
  await page.locator('.ob-brand').press('Enter',{noWaitAfter:true});await page.locator('.ob-bookfx').waitFor();
  const r=await page.locator('.ob-bookfx').boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);
}
test('skip before login uses the ordinary login, creates no guest and carries the skip into the signed-in Passport',async()=>{
  const x=await open({loggedIn:false});
  try{
    await intro(x.page);await x.page.locator('#obCoach:visible').waitFor();await x.page.locator('#obSkip').click();
    assert.equal(await x.page.locator('#walletScreen').isVisible(),true);
    assert.equal(x.calls.skip,0);
    await x.page.evaluate(()=>login());
    await x.page.waitForTimeout(1200);
    assert.equal(x.state.skipped,true);assert.equal(x.calls.skip,1);
    assert.equal(x.calls.step,0);assert.equal(x.calls.gift,0);
    assert.equal(await x.page.locator('#obCoach:visible').count(),0);assert.deepEqual(x.errors,[]);
  }finally{await x.ctx.close();}
});
test('a failed skip save releases the UI immediately and retries the preference on reload',async()=>{
  const x=await open({skipFailure:true});
  try{
    await intro(x.page);await research(x.page);await x.page.locator('#obSkip').click();
    await x.page.waitForFunction(()=>!EmuOnboarding.isRunning());await x.page.waitForTimeout(200);
    assert.equal(await x.page.evaluate(()=>localStorage.getItem('emuOb.skip.skip-user')),'1');
    await x.page.reload();await x.page.waitForTimeout(900);
    assert.equal(x.calls.skip,2);assert.equal(await x.page.locator('.ob-brand:visible,#obCoach:visible').count(),0);
    assert.equal(x.calls.gift,0);assert.deepEqual(x.errors,[]);
  }finally{await x.ctx.close();}
});


for(const scene of ['brand','book'])test(`冒険の最初の${scene}演出からもスキップでき、演出と案内が再表示されない`,async()=>{
  const x=await open({loggedIn:false});
  try{
    await x.page.locator('#logoScreen').click();await x.page.locator('.ob-brand').waitFor();
    if(scene==='book'){await x.page.locator('.ob-brand').press('Enter',{noWaitAfter:true});await x.page.locator('.ob-bookfx').waitFor();}
    if(process.env.EMU_TEST_OUTPUT){await x.page.locator('.ob-brand-word').waitFor();await x.page.waitForTimeout(600);fs.mkdirSync(process.env.EMU_TEST_OUTPUT,{recursive:true});await x.page.screenshot({path:path.join(process.env.EMU_TEST_OUTPUT,'skip-'+scene+'-390.png')});}
    await x.page.locator('#obSkip').click();await x.page.waitForTimeout(1800);
    assert.equal(await x.page.locator('#walletScreen').isVisible(),true);
    assert.equal(await x.page.locator('.ob-layer:visible,#obCoach:visible').count(),0);
    assert.equal(await x.page.evaluate(()=>EmuOnboarding.isRunning()),false);
    assert.equal(x.calls.step,0);assert.equal(x.calls.gift,0);assert.deepEqual(x.errors,[]);
  }finally{await x.ctx.close();}
});
