// Run only against fresh demo-onestop Auth and Firestore emulators with tsx.
// The local Vite test bridge verifies emulator tokens before running the same
// transaction as the production route. No external browser hosts are allowed.
import {mobileRun} from './mobileHarness.mjs'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {getAuth} from 'firebase-admin/auth'
import assert from 'node:assert/strict'
import {changeExperienceProposal} from '../server/experienceProposal.ts'

assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595')
const app=initializeApp({projectId:'demo-onestop'})
try {
  const db=getFirestore(app),auth=getAuth(app),password=crypto.randomUUID()
  const user=role=>auth.createUser({email:role+Date.now()+'@example.test',emailVerified:true,password})
  const guest=await user('guest'), supplier=await user('operator')
  const ownerId=supplier.uid,destinationId='phuket',id='tour_'+crypto.randomUUID()
  const service={id,verticalId:id,ownerId,destinationId,partnerId:id,title:'Test trip',pricingUnit:'per_person',
    area:'Kata',capacity:8,approvalStatus:'approved',priceAmount:100,description:'Synthetic trip',highlights:[],customAttributes:{}}
  await db.doc('appMeta/seedState').set({seeded:true})
  await db.doc('catalogVerticals/'+id).set({id,isActive:true,group:'experiences',title:'Demo trips',subcategories:['Demo']})
  await db.doc('catalogOfferings/'+id).set(service)
  await db.doc('partnerAccounts/'+id).set({id,userId:ownerId,status:'approved',track:'experience_operator',destinationId})
  await db.doc('users/'+ownerId+'/private/profile').set({id:'profile',userId:ownerId,currentRole:'provider',
    activeRoles:['tourist','provider'],name:'Test operator',email:supplier.email})
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(25000)
    p.on('pageerror',e=>{console.log('pageerror',e.message); process.exitCode=1})
    await p.route('**/api/experiences/proposal',async r=>{
      const req=r.request()
      const actor=await auth.verifyIdToken(req.headers().authorization.slice(7),true)
      assert.ok(actor.email_verified)
      const status=await changeExperienceProposal(db,actor.uid,req.postDataJSON())
      await r.fulfill({status,json:{ok:status===200}})
    })
    const open=async tab=>{
      await p.goto(base+'/?lang=ru&tab='+tab,{waitUntil:'domcontentloaded'})
      await p.locator('header button').first().waitFor({timeout:45000})
    }
    const login=async email=>p.evaluate(async({email,password})=>{
      const sdk=await import('/src/firebase.ts')
      if(sdk.auth.emulatorConfig?.port!==9595)throw Error('Local accounts only')
      await sdk.signInWithEmailAndPassword(sdk.auth,email,password)
    },{email,password})
    await open('home')
    await login(guest.email)
    const enquiry=await p.evaluate(async request=>{
      const {createCustomerEnquiry}=await import('/src/services/firestoreService.ts')
      return createCustomerEnquiry(request)
    },{userId:guest.uid,destinationId,serviceId:id,partnerId:id,targetOwnerId:ownerId,guests:3,experienceParty:{children:1,departure:'09:00'},
      checkInDate:'2099-02-20',enquiryType:'experience_enquiry',subjectTitle:'Departure request · Test trip',message:'2 adults and one child',
      clientName:'Test guest',clientEmail:guest.email,clientPhone:''})
    await login(supplier.email)
    await open('consoles&role=provider&desk=provider')
    const btn=name=>p.getByRole('button',{name})
    async function offer(route,price,first) {
      await p.locator('summary').filter({hasText:first?'Предложить маршрут и цену':'Изменить предложение'}).tap()
      await p.getByLabel('Маршрут и условия').fill(route)
      await p.getByLabel('За взрослого, USD').fill('100')
      await p.getByLabel('За ребёнка, USD').fill(price)
      await p.getByLabel('Действует до').fill('2099-02-18')
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await btn('Отправить предложение').tap()
      await p.getByText(route,{exact:true}).waitFor()
    }
    await offer('North route','50',true)
    await offer('South route','35,50',false)
    await login(guest.email)
    await open('crm-profile&section=enquiries&thread='+enquiry)
    const accept=btn(/Согласовать маршрут и сумму.*235.50 USD/)
    await accept.waitFor()
    await p.reload()
    await p.getByText('South route',{exact:true}).waitFor()
    await p.getByText('Дети · 1 × 35.50 USD',{exact:true}).waitFor()
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await accept.tap()
    await p.getByRole('alertdialog').getByRole('button',{name:'Отмена'}).tap()
    assert.equal((await db.doc('enquiries/'+enquiry).get()).get('experienceProposal.acceptedAt'),undefined)
    await accept.tap()
    await p.getByRole('alertdialog').getByRole('button',{name:'Подтвердить'}).tap()
    await p.getByText(/Гость согласовал условия.*#2/).waitFor()
    await p.reload()
    await p.getByText(/Гость согласовал условия.*#2/).waitFor()
    assert.equal(await accept.count(),0)
    assert.equal((await db.collection('invoices').get()).size,0)
    console.log('PASS 360px supplier proposal, revision, guest reopen, cancel and explicit acceptance with no invoice')
  })
} finally {
  await deleteApp(app)
}
