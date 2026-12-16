const {chromium}=require("playwright")
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 try{
  await Promise.all(['stays','investments'].map(async tab=>{
   const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
   const id=tab==='stays'?'stay-more-filters':'buy-facets'
   page.setDefaultTimeout(16000)
   await page.goto((process.env.E2E_BASE_URL||'http://localhost:5199')+'/?tab='+tab+'&lang=ru')
   const control=page.locator('[aria-controls="'+id+'"]')
   await control.waitFor()
   for(const width of [320,360,390,430,768,1024,1440]){
    await page.setViewportSize({width,height:844})
    await page.waitForFunction(id=>document.getElementById(id)?.matches(innerWidth<640?'dialog':'div'),id)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tab+' overflow '+width)
    if(width<640){
     await control.click()
     const dialog=page.locator('dialog[open]#'+id)
     await dialog.locator('header button').click()
     await dialog.waitFor({state:'hidden'})
    }
    console.log(tab,width)
   }
  }))
 }finally{await browser.close()}
})()
