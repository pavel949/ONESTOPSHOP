import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validLifestyleContent, publicLifestyleArticle, lifestyleRole } from '../server/lifestyleCms';

const content = {
  locale:'ru',slug:'old-town-walk',title:'Старый город',summary:'Как подготовить прогулку',body:'Проверьте маршрут и погоду перед выходом.',
  topic:'places',audience:['visitor'],kind:'guide',area:'Phuket Town',author:'Редакция',checkedAt:'2026-12-15',
  sources:[{title:'Туристическое управление',url:'https://www.tourismthailand.org/'}],media:[],relatedCategories:[],
};
test('editorial content accepts factual text and rejects unsafe or incomplete media',()=>{
  assert.equal(validLifestyleContent(content),true);
  for (const value of [null,[],{...content,slug:undefined},{...content,checkedAt:'2026-99-99'},
    {...content,body:'<script>alert(1)</script>'},{...content,sources:[{title:'x',url:'javascript:alert(1)'}]},
    {...content,media:[{kind:'image',url:'https://example.com/a.jpg',alt:'',license:'unknown'}]},
    {...content,media:[{kind:'video',url:'https://youtube.com/watch?v=a',alt:'Video',license:'Embed'}]},
    {...content,kind:'review'},{...content,kind:'event'}, {...content,privateNotes:'must not leak'}]) {
    assert.equal(validLifestyleContent(value),false);
  }
});
test('public projection cannot leak private history and rejects drafts',()=>{
  assert.equal(publicLifestyleArticle('a',{status:'draft',content}),null);
  const result=publicLifestyleArticle('a',{destination:'phuket',status:'published',content,revision:3,lastEditor:'private-uid',privateNotes:'secret',updatedAt:1,publishedAt:1});
  assert.ok(result);
  assert.equal('lastEditor' in result,false);
  assert.equal('privateNotes' in result,false);
  const review=publicLifestyleArticle('r',{status:'published',content:{...content,kind:'review',visitEvidence:'Internal visit log'}});
  assert.ok(review);
  assert.equal('visitEvidence' in review,false);
});
test('existing grants stay verified-email matched, expiring and Phuket-only; inactive admins cannot use email fallback',async()=>{
  const docs:Record<string,any>={'editorGrants/a':{email:'a@example.test',role:'author',expiresAt:{toMillis:()=>Date.now()+60000}}};
  const db={doc:(path:string)=>({get:async()=>({exists:!!docs[path],data:()=>docs[path],get:(key:string)=>docs[path]?.[key]})})} as any;
  assert.equal(await lifestyleRole(db,{uid:'a',email:'a@example.test'},'phuket'),'author');
  assert.equal(await lifestyleRole(db,{uid:'a',email:'a@example.test'},'bali'),null);
  assert.equal(await lifestyleRole(db,{uid:'a',email:'wrong@example.test'},'phuket'),null);
  docs['editorGrants/a'].expiresAt={toMillis:()=>0};
  assert.equal(await lifestyleRole(db,{uid:'a',email:'a@example.test'},'phuket'),null);
  docs['admins/a']={active:false};
  assert.equal(await lifestyleRole(db,{uid:'a',email:'pavel@ignatevestate.com'},'bali'),null);
});

test('uploaded media stays private and videos accept only YouTube URLs with a transcript',()=>{
 const video={kind:'video',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',alt:'Video',license:'Embedding permission reviewed',transcript:'Text version'};
 assert.equal(validLifestyleContent({...content,media:[video]}),true);
 for(const url of ['https://example.test/video.mp4','https://vimeo.com/123','https://youtube.com/not-watch?v=dQw4w9WgXcQ'])assert.equal(validLifestyleContent({...content,media:[{...video,url}]}),false);
 const assetId='12345678-1234-1234-1234-123456789012';
 const media={kind:'image',assetId,url:'/api/editorial/lifestyle/phuket/media/'+assetId+'/download',alt:'Synthetic photo',license:'Synthetic fixture rights'};
 assert.equal(validLifestyleContent({...content,media:[media]}),true);
 assert.equal(validLifestyleContent({...content,media:[{...media,url:'https://example.test/photo.png'}]}),false);
 assert.equal(publicLifestyleArticle('private',{destination:'phuket',status:'published',content:{...content,media:[media]}}),null,'forged published documents must not expose quarantine metadata');
});

import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { saveLifestyleArticle, findLifestyleStory, listLifestyleStories } from '../server/lifestyleCms';
import { listPublishedIssues } from '../server/lifestyleIssues';

test('scheduled editions use exact instants and keep past-event pages out of current lists',()=>{
  const now=Date.parse('2026-12-16T17:00:00Z');
  const project=(fields:Record<string,unknown>,archive=false,dest='phuket')=>
    publicLifestyleArticle('a',{status:'published',destination:dest,content:{...content,...fields}},now,archive);
  assert.equal(project({publishAt:'2026-12-17T00:01+07:00'}),null);
  assert.ok(project({publishAt:'2026-12-17T00:00:00+07:00'}));
  assert.equal(project({expiresAt:'2026-12-17T00:00:00+07:00'},true),null);
  assert.equal(project({topic:'safety',nextReviewAt:'2026-12-17'}),null);
  assert.equal(project({tags:['Визы'],nextReviewAt:'2026-12-17'},true),null);
  assert.ok(project({topic:'food',nextReviewAt:'2026-12-17'}));
  const old={kind:'event',event:{startsAt:'2026-12-15',endsAt:'2026-12-16'}};
  assert.equal(project(old),null);
  assert.equal(project(old,true)?.eventPast,true);
  assert.ok(project({kind:'event',event:{startsAt:'2026-12-16T15:00:00Z',endsAt:'2026-12-17T00:01:00+07:00'}}));
  for (const bad of [{publishAt:'2026-12-17T00:00'},{expiresAt:'2026-02-30T19:01Z'},
    {publishAt:'2026-12-20T12:00Z',expiresAt:'2026-12-19T12:01Z'},{mapUrl:'javascript:alert(1)'},{kind:'video'},
    {event:{startsAt:'2026-12-17T00:01:00+07:00',endsAt:'2026-12-17T00:30:00+08:00'}}])
    assert.equal(validLifestyleContent({...content,...bad}),false);
});

test('emulator: incomplete drafts, independent review, localized slugs, updates, expiry and stable page boundaries',
  {skip:!process.env.FIRESTORE_EMULATOR_HOST},async t=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST!,/^127\.0\.0\.1:\d+$/);
  const prefix='cms-'+randomUUID();
  const app=initializeApp({projectId:'demo-onestop'},prefix);
  const db=getFirestore(app);
  const root='lifestyleBooks/phuket/';
  const author={uid:prefix+'-a',email:'author@example.test'},other={uid:prefix+'-p',email:'editor@example.test'};
  const grants=[author,other].map(actor=>db.doc('editorGrants/'+actor.uid));
  const ids=[prefix,prefix+'-en',prefix+'-next'];
  const batchIds=Array.from({length:209},(_,i)=>prefix+'-'+String(i).padStart(3,'0'));
  t.after(async()=>{
    const b=db.batch();
    b.delete(db.doc(root+'publishedIssues/'+prefix));
    for(const ref of grants) b.delete(ref);
    for(const id of [...batchIds,...ids]) b.delete(db.doc(root+'published/'+id));
    for(const id of ids) {
      await db.recursiveDelete(db.doc(root+'drafts/'+id));
      for (const lang of ['en','ru']) b.delete(db.doc(root+'slugs/'+lang+'-'+id));
    }
    await b.commit();
    await deleteApp(app);
  });
  await Promise.all(grants.map((g,i)=>g.set({role:i?'publisher':'author',email:i?other.email:author.email,
    expiresAt:Timestamp.fromMillis(Date.now()+600000)})));
  const save=(actor:typeof author,expectedRevision:number,action:string,article:unknown,id=prefix)=>
    saveLifestyleArticle(db,actor,'phuket',id,{expectedRevision,action,content:article});
  const find=(lang='ru',slug=prefix)=>findLifestyleStory(db,'phuket',lang,slug);
  const draft=await save(author,0,'draft',{title:'Working',slug:'not yet / a slug',sources:[{title:'',url:''}]});
  assert.equal(draft.status,'draft');
  assert.equal(draft.isLastEditor,true);
  assert.equal(await find(),null);
  await assert.rejects(save(author,1,'review',{title:'Working'}),{status:400});
  await assert.rejects(save(author,1,'draft',{title:'Working',sources:[{title:'Unsafe',url:'javascript:void(0)'}]}),{status:400});
  const ru={...content,checkedAt:'2020-01-01',slug:prefix,topic:prefix,storyId:prefix,
    question:'Private question',owner:'Owner',checkedBy:'Verifier'};
  await save(author,1,'review',ru);
  await assert.rejects(save(author,2,'publish',ru),{status:403});
  const note={...ru,reviewNote:'Check currency'};
  await assert.rejects(save(other,2,'changes',{...note,title:'Changed'}),{status:409});
  const returned=await save(other,2,'changes',note);
  assert.equal(returned.status,'draft');
  assert.equal(returned.isLastEditor,false);
  await save(author,3,'review',note);
  await assert.rejects(save(other,4,'publish',{...note,body:'Changed'}),{status:409});
  await save(other,4,'publish',note);
  const first=await find();
  assert.ok(first);
  for(const key of ['owner','checkedBy','reviewNote','question','isLastEditor']) assert.ok(!(key in first.article));
  assert.deepEqual(first.alternates,{ru:prefix});
  // An administrator writes, edits and publishes alone, straight from an unsaved form.
  const boss={uid:prefix+'-admin',email:prefix+'-admin@example.test'}, soloId=prefix+'-solo';
  await db.doc('admins/'+boss.uid).set({active:true});
  try {
    const solo={...ru,slug:soloId,storyId:soloId,title:'Solo'};
    await assert.rejects(save(boss,0,'publish',{...solo,sources:[]},soloId),{status:400});
    assert.equal((await save(boss,0,'publish',solo,soloId)).status,'published');
    await save(boss,1,'draft',{...solo,title:'Solo edited'},soloId);
    assert.equal((await find('ru',soloId))?.article.title,'Solo');
    await save(boss,2,'publish',{...solo,title:'Solo edited'},soloId);
    assert.equal((await find('ru',soloId))?.article.title,'Solo edited');
    await assert.rejects(save(boss,2,'publish',solo,soloId),{status:409});
    assert.equal((await db.collection('lifestyleBooks/phuket/drafts/'+soloId+'/events').get()).size,3);
    await db.doc('admins/'+boss.uid).set({active:false});
    await assert.rejects(save(boss,3,'publish',solo,soloId),{status:403});
  } finally {
    for(const path of ['admins/'+boss.uid,'lifestyleBooks/phuket/drafts/'+soloId,'lifestyleBooks/phuket/published/'+soloId,'lifestyleBooks/phuket/slugs/ru-'+soloId])
      await db.recursiveDelete(db.doc(path));
  }
  const en={...ru,locale:'en',slug:ids[1],title:'English linked copy'};
  await save(other,0,'review',en,ids[1]);
  await assert.rejects(save(other,1,'publish',en,ids[1]),{status:409});
  await save(author,1,'review',en,ids[1]);
  await save(other,2,'publish',en,ids[1]);
  assert.deepEqual((await find())?.alternates,{ru:prefix,en:ids[1]});
  assert.equal((await find('en',ids[1]))?.article.title,en.title);
  assert.equal(await find('ru',ids[1]),null);
  const revision={...ru,correction:'Correction to the route'};
  await save(author,5,'review',revision);
  assert.equal((await find())?.article.correction,undefined);
  await save(other,6,'publish',revision);
  assert.equal((await find())?.article.correction,revision.correction);
  assert.equal((await find())?.article.publishedAt,first.article.publishedAt);
  const later={...ru,storyId:'',slug:ids[2],publishAt:new Date(Date.now()+3600000).toISOString()};
  await save(author,0,'review',later,ids[2]);
  await save(other,1,'publish',later,ids[2]);
  assert.equal(await find('ru',ids[2]),null);
  const batch=db.batch();
  const stamp=Timestamp.now();
  for (const id of batchIds) batch.set(db.doc(root+'published/'+id),{
    status:'published',destination:'phuket',revision:1,publishedAt:stamp,updatedAt:stamp,
    content:{...ru,slug:id,storyId:'',tags:['Kayak']}
  });
  await batch.commit();
  const list=(params={})=>listLifestyleStories(db,'phuket',{topic:prefix,...params});
  assert.equal((await list({lang:'en',limit:1})).articles[0]?.id,ids[1]);
  assert.equal((await find())?.article.id,prefix);
  const page1=await list({lang:'ru',q:'kayak'});
  assert.equal(page1.articles.length,200);
  assert.ok(page1.nextCursor);
  const page2=await list({lang:'ru',q:'kayak',cursor:page1.nextCursor});
  assert.equal(page2.nextCursor,null);
  assert.deepEqual([...page1.articles,...page2.articles].map(a=>a.id),[...batchIds].reverse());
  await assert.rejects(list({cursor:'invalid'}),{status:400});
  // This is the oldest article behind more than 200 unrelated newer documents.
  // The editorial topic is 'family' but the reader's public section is 'living'.
  await db.doc(root+'published/'+batchIds[0]).update({
    'content.topic':'family', 'content.area':'Банг Тао', 'content.audience':[prefix],
  });
  const request={lang:'ru',limit:50,section:'living',area:'Bangtao',kind:'guide',when:'family',q:'Bang Tao',audience:prefix};
  const regional=await listLifestyleStories(db,'phuket',request);
  assert.deepEqual(regional.articles.map(a=>a.id),[batchIds[0]]);
  assert.equal(regional.nextCursor,null);
  for (const filter of [{topic:'living'},{area:'Kamala'},{kind:'review'},{when:'free'},{section:'food'}]) {
    assert.deepEqual((await listLifestyleStories(db,'phuket',{...request,...filter})).articles,[]);
  }
  const issue=db.doc(root+'publishedIssues/'+prefix);
  await issue.set({destination:'phuket',status:'published',publishedAt:stamp,revision:1,
    content:{locale:'ru',slug:prefix,title:'Edition',summary:'On site only',articleIds:[batchIds[0],prefix],pinnedIds:[prefix]}});
  const issueLinks=async()=> (await listPublishedIssues(db,'phuket')).find(i=>i.id===prefix)?.stories;
  const links=await issueLinks();
  assert.deepEqual(links?.map(s=>s?.id),[batchIds[0],prefix]);
  assert.deepEqual(links?.[1],{locale:'ru',id:prefix,slug:prefix,title:ru.title});
  await save(other,7,'archive',revision);
  assert.equal(await issueLinks(),undefined);
  assert.equal(await find(),null);
  assert.deepEqual((await find('en',ids[1]))?.alternates,{en:ids[1]});
});
