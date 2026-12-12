import assert from 'node:assert/strict';
import {writeFileSync, readFileSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';

assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8282');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9292');
const app=initializeApp({projectId:'demo-onestop-history'});
const db=getFirestore(app), auth=getAuth(app);
await db.doc('appMeta/seedState').set({seeded:true});
const rows=[
 {uid:'alpha',title:'CoralOld',amount:125,date:'2024-02-05',status:'completed',inv:'paid'},
 {uid:'alpha',title:'CoralNew',amount:235,date:'2027-04-09',status:'pending',inv:'unpaid'},
 {uid:'alpha',title:'CoralRefund',amount:312,date:'2025-02-05',status:'cancelled',inv:'refunded'},
 {uid:'alpha',title:'CoralHold',amount:114,date:'2027-03-05',status:'escrow',inv:'escrow'},
 {uid:'alpha',title:'CoralNoInvoice',amount:177,date:'2027-01-02',status:'pending',inv:''},
 {uid:'beta',title:'BayNew',amount:367,date:'2027-04-20',status:'pending',inv:'unpaid'},
];
const password=crypto.randomUUID();
for(const uid of ['alpha','beta']){
 await auth.createUser({uid,email:uid+'@example.test',emailVerified:true,password});
}
for(const r of rows){
 const core={userId:r.uid,destinationId:'phuket',clientName:'Test',createdAt:new Date(r.date),updatedAt:new Date(r.date)};
 await db.doc('bookings/'+r.title).set({...core,id:r.title,stayId:'dummyStay',stayOwnerId:'supplierx',stayTitle:r.title,clientEmail:r.uid+'@example.test',totalAmount:r.amount,durationMonths:1,monthlyRate:r.amount,checkInDate:r.date,status:r.status});
 if(r.inv)await db.doc('invoices/inv'+r.title).set({...core,id:'inv'+r.title,referenceId:r.title,payeeId:'supplierx',amount:r.amount,billingType:'rental',dateCreated:r.date,dueDate:r.date,status:r.inv,platformCommission:0,providerPayout:r.amount});
}
const server=await createServer({cacheDir:mkdtempSync(join(tmpdir(),'osa-history-cache-')),server:{watch:null,hmr:false,port:5267,strictPort:true,host:'127.0.0.1'},plugins:[{name:'history-emulator',enforce:'pre',transform(code,id){
 if(id.endsWith('/src/firebase.ts'))return code.replace('initializeApp(firebaseConfig)',"initializeApp({projectId:'demo-onestop-history',apiKey:'demo',appId:'demo'})").replace('getFirestore(app, firebaseConfig.firestoreDatabaseId)',"getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8282)").replace('getAuth(app);',"getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9292');")+"\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';export {signInWithEmailAndPassword};"
}}]});
await server.listen();
const browser=await chromium.launch({executablePath:'/usr/bin/chromium'});
const checks:any[]=[];
const record=(name:string,ok:boolean)=>{
 checks.push({name,ok});
 console.log(name,ok);
 writeFileSync('docs/commercial-launch-audit/27-history-results.json',JSON.stringify(checks,null,2)+'\n');
};
try{
for(const [uid,width] of [['alpha',1280],['alpha',390],['beta',430]] as const){
 const p=await browser.newPage({viewport:{width,height:870},serviceWorkers:'block'});
 await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 const profile='http://127.0.0.1:5267/?tab=crm-profile&lang=en';
 await p.goto('http://127.0.0.1:5267/?tab=home&lang=en');await p.waitForSelector('#hero-search-query');
 await p.evaluate(async({uid,password})=>{const m=await import('/src/firebase.ts' as string);await m.signInWithEmailAndPassword(m.auth,uid+'@example.test',password)},{uid,password});
 await p.waitForTimeout(1300);await p.goto(profile);
 for(const action of ['login','reload']){
 if(action==='reload')await p.reload();
 await p.getByText(rows.find(r=>r.uid===uid)!.title,{exact:true}).first().waitFor({timeout:25000});
 await p.waitForTimeout(450);
 const prefix=uid+' '+width+' '+action;
 for(const r of rows){
 const label=p.getByText(r.title,{exact:true});
 if(r.uid!==uid){record(prefix+' hidden '+r.title,await label.count()===0&&!(await p.locator('body').innerText()).includes('inv'+r.title));continue}
 const card=label.first().locator('../../..');
 const s=await card.innerText();
 record(prefix+' booking '+r.title,s.includes(r.date)&&s.includes('$'+r.amount)&&s.includes(r.status==='pending'?'Pending SLA Confirmation':r.status==='cancelled'?'Cancelled':r.status==='escrow'?'Paid':'Completed'));
 record(prefix+' invoice '+r.title,r.inv?s.toLowerCase().includes('invoice: '+(r.inv==='escrow'?'paid':r.inv)):!s.includes('Invoice:'));
 const receipt=card.getByRole('button',{name:'Receipt',exact:true});
 if(width===1280&&action==='login'){
 if(await receipt.count()){
 const [download]=await Promise.all([p.waitForEvent('download'),receipt.click()]);
 const raw=readFileSync(await download.path(),'utf8');
 record(prefix+' receipt '+r.title,r.inv==='paid'&&raw.includes('Booking ID: '+r.title)&&raw.includes('Total Charged: $'+r.amount));
 }else record(prefix+' receipt '+r.title,r.inv!=='paid');
 }
 }
 }
 await p.close();
}
}finally{await browser.close();await server.close()}
if(checks.some(c=>!c.ok))process.exitCode=1;
