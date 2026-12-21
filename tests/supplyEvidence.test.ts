import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  collection, doc, deleteDoc, getDocFromServer, getDocsFromServer, serverTimestamp,
  setDoc, updateDoc, writeBatch, type Firestore,
} from 'firebase/firestore'
import { evidenceId, type EvidenceScope } from '../src/domain/supplyEvidence'
import { loadEvidence, recentEvidence, saveEvidence } from '../src/services/supplyEvidence'

test('source and permission evidence is admin only, versioned, listing-bound and retained across changes',async () => {
  const address = process.env.FIRESTORE_EMULATOR_HOST ?? ''
  assert.match(address,/^(localhost|127\.0\.0\.1):\d+$/)
  const env = await initializeTestEnvironment({projectId:'demo-onestop',firestore:{
    host:address.split(':')[0],port:Number(address.split(':')[1]),rules:readFileSync('firestore.rules','utf8'),
  }})
  try {
    const listingId='evidence'+Date.now(), editor='admin'+listingId, ownerId='supplier'+listingId
    const destinationId='phuket', source='serviceProviders'
    const member=(uid:string)=>env.authenticatedContext(uid,{email_verified:true,email:uid+'@example.test'}).firestore() as unknown as Firestore
    const admin=member(editor), supplier=member(ownerId), guest=env.unauthenticatedContext().firestore() as unknown as Firestore
    const listing=doc(admin,source,listingId)
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore()
      await setDoc(doc(db,'admins',editor),{uid:editor})
      await setDoc(doc(db,source,listingId),{id:listingId,ownerId,destinationId,approvalStatus:'approved',updatedAt:serverTimestamp()})
    })
    const scope:EvidenceScope={listingId,ownerId,destinationId,source,mode:'offer',partnerId:'',
      listingUpdatedAt:(await getDocFromServer(listing)).get('updatedAt')}
    const location='supplyEvidence/'+evidenceId(scope)
    const draft={sourceRef:'Terms A',verifiedOn:'2025-05-20',responsible:'Test manager',permission:'confirmed' as const,
      permissionRef:'Consent A',validUntil:'2025-06-01',reviewBy:'2025-05-30'}
    await saveEvidence(admin,editor,scope,draft,0)
    const saved = (await loadEvidence(admin,destinationId)).get(evidenceId(scope))!
    assert.equal(saved.rev,1)
    await assert.rejects(saveEvidence(admin,editor,scope,draft,1),/unchanged/)
    assert.equal(saved.editor,editor)
    assert.equal(saved.permissionRef,draft.permissionRef)
    assert.equal((await loadEvidence(admin,'bali')).has(evidenceId(scope)),false)
    assert.equal((await getDocFromServer(doc(guest,source,listingId))).get('permissionRef'),undefined)
    const history=location+'/history/'+saved.event
    for (const db of [guest,supplier]) {
      await assertFails(getDocFromServer(doc(db,location)))
      await assertFails(getDocsFromServer(collection(db,'supplyEvidence')))
      await assertFails(getDocFromServer(doc(db,history)))
      await assertFails(setDoc(doc(db,location),saved))
    }
    await assertFails(deleteDoc(doc(admin,location)))
    await assertFails(updateDoc(doc(admin,history),{sourceRef:'Other'}))
    await assertFails(deleteDoc(doc(admin,history)))
    const next={...saved,rev:2,event:'newEvent',updated:serverTimestamp()}
    await assertFails(setDoc(doc(admin,location),next))
    for(const patch of [{editor:ownerId},{ownerId:editor},{permissionRef:''},{partnerId:'other'},{mode:'rent'},{extra:'bad'}]){
      const batch=writeBatch(admin)
      const body={...next,...patch}
      batch.set(doc(admin,location),body)
      batch.set(doc(admin,location+'/history/'+body.event),body)
      await assertFails(batch.commit())
    }
    await saveEvidence(admin,editor,scope,{...draft,permission:'revoked',permissionRef:'Revoked B'},1)
    await assert.rejects(saveEvidence(admin,editor,scope,draft,1),/stale/)
    const records=await recentEvidence(admin,scope)
    assert.deepEqual(records.map(r=>r.permission),['revoked','confirmed'])
    assert.equal(records[1].permissionRef,'Consent A')
    await env.withSecurityRulesDisabled(async ctx=>{
      await updateDoc(doc(ctx.firestore(),source,listingId),{updatedAt:serverTimestamp()})
    })
    await assert.rejects(saveEvidence(admin,editor,scope,draft,2),/stale/)
  } finally {
    await env.cleanup()
  }
})
