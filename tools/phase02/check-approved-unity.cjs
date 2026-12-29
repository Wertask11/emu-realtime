const {chromium}=require('playwright-core'), assert=require('node:assert/strict');
const root=process.cwd();
(async()=>{
 const build=require(root+'/tools/phase02/official-embed.cjs').loadOfficialEmbed();
 const srv=require(root+'/tools/phase02/preview.cjs').createPreview({integrationBuild:build,
   currentSession:async()=>({uid:'isolated-unity',passportId:'isolated-test',expiresAt:Date.now()+60000}),
   currentPass:async()=>({passportId:'isolated-test',status:'verified',checkedAt:Date.now(),expiresAt:Date.now()+60000}),
   currentKyc:async()=>null});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage();
  await page.addInitScript(()=>{window.bridgeLog=[];window.addEventListener('message',e=>{if(e.origin===location.origin&&e.data?.v===1)window.bridgeLog.push([e.data.op,e.data.build||e.data.state]);});});
  await page.goto('http://127.0.0.1:'+srv.address().port+'/city');
  await page.waitForFunction(id=>window.bridgeLog.some(m=>m[0]==='ready'&&m[1]===id),build.id,{timeout:100000});
  const frame=page.frames().find(f=>f.url().includes('/city-app/'));
  await frame.waitForFunction(()=>window.bridgeLog.some(m=>m[0]==='session'&&m[1]==='entered'),null,{timeout:15000});
  assert.equal(await frame.locator('canvas').count(),1);
  console.log('PASS approved Unity WebGL build',build.id,'actual ready and entered response, canvas loaded (isolated admission)');
 }finally{await browser.close();srv.close();}
})().then(()=>process.exit(0),e=>{console.error(e.message);process.exit(1)});
