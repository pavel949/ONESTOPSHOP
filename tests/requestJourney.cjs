const assert=require('node:assert/strict')
const app=require('express')(),{chromium}=require('playwright')
app.use(require('express').static('dist'));app.use((req,res)=>req.url.startsWith('/api/')?res.sendStatus(503):res.sendFile(process.cwd()+'/dist/index.html'))
const server=app.listen(3177,'127.0.0.1')
;(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
try{
 for(const width of [320,390,430]){
 await Promise.all(['experiences','services'].map(async key=>{
 for(let i=0;i<3;i++){
 const p=await b.newPage({viewport:{width,height:740},isMobile:true,hasTouch:true})
 p.setDefaultTimeout(6500)
 try{
 await p.goto('http://127.0.0.1:3177/?tab=home&lang=ru')
 await p.locator('[data-support]').waitFor()
 const service=key==='services'
 // Every category opens from the list of things the team arranges.
 const card=p.locator('main button[data-shortcut='+(service?['transfers','car-rental','fast-track']:['yachts','tours','restaurants'])[i]+']')
 await card.tap()
 if(!service){
 const route=['yachts','tours','restaurants'][i]
 await p.waitForURL(url=>url.pathname.endsWith('/experiences/'+route))
 }
 const trigger=service?'Проверить даты':['Проверить даты','Проверить даты','Catch Beach Club'][i]
 if(service&&i===0){
 let fare=980
 if(width===320)await p.route('**/api/transfers/estimate',r=>r.fulfill({json:{night:false,price:{base:fare,min:fare,max:fare}}}))
 await p.locator('[data-transfer] input[type=date]').first().tap()
 await p.locator('.date-panel[open]').waitFor()
 await p.keyboard.press('Escape')
 const form=p.locator('[data-transfer]')
 await form.locator('select').nth(2).selectOption({index:1})
 await form.locator('input[type=date]').first().fill('2032-06-20')
 await form.locator('input[type=time]').first().fill('10:30')
 const next=form.locator('button[type=submit]')
 await next.tap()
 await form.locator('select').first().selectOption('4')
 await next.tap()
 await form.locator('input').last().fill('Test hotel')
 await form.getByText('Назад',{exact:true}).tap()
 assert.equal(await form.locator('select').first().inputValue(),'4')
 await next.tap()
 assert.equal(await form.locator('input').last().inputValue(),'Test hotel')
 if(width===390){
 await p.reload()
 await form.locator('[data-schedule] button').first().tap()
 assert.equal(await form.locator('input[type=date]').first().inputValue(),'2032-06-20')
 assert.equal(await form.locator('input[type=time]').first().inputValue(),'10:30')
 await next.tap()
 assert.equal(await form.locator('select').first().inputValue(),'4')
 await next.tap()
 assert.equal(await form.locator('input').last().inputValue(),'')
 await form.locator('input').last().fill('Test hotel')
 }
 if(width===320){
 await form.getByText(/980 ฿/).first().waitFor()
 fare=1120
 await next.tap()
 await form.getByRole('alert').filter({hasText:'прежнюю цену'}).waitFor()
 assert.equal(await p.locator('#service-enquiry-Message').count(),0)
 await form.getByText(/1120 ฿/).first().waitFor()
 }
 await next.tap()
 await p.locator('#service-enquiry-Message').waitFor()
 if(width===320)assert.match(await p.locator('#service-enquiry-Message').inputValue(),/1120 ฿/)
 assert((await p.locator('#service-enquiry-Message').inputValue()).includes('Test hotel'))
 }else{
 await p.getByText(trigger,{exact:true}).first().tap()
 const field=service?(i===1?'Место получения':'Номер рейса'):['Маршрут','Программа или категория билета'][i]
// A table opens the one request form, which asks for a time instead of free text.
const table=!service&&i===2
if(table)await p.locator('dialog[open]').last().getByRole('button',{name:'Запросить стол'}).tap()
const input=table?p.locator('[data-place-request=table] input[type=time]'):p.locator('label').filter({hasText:field}).locator('input').last()
await input.waitFor()
 if(i!==2||service){
 await input.fill('TEST77')
 const draft=p.locator(service?'[role=dialog]':'[data-assistance] dialog[open]').locator('a[href*="wa.me"]').first()
 await draft.waitFor()
 assert(decodeURIComponent(await draft.getAttribute('href')).includes('TEST77'))
 if(!service){
 // The window fits the phone, and closing it by mistake keeps what the guest typed.
 const ask=p.locator('[data-assistance] dialog[open]')
 assert.equal(await ask.evaluate(d=>d.scrollWidth),width)
 await ask.getByRole('button',{name:'Закрыть',exact:true}).tap()
 await ask.waitFor({state:'detached'})
 await p.getByText(trigger,{exact:true}).first().tap()
 await input.waitFor()
 assert.equal(await input.inputValue(),'TEST77')
 }
 }
 }
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 console.log(width,key,i,'ok')
 }catch(e){console.log(width,key,i,e.message.slice(0,160));process.exitCode=1}
 finally{await p.close()}
 }
 }))
 }
}finally{await b.close();server.close()}})()
