// Isolated emulator + actual admin listing UI.
import assert from 'node:assert/strict'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {getAuth} from 'firebase-admin/auth'
import {SEED_DESTINATIONS} from '../src/data/seedDestinations'
import type {Page,Locator} from 'playwright'
import {mobileRun} from './mobileHarness.mjs'
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595')
const app=initializeApp({projectId:'demo-onestop'}),db=getFirestore(app)
try {
 const email='propertyqa'+Date.now()+'@example.test',password=crypto.randomUUID()
 const {uid}=await getAuth(app).createUser({email,password,emailVerified:true})
 const phuket=SEED_DESTINATIONS.find(d=>d.id==='phuket')!
 await db.doc('admins/'+uid).set({uid})
 await db.doc('appMeta/seedState').set({seeded:true})
 await db.doc('destinations/phuket').set({...phuket,public:true,neighborhoods:[...phuket.neighborhoods,{name:'QA Harbor District',description:'Synthetic',airportDistanceKm:8,vibe:'Quiet',nearbySchools:[],averagePricePerMonth:750}]})
 await mobileRun(async(p,base)=>{
  p.setDefaultTimeout(90000)
  const open=async (url:string)=>{await p.goto(base+url,{waitUntil:'domcontentloaded'});await p.locator('header button').first().waitFor()}
  await open('/?lang=ru')
  await p.evaluate(async({email,password})=>{const sdk=await import('/src/firebase.ts' as string);if(sdk.auth.emulatorConfig?.port!==9595)throw Error('Expected emulator');await sdk.signInWithEmailAndPassword(sdk.auth,email,password)},{email,password})
  await open('/?lang=ru&tab=consoles&role=admin&desk=listings')
  const desk=p.locator('[data-listing-desk]')
  const studio=p.getByRole('dialog').filter({has:p.getByLabel('Закрыть студию объекта')})
  const button=(name:string,root:Page|Locator=p)=>root.getByRole('button',{name,exact:true})
  const launch=async()=>{await desk.getByRole('button',{name:'Добавить',exact:true}).click();await p.getByRole('button',{name:/^Жильё/}).click();await studio.waitFor()}
  const fillUnit=async(name:string,price:string)=>{await studio.getByLabel('Название юнита').fill(name);await studio.getByLabel('Площадь юнита').fill('45');await studio.getByLabel('Аренда в месяц').fill(price)}
  const title='QA Property Registry '+Date.now()
  await launch()
  const area=studio.getByLabel('Район',{exact:true})
  await area.selectOption('QA Harbor District')
  assert.equal(await area.inputValue(),'QA Harbor District')
  assert.equal(await area.locator('option[value="Nai Yang"]').count(),1)
  await studio.getByLabel('Название объекта').fill(title)
  await studio.getByLabel('Описание объекта').fill('Synthetic existing project')
  await studio.getByRole('button',{name:/4. (Юниты|Категории номеров)/}).click()
  await fillUnit('First QA','850');await button('Добавить юнит',studio).click();await fillUnit('Second QA','900')
  const publish=studio.getByRole('button',{name:'Опубликовать на витрину',exact:true})
  await publish.click()
  await studio.getByRole('alert').filter({hasText:'Добавьте фото'}).waitFor()
  await studio.getByLabel('Ссылка на фото объекта').fill('https://example.test/qa.jpg')
  await studio.getByRole('button',{name:'Добавить',exact:true}).click()
  await publish.click();await studio.getByText(/Новый объект опубликован/).waitFor()
  const rows=await db.collection('properties').where('title','==',title).get();assert.equal(rows.size,1);const first=rows.docs[0],before=first.data()
  assert.equal(before.area,'QA Harbor District');assert.equal(before.unitSummaries.length,2);assert.equal(before.minPricePerMonth,850)
  const prior=await Promise.all(before.unitSummaries.map(u=>first.ref.collection('unitTypes').doc(u.unitId).get().then(r=>r.data())))
  await studio.waitFor({state:'detached'});await launch()
  await studio.getByLabel('Существующий комплекс').selectOption(first.id)
  await studio.getByRole('button',{name:'Добавить юнит в выбранный комплекс',exact:true}).click()
  await fillUnit('Third QA','777')
  await studio.getByRole('button',{name:'Добавить юнит на витрину',exact:true}).click()
  await studio.getByText('Юнит добавлен в существующий комплекс.',{exact:true}).waitFor()
  const saved=(await first.ref.get()).data()!
  assert.deepEqual(saved.unitSummaries.slice(0,2),before.unitSummaries);assert.equal(saved.unitSummaries.length,3);assert.equal(saved.minPricePerMonth,777)
  assert.deepEqual(await Promise.all(before.unitSummaries.map(u=>first.ref.collection('unitTypes').doc(u.unitId).get().then(r=>r.data()))),prior)
  assert.equal((await db.collection('properties').where('title','==',title).get()).size,1)
  await studio.waitFor({state:'detached'})
  await p.evaluate(async()=>{const sdk=await import('/src/firebase.ts' as string);await sdk.auth.signOut()})
  const guest=p.evaluate(async(id:string)=>{const sdk=await import('/src/firebase.ts' as string);const {fetchPropertyComplexes}=await import('/src/services/firestoreService.ts' as string);if(sdk.auth.currentUser)throw Error('Expected guest');return (await fetchPropertyComplexes(undefined,false)).find((p:any)=>p.id===id)},first.id)
  const item=await guest;assert.equal(item.minPricePerMonth,777);assert.equal(item.unitSummaries.length,3)
  await open('/?lang=ru&tab=stays&dest=phuket&q='+encodeURIComponent(title))
  await p.locator('article[data-offer-card]').filter({has:p.getByRole('button',{name:title,exact:true})}).first().waitFor()
  console.log('PASS configured district, select existing parent, append only, unchanged old units, guest price and stock')
 },undefined,{desktop:true})
} finally {await deleteApp(app)}
