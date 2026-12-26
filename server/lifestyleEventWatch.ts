/** Daily event intake: source observations and editorial alerts, never publications. */
import {createHash} from 'node:crypto';
import {FieldValue,Timestamp,type Firestore} from 'firebase-admin/firestore';
import {eventCandidate,importEventDraft,validEventSource,type EventSource} from './lifestyleEventIntake';
import {localDay,idPattern} from './lifestyleContent';
import {lifestyleRole} from './lifestyleCms';
import {fetchImportSource} from './importFetch';
type Actor={uid:string;email?:string};
type Island='phuket'|'bali';
type Source={id:string;data:EventSource};
type Candidate=ReturnType<typeof eventCandidate>;
export type SourceImport=EventSource&{id:string};
const root=(dest:Island)=>'lifestyleBooks/'+dest;
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,40);
function fail(status:number,message:string):never{throw Object.assign(Error(message),{status})}
function validURL(value:unknown,origin:string){
  try{const u=new URL(String(value));return u.protocol==='https:'&&!u.username&&!u.password&&u.origin===origin&&u.href.length<=4096}catch{return false}
}
function object(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v)}
export function parseRegistry(value:unknown):SourceImport[]{
  if(!Array.isArray(value)||!value.length||value.length>100)return fail(400,'Provide 1–100 sources');
  const ids=new Set<string>();
  return value.map(row=>{
    if(!object(row)||typeof row.id!=='string'||!idPattern.test(row.id)||ids.has(row.id))return fail(400,'Invalid or duplicate source ID');
    const {id,...data}=row;
    if(!validEventSource(data))return fail(400,'Invalid source');
    ids.add(id);return {id,...data};
  });
}
export async function registerEventSources(db:Firestore,actor:Actor,dest:Island,value:unknown){
  const sources=parseRegistry(value);
  return db.runTransaction(async tx=>{
    if(await lifestyleRole(db,actor,dest,tx)!=='admin')return fail(403,'Editorial admin required');
    const refs=sources.map(s=>db.doc(root(dest)+'/eventSources/'+s.id));
    const previous=await tx.getAll(...refs);
    let created=0;
    sources.forEach(({id,...data},i)=>{if(!previous[i].exists){tx.create(refs[i],data);created++}});
    return {created,existing:sources.length-created};
  });
}
type Row={key:string;status:'scheduled'|'cancelled'|'postponed';url:string;candidate?:Candidate;externalId?:string;locale:string;digest:string};
export function parseEventSnapshot(dest:Island,source:Source,rows:unknown,now=Date.now()):{items:Row[];expired:number}{
  if(!validEventSource(source.data)||!source.data.enabled||!idPattern.test(source.id))return fail(400,'Enabled source required');
  if(!Array.isArray(rows)||rows.length>50)return fail(400,'Feed must contain 0–50 rows');
  const seen=new Set<string>(),items:Row[]=[];
  let expired=0;
  for(const row of rows){
    if(!object(row))return fail(400,'Invalid event row');
    const {sourceStatus='scheduled',...raw}=row;
    if(!['scheduled','cancelled','postponed'].includes(String(sourceStatus)))return fail(400,'Invalid source status');
    const {externalId,locale,url}=raw;
    if(!['en','ru'].includes(String(locale))||!validURL(url,new URL(source.data.url).origin)||
      (externalId!==undefined&&(typeof externalId!=='string'||!externalId.trim()||externalId.length>160||/[<>\x00-\x1f]/.test(externalId))))return fail(400,'Invalid observation identity or source URL');
    let candidate:Candidate|undefined;
    if(sourceStatus==='scheduled'){
      // Validate structurally even for ended rows; do not import them.
      candidate=eventCandidate(dest,raw,source,0);
      const end=candidate.content.event!.endsAt;
      if(end.length===10?end<localDay(dest,now):Date.parse(end)<=now){expired++;continue}
    } else if(!externalId||Object.keys(raw).some(k=>!['externalId','locale','url'].includes(k)))return fail(400,'Cancellation/postponement requires occurrence ID, locale and official URL only');
    const key=hash([source.id,externalId||candidate!.id,locale]);
    if(seen.has(key))return fail(400,'Duplicate occurrence ID in snapshot; use distinct IDs for recurring dates');
    seen.add(key);
    // Do not fingerprint summary prose (it may be an independently rewritten paraphrase).
    const c=candidate?.content;
    const digest=hash([sourceStatus,url,c?.title,c?.venue,c?.area,c?.event,c?.cost,c?.mapUrl,[...(c?.tags||[])].sort()]);
    items.push({key,status:sourceStatus as Row['status'],url:String(url),locale:String(locale),...(externalId?{externalId:String(externalId)}:{}),...(candidate?{candidate}:{}),digest});
  }
  return {items,expired};
}
export async function observeEventSnapshot(db:Firestore,actor:Actor,dest:Island,source:Source,rows:unknown,now=Date.now()){
  if(await lifestyleRole(db,actor,dest)!=='admin')return fail(403,'Editorial admin required');
  const {items,expired}=parseEventSnapshot(dest,source,rows,now);
  const out={created:0,existing:0,changed:0,alerts:0,expired};
  for(const row of items){
    const ref=db.doc(root(dest)+'/eventObservations/'+row.key);
    const result=await db.runTransaction(async tx=>{
      const current=await tx.get(ref);
      // A delayed older run may not overwrite a more recent observation.
      if((current.get('checkedAt')?.toMillis?.()||0)>now)return {changed:false,alert:false,articleId:'',ignored:true};
      const currentId=current.get('articleId')||row.candidate?.id||'';
      const same=current.exists&&current.get('digest')===row.digest;
      const changed=current.exists&&!same;
      const alert=row.status!=='scheduled'||changed;
      // Reserve the original article ID in the observation before creating a
      // draft. Concurrent snapshots with different times cannot create duplicates.
      const review=same?current.get('review')===true:alert;
      tx.set(ref,{sourceId:source.id,sourceName:source.data.name,articleId:currentId,locale:row.locale,
        externalId:row.externalId||'',url:row.url,status:row.status,digest:row.digest,
        title:row.candidate?.content.title||current.get('title')||row.externalId||'Event',
        startsAt:row.candidate?.content.event?.startsAt||current.get('startsAt')||'',
        endsAt:row.candidate?.content.event?.endsAt||current.get('endsAt')||'',
        ...(row.candidate?{candidate:row.candidate}:{}),
        checkedAt:Timestamp.fromMillis(now),review,
        reason:same?(current.get('reason')||''):(row.status!=='scheduled'?row.status:changed?'changed':''),
        reviewedAt:same?(current.get('reviewedAt')||null):null,reviewedBy:same?(current.get('reviewedBy')||null):null,reviewNote:same?(current.get('reviewNote')||null):null});
      return {changed,alert:!same&&review,articleId:currentId,ignored:false};
    });
    // A retry after a process interruption is safe: the same candidate may
    // create the reserved CMS draft, but a moved date cannot create a new draft.
    if(!result.ignored&&row.status==='scheduled'&&row.candidate&&result.articleId===row.candidate.id&&!result.changed){
      const imported=await importEventDraft(db,actor,dest,row.candidate);
      out[imported.status==='created'?'created':'existing']++;
    }
    if(result.changed)out.changed++;if(result.alert)out.alerts++;
  }
  return out;
}
export async function reviewEventObservation(db:Firestore,actor:Actor,dest:Island,id:string,input:unknown){
  if(!idPattern.test(id)||!object(input)||typeof input.digest!=='string'||typeof input.note!=='string'||!input.note.trim()||input.note.length>1000)return fail(400,'Digest and editorial resolution note required');
  const ref=db.doc(root(dest)+'/eventObservations/'+id);
  await db.runTransaction(async tx=>{
    if(await lifestyleRole(db,actor,dest,tx)!=='admin')return fail(403,'Editorial admin required');
    const doc=await tx.get(ref);
    if(!doc.exists||doc.get('digest')!==input.digest||doc.get('review')!==true)return fail(409,'Observation changed; reload');
    tx.update(ref,{review:false,reviewedAt:FieldValue.serverTimestamp(),reviewedBy:actor.uid,reviewNote:input.note});
  });
  return {id};
}
export async function listEventWatch(db:Firestore,dest:Island,now=Date.now()){
  const base=root(dest);
  const [alerts,runs]=await Promise.all([
    db.collection(base+'/eventObservations').where('review','==',true).limit(100).get(),
    db.collection(base+'/eventSourceRuns').limit(200).get(),
  ]);
  // Independent freshness flags: a failed fetch is not evidence that an event
  // was cancelled. An event not seen recently must be checked by the editor.
  const observations=await db.collection(base+'/eventObservations')
    .where('checkedAt','<',Timestamp.fromMillis(now-48*3600000)).limit(200).get();
  const stale=observations.docs.filter(x=>{
    if(x.get('status')==='cancelled'&&x.get('review')!==true)return false;
    const end=x.get('endsAt');return !!end&&(end.length===10?end>=localDay(dest,now):Date.parse(end)>now);
  }).map(x=>({id:x.id,sourceName:x.get('sourceName'),title:x.get('title'),url:x.get('url'),articleId:x.get('articleId'),checkedAt:x.get('checkedAt')?.toMillis?.()||0}));
  return {alerts:alerts.docs.map(x=>({id:x.id,title:x.get('title'),sourceName:x.get('sourceName'),url:x.get('url'),articleId:x.get('articleId'),digest:x.get('digest'),reason:x.get('reason'),startsAt:x.get('startsAt'),endsAt:x.get('endsAt'),candidate:x.get('candidate'),checkedAt:x.get('checkedAt')?.toMillis?.()||0})),
    runs:runs.docs.map(x=>({id:x.id,status:x.get('status'),day:x.get('day'),count:x.get('count')||null,error:x.get('error')||null})),stale};
}
export async function syncDailyEventSources(db:Firestore,actor:Actor,dest:Island,fetcher=fetchImportSource,now=Date.now()){
  if(await lifestyleRole(db,actor,dest)!=='admin')return fail(403,'Editorial admin required');
  const day=localDay(dest,now),docs=await db.collection(root(dest)+'/eventSources').limit(200).get();
  const results=[];
  for(const doc of docs.docs){
    const data=doc.data();
    if(!validEventSource(data)||!data.enabled||data.schedule!=='daily'||!data.feedUrl)continue;
    const ref=db.doc(root(dest)+'/eventSourceRuns/'+doc.id);
    const lease=crypto.randomUUID();
    const acquired=await db.runTransaction(async tx=>{
      const p=await tx.get(ref);
      if(p.get('day')===day&&(p.get('status')==='success'||(p.get('status')==='running'&&p.get('leaseUntil')?.toMillis()>now)))return false;
      tx.set(ref,{day,status:'running',lease,leaseUntil:Timestamp.fromMillis(now+15*60000),startedAt:FieldValue.serverTimestamp()});
      return true;
    });
    if(!acquired){results.push({id:doc.id,status:'skipped'});continue}
    try{
      const feed=await fetcher(data.feedUrl);
      const result=await observeEventSnapshot(db,actor,dest,{id:doc.id,data},JSON.parse(feed.body.toString('utf8')),now);
      await db.runTransaction(async tx=>{const current=await tx.get(ref);if(current.get('lease')===lease)tx.update(ref,{status:'success',count:result,finishedAt:FieldValue.serverTimestamp()})});
      results.push({id:doc.id,status:'success',...result});
    }catch{
      await db.runTransaction(async tx=>{const current=await tx.get(ref);if(current.get('lease')===lease)tx.update(ref,{status:'failed',error:'Source unavailable or invalid; editorial recheck required',finishedAt:FieldValue.serverTimestamp()})});
      results.push({id:doc.id,status:'failed'});
    }
  }
  return {day,results};
}
