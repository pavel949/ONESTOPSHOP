// Dedicated demo-onestop emulator. No browser access to external hosts.
import {mobileRun} from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import assert from 'node:assert/strict';
import { consoleMenu } from './consoleMenu.mjs';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
const desktop=process.argv.includes('--desktop');
const action=desktop?'click':'tap';
const app=initializeApp({projectId:'demo-onestop'});
try {
  const db=getFirestore(app);
  const email='qa'+Date.now()+'@example.test', password=crypto.randomUUID();
  const {uid}=await getAuth(app).createUser({email,password,emailVerified:true});
  const batch=db.batch(), destinationId='phuket';
  batch.set(db.doc('admins/'+uid),{uid});
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  batch.set(db.doc('catalogVerticals/tours58'),{id:'tours58',slug:'tours58',title:'QA Tours',group:'experiences',description:'QA',commissionRate:0.1,slaMinutes:20,subcategories:['Kayak'],attributeSchema:[],isActive:true,sortOrder:1});
  const stages=['inquiry','viewing','reserved','contract','paying','handover','closed','lost'];
  for(const stage of stages) {
    const id='deal58'+stage;
    batch.set(db.doc('deals/'+id),{id,stage,destinationId,projectId:'qa58',projectTitle:id,clientName:'Demo',clientEmail:email,userId:uid,ownerId:uid,budgetUsd:50000,stageHistory:[{stage,at:'2026-01-01',by:uid}]});
  }
  for(const [i,[startDate,endDate,isActive]] of [['2020-01-01','2099-12-31',true],['2020-01-01','2021-01-01',true],['2098-01-01','2099-01-01',true],['2020-01-01','2099-01-01',false]].entries()){
    const id='promo58'+i;
    batch.set(db.doc('promotions/'+id),{id,destinationId,placement:'home_hero',targetType:'service',targetId:'qa',targetTitle:'Demo',title:id,subtitle:'Demo',priority:1,badgeLabel:'QA',startDate,endDate,isActive});
  }
  for(const [i,status] of ['paid','due'].entries()){
    const id='entry'+i; batch.set(db.doc('deals/deal58inquiry/entries/'+id),{id,kind:'payment',title:id,date:'2020-01-01',amountUsd:i?75:25,status,userId:uid});
  }
  await batch.commit();
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(18000);
    p.on('pageerror',e=>{process.exitCode=1;console.log('pageerror',e.name)});
    const open=async tab=>{
      await p.goto(base+'/?lang=ru&tab='+tab,{waitUntil:'domcontentloaded'});
      await p.locator('header button').first().waitFor({timeout:40000});
    };
    await open('home');
    const login=async email=>p.evaluate(async({email,password})=>{
      const sdk=await import('/src/firebase.ts');
      if(sdk.auth.emulatorConfig?.port!==9595) throw Error('Expected local emulator');
      await sdk.signInWithEmailAndPassword(sdk.auth,email,password);
    },{email,password});
    await login(email);
    const btn=name=>p.getByRole('button',{name,exact:true});
    const run=async (name,fn)=>{
      try{await fn();console.log('PASS',name)}
      catch(e){process.exitCode=1;console.log('FAIL',name,e.message.slice(0,280), await p.locator('[role=alert]').allTextContents())}
    };
    const menu=consoleMenu(p);
    const consoleTab=async value=>{
      await open('consoles&role=admin');
      await menu.option('developers').waitFor({state:'attached'});
      if(!desktop) return menu.selectOption(value);
      const label=(await menu.option(value).textContent()).replace(/\d+$/,'').trim();
      const button=p.locator('aside nav button').filter({has:p.getByText(label,{exact:true})});
      await button.click();
      await p.locator('aside nav button[aria-current=page]').filter({has:p.getByText(label,{exact:true})}).waitFor();
    };
    await run('situations',async()=>{
      await open('situations');
      await btn('Описать ситуацию')[action]();
      const form=p.locator('form').filter({has:p.locator('input[type=email]')});
      await form.locator('#situationName').fill('Test Guest');
      await form.locator('input[type=email]').fill(email);
      await form.locator('textarea').fill('Synthetic relocation question');
      await form.locator('button[type=submit]')[action]();
      await p.getByText('Заявка отправлена',{exact:true}).waitFor();
      const rows=await db.collection('enquiries').where('userId','==',uid).get();
      assert.equal(rows.docs.filter(d=>d.get('enquiryType')==='life_situation').length,1);
    });
    await run('dispatch',async()=>{
      await open('home');
      await btn('SOS').first()[action]();await p.waitForURL(/\/phuket\/sos/);
      const address='Synthetic '+uid;
      await p.getByPlaceholder('+66 8X XXX XXXX').fill('+12025550123');
      await p.getByPlaceholder(/Район, отель, аэропорт Пхукета/).fill(address);
      const form=p.locator('form').filter({has:p.getByPlaceholder('+66 8X XXX XXXX')});
      await form.locator('textarea').fill('Synthetic check only');
      await form.locator('button[type=submit]')[action]();
      await p.getByText(/Заявка у команды/).waitFor();
      const rows=await db.collection('emergencyRequests').where('userId','==',uid).get();
      assert.equal(rows.size,1);
      await consoleTab('dispatch');
      await p.getByText(address,{exact:false}).first().waitFor();
    });
    for (const tab of ['stays','investments']) await run(tab,async()=>{
      await open(tab);
      await btn(tab==='stays'?'Разместить объект':'Добавить объект').first()[action]();
      const submit=btn('Опубликовать на витрину');
      await submit[action]();
      await p.getByText(/Укажите название проекта/).waitFor();
      const title=tab+' '+uid;
      await p.getByLabel('Название объекта',{exact:true}).fill(title);
      await p.getByLabel('Код объекта',{exact:true}).fill(tab+Date.now());
      await p.getByLabel('Описание объекта',{exact:true}).fill('Synthetic project for mobile QA');
      if(tab==='investments'){
        await btn('Продажа (Вторичка)')[action]();
        await p.getByLabel('Широта',{exact:true}).fill('7.990123');
        await submit[action]();
        await p.getByText(/Проверьте обе координаты/).waitFor();
        await p.getByLabel('Долгота',{exact:true}).fill('98.288882');
      }
      await p.getByRole('button',{name:/3\. Правила/})[action]();
      await btn('Добавить фазу')[action]();
      await btn('Добавить корпус')[action]();
      await p.getByRole('button',{name:/4\. (Юниты|Категории номеров)/})[action]();
      const qty=p.getByLabel('Количество',{exact:true}).first();
      await qty.fill('0');
      await submit[action]();
      await p.getByText(/Новый объект опубликован/).waitFor();
      const rows=await db.collection('properties').where('title','==',title).get();
      assert.equal(rows.size,1);
      const row=rows.docs[0];
      assert.deepEqual(row.get('coordinates'),tab==='investments'?{lat:7.990123,lng:98.288882}:undefined);
      assert.equal(row.get('distances')?.length??0,0);
      if(tab==='stays'){
        const otherEmail='other-'+uid+'@example.test';
        const other=await getAuth(app).createUser({email:otherEmail,password,emailVerified:true});
        await db.doc('admins/'+other.uid).set({uid:other.uid});
        const revision=row.get('updatedAt');
        const expectedUpdatedAt={seconds:revision.seconds,nanoseconds:revision.nanoseconds};
        const edit=title=>p.evaluate(async ({propertyId,title,expectedUpdatedAt})=>{
          const {auth}=await import('/src/firebase.ts');
          const {updatePropertyComplex}=await import('/src/services/firestoreService.ts');
          try {
            await updatePropertyComplex({propertyId,expectedUpdatedAt,patch:{title},userId:auth.currentUser.uid,isAdmin:true});
            return 'ok';
          } catch(e){return e.message}
        },{propertyId:row.id,title,expectedUpdatedAt});
        assert.equal(await edit('First revision'),'ok');
        await login(otherEmail);
        assert.equal(await edit('Stale revision'),'property_edit_conflict');
        assert.equal((await row.ref.get()).get('title'),'First revision');
        await login(email);
        console.log('PASS second admin cannot overwrite first revision');
      }
      assert.equal(row.get('unitSummaries')[0].availableCount,0);
      assert.equal(row.get('approvalStatus'),'approved');
      assert.ok(row.get('dealModes').includes(tab==='investments'?'buy_resale':'rent_long'));
      for(const child of ['buildings','phases'])assert.equal((await row.ref.collection(child).get()).size,1);
      assert.equal((await row.ref.collection('unitTypes').get()).docs[0].get('availableCount'),0);
    });
    await run('developer',async()=>{
      await consoleTab('developers');
      await btn('+ Застройщик')[action]();
      const name='Builder '+Date.now();
      await p.getByLabel('Название',{exact:true}).fill(name);
      await btn('Сохранить')[action]();
      await p.getByText(name,{exact:true}).waitFor();
      const rows=await db.collection('developers').where('name','==',name).get();
      assert.equal(rows.size,1);
    });
    await run('deals',async()=>{
      await consoleTab('developers');
      await btn('Сделки')[action]();
      await p.getByText('deal58inquiry',{exact:true}).waitFor();
      for(const all of [false,true]){
        if(all)await btn('Все')[action]();
        const counts=await p.locator('[data-stage] > p:first-child').allTextContents();
        assert.deepEqual(counts,stages.map((s,i)=>all||i<6?'1':'0'));
        if(all){
          await p.getByText('deal58inquiry',{exact:true}).locator('../../..').getByRole('button',{name:/Комната сделки/})[action]();
          await p.getByText(/Оплачено .*25.*25%.*график .*100.*просрочено: 1/).waitFor();
        }
      }
    });
    await run('promos',async()=>{
      await consoleTab('promos');
      await p.getByText('promo583',{exact:true}).waitFor();
      // A menu number means work is waiting, so a running promotion adds none.
      assert.doesNotMatch(await menu.option('promos').innerText(),/\d/);
      for(const title of ['Активна','Пауза','Завершена','Запланирована'])assert.equal(await btn(title).count(),1,title);
    });
    await run('campaign',async()=>{
      await consoleTab('promos');
      const form=p.locator('form').filter({has:p.getByPlaceholder('PHUKET15')});
      const title='Campaign '+uid;
      await form.locator('input[type=text]').first().fill(title);
      const dates=form.locator('input[type=date]');
      await dates.first().fill('2027-01-05');
      await dates.last().fill('2027-01-02');
      assert.equal(await dates.last().evaluate(e=>e.validity.rangeUnderflow),true);
      await dates.last().fill('2027-01-15');
      await form.locator('button[type=submit]')[action]();
      await p.getByText(title,{exact:true}).first().waitFor();
      assert.equal((await db.collection('promotions').where('title','==',title).get()).size,1);
    });
    await run('partner',async()=>{
      const partnerEmail='partner'+Date.now()+'@example.test';
      const partner=await getAuth(app).createUser({email:partnerEmail,password,emailVerified:true});
      await login(partnerEmail);
      await open('become-partner');
      const form=p.locator('form').filter({has:p.locator('input[type=email]')});
      await form.locator('input[type=email]').fill(partnerEmail);
      const fields=form.locator('input[type=text][required]');
      for(const [i,v] of ['Company QA','Demo QA','+12025550123'].entries())await fields.nth(i).fill(v);
      await form.locator('textarea').fill('Test partner service for mobile publication');
      await form.locator('[type=submit]')[action]();
      await p.getByText(/Заявка отправлена\. Мы/).waitFor();
      const rows=await db.collection('partnerAccounts').where('userId','==',partner.uid).get();
      assert.equal(rows.size,1); assert.equal(rows.docs[0].get('status'),'pending');
      await login(email);
      await consoleTab('partners');
      const search=p.getByRole('searchbox',{name:/Поиск по компании/});
      await search.fill(partnerEmail);
      const rate=p.getByPlaceholder('e.g. 10');
      await rate.waitFor();
      assert.equal(await p.locator('a[href="https://wa.me/12025550123"]').count(),1);
      const pending=await db.collection('partnerAccounts').where('status','==','pending').get();
      assert.ok((await menu.option('partners').innerText()).endsWith(String(pending.size)));
      await rate.fill('51');
      await btn('Одобрить')[action]();
      await p.getByText(/Укажите комиссию/).waitFor();
      await rate.fill('12.5');
      await btn('Одобрить')[action]();
      await btn('Сохранить').waitFor();
      const ref=rows.docs[0].ref;
      const saved=await ref.get();
      assert.deepEqual([saved.get('verificationTier'),saved.get('commissionOverridePct')],['verified_partner',12.5]);
      assert.ok((await db.doc('users/'+partner.uid+'/private/profile').get()).get('activeRoles').includes('owner'));
      const note=db.doc('users/'+partner.uid+'/notifications/partner_'+ref.id+'_approved');
      const created=(await note.get()).createTime.toMillis();
      await rate.fill('');
      await btn('Сохранить')[action]();
      for(let i=0;i<20 && (await ref.get()).get('commissionOverridePct')!==undefined;i++)await p.waitForTimeout(200);
      assert.equal((await ref.get()).get('commissionOverridePct'),undefined);
      assert.equal((await note.get()).createTime.toMillis(),created);
    });
    await run('concierge',async()=>{
      await open('services');
      await btn('Оставить заявку').first()[action]();
      const form=p.locator('form').filter({has:p.locator('input[type=email]')});
      const topic='Concierge '+uid;
      await form.locator('input[type=text]').first().fill(topic);
      await form.locator('input[type=text]').nth(1).fill('Test Guest');
      await form.locator('input[type=email]').fill(email);
      await form.locator('textarea').fill('Synthetic enquiry for verification');
      await form.locator('button[type=submit]')[action]();
      await p.getByText('Запрос отправлен',{exact:true}).waitFor();
      const rows=await db.collection('enquiries').where('subjectTitle','==',topic).get();
      assert.equal(rows.size,1);assert.equal(rows.docs[0].get('userId'),uid);
      await consoleTab('admin');
      await p.getByText(topic,{exact:false}).first().waitFor();
      await p.getByText('Одобренные проекты',{exact:true}).locator('..').getByText('2',{exact:true}).waitFor();
    });
    for(const tour of [true,false])await run(tour?'tour':'service',async()=>{
      const title=(tour?'Kayak ':'Cleaning ')+uid;
      await open(tour?'experiences':'services');
      await btn(tour?'Добавить программу / яхту':'Добавить сервис')[action]();
      const form=p.getByRole('dialog').locator('form');
      await form.waitFor();
      const select=form.locator('select');
      if(tour){
        await select.nth(0).selectOption('tours58');
        await select.nth(1).selectOption('Kayak');
        await form.getByLabel('Единица тарифа').selectOption('per_person');
        await form.getByLabel('Район / марина').fill('Kata');
        await form.locator('input[maxlength="60"]').fill('2 hours');
        await form.locator('input[type=number]').last().fill('5');
      }
      await form.locator('input[type=text]').first().fill(title);
      await form.locator('input[type=number]').first().fill('125');
      await form.locator('textarea').fill('Synthetic service with equipment included');
      await form.locator('button[type=submit]')[action]();
      await form.waitFor({state:'hidden'});
      const rows=await db.collection(tour?'catalogOfferings':'serviceProviders').where(tour?'title':'name','==',title).get();
      assert.equal(rows.size,1);
      assert.deepEqual([rows.docs[0].get('approvalStatus'),rows.docs[0].get('priceAmount')],['approved',125]);
    });
  },undefined,{desktop});
}finally{await deleteApp(app)}
