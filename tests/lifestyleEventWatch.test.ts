import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {parseRegistry,parseEventSnapshot,registerEventSources,observeEventSnapshot,reviewEventObservation,listEventWatch,syncDailyEventSources} from '../server/lifestyleEventWatch';
import {saveLifestyleArticle} from '../server/lifestyleCms';
import type {EventSource} from '../server/lifestyleEventIntake';
const today=Date.parse('2026-12-26T10:00:00+07:00');
const fixture={locale:'en',title:'Test workshop',summary:'Synthetic event only',venue:'Test hall',area:'Bang Tao',startsAt:'2099-12-26T10:00:00+07:00',endsAt:'2099-12-26T12:00:00+07:00',url:'https://example.test/events/workshop',tags:['family','free','event:workshop'],externalId:'workshop-1'};
const data:EventSource={name:'Fixture',url:'https://example.test/events',permission:'Test fixture',enabled:true,feedUrl:'https://drive.google.com/file/d/fixture_feed_123/view',schedule:'daily'};
const source={id:'fixture',data};
test('actual official source registry and first editorial packet validate without publication',()=>{
  const sources=parseRegistry(JSON.parse(readFileSync('ops/events/phuket-sources.json','utf8')));
  assert.equal(sources.length,16);assert.ok(sources.every(s=>!s.feedUrl&&!s.schedule&&s.enabled));
  const batches=JSON.parse(readFileSync('ops/events/phuket-initial-2026-12-26.json','utf8'));
  let items=0;
  for(const batch of batches){
    const {id,...data}=sources.find(s=>s.id===batch.sourceId)!;
    const validated=parseEventSnapshot('phuket',{id,data},batch.events,today);
    assert.ok(validated.items.every(i=>i.candidate?.content.checkedAt===''));
    items+=validated.items.length;
  }
  assert.equal(items,20);
});
test('snapshot rejects invalid origin, duplicate occurrence IDs and invented status, skips expired',()=>{
  assert.throws(()=>parseEventSnapshot('phuket',source,[fixture,{...fixture,startsAt:'2099-12-25T10:00:00+07:00'}],today));
  assert.throws(()=>parseEventSnapshot('phuket',source,[{...fixture,url:'https://other.test/event'}],today));
  assert.throws(()=>parseEventSnapshot('phuket',source,[{...fixture,sourceStatus:'unknown'}],today));
  assert.throws(()=>parseEventSnapshot('phuket',source,[{locale:'en',url:fixture.url,sourceStatus:'cancelled'}],today));
  const parsed=parseEventSnapshot('phuket',source,[{...fixture,startsAt:'2026-12-25',endsAt:'2026-12-25'}],today);
  assert.equal(parsed.expired,1);assert.equal(parsed.items.length,0);
});
test('emulator: daily source registration, immutable drafts and publications, changed and cancelled events, review and one run per day',
  {skip:!process.env.FIRESTORE_EMULATOR_HOST},async t=>{
    assert.match(process.env.FIRESTORE_EMULATOR_HOST!,/^127\.0\.0\.1:\d+$/);
    const key=crypto.randomUUID(),app=initializeApp({projectId:'demo-onestop'},key),db=getFirestore(app);
    const actor={uid:key,email:key+'@example.test'};
    const src={id:key,data:{...data,name:'Synthetic '+key}};
    const row={...fixture,title:'Test workshop '+key,externalId:key};
    const first=parseEventSnapshot('phuket',src,[row],today).items[0];
    const id=first.candidate!.id,ref=db.doc('lifestyleBooks/phuket/drafts/'+id),obs=db.doc('lifestyleBooks/phuket/eventObservations/'+first.key);
    t.after(async()=>{
      await db.recursiveDelete(ref);
      for(const path of ['published/'+id,'slugs/en-'+id,'eventSources/'+key,'eventObservations/'+first.key,'eventSourceRuns/'+key])await db.doc('lifestyleBooks/phuket/'+path).delete();
      await db.doc('admins/'+key).delete();await deleteApp(app);
    });
    await db.doc('admins/'+key).set({active:true});
    await assert.rejects(registerEventSources(db,{uid:'non-admin'},'phuket',[{id:key,...src.data}]),{status:403});
    assert.deepEqual(await registerEventSources(db,actor,'phuket',[{id:key,...src.data}]),{created:1,existing:0});
    assert.deepEqual(await registerEventSources(db,actor,'phuket',[{id:key,...src.data,name:'Do not overwrite'}]),{created:0,existing:1});
    const feed=async()=>({kind:'drive' as const,contentType:'application/json',body:Buffer.from(JSON.stringify([row]))});
    const run=await syncDailyEventSources(db,actor,'phuket',feed,today);
    assert.equal(run.results.find(r=>r.id===key)?.status,'success');
    const second=await syncDailyEventSources(db,actor,'phuket',feed,today+1000);
    assert.equal(second.results.find(r=>r.id===key)?.status,'skipped');
    assert.equal((await ref.get()).get('revision'),1);
    const content=(await ref.get()).get('content');
    assert.equal(content.checkedAt,'');
    assert.equal((await db.doc('lifestyleBooks/phuket/published/'+id).get()).exists,false);
    const checkedAt=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
    await saveLifestyleArticle(db,actor,'phuket',id,{expectedRevision:1,action:'publish',content:{...content,checkedAt}});
    const change={...row,startsAt:'2099-12-27T10:00:00+07:00',endsAt:'2099-12-27T12:00:00+07:00',cost:'500 THB'};
    const observation=await observeEventSnapshot(db,actor,'phuket',src,[change],today+86400000);
    assert.equal(observation.changed,1);assert.equal(observation.alerts,1);assert.equal(observation.created,0);
    assert.equal((await ref.get()).get('revision'),2);
    assert.equal((await db.doc('lifestyleBooks/phuket/published/'+id).get()).get('content.event.startsAt'),row.startsAt);
    const watch=await listEventWatch(db,'phuket',today+86400000);
    assert.ok(watch.alerts.some(x=>x.id===first.key&&x.articleId===id));
    await assert.rejects(reviewEventObservation(db,actor,'phuket',first.key,{digest:'stale',note:'Checked'}),{status:409});
    await reviewEventObservation(db,actor,'phuket',first.key,{digest:(await obs.get()).get('digest'),note:'Reviewed source, article unchanged in fixture'});
    const unchanged=await observeEventSnapshot(db,actor,'phuket',src,[change],today+86400000+1000);
    assert.equal(unchanged.alerts,0);assert.equal((await obs.get()).get('review'),false);assert.ok((await obs.get()).get('reviewNote'));
    const cancel=await observeEventSnapshot(db,actor,'phuket',src,[{locale:row.locale,externalId:key,url:row.url,sourceStatus:'cancelled'}],today+2*86400000);
    assert.equal(cancel.alerts,1);assert.equal((await obs.get()).get('reason'),'cancelled');
    // Explicit cancel is an editorial alert, not an automated publication mutation.
    assert.equal((await db.doc('lifestyleBooks/phuket/published/'+id).get()).exists,true);
    const stale=await listEventWatch(db,'phuket',today+5*86400000);
    assert.ok(stale.stale.some(x=>x.id===first.key));
  });

test('emulator: the initial official packet creates drafts only, and is repeatable',
  {skip:!process.env.FIRESTORE_EMULATOR_HOST},async t=>{
    assert.match(process.env.FIRESTORE_EMULATOR_HOST!,/^127\.0\.0\.1:\d+$/);
    const key=crypto.randomUUID(),app=initializeApp({projectId:'demo-onestop'},key),db=getFirestore(app);
    const actor={uid:key},registry=parseRegistry(JSON.parse(readFileSync('ops/events/phuket-sources.json','utf8')));
    const batches=JSON.parse(readFileSync('ops/events/phuket-initial-2026-12-26.json','utf8'));
    const cleanup:string[]=[];
    t.after(async()=>{
      for(const path of cleanup.reverse())await db.recursiveDelete(db.doc(path));
      await db.doc('admins/'+key).delete();await deleteApp(app);
    });
    await db.doc('admins/'+key).set({active:true});
    const sources=registry.map(s=>({...s,id:key+'-'+s.id}));
    for(const src of sources)cleanup.push('lifestyleBooks/phuket/eventSources/'+src.id);
    assert.deepEqual(await registerEventSources(db,actor,'phuket',sources),{created:16,existing:0});
    let created=0;
    for(const batch of batches){
      const {id,...data}=sources.find(s=>s.id===key+'-'+batch.sourceId)!;
      const src={id,data};
      // Namespaced test venue retains source facts and avoids conflicts with other tests.
      const rows=batch.events.map((r:any)=>({...r,venue:r.venue+' '+key}));
      for(const row of parseEventSnapshot('phuket',src,rows,today).items){
        const articleId=row.candidate!.id;
        cleanup.push('lifestyleBooks/phuket/drafts/'+articleId,'lifestyleBooks/phuket/eventObservations/'+row.key);
        assert.equal((await db.doc('lifestyleBooks/phuket/published/'+articleId).get()).exists,false);
      }
      const report=await observeEventSnapshot(db,actor,'phuket',src,rows,today);
      created+=report.created;
      const again=await observeEventSnapshot(db,actor,'phuket',src,rows,today+1000);
      assert.equal(again.created,0);assert.equal(again.existing,rows.length);
    }
    assert.equal(created,20);
  });
