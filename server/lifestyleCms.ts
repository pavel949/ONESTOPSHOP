import {validLifestyleAssetReference,assertLifestyleAssetReferences,assertLifestyleMediaForPublication} from './lifestyleMedia';
import type { Express, Request } from 'express';
import { isDeepStrictEqual } from 'node:util';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { ledgerDb, requireUser, BOOTSTRAPPED_ADMIN_EMAIL } from './ledger';

type Actor = { uid: string; email?: string };
type Role = 'author' | 'publisher' | 'admin';
export type LifestyleContent = {
  locale: 'ru' | 'en'; slug: string; title: string; summary: string; body: string;
  topic: string; audience: string[]; kind: 'guide' | 'news' | 'event' | 'review';
  area: string; author: string; checkedAt: string;
  sources: { title: string; url: string }[];
  media: { kind: 'image' | 'pdf' | 'video'; url: string; alt: string; license: string; transcript?: string; assetId?: string }[];
  relatedCategories: string[]; visitEvidence?: string;
  event?: { startsAt: string; endsAt: string };
};
const idPattern = /^[a-zA-Z0-9_-]{1,128}$/;
const destinations = new Set(['phuket', 'bali']);
const fail = (status: number, message: string): never => { throw Object.assign(new Error(message), { status }); };
const plain = (v: unknown, max: number, min = 0): v is string => typeof v === 'string' && v.length >= min && v.length <= max && !/[<>\u0000-\u0008]/.test(v);
const https = (v: unknown): v is string => { try { const u = new URL(String(v)); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const youtube=(v:unknown)=>{try{const u=new URL(String(v));const id=u.hostname==='youtu.be'?u.pathname.slice(1):['youtube.com','www.youtube.com'].includes(u.hostname)&&u.pathname==='/watch'?u.searchParams.get('v'):null;return u.protocol==='https:'&&!!id&&/^[A-Za-z0-9_-]{11}$/.test(id);}catch{return false;}};
const day = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const only = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every(k => keys.includes(k));

export function validLifestyleContent(value: unknown): value is LifestyleContent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const c = value as Record<string, any>;
  if (!only(c, ['locale','slug','title','summary','body','topic','audience','kind','area','author','checkedAt','sources','media','relatedCategories','visitEvidence','event'])) return false;
  if (!['ru','en'].includes(c.locale) || typeof c.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.slug) || c.slug.length > 128 ||
    !plain(c.title,160,1) || !plain(c.summary,500,1) || !plain(c.body,50000,1) || !plain(c.topic,120,1) ||
    !plain(c.area,120) || !plain(c.author,160,1) || !day(c.checkedAt) || !['guide','news','event','review'].includes(c.kind)) return false;
  if (!Array.isArray(c.audience) || c.audience.length > 12 || !c.audience.every((x: unknown) => plain(x,80,1)) ||
    !Array.isArray(c.relatedCategories) || c.relatedCategories.length > 12 || !c.relatedCategories.every((x: unknown) => plain(x,120,1))) return false;
  if (!Array.isArray(c.sources) || !c.sources.length || c.sources.length > 20 || !c.sources.every((s: any) => s && typeof s === 'object' && !Array.isArray(s) && only(s,['title','url']) && plain(s.title,200,1) && https(s.url))) return false;
  if (!Array.isArray(c.media) || c.media.length > 30 || !c.media.every((m: any) => m && typeof m === 'object' && !Array.isArray(m) && only(m,['kind','url','alt','license','transcript','assetId']) &&
    ['image','pdf','video'].includes(m.kind) && (m.assetId===undefined?https(m.url):['phuket','bali'].some(destination=>validLifestyleAssetReference(m,destination))) && plain(m.alt,500,1) && plain(m.license,1000,1) &&
    (m.transcript === undefined || plain(m.transcript,30000)) && (m.kind !== 'video' || (!m.assetId&&youtube(m.url)&&plain(m.transcript,30000,1))))) return false;
  if (c.visitEvidence !== undefined && !plain(c.visitEvidence,3000,1)) return false;
  if (c.kind === 'review' && !plain(c.visitEvidence,3000,1)) return false;
  if (c.event !== undefined && (!c.event || typeof c.event !== 'object' || Array.isArray(c.event) || !only(c.event,['startsAt','endsAt']) || !day(c.event.startsAt) || !day(c.event.endsAt) || c.event.endsAt < c.event.startsAt)) return false;
  return c.kind !== 'event' || !!c.event;
}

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
export function publicLifestyleArticle(id: string, d: Record<string, any>) {
  // Explicit projection never leaks lastEditor, reviewer identities, or private revision history.
  if (d.status !== 'published' || !validLifestyleContent(d.content) || d.content.media.some((m:any)=>m.assetId||/\/api\/(?:editorial\/)?lifestyle\/[^/]+\/media\//.test(m.url))) return null;
  const { visitEvidence: _privateVisitEvidence, ...content } = d.content;
  return editorialArticle(id, { ...d, content });
}

export async function saveLifestyleArticle(db: Firestore, actor: Actor, destination: string, id: string, input: any) {
  if (!destinations.has(destination) || !idPattern.test(id)) fail(400,'Invalid article path');
  if (!input || typeof input !== 'object' || Array.isArray(input) || !only(input,['expectedRevision','action','content']) || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 || !['draft','review','publish','archive'].includes(input.action)) fail(400,'Invalid revision or action');
  if (!validLifestyleContent(input.content)) fail(400,'Invalid editorial content');
  const draft = db.doc(root(destination) + '/drafts/' + id);
  const published = db.doc(root(destination) + '/published/' + id);
  await db.runTransaction(async tx => {
    const role = await lifestyleRole(db,actor,destination,tx);
    if (!role) fail(403,'Editorial access required');
    if (['publish','archive'].includes(input.action) && role === 'author') fail(403,'Publisher required');
    const current = await tx.get(draft), live = await tx.get(published);
    const prior = current.data();
    const slugRef = db.doc(root(destination) + '/slugs/' + input.content.locale + '-' + input.content.slug);
    const slot = await tx.get(slugRef);
    if (input.action === 'publish' && slot.exists && slot.get('articleId') !== id) fail(409,'This locale and slug are already published');
    if (live.exists && input.action === 'publish' && (live.get('content.slug') !== input.content.slug || live.get('content.locale') !== input.content.locale)) fail(409,'Published URL is immutable; create a new article');
    if ((prior?.revision ?? 0) !== input.expectedRevision) fail(409,'Article changed; reload before saving');
    if (input.action === 'publish' && (prior?.status !== 'review' || prior.lastEditor === actor.uid)) fail(409,'A different publisher must review this revision');
    if (input.action === 'publish' && !isDeepStrictEqual(prior.content, input.content)) fail(409,'Save changes and submit for review first');
    if (input.action === 'archive' && !live.exists) fail(409,'No published article to archive');
    if (input.content.checkedAt > new Date().toISOString().slice(0,10)) fail(400,'Verification date cannot be in the future');
    await assertLifestyleAssetReferences(db,destination,input.content.media,tx);
    if(input.action==='publish')await assertLifestyleMediaForPublication(db,destination,input.content.media,tx);
    const revision = input.expectedRevision + 1;
    const status = input.action === 'draft' ? 'draft' : input.action === 'review' ? 'review' : input.action === 'publish' ? 'published' : 'archived';
    const record = { destination, content: input.content, revision, status, updatedAt: FieldValue.serverTimestamp(),
      publishedAt: live.get('publishedAt') ?? prior?.publishedAt ?? null,
      lastEditor: ['draft','review'].includes(input.action) ? actor.uid : prior?.lastEditor ?? actor.uid };
    if (input.action === 'publish') record.publishedAt = live.get('publishedAt') ?? prior?.publishedAt ?? FieldValue.serverTimestamp();
    tx.set(draft,record);
    tx.create(draft.collection('revisions').doc(String(revision)), { ...record, actor: actor.uid, action: input.action });
    tx.create(draft.collection('events').doc(String(revision)), { revision, actor: actor.uid, action: input.action, at: FieldValue.serverTimestamp() });
    if (input.action === 'publish') tx.set(slugRef,{articleId:id});
    if (input.action === 'publish') tx.set(published, { destination, content: input.content, revision, status:'published', updatedAt: FieldValue.serverTimestamp(), publishedAt:record.publishedAt });
    if (input.action === 'archive') tx.delete(published);
  });
  return editorialArticle(id,(await draft.get()).data()!);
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
  app.get(base + '/articles',handle(async(req,db) => ({articles:(await db.collection(root(String(req.params.destination)) + '/drafts').limit(200).get()).docs.map(d => editorialArticle(d.id,d.data()))})));
  app.get(base + '/articles/:id',handle(async(req,db) => {
    if (!idPattern.test(String(req.params.id))) fail(400,'Invalid article id');
    const d=await db.doc(root(String(req.params.destination))+'/drafts/'+req.params.id).get();
    if (!d.exists) fail(404,'Article not found');
    return {article:editorialArticle(d.id,d.data()!)};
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
  app.get('/api/lifestyle/:destination/articles',handle(async(req,db) => ({articles:(await db.collection(root(String(req.params.destination))+'/published').limit(200).get()).docs.map(d=>publicLifestyleArticle(d.id,d.data())).filter(Boolean)}),false));
  app.get('/api/lifestyle/:destination/articles/:id',handle(async(req,db) => {
    if (!idPattern.test(String(req.params.id))) fail(400,'Invalid article id');
    const d=await db.doc(root(String(req.params.destination))+'/published/'+req.params.id).get();
    const article=d.exists ? publicLifestyleArticle(d.id,d.data()!) : null;
    if (!article) fail(404,'Article not found'); return {article};
  },false));
}
