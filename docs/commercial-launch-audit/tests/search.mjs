import {chromium} from 'playwright'
import fs from 'node:fs'
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost']})
const base='http://localhost:3199'
const dir=new URL('../evidence/',import.meta.url)
const save=(name,obj)=>fs.writeFileSync(new URL(name+'.json',dir),JSON.stringify(obj,null,2))
async function pageFor(w){
const p=await browser.newPage({viewport:{width:w,height:w<768?844:900},serviceWorkers:'block'})
await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort())
return p
}
let results=[]
const p=await pageFor(390)
p.setDefaultTimeout(3000)
const fields=()=>p.locator('input:visible,select:visible').evaluateAll(es=>es.map(e=>e.value).filter(v=>v.length<30))
for(const [mode,q] of [['Везде',''],['Везде','zzzz999xyz'],['Везде','Bangtao'],['Аренда жилья','Bangtao'],['Покупка и ROI','Layan'],['Яхты и туры',''],['Сервисы и авто','виза']]){
await p.goto(base+'/?tab=home&lang=ru'); await p.waitForTimeout(1600)
const r={mode,q}
try{
await p.locator('form').getByRole('button',{name:new RegExp('^'+mode)}).last().click()
const f=p.locator('form:visible').first()
if(q)await f.locator('input[placeholder]').first().fill(q)
if(await f.locator('select option[value="4"]').count())await f.locator('select').last().selectOption('4')
await p.waitForTimeout(400)
r.before=await fields()
await f.getByRole('button',{name:/Найти/}).first().click()
await p.waitForTimeout(800)
r.url=new URL(p.url()).search;r.after=await fields();r.scroll=await p.evaluate(()=>scrollY)
if(!r.url.includes('tab=home')){
await p.reload();await p.waitForTimeout(1200);r.reload=await fields()
await p.goBack();await p.waitForTimeout(500);r.back=await fields()
}
}catch(e){r.error=e.message.slice(0,85)}
results.push(r);save('queries',results)
}
await browser.close()
