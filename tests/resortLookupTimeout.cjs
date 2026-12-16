const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  let calls=0
  await page.route('**/api/layantara/search',route=>{
   calls++
   if(calls===1)return
   return route.fulfill({json:{minimum:1,options:[{code:'V1',fit:'fits',total:500000}]}})
  })
  await page.goto((process.env.E2E_BASE_URL||'http://localhost:5199')+'/?tab=stays&lang=ru')
  const card=page.locator('button[data-offer-card]').filter({hasText:'Layantara Villa Resort'})
  await card.getByText(/Не удалось проверить даты/).waitFor({timeout:30000})
  assert.equal(calls,1)
  const search=page.locator('#re-search-where')
  await search.fill('Patong')
  await card.waitFor({state:'detached'})
  await search.fill('Layantara')
  await card.getByText(/Свободных вилл.*1/).waitFor()
  console.log('timeout and fresh resort lookup passed')
 }finally{await browser.close()}
})()
