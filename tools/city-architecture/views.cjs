const {chromium}=require('playwright');
const fs=require('node:fs/promises'),path=require('node:path');
const [base,out]=process.argv.slice(2);
async function run(){
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CITY_CHROMIUM_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--disable-dev-shm-usage']});
  try{
    for(const [time,width,height] of [['day',1024,640],['night',1024,640],['day',390,844]]){
      const page=await browser.newPage({viewport:{width,height},hasTouch:width<500});
      page.on('pageerror',e=>console.error(e.message));
      await page.addInitScript(()=>{localStorage.setItem('sp-city-view','first');localStorage.setItem('sp-city-weather','clear');localStorage.setItem('sp-city-quality','medium');});
      await page.goto(base+'/schoolpark/city-showroom.html?place=avenue&cityTime='+time,{waitUntil:'domcontentloaded'});
      const canvas=page.locator('canvas[data-ready=true]');await canvas.waitFor({timeout:90000});
      const map=async()=>{await page.locator('[data-shop=menu]').click();await page.locator('[data-shop=map]').click();};
      if(time==='day'){
        await canvas.focus();await page.keyboard.down('w');await page.waitForTimeout(1100);await page.keyboard.up('w');
        if(width===390){
          const box=await canvas.boundingBox();await page.touchscreen.tap(box.width*.53,box.height*.75);
          await page.waitForTimeout(500);
        }
        await page.screenshot({path:path.join(out,width<500?'21-mobile.png':'20-pc.png')});
      }
      if(width<500){await page.close();continue;}
      await map();
      let ids=await page.locator('[data-shop=outlook]').evaluateAll(els=>els.map(e=>e.dataset.value));
      if(time==='night')ids=['bFront'];
      const numbers=[1,2,3,4,5,6,8,9,10,11,12,13,14,15,16,17,18,19];
      for(const [index,id] of ids.entries()){
        if(index)await map();
        await page.getByText('建築を眺める',{exact:true}).click();
        await page.locator('[data-shop=outlook][data-value="'+id+'"]').click();
        await canvas.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const n=time==='night'?7:numbers[index];
        await page.screenshot({path:path.join(out,String(n).padStart(2,'0')+'-'+id+(time==='night'?'-night':'')+'.png')});
        console.log(n,id);
      }
      await page.close();
    }
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
