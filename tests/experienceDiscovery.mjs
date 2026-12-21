// Read-only local UX smoke test. The guest sees request-only examples offline.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const vite=await createServer({
  cacheDir:(process.env.TMPDIR||'/tmp')+'/oss-experience-discovery',
  server:{host:'127.0.0.1',port:5428,strictPort:true,hmr:false,watch:null}
})
await vite.listen()
const base='http://127.0.0.1:5428'
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
 for(const width of [360,1440]){
  const page=await browser.newPage({viewport:{width,height:840},isMobile:width<700,hasTouch:width<700,serviceWorkers:'block'})
  page.setDefaultTimeout(15000)
  await page.route('**/*',route=>new URL(route.request().url()).origin===base ? route.continue() : route.abort())
  const today=page.getByRole('button',{name:'Сегодня',exact:true})
  for(const niche of ['tours','yachts','shows']){
   const path='/phuket/experiences/'+niche
   await page.goto(base+path+'?lang=ru&party=4',{waitUntil:'domcontentloaded'})
   await page.locator('.market-facets').waitFor()
   assert.equal(await today.count(),1)
   await today.click()
   await page.waitForURL(url=>url.pathname===path&&url.searchParams.has('date'))
   assert.equal(await today.getAttribute('aria-pressed'),'true')
   const trip=page.locator('[data-trip-directory] [data-trip]').first()
   await trip.waitFor()
   assert.equal(new URL(page.url()).searchParams.get('party'),'4')
   await today.click()
   await page.waitForURL(url=>url.pathname===path&&!url.searchParams.has('date'))
   if(niche==='tours'){
     const family=page.getByRole('button',{name:'С детьми',exact:true})
     await family.click()
     await page.waitForURL(url=>url.searchParams.get('withKids')==='1')
     await page.reload({waitUntil:'domcontentloaded'})
     await page.locator('.market-facets button[aria-pressed=true]').first().waitFor()
     assert.equal(await family.getAttribute('aria-pressed'),'true')
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   console.log('PASS',width,niche)
  }
  await page.close()
 }
}finally{
 await browser?.close()
 await vite.close()
}
