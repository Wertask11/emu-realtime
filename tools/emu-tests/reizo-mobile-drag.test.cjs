'use strict';
const {test,before,after}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {chromium}=require('playwright');
const PUB=path.resolve(__dirname,'../../frontend/public'),SOURCE=fs.readFileSync(path.join(PUB,'index.html'),'utf8');
const start=SOURCE.indexOf('<div id="spReizoPanel"');const panel=SOURCE.slice(start,SOURCE.indexOf('\n\n<script>',start));
const cssStart=SOURCE.indexOf('.sp-reizo-panel {');const css=SOURCE.slice(cssStart,SOURCE.indexOf('/* ═',cssStart));
let browser;before(async()=>browser=await chromium.launch({args:['--no-sandbox']}));after(async()=>browser?.close());
async function open(width,height=740,reverse=false){
 const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:width<700});
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());if(u.origin!=='http://float.test')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0}${css}.emu-float-handle{touch-action:none;user-select:none}header{height:64px} .sp-reizo-panel{color:#e8cf90}</style><header><span id="emuHeaderProfile"></span></header>${panel}<script>window.__sent=0;window.__askMode=false;window.spReizoOpen=()=>document.querySelector('#spReizoPanel').classList.add('open');window.spReizoClose=()=>document.querySelector('#spReizoPanel').classList.remove('open');window.spReizoAsk=()=>window.__sent++;window.spReizoSend=()=>window.__sent++;window.spReizoKeydown=()=>{};window.ReizoAsk={active:()=>window.__askMode,enter:()=>window.__askMode=true,leave:()=>window.__askMode=false};</script>${(reverse?['/reizo/mode-switch.js','/reizo-float.js']:['/reizo-float.js','/reizo/mode-switch.js']).map(s=>'<script src="'+s+'"></script>').join('')}`});
  const file=path.resolve(PUB,'.'+u.pathname);if(!file.startsWith(PUB+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
  return route.fulfill({body:fs.readFileSync(file),contentType:({'.js':'text/javascript','.jpg':'image/jpeg'})[path.extname(file)]||'application/octet-stream'});
 });
 const page=await context.newPage();page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://float.test/',{waitUntil:'domcontentloaded'});await page.evaluate(()=>spReizoOpen());await page.locator('#spReizoPanel .emu-float-grab').waitFor();
 return {page,context,errors};
}
async function swipe(page,locator,dx,dy){const r=await locator.boundingBox(),cdp=await page.context().newCDPSession(page);const x=r.x+r.width/2,y=r.y+r.height/2;await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});for(let n=1;n<=6;n++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*n/6,y:y+dy*n/6,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();await page.waitForTimeout(350);}
for(const width of [375,390,412,1280])test(`${width}px: real touch moves the actual chat, without selecting a mode or sending a message`,async()=>{
 const {page,context,errors}=await open(width);try{
  const chat=page.locator('#spReizoPanel'),grip=chat.locator('.emu-float-grab');const before=await chat.boundingBox();
  assert.ok((await grip.boundingBox()).height>=(width<700?44:32));await swipe(page,grip,0,80);const moved=await chat.boundingBox();assert.ok(moved.y-before.y>60,JSON.stringify({before,moved}));
  assert.equal(await page.locator('.sp-reizo-mode-menu:not([hidden])').count(),0);assert.equal(await page.evaluate(()=>window.__sent),0);assert.equal(await page.locator('html.emu-float-dragging').count(),0);
  await page.locator('.sp-reizo-mode').tap();await page.locator('[data-mode="request"]').tap();assert.equal(await page.evaluate(()=>window.__askMode),true);
  await page.locator('.sp-reizo-close').tap();await page.evaluate(()=>spReizoOpen());await page.waitForTimeout(50);assert.ok(Math.abs((await chat.boundingBox()).y-moved.y)<2);
  await page.reload({waitUntil:'domcontentloaded'});await page.evaluate(()=>spReizoOpen());await page.waitForTimeout(50);assert.ok(Math.abs((await chat.boundingBox()).y-moved.y)<2);
  if(width===390){fs.mkdirSync('/workspace/outputs/reizo-mobile-drag-20261203',{recursive:true});await page.screenshot({path:'/workspace/outputs/reizo-mobile-drag-20261203/chat-390.png'});}
  await page.locator('#spReizoInput').fill('入力はそのまま');assert.equal(await page.locator('#spReizoInput').inputValue(),'入力はそのまま');
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
});
test('mobile: mode button stays a mode button, resize still works, and another script order keeps one movement bar',async()=>{
 const {page,context,errors}=await open(390,740,true);try{
  const chat=page.locator('#spReizoPanel'),before=await chat.boundingBox();await swipe(page,page.locator('.sp-reizo-mode'),0,45);assert.ok(Math.abs((await chat.boundingBox()).y-before.y)<2);
  const resize=page.locator('.emu-float-resize:not([hidden])');await swipe(page,resize,-50,-40);assert.ok((await chat.boundingBox()).width<before.width-30);assert.equal(await chat.locator('.emu-float-grab').count(),1);const small=await chat.boundingBox();await swipe(page,chat.locator('.emu-float-grab'),35,0);assert.ok((await chat.boundingBox()).x-small.x>20);
  await chat.locator('.emu-float-grab').focus();await page.keyboard.press('ArrowDown');assert.ok((await chat.boundingBox()).y>before.y);
  await page.setViewportSize({width:390,height:500});await page.waitForTimeout(50);const r=await chat.boundingBox();assert.ok(r.x>=0&&r.x+r.width<=391&&r.y>=0&&r.y<450);assert.deepEqual(errors,[]);
 }finally{await context.close();}
});
