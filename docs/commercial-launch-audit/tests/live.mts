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
if(id.endsWith('/src/firebase.ts'))return code.replace('initializeApp(firebaseConfig)',"initializeApp({projectId:'demo-onestop',apiKey:'demo',appId:'demo'})").replace('getFirestore(app, firebaseConfig.firestoreDatabaseId)',"getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8080)").replace('getAuth(app);',"getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099');")+"\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator} from 'firebase/auth';"
}}]})
await server.listen()
const b=await chromium.launch({executablePath:'/usr/bin/chromium'})
try{
const p=await b.newPage({serviceWorkers:'block'})
await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
let reads=0,errors=0
p.on('request',r=>{if(r.url().includes(':8080'))reads++})
p.on('pageerror',()=>errors++)
const item=buildSeedProperties('synthetic').find(d=>d.destinationId==='phuket'&&d.approvalStatus==='approved'&&d.dealModes.includes('rent_short')&&d.dealModes.includes('buy_resale'))!
const marker='AUDITCORAL'
for(const state of ['empty','pending','approved','pending']){
if(state!=='empty')await db.doc('properties/audit').set(JSON.parse(JSON.stringify({...item,id:'audit',title:marker,approvalStatus:state})))
await p.goto('http://127.0.0.1:5241/?tab=home&lang=ru')
await p.waitForSelector('#hero-search-query')
await p.waitForTimeout(2000)
const f=p.locator('form').filter({has:p.locator('#hero-search-query')})
const labels=await f.locator('button').allTextContents()
assert.equal(labels[1],state==='approved'?'Аренда жилья1':'Аренда жилья')
assert.equal(labels[2],state==='approved'?'Покупка и ROI1':'Покупка и ROI')
assert.equal(labels[3],'Яхты и туры')
console.log(state,'requests',reads,'errors',errors,'modes',await f.locator('button').allTextContents().then(a=>a.slice(0,5)))
await p.locator('#hero-search-query').fill(marker)
await p.waitForTimeout(700)
// This single fixture is both rentable and for resale. Validate each route independently.
const expected=state==='approved'?1:0
const published=await db.collection('properties').where('approvalStatus','==','approved').get()
assert.deepEqual(published.docs.map(d=>d.id),expected?['audit']:[])
const result=p.getByText(marker,{exact:true})
assert.equal(await result.count(),2*expected)
for(const mode of [/^Аренда жилья/, /^Покупка и ROI/, /^Яхты и туры/, /^Сервисы и авто/]){
  await f.getByRole('button',{name:mode}).first().click()
  await p.waitForTimeout(350)
  const count=await result.count()
  assert.equal(count,mode.test(labels[1])||mode.test(labels[2])?expected:0,mode.source)
  console.log(state,mode.source,count)
}
assert.equal(errors,0)
}
await p.locator('form').getByRole('button',{name:/^Покупка и ROI/}).last().click()
await p.locator('#hero-search-query').fill('')
await p.getByRole('button',{name:'Новостройка',exact:true}).first().click({timeout:4000})
await p.getByRole('button',{name:'Сбросить',exact:true}).first().click({timeout:4000})
await p.locator('form button[type=submit]').first().click({timeout:4000})
await p.waitForTimeout(800); console.log('buy reset',new URL(p.url()).search)
}finally{await b.close();await server.close()}
