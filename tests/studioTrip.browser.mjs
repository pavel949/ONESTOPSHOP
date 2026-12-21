// Isolated Auth + Firestore acceptance. The fare response is synthetic;
// the guest's enquiry, authorization rules and reload use the real emulators.
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore,Timestamp} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {mobileRun} from './mobileHarness.mjs';
import {isAirportRequest} from '../src/domain/tripContinuity.ts';

assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
assert.equal(process.env.GCLOUD_PROJECT,'demo-onestop');
const app=initializeApp({projectId:'demo-onestop'});
try{
  const db=getFirestore(app), auth=getAuth(app), stamp=Timestamp.now();
  const pw=crypto.randomUUID(), email=(process.env.STUDIO_SCREENSHOTS?'guest-demo':'my-trip-'+crypto.randomUUID())+'@example.test';
  const {uid}=await auth.createUser({email,password:pw,emailVerified:true,displayName:'Demo Guest'});
  const arrive=new Date(Date.now()+10*864e5).toISOString().slice(0,10);
  const leave=new Date(Date.now()+14*864e5).toISOString().slice(0,10);
  const awaitDate=new Date(Date.now()+20*864e5).toISOString().slice(0,10);
  const id='layantara-studio-trip', otherId='trip-private-other';
  const batch=db.batch();
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  batch.set(db.doc('users/'+uid+'/private/profile'),{id:'profile',userId:uid,email,name:'Demo Guest',currentRole:'tourist',activeRoles:['tourist']});
  const booking={id,userId:uid,stayId:'layantara-villa-resort',stayTitle:'Layantara Villa Resort · Studio Test',
    stayOwnerId:'test-resort-operator',destinationId:'phuket',clientName:'Demo Guest',clientEmail:email,totalAmount:1000,monthlyRate:250,
    durationMonths:4,durationUnit:'days',status:'active',guestsCount:4,checkInDate:arrive,checkOutDate:leave,createdAt:stamp,updatedAt:stamp};
  batch.set(db.doc('bookings/'+id),booking);
  batch.set(db.doc('bookings/'+otherId),{...booking,id:otherId,userId:'unrelated',stayTitle:'DO NOT DISPLAY PRIVATE STAY'});
  batch.set(db.doc('enquiries/trip-layantara-pending'),{
    id:'trip-layantara-pending',userId:uid,destinationId:'phuket',enquiryType:'booking_inquiry',propertyId:'layantara-villa-resort',
    status:'new',subjectTitle:'Layantara Manual Request',clientName:'Demo Guest',clientEmail:email,clientPhone:'',
    recipientEmail:'no-outbound@example.test',recipientWhatsApp:'+66000000000',message:'Synthetic pending enquiry',checkInDate:awaitDate,
    messages:[],createdAt:stamp,updatedAt:stamp
  });
  await batch.commit();
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(20000);
    p.setDefaultNavigationTimeout(60000);
    const shots=process.env.STUDIO_SCREENSHOTS;
    const capture=async(name,target)=>{if(shots){await target.scrollIntoViewIfNeeded();await p.screenshot({path:shots+'/'+name+'.png',animations:'disabled'});}};
    const pageErrors=[];
    p.on('pageerror',e=>pageErrors.push(e.message));
    await p.route('**/*',route=>['image','media','font'].includes(route.request().resourceType())?route.abort():route.fallback());
    let quoteCount=0;
    await p.route('**/api/transfers/estimate',route=>{
      quoteCount++;
      return route.fulfill({json:{night:false,price:{base:1350,min:1350,max:1350}}});
    });
    await p.goto(base+'/?lang=ru&dest=phuket&tab=home',{waitUntil:'domcontentloaded'});
    await p.evaluate(async({email,pw})=>{
      const sdk=await import('/src/firebase.ts');
      if(sdk.auth.emulatorConfig?.port!==9595)throw Error('Local test only');
      await sdk.signInWithEmailAndPassword(sdk.auth,email,pw);
    },{email,pw});
    const tripURL=base+'/?tab=crm-profile&section=trips&dest=phuket&lang=ru';
    await p.locator('[data-open-my-trip]').click();
    const hub=p.locator('[data-my-trip]');
    const stay=hub.locator('[data-trip-stay]');
    await stay.getByText('Layantara Villa Resort · Studio Test',{exact:true}).waitFor();
    assert.equal(await p.getByRole('heading',{name:'Моя поездка',exact:true}).count(),1);
    await p.getByRole('button',{name:'Разделы кабинета'}).click();
    await p.getByRole('button',{name:/Сообщения/}).first().waitFor();
    await p.getByRole('button',{name:'Разделы кабинета'}).click();
    await hub.getByText('Layantara Manual Request',{exact:true}).waitFor();
    assert.equal(await p.getByText('DO NOT DISPLAY PRIVATE STAY').count(),0);
    await capture('03-my-trip',stay);
    await stay.getByRole('button',{name:'Добавить трансфер'}).click();
    await p.waitForURL(url=>url.pathname==='/phuket/services/transfers');
    const form=p.locator('[data-transfer]');
    await form.getByText('Трансфер в аэропорт Пхукета и обратно').waitFor();
    assert.equal(await form.locator('input[type=date]').first().inputValue(),arrive);
    await form.getByLabel('Куда').selectOption('0');
    assert.equal(await form.getByLabel('Время подачи',{exact:true}).inputValue(),'');
    assert.ok(!p.url().includes(id));
    await capture('04-transfer',form.locator('[data-step]'));
    await form.locator('input[type=time]').first().fill('11:00');
    await form.getByRole('button',{name:/Выбрать автомобиль/}).click();
    assert.equal(await form.getByLabel('Пассажиры, включая детей').inputValue(),'4');
    assert.equal(await form.getByRole('combobox',{name:/^Автомобиль/}).inputValue(),'1');
    await form.getByRole('button',{name:/Указать место встречи/}).click();
    assert.equal(await form.getByLabel('Отель, вилла, пирс или адрес').inputValue(),'Layantara Villa Resort');
    assert.equal(await form.getByLabel('Номер рейса, если известен').inputValue(),'');
    await form.getByRole('button',{name:/Перейти к заявке/}).click();
    const request=p.getByRole('dialog',{name:'Заявка консьержу'});
    await request.waitFor();
    assert.match(await p.locator('#service-enquiry-Topic').inputValue(),/HKT/);
    const linked=request.getByLabel('Выберите бронирование жилья, если услуга с ним связана');
    await linked.waitFor();
    assert.equal(await linked.inputValue(),id,'the stay from My trip stays linked');
    const message=await request.locator('textarea:visible').last().inputValue();
    for(const detail of ['1350',arrive])assert.ok(message.includes(detail),detail);
    await capture('05-request-review',request);
    const mine=()=>db.collection('enquiries').where('userId','==',uid).where('enquiryType','==','service_enquiry').get();
    assert.equal((await mine()).size,0);
    const name=request.locator('#service-enquiry-Name');
    if(await name.count()&&!(await name.inputValue())) await name.fill('Demo Guest');
    await request.locator('button[type=submit]').click();
    await request.getByText('Запрос отправлен',{exact:true}).waitFor();
    assert.ok(quoteCount>=2);
    const saved=await mine();
    assert.equal(saved.size,1);
    const transfer=saved.docs[0].data();
    assert.ok(isAirportRequest(transfer),'My trip recognises the airport request: '+transfer.subjectTitle);
    assert.equal(transfer.userId,uid);
    assert.equal(transfer.relatedBookingId,id);
    assert.equal(transfer.checkInDate,arrive);
    assert.equal(transfer.status,'new');
    assert.equal(transfer.guests,4);
    await request.getByRole('link',{name:/Открыть переписку/}).click();
    await p.locator('#thread-'+transfer.id).waitFor();
    assert.equal(new URL(p.url()).searchParams.get('thread'),transfer.id);
    await p.goto(tripURL,{waitUntil:'domcontentloaded'});
    await stay.getByText('Трансфер из аэропорта',{exact:true}).waitFor();
    await stay.getByText('Запрос отправлен',{exact:true}).waitFor();
    await capture('06-linked-trip',stay);
    await p.reload({waitUntil:'domcontentloaded'});
    await stay.getByText('Трансфер из аэропорта',{exact:true}).waitFor();
    await hub.getByText('Layantara Manual Request',{exact:true}).waitFor();
    assert.equal(await stay.getByRole('button',{name:'Добавить трансфер'}).count(),0);
    await stay.getByRole('button',{name:'Открыть заявку',exact:true}).click();
    await p.locator('#thread-'+transfer.id).waitFor();
    assert.equal(new URL(p.url()).searchParams.get('thread'),transfer.id);
    await p.goto(tripURL,{waitUntil:'domcontentloaded'});
    await hub.waitFor();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(pageErrors,[]);
    console.log('PASS: home → own stay → linked airport request → trip and conversation after reload');
  });
}finally{await deleteApp(app);}
