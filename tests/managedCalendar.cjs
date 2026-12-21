// Component-level acceptance. Isolated local fixture, no account or real reservations.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const app=require('express')()
const fs=require('node:fs')
;(async()=>{
 const {outputFiles}=await require('esbuild').build({
   plugins:[{name:'fixture-auth',setup(build){
     build.onResolve({filter:/ledgerClient$/},()=>({path:'fixture-auth',namespace:'fixture'}))
     build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export async function authHeaders(){return {}}'}))
   }}],
   stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
     import React from 'react'
     import {createRoot} from 'react-dom/client'
     import {LanguageProvider} from './src/i18n'
     import HostBoard from './src/components/HostBoard'
     createRoot(document.querySelector('main')).render(<LanguageProvider>
       <HostBoard admin={location.search.includes('admin=1')} destination="phuket" properties={[]} orders={[{id:'stay_test',clientName:'Test Guest',status:'active'}]} openBooking={id=>document.body.dataset.booking=id} show={()=>{}} refresh={async()=>{}}/>
     </LanguageProvider>)`},
   bundle:true,write:false,define:{'import.meta.env':'{}'},outdir:'tmp'
 })
 app.get('/',(_,res)=>res.send('<meta charset="utf-8"><link rel="stylesheet" href="/assets/'+fs.readdirSync('dist/assets').find(x=>x.endsWith('.css'))+'"><main></main><script src="/app.js"></script>'))
 app.get('/app.js',(_,res)=>res.type('js').send(outputFiles[0].text))
 app.use(require('express').static('dist'))
 let requests=0
 app.post('/api/layantara/stock-week',(_,res)=>res.json({start:'2031-01-01',days:Array(7).fill(true),stays:[{id:'RES-82',units:['V7'],status:'Confirmed',arrival:'2031-01-01',departure:'2031-01-03',gross:400000,bookingId:'stay_test'}]}))
 app.post('/api/layantara/stock-guest',(_,res)=>res.json({paymentStatus:'Paid'}))
 const scope={admin:true,rights:['rate','guest','finance','task','profile','block'],projects:[...new Set(require('../src/data/managedHomes.json').map(a=>a.project)),'layantara-villa-resort']}
 app.post('/api/layantara/operations',(_,res)=>res.json({rows:[]}))
 let change
 app.use(require('express').json())
 app.post('/api/layantara/stock',(_,res)=>res.json({scope,stock:{},revision:0}))
 app.post('/api/layantara/stock-save',(req,res)=>{
   change=req.body.change
   res.json({scope,stock:{},revision:1})
 })
 app.post('/api/layantara/calendar',(_,res)=>{
   if(requests++)return res.sendStatus(503)
   res.json({dates:['2031-01-01','2031-01-02','2031-01-03'],units:[{code:'V1',nights:[123450,-1,null]}]})
 })
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 const server=app.listen(0,'127.0.0.1')
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(6000)
  const base='http://127.0.0.1:'+server.address().port+'/?lang=ru'
  await page.goto(base)
  await page.locator('#host-arrivals').waitFor()
  assert.equal(await page.locator('tbody tr[data-unit]').count(),0)
  assert.equal(requests,0)
  await page.goto(base+'&admin=1')
  await page.locator('tbody tr[data-unit]').first().waitFor()
  assert.equal(await page.locator('tbody tr[data-unit]').count(),54)
  await page.locator('input[type=date]').first().fill('2031-01-01')
  const row=page.locator('tbody tr[data-unit]').filter({hasText:/^V1Layantara/})
  await row.getByText('×',{exact:true}).waitFor()
  assert.equal((await row.locator('td').first().innerText()).replace(/\s/g,''),'1234,5')
  assert.equal(await row.locator('td').nth(2).innerText(),'?')
  await page.locator('input[type=search]').fill('B245')
  assert.equal(await page.locator('tbody tr[data-unit]').count(),1)
  assert.match(await page.locator('tbody').innerText(),/Cherngtalay/)
  await page.locator('input[type=search]').fill('')
  await page.getByLabel('Комплекс',{exact:true}).selectOption('layantara-villa-resort')
  assert.equal(await page.locator('tbody tr[data-unit]').count(),39)
  await page.getByLabel('Категория вилл').selectOption('2BR Garden Retreat')
  assert.equal(await page.locator('[data-unit]').count(),2)
  await page.getByText(/ADR.*2.000 THB/).waitFor()
  await page.getByRole('button',{name:/V7.*2031-01-01.*RES-82/}).click()
  await page.getByText('Test Guest').waitFor()
  await page.getByText(/Оплата.*Paid/).waitFor()
  await page.getByText('Открыть бронь в журнале').click()
  assert.equal(await page.locator('body').getAttribute('data-booking'),'stay_test')
  await page.locator('[data-group] td button').nth(1).click()
  assert.equal(await page.locator('input:checked').count(),2)
  await page.getByLabel('Действие').selectOption('minimum')
  await page.locator('input[type=number]').fill('7')
  page.once('dialog',d=>d.accept())
  await page.getByText('Проверить и сохранить').click()
  await page.getByText('Изменения сохранены').waitFor()
  assert.deepEqual(change.ids,['V1','V7'])
  assert.equal(change.minimum,7)
  assert.equal(change.from,'2031-01-02')
  await row.locator('td button').first().click()
  assert.equal(await page.locator('input:checked').count(),1)
  await page.getByText('Снять выбор').click()
  await page.getByText('Обновить виллы').click()
  await page.getByText(/Календарь Layantara недоступен/).waitFor()
  assert.equal(await row.locator('td').first().innerText(),'—')
  await page.locator('select').first().selectOption('the-title-heritage-bang-tao')
  await page.getByText(/Выбрать показанные/).click()
  await page.locator('input[inputmode=decimal]').fill('3456,70')
  page.on('dialog',d=>d.accept())
  await page.getByText('Проверить и сохранить').click()
  await page.getByText('Изменения сохранены').waitFor()
  assert.equal(change.price,'3456,70')
  assert.equal(change.ids.length,4)
  await page.locator('tbody').getByText('H608',{exact:true}).click()
  await page.getByLabel('Действие').selectOption('profile')
  await page.getByLabel('Максимум гостей').fill('2')
  await page.getByText('Проверить и сохранить').click()
  await page.waitForTimeout(400)
  assert.equal(change.profile.capacity,2)
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  }
  console.log('Managed calendar checks passed')
 }finally{await browser.close();server.close()}
})()
