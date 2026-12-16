import {test} from 'node:test'
import assert from 'node:assert/strict'
import {getApp,deleteApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import type {Request} from 'express'
import {initLedger, requireUser} from '../server/ledger'

test('protected routes reject a previously accepted token after account disablement', async () => {
 const host=process.env.FIREBASE_AUTH_EMULATOR_HOST
 assert.match(host??'',/^127\.0\.0\.1:\d+$/)
 assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/)
 const project=process.env.GCLOUD_PROJECT
 assert.match(project??'',/^demo-/)
 process.env.LEDGER_PROJECT_ID=project
 assert.equal(initLedger(),true)
 const app=getApp('ledger')
 try {
   const auth=getAuth(app)
   const email='session-'+Date.now()+'@example.invalid'
   const password=crypto.randomUUID()
   const account=await auth.createUser({email,password,emailVerified:true})
   const res=await fetch('http://'+host+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',{
     method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})
   })
   assert.ok(res.ok)
   const {idToken}=await res.json()
   const req={headers:{authorization:'Bearer '+idToken}} as Request
   assert.equal((await requireUser(req))?.uid,account.uid)
   await auth.updateUser(account.uid,{disabled:true})
   assert.equal(await requireUser(req),null)
   await auth.deleteUser(account.uid)
   assert.equal(await requireUser(req),null)
 }finally{await deleteApp(app)}
})
