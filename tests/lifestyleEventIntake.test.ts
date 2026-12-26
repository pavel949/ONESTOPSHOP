import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {eventCandidate,importEventDraft,validEventSource} from '../server/lifestyleEventIntake';
import {saveLifestyleArticle,listLifestyleStories} from '../server/lifestyleCms';
import {validLifestyleContent} from '../server/lifestyleContent';
const source={id:'organizer',data:{name:'Test organiser',url:'https://example.test/events',permission:'Fixture only',enabled:true}};
const fixture={locale:'en',title:'Test children’s workshop',summary:'Fixture, not a real public event',venue:'Test hall',area:'Bang Tao',startsAt:'2099-12-26T10:00:00+07:00',endsAt:'2099-12-26T12:00:00+07:00',url:'https://example.test/events/workshop',tags:['family','free','event:workshop'],externalId:'workshop-1',coordinates:{lat:8,lng:98}};
test('approved source, dates, cross-source duplicate identity, recurring occurrences and draft-only content',()=>{
  assert.ok(validEventSource(source.data));
  const candidate=eventCandidate('phuket',fixture,source);
  assert.equal(candidate.content.checkedAt,'');
  assert.equal(validLifestyleContent(candidate.content),false);
  assert.equal(candidate.id,eventCandidate('phuket',{...fixture,title:fixture.title.toUpperCase(),url:'https://other.example/event'}).id);
  assert.notEqual(candidate.id,eventCandidate('phuket',{...fixture,startsAt:'2099-12-27T10:00:00+07:00',endsAt:'2099-12-27T12:00:00+07:00'},source).id);
  assert.equal(candidate.content.storyId,eventCandidate('phuket',{...fixture,title:'Детский мастер-класс',locale:'ru'},source).content.storyId);
  for(const bad of [{url:'https://other.example/event'},{url:'javascript:alert(1)'},{startsAt:'2099-02-30'},{endsAt:'2020-01-01'},{tags:['invented']},{coordinates:{lat:190,lng:98}},{media:[]},{title:'<script>'}]){
    assert.throws(()=>eventCandidate('phuket',{...fixture,...bad},source),{status:400});
  }
  assert.throws(()=>eventCandidate('phuket',fixture,{...source,data:{...source.data,enabled:false}}),{status:400});
});
test('emulator: concurrent import creates one draft; review/publication and combined filters use the original CMS',
  {skip:!process.env.FIRESTORE_EMULATOR_HOST},async t=>{
    assert.match(process.env.FIRESTORE_EMULATOR_HOST!,/^127\.0\.0\.1:\d+$/);
    const key=crypto.randomUUID(),app=initializeApp({projectId:'demo-onestop'},key),db=getFirestore(app);
    const actor={uid:key,email:key+'@example.test'};
    const entry=eventCandidate('phuket',{...fixture,title:'Workshop '+key},source);
    const ref=db.doc('lifestyleBooks/phuket/drafts/'+entry.id);
    t.after(async()=>{
      await db.recursiveDelete(ref);
      await db.doc('lifestyleBooks/phuket/published/'+entry.id).delete();
      await db.doc('lifestyleBooks/phuket/slugs/en-'+entry.id).delete();
      await db.doc('admins/'+key).delete();await deleteApp(app);
    });
    await db.doc('admins/'+key).set({active:true});
    const results=await Promise.all([importEventDraft(db,actor,'phuket',entry),importEventDraft(db,actor,'phuket',entry)]);
    assert.deepEqual(results.map(r=>r.status).sort(),['created','existing']);
    const query={lang:'en',section:'events',eventDate:'2099-12-26',family:'1',free:'1',eventCategory:'event:workshop',q:key};
    assert.equal((await listLifestyleStories(db,'phuket',query)).articles.length,0);
    await assert.rejects(saveLifestyleArticle(db,actor,'phuket',entry.id,{expectedRevision:1,action:'publish',content:entry.content}),{status:400});
    const checkedAt=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
    await saveLifestyleArticle(db,actor,'phuket',entry.id,{expectedRevision:1,action:'publish',content:{...entry.content,checkedAt}});
    const result=await listLifestyleStories(db,'phuket',query);
    assert.equal(result.articles.length,1);assert.equal(result.articles[0].id,entry.id);
    assert.equal((await listLifestyleStories(db,'phuket',{...query,eventDate:'2099-12-27'})).articles.length,0);
    assert.equal((await importEventDraft(db,actor,'phuket',entry)).status,'existing');
    assert.equal((await ref.get()).get('revision'),2);
});
