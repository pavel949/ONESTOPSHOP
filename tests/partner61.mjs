// Dedicated demo-onestop emulator. No browser access to external hosts.
import {mobileRun} from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
const operator=process.argv.includes("--operator");
const app=initializeApp({projectId:'demo-onestop'});
try {
  const db=getFirestore(app);
  const email='qa'+Date.now()+'@example.test', password=crypto.randomUUID();
  const {uid}=await getAuth(app).createUser({email,password,emailVerified:true});
  const batch=db.batch(), destinationId='phuket';
  batch.set(db.doc('admins/'+uid),{uid});
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  if(operator)   batch.set(db.doc('catalogVerticals/tours58'),{id:'tours58',slug:'tours58',title:'QA Tours',group:'experiences',description:'QA',commissionRate:0.1,slaMinutes:20,subcategories:['Kayak'],attributeSchema:[],isActive:true,sortOrder:1});
  await batch.commit();
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(45000);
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
    const menu=p.locator('select[aria-label*="консоли"]');
    const consoleTab=async value=>{await open('consoles&role=admin');await menu.locator('option[value=developers]').waitFor({state:'attached'});await menu.selectOption(value)};
      const partnerEmail='partner'+Date.now()+'@example.test';
      const partner=await getAuth(app).createUser({email:partnerEmail,password,emailVerified:true});
      await login(partnerEmail);
      await open(operator?'experiences':'services');
      await p.getByRole('link',{name:/Разместить предложение|Стать поставщиком/}).tap();
      await btn('Перейти к анкете').tap();
      assert.equal(await p.getByLabel('Направление партнёрства').inputValue(),operator?'experience_operator':'service_provider');
      const form=p.locator('form').filter({has:p.locator('input[type=email]')});
      await form.locator('input[type=email]').fill(partnerEmail);
      const fields=form.locator('input[type=text][required]');
      for(const [i,v] of ['Company QA','Demo QA'].entries())await fields.nth(i).fill(v);
      await fields.nth(2).pressSequentially('+12025550123');
      await form.locator('textarea').fill('Test partner service for mobile publication');
      await form.locator('[type=submit]').tap();
      await p.getByText(/Заявка отправлена\. Мы/).waitFor();
      const rows=await db.collection('partnerAccounts').where('userId','==',partner.uid).get();
      assert.equal(rows.size,1); assert.equal(rows.docs[0].get('status'),'pending');
      assert.equal(rows.docs[0].get('whatsapp'),'+12025550123');
      await login(email);
      if(!operator){
        await consoleTab('crm')
        const desk=p.locator('[data-desk]')
        await desk.getByText('Партнёры',{exact:true}).first().tap()
        await desk.getByRole('button',{name:/^Поставщики ·/}).tap()
        await desk.getByRole('button',{name:'Назначить мне и создать сделку'}).tap()
        const opportunities=db.collection('crmOpportunities').where('contactId','==','u_'+partner.uid)
        for(let i=0;i<80&&(await opportunities.get()).empty;i++)await p.waitForTimeout(200)
        const result=await opportunities.get()
        assert.equal(result.size,1)
        assert.equal(result.docs[0].get('assigned'),uid)
        assert.ok(result.docs[0].get('due')&&result.docs[0].get('action'))
        assert.equal((await db.doc('crmClients/u_'+partner.uid).get()).get('uid'),partner.uid)
        console.log('PASS partner assignment, client, owner and follow-up')
      }
      await consoleTab('partners');
      const search=p.getByRole('searchbox',{name:/Поиск по компании/});
      await search.fill(partnerEmail);
      const rate=p.getByPlaceholder('e.g. 10');
      await rate.waitFor();
      assert.equal(await p.locator('a[href="https://wa.me/12025550123"]').count(),1);
      const pending=await db.collection('partnerAccounts').where('status','==','pending').get();
      assert.ok((await menu.locator('option[value=partners]').innerText()).includes('('+pending.size+')'));
      await rate.fill('51');
      await btn('Одобрить').tap();
      await p.getByText(/Укажите комиссию/).waitFor();
      await rate.fill('12.5');
      await btn('Одобрить').tap();
      await btn('Сохранить').waitFor();
    assert.ok((await db.doc('users/'+partner.uid+'/private/profile').get()).get('activeRoles').includes('provider'));
    assert.deepEqual(rows.docs[0].get('districtsServed'),[]);
    console.log('PASS application, review, service role',rows.docs[0].get('districtsServed'));
    await login(partnerEmail);
    await open('become-partner');
    await btn('Открыть кабинет партнёра').tap();
    await menu.waitFor();
    console.log('workspace',await menu.inputValue());
    assert.equal(await menu.inputValue(),'provider');
    assert.equal(await menu.locator('option[value=admin]').count(),0);
    if(operator) return (await import('./operator62.mjs')).operatorChecks({p,db,btn,partner,login,email,consoleTab,open});
    await btn('Добавить сервис / услугу').tap();
    const name='Lemon QA service';
    await p.locator('#service-name').fill(name);
    await p.locator('#service-category').selectOption('legal');
    await p.getByRole('dialog').getByLabel('Тип предложения').selectOption('contract');
    await p.locator('#service-price').fill('135');
    await p.locator('#service-description').fill('Synthetic publication');
    await p.locator('#service-area').fill('Kata');
    await p.getByRole('dialog').locator('button[type=submit]').tap();
    await p.getByRole('dialog').locator('button[type=submit]').tap();
    await p.locator('article').filter({hasText:name}).first().waitFor();
    const services=await db.collection('serviceProviders').where('name','==',name).get();
    assert.equal(services.size,1);
    const service=services.docs[0];
    assert.deepEqual([service.get('approvalStatus'),service.get('priceAmount'),service.get('ownerId')],['pending',135,partner.uid]);
    assert.equal(service.get('offerType'),'contract');
    console.log('PASS pending and service type');
    const logout=()=>p.evaluate(async()=>{const sdk=await import('/src/firebase.ts');await sdk.auth.signOut()});
    await logout();
    await open('services');
    await p.getByPlaceholder(/Найти услугу/).fill(name);
    await p.getByText(/Нет совпадений/).first().waitFor();
    assert.equal(await p.getByText(name,{exact:true}).count(),0);
    await login(email);
    await consoleTab('partners');
    await search.fill(partnerEmail);
    const link=p.getByRole('checkbox',{name:/Lemon QA service/});
    await link.check();
    await btn('Сохранить').tap();
    for(let i=0;i<50 && !(await service.ref.get()).get('partnerId');i++)await p.waitForTimeout(200);
    assert.equal((await service.ref.get()).get('partnerId'),rows.docs[0].id);
    assert.equal((await rows.docs[0].ref.get()).get('commissionOverridePct'),12.5);
    console.log('PASS explicit agreement link');
    await consoleTab('admin');
    const entry=p.locator('article').filter({hasText:name});
    await entry.getByRole('button',{name:'Проверить и опубликовать'}).tap();
    await p.getByText('Изменение сохранено.',{exact:true}).first().waitFor();
    assert.equal((await service.ref.get()).get('approvalStatus'),'approved');
    await logout();
    await open('services');
    await p.getByText(name,{exact:true}).first().waitFor();
    console.log('PASS publication, visibility');
    const query=p.getByPlaceholder(/Найти услугу/);
    await query.fill('Lemon');
    const hit=p.getByText(name,{exact:true}).first();
    await hit.waitFor();
    await p.getByRole('button',{name:/^Фильтры/}).tap();
    await p.getByLabel('Исполнитель',{exact:true}).selectOption('inhouse');
    await hit.waitFor({state:'hidden'});
    await p.getByLabel('Исполнитель',{exact:true}).selectOption('partner');
    await hit.waitFor();
    await p.getByLabel('Формат оплаты',{exact:true}).selectOption('monthly');
    await hit.waitFor({state:'hidden'});
    await btn('Сбросить').tap();await btn('Готово').tap();
    await hit.waitFor();
    assert.equal(await query.inputValue(),'');
    console.log('PASS search, team, billing and reset');
  });
}finally{await deleteApp(app)}
