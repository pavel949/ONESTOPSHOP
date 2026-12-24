import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore,Timestamp} from 'firebase-admin/firestore';
import {validIssueContent,validAdContent,publicIssueProjection,saveLifestyleIssue,type IssueContent,type AdContent} from '../server/lifestyleIssues';
const issue:IssueContent={locale:'ru',slug:'weekly-guide',title:'Тестовый выпуск',summary:'Только тестовые данные',articleIds:['a','b'],pinnedIds:['b'],notificationMode:'test'};
const ad:AdContent={locale:'ru',title:'Тест рекламы',label:'Реклама',startsAt:'2026-12-01',endsAt:'2026-12-31',impressionLimit:100,creativeUrl:'https://firebasestorage.googleapis.com/test.jpg',targetUrl:'https://example.org/'};
test('issue validation rejects duplicate, unlisted pins and unsupported delivery modes',()=>{
 assert.ok(validIssueContent(issue));for(const c of [null,[],{...issue,articleIds:[]},{...issue,articleIds:['a','a']},{...issue,pinnedIds:['foreign']},{...issue,notificationMode:'send'},{...issue,title:'<script>'},{...issue,privateNotes:'hidden'}])assert.equal(validIssueContent(c),false);
});
test('advertising has explicit labels, trusted creatives, dates and bounded limits',()=>{
 assert.ok(validAdContent(ad));for(const c of [{...ad,label:'Partner'},{...ad,creativeUrl:'https://untrusted.example/x'},{...ad,startsAt:'2026-99-99'},{...ad,endsAt:'2026-11-01'},{...ad,impressionLimit:0},{...ad,impressionLimit:1000001},{...ad,targetUrl:'javascript:alert(1)'}])assert.equal(validAdContent(c),false);
 assert.ok(validAdContent({...ad,creativeUrl:'',targetUrl:''},false));assert.equal(validAdContent({...ad,creativeUrl:'',targetUrl:''}),false);
});
test('public issue projection excludes actors and notification test mode',()=>{
 assert.equal(publicIssueProjection('i',{status:'draft',content:issue}),null);
 const p=publicIssueProjection('i',{destination:'phuket',status:'published',content:issue,revision:3,lastEditor:'private-actor',audit:'private',updatedAt:1,publishedAt:1})!;
 assert.equal('lastEditor' in p,false);assert.equal('audit' in p,false);assert.equal('notificationMode' in p.content,false);assert.deepEqual(p.content.pinnedIds,['b']);
});
test('emulator: ordered issue workflow, independent publisher, conflicts, island and locale isolation, ads review', {skip:!process.env.FIRESTORE_EMULATOR_HOST},async()=>{
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST);const app=initializeApp({projectId:'demo-onestop'},'issues-'+randomUUID()),db=getFirestore(app),prefix='issues-test-'+randomUUID();
 const author={uid:prefix+'-author',email:prefix+'-author@example.test'},publisher={uid:prefix+'-publisher',email:prefix+'-publisher@example.test'},a=prefix+'-a',b=prefix+'-b',en=prefix+'-en',id=prefix+'-issue',adId=prefix+'-ad';
 const paths=['editorGrants/'+author.uid,'editorGrants/'+publisher.uid,'lifestyleBooks/phuket/published/'+a,'lifestyleBooks/phuket/published/'+b,'lifestyleBooks/phuket/published/'+en,'lifestyleBooks/phuket/issues/'+id,'lifestyleBooks/phuket/publishedIssues/'+id,'lifestyleBooks/phuket/issueSlugs/ru-'+prefix,'lifestyleBooks/phuket/ads/'+adId];
 const content={locale:'ru',slug:'article',title:'Тест',summary:'Тест',body:'Тестовый текст',topic:'places',audience:[],kind:'guide',area:'',author:'Test',checkedAt:'2026-12-01',sources:[{title:'Source',url:'https://example.org'}],media:[],relatedCategories:[]};
 try{
  for(const actor of [author,publisher])await db.doc('editorGrants/'+actor.uid).set({email:actor.email,role:actor===author?'author':'publisher',expiresAt:Timestamp.fromMillis(Date.now()+60000)});
  for(const [articleId,locale] of [[a,'ru'],[b,'ru'],[en,'en']])await db.doc('lifestyleBooks/phuket/published/'+articleId).set({destination:'phuket',status:'published',content:{...content,locale},revision:1});
  const c={...issue,slug:prefix,articleIds:[a,b],pinnedIds:[b]};let r=await saveLifestyleIssue(db,author,'phuket',id,{expectedRevision:0,action:'draft',content:c});assert.equal(r.revision,1);
  await assert.rejects(saveLifestyleIssue(db,author,'phuket',id,{expectedRevision:0,action:'draft',content:c}),{status:409});
  r=await saveLifestyleIssue(db,author,'phuket',id,{expectedRevision:1,action:'review',content:c});assert.equal(r.status,'review');
  await assert.rejects(saveLifestyleIssue(db,author,'phuket',id,{expectedRevision:2,action:'publish',content:c}),{status:403});
  r=await saveLifestyleIssue(db,publisher,'phuket',id,{expectedRevision:2,action:'publish',content:c});assert.equal(r.status,'published');
  const live=publicIssueProjection(id,(await db.doc('lifestyleBooks/phuket/publishedIssues/'+id).get()).data());assert.deepEqual(live!.content.articleIds,[a,b]);assert.deepEqual(live!.content.pinnedIds,[b]);
  await assert.rejects(saveLifestyleIssue(db,publisher,'phuket',id,{expectedRevision:3,action:'draft',content:{...c,articleIds:[en],pinnedIds:[]}}),{status:409});
  await assert.rejects(saveLifestyleIssue(db,author,'bali',id,{expectedRevision:0,action:'draft',content:c}),{status:403});
  await saveLifestyleIssue(db,publisher,'phuket',id,{expectedRevision:3,action:'review',content:c});await assert.rejects(saveLifestyleIssue(db,publisher,'phuket',id,{expectedRevision:4,action:'publish',content:c}),{status:409});
  await saveLifestyleIssue(db,publisher,'phuket',id,{expectedRevision:4,action:'archive',content:c});assert.equal((await db.doc('lifestyleBooks/phuket/publishedIssues/'+id).get()).exists,false);assert.equal((await db.collection('lifestyleBooks/phuket/issues/'+id+'/events').get()).size,5);
  await saveLifestyleIssue(db,author,'phuket',adId,{expectedRevision:0,action:'review',content:ad},'ad');await assert.rejects(saveLifestyleIssue(db,author,'phuket',adId,{expectedRevision:1,action:'approve',content:ad},'ad'),{status:403});
  r=await saveLifestyleIssue(db,publisher,'phuket',adId,{expectedRevision:1,action:'approve',content:ad},'ad');assert.equal(r.status,'approved');r=await saveLifestyleIssue(db,publisher,'phuket',adId,{expectedRevision:2,action:'pause',content:ad},'ad');assert.equal(r.status,'paused');
  const boss={uid:prefix+'-admin',email:prefix+'-admin@example.test'},solo=prefix+'-solo';paths.push('admins/'+boss.uid,'lifestyleBooks/phuket/issues/'+solo,'lifestyleBooks/phuket/publishedIssues/'+solo,'lifestyleBooks/phuket/issueSlugs/ru-'+solo,'lifestyleBooks/phuket/ads/'+solo);
  await db.doc('admins/'+boss.uid).set({active:true});
  r=await saveLifestyleIssue(db,boss,'phuket',solo,{expectedRevision:0,action:'publish',content:{...c,slug:solo}});assert.equal(r.status,'published');
  r=await saveLifestyleIssue(db,boss,'phuket',solo,{expectedRevision:0,action:'approve',content:ad},'ad');assert.equal(r.status,'approved');
  await db.doc('editorGrants/'+publisher.uid).delete();await assert.rejects(saveLifestyleIssue(db,publisher,'phuket',adId,{expectedRevision:3,action:'archive',content:ad},'ad'),{status:403});
 }finally{for(const path of paths)await db.recursiveDelete(db.doc(path));await deleteApp(app);}
});
