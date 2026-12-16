// Fresh demo-onestop Auth and Firestore only. Optional ADMIN_SHOTS saves local evidence.
import {mobileRun} from './mobileHarness.mjs'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore,Timestamp} from 'firebase-admin/firestore'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595')
const app=initializeApp({projectId:'demo-onestop'})
const db=getFirestore(app), auth=getAuth(app),out=process.env.ADMIN_SHOTS
if(out) await mkdir(out,{recursive:true})
const email='coordinator@example.test', password=crypto.randomUUID()
try{
const {uid}=await auth.createUser({email,password,emailVerified:true})
const batch=db.batch()
batch.set(db.doc('admins/'+uid),{uid,active:true})
batch.set(db.doc('appMeta/seedState'),{seeded:true})
batch.set(db.doc('admins/evening'),{uid:'evening',active:true,email:'evening@example.test'})
batch.set(db.doc('crmOpportunities/enq-demo-001'),{
  userId:'guestA',destinationId:'phuket',assigned:'',stage:'a',source:'Test',
  amount:0,currency:'THB',action:'',due:'',note:'',reason:'',rev:1,editor:uid,updated:Timestamp.now()
})
const yesterday=Timestamp.fromMillis(Date.now()-29*3600000)
const common={destinationId:'phuket',createdAt:yesterday,updatedAt:yesterday,customerName:'Alex Example',ownerId:'localoperator',userId:'guestA'}
batch.set(db.doc('enquiries/enq-demo-001'),{...common,id:'enq-demo-001',guestId:'guestA',guestName:'Alex Example',subjectTitle:'Private sunset cruise',targetOwnerId:'localoperator',enquiryType:'experience_enquiry',clientName:'Alex Example',relatedBookingId:'cruise-demo',status:'new',message:'Two adults and a child. Can we leave from Ao Po?',messages:[]})
batch.set(db.doc('serviceProviders/transfer-demo'),{...common,id:'transfer-demo',name:'Airport transfer',category:'transfer',area:'Kata',approvalStatus:'pending',priceRate:'USD 32 per ride',priceAmount:32})
batch.set(db.doc('serviceProviders/clean-demo'),{...common,id:'clean-demo',name:'Villa cleaning',category:'cleaning',area:'Kata',approvalStatus:'approved',priceRate:'USD 48 per visit',priceAmount:48})
batch.set(db.doc('bookings/cruise-demo'),{...common,id:'cruise-demo',stayId:'tour-demo',stayOwnerId:'localoperator',clientName:'Alex Example',clientEmail:'guest@example.test',stayTitle:'Private sunset cruise',status:'pending',checkInDate:'2030-07-10',totalAmount:235,calendarOwnership:'partner_external',guestsCount:3})
await batch.commit()
await mobileRun(async (p,base)=>{
 p.setDefaultTimeout(16000)
 p.on('pageerror',err=>{process.exitCode=1;console.error('page error',err.message.slice(0,120))})
 await p.goto(base+'/?lang=en&tab=home',{waitUntil:'domcontentloaded'})
 await p.locator('header button').first().waitFor({timeout:55000})
 await p.evaluate(async ({email,password})=>{const sdk=await import('/src/firebase.ts');if(sdk.auth.emulatorConfig?.port!==9595)throw Error('not local');await sdk.signInWithEmailAndPassword(sdk.auth,email,password)}, {email,password})
 await p.goto(base+'/?lang=en&tab=consoles&role=admin',{waitUntil:'domcontentloaded'})
 const menu=p.locator('select').filter({has:p.locator('option[value=developers]')}).first()
 await menu.waitFor({state:'attached',timeout:45000})
 const options=await menu.locator('option').evaluateAll(nodes=>nodes.map(el=>[el.value,el.textContent]))
 console.log('MENU',JSON.stringify(options))
 assert.equal(options.length,18)
 const seen=[]
 for(const [i,[key,label]] of options.entries()){
   if(!key)continue
   await p.setViewportSize({width:390,height:844})
   await menu.selectOption(key)
   await p.waitForFunction(v=>[...document.querySelectorAll('select')].some(s=>s.value===v&&s.querySelector('option[value=developers]')),key)
   await p.waitForTimeout(700)
   for(const width of [390,1440]){
    await p.setViewportSize({width,height:width===390?844:950})
    await p.evaluate(()=>window.scrollTo(0,0))
    await p.waitForTimeout(420)
    const meta=await p.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,buttons:[...document.querySelectorAll('main button')].filter(b=>b.offsetWidth>0).length, headings:[...document.querySelectorAll('main h1,main h2,main h3')].filter(b=>b.offsetWidth>0).map(b=>b.innerText.trim()).slice(0,12),content:document.querySelector('main')?.innerText.slice(0,5800),targets:[...document.querySelectorAll('main button,main input,main summary,main select')].filter(b=>b.offsetWidth&&b.offsetHeight>0&&b.offsetHeight<32).length,top:window.scrollY}))
    const id=String(i+1).padStart(2,'0')+'-'+key+'-'+width
    seen.push({id,key,width,label,...meta})
    assert.ok(meta.w<=width, 'Horizontal overflow on '+id)
    if(out&&['overview','crm','partners','owner','admin','commissions','finance','verticals','tasks','access','portfolio','provider','dispatch'].includes(key))await p.screenshot({path:out+'/'+id+'.jpg',quality:85,animations:'disabled'})
    console.log(id,meta.w,meta.h,meta.buttons,meta.targets,meta.headings.slice(0,3))
    if(out)await writeFile(out+'/scan.json',JSON.stringify(seen,null,2))
    if(key==='crm'){
      const link=p.getByRole('button',{name:/Booking · cruise-demo/}).first()
      await link.click()
      const modal=p.getByRole('dialog',{name:'Private sunset cruise'})
      await modal.waitFor()
      assert.match(await modal.innerText(),/235.00 USD/)
      await p.keyboard.press('Escape')
      await modal.waitFor({state:'hidden'})
      await p.getByRole('button',{name:'Shift handover',exact:true}).first().click()
      const work=p.getByRole('region',{name:'Shift handover'})
      const item=work.locator('article').filter({hasText:'Private sunset cruise'})
      await item.getByText('Hand over or schedule action').click()
      if(width===390){
        await item.locator('[name=manager]').selectOption('evening')
        await item.locator('[name=action]').fill('Recheck pier with operator')
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        if(out)await p.screenshot({path:out+'/handover-390.jpg',quality:85,animations:'disabled'})
        await item.getByRole('button',{name:'Confirm assignment'}).click()
        const dialog=p.getByRole('alertdialog')
        await dialog.waitFor()
        await p.keyboard.press('Tab')
        assert.equal(await dialog.locator('button:focus').textContent(),'Cancel')
        await p.keyboard.press('Shift+Tab')
        assert.equal(await dialog.locator('button:focus').textContent(),'Confirm')
        await dialog.getByRole('button',{name:'Confirm',exact:true}).click()
        await work.getByRole('status').filter({hasText:'Saved'}).waitFor()
        const deal=await db.doc('crmOpportunities/enq-demo-001').get()
        assert.equal(deal.get('assigned'),'evening')
        assert.equal(deal.get('rev'),2)
        assert.equal((await deal.ref.collection('history').get()).size,1)
      }else{
        assert.equal(await item.locator('[name=manager]').inputValue(),'evening')
        assert.equal(await item.locator('[name=action]').inputValue(),'Recheck pier with operator')
      }
      await p.getByRole('button',{name:'Enquiries',exact:true}).first().click()
    }
   }
 }
},undefined,{desktop:true})
}finally{await deleteApp(app)}
