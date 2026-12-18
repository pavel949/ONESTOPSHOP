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
 await p.locator('[data-shelf='+key+'] .offer-strip > *').nth(i).tap()
 const service=key==='services'
 const trigger=service?'Уточнить условия':['Проверить яхту на мои даты','Уточнить даты и цену','Catch Beach Club'][i]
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
 const review=p.getByRole('dialog',{name:'Запрос на трансфер',exact:true})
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
 assert.equal(await review.count(),0,'changed quote must not open the request review')
 await form.getByText(/1120 ฿/).first().waitFor()
 }
 await next.tap()
 await review.waitFor()
 const summary=review.getByRole('region',{name:'Маршрут и предварительный расчёт',exact:true})
 await summary.locator(':scope > p').first().filter({hasText:/HKT · Международный терминал → Бангтао, Чонг Тале, Лагуна/}).waitFor()
 assert.equal(await summary.locator('time').getAttribute('datetime'),'2032-06-20')
 await summary.locator(':scope > p').filter({hasText:/10:30 \(UTC\+7\)/}).waitFor()
 await summary.getByText('Без оплаты. Нужно подтверждение.',{exact:true}).waitFor()
 if(width===320){
   await summary.getByText('Ориентир за одну поездку · 1120 ฿',{exact:true}).waitFor()
   assert.doesNotMatch(await summary.innerText(),/980 ฿/)
 }else await summary.getByText('Цена по запросу',{exact:true}).waitFor()
 const details=summary.locator('details')
 await details.locator('summary').tap()
 const itinerary=await details.locator('p').innerText()
 assert.match(itinerary,/Test hotel/)
 assert.match(itinerary,/2032-06-20 10:30 \(UTC\+7\)/)
 assert.match(itinerary,/Минивэн · Пассажиров: 4/)
 if(width===320)assert.match(itinerary,/Предварительная цена · 1120 ฿/)
 await details.getByRole('button',{name:'Изменить поездку и пересчитать',exact:true}).waitFor()
 }else{
 await p.getByText(trigger,{exact:true}).first().tap()
 const field=service?(i===1?'Место получения':'Номер рейса'):['Маршрут','Программа или категория билета','Дата визита'][i]
 const input=p.locator('label').filter({hasText:field}).locator('input').last()
 await input.waitFor()
 if(i!==2||service){
 await input.fill('TEST77')
 const draft=p.locator(service?'[role=dialog]':'details[data-assistance][open]').locator('a[href*="wa.me"]').first()
 await draft.waitFor()
 assert(decodeURIComponent(await draft.getAttribute('href')).includes('TEST77'))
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
