import type {Express,Request} from 'express';
import {FieldValue,type Firestore} from 'firebase-admin/firestore';
import {isDeepStrictEqual} from 'node:util';
import {ledgerDb,requireUser} from './ledger';
import {lifestyleRole,publicLifestyleArticle} from './lifestyleCms';
type Actor={uid:string;email?:string};
export type IssueContent={locale:'ru'|'en';slug:string;title:string;summary:string;articleIds:string[];pinnedIds:string[];notificationMode?:'none'|'test'};
export type AdContent={locale:'ru'|'en';title:string;label:'Реклама'|'Advertisement';startsAt:string;endsAt:string;impressionLimit:number;creativeUrl:string;targetUrl:string};
const idOk=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const text=(v:unknown,n:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=n&&!/[<>\u0000-\u0008]/.test(v);
const keys=(v:any,k:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(x=>k.includes(x));
const https=(v:unknown)=>{try{const u=new URL(String(v));return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
const day=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const uniqueIds=(v:any)=>Array.isArray(v)&&v.length<=50&&v.every(idOk)&&new Set(v).size===v.length;
export function validIssueContent(c:any):c is IssueContent{return keys(c,['locale','slug','title','summary','articleIds','pinnedIds','notificationMode'])&&['ru','en'].includes(c.locale)&&typeof c.slug==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.slug)&&c.slug.length<=128&&text(c.title,160)&&text(c.summary,1000)&&uniqueIds(c.articleIds)&&c.articleIds.length>0&&uniqueIds(c.pinnedIds)&&c.pinnedIds.every((x:string)=>c.articleIds.includes(x))&&(c.notificationMode===undefined||['none','test'].includes(c.notificationMode));}
const trustedCreative=(url:unknown)=>{try{const u=new URL(String(url));return https(url)&&['firebasestorage.googleapis.com','storage.googleapis.com'].includes(u.hostname);}catch{return false;}};
export function validAdContent(c:any,complete=true):c is AdContent{return keys(c,['locale','title','label','startsAt','endsAt','impressionLimit','creativeUrl','targetUrl'])&&['ru','en'].includes(c.locale)&&text(c.title,160)&&c.label===(c.locale==='ru'?'Реклама':'Advertisement')&&day(c.startsAt)&&day(c.endsAt)&&c.startsAt<=c.endsAt&&Number.isSafeInteger(c.impressionLimit)&&c.impressionLimit>0&&c.impressionLimit<=1000000&&(trustedCreative(c.creativeUrl)||(!complete&&c.creativeUrl===''))&&(https(c.targetUrl)||(!complete&&c.targetUrl===''));}
const fail=(status:number,message:string):never=>{throw Object.assign(new Error(message),{status});};
const base=(destination:string)=>'lifestyleBooks/'+destination;
const millis=(v:any)=>typeof v?.toMillis==='function'?v.toMillis():typeof v==='number'?v:null;
export function issueProjection(id:string,d:any){return {id,destination:d.destination,content:d.content,revision:d.revision,status:d.status,updatedAt:millis(d.updatedAt),publishedAt:millis(d.publishedAt)};}
export function publicIssueProjection(id:string,d:any){if(d.status!=='published'||!validIssueContent(d.content))return null;const {notificationMode:_test,...content}=d.content;return {...issueProjection(id,d),content};}
export async function saveLifestyleIssue(db:Firestore,actor:Actor,destination:string,id:string,input:any,kind:'issue'|'ad'='issue'){
 if(!['phuket','bali'].includes(destination)||!idOk(id))fail(400,'Invalid editorial path');
 const actions=kind==='issue'?['draft','review','publish','archive']:['draft','review','approve','pause','archive'];
 if(!keys(input,['expectedRevision','action','content'])||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||!actions.includes(input.action)||(kind==='issue'?!validIssueContent(input.content):!validAdContent(input.content,input.action!=='draft')))fail(400,'Invalid content, revision or action');
 const draft=db.doc(base(destination)+(kind==='issue'?'/issues/':'/ads/')+id),live=db.doc(base(destination)+'/publishedIssues/'+id);
 await db.runTransaction(async tx=>{
  const role=await lifestyleRole(db,actor,destination,tx);if(!role)fail(403,'Editorial access required');
  if(['publish','approve','pause','archive'].includes(input.action)&&role==='author')fail(403,'Publisher required');
  const current=await tx.get(draft),published=kind==='issue'?await tx.get(live):null,prior=current.data();
  if((prior?.revision??0)!==input.expectedRevision)fail(409,'Changed; reload before saving');
  const approving=['publish','approve'].includes(input.action);
  // The administrator publishes alone. Hired authors and publishers still check each other.
  const alone=approving&&role==='admin';
  if(approving&&!alone&&(prior?.status!=='review'||prior.lastEditor===actor.uid||!isDeepStrictEqual(prior.content,input.content)))fail(409,'A different publisher must approve the submitted revision');
  if(kind==='issue'){
   const slot=db.doc(base(destination)+'/issueSlugs/'+input.content.locale+'-'+input.content.slug),existing=await tx.get(slot);
   if(approving&&existing.exists&&existing.get('issueId')!==id)fail(409,'Issue slug already published');
   if(approving&&published?.exists&&(published.get('content.locale')!==input.content.locale||published.get('content.slug')!==input.content.slug))fail(409,'Published issue URL is immutable');
   const stories=await Promise.all(input.content.articleIds.map((articleId:string)=>tx.get(db.doc(base(destination)+'/published/'+articleId))));
   if(input.action!=='archive'&&stories.some(d=>!d.exists||d.get('destination')!==destination||d.get('content.locale')!==input.content.locale||!publicLifestyleArticle(d.id,d.data()!)))fail(409,'Issue can only contain published articles from its island and locale');
   if(input.action==='archive'&&!published?.exists)fail(409,'No published issue to archive');
   if(approving)tx.set(slot,{issueId:id});
  }else if(input.action==='pause'&&(prior?.status!=='approved'||!isDeepStrictEqual(prior.content,input.content)))fail(409,'Only approved advertising can be paused');
  if(kind==='ad'&&input.action==='archive'&&!prior)fail(409,'Advertisement not found');
  const revision=input.expectedRevision+1,status=({draft:'draft',review:'review',publish:'published',approve:'approved',pause:'paused',archive:'archived'} as Record<string,string>)[input.action];
  const record={destination,content:input.content,revision,status,lastEditor:alone||['draft','review'].includes(input.action)?actor.uid:prior?.lastEditor??actor.uid,updatedAt:FieldValue.serverTimestamp(),publishedAt:approving?published?.get('publishedAt')??prior?.publishedAt??FieldValue.serverTimestamp():published?.get('publishedAt')??prior?.publishedAt??null};
  tx.set(draft,record);tx.create(draft.collection('revisions').doc(String(revision)),{...record,actor:actor.uid,action:input.action});tx.create(draft.collection('events').doc(String(revision)),{revision,actor:actor.uid,action:input.action,at:FieldValue.serverTimestamp()});
  if(kind==='issue'&&approving)tx.set(live,{destination,content:input.content,revision,status:'published',updatedAt:FieldValue.serverTimestamp(),publishedAt:record.publishedAt});
  if(kind==='issue'&&input.action==='archive')tx.delete(live);
 });
 return issueProjection(id,(await draft.get()).data());
}
// Resolve issue members directly, even when articles have fallen off the newest feed page.
// Deduplicate references and expose only the approved link text and slug to the reader.
export async function listPublishedIssues(db:Firestore,destination:string) {
 const root=base(destination);
 const docs=await db.collection(root+'/publishedIssues').orderBy('publishedAt','desc').limit(100).get();
 const issues=docs.docs.flatMap(d=>{
   const issue=publicIssueProjection(d.id,d.data());
   return issue && issue.destination===destination ? [issue] : [];
 });
 const ids=[...new Set(issues.flatMap(issue=>issue.content.articleIds))];
 const links=new Map<string,{locale:string;id:string;title:string;slug:string}>();
 const now=Date.now();
 for (let i=0;i<ids.length;i+=100) {
   const refs=ids.slice(i,i+100).map(id=>db.doc(root+'/published/'+id));
   for (const d of await db.getAll(...refs)) {
     if (!d.exists || d.get('destination')!==destination) continue;
     const article=publicLifestyleArticle(d.id,d.data()!,now);
     if (article) {
       const {id,locale,title,slug}=article;
       links.set(id,{id,locale,title,slug});
     }
   }
 }
 return issues.flatMap(issue=>{
   const stories=issue.content.articleIds.map(id=>links.get(id));
   return stories.every(story=>story?.locale===issue.content.locale) ? [{...issue,stories}] : [];
 });
}

export function registerLifestyleIssues(app:Express){
 const handle=(fn:(req:Request,db:Firestore,actor:Actor|null)=>Promise<any>,auth=true)=>async(req:any,res:any)=>{res.set('Cache-Control','no-store');try{if(!['phuket','bali'].includes(req.params.destination))return res.sendStatus(404);const db=ledgerDb();if(!db)return res.status(503).json({error:'Editorial database unavailable'});const actor=auth?await requireUser(req):null;if(auth&&!actor)return res.sendStatus(401);if(auth&&!await lifestyleRole(db,actor!,req.params.destination))return res.sendStatus(403);res.json(await fn(req,db,actor));}catch(e:any){res.status(e.status||500).json({error:e.status?e.message:'Editorial operation failed'});}};
 for(const [plural,kind] of [['issues','issue'],['ads','ad']] as const){
  const path='/api/editorial/lifestyle/:destination/'+plural;
  app.get(path,handle(async(req,db)=>({[plural]:(await db.collection(base(String(req.params.destination))+'/'+plural).limit(200).get()).docs.map(d=>issueProjection(d.id,d.data()))})));
  app.get(path+'/:id',handle(async(req,db)=>{if(!idOk(req.params.id))fail(400,'Invalid id');const d=await db.doc(base(String(req.params.destination))+'/'+plural+'/'+req.params.id).get();if(!d.exists)fail(404,'Editorial record not found');return {[kind]:issueProjection(d.id,d.data())};}));
  app.get(path+'/:id/history',handle(async(req,db)=>{if(!idOk(req.params.id))fail(400,'Invalid id');return {events:(await db.collection(base(String(req.params.destination))+'/'+plural+'/'+req.params.id+'/events').orderBy('revision','desc').limit(100).get()).docs.map(d=>({...d.data(),at:millis(d.get('at'))}))};}));
  app.put(path+'/:id',handle(async(req,db,actor)=>{if(!process.env.FIRESTORE_EMULATOR_HOST&&process.env.LIFESTYLE_CMS_ENABLED!=='true')fail(503,'Editorial publication gate is closed');return {[kind]:await saveLifestyleIssue(db,actor!,String(req.params.destination),String(req.params.id),req.body,kind)};}));
 }
 app.get('/api/lifestyle/:destination/issues',handle(async(req,db)=>({
   issues:await listPublishedIssues(db,String(req.params.destination)),
 }),false));
 // Preview payload only: no notification delivery or subscription writes exist in this module.
 app.post('/api/editorial/lifestyle/:destination/issues/:id/notification-test',handle(async(req,db)=>{if(!process.env.FIRESTORE_EMULATOR_HOST)fail(503,'Notification tests require an emulator');if(!idOk(req.params.id))fail(400,'Invalid id');const d=await db.doc(base(String(req.params.destination))+'/issues/'+req.params.id).get();if(!d.exists)fail(404,'Issue not found');return {testOnly:true,delivered:false,preview:{title:d.get('content.title'),summary:d.get('content.summary')}};}));
}
