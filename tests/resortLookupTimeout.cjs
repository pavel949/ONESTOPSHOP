const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  let calls=0, outside=true
  await page.route('**/api/layantara/search',route=>{
   if(route.request().postDataJSON().nearby && outside)return route.fulfill({status:422,json:{}})
   calls++
   if(calls===1)return
   return route.fulfill({json:{minimum:1,options:[{code:'V1',fit:'fits',total:500000}]}})
  })
  await page.goto((process.env.E2E_BASE_URL||'http://localhost:5199')+'/?tab=stays&lang=ru')
  const card=page.locator('article[data-offer-card]').filter({hasText:'Layantara Villa Resort'})
  const openResort=card.getByRole('button',{name:/Layantara Villa Resort/})
  await card.getByText(/Не удалось проверить даты/).waitFor({timeout:30000})
  assert.equal(calls,1)
  const search=page.locator('#re-search-where')
  await search.fill('Patong')
  await card.waitFor({state:'detached'})
  await search.fill('Layantara')
  await card.getByText(/Свободных вилл.*1/).waitFor()
  await openResort.click()
  await page.getByText(/Даты вне календаря курорта/).first().waitFor()
  outside=false
  await page.locator('#villa-dates').getByRole('button',{name:'Проверить даты',exact:true}).click()
  // V1 is the only free villa, so its category can be chosen straight from the card.
  await page.getByRole('button',{name:'Выбрать',exact:true}).waitFor({timeout:8000})
  console.log('timeout, calendar coverage and manual resort retry passed')
 }finally{await browser.close()}
})()
