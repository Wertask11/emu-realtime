'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const PUB=path.resolve(__dirname,'../../frontend/public');
let browser;
before(async()=>{browser=await chromium.launch({args:['--no-sandbox']});});after(async()=>browser?.close());
async function open(width=390){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:true,isMobile:width<=760});
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());if(u.origin!=='https://feed.test')return route.abort();
    const file=path.resolve(PUB,'.'+u.pathname);
    if(!file.startsWith(PUB+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});
    let body=fs.readFileSync(file);
    if(u.pathname==='/knowledge.html')body=body.toString().replace('</head>','<link rel="stylesheet" href="/emu-theme/emu-ehon.css"></head>');
    return route.fulfill({contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream',body});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  await page.goto('https://feed.test/knowledge.html',{waitUntil:'domcontentloaded',timeout:30000});
  await page.evaluate(()=>window.postMessage({type:'emu-knowledge-posts',monthlyTheme:'経験',posts:[{id:'fixture',address:'other',displayName:'書き手',title:'スワイプを試せる知識',body:'読んでいるときも、縦にはそのままスクロールできます。'.repeat(6),tags:['経験'],goodCount:3,changeCount:1,createdAt:new Date().toISOString()}]},location.origin));
  await page.locator('#topFilters [data-filter=recommended]').click();
  return{page,context,errors};
}
async function swipe(page,locator,dx,dy=0){
  await locator.scrollIntoViewIfNeeded();const r=await locator.boundingBox();
  const x=dx<0?r.x+r.width*.8:r.x+r.width*.2,y=r.y+Math.min(r.height/2,30);
  const session=await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
  for(let i=1;i<=7;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/7,y:y+dy*i/7,id:1}]});
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await session.detach();await page.waitForTimeout(450);
}
const active=page=>page.locator('#topFilters [data-filter][aria-pressed=true]').getAttribute('data-filter');
for(const width of [375,390,412])test(`${width}px: native feed changes all five filters by real touch, and buttons still work`,async()=>{
  const{page,context,errors}=await open(width);try{
    for(const expected of ['new','monthly','good','change']){
      await swipe(page,page.locator('#posts .body').first(),-150);
      assert.equal(await active(page),expected);
    }
    await swipe(page,page.locator('#posts .body').first(),-150);assert.equal(await active(page),'change','no wrap at the final filter');
    await swipe(page,page.locator('#posts .body').first(),150);assert.equal(await active(page),'good');
    await page.locator('#topFilters [data-filter=new]').click();assert.equal(await active(page),'new');
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
});
test('vertical, short and control gestures do not change the feed; composer text remains intact',async()=>{
  const{page,context,errors}=await open();try{
    const body=page.locator('#posts .body').first();
    await swipe(page,body,10,-80);assert.equal(await active(page),'recommended');
    await swipe(page,body,-25);assert.equal(await active(page),'recommended');
    await page.locator('[data-compose]').first().click();
    await page.locator('#body').fill('消さない入力');
    await swipe(page,page.locator('#body'),-100);assert.equal(await active(page),'recommended');
    assert.equal(await page.locator('#body').inputValue(),'消さない入力');
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
});
test('desktop keeps click navigation; removed tasks have no UI or data loader',async()=>{
  const{page,context,errors}=await open(1280);try{
    await swipe(page,page.locator('#posts .body').first(),-150);assert.equal(await active(page),'recommended');
    assert.equal(await page.locator('#sideTasks').count(),0);
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
});

test('removing tasks preserves active/completed quests in the native quest hub and redirects legacy tasks links',async()=>{
  const{page,context,errors}=await open();try{
    await page.evaluate(()=>{const frame=document.createElement('iframe');frame.id='questFixture';frame.src='/schoolpark/dao.html?screen=tasks';frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:200';document.body.appendChild(frame);});
    await page.waitForFunction(()=>document.querySelector('#questFixture').contentWindow.app);
    const frame=page.frameLocator('#questFixture');
    const result=await frame.locator('body').evaluate(()=>{
      app.setState({quests:[{id:'ongoing',title:'進行中の挑戦',status:'OPEN',iTook:true,iDone:false,reportSteps:[]},{id:'finished',title:'完走した挑戦',status:'CLOSED',iTook:true,iDone:true,reportSteps:[]}],noQuests:false,qTab:'done'});
      const values=app.renderVals();app.go('tasks')();
      return{screen:app.state.screen,ongoing:values.myQuests.map(q=>q.title),finished:values.doneQuests.map(q=>q.title)};
    });
    assert.deepEqual(result,{screen:'experiments',ongoing:['進行中の挑戦'],finished:['完走した挑戦']});
    await frame.getByText('完走した挑戦',{exact:true}).first().waitFor();
    assert.equal(await frame.locator('[data-tour="tasks-intro"]').count(),0);
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
});
