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
for(const kind of ['service_enquiry','service_enquiry','property_question','booking_inquiry','rental_booking','purchase_inquiry','experience_enquiry','life_situation','partner_application']){
console.log(kind,await p.evaluate(async enquiryType=>{const m=await import('/src/services/firestoreService.ts' as string)
try{await m.createCustomerEnquiry({userId:'clientx',destinationId:'phuket',enquiryType,subjectTitle:'AUDITCASE',clientName:'Synthetic',clientEmail:'clientx@example.test',clientPhone:'',message:'Synthetic audit case'});return 'stored'}catch{return 'failed'}},kind))
}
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
console.log('stored',(await db.collection('enquiries').get()).size,'displayed',(await p.locator('body').innerText()).split('AUDITCASE').length-1)
}}
}finally{await b.close();await server.close()}
