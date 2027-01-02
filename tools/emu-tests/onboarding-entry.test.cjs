'use strict';
// Entry/controller coverage. Native chapters have their own flow tests; these
// isolated chapter callbacks record order without creating posts or rewards.
const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const PUB = path.resolve(__dirname,'../../frontend/public');
const STEPS = Array.from({length:12},(_,i) => 's'+String(i+5).padStart(2,'0'));
let browser;
before(async () => { browser=require('./adventure-on.cjs')(await chromium.launch({args:['--no-sandbox']})); });
after(async () => { await browser?.close(); });

function bootstrap() {
  window.__chapters=[];window.__logins=0;window.__guests=0;window.__finales=0;
  window.auth={currentUser:null};window.connectedAccount='';window._chesEntered=false;
  window.emuAuthHeaders=async()=>({Authorization:'Bearer isolated-entry-test'});
  window.completeLogin=(method='line')=>{
    window.__logins++;window.connectedAccount='0x'+'a'.repeat(40);
    window.auth.currentUser={uid:'existing-passport',isAnonymous:false};
    window.emuAuth={type:method};window._chesEntered=true;
    if(window.__resolveRestore)window.__resolveRestore();
  };
  window.CHES={whenAuthStateResolved:()=>window.__restoring||Promise.resolve(),startGuest:async()=>{
    window.__guests++;window.connectedAccount='0x'+'a'.repeat(40);window.emuAuth={type:'guest'};
    window.auth.currentUser={uid:'new-passport',isAnonymous:true};window._chesEntered=true;return true;
  }};
  window.emuProfileOf=async()=>({displayName:'前から使っている人'});
  window.openSpPassport=async()=>{
    if(document.getElementById('spPassport'))return;
    const root=document.createElement('div');root.id='spPassport';
    root.innerHTML='<div data-tour="pp-id"><span class="spp-num-val">SP-EXISTING-PASSPORT</span></div>';
    root.style.cssText='position:fixed;left:30px;top:100px;width:300px;height:100px;background:white';
    document.body.appendChild(root);
  };
  window.closeSpPassport=()=>document.querySelector('#spPassport')?.remove();
}

async function open({saved=[],legacyDone=false,pending=false}={}) {
  const state={steps:Object.fromEntries(saved.map(s=>[s,1])),gifts:{complete300:1},farewellVersion:2,linkReviewVersion:2};
  const calls={reads:0,writes:[]};
  const context=await browser.newContext({viewport:{width:390,height:740},reducedMotion:'reduce'});
  if(pending)await context.addInitScript(()=>localStorage.setItem('emuOb.stage','existing-login'));
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.host==='emu-realtime.onrender.com'){
      const p=u.pathname.replace('/api/emu/onboarding','');let data={rollout:'all'};
      if(p==='/me'){calls.reads++;data={onboarding:{...state,done:legacyDone||STEPS.every(s=>state.steps[s])},linked:true,guest:false};}
      if(p==='/step'){const step=route.request().postDataJSON().step;calls.writes.push(step);state.steps[step]=1;data={onboarding:{...state,done:STEPS.every(s=>state.steps[s])}};}
      return route.fulfill({json:data});
    }
    if(u.origin!=='https://entry.test')return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body><div id="logoScreen">Emu</div><div id="walletScreen" style="display:none">LINE Google メール ウォレット</div><script>(${bootstrap.toString()})();${pending?'window.__restoring=new Promise(resolve=>window.__resolveRestore=resolve);':''}</script><link rel="stylesheet" href="/onboarding/onboarding.css"><script src="/onboarding/onboarding.js"></script><script>for(let i=6;i<=16;i++){const step='s'+String(i).padStart(2,'0');EmuOnboarding.chapters.push({step,run:async()=>{window.__chapters.push(step)}})}EmuOnboarding.finale=async()=>{window.__finales++};</script>`});
    const file=path.resolve(PUB,'.'+u.pathname);
    if(!file.startsWith(PUB+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});
    return route.fulfill({body:fs.readFileSync(file),contentType:({'.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream'});
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('https://entry.test/',{waitUntil:'domcontentloaded'});
  await page.locator('#logoScreen').click();
  await page.locator('.ob-brand').press('Enter',{noWaitAfter:true});
  await page.locator('.ob-bookfx').waitFor();
  const r=await page.locator('.ob-bookfx').boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);
  return {page,context,calls,errors};
}
async function welcomeChoices(page){
  for(const text of ['やあ、はじめまして','みんなが経験したこと','まずは、きみの']){
    await page.locator('#obCoach .text',{hasText:text}).waitFor();
    await page.locator('#obCoach .ob-actions button.primary').click();
  }
}
async function chooseExisting(page){
  await welcomeChoices(page);
  await page.getByRole('button',{name:'使ったことがある',exact:true}).click();
  await page.getByRole('button',{name:'ログイン画面へ',exact:true}).click();
  await page.locator('#walletScreen').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('emuOb.stage')),'existing-login');
}
async function finish(x,{passport=false}={}){
  if(passport){
    await x.page.locator('#obCoach .text',{hasText:'もうできているね'}).waitFor();
    await x.page.locator('#obCoach .ob-actions button.primary').click();
  }
  await x.page.waitForFunction(()=>!EmuOnboarding.isRunning());
  assert.equal(await x.page.evaluate(()=>localStorage.getItem('emuOb.stage')),null);
  assert.deepEqual(x.errors,[]);
}

for(const method of ['line','google','email','wallet'])test(`${method}: choosing existing logs in once, then uses all the same unfinished chapters`,async()=>{
  const x=await open();try{
    await chooseExisting(x.page);await x.page.evaluate(method=>completeLogin(method),method);
    await finish(x,{passport:true});
    assert.deepEqual(await x.page.evaluate(()=>window.__chapters),STEPS.slice(1));
    assert.deepEqual(x.calls.writes,STEPS);
    assert.equal(await x.page.evaluate(()=>window.__logins),1);
    assert.equal(await x.page.evaluate(()=>window.__guests),0,'never create a replacement passport');
    assert.equal(await x.page.evaluate(()=>window.__finales),1);
  }finally{await x.context.close();}
});

test('a first-time guest creates the passport, then uses the exact same chapter sequence',async()=>{
  const x=await open();try{
    const next=async()=>x.page.locator('#obCoach .ob-actions button.primary').click();
    await welcomeChoices(x.page);
    await x.page.getByRole('button',{name:'はじめて！',exact:true}).click();
    await x.page.locator('#obCoach .text',{hasText:'SchoolPark ID'}).waitFor();await next();
    await x.page.getByRole('textbox',{name:'ニックネーム',exact:true}).fill('はじめての人');await next();
    await x.page.locator('.ob-avatar-pick button').first().click();await next();
    for(const text of ['記念日','スタンプ','この端末の中だけ','できた！']){
      await x.page.locator('#obCoach .text',{hasText:text}).waitFor();await next();
    }
    await finish(x);
    assert.deepEqual(await x.page.evaluate(()=>window.__chapters),STEPS.slice(1));
    assert.deepEqual(x.calls.writes,STEPS);
    assert.equal(await x.page.evaluate(()=>window.__guests),1);
    assert.equal(await x.page.evaluate(()=>window.__logins),0);
    assert.equal(await x.page.evaluate(()=>window.__finales),1);
  }finally{await x.context.close();}
});

test('an unfinished returning passport resumes saved chapters; legacy done alone cannot skip missing experiences',async()=>{
  const x=await open({saved:STEPS.slice(0,4),legacyDone:true});try{
    await chooseExisting(x.page);await x.page.evaluate(()=>completeLogin());await finish(x);
    assert.deepEqual(await x.page.evaluate(()=>window.__chapters),STEPS.slice(4));
    assert.deepEqual(x.calls.writes,STEPS.slice(4));
    assert.equal(await x.page.evaluate(()=>window.__finales),1);
  }finally{await x.context.close();}
});

test('someone who already finished the entire adventure does not repeat it',async()=>{
  const x=await open({saved:STEPS});try{
    await chooseExisting(x.page);await x.page.evaluate(()=>completeLogin());await finish(x);
    assert.deepEqual(await x.page.evaluate(()=>window.__chapters),[]);
    assert.deepEqual(x.calls.writes,[]);
    assert.equal(await x.page.evaluate(()=>window.__finales),0);
  }finally{await x.context.close();}
});

test('after a provider redirect, wait for that one login and resume the same unfinished adventure',async()=>{
  const x=await open({saved:['s05'],pending:true});try{
    await x.page.waitForTimeout(1000);
    assert.equal(await x.page.getByRole('button',{name:'使ったことがある',exact:true}).count(),0);
    assert.equal(x.calls.reads,0,'do not load progress under an unresolved identity');
    await x.page.evaluate(()=>completeLogin('google'));await finish(x);
    assert.deepEqual(await x.page.evaluate(()=>window.__chapters),STEPS.slice(1));
    assert.equal(await x.page.evaluate(()=>window.__logins),1);
    assert.equal(await x.page.evaluate(()=>window.__guests),0);
  }finally{await x.context.close();}
});
