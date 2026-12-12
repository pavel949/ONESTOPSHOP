import {createServer} from 'vite'
import {chromium} from 'playwright'
import {initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import assert from 'node:assert/strict'
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080')
const db=getFirestore(initializeApp({projectId:'demo-onestop'}))
await db.doc('appMeta/seedState').set({seeded:true})
const server=await createServer({server:{hmr:false,watch:null,port:5241,host:'127.0.0.1',strictPort:true},plugins:[{name:'local-sdk',enforce:'pre',transform(code,id){
if(id.endsWith('/src/firebase.ts'))return code.replace('initializeApp(firebaseConfig)',"initializeApp({projectId:'demo-onestop',apiKey:'demo',appId:'demo'})").replace('getFirestore(app, firebaseConfig.firestoreDatabaseId)',"getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8080)").replace('getAuth(app);',"getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099');")+"\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';export {signInWithEmailAndPassword};"
}}]})
await server.listen()
const b=await chromium.launch({executablePath:'/usr/bin/chromium'})
try{
const p=await b.newPage({serviceWorkers:'block'})
await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
const {getAuth}=await import('firebase-admin/auth')
const seed=await import('../../../src/data/seedCatalog')
const fs=await import('node:fs')
const dir=(process.env.DEEP_OUTPUT || "docs/commercial-launch-audit/evidence/deep")+"/"
fs.mkdirSync(dir,{recursive:true})
const base='http://127.0.0.1:5241/?lang=ru&tab='
const wait=(ms=450)=>p.waitForTimeout(ms)
const body=()=>p.locator('body').innerText()
const btn=(name:RegExp)=>p.getByRole('button',{name}).first()
const go=async(tab:string)=>{await p.goto(base+tab);await p.waitForSelector('header button');await wait(1300)}
const view=p.locator('select[aria-label*="консоли"]')
const panel=async(id:string)=>{await view.selectOption(id);await wait(600)}
p.setDefaultTimeout(6500)
p.on('pageerror',e=>console.log('error',e.name,e.message.slice(0,75)))
const login=async(uid:string)=>{
 const email=uid+'@example.test',password=crypto.randomUUID()
 const auth=getAuth()
 if(await auth.getUser(uid).catch(()=>null))await auth.updateUser(uid,{password})
 else await auth.createUser({uid,email,password,emailVerified:true})
 if(uid==='operatorx')await db.doc('admins/'+uid).set({active:true})
 await go('home')
 await p.evaluate(async ({email,password})=>{const m=await import('/src/firebase.ts' as string);await m.auth.signOut();await m.signInWithEmailAndPassword(m.auth,email,password)},{email,password})
 await wait(1800)
 await go('consoles&role='+(uid==='operatorx'?'admin':'provider'))
}
const inspect=async()=>console.log((await body()).slice(0,1150),await p.locator('input:visible,select:visible,textarea:visible').evaluateAll(es=>es.map((e:any)=>[e.placeholder||e.type,e.value,e.options?[...e.options].map(o=>o.value).slice(0,9):null])))
const mode=process.argv[2]
if(mode==='seed'){
const inputs={stays:seed.buildSeedStays,properties:seed.buildSeedProperties,serviceProviders:seed.buildSeedProviders,investmentProperties:seed.buildSeedInvestments,charters:seed.buildSeedCharters,catalogOfferings:seed.buildSeedCatalogOfferings,catalogVerticals:seed.buildSeedCatalogVerticals}
for(const [col,fn] of Object.entries(inputs)){
 const rows=fn('supplierx').filter((x:any)=>!x.destinationId||x.destinationId==='phuket')
 const batch=db.batch()
 for(const row of rows)batch.set(db.doc(col+'/'+row.id),JSON.parse(JSON.stringify(row)))
 await batch.commit();console.log(col,rows.length)
}
}
if(mode==='seed'||mode==='inspect')for(const tab of ['home','stays','investments','services','experiences','relocation','situations','become-partner']){await go(tab);console.log(tab);await inspect()}
if(mode==='admin'){
 await login('operatorx')
 await p.setViewportSize({width:768,height:940})
 for(const id of ['owner','provider','admin','crm','finance','commissions']){await panel(id);console.log(id);await inspect()}
}
const out:any[]=[]
const check=(id:string,actual:any,expected:any)=>{const pass=JSON.stringify(actual)===JSON.stringify(expected);out.push({id,actual,expected,pass});console.log(id,actual,pass);fs.writeFileSync(dir+mode+'.json',JSON.stringify(out,null,2)+'\n')}
const snap=async(id:string)=>p.screenshot({path:dir+id+'.jpg',quality:72,mask:[p.locator('a[href^="tel:"],a[href^="mailto:"],a[href*="wa.me"]'),p.getByText(/\+66|@.*[.]com/)],maskColor:'#444444'})
const mobile=()=>p.setViewportSize({width:390,height:844})
const consoleSize=()=>p.setViewportSize({width:768,height:940})
if(mode==='supplier'){
 await consoleSize();await login('supplierx')
 console.log('options',await view.locator('option').allTextContents())
 await panel('provider')
 const marker='AuditCoralVIP'
 await btn(/Добавить сервис/).click()
 const f=p.locator('form').filter({has:p.getByPlaceholder(/VIP-встреча/)})
 const send=f.locator('button[type=submit]')
 await send.click()
 check('blank invalid',await f.evaluate((e:any)=>e.checkValidity()),false)
 await f.locator('input[type=text]').fill(marker)
 await f.locator('textarea').fill('Synthetic airport assistance package')
 const price=f.locator('input[type=number]')
 await price.fill('9');await send.click()
 const records=()=>db.collection('serviceProviders').where('name','==',marker).get()
 check('below minimum',(await records()).size,0)
 await price.fill('137');await snap('supplier');await send.click();await wait(1500)
 const rows=await records();check('written',rows.size,1)
 if(rows.size){
 const doc=rows.docs[0];check('stored fields',[doc.get('priceAmount'),doc.get('approvalStatus'),doc.get('ownerId')],[137,'pending','supplierx'])
 const guest=async()=>{await p.evaluate(async()=>{const m=await import('/src/firebase.ts' as string);await m.auth.signOut()});await go('services');await p.locator('input[placeholder*="DTV"]').fill(marker);await wait();return (await body()).includes(marker)}
 check('pending hidden',await guest(),false)
 await login('operatorx');await panel('admin')
 const row=p.getByText(marker,{exact:true}).first().locator('../..')
 await row.getByRole('button',{name:/Verify/}).click();await wait(1600)
 check('published',(await doc.ref.get()).get('approvalStatus'),'approved')
 check('searchable',await guest(),true);await snap('published')
 }else await inspect()
}
if(mode==='metrics'){
 const lead=db.doc('crmLeads/lead_supplierx')
 assert.ok((await lead.get()).exists)
 await lead.update({name:'SyntheticPipeline',pipelineStage:'lead'})
 const batch=db.batch()
 for(const [i,status] of ['paid','escrow','refunded','unpaid','paid'].entries()){
 const id='bill'+i,amount=(i+1)*100
 batch.set(db.doc('invoices/'+id),{id,userId:'clientx',payeeId:'supplierx',amount,platformCommission:amount/10,providerPayout:amount*.9,clientName:'Synthetic',destinationId:'phuket',billingType:'service',referenceId:id,status,dateCreated:i===4?'2026-11-03':'2026-12-01',dueDate:'2026-12-20'})
 }
 await batch.commit();await consoleSize();await login('operatorx');await panel('crm')
 const row=p.getByText('SyntheticPipeline',{exact:true}).first()
 check('lead visible',await row.count(),1)
 if(await row.count())for(const stage of ['contacted','negotiation','closed']){
 const next=row.locator('xpath=ancestor::div[button][1]').getByRole('button',{name:/Следующий/})
 if(!await next.count()){console.log('missing button');break}
 await next.click();await wait(900);check(stage,(await lead.get()).get('pipelineStage'),stage)
 }
 await go('consoles&role=admin');await panel('crm');check('persisted', (await lead.get()).get('pipelineStage'),'closed')
 for(const key of ['finance','commissions']){
 await panel(key);const read=async()=>{const s=await body();console.log(s.slice(s.indexOf('Оплачено'),s.indexOf('Оплачено')+430));return s.split('Оплачено (paid)').pop()!.match(/\$[\d,]+/g)?.slice(0,6)}
 check(key,await read(),['$600','$400','$200','$300','$60','$540'])
 if(key==='commissions')for(const m of ['2026-11','2026-12']){
 await p.locator('select:visible').last().selectOption(m);await wait()
 check(m,await read(),m==='2026-11'?['$500','$0','$0','$0','$50','$450']:['$100','$400','$200','$300','$10','$90'])
 }
 }
}
if(mode==='markets'){
const data=async(col:string)=>(await db.collection(col).get()).docs.map(d=>d.data())
const offers=await data('catalogOfferings'), projects=await data('properties')
const tours=offers.filter(x=>/off_(sea|show|food|wellness|nature)/.test(x.id))
const services=offers.filter(x=>!tours.includes(x))
const ids=(rows:any[])=>rows.map(r=>r.id).sort()
const visible=async(rows:any[])=>{const text=await body();return ids(rows.filter(r=>text.includes(r.titleRu||r.title)))}
const subset=async(id:string,rows:any[],expected:any[])=>{await wait(290);check(id,await visible(rows),ids(expected))}
const select=async(n:number,v:string)=>{await p.locator('select:visible').nth(n).selectOption(v);await wait(200)}
const click=async(name:RegExp)=>{await btn(name).click();await wait(300)}
const fill=async(s:string)=>{await p.locator('input[placeholder]:visible').first().fill(s);await wait(430)}
for(const tab of ['home','stays','investments','experiences','services','situations','relocation','become-partner']){
try{
await go(tab);await snap(tab)
check(tab+' H1',await p.locator('h1:visible').count(),1)
if(tab==='home'){
const labels=await p.locator('form:has(#hero-search-query) button').allTextContents()
for(const [i,n] of [[1,5],[2,5],[3,7]])check('count '+i,Number(labels[i].match(/[0-9]+/)?.[0]),n)
for(const curr of ['THB','EUR','RUB','USD']){await select(0,curr);check('currency '+curr,await p.locator('select:visible').first().inputValue(),curr)}
await p.locator('#hero-search-query').fill('L');await p.locator('form:has(#hero-search-query) button[type=submit]').click();await wait()
check('one char stays',new URL(p.url()).searchParams.get('tab'),'home')
await p.locator('#hero-search-query').fill('Layan');await wait()
check('suggestion', (await body()).includes('Layan Verde'),true)
await p.keyboard.press('Escape');await wait()
check('dismiss', (await body()).includes('Layan Verde'),false)
}
if(tab==='stays'){
await subset('rent initial',projects,projects)
for(const [name,filter] of [['Виллы','villa'],['Кондо','condo'],['Отели','resort'],['Таунхаусы','land']] as const){
await click(new RegExp('^'+name));await subset(name,projects,projects.filter(x=>x.propertyClass===filter))}
await click(/^Все объекты/)
for(const [name,key] of [['Пожить','rent_short'],['Переехать','rent_long'],['Купить','buy_resale']]){
await click(new RegExp('^'+name));await subset(name,projects,projects.filter(x=>x.dealModes.includes(key)&& (key!=='rent_short'||x.minPricePerNight>0)))}
await click(/^Все$/);await fill('Layan');await subset('rent text',projects,projects.filter(x=>x.title.startsWith('Layan')))
await fill('zzzUnknown');await subset('rent empty',projects,[])
await fill('');await click(/^Фильтры/);await wait();console.log('stay filters');await inspect()
}
if(tab==='investments'){
const fresh=projects.filter(x=>x.dealModes.includes('buy_new')),used=projects.filter(x=>x.dealModes.includes('buy_resale'))
await subset('buy new',projects,fresh)
await click(/^Bangtao$/);await subset('buy area',projects,fresh.filter(x=>x.area==='Bangtao'))
await click(/^Все районы/);await click(/^Вторичное жильё/);await subset('resale',projects,used)
await fill('Layan');await subset('resale name',projects,used.filter(x=>x.title.startsWith('Layan')))
await fill('');await click(/^Застройщики/);console.log('developers',(await body()).slice(-560))
}
if(tab==='experiences'){
await subset('tours initial',tours,tours)
for(const [val,n] of [['1-2',1],['3-6',3],['7-12',7],['12+',12]] as const){
await select(1,val);await subset(val,tours,tours.filter(x=>x.capacity>=n))}
await select(2,'per_guest');await subset('12+ tickets',tours,tours.filter(x=>x.capacity>=12&&x.pricingUnit==='per_person'))
await select(1,'all')
for(const val of ['per_guest','private_group']){await select(2,val);await subset(val,tours,tours.filter(x=>(x.pricingUnit==='per_person')===(val==='per_guest')))}
await select(2,'all')
for(const val of ['price_asc','price_desc','capacity_desc']){
await select(3,val);const s=await body(),k=val==='capacity_desc'?'capacity':'priceAmount'
check(val,[...tours].sort((a,b)=>s.indexOf(a.titleRu)-s.indexOf(b.titleRu)).map(x=>x[k]),tours.map(x=>x[k]).sort((a,b)=>val==='price_asc'?a-b:b-a))}
for(const term of ['катамаран','Catamaran','zzNoTour']){
await fill(term);await subset(term,tours,tours.filter(x=>term!=='zzNoTour'&&x.id.includes('catamaran')))}
}
if(tab==='services'){
await subset('services initial',services,services)
for(const v of ['partner','inhouse']){await select(1,v);await subset(v,services,v==='partner'?[]:services)}
await select(1,'all')
for(const v of ['monthly','one_off']){await select(2,v);await subset(v,services,services.filter(x=>(x.pricingUnit==='monthly')===(v==='monthly')))}
await select(2,'all')
for(const area of ['Cherngtalay','Bangtao','Rawai']){await select(3,area);await subset(area,services,services.filter(x=>x.area===area))}
await select(3,'All')
for(const term of ['Генеральная уборка','Alphard','zzNoService']){await fill(term);await subset(term,services,services.filter(x=>x.titleRu.includes(term)))}
await fill('');await click(/^Аренда авто$/)
for(const val of ['up_to_5','mpv_6_plus']){await select(4,val);await subset(val,await data('charters'),(await data('charters')).filter(x=>x.category==='car'&& (x.capacity<=5)===(val==='up_to_5')))}
}
if(tab==='situations'){await fill('TM30');console.log('TM30',(await body()).slice(350,710));await fill('zzzz999');console.log('zeros',(await body()).slice(350,590))}
if(tab==='relocation'){for(const name of ['Семья','Пенсия','Удалёнка']){const prev=await body();await click(new RegExp('^'+name));check(name+' content changes',(await body())!==prev,true)}}
if(tab==='become-partner'){console.log('partner form');await inspect()}
}catch(e:any){console.log(tab,e.message.slice(0,320));check(tab+' completed','BLOCKED','complete')}
}
}
if(mode==='journey'){
 await consoleSize()
 await login('clientx');await go('services')
 const marker='AuditCoralVIP'
 await p.locator('input[placeholder*="DTV"]').fill(marker);await wait()
 await btn(/^Уточнить$/).click()
 const form=p.locator('form:visible').filter({has:p.locator('input[type=email]')}).first()
 await form.locator('input[type=text]').nth(1).fill('Synthetic Guest')
 await form.locator('input[type=email]').fill('clientx@example.test')
 await form.locator('textarea').fill('SyntheticRequest77')
 await form.locator('button[type=submit]').click();await wait(1700)
 const req=await db.collection('enquiries').where('userId','==','clientx').get()
 check('form creates one',req.size,1)
 if(req.size===1){
 const ref=req.docs[0].ref
 check('routing',[req.docs[0].get('targetOwnerId'),req.docs[0].get('status'),req.docs[0].get('subjectTitle')],['supplierx','new',marker])
 await login('supplierx');await panel('provider')
 check('supplier inbox',(await body()).includes('SyntheticRequest77'),true)
 const reply=p.getByPlaceholder(/Ваш ответ клиенту/).first()
 if(await reply.count()){
 await reply.fill('SyntheticReply77')
 await btn(/^Ответить$/).click();await wait(1400)
 check('reply stored',JSON.stringify((await ref.get()).data()).includes('SyntheticReply77'),true)
 }
 await login('operatorx');await panel('admin')
 check('admin thread',(await body()).includes('SyntheticReply77'),true)
 await login('clientx');await go('crm-profile')
 console.log('profile',(await body()).split('\n').filter(x=>/обращ|сообщ|заявк|запрос/i.test(x)).slice(0,9))
 check('reply on profile landing',(await body()).includes('SyntheticReply77'),true)
 }
}
if(mode==='partner'){
 await consoleSize();await login('candidate');await go('become-partner')
 const f=p.locator('form').filter({has:p.locator('input[type=email]')})
 await f.locator('input[type=text]').nth(0).fill('SyntheticCompany')
 await f.locator('input[type=text]').nth(1).fill('Synthetic Owner')
 await f.locator('input[type=email]').fill('candidate@example.test')
 await f.getByPlaceholder('+66 80 000 0000').fill('+1 202 555 0148')
 await f.locator('textarea').fill('Synthetic airport services in the test city')
 await f.locator('button[type=submit]').click();await wait(1500)
 const rows=await db.collection('partnerAccounts').where('userId','==','candidate').get()
 check('partner status',rows.docs.map(x=>x.get('status')),['pending'])
 await login('operatorx');await panel('partners')
 check('admin application',(await body()).includes('SyntheticCompany'),true)
 console.log('partner actions',(await body()).split('SyntheticCompany').pop()?.slice(0,510))
}
if(mode==='follow'){
 await consoleSize();await login('clientx');await go('crm-profile')
 await btn(/^Вопросы и запросы/).click();await wait()
 check('reply inside thread',(await body()).includes('SyntheticReply77'),true)
 const req=(await db.collection('enquiries').where('userId','==','clientx').get()).docs[0].ref
 await btn(/Закрыть запрос/).click();await wait(1400)
 check('close',(await req.get()).get('status'),'closed')
 await go('crm-profile');await btn(/^Вопросы и запросы/).click();await wait()
 check('no repeated close',await btn(/Закрыть запрос/).count(),0)
}
if(mode==='crm'){
 await consoleSize();await login('operatorx')
 const lead=db.doc('crmLeads/lead_clientx')
 check('automatic CRM entry',(await lead.get()).get('pipelineStage'),'lead')
 for(const stage of ['contacted','negotiation','closed']){
 await go('consoles&role=admin');await panel('crm')
 const row=p.getByText('clientx@example.test',{exact:true}).first()
 const next=row.locator('xpath=ancestor::div[button][1]').getByRole('button',{name:/Следующий/})
 if(!await next.count())break
 await next.click();await wait(2250)
 check(stage,(await lead.get()).get('pipelineStage'),stage)
 console.log('after',await view.inputValue(),(await lead.get()).get('role'))
 }
 await go('consoles&role=admin');await panel('partners')
 if(await btn(/^Одобрить$/).count()){
 await btn(/^Одобрить$/).click();await wait(2000)
 check('approved',(await db.collection('partnerAccounts').where('userId','==','candidate').get()).docs.map(d=>d.get('status')),['approved'])
 }
}
if(mode==='volume'){
 await consoleSize();await login('operatorx')
 const pid='prop_phuket_condo_layan'
 const units=db.collection('properties/'+pid+'/listings')
 const batch=db.batch()
 for(let i=0;i<401;i++){
 const id='u'+i
 batch.set(units.doc(id),{id,propertyId:pid,ownerId:'operatorx',unitCode:'A'+i,floor:12,name:'Test'+i,bedrooms:1,bathrooms:1,areaSqm:40,status:'available',approvalStatus:'approved',offers:[{mode:'sale',kind:'resale',price:5000000,tenures:['leasehold_30']}],createdAt:new Date(),updatedAt:new Date()})
 }
 await batch.commit()
 const source=(await db.collection('partnerAccounts').get()).docs[0]
 const more=db.batch()
 if(source)for(let i=0;i<151;i++)more.set(db.doc('partnerAccounts/partner'+i),{...source.data(),id:'partner'+i,companyName:'Test'+i,userId:'test'+i,status:'pending'})
 const vertical=(await db.collection('catalogVerticals').get()).docs[0]
 for(let i=0;i<51;i++)more.set(db.doc('catalogVerticals/v'+i),{...vertical.data(),id:'v'+i,title:'Test'+i,isActive:true})
 await more.commit()
 const counts=await p.evaluate(async pid=>{
 const u=await import('/src/services/unitListings.ts' as string),f=await import('/src/services/firestoreService.ts' as string)
 return Promise.all([u.fetchApprovedListings(pid),u.fetchMyListings(pid,'operatorx'),u.fetchAllListings(pid),f.fetchPartnerAccounts('operatorx',true),f.fetchCatalogVerticals(true)].map(async r=>(await r).length))
 },pid)
 const size=(await units.get()).size
 check('published units',counts[0],size);check('owner units',counts[1],size);check('operator units',counts[2],size)
 check('partners',counts[3],(await db.collection('partnerAccounts').get()).size)
 check('verticals',counts[4],(await db.collection('catalogVerticals').get()).size)
}
if(mode==='extra'){
 const click=async(re:RegExp)=>{await btn(re).click();await wait(350)}
 const select=async(n:number,v:string)=>{await p.locator('select:visible').nth(n).selectOption(v);await wait(350)}
 const props=(await db.collection('properties').get()).docs.map(x=>x.data())
 const shown=async()=>{const s=await body();return props.filter(x=>s.includes(x.title)).map(x=>x.id).sort()}
 const exact=async(id:string,want:any[])=>check(id,await shown(),want.map(x=>x.id).sort())
 const attempt=async(name:string,fn:()=>Promise<void>)=>{try{await fn()}catch(e:any){console.log(e.message.slice(0,200));check(name,'BLOCKED','complete')}}
 await attempt('rent',async()=>{
 await go('stays');await click(/^Фильтры/)
 for(const price of [2500,4500,8000,15000]){await select(1,String(price));await exact('monthly '+price,props.filter(x=>x.minPricePerMonth>0&&x.minPricePerMonth<=price))}
 await select(1,'0')
 for(const key of ['freehold','leasehold']){await select(2,key);await exact(key,props.filter(x=>[key,'mixed_quota'].includes(x.ownershipType)))}
 await select(2,'all');await p.locator('input[type=checkbox]:visible').first().check();await wait()
 await exact('instant',props.filter(x=>x.rateCard.instantBook))
 await click(/^Сбросить всё/);await exact('reset',props)
 if(!await btn(/^2\+$/).count())await click(/^Фильтры/)
 for(const n of [1,2,3,4]){await click(new RegExp('^'+n+'[+]$'));await exact('beds '+n,props.filter(x=>(x.bedrooms??x.unitSummaries[0]?.bedrooms)>=n))}
 await click(/^Сбросить всё/)
 await p.getByLabel(/Быстрый фильтр/).fill('Layan');await wait()
 await exact('title or developer',props.filter(x=>/Layan/.test(x.title+x.developerOrBrand)))
 })
 await attempt('cars',async()=>{
 await go('services');await click(/^Аренда авто$/)
 for(const v of ['up_to_5','mpv_6_plus']){await select(4,v);const s=await body();check(v+' visible brand',[s.includes('Range Rover'),s.includes('Mercedes-Benz')],v==='up_to_5'?[true,false]:[false,true])}
 })
 await attempt('situations',async()=>{
 await go('situations')
 const input=p.locator('input[placeholder]:visible').first()
 for(const q of ['zzTestNoMatch','TM30','']){await input.fill(q);await wait();check('no preset '+q,(await body()).includes('Готового решения под этот запрос нет'),q.startsWith('zz'))}
 })
 await mobile()
 await attempt('menu',async()=>{
 await go('home')
 const menu=p.locator('header button[aria-haspopup=menu]:visible').last()
 await menu.click();await wait()
 check('menu opens',await menu.getAttribute('aria-expanded'),'true')
 await p.keyboard.press('Escape');check('menu closes',await menu.getAttribute('aria-expanded'),'false')
 await menu.click();await click(/^en$/i);check('language',new URL(p.url()).searchParams.get('lang'),'en')
 await p.reload();await p.waitForSelector('#hero-search-query');await wait()
 check('english reload',await btn(/^Search$/).count(),1)
 })
 await attempt('mobile rent',async()=>{
 await go('home');await click(/^Аренда жилья/)
 const f=p.locator('form:has(#hero-search-query)')
 await f.locator('select').last().selectOption('4')
 await p.locator('#hero-search-query').fill('Bangtao')
 const dates=await f.locator('input[type=date]').evaluateAll(es=>es.map((e:any)=>e.value.slice(5)))
 await f.locator('button[type=submit]').click();await wait(1500)
 for(const step of ['direct','reload']){
 if(step==='reload'){await p.reload();await wait(2300)}
 const s=await body()
 check('rent criteria '+step,[new URL(p.url()).searchParams.get('tab'),s.includes('4 гост.'),dates.length===2&&dates.every(x=>s.includes(x))],['stays',true,true])
 await exact('rent group '+step,props.filter(x=>x.area==='Bangtao'&&x.minPricePerNight>0))
 }
 })
 for(const tab of ['home','stays','investments','experiences','services','situations','relocation','become-partner']){
 await go(tab);await snap('mobile-'+tab)
 check('mobile width '+tab,await p.evaluate(()=>document.documentElement.scrollWidth),390)
 }
}
if(mode==='control'){
 await mobile();await go('home')
 await p.locator('header button[aria-haspopup=menu]:visible').last().click();await btn(/^en$/i).click();await wait(850)
 check('html lang after switch',await p.locator('html').getAttribute('lang'),'en')
 await p.reload();await p.waitForSelector('#hero-search-query');await wait(800)
 check('html lang after reload',await p.locator('html').getAttribute('lang'),'en')
 await go('home');await btn(/^Аренда жилья/).click()
 const form=p.locator('form:has(#hero-search-query)')
 await form.locator('select').last().selectOption('4')
 const dates=await form.locator('input[type=date]').evaluateAll(es=>es.map((e:any)=>e.value.slice(5)))
 await p.locator('#hero-search-query').fill('Bangtao');await form.locator('button[type=submit]').click();await wait(1550)
 await p.reload();await p.waitForSelector('button[title*="даты и гостей"]',{state:'attached'})
 const chip=p.locator('button[title*="даты и гостей"]').first()
 check('mobile summary',await chip.isVisible(),true)
 await p.setViewportSize({width:1440,height:900});await wait()
 check('desktop after resize',(await chip.innerText()).replace(/\s+/g,' '),dates.join(' → ')+' · 4 гост.')
 await go('stays')
 const fav=btn(/^Сохранить в избранное/);await fav.click();await wait()
 await go('stays');check('favorite retained',await btn(/^Убрать из избранного/).count(),1)
 const photo=btn(/Следующее фото/)
 if(await photo.count()){
 const img=photo.locator('xpath=ancestor::div[.//img][1]').locator('img').first()
 const src=await img.getAttribute('src');await photo.click();await wait(900)
 check('gallery next',(await img.getAttribute('src'))!==src,true)
 }
 await go('services');await p.locator('input[placeholder*="DTV"]').fill('AuditCoralVIP');await wait()
 check('reviews in database',(await db.collection('reviews').get()).size,0)
 check('no invented rating', (await body()).includes('4.8'),false)
 await snap('rating')
}
if(mode==='backoffice'){
 await consoleSize();await login('operatorx')
 const lead=db.doc('crmLeads/lead_candidate')
 await panel('crm')
 for(const stage of ['contacted','negotiation','closed']){
 const row=p.getByText('candidate@example.test',{exact:true}).first()
 const next=row.locator('xpath=ancestor::div[button][1]').getByRole('button',{name:/Следующий/})
 if(!await next.count())break
 await next.click();await wait(2600)
 check('continuous '+stage,(await lead.get()).get('pipelineStage'),stage)
 }
 const pid='prop_phuket_condo_layan'
 for(const id of ['u0','u99']){
 const ref=db.doc('properties/'+pid+'/listings/'+id)
 const {createdAt,updatedAt,...record}=(await ref.get()).data()!
 const ok=await p.evaluate(async row=>{
 const m=await import('/src/services/unitListings.ts' as string)
 try{const original=(await m.fetchMyListings(row.propertyId,row.ownerId)).find((item:any)=>item.id===row.id);if(!original)return false;await m.saveUnitListing({...row,areaSqm:42},original);return true}catch{return false}
 },record)
 check('edit '+id,[ok,(await ref.get()).get('areaSqm')],[true,42])
 }
 for(const status of ['pending','cancelled','completed']){
 const id='sla'+status
 await db.doc('bookings/'+id).set({id,userId:'clientx',stayId:'synthetic',stayOwnerId:'supplierx',destinationId:'phuket',clientName:'Test',clientEmail:'clientx@example.test',durationMonths:1,monthlyRate:200,totalAmount:200,checkInDate:'2027-01-01',status,calendarOwnership:'partner_external',stayTitle:'CALENDAR-'+status})
 }
 await go('consoles&role=admin');await panel('commissions')
 const s=await body();check('pending only',['pending','cancelled','completed'].filter(x=>s.includes('CALENDAR-'+x)),['pending'])
}
if(mode==='dates'){
 for(const resourceId of ['ch_yacht_1','off_sea_catamaran_phuket'])await db.doc('inventoryLocks/'+resourceId+'_2027-06-02').set({resourceId,bookingId:'testBooking',userId:'clientx',slot:'2027-06-02',createdAt:new Date()})
 await go('experiences')
 for(const date of ['2027-06-01','2027-06-02','2027-06-03']){
 await p.locator('input[type=date]').first().fill(date);await wait(1100)
 const s=await body();check(date+' yacht',s.includes('Azimut 68'),date!=='2027-06-02');check(date+' catamaran',s.includes('Частный катамаран 55'),date!=='2027-06-02')
 }
 await go('stays')
 const next=btn(/Следующее фото/)
 const pic=next.locator('xpath=ancestor::div[.//img][1]').locator('img').first()
 await next.scrollIntoViewIfNeeded();await wait()
 const imgs=new Set<string>()
 for(let j=0;j<5;j++){imgs.add(await pic.getAttribute('src')||'');await next.click();await wait(600)}
 check('distinct gallery images',imgs.size,5)
}
if(mode==='screens'){
 for(const w of [1280,390]){
 await p.setViewportSize({width:w,height:w===1280?720:844})
 for(const tab of ['home','stays','investments','experiences','services','situations','relocation','become-partner']){
 await go(tab);await snap((w===390?'mobile-':'')+tab)
 }
 }
 await p.setViewportSize({width:1440,height:900})
 await go('services');await p.locator('input[placeholder*="DTV"]').fill('AuditCoralVIP');await wait();await snap('rating')
 await consoleSize();await snap('published')
}
}finally{await b.close();await server.close()}
