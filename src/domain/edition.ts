import {editionTrip, withEditionTrip} from './editionTrip';
import { canonicalArea, areaKey } from './areaNames';
import { customerHref, supplierHref } from './invite';
import { marketNames, salesName } from './marketCopy';
import { niches, type Hub } from './marketHubs';
import { lifestyleArticleUrl, lifestyleRank, safeLifestyleUrl, type LifestyleArticle } from './lifestyle';
import type { lifestyleGuides } from './lifestyleGuides';

export type Destination = 'phuket' | 'bali';
export type Language = 'ru' | 'en';
export const sections = {
  today: ['Сегодня и в выходные', 'Today & Weekend'],
  food: ['Еда и напитки', 'Eat & Drink'],
  things: ['Чем заняться', 'Things to Do'],
  areas: ['Районы', 'Neighbourhoods'],
  living: ['Жизнь на острове', 'Living Here'],
} as const;
export type Section = keyof typeof sections;
export const sectionIds = Object.keys(sections) as Section[];
export const formats: Record<string, [string,string]> = {
  guide:['Гид','Guide'], review:['Обзор','Review'], news:['Новости','News'], event:['Событие','Event'],
  interview:['Интервью','Interview'], feature:['Репортаж','Feature'], itinerary:['Маршрут','Itinerary'],
  shortlist:['Подборка','Shortlist'], video:['Видео','Video'],
};
export function sectionFor(topic: string, kind: string): Section {
  if (kind === 'news' || kind === 'event') return 'today';
  switch (topic.toLowerCase()) {
    case 'food': case 'dining': case 'restaurants': return 'food';
    case 'areas': case 'civic': case 'neighbourhoods': case 'neighborhoods': return 'areas';
    case 'owners': case 'living': case 'schools': case 'family': case 'property': case 'moving': return 'living';
    case 'news': case 'today': case 'weekend': case 'events': return 'today';
    default: return 'things';
  }
}
export function editionDay(dest:Destination, now=new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone:dest==='phuket'?'Asia/Bangkok':'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit' }).formatToParts(now);
  return ['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');
}
export function readableDate(date:string, lang:Language, dest:Destination, full=false) {
  if(!Number.isFinite(Date.parse(date))) return '';
  const instant = date.length>10;
  return new Date(date).toLocaleString(lang==='ru'?'ru-RU':'en-GB',{
    timeZone:dest==='phuket'?'Asia/Bangkok':'Asia/Makassar',day:'numeric',month:full?'long':'short',year:'numeric',
    ...(full ? {weekday:'long'} : {}), ...(instant?{hour:'2-digit',minute:'2-digit'}:{})
  });
}
export type Item = {
  key:string; title:string; summary:string; href:string; section:Section; area:string;
  image?:string; alt?:string; article?:LifestyleArticle; guideId?:string;
};
export const guideItem=(guide:ReturnType<typeof lifestyleGuides>[number]):Item=>({
  ...guide,key:'guide-'+guide.id,guideId:guide.id,
});
export function storyItem(article:LifestyleArticle):Item {
  const photo=article.media.find(m=>m.kind==='image' && safeLifestyleUrl(m.url));
  return {
    key:'article-'+article.id, title:article.title, summary:article.summary,
    href:lifestyleArticleUrl(article), section:sectionFor(article.topic,article.kind),
    area:article.area, image:photo?.url, alt:photo?.alt, article,
  };
}
export function isArticle(value:unknown,destination:Destination,lang:Language):value is LifestyleArticle {
  const a=value as LifestyleArticle;
  return Boolean(a && a.status==='published' && a.destination===destination && a.locale===lang &&
    typeof a.id==='string' && typeof a.slug==='string' && /^[\w-]{1,128}$/.test(a.id) && /^[a-z0-9-]{1,128}$/.test(a.slug) &&
    [a.title,a.summary,a.topic,a.body,a.kind,a.area,a.author,a.checkedAt].every(v=>typeof v==='string') &&
    [a.media,a.sources,a.audience,a.relatedCategories].every(Array.isArray));
}

// Event categories are editorial tags, not a parallel inventory or translated free text.
export const eventCategories = {
  'event:family':['Детям','Kids & family'],
  'event:music':['Музыка и концерты','Music & concerts'],
  'event:food':['Гастрономия','Food & drink'],
  'event:market':['Ярмарки и рынки','Markets & fairs'],
  'event:sport':['Спорт','Sport'],
  'event:art':['Искусство и культура','Arts & culture'],
  'event:workshop':['Мастер-классы','Workshops'],
  'event:community':['Сообщество','Community'],
  'event:nightlife':['Ночная жизнь','Nightlife'],
} as const;
export const eventFilters = ['eventDate','eventCategory','family','free','indoor'] as const;
export const filterKeys = ['q','audience','area','kind','when','saved',...eventFilters] as const;
export const validEventDay=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export const eventHref=(dest:Destination,lang:Language,filters=new URLSearchParams())=>editionHref(dest,lang,'events',filters);
export function eventStartKey(a:LifestyleArticle) {
  const start=a.event?.startsAt||'';
  return Date.parse(start.length===10?start+'T00:00:00'+(a.destination==='phuket'?'+07:00':'+08:00'):start);
}
export function editionFilters(params:URLSearchParams) {
  const result=new URLSearchParams();
  filterKeys.forEach(k=>{const value=params.get(k)?.trim(); if(value)result.set(k,value.slice(0,100))});
  return result;
}
export function isUpcomingEvent(article: LifestyleArticle, day: string, destination: Destination) {
  if (article.kind !== 'event' || !article.event) return false;
  if (article.eventPast || article.eventStatus === 'cancelled') return false;
  const ends = article.event.endsAt;
  const endDay = ends.length === 10 ? ends : editionDay(destination, new Date(ends));
  return endDay >= day;
}
export function isEventFree(article?: LifestyleArticle) {
  if (!article) return false;
  if (article.isFree === true) return true;
  if (article.tags?.some((t) => t.toLowerCase() === 'free')) return true;
  return false;
}
export function eventNeedsRegistration(article?: LifestyleArticle) {
  if (!article) return false;
  if (article.registrationRequired === true) return true;
  return !!article.tags?.some((t) => t.toLowerCase() === 'reservation');
}
export function withinPeriod(item:Item, when:string, day:string, destination:Destination) {
  if(!when)return true;
  const a=item.article;
  const tags=a?.tags?.map(t=>t.toLowerCase())||[];
  if (when==='family')return tags.includes('family') || tags.includes('event:family') || a?.eventCategory==='family' || !!a?.audience.some(v=>/^famil(y|ies)$/i.test(v)) || a?.topic==='family' || ['phuket-school-shortlist','phuket-kata-morning'].includes(item.guideId||'');
  if (when==='free')return isEventFree(a);
  if (when==='reservation')return eventNeedsRegistration(a);
  if (['indoor','accessible'].includes(when))return tags.includes(when);
  const exactDate = /^\d{4}-\d{2}-\d{2}$/.test(when);
  if (!a?.event || a.eventPast || a.eventStatus === 'cancelled' || (!exactDate && !['weekend','today','tomorrow','week'].includes(when))) return false;
  const offset=(6-new Date(day+'T12:00:00Z').getUTCDay()+7)%7;
  const plus=(n:number)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
  const start=exactDate?when:when==='weekend'?plus(offset===6?0:offset):when==='tomorrow'?plus(1):day;
  const end=exactDate?when:when==='weekend'?plus(offset===6?0:offset+1):when==='week'?plus(6):start;
  const local=(date:string)=>date.length===10?date:editionDay(destination,new Date(date));
  return local(a.event.startsAt)<=end && local(a.event.endsAt)>=start;
}
export function matchItem(item:Item, topic:string, params:URLSearchParams, day:string, destination:Destination) {
  const a=item.article;
  if(topic==='events'){
    if(a?.kind!=='event'||!a.event)return false;
  }else if(topic && (sectionIds.includes(topic as Section)?item.section!==topic:a?.topic!==topic))return false;
  if(eventFilters.some(k=>params.has(k)) && (a?.kind!=='event'||!a.event||a.eventPast))return false;
  const date=params.get('eventDate');
  if(date){
    if(!validEventDay(date)||!withinPeriod(item,'today',date,destination))return false;
  }
  const category=params.get('eventCategory');
  if(category&&(!Object.hasOwn(eventCategories,category)||!(a?.tags?.includes(category)||a?.eventCategory===category.slice(6))))return false;
  for(const flag of ['family','free','indoor']){
    if(params.has(flag)&&(params.get(flag)!=='1'||!withinPeriod(item,flag,day,destination)))return false;
  }
  if(params.get('area') && areaKey(params.get('area')!)!==areaKey(item.area))return false;
  if(params.get('kind') && params.get('kind')!==(a?.kind||'guide'))return false;
  if(params.get('audience') && !a?.audience.includes(params.get('audience')!))return false;
  const cat=params.get('cat');
  if(cat && a?.eventCategory!==cat && !(a?.tags||[]).map(t=>t.toLowerCase()).includes(cat.toLowerCase()))return false;
  const q=params.get('q');
  if(q && !lifestyleRank(canonicalArea([item.title,item.summary,item.area,a?.body,a?.venue,a?.organizer,a?.topic,a?.eventCategory,...(a?.tags||[])].join(' ')),canonicalArea(q)))return false;
  return withinPeriod(item,date?'':params.get('when')||'',day,destination);
}

// Supplier URLs are chosen by the application. Editorial text can never supply a contact or a checkout URL.
export function editionLink(key:string,destination:Destination,lang:Language,area='',context?:URLSearchParams) {
  const hubNames:Partial<Record<string,Hub>>={stays:'stays',services:'services',experiences:'experiences',property:'investments',investments:'investments'};
  const niche=niches.find(n=>n[1]===(key==='cars'?'car-rental':key));
  const market=niche || (Object.hasOwn(hubNames,key)?hubNames[key]:undefined);
  const ru=lang==='ru';
  if (key==='owners'||key==='managed'||key==='sales') {
    return {href:supplierHref(destination,lang,key==='owners'?'stays':key),
      label:key==='managed'?(ru?'Подключить объекты УК':'List a managed portfolio'):key==='sales'?(ru?'Предложить объект на продажу':'List a property for sale'):(ru?'Разместить жильё':'List a home')};
  }
  if (!market) return;
  const url=new URL(customerHref(destination,lang,market),'https://local.invalid');
  if (area && key==='stays' && !/^(phuket|пхукет|весь пхукет|bali|бали)$/i.test(area.trim())) {
    const name=canonicalArea(area);
    url.searchParams.set('area',name);
    url.searchParams.set('stayAreas',JSON.stringify([name]));
  }
  const tab=url.searchParams.get('tab');
  if(context&&(tab==='stays'||tab==='experiences')){
    editionTrip(context,destination,tab).forEach((v,k)=>url.searchParams.set(k,v));
  }
  const label=niche?niche[ru?2:3]:key==='stays'?marketNames.stays[ru?'ru':'en']:key==='services'?marketNames.services[ru?'ru':'en']:key==='experiences'?marketNames.experiences[ru?'ru':'en']:salesName[ru?'ru':'en'];
  return {href:url.pathname+url.search,label};
}

export function routeState(path:string,search:string) {
  const params=new URLSearchParams(search);
  const parts=path.replace(/\/$/,'').split('/');
  let topic='';
  if(parts[3]==='category') {
    try{topic=decodeURIComponent(parts[4]||'')}catch{topic=''}
  } else if(parts[3]==='articles' || (!params.has('view') && !params.has('read'))) {
    topic=params.get('topic')||params.get('section')||'';
  }
  return {params,topic,archive:parts[3]==='archive',slug:parts[3]==='articles'?parts[4]:undefined};
}
export const editionHref=(dest:Destination,lang:Language,topic='',filters=new URLSearchParams(),archive=false)=>{
  const path='/lifestyle/'+dest+(archive?'/archive':topic?'/category/'+encodeURIComponent(topic):'');
  const params=editionFilters(filters);
  params.set('lang',lang);
  return withEditionTrip(path+'?'+params,editionTrip(filters,dest));
};
