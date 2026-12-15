/** Local preview only. Never run this against a real Firebase project. */
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {saveLifestyleArticle} from '../server/lifestyleCms';
import {lifestyleIssue} from '../src/data/lifestyleIssue';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585','Local emulator is required');
assert.equal(process.env.GCLOUD_PROJECT,'demo-onestop','Only demo-onestop is permitted');
const app=initializeApp({projectId:'demo-onestop'},'lifestyle-issue-seed'),db=getFirestore(app);
const author={uid:'lifestyle-preview-author',email:'author@example.test'},publisher={uid:'lifestyle-preview-publisher',email:'publisher@example.test'};
// Local-only admins cover both destinations without changing real delegated roles.
await db.doc('admins/'+author.uid).set({active:true});await db.doc('admins/'+publisher.uid).set({active:true});
for(const item of lifestyleIssue){
 const {id,destination,status,visitEvidence,...content}=item;
 const existing=await db.doc(`lifestyleBooks/${destination}/drafts/${id}`).get();
 if(existing.exists){console.log('SKIP existing',id);continue;}
 const draft=await saveLifestyleArticle(db,author,destination,id,{expectedRevision:0,action:'draft',content});
 const review=await saveLifestyleArticle(db,author,destination,id,{expectedRevision:draft.revision,action:'review',content});
 await saveLifestyleArticle(db,publisher,destination,id,{expectedRevision:review.revision,action:'publish',content});
 console.log('EMULATOR PREVIEW published',id);
}
await deleteApp(app);
