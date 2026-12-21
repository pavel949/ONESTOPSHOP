// Dedicated demo-onestop emulator. No browser access to external hosts.
import {mobileRun} from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
const app=initializeApp({projectId:'demo-onestop'});
try {
  const db=getFirestore(app);
  const email='qa'+Date.now()+'@example.test', password=crypto.randomUUID();
  const {uid}=await getAuth(app).createUser({email,password,emailVerified:true});
  const providers=await Promise.all([1,2].map(i=>getAuth(app).createUser({
    email:'provider'+i+email,password,emailVerified:true
  })));
  const batch=db.batch();
  for(const user of providers)batch.set(db.doc('users/'+user.uid),{uid:user.uid,currentRole:'provider',displayName:'QA',kycStatus:'unverified'});
  for(const user of providers)batch.set(db.doc('users/'+user.uid+'/private/profile'),{
    uid:user.uid,email:user.email,displayName:'QA',currentRole:'provider',activeRoles:['provider']
  });
  batch.set(db.doc('admins/'+uid),{uid});
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  const common={userId:uid,destinationId:'phuket',clientName:'QA'};
  for(const [i,stage] of ['a','a','b','c','won'].entries()){
    const id='qaLead'+i;
    batch.set(db.doc('enquiries/'+id),{id,...common,subjectTitle:id,status:'new',message:'Test',enquiryType:'service_enquiry',createdAtText:'2026-12-13'});
    batch.set(db.doc('crmOpportunities/'+id),{...common,stage,amount:5000,currency:'USD',source:'',action:'',due:'',reason:'',assigned:'',note:'',rev:1});
  }
  for(const [i,status] of ['new','resolved','dispatched'].entries()){
    const id='qaSos'+i;
    batch.set(db.doc('emergencyRequests/'+id),{id,...common,status,category:'medical',locationText:'Synthetic',slaTargetMinutes:15});
  }
  for(const [i,status] of ['paid','refunded','escrow','unpaid'].entries()){
    const id='sampleInvoice'+i;
    batch.set(db.doc('invoices/'+id),{...common,id,status,payeeId:uid,referenceId:'demo'+i,
      dateCreated:'2027-12-31',dueDate:'2028-01-01',paidAtText:'2028-01-03',refundedAtText:'2028-02-05',
      billingType:'rental',amount:100+i,providerPayout:88+i,platformCommission:12});
  }
  for(const [i,status] of ['pending','completed','completed'].entries()){
    const id='sampleTicket'+i;
    batch.set(db.doc('serviceTickets/'+id),{...common,id,status,providerOwnerId:providers[i===2?1:0].uid,providerId:'qa',
      providerName:'Demo supplier',category:'legal',dateScheduled:'2028-01-01',price:100});
  }
  for(const [i,approvalStatus] of ['approved','pending'].entries()){
    const id='sampleProvider'+i;
    batch.set(db.doc('serviceProviders/'+id),{id,approvalStatus,ownerId:uid,destinationId:'phuket',
      name:'QA '+i,category:'legal',description:'Synthetic',rating:0,priceRate:'$70',priceAmount:70,verifiedBadge:i===0});
  }
  await batch.commit();
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(30000);
    await p.goto(base+'/?lang=ru');
    await p.locator('header button').first().waitFor();
    await p.evaluate(async({email,password})=>{
      const sdk=await import('/src/firebase.ts');
      if(sdk.auth.emulatorConfig?.port!==9595) throw Error('Expected local emulator');
      await sdk.signInWithEmailAndPassword(sdk.auth,email,password);
    },{email,password});
    await p.goto(base+'/?lang=ru&tab=consoles&role=admin');
    const choose=p.locator('select[aria-label*="консоли"]');
    await choose.locator('option[value=commissions]').waitFor({state:'attached'});
    await choose.selectOption('crm');
    const check=async(key,value)=>p.getByText(key,{exact:true}).locator('..').getByText(value,{exact:true}).waitFor();
    await p.getByRole('button',{name:'Сделки',exact:true}).click();
    const sales=await db.collection('crmOpportunities').where('destinationId','==','phuket').get();
    await p.getByText('Сделки · '+sales.size,{exact:true}).waitFor();
    await choose.selectOption('overview');
    const overview=p.getByRole('region',{name:'Сводка CRM'});
    await overview.getByRole('button',{name:/Все сделки.*5/}).waitFor();
    await overview.getByRole('button',{name:/Без следующего шага.*4/}).waitFor();
    console.log('PASS CRM',sales.size);
    await choose.selectOption('dispatch');
    await p.getByText(/Активные обращения \(2\)/).waitFor();
    assert.match(await choose.locator('option[value=dispatch]').innerText(),/\(2\)/);
    // Closed cases live in History, not under the active heading.
    await p.getByRole('tab',{name:'История (1)'}).click();
    await p.getByText(/История SOS \(1\)/).waitFor();
    console.log('PASS dispatch 2 active / 1 closed in history');
    await choose.selectOption('commissions');
    await check('Эффективная ставка','12.0%');
    await check('Комиссия платформы','USD 12.00');
    await p.getByLabel('Событие').selectOption('paidAtText');
    await check('Оплачено','USD 100.00');
    await p.getByLabel('Событие').selectOption('refundedAtText');
    // Refunds have their own period and amount, with no earnings summary.
    await check('Возвращено','USD 101.00');
    assert.equal(await p.getByText('Комиссия платформы',{exact:true}).count(),0);
    await p.getByLabel('Месяц',{exact:true}).selectOption('2028-02');
    await check('Возвращено','USD 101.00');
    console.log('PASS commissions and refund periods');
    await choose.selectOption('provider');
    await check('Всего заказов','3');
    await check('Выполнено','2');
    await choose.selectOption('admin');
    const services=await db.collection('serviceProviders').where('approvalStatus','==','approved').get();
    assert.ok(services.size>0);
    await check('Одобренные услуги',String(services.size));
    console.log('PASS service tickets and moderation',services.size);
    for(const [i,user] of providers.entries()){
      await p.evaluate(async({email,password})=>{
        const sdk=await import('/src/firebase.ts');
        if(sdk.auth.emulatorConfig?.port!==9595) throw Error('Expected local emulator');
        await sdk.auth.signOut();
        await sdk.signInWithEmailAndPassword(sdk.auth,email,password);
      },{email:user.email,password});
      await p.goto(base+'/?lang=ru&tab=consoles&role=provider');
      await check('Всего заказов',String(2-i));
      await check('Выполнено','1');
      assert.equal(await choose.locator('option[value=commissions]').count(),0);
      console.log('PASS supplier',i+1);
    }
  });
} finally {await deleteApp(app)}
