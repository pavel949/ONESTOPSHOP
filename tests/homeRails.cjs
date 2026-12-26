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
const layout=await p.locator('[data-shelf],[data-home-homes],[data-support],footer.site-footer').evaluateAll(nodes=>nodes.map(n=>[n.dataset.shelf??(n.hasAttribute('data-home-homes')?'sale':n.tagName),n.offsetHeight,n.querySelectorAll('img').length]))
console.log(width,layout)
for(const img of await p.locator('.offer-strip img,[data-home-homes] img,main img[src^="/guides/"]').all())await img.evaluate(async el=>{el.loading='eager';await el.decode()})
if(process.env.SNAPS)await p.screenshot({path:process.env.SNAPS+width+'.jpg',fullPage:true})
assert.deepEqual(layout.map(x=>x[0]),['rentals','services','experiences','sale','SECTION','FOOTER'])
// Experiences lead the rail in menu order (events agenda first, then tours).
assert.equal(await p.locator('[data-home-popular-services] [data-shortcut]').first().getAttribute('data-shortcut'),'events')
assert.equal(await p.locator('[data-home-popular-services] [data-shortcut]').nth(1).getAttribute('data-shortcut'),'tours')
// Phones keep the footer folded; desktop shows every column open.
assert(layout.at(-1)[1]<(width<1024?380:700))
await p.locator('[data-shelf=rentals]').getByText(/Layantara Villa Resort/i).waitFor()
const sales=p.locator('[data-home-homes] .offer-strip > *')
assert.equal(await sales.count(),3)
const offers=(await sales.allInnerTexts()).map(text=>text.replace(/[\s,]/g,''))
assert(offers.some(text=>/Sudara/i.test(text)))
assert(offers.some(text=>text.includes('H608')&&text.includes('5300000')&&text.includes('Leasehold')))
assert(offers.some(text=>text.includes('Capri')&&text.includes('4800000')&&text.includes('Leasehold')))
assert.equal(await p.locator('[data-shelf=rentals] .offer-strip').evaluate(e=>e.scrollWidth>e.clientWidth),true)
const summary=p.locator('footer.site-footer summary').first()
if(width<1024){
await summary.click()
await p.locator('footer.site-footer details[open] button').first().waitFor()
}else assert.equal(await p.locator('footer.site-footer details:not([open])').count(),0)
if(width===390||width===1440){
const rentals=p.locator('[data-shelf=rentals] .offer-strip > button')
for(const [name,slug] of [
 [/Layantara Villa Resort/i,'layantara-villa-resort'],
 [/The Title Heritage/i,'the-title-heritage-bang-tao'],
]){
 await rentals.filter({hasText:name}).click()
 await p.waitForURL(url=>url.searchParams.get('tab')==='stays'&&url.searchParams.get('project')===slug,{waitUntil:'commit'})
 await p.goto('http://127.0.0.1:3177/?tab=home&lang=ru')
 await p.locator('[data-support]').waitFor()
}
for(const section of ['experiences','services','sale']){
 const el=p.locator(section==='services'?'main button[data-shortcut=transfers]':section==='sale'?'[data-home-homes] .offer-strip button':'[data-shelf='+section+'] .offer-strip > *').first()
 await el.click()
 await p.waitForTimeout(750)
 const expected={experiences:'experiences/tours',services:'services/transfers',sale:'project=sudara'}
 assert(p.url().includes(expected[section]),p.url())
 if(section==='sale')await p.getByText(/Sudara Residences Phuket/i).first().waitFor()
 await p.goto('http://127.0.0.1:3177/?tab=home&lang=ru')
 await p.locator('[data-support]').waitFor()
}}
await p.close()
}}finally{await b.close();server.close()}})()
