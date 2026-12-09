const {chromium}=require('playwright');
const fs=require('node:fs/promises');
async function run(){
  const [base,file]=process.argv.slice(2);
  const browser=await chromium.launch({executablePath:process.env.CITY_CHROMIUM_PATH,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try{
    const page=await browser.newPage({viewport:{width:680,height:390}});
    await page.addInitScript(()=>{localStorage.setItem('sp-city-weather','clear');localStorage.setItem('sp-city-view','first');localStorage.setItem('sp-city-quality','low');});
    await page.goto(base+'/schoolpark/city-showroom.html?cityTime=morning&place=pavilion',{waitUntil:'domcontentloaded'});
    const canvas=page.locator('.cs-canvas[data-ready=true]');await canvas.waitFor();
    await page.locator('[data-shop=menu]').click();await page.locator('[data-shop=map]').click();
    const chunks=[];
    await page.exposeFunction('recordCityFrame',b64=>{chunks.push(Buffer.from(b64,'base64'));});
    await canvas.evaluate(c=>{
      const stream=c.captureStream(10),rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:580000});
      const writes=[];rec.ondataavailable=e=>{writes.push((async()=>{
        const bytes=new Uint8Array(await e.data.arrayBuffer());let str='';
        for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
        await window.recordCityFrame(btoa(str));
      })());};
      window.finishRecording=()=>new Promise(resolve=>{rec.onstop=async()=>{await Promise.all(writes);stream.getTracks().forEach(t=>t.stop());resolve();};rec.stop();});
      rec.start(1000);
    });
    await page.locator('[data-shop=garden-walk]').click();
    await page.waitForFunction(()=>['arrived','blocked'].includes(document.querySelector('.cs-canvas').dataset.walkthrough),null,{timeout:900000,polling:500});
    await page.evaluate(()=>window.finishRecording());
    const state=await canvas.evaluate(c=>({route:c.dataset.walkthrough,pose:JSON.parse(c.dataset.position)}));
    console.log(state);
    if(state.route!=='arrived'||state.pose.height!==15)throw Error('Route failed');
    await fs.writeFile(file,Buffer.concat(chunks));
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
