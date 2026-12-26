import {assertLifestyleAssetReferences,assertLifestyleMediaForPublication} from './lifestyleMedia';
import type { Express, Request } from 'express';
import { isDeepStrictEqual } from 'node:util';
import { FieldPath, Timestamp, FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { ledgerDb, requireUser, BOOTSTRAPPED_ADMIN_EMAIL } from './ledger';

import { idPattern, slugPattern, only, normalizeDraft, validLifestyleContent, localDay, needsSafetyReview, pastEvent } from './lifestyleContent';
import type { LifestyleArticle } from '../src/domain/lifestyle';
import { editionDay, editionFilters, eventStartKey, eventFilters, validEventDay, eventCategories, storyItem, matchItem, type Destination } from '../src/domain/edition';
export {validLifestyleContent, type LifestyleContent} from './lifestyleContent';

type Actor = { uid: string; email?: string };
type Role = 'author' | 'publisher' | 'admin';
const destinations = new Set(['phuket', 'bali']);
const fail = (status: number, message: string): never => { throw Object.assign(new Error(message), { status }); };
/** Mirrors existing firestore.rules. Grants remain Phuket-only; no role creation here. */
export async function lifestyleRole(db: Firestore, actor: Actor, destination: string, tx?: Transaction): Promise<Role | null> {
  if (!destinations.has(destination)) return null;
  const read = (path: string) => tx ? tx.get(db.doc(path)) : db.doc(path).get();
  const admin = await read('admins/' + actor.uid);
  if (admin.exists ? admin.get('active') !== false : actor.email === BOOTSTRAPPED_ADMIN_EMAIL) return 'admin';
  if (destination !== 'phuket') return null;
  const grant = await read('editorGrants/' + actor.uid);
  const g = grant.data();
  return g && g.email === actor.email && typeof g.expiresAt?.toMillis === 'function' && g.expiresAt.toMillis() > Date.now() && ['author','publisher'].includes(g.role) ? g.role : null;
}
const root = (destination: string) => 'lifestyleBooks/' + destination;
const millis = (v: any) => typeof v?.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : null;
export function editorialArticle(id: string, d: Record<string, any>) {
  return { id, destination: d.destination, ...d.content, revision: d.revision, status: d.status, updatedAt: millis(d.updatedAt), publishedAt: millis(d.publishedAt) };
}
function editorView(id:string, d:Record<string,any>, actor:Actor) {
  return {...editorialArticle(id,d),isLastEditor:d.lastEditor===actor.uid};
}

export function publicLifestyleArticle(id: string, d: Record<string, any>, now=Date.now(), archive=false):LifestyleArticle|null {
  // Explicit projection never leaks lastEditor, reviewer identities, or private revision history.
  if (d.status !== 'published' || !validLifestyleContent(d.content) || d.content.media.some((m:any)=>m.assetId||/\/api\/(?:editorial\/)?lifestyle\/[^/]+\/media\//.test(m.url))) return null;
  const {visitEvidence,owner,question,reviewNote,checkedBy,...content} = d.content;
  if ((content.publishAt && Date.parse(content.publishAt)>now) || (content.expiresAt && Date.parse(content.expiresAt)<=now)) return null;
  if (needsSafetyReview(d.content,d.destination,now)) return null;
  const eventPast=pastEvent(d.content,d.destination,now);
  if (eventPast && !archive) return null;
  return editorialArticle(id,{...d,content:{...content,...(eventPast?{eventPast}: {})}});
}

export async function saveLifestyleArticle(db: Firestore, actor: Actor, destination: string, id: string, input: any) {
  if (!destinations.has(destination) || !idPattern.test(id)) fail(400,'Invalid article path');
  if (!input || typeof input !== 'object' || Array.isArray(input) || !only(input,['expectedRevision','action','content']) || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 || !['draft','review','changes','publish','archive'].includes(input.action)) fail(400,'Invalid revision or action');
  const content = input.action==='draft' || input.action==='archive'
    ? normalizeDraft(input.content) : validLifestyleContent(input.content) ? input.content : null;
  if (!content) fail(400,'Invalid editorial content');
  const draft = db.doc(root(destination) + '/drafts/' + id);
  const published = db.doc(root(destination) + '/published/' + id);
  await db.runTransaction(async tx => {
    const role = await lifestyleRole(db,actor,destination,tx);
    if (!role) fail(403,'Editorial access required');
    if (['changes','publish','archive'].includes(input.action) && role === 'author') fail(403,'Publisher required');
    const current = await tx.get(draft), live = await tx.get(published);
    const prior = current.data();
    if ((prior?.revision ?? 0) !== input.expectedRevision) fail(409,'Article changed; reload before saving');
    const publishing = input.action === 'publish';
    // The administrator writes, edits and publishes alone. Hired authors and publishers still check each other.
    const alone = publishing && role === 'admin';
    if (!alone && (publishing || input.action==='changes')) {
      if (prior?.status !== 'review' || prior.lastEditor === actor.uid) fail(409,'A different publisher must review this revision');
      const expected = publishing ? prior.content : {...prior.content,reviewNote:content.reviewNote};
      if (!isDeepStrictEqual(expected,content)) fail(409,'Save changes and submit for review first');
      if (!publishing && !content.reviewNote?.trim()) fail(400,'Add feedback for the author');
    }
    if (input.action==='archive' && !live.exists) fail(409,'No published article to archive');
    if (publishing || input.action==='review') {
      const today=localDay(destination,Date.now());
      if (content.checkedAt>today || content.media.some(m=>m.capturedAt && m.capturedAt>today))
        fail(400,'Verification and capture dates cannot be in the future');
      if (content.expiresAt && Date.parse(content.expiresAt)<=Date.now()) fail(400,'Story has expired');
      const release = Math.max(Date.now(),content.publishAt ? Date.parse(content.publishAt) : 0);
      if (pastEvent(content,destination,release)) fail(400,'Event has ended before publication');
      if (needsSafetyReview(content,destination,release)) fail(400,'Update the safety review date before publication');
    }
    await assertLifestyleAssetReferences(db,destination,content.media,tx);
    const slugRef = publishing ? db.doc(root(destination)+'/slugs/'+content.locale+'-'+content.slug) : null;
    if (publishing) {
      await assertLifestyleMediaForPublication(db,destination,content.media,tx);
      const slot = await tx.get(slugRef!);
      if (slot.exists && slot.get('articleId') !== id) fail(409,'This locale and slug are already published');
      if (live.exists && (live.get('content.slug') !== content.slug || live.get('content.locale') !== content.locale))
        fail(409,'Published URL is immutable; create a new article');
      if (content.storyId) {
        const siblings=await tx.get(published.parent.where('content.storyId','==',content.storyId));
        if (siblings.docs.some(s=>s.id!==id && s.get('content.locale')===content.locale))
          fail(409,'This translation already belongs to another article');
      }
      if (live.exists && live.get('content.storyId') && live.get('content.storyId')!==content.storyId)
        fail(409,'Published story ID is immutable');
      if (live.exists && content.publishAt && Date.parse(content.publishAt)>Date.now()
          && millis(live.get('publishedAt'))<=Date.now()) fail(409,'Cannot schedule a replacement for an already live article');
    }
    const revision = input.expectedRevision + 1;
    const status = ['draft','changes'].includes(input.action) ? 'draft' : input.action === 'review' ? 'review' : input.action === 'publish' ? 'published' : 'archived';
    const record = { destination, content, revision, status, updatedAt: FieldValue.serverTimestamp(),
      publishedAt: live.get('publishedAt') ?? prior?.publishedAt ?? null,
      lastEditor: alone || ['draft','review'].includes(input.action) ? actor.uid : prior?.lastEditor ?? actor.uid };
    if (publishing) {
      const scheduled = content.publishAt ? Date.parse(content.publishAt) : 0;
      // A correction retains the original publication date. For a scheduled story,
      // the publication date is its release time, not when the editor approved it.
      if (scheduled>Date.now()) record.publishedAt = Timestamp.fromMillis(scheduled);
      else if (!record.publishedAt || millis(record.publishedAt)>Date.now()) record.publishedAt = FieldValue.serverTimestamp();
    }
    tx.set(draft,record);
    tx.create(draft.collection('revisions').doc(String(revision)), { ...record, actor: actor.uid, action: input.action });
    tx.create(draft.collection('events').doc(String(revision)), { revision, actor: actor.uid, action: input.action, at: FieldValue.serverTimestamp() });
    if (slugRef) tx.set(slugRef,{articleId:id});
    if (publishing) tx.set(published, { destination, content, revision, status:'published', updatedAt: FieldValue.serverTimestamp(), publishedAt:record.publishedAt });
    if (input.action === 'archive') tx.delete(published);
  });
  return editorView(id,(await draft.get()).data()!,actor);
}

export function registerLifestyleCms(app: Express) {
  const handle = (fn: (req: Request, db: Firestore, actor: Actor | null) => Promise<any>, authenticated = true) => async (req: any,res: any) => {
    res.set('Cache-Control','no-store');
    try {
      if (!destinations.has(req.params.destination)) return res.sendStatus(404);
      const db = ledgerDb(); if (!db) return res.status(503).json({error:'Editorial database unavailable'});
      const actor = authenticated ? await requireUser(req) : null;
      if (authenticated && !actor) return res.sendStatus(401);
      if (authenticated && !await lifestyleRole(db,actor!,req.params.destination)) return res.sendStatus(403);
      res.json(await fn(req,db,actor));
    } catch (e: any) { res.status(e.status || 500).json({error:e.status ? e.message : 'Editorial operation failed'}); }
  };
  const base = '/api/editorial/lifestyle/:destination';
  app.get(base + '/access',handle(async(req,db,actor) => ({role:await lifestyleRole(db,actor!,String(req.params.destination))})));
  app.get(base + '/articles',handle(async(req,db,actor) => listArticles(db,String(req.params.destination),req.query,actor!)));
  app.get(base + '/articles/:id',handle(async(req,db,actor) => {
    if (!idPattern.test(String(req.params.id))) fail(400,'Invalid article id');
    const d=await db.doc(root(String(req.params.destination))+'/drafts/'+req.params.id).get();
    if (!d.exists) fail(404,'Article not found');
    return {article:editorView(d.id,d.data()!,actor!)};
  }));
  app.get(base + '/articles/:id/history',handle(async(req,db) => {
    if (!idPattern.test(String(req.params.id))) fail(400,'Invalid article id');
    const docs=await db.collection(root(String(req.params.destination))+'/drafts/'+req.params.id+'/events').orderBy('revision','desc').limit(100).get();
    return {events:docs.docs.map(d => ({...d.data(),at:millis(d.get('at'))}))};
  }));
  app.put(base + '/articles/:id',handle(async(req,db,actor) => {
    // Production writes need an explicit release gate; no deployment or configuration changes here.
    if (!process.env.FIRESTORE_EMULATOR_HOST && process.env.LIFESTYLE_CMS_ENABLED !== 'true') fail(503,'Editorial publication gate is closed');
    return {article:await saveLifestyleArticle(db,actor!,String(req.params.destination),String(req.params.id),req.body)};
  }));
  app.get('/api/lifestyle/:destination/articles',handle(async(req,db) => {
    const page=await listLifestyleStories(db,String(req.params.destination),req.query);
    if (req.query.format!=='links') return page;
    const articles=page.articles.map(({id,destination,locale,slug,title,status})=>({id,destination,locale,slug,title,status}));
    return {articles,nextCursor:page.nextCursor};
  },false));
  app.get('/api/lifestyle/:destination/articles/by-slug/:locale/:slug',handle(async(req,db) => {
    const {destination,locale,slug}=req.params;
    const result=await findLifestyleStory(db,String(destination),String(locale),String(slug));
    if (!result) fail(404,'Article not found');
    return result;
  },false));
  app.get('/api/lifestyle/:destination/articles/:id',handle(async(req,db) => {
    if (!idPattern.test(String(req.params.id))) fail(400,'Invalid article id');
    const d=await db.doc(root(String(req.params.destination))+'/published/'+req.params.id).get();
    const article=d.exists ? publicLifestyleArticle(d.id,d.data()!) : null;
    if (!article) fail(404,'Article not found'); return {article};
  },false));
}

// One deterministic sort for the reader, editor and SSR. Keep full Firestore precision
// so two writes in the same millisecond cannot skip a story at a page boundary.
function encodeCursor(time:Timestamp|number,id:string) {
  const tuple=typeof time==='number' ? [time,null,id] : [time.seconds,time.nanoseconds,id];
  return Buffer.from(JSON.stringify(tuple)).toString('base64url');
}
function decodeCursor(value:unknown):[Timestamp|number,string] {
  if (typeof value==='string' && /^[a-zA-Z0-9_-]{1,300}$/.test(value)) {
    try {
      const tuple=JSON.parse(Buffer.from(value,'base64url').toString('utf8'));
      if (Array.isArray(tuple) && tuple.length===3 && Number.isSafeInteger(tuple[0])
        && (tuple[1]===null || Number.isInteger(tuple[1])) && typeof tuple[2]==='string' && idPattern.test(tuple[2]))
        return [tuple[1]===null ? tuple[0] : new Timestamp(tuple[0],tuple[1]),tuple[2]];
    } catch { /* report a malformed cursor without disclosing data */ }
  }
  return fail(400,'Invalid article cursor');
}

async function listArticles(db:Firestore,destination:string,query:Record<string,unknown>,editor?:Actor) {
  const {lang,topic,section,archive,cursor}=query;
  const limit=typeof query.limit==='number'||typeof query.limit==='string'? Number(query.limit) :
    query.limit===undefined ? 200 : NaN;
  if (!destinations.has(destination) || !Number.isSafeInteger(limit) || limit<1 || limit>200
    || (lang!==undefined && lang!=='ru' && lang!=='en')
    || [topic,section].some(v=>v!==undefined && (typeof v!=='string'|| v.length>150)))
    fail(400,'Invalid article query');
  const parameters=new URLSearchParams();
  for(const key of ['audience','q','area','kind','when',...eventFilters]){
    const value=query[key];
    if(value===undefined) continue;
    if(typeof value!=='string' || value.length>150) return fail(400,'Invalid article filter');
    parameters.set(key,value);
  }
  const filters=editionFilters(parameters);
  if ((filters.has('eventDate')&&!validEventDay(filters.get('eventDate')!))
    || (filters.has('eventCategory')&&!Object.hasOwn(eventCategories,filters.get('eventCategory')!))
    || ['family','free','indoor'].some(k=>filters.has(k)&&filters.get(k)!=='1')) fail(400,'Invalid event filter');
  const island=destination as Destination;
  const time=editor?'updatedAt':'publishedAt';
  const articles:LifestyleArticle[]=[];
  const now=Date.now();
  const day=editionDay(island,new Date(now));
  // Calendar pages need chronological order, not the publication order of the magazine.
  // The existing single-field event-end index excludes non-events and distant archives.
  // A two-day lookback covers offset representations; exact expiry and local dates
  // are still checked below. Sorting the eligible bounded-horizon records by instant
  // also handles all-day events and explicit offsets consistently.
  if (!editor && section==='events') {
    const after=cursor===undefined?null:decodeCursor(cursor);
    if (after && typeof after[0]!=='number') return fail(400,'Invalid event cursor');
    const eventBase=db.collection(root(destination)+'/published')
      .orderBy('content.event.endsAt','asc').orderBy(FieldPath.documentId(),'asc').limit(100);
    const floor=new Date(Date.parse(day)-2*86400000).toISOString().slice(0,10);
    let scan=archive==='1'?eventBase:eventBase.startAt(floor);
    while (true) {
      const batch=await scan.get();
      for (const doc of batch.docs) {
        const data=doc.data();
        if (data.destination!==destination || (lang && data.content?.locale!==lang)) continue;
        const article=publicLifestyleArticle(doc.id,data,now,archive==='1');
        if (!article || (topic && article.topic!==topic) || !matchItem(storyItem(article),'events',filters,day,island)) continue;
        const start=eventStartKey(article);
        if (!Number.isFinite(start)) continue;
        if(after&&(start<(after[0] as number)||(start===after[0]&&article.id<=after[1]))) continue;
        articles.push(article);
      }
      if(batch.size<100)break;
      scan=eventBase.startAfter(batch.docs.at(-1)!);
    }
    articles.sort((a,b)=>eventStartKey(a)-eventStartKey(b)||(a.id<b.id?-1:a.id>b.id?1:0));
    const result=articles.slice(0,limit),last=result.at(-1);
    return {articles:result,nextCursor:articles.length>limit&&last?encodeCursor(eventStartKey(last),last.id):null};
  }
  const pageSize=Math.min(100,Math.max(24,limit+1));
  const base=db.collection(root(destination)+(editor?'/drafts':'/published'))
    .orderBy(time,'desc').orderBy(FieldPath.documentId(),'desc').limit(pageSize);
  let page=cursor===undefined ? base : base.startAfter(...decodeCursor(cursor));
  let nextCursor:string|null=null;
  // A limit on unfiltered documents previously made later languages inaccessible.
  // Continue the ordered scan until one extra eligible result or the actual end.
  while (true) {
    const batch=await page.get();
    for (const doc of batch.docs) {
      const data=doc.data();
      if (data.destination!==destination || (lang && data.content?.locale!==lang)) continue;
      const article=editor ? editorView(doc.id,data,editor) : publicLifestyleArticle(doc.id,data,now,archive==='1');
      // An exact editorial topic and a grouped public section are distinct filters.
      if (!article || (topic && article.topic!==topic)) continue;
      if ((section || filters.size) && !matchItem(storyItem(article),String(section||''),filters,day,island)) continue;
      if (articles.length===limit) return {articles,nextCursor};
      articles.push(article);
      if (articles.length===limit) nextCursor=encodeCursor(data[time],doc.id);
    }
    if (batch.size<pageSize) return {articles,nextCursor:null};
    page=base.startAfter(batch.docs.at(-1)!);
  }
}

export function listLifestyleStories(db:Firestore,destination:string,query:Record<string,unknown>={}) {
  return listArticles(db,destination,query);
}

export async function findLifestyleStory(db:Firestore,destination:string,locale:string,slug:string) {
  if (!destinations.has(destination) || (locale!=='ru' && locale!=='en') || !slugPattern.test(slug) || slug.length>128) return null;
  const published=db.collection(root(destination)+'/published');
  const now=Date.now();
  async function bySlug(language:string) {
    const slot=await db.doc(root(destination)+'/slugs/'+language+'-'+slug).get();
    const id=slot.get('articleId');
    // Existing imports made before the slug registry may have no slot.
    const doc=typeof id==='string' && idPattern.test(id) ? await published.doc(id).get() :
      (await published.where('content.slug','==',slug).get()).docs.find(d=>d.get('content.locale')===language);
    if (!doc?.exists || doc.get('destination')!==destination || doc.get('content.locale')!==language || doc.get('content.slug')!==slug) return null;
    return publicLifestyleArticle(doc.id,doc.data()!,now,true);
  }
  const article=await bySlug(locale);
  if (!article) return null;
  const other=locale==='en'?'ru':'en';
  const alternates:Partial<Record<'ru'|'en',string>>={[locale]:article.slug};
  if (article.storyId) {
    const siblings=await published.where('content.storyId','==',article.storyId).get();
    for (const doc of siblings.docs) {
      const candidate=publicLifestyleArticle(doc.id,doc.data(),now,true);
      if (candidate?.destination===destination && candidate.locale===other) alternates[other]=candidate.slug;
    }
  }
  return {article,alternates};
}
