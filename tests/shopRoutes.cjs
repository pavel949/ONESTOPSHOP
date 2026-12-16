const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.E2E_BASE_URL||'http://localhost:5283'
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname))
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 try{
 for(const [tab,choices] of Object.entries({services:{'Цветы':'flowers','Авто и байки':'car-rental'},experiences:{'Яхты и катамараны':'yachts','Экскурсии':'tours','Шоу и билеты':'shows','Рестораны':'restaurants'}})){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 p.setDefaultTimeout(18000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(base+'/?tab='+tab+'&lang=ru')
 for(const [name,slug] of Object.entries(choices)){
 const collections=p.getByRole('navigation',{name:'Подборки каталога'})
 const tile=collections.getByRole('button',{name,exact:true})
 await tile.click()
 await p.waitForURL(u=>u.pathname==='/phuket/'+tab+'/'+slug)
 await p.locator('main h1').first().waitFor()
 console.log(name,p.url(),await p.locator('main h1').allTextContents())
 assert(p.url().includes(slug))
 await collections.waitFor({state:'detached'})
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 await p.locator('.market-quick button[aria-controls]').last().click()
 const panel=p.locator('dialog[open]').last()
 await panel.getByText(/К результатам/).last().click()
 await p.reload()
 await p.locator('main h1').first().waitFor()
 assert(p.url().includes(slug))
 await p.goBack()
 await tile.waitFor()
 }
 assert.deepEqual(errors,[])
 await p.close()
 }
 }finally{await browser.close()}
})()
