import { eventCategories, type LifestyleArticle } from '../src/domain/lifestyle';
import { validLifestyleAssetReference } from './lifestyleMedia';

const kinds = ['guide','news','event','review','itinerary','shortlist','interview','video','feature'] as const;
const eventStatuses = ['scheduled','postponed','cancelled'] as const;
export type LifestyleContent = Omit<LifestyleArticle,
  'id'|'destination'|'revision'|'status'|'updatedAt'|'publishedAt'|'eventPast'|'media'|'kind'> & {
  kind: typeof kinds[number];
  media: (LifestyleArticle['media'][number] & {assetId?:string})[];
  visitEvidence?:string; owner?:string; reviewNote?:string; question?:string; checkedBy?:string;
};

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const idPattern = /^[a-zA-Z0-9_-]{1,128}$/;
export const only = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every(k => keys.includes(k));
const plain = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length <= max && !/[<>\u0000-\u0008]/.test(v);
const row = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const https = (v: unknown, video = false) => {
  if (!plain(v, 4096)) return false;
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    if (!video) return true;
    const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) :
      ['youtube.com','www.youtube.com'].includes(u.hostname) && u.pathname === '/watch' ? u.searchParams.get('v') : null;
    return !!id && /^[A-Za-z0-9_-]{11}$/.test(id);
  } catch { return false; }
};
const day = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10) === v;
const instant = (v: unknown): v is string => typeof v === 'string' && day(v.slice(0,10))
  && /^.{10}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v)
  && Number.isFinite(Date.parse(v));
const optional = (value:unknown, validator: (value:unknown)=>boolean) =>
  value === undefined || value === '' || validator(value);

const privateFields = {owner:160, question:500, checkedBy:160, reviewNote:3000, visitEvidence:3000};
const textFields = {
  ...privateFields,
  disclosure:1000, correction:3000, venue:250, cost:250,
  organizer:160, ageRange:40,
};
const keys = ['locale','slug','title','summary','body','topic','audience','kind','area','author','checkedAt',
  'sources','media','relatedCategories','event','storyId','publishAt','expiresAt','nextReviewAt',
  'tags','mapUrl','eventCategory','coordinates','isFree','registrationRequired','bookableOfferingId','sourceId','eventStatus',
  ...Object.keys(textFields)];
const mediaKeys = ['kind','url','alt','license','transcript','assetId','caption','capturedAt','credit','poster','durationSeconds'];

function validContent(value: unknown, draft:boolean): value is LifestyleContent {
  if (!row(value) || !only(value, keys)) return false;
  const c = value;
  const required = (s: unknown, max:number) => plain(s,max) && (draft || !!s.trim());
  const tags = (v:unknown, max:number) => Array.isArray(v) && v.length <= 12 && v.every(x=>required(x,max));
  if (!['ru','en'].includes(c.locale) || !kinds.includes(c.kind)
    || !plain(c.slug,128) || (!draft && !slugPattern.test(c.slug))
    || !required(c.title,160) || !required(c.summary,500) || !required(c.body,50000) || !required(c.topic,120)
    || !plain(c.area,120) || !required(c.author,160) || (!(draft && c.checkedAt==='') && !day(c.checkedAt))
    || !tags(c.audience,80) || !tags(c.relatedCategories,120) || (c.tags!==undefined && !tags(c.tags,80))) return false;
  for (const [key,size] of Object.entries(textFields)) if (c[key] !== undefined && !plain(c[key],size)) return false;
  if (!optional(c.storyId, x=>typeof x==='string' && idPattern.test(x))
    || !optional(c.sourceId, x=>typeof x==='string' && idPattern.test(x))
    || !optional(c.bookableOfferingId, x=>typeof x==='string' && idPattern.test(x))
    || !optional(c.eventCategory, x=>typeof x==='string' && (eventCategories as readonly string[]).includes(x))
    || !optional(c.eventStatus, x=>typeof x==='string' && (eventStatuses as readonly string[]).includes(x))
    || (c.isFree !== undefined && typeof c.isFree !== 'boolean')
    || (c.registrationRequired !== undefined && typeof c.registrationRequired !== 'boolean')
    || !optional(c.mapUrl, https) || !optional(c.nextReviewAt,day)
    || !optional(c.publishAt,instant) || !optional(c.expiresAt,instant)
    || (!draft && c.publishAt && c.expiresAt && Date.parse(c.publishAt) >= Date.parse(c.expiresAt))) return false;
  if (c.coordinates !== undefined) {
    if (!row(c.coordinates) || !only(c.coordinates, ['lat','lng'])) return false;
    const { lat, lng } = c.coordinates;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)
      || lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  }
  if (!Array.isArray(c.sources) || (!draft && !c.sources.length) || c.sources.length>20 ||
    !c.sources.every(s=>row(s) && only(s,['title','url']) && required(s.title,200) &&
      ((draft && s.url==='') || https(s.url)))) return false;
  if (!Array.isArray(c.media) || c.media.length>30 || !c.media.every(m=>{
    if (!row(m) || !only(m,mediaKeys) || !['image','pdf','video'].includes(m.kind)) return false;
    if (m.assetId !== undefined) {
      if (!['phuket','bali'].some(dest=>validLifestyleAssetReference(m,dest)) || m.kind==='video') return false;
    } else if (!(draft && m.url==='') && !https(m.url, m.kind==='video')) return false;
    return required(m.alt,500) && required(m.license,1000) &&
      (m.kind==='video' ? required(m.transcript??'',30000) : optional(m.transcript,x=>plain(x,30000))) &&
      optional(m.caption,x=>plain(x,1000)) && optional(m.credit,x=>plain(x,300)) &&
      optional(m.capturedAt,day) && optional(m.poster,https) &&
      (m.durationSeconds===undefined || (Number.isSafeInteger(m.durationSeconds) && m.durationSeconds>0 && m.durationSeconds<=86400));
  })) return false;
  if (!draft && c.kind==='video' && !c.media.some(m=>m.kind==='video')) return false;
  if (!draft && c.kind==='review' && !required(c.visitEvidence,3000)) return false;
  if (c.event!==undefined) {
    if (!row(c.event) || !only(c.event,['startsAt','endsAt','coordinates'])) return false;
    const {startsAt,endsAt,coordinates} = c.event;
    if (coordinates!==undefined && (!row(coordinates)||!only(coordinates,['lat','lng'])||
      !Number.isFinite(coordinates.lat)||!Number.isFinite(coordinates.lng)||Math.abs(coordinates.lat)>90||Math.abs(coordinates.lng)>180)) return false;
    const validDate = (time:unknown) => day(time) || instant(time) || (draft && time==='');
    if (!validDate(startsAt) || !validDate(endsAt)) return false;
    if (!draft && (day(startsAt) !== day(endsAt) || Date.parse(endsAt)<Date.parse(startsAt))) return false;
  }
  return draft || c.kind!=='event' || !!c.event;
}

export const validLifestyleContent = (value: unknown): value is LifestyleContent => validContent(value,false);

// Incomplete private revisions stay editable. Never derive document paths from a working slug.
export function normalizeDraft(value:unknown) {
  if (!row(value)) return null;
  const content = {locale:'ru', slug:'', title:'', summary:'', body:'', topic:'', audience:[], kind:'guide',
    area:'', author:'', checkedAt:'', sources:[], media:[], relatedCategories:[], ...value};
  return validContent(content,true) ? content : null;
}

export function localDay(destination:string, now:number) {
  // Both supported islands have year-round fixed UTC offsets.
  return new Date(now + (destination==='bali'?8:7)*3600000).toISOString().slice(0,10);
}

// Editorial topics and tags, not free-text guesses about medical or legal advice.
const sensitiveTopics = new Set([
  'safety','health','medical','legal','immigration','visa','visas','emergency',
  'безопасность','здоровье','медицина','право','иммиграция','виза','визы','экстренная помощь',
]);
export function needsSafetyReview(content:LifestyleContent,destination:string,now:number) {
  return !!content.nextReviewAt && content.nextReviewAt<=localDay(destination,now) &&
    [content.topic,...(content.tags??[])].some(topic=>sensitiveTopics.has(topic.trim().toLowerCase()));
}

export function pastEvent(content:LifestyleContent,destination:string,now:number) {
  if (content.kind!=='event' || !content.event) return false;
  const {endsAt}=content.event;
  return day(endsAt) ? endsAt<localDay(destination,now) : Date.parse(endsAt)<=now;
}
