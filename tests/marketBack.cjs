const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.E2E_BASE_URL||'http://localhost:5199'
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname))
// Back keeps the guest's place: the Island life search and topic, and the Stays list under an open stay.
;(async()=>{
 // Keep the preview on its fixture catalogue; never read production Firebase.
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
   args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 try{
  const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage()
  await p.goto(base+'/?tab=situations&lang=ru',{waitUntil:'domcontentloaded'})
  await p.getByRole('group',{name:'Темы'}).getByRole('button',{name:'Переезд'}).click()
  await p.waitForURL(/sit=move/)
  await p.locator('main input[type=search]').first().fill('виза')
  await p.goto(base+'/?tab=about&lang=ru',{waitUntil:'domcontentloaded'})
  await p.goBack()
  await p.waitForFunction(()=>document.querySelector('main input[type=search]')?.value==='виза')
  assert.match(p.url(),/\/phuket\/life\?.*sit=move/)
  console.log('Island life search and topic survive Back')

  // A stay opens as a sheet over the list. Back closes it and keeps the list where the guest left it.
  await p.goto(base+'/?tab=home&lang=en',{waitUntil:'domcontentloaded'})
  await p.goto(base+'/?tab=stays&lang=en',{waitUntil:'domcontentloaded'})
  // Managed apartments and the resort have different detail routes. Wait for the
  // preview's actual complex cards that expose a title button and open the sheet.
  const selector='main article[data-offer-card]:has(h3 > button)'
  const cards=p.locator(selector)
  await p.waitForFunction(selector=>document.querySelectorAll(selector).length>=4,selector,{timeout:30000})
  const title=cards.nth(3).locator('h3 > button')
  await title.scrollIntoViewIfNeeded()
  await title.click()
  await p.waitForURL(/stayId=/)
  const sheet=p.getByRole('dialog')
  await sheet.first().waitFor()
  // Measured under the open stay: the click itself may scroll a title out from behind the bottom bar.
  const y=await p.evaluate(()=>scrollY)
  assert(y>1500,'opening a stay keeps the list well below the fold, got '+y)
  await p.goBack()
  await p.waitForURL(u=>!u.searchParams.has('stayId')&&u.searchParams.get('tab')==='stays')
  await sheet.first().waitFor({state:'detached'})
  await p.waitForFunction(y=>Math.abs(scrollY-y)<=40,y,{timeout:8000})
  console.log('Back closes an open stay and keeps the list position',y)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
