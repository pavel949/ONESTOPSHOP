const {chromium}=require("playwright")
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 try{
  await Promise.all(['stays','investments'].map(async tab=>{
   const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
   page.setDefaultTimeout(16000)
   await page.goto((process.env.E2E_BASE_URL||'http://localhost:5199')+'/?tab='+tab+'&lang=ru')
   const control=page.locator('[data-market-bar] [aria-haspopup=dialog]')
   const dialog=page.locator('dialog.filter-sheet[open]')
   await control.waitFor()
   for(const width of [320,360,390,430,768,1024,1440]){
    await page.setViewportSize({width,height:844})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tab+' overflow '+width)
    await control.click()
    await dialog.waitFor()
    // One window everywhere: the whole screen on a phone, a drawer beside the results on a wide screen.
    const box=await dialog.boundingBox()
    assert(width<640?box.width===width:box.width<width/1.5,tab+' window '+width+' '+box.width)
    assert(box.x+box.width<=width+1&&box.height<=845,tab+' window fits '+width)
    assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),tab+' window overflow '+width)
    assert(await dialog.locator('fieldset').count()>1,tab+' questions '+width)
    if(width%20)await page.keyboard.press('Escape')
    else await dialog.getByRole('button',{name:'Закрыть',exact:true}).click()
    await dialog.waitFor({state:'detached'})
    assert(await control.evaluate(b=>b===document.activeElement),tab+' focus returns '+width)
    console.log(tab,width)
   }
  }))
 }finally{await browser.close()}
})()
