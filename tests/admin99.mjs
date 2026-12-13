// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
try {
  const db = getFirestore(app);
  const email = 'qa' + Date.now() + '@example.test',
    password = crypto.randomUUID();
  const { uid } = await getAuth(app).createUser({
    email,
    password,
    emailVerified: true,
  });
  const batch = db.batch(),
    destinationId = 'phuket';
  batch.set(db.doc('appMeta/seedState'), { seeded: true });
  const common={destinationId,ownerId:'owner58',area:'Kata',image:'local://qa',approvalStatus:'approved',description:'Synthetic'};
  batch.set(db.doc('catalogVerticals/tours58'),{id:'tours58',slug:'tours58',title:'QA Tours',group:'experiences',description:'QA',commissionRate:0.1,slaMinutes:20,subcategories:['Kayak'],attributeSchema:[],isActive:true,sortOrder:1});
  for(const id of ['kayak58','kayak59']) batch.set(db.doc('catalogOfferings/'+id),{...common,id,title:id,verticalId:'tours58',
    subcategory:'Kayak',pricingUnit:'per_person',priceAmount:45,durationLabel:'2 hours',capacity:8,highlights:[],customAttributes:{},managedByInHouseTeam:false});
  await batch.commit();
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(45000);
    p.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('pageerror', e.name);
    });
    const open = async (tab) => {
      await p.goto(base + '/?lang=ru&tab=' + tab, {
        waitUntil: 'domcontentloaded',
      });
      await p.locator('header button').first().waitFor({ timeout: 40000 });
    };
    await open('home');
    const login = async (email) =>
      p.evaluate(
        async ({ email, password }) => {
          const sdk = await import('/src/firebase.ts');
          if (sdk.auth.emulatorConfig?.port !== 9595)
            throw Error('Expected local emulator');
          await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
        },
        { email, password },
      );
    await login(email);
    await open('experiences');
    const bag=p.getByLabel('Ваш маршрут',{exact:true});
    for(const id of ['kayak58','kayak59']){
      await p.locator('article').filter({hasText:id}).getByText('Забронировать',{exact:true}).click();
      await p.getByText('Добавить в корзину',{exact:true}).click();
      await bag.getByText(id,{exact:true}).waitFor();
      await bag.getByText('kayak58',{exact:true}).waitFor();
      await p.getByLabel('Закрыть корзину').click();
      await bag.waitFor({state:'hidden'});
    }
    console.log('PASS multi-item cart');
    await db.doc('admins/'+uid).set({active:true});
    await open('consoles&role=admin');
    const menu=p.getByLabel('Выберите раздел консоли');
    await menu.locator('option[value=developers]').waitFor({state:'attached'});
    const values=await menu.locator('option').evaluateAll(list=>list.map(o=>o.value));
    for(const value of values){
      await p.setViewportSize({width:360,height:840});
      await menu.selectOption(value);
      for(const width of [360,1440]){
        await p.setViewportSize({width,height:840});
        await p.waitForTimeout(450);
        await p.screenshot({path:'/tmp/admin99-'+value+width+'.png'});
        if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)){
          console.log('overflow',value,width);process.exitCode=1;
        }
      }
      console.log('checked',value);
    }
  });
}finally{await deleteApp(app)}
