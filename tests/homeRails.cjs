const assert=require('node:assert/strict')
const app=require('express')(),{chromium}=require('playwright')
app.use(require('express').static('dist'));app.use((req,res)=>req.url.startsWith('/api/')?res.sendStatus(503):res.sendFile(process.cwd()+'/dist/index.html'))
const server=app.listen(3177,'127.0.0.1')
;(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
try{for(let width of [390,1440,320,430,768]){
let p=await b.newPage({viewport:{width,height:844},hasTouch:width<800});p.setDefaultTimeout(3500)
let snap=async name=>{await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,name)}
await p.goto('http://127.0.0.1:3177/?tab=home&lang=ru')
await p.locator('[data-support]').waitFor()
await snap('home')
const layout=await p.locator('.home-hero,[data-shelf],[data-stay-then-buy],[data-home-neighbourhoods],[data-support],footer.site-footer').evaluateAll(nodes=>nodes.map(n=>[n.classList.contains('home-hero')?'hero':n.dataset.shelf??(n.hasAttribute('data-stay-then-buy')?'stay-then-buy':n.hasAttribute('data-home-neighbourhoods')?'areas':n.hasAttribute('data-support')?'ask':n.tagName),n.offsetHeight,n.querySelectorAll('img').length]))
console.log(width,layout)
for(const img of await p.locator('main img').all())await img.evaluate(async el=>{el.loading='eager';await el.decode()})
if(process.env.SNAPS)await p.screenshot({path:process.env.SNAPS+width+'.jpg',fullPage:true})
assert.deepEqual(layout.map(x=>x[0]),['hero','rentals','stay-then-buy','areas','ask','FOOTER'])
// Experiences lead the rail in menu order (events agenda first, then tours).
assert.equal(await p.locator('[data-home-popular-services] [data-shortcut]').first().getAttribute('data-shortcut'),'events')
assert.equal(await p.locator('[data-home-popular-services] [data-shortcut]').nth(1).getAttribute('data-shortcut'),'tours')
// Phones keep the footer folded; desktop shows every column open.
assert(layout.at(-1)[1]<(width<1024?380:700))
await p.locator('[data-shelf=rentals]').getByText(/Layantara Villa Resort/i).waitFor()
assert.equal(await p.locator('[data-home-stay]').count(),3)
// A home that is both for rent and for sale, with its real price and tenure.
const both=(await p.locator('[data-stay-then-buy]').innerText()).replace(/[\s,]/g,'')
for(const fact of ['H608','5300000','Leasehold'])assert(both.includes(fact),fact)
// The home stays short: few choices, few screens.
assert((await p.locator('main a:visible,main button:visible').count())<50)
if(width===390)assert(await p.evaluate(()=>document.documentElement.scrollHeight<844*7))
const summary=p.locator('footer.site-footer summary').first()
if(width<1024){
await summary.click()
await p.locator('footer.site-footer details[open] button').first().waitFor()
}else assert.equal(await p.locator('footer.site-footer details:not([open])').count(),0)
if(width===390||width===1440){
const rentals=p.locator('[data-home-stay]')
for(const [name,slug] of [
 [/Layantara Villa Resort/i,'layantara-villa-resort'],
 [/The Title Heritage/i,'the-title-heritage-bang-tao'],
]){
 await rentals.filter({hasText:name}).click()
 await p.waitForURL(url=>url.searchParams.get('tab')==='stays'&&url.searchParams.get('project')===slug,{waitUntil:'commit'})
 await p.goto('http://127.0.0.1:3177/?tab=home&lang=ru')
 await p.locator('[data-support]').waitFor()
}
for(const section of ['experiences','services','stay','buy','sales','rentals']){
 const band=p.locator('[data-stay-then-buy]')
 const el={
  experiences:p.locator('main button[data-shortcut=tours]'),services:p.locator('main button[data-shortcut=transfers]'),
  stay:band.getByRole('button',{name:'Выбрать даты'}),buy:band.getByRole('button',{name:/Купить за/}),
  sales:band.locator('[data-all-sales]'),rentals:p.locator('[data-all-rentals]'),
 }[section]
 await el.click()
 await p.waitForTimeout(750)
 const expected={experiences:'experiences/tours',services:'services/transfers',stay:'project=the-title-heritage-bang-tao',buy:'project=the-title-heritage-bang-tao',sales:'/phuket/real-estate',rentals:'tab=stays'}
 assert(p.url().includes(expected[section]),p.url())
 if(section==='stay')assert.equal(new URL(p.url()).searchParams.get('tab'),'stays')
 if(section==='buy')await p.locator('#managed-sale').waitFor()
 await p.goto('http://127.0.0.1:3177/?tab=home&lang=ru')
 await p.locator('[data-support]').waitFor()
}}
await p.close()
}}finally{await b.close();server.close()}})()
