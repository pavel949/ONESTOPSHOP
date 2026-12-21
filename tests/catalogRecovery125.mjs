import { mobileRun } from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import assert from 'node:assert/strict'
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585')
const app=initializeApp({projectId:'demo-onestop'})
try{
await getFirestore(app).doc('appMeta/seedState').set({seeded:true})
await mobileRun(async(p,base)=>{
 // Phuket has built-in resale listings even when Firestore is empty.
 const visit=async()=>p.goto(base+'/?tab=home&lang=ru&dest=chiang_mai',{waitUntil:'domcontentloaded'})
 await visit()
 await p.getByRole("status").filter({hasText:/Здесь пока нет опубликованных/}).first().waitFor()
 console.log('PASS empty region, real UI and empty emulator')
 const url='http://127.0.0.1:8585/**'
 await p.route(url,r=>r.abort())
 await visit()
 await p.getByRole("status").filter({hasText:/Данные о ценах и наличии временно недоступны/}).first().waitFor({timeout:45000})
 assert.equal(await p.getByRole("status").filter({hasText:/Здесь пока нет опубликованных/}).count(),0)
 console.log('PASS catalog connection failure distinct from empty region')
 await p.unroute(url)
 await p.getByRole('button',{name:'Повторить',exact:true}).first().click()
 await p.getByRole("status").filter({hasText:/Здесь пока нет опубликованных/}).first().waitFor({timeout:45000})
 console.log('PASS retry recovers empty state')
})
}finally{await deleteApp(app)}
