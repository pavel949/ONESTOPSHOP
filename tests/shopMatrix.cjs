const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.E2E_BASE_URL||'http://localhost:5283'
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname))
const routes=['?tab=stays','phuket/experiences/yachts','phuket/services/flowers','phuket/services/car-rental?shop=cars','phuket/services/car-rental?shop=bikes','phuket/experiences/tours','phuket/experiences/restaurants','phuket/experiences/shows','?tab=investments','phuket/services/legal','phuket/services/transfers','?tab=situations']
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 const failures=[]
 try{
  await Promise.all([360,1440].map(async width=>{
   const p=await browser.newPage({viewport:{width,height:844},isMobile:width<640,hasTouch:width<640})
   p.setDefaultTimeout(15000)
   p.on('pageerror',e=>failures.push([width,p.url(),e.message]))
   for(const path of routes)try{
    const url=new URL('/'+path,base)
    url.searchParams.set('lang',width<640?'ru':'en')
    await p.goto(url.href)
    await p.locator('main h1:visible').first().waitFor()
    await p.waitForTimeout(500)
    const heading=await p.locator('main h1:visible').allInnerTexts()
    assert.equal(heading.length,1)
    assert(heading[0].trim())
    if(path.startsWith('phuket/'))assert.equal(new URL(p.url()).pathname,url.pathname)
    if(url.searchParams.has('shop'))assert.equal(new URL(p.url()).searchParams.get('shop'),url.searchParams.get('shop'))
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow')
    console.log(width,path,heading[0])
   }catch(e){failures.push([width,path,e.message.slice(0,180)])}
   await p.close()
  }))
  assert.deepEqual(failures,[])
 }finally{await browser.close()}
})()
