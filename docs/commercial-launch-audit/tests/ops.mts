import {createServer} from 'vite'
import {chromium} from 'playwright'
import {initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {buildSeedProperties} from '../../../src/data/seedCatalog'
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
const password=crypto.randomUUID()
for(const uid of ['clientx','operatorx']){
const email=uid+'@example.test'
await getAuth().createUser({uid,email,password,emailVerified:true})
if(uid==='operatorx')await db.doc('admins/'+uid).set({active:true})
await p.goto('http://127.0.0.1:5241/?tab=home&lang=ru')
await p.waitForSelector('#hero-search-query')
await p.evaluate(async ({email,password})=>{const m=await import('/src/firebase.ts' as string);await m.auth.signOut();await m.signInWithEmailAndPassword(m.auth,email,password)},{email,password})
await p.waitForTimeout(3500)
console.log(uid,'profile', (await db.doc('users/'+uid).get()).exists,'lead',(await db.doc('crmLeads/lead_'+uid).get()).exists)
if(uid==='clientx'){
const diagnostic=await p.evaluate(async()=>{
  const sdk=await import('/src/firebase.ts' as string)
  const original=console.error
  let logged=''
  console.error=(...args)=>{logged=JSON.stringify(args)}
  try {
    sdk.handleFirestoreError(Object.assign(new Error('permission synthetic-token'),{code:'permission-denied'}),sdk.OperationType.CREATE,'users/clientx@example.test')
  } catch (e) {return logged+String(e)} finally {console.error=original}
})
assert.match(diagnostic!,/permission-denied/)
assert.doesNotMatch(diagnostic!,/example.test|synthetic-token|clientx/)
console.log('sanitized diagnostics verified')
for(const kind of ['service_enquiry','service_enquiry','property_question','booking_inquiry','rental_booking','purchase_inquiry','experience_enquiry','life_situation','partner_application']){
console.log(kind,await p.evaluate(async enquiryType=>{const m=await import('/src/services/firestoreService.ts' as string)
try{await m.createCustomerEnquiry({userId:'clientx',destinationId:'phuket',enquiryType,subjectTitle:'AUDITCASE',clientName:'Synthetic',clientEmail:'clientx@example.test',clientPhone:'',message:'Synthetic audit case'});return 'stored'}catch{return 'failed'}},kind))
}
assert.equal((await db.collection('enquiries').get()).size,8)
const distinct=await p.evaluate(async()=>{
 const m=await import('/src/services/firestoreService.ts' as string)
 const input={userId:'clientx',destinationId:'phuket',enquiryType:'service_enquiry',subjectTitle:'AUDITCASE',clientName:'Synthetic',clientEmail:'clientx@example.test',clientPhone:'',message:'Synthetic audit case'}
 const a=await m.createCustomerEnquiry(input)
 const b=await m.createCustomerEnquiry({...input,intentId:'second'})
 const c=await m.createCustomerEnquiry({...input,intentId:'second'})
 return a!==b&&b===c
})
assert.ok(distinct)
assert.equal((await db.collection('enquiries').get()).size,9)
console.log('records',(await db.collection('enquiries').get()).size)
}else{
await p.setViewportSize({width:768,height:940})
await p.goto('http://127.0.0.1:5241/?tab=consoles&lang=ru&role=admin')
await p.waitForTimeout(3500)
const select=p.locator('select[aria-label*="консоли"]')
const opts=await select.locator('option').evaluateAll(a=>a.map(o=>(o as HTMLOptionElement).value))
console.log('options',opts)
for(const id of opts){
await select.selectOption(id,{timeout:3000});await p.waitForTimeout(450)
console.log(id,'selected',await select.inputValue(),'marker count',(await p.locator('body').innerText()).split('AUDITCASE').length-1,'width',await p.evaluate(()=>document.documentElement.scrollWidth))
}
await select.selectOption('admin')
await p.getByPlaceholder(/Ответ, который/).first().fill('AUDITREPLY',{timeout:4000})
await p.getByRole('button',{name:'Отправить ответ'}).first().click({timeout:4000})
await p.waitForTimeout(1800)
const snap=await db.collection('enquiries').get()
console.log('replied',snap.docs.filter(d=>d.data().status==='replied'&&JSON.stringify(d.data()).includes('AUDITREPLY')).length)
const template=snap.docs.find(d=>d.data().status==='new')!.data()
const batch=db.batch()
for(let i=snap.size;i<121;i++){const id='extra'+i;batch.set(db.doc('enquiries/'+id),{...template,id})}
await batch.commit();await p.waitForTimeout(3500)
assert.equal((await p.locator('body').innerText()).split('AUDITCASE').length-1,121)
console.log('stored',(await db.collection('enquiries').get()).size,'displayed',(await p.locator('body').innerText()).split('AUDITCASE').length-1)
const project = db.doc('properties/importcase')
await project.set({ownerId:uid, approvalStatus:'pending'})
const apply = (interrupt:boolean) => p.evaluate(async interrupt => {
  const {applyUnitImport} = await import('/src/services/unitImport.ts' as string)
  const changes = Array.from({length:351}, (_, i) => ({
    kind:'new', code:'C'+i, draft:{code:'C'+i, priceUsd:200000}
  }))
  try {
    const result = await applyUnitImport({
      propertyId:'importcase',ownerId:'operatorx',sourceLabel:'synthetic',existing:[],
      confirmedUnitIds:[],skipPriceJumps:true,diff:{changes,counts:{blocked:0,missing:0}},
      onProgress(n:number){ if(interrupt && n===350) throw Error('interruption') }
    })
    return result.written
  } catch { return -1 }
},interrupt)
assert.equal(await apply(true), -1)
const units=project.collection('units'), journal=project.collection('imports')
assert.equal((await units.get()).size,350)
assert.equal((await journal.get()).size,1)
const first=(await units.doc('u_main_C0').get()).updateTime
assert.equal(await apply(false),351)
assert.equal((await units.get()).size,351)
assert.equal((await journal.get()).size,2)
assert.ok(first?.isEqual((await units.doc('u_main_C0').get()).updateTime!))
console.log('import interrupted 350/351, resumed 351/351, two atomic receipts, no rewrite')
await p.goto('http://127.0.0.1:5241/?tab=home&lang=ru')
await p.waitForSelector('#hero-search-query')
const bookings=db.batch()
for(let i=0;i<101;i++)bookings.set(db.doc('bookings/b'+i),{id:'b'+i,userId:'clientx',status:'pending'})
await bookings.commit()
const count=await p.evaluate(async()=>{
 const m=await import('/src/services/firestoreService.ts' as string)
 const live=await import('/src/services/realtime.ts' as string)
 const snapshot=await m.fetchOperationalRecords('operatorx',true)
 const realtime=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('Missing live bookings')),12000)
  const stop=live.subscribeUserOps('operatorx',true,{bookings(rows:any[]){
    if(rows.length===101){clearTimeout(timer);stop();resolve(rows.length)}
  }})
 })
 return [snapshot.bookings.length,realtime]
})
assert.deepEqual(count,[101,101])
console.log('bookings startup and live',count)
}}
}finally{await b.close();await server.close()}
