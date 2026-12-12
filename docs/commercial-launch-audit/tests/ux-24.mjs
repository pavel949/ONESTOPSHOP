import {createServer} from 'vite'
import {chromium} from 'playwright'
if (!process.env.AXE_FILE) throw new Error('Set AXE_FILE to your local axe.min.js')
process.env.VITE_CATALOG_PREVIEW = 'true'
const server=await createServer({server:{port:5517,strictPort:true,host:'localhost',hmr:false,watch:null}})
await server.listen()
const b=await chromium.launch({executablePath:process.env.E2E_CHROMIUM,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost']})
try {
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'})
await p.route('**/*',r=>new URL(r.request().url()).hostname==='localhost'?r.continue():r.abort())
p.on('pageerror',e=>console.log('PAGEERROR',e.message.slice(0,120)))
const wait=(n=900)=>p.waitForTimeout(n)
const go=async(tab)=>{await p.goto('http://localhost:5517/?lang=ru&tab='+tab);await p.waitForSelector('header');await wait(1200)}
for(const tab of ['home','services','stays','investments','experiences','relocation']){
await go(tab)
await p.addScriptTag({path:process.env.AXE_FILE})
for(const w of [390,1440]){
await p.setViewportSize({width:w,height:844});await wait(400)
const data=await p.evaluate(async()=>{const results=await window.axe.run(document,{runOnly:['color-contrast','button-name']});return results.violations.map(r=>[r.id,r.nodes.length,[...new Set(r.nodes.map(n=>n.any[0]?.data?.fgColor+'|'+n.any[0]?.data?.bgColor+'|'+n.html.slice(0,87)))].slice(0,8)])})
console.log(tab,w,JSON.stringify(data))
}
if(tab==='home'){
for(const width of [360,390,430]){
await p.setViewportSize({width,height:844});await wait(300)
console.log('hero',width,await p.locator('form:has(#hero-search-query) button').evaluateAll(es=>es.filter(e=>e.offsetWidth).map(e=>[e.innerText,Math.round(e.getBoundingClientRect().y)])))
}
await p.locator('header button[aria-haspopup=menu]').last().click()
await p.getByRole('button',{name:/^en$/i}).first().click();await wait(600)
await p.reload();await p.waitForSelector('#hero-search-query');console.log('lang',p.url(),await p.locator('html').getAttribute('lang'))
}
if(tab==='stays'){
await p.setViewportSize({width:390,height:844});await wait(400)
const button=p.locator('button[title*="даты и гостей"]').first()
await button.click();await p.locator('#stay-criteria select').selectOption('4')
console.log('edited',await button.innerText())
await button.click()
const next=p.getByRole('button',{name:'Следующее фото'}).first()
if(await next.count()){const src=next.locator('xpath=ancestor::div[.//img][1]').locator('img').first()
const paths=new Set()
for(let n=0;n<5;n++){paths.add(await src.getAttribute('src'));await next.click();await wait(300)}
console.log('imgs',paths.size)}
await p.getByRole('button',{name:/^Фильтры/}).first().click()
await wait(450)
const budget=p.locator('select:visible').filter({has:p.locator('option[value="2500"]')}).first()
for(const n of ['2500','4500','8000','15000']){
await budget.selectOption(n);await wait(150)
console.log('budget',n, (await p.locator('body').innerText()).match(/Найдено объектов[^\n]+/)?.[0], (await p.locator('body').innerText()).includes('Bangtao Beachfront Residences Phase II'))
}
}
if(tab==='relocation'){
 for(const name of [/^Семья/,/^Пенсия/,/^Удалёнка/]){
 await p.getByRole('button',{name}).first().click();await wait(150)
 console.log('steps',await p.locator('ul[aria-live=polite] li').first().innerText())
 }
}
await p.setViewportSize({width:390,height:844})
}
}finally {await b.close();await server.close()}
