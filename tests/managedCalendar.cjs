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
       <HostBoard admin={location.search.includes('admin=1')} destination="phuket" properties={[]} orders={[]} show={()=>{}} refresh={async()=>{}}/>
     </LanguageProvider>)`},
   bundle:true,write:false,define:{'import.meta.env':'{}'},outdir:'tmp'
 })
 app.get('/',(_,res)=>res.send('<meta charset="utf-8"><link rel="stylesheet" href="/assets/'+fs.readdirSync('dist/assets').find(x=>x.endsWith('.css'))+'"><main></main><script src="/app.js"></script>'))
 app.get('/app.js',(_,res)=>res.type('js').send(outputFiles[0].text))
 app.use(require('express').static('dist'))
 let requests=0
 let change
 app.use(require('express').json())
 app.post('/api/layantara/stock',(_,res)=>res.json({stock:{},revision:0}))
 app.post('/api/layantara/stock-save',(req,res)=>{
   change=req.body.change
   res.json({stock:{},revision:1})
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
  assert.equal(await page.locator('tbody tr').count(),0)
  assert.equal(requests,0)
  await page.goto(base+'&admin=1')
  await page.locator('tbody tr').first().waitFor()
  assert.equal(await page.locator('tbody tr').count(),54)
  await page.locator('input[type=date]').fill('2031-01-01')
  const row=page.locator('tbody tr').filter({hasText:/^V1Layantara/})
  await row.getByText('×',{exact:true}).waitFor()
  assert.equal((await row.locator('td').first().innerText()).replace(/\s/g,''),'1234,5')
  assert.equal(await row.locator('td').nth(2).innerText(),'?')
  await page.locator('input[type=search]').fill('B245')
  assert.equal(await page.locator('tbody tr').count(),1)
  assert.match(await page.locator('tbody').innerText(),/Cherngtalay/)
  await page.locator('input[type=search]').fill('')
  await page.locator('select').selectOption('layantara-villa-resort')
  assert.equal(await page.locator('tbody tr').count(),39)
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
  await page.getByText('H608',{exact:true}).click()
  await page.getByLabel('Действие').selectOption('profile')
  await page.getByLabel('Максимум гостей').fill('2')
  await page.getByText('Проверить и сохранить').click()
  await page.waitForTimeout(400)
  assert.equal(change.profile.capacity,2)
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:844})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  }
  console.log('Managed calendar checks passed')
 }finally{await browser.close();server.close()}
})()
