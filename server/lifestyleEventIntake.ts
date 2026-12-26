/** Server-only event intake. All accepted entries become ordinary CMS drafts. */
import {createHash} from 'node:crypto';
import {FieldValue,type Firestore} from 'firebase-admin/firestore';
import type {Express,Request} from 'express';
import {ledgerDb,requireUser} from './ledger';
import {lifestyleRole,saveLifestyleArticle} from './lifestyleCms';
import {validLifestyleContent,idPattern,only,localDay,type LifestyleContent} from './lifestyleContent';
import {eventCategories,eventStartKey} from '../src/domain/edition';
import {fetchImportSource,resolveImportUrl} from './importFetch';
import {areaKey} from '../src/domain/areaNames';

type Actor={uid:string;email?:string};
type Island='phuket'|'bali';
const fail=(status:number,message:string):never=>{throw Object.assign(Error(message),{status})};
const hash=(...parts:string[])=>createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,40);
const root=(dest:Island)=>'lifestyleBooks/'+dest;
const plain=(v:unknown,max:number)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[<>\x00-\x1f]/.test(v);
function https(v:unknown){
  if(typeof v!=='string'||v.length>4096)return null;
  try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u:null}catch{return null}
}
const normal=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const flags=new Set(['family','free','indoor','accessible','reservation',...Object.keys(eventCategories)]);
export type EventIntake={locale:'ru'|'en';title:string;summary:string;venue:string;area:string;startsAt:string;endsAt:string;url:string;cost?:string;mapUrl?:string;tags?:string[];externalId?:string;coordinates?:{lat:number;lng:number}};
export type EventSource={name:string;url:string;permission:string;enabled:boolean;feedUrl?:string;schedule?:'daily'};
export function validEventSource(value:unknown):value is EventSource{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const v=value as EventSource;
  return only(v,['name','url','permission','enabled','feedUrl','schedule'])&&plain(v.name,150)&&!!https(v.url)&&plain(v.permission,500)&&typeof v.enabled==='boolean'&&(v.feedUrl===undefined||(typeof v.feedUrl==='string'&&resolveImportUrl(v.feedUrl)?.kind==='drive'))&&(v.schedule===undefined||(v.schedule==='daily'&&!!v.feedUrl&&v.enabled));
}
export function eventCandidate(dest:Island,value:unknown,source?:{id:string;data:EventSource},now=Date.now()){
  if(!value||typeof value!=='object'||Array.isArray(value))return fail(400,'Invalid event');
  const v=value as EventIntake;
  if(!only(v,['locale','title','summary','venue','area','startsAt','endsAt','url','cost','mapUrl','tags','externalId','coordinates'])
    || !['en','ru'].includes(v.locale)||!plain(v.title,100)||!plain(v.summary,300)||!plain(v.venue,250)||!plain(v.area,120)
    || !https(v.url)|| (v.externalId!==undefined&&!plain(v.externalId,160))
    || (v.tags!==undefined&&(!Array.isArray(v.tags)||v.tags.length>12||v.tags.some(tag=>!flags.has(tag)))))return fail(400,'Invalid event fields');
  if(source&&(!source.data.enabled||https(v.url)!.origin!==https(source.data.url)!.origin))return fail(400,'Source is disabled or URL origin differs');
  const event={startsAt:v.startsAt,endsAt:v.endsAt,...(v.coordinates?{coordinates:v.coordinates}:{})};
  const content:LifestyleContent={
    locale:v.locale,slug:'pending',title:v.title.trim(),summary:v.summary.trim(),body:v.summary.trim(),
    venue:v.venue.trim(),area:v.area.trim(),kind:'event',topic:'events',
    audience:v.tags?.some(t=>t==='family'||t==='event:family')?['family','visitor']:['visitor'],
    author:'myUNO Editorial',checkedAt:localDay(dest,now),sources:[{title:source?.data.name||v.venue,url:v.url}],
    media:[],relatedCategories:['events'],event,tags:[...new Set(v.tags||[])],
    ...(v.cost!==undefined?{cost:v.cost}:{}),...(v.mapUrl!==undefined?{mapUrl:v.mapUrl}:{}),
  };
  if(!validLifestyleContent(content)|| (event.endsAt.length===10?event.endsAt<localDay(dest,now):Date.parse(event.endsAt)<=now))
    return fail(400,'Invalid or ended event');
  const start=String(eventStartKey({...content,destination:dest} as any));
  const identity=hash(dest,normal(v.title),normal(v.venue),areaKey(v.area),start,v.locale);
  const storyId=source&&v.externalId?hash(dest,source.id,v.externalId,start):identity;
  const id='event-'+identity;
  return {id,content:{...content,storyId,slug:id,checkedAt:'',question:'Verify event date, venue, price, source and publication rights before review.'}};
}
export async function importEventDraft(db:Firestore,actor:Actor,dest:Island,candidate:ReturnType<typeof eventCandidate>){
  const ref=db.doc(root(dest)+'/drafts/'+candidate.id);
  // Never overwrite a human edit, a rejection or a previously published occurrence.
  if((await ref.get()).exists)return {id:candidate.id,status:'existing'};
  try{
    await saveLifestyleArticle(db,actor,dest,candidate.id,{expectedRevision:0,action:'draft',content:candidate.content});
    return {id:candidate.id,status:'created'};
  }catch(e:any){
    if(e.status===409&&(await ref.get()).exists)return {id:candidate.id,status:'existing'};
    throw e;
  }
}
export function registerLifestyleEventIntake(app:Express){
  const wrap=(editor:boolean,write:boolean,fn:(req:Request,db:Firestore,actor:Actor,dest:Island)=>Promise<unknown>)=>async(req:any,res:any)=>{
    res.set('Cache-Control','no-store');
    try{
      const dest=req.params.destination as Island;
      if(dest!=='phuket'&&dest!=='bali')return res.sendStatus(404);
      const db=ledgerDb();if(!db)return res.status(503).json({error:'Editorial database unavailable'});
      const actor=await requireUser(req);if(!actor)return res.sendStatus(401);
      if(editor&&await lifestyleRole(db,actor,dest)!=='admin')return res.sendStatus(403);
      if(write&&!process.env.FIRESTORE_EMULATOR_HOST&&process.env.LIFESTYLE_CMS_ENABLED!=='true')return fail(503,'Editorial publication gate is closed');
      res.json(await fn(req,db,actor,dest));
    }catch(e:any){res.status(e.status||500).json({error:e.status?e.message:'Event intake failed'})}
  };
  const base='/api/editorial/lifestyle/:destination/event-intake';
  app.get(base+'/sources',wrap(true,false,async(req,db,actor,dest)=>{
    const docs=await db.collection(root(dest)+'/eventSources').orderBy('name').limit(200).get();
    return {sources:docs.docs.map(d=>({id:d.id,...d.data()}))};
  }));
  app.put(base+'/sources/:id',wrap(true,true,async(req,db,actor,dest)=>{
    const id=String(req.params.id);
    if(!idPattern.test(id)||!validEventSource(req.body))return fail(400,'Invalid source');
    await db.doc(root(dest)+'/eventSources/'+id).set(req.body);
    return {id};
  }));
  app.post(base+'/sources/import',wrap(true,true,async(req,db,actor,dest)=>{
    const {registerEventSources}=await import('./lifestyleEventWatch');
    return registerEventSources(db,actor,dest,req.body);
  }));
  app.post(base+'/snapshot',wrap(true,true,async(req,db,actor,dest)=>{
    const id=req.body?.sourceId;
    if(typeof id!=='string'||!idPattern.test(id))return fail(400,'Invalid source ID');
    const source=(await db.doc(root(dest)+'/eventSources/'+id).get()).data();
    if(!validEventSource(source)||!source.enabled)return fail(400,'Enabled source required');
    const {observeEventSnapshot}=await import('./lifestyleEventWatch');
    return observeEventSnapshot(db,actor,dest,{id,data:source},req.body.events);
  }));
  app.post(base+'/snapshots',wrap(true,true,async(req,db,actor,dest)=>{
    const {observeEventSnapshot,parseEventSnapshot}=await import('./lifestyleEventWatch');
    if(!Array.isArray(req.body)||!req.body.length||req.body.length>20)return fail(400,'Provide 1–20 source batches');
    const ids=new Set<string>();
    const batches=[];
    for(const batch of req.body){
      const id=batch?.sourceId;
      if(typeof id!=='string'||!idPattern.test(id)||ids.has(id))return fail(400,'Invalid or duplicate source ID');
      ids.add(id);
      const source=(await db.doc(root(dest)+'/eventSources/'+id).get()).data();
      if(!validEventSource(source)||!source.enabled)return fail(400,'Enabled source required: '+id);
      parseEventSnapshot(dest,{id,data:source},batch.events);
      batches.push({id,source,events:batch.events});
    }
    const results=[];
    for(const batch of batches)results.push({sourceId:batch.id,...await observeEventSnapshot(db,actor,dest,{id:batch.id,data:batch.source},batch.events)});
    return {results};
  }));
  app.get(base+'/watch',wrap(true,false,async(req,db,actor,dest)=>{
    const {listEventWatch}=await import('./lifestyleEventWatch');
    return listEventWatch(db,dest);
  }));
  app.post(base+'/watch/:id/review',wrap(true,true,async(req,db,actor,dest)=>{
    const {reviewEventObservation}=await import('./lifestyleEventWatch');
    return reviewEventObservation(db,actor,dest,String(req.params.id),req.body);
  }));
  app.post(base+'/watch/run',wrap(true,true,async(req,db,actor,dest)=>{
    const {syncDailyEventSources}=await import('./lifestyleEventWatch');
    return syncDailyEventSources(db,actor,dest);
  }));
  app.post(base+'/import',wrap(true,true,async(req,db,actor,dest)=>{
    const body=req.body;
    if(!body||typeof body.sourceId!=='string'||!idPattern.test(body.sourceId)||!Array.isArray(body.events)||!body.events.length||body.events.length>50)return fail(400,'Supply one to 50 events and an approved source');
    const source=(await db.doc(root(dest)+'/eventSources/'+body.sourceId).get()).data();
    if(!validEventSource(source)||!source.enabled)return fail(400,'An enabled source is required');
    // Validate the entire batch before writing any entry.
    const candidates=body.events.map((v:unknown)=>eventCandidate(dest,v,{id:body.sourceId,data:source}));
    const results=[];
    for(const candidate of candidates)results.push(await importEventDraft(db,actor,dest,candidate));
    return {results};
  }));
  app.post(base+'/sources/:id/pull',wrap(true,true,async(req,db,actor,dest)=>{
    const id=String(req.params.id);
    if(!idPattern.test(id))return fail(400,'Invalid source');
    const source=(await db.doc(root(dest)+'/eventSources/'+id).get()).data();
    if(!validEventSource(source)||!source.enabled||!source.feedUrl)return fail(400,'Approved Drive JSON feed required');
    const imported=await fetchImportSource(source.feedUrl);
    let rows:unknown;
    try{rows=JSON.parse(imported.body.toString('utf8'))}catch{return fail(422,'Feed must be a JSON array')}
    const {observeEventSnapshot}=await import('./lifestyleEventWatch');
    return observeEventSnapshot(db,actor,dest,{id,data:source},rows);
  }));
  app.post('/api/lifestyle/:destination/event-intake/submissions',wrap(false,true,async(req,db,actor,dest)=>{
    const candidate=eventCandidate(dest,req.body);
    const id=hash(actor.uid,candidate.id);
    const reference=db.doc(root(dest)+'/eventSubmissions/'+id);
    const limit=db.doc(root(dest)+'/eventSubmissionLimits/'+hash(actor.uid,localDay(dest,Date.now())));
    await db.runTransaction(async tx=>{
      const [prior,count]=await Promise.all([tx.get(reference),tx.get(limit)]);
      if(prior.exists)return;
      if((count.get('count')||0)>=10)return fail(429,'Daily submission limit reached');
      tx.set(limit,{count:FieldValue.increment(1)});
      tx.create(reference,{candidate,submittedBy:actor.uid,status:'pending',createdAt:FieldValue.serverTimestamp()});
    });
    return {id,status:'received'};
  }));
  app.get(base+'/submissions',wrap(true,false,async(req,db,actor,dest)=>{
    const docs=await db.collection(root(dest)+'/eventSubmissions').where('status','in',['pending','accepting']).limit(100).get();
    return {submissions:docs.docs.map(d=>({id:d.id,candidate:d.get('candidate')}))};
  }));
  app.post(base+'/submissions/:id',wrap(true,true,async(req,db,actor,dest)=>{
    const id=String(req.params.id);
    if(!idPattern.test(id)||!['accept','reject'].includes(req.body?.action))return fail(400,'Invalid moderation action');
    const ref=db.doc(root(dest)+'/eventSubmissions/'+id);
    // Accept can be retried after interruption; reject cannot race an acceptance.
    const candidate=await db.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      if(!snap.exists)return fail(404,'Submission not found');
      const status=snap.get('status');
      if(req.body.action==='reject'){
        if(status!=='pending')return fail(409,'Already moderated');
        tx.update(ref,{status:'rejected',moderatedBy:actor.uid});return null;
      }
      if(!['pending','accepting'].includes(status))return fail(409,'Already moderated');
      tx.update(ref,{status:'accepting',moderatedBy:actor.uid});
      return snap.get('candidate') as ReturnType<typeof eventCandidate>;
    });
    if(!candidate)return {status:'rejected'};
    const result=await importEventDraft(db,actor,dest,candidate);
    await ref.update({status:'accepted',draftId:result.id});
    return result;
  }));
}
