const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.E2E_BASE_URL||'http://localhost:5283'
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname))
const headings={flowers:'Цветы и подарки','car-rental':'Аренда транспорта',yachts:'Яхты и катамараны',tours:'Экскурсии',shows:'Шоу и билеты',restaurants:'Рестораны и гастрономия',events:'Афиша событий',wellness:'Спа, велнес и отдых'}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']})
 try{
 for(const [tab,choices] of Object.entries({services:{'Цветы':'flowers','Аренда авто':'car-rental'},experiences:{'Афиша событий':'events','Экскурсии':'tours','Яхты и катамараны':'yachts','Рестораны и гастрономия':'restaurants','Шоу и билеты':'shows','Спа, велнес и отдых':'wellness'}})){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 p.setDefaultTimeout(18000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 // The refreshed home exposes these collections in its shortcut rail, not a
 // copy of the old Collections navigation on each marketplace.
 await p.goto(base+'/?tab=home&lang=ru')
 for(const [name,slug] of Object.entries(choices)){
 const collections=p.getByRole('navigation',{name:'Подборки каталога'})
 const tile=p.locator('main [data-shortcut='+slug+']').and(p.getByRole('button',{name,exact:true}))
 await tile.click()
 await p.waitForURL(u=>u.pathname==='/phuket/'+tab+'/'+slug)
 const heading=p.locator('main').getByRole('heading',{level:1,name:headings[slug],exact:true})
 await heading.waitFor()
 console.log(name,p.url(),await heading.innerText())
 assert(p.url().includes(slug))
 await tile.waitFor({state:'detached'})
 await collections.waitFor({state:'detached'})
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 // The events agenda is a calendar view with no filter bar of its own.
 if(slug!=='events'){
 await p.locator('[data-market-bar] [aria-haspopup=dialog]').click()
 const panel=p.locator('dialog.filter-sheet[open]')
 await panel.locator('footer').getByRole('button',{name:/^(Показать|Ничего не найдено)/}).click()
 await panel.waitFor({state:'detached'})
 }
 await p.reload()
 await heading.waitFor()
 assert(p.url().includes(slug))
 await p.goBack()
 await p.waitForURL(u=>u.pathname==='/'&&u.searchParams.get('tab')==='home')
 await tile.waitFor()
 }
 assert.deepEqual(errors,[])
 await p.close()
 }
 }finally{await browser.close()}
})()
