// Isolated partner desk with synthetic records. No Firebase, messages or real assignments.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const vite = await createServer({
  cacheDir:(process.env.TMPDIR||'/tmp')+'/oss-partner-activation',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  plugins:[{name:'activation-fixtures',enforce:'pre',
  resolveId(id){ if (id==='/activation-test.js')return id },
  load(id){
    if(id==='/activation-test.js')return `
      import {createElement as h} from 'react'
      import {createRoot} from 'react-dom/client'
      import '/src/index.css'
      import Panel from '/src/components/AdminPlatformGrowthPanels.tsx'
      import {CurrencyProvider} from '/src/currency.tsx'
      export {h,createRoot,Panel,CurrencyProvider}
    `
    if(id.endsWith('/src/services/firestoreService.ts'))return 'export const partnerStaffNote = async () => ""'
    if(id.endsWith('/src/services/ledgerClient.ts'))return 'export const authHeaders = async () => ({})'
  }}],
})
await vite.listen()
const origin = 'http://127.0.0.1:'+vite.httpServer.address().port
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
try {
  for(const width of [320,390,1440]) {
    const page=await browser.newPage({viewport:{width,height:780},locale:'ru-RU'})
    const errors=[]
    const fixture=origin+'/activation-test'
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*',route=>{
      const url=route.request().url()
      if(url===fixture)return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main style="padding:16px"></main></body></html>'})
      return new URL(url).origin===origin?route.continue():route.abort()
    })
    await page.goto(fixture)
    await page.evaluate(async()=>{
      const {h,createRoot,Panel,CurrencyProvider}=await import('/activation-test.js')
      const account={id:'test-agreement',userId:'operator',track:'experience_operator',status:'approved',companyName:'Test operator',
        email:'long'.repeat(16)+'@example.test',contactName:'Owner',phone:'+66123000000',destinationId:'phuket',districtsServed:[],
        calendarPreference:'partner_external',portfolioSummary:'Test',unitOrServiceCount:3,verificationTier:'verified_partner',createdAt:{toMillis:()=>Date.now()-3600000}}
      const fleet={category:'yacht',destinationId:'phuket',area:'Kata',approvalStatus:'approved',ownerId:'operator'}
      const panel=createRoot(document.querySelector('main'))
      window.saved=[]
      window.renderPanel=synced=>panel.render(h(CurrencyProvider,null,h(Panel,{
        mode:'partners', synced, activeDestinationId:'phuket',destinations:[],registries:{commissions:{}},
        propertyComplexes:[],catalogOfferings:[],catalogVerticals:[],serviceProviders:[],bookings:[],invoices:[],promotions:[],
        partnerAccounts:[account,{...account,status:'pending',id:'new',userId:'second',companyName:'New applicant'}],
        charters:[{...fleet,id:'own',title:'Own yacht'},{...fleet,id:'review',title:'Pending yacht',approvalStatus:'pending'},
          {...fleet,id:'other',title:'Foreign yacht',ownerId:'foreign'}],
        onUpdatePartner:async data=>window.saved.push(data),onOpenModeration:()=>{window.moderation=true},
      })))
      window.renderPanel(false)
    })
    page.setDefaultTimeout(8000)
    await page.getByText(/Ждём актуальные данные/).waitFor()
    assert.equal(await page.getByText('New applicant').count(),0)
    await page.evaluate(()=>window.renderPanel(true))
    await page.getByText('New applicant').waitFor()
    const reset=page.getByRole('button',{name:'Сбросить фильтры'})
    if(width<768)await page.getByLabel('Следующий шаг',{exact:true}).first().selectOption('link')
    else await page.getByRole('button',{name:/Проверить привязку/}).click()
    await page.getByText('New applicant').waitFor({state:'hidden'})
    assert.equal(await page.getByText(/Foreign yacht/).count(),0)
    await page.getByRole('button',{name:/Открыть очередь модерации/}).click()
    assert.ok(await page.evaluate(()=>window.moderation))
    await page.getByRole('checkbox',{name:/Own yacht/}).check()
    assert.ok(await page.getByRole('checkbox',{name:/Pending yacht/}).isDisabled())
    const rate=page.getByRole('spinbutton')
    await rate.fill('0')
    const warning=page.getByRole('alert').filter({hasText:'стандартную комиссию'})
    await warning.waitFor()
    await rate.fill('')
    await warning.waitFor({state:'hidden'})
    await page.getByRole('checkbox',{name:/Показать карточки других/}).check()
    await page.getByRole('checkbox',{name:/Foreign yacht/}).check()
    const save=page.getByRole('button',{name:'Сохранить',exact:true})
    page.once('dialog',dialog=>dialog.dismiss())
    await save.click()
    assert.deepEqual(await page.evaluate(()=>window.saved),[])
    page.once('dialog',dialog=>dialog.accept())
    await save.click()
    await page.waitForFunction(()=>window.saved.length===1)
    assert.deepEqual(await page.evaluate(()=>window.saved[0].assignListings),[
      {collection:'charters',id:'own',expectedOwnerId:'operator'},
      {collection:'charters',id:'other',expectedOwnerId:'foreign'},
    ])
    await reset.click()
    await page.getByText('New applicant').waitFor()
    assert.deepEqual(errors,[])
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow at '+width)
    console.log('Partner activation desk passed at',width)
    await page.close()
  }
} finally {
  await browser.close()
  await vite.close()
}
