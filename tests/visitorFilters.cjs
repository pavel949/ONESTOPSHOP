const assert=require('node:assert/strict')
const app=require('express')(),{chromium}=require('playwright')
app.use(require('express').static('dist'));app.use((req,res)=>req.url.startsWith('/api/')?res.sendStatus(503):res.sendFile(process.cwd()+'/dist/index.html'))
const server=app.listen(3190,'127.0.0.1')
;(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
try{for(let width of [360,1440]){
let p=await b.newPage({viewport:{width,height:844},hasTouch:width<800});p.setDefaultTimeout(6500)
let snap=async name=>{await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,name)}
const go=async slug=>{await p.goto('http://127.0.0.1:3190/phuket/experiences/'+slug+'?lang=ru');await p.waitForTimeout(1300)}
const click=name=>p.getByRole('button',{name,exact:true}).first().click()
try{
await go('restaurants')
await click(/^Фильтры/)
// The same chips also sit in the quick row under the open filter sheet.
const sheet=p.getByRole('dialog')
for(const x of ['Тайская','Итальянская','Лагуна'])await (await sheet.count()?sheet:p).getByRole('button',{name:x,exact:true}).first().click()
if(width<768)await click(/Показать|Применить|Готово/)
await snap('dining')
assert.match(await p.locator('main').innerText(),/Найдено[:·\s]*2\b/)
await go('tours')
for(const x of ['Сегодня','Завтра','С детьми','От 6 ч']){
 await click(x)
 assert.equal(await p.getByRole('button',{name:x,exact:true}).first().getAttribute('aria-pressed'),'true')
}
await snap('trips')
console.log(width,'OK')
}catch(e){console.log((await p.locator('body').innerText()).slice(0,2200));throw e}
await p.close()
}}finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
