/* Run against a static Preview with the public, read-only showroom catalog. */
const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
async function main() {
  const [base, directory, location] = process.argv.slice(2);
  await fs.mkdir(directory, {recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CITY_CHROMIUM_PATH || undefined,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--disable-dev-shm-usage']});
  try {
    for (const [width,height] of [[1280,720],[390,844]]) {
      const page = await browser.newPage({viewport:{width,height},hasTouch:width<600,deviceScaleFactor:1});
      await page.addInitScript(()=>{localStorage.setItem('sp-city-view','first');localStorage.setItem('sp-city-weather','clear');});
      await page.goto(new URL('/schoolpark/city-showroom.html?cityTime=day',base).href,{waitUntil:'domcontentloaded'});
      await page.waitForSelector('canvas[data-ready=true]',{timeout:90000});
      if(location){
        await page.locator('[data-shop=menu]').click();
        await page.locator('[data-shop=waypoint][data-value="'+location+'"]').click();
      }
      await page.waitForTimeout(1800);
      const metrics=await page.evaluate(async()=>{
        const c=document.querySelector('.cs-canvas'), gl=c.getContext('webgl2');
        const ext=gl.getExtension('WEBGL_debug_renderer_info');
        const times=[];
        while(times.length<32) times.push(await new Promise(requestAnimationFrame));
        const frames=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
        return {fps:1000*(times.length-1)/(times.at(-1)-times[0]),p95FrameMs:frames[Math.floor(frames.length*.95)],
          gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown',browser:navigator.userAgent,
          drawCalls:c.dataset.drawCalls,triangles:c.dataset.triangles,position:c.dataset.position,
          loadedResources:performance.getEntriesByType('resource').filter(e=>e.name.startsWith(window.location.origin)).map(e=>({name:new URL(e.name).pathname,encodedBytes:e.encodedBodySize}))};
      });
      const label=[location||'street',width].join('-');
      await fs.writeFile(path.join(directory,label+'.json'),JSON.stringify(metrics,null,2));
      await page.screenshot({path:path.join(directory,label+'.png')});
      console.log(label,metrics.fps,metrics.drawCalls,metrics.triangles);
      await page.close();
    }
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
