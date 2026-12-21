import {track} from '../utils/analytics';
import type {Destination, Item} from './edition';
import type {LifestyleArticle} from './lifestyle';

const excluded=/medical|safety|help|incident|emergency|health|visa|immigration|legal|dispute|здоров|помощ|дтп|безопас|виз[аы]|иммигр|спор(?!т)|медицин|юр(ист|идич)|врач|больниц|hospital|doctor|lawyer/i;
export const sensitiveArticle=(a:LifestyleArticle)=>excluded.test([a.topic,...(a.tags||[]),a.title].join(' '));
export function editionAction(destination:Destination,kind:'edition'|'read'|'save'|'market'|'supply'|'map',article?:LifestyleArticle) {
  if(navigator.doNotTrack==='1'||(navigator as any).globalPrivacyControl||article&&sensitiveArticle(article))return;
  // Only an opaque CMS id can be associated with the existing campaign session.
  const ref=article?.id && /^[a-f0-9-]{20,64}$/i.test(article.id)?article.id:undefined;
  track('editorial',{destination,kind,project:ref});
}
export const savedKey=(destination:Destination)=>'myuno:lifestyle:saved:'+destination;
export function savedItems(destination:Destination):string[] {
  try {
    const items=JSON.parse(localStorage.getItem(savedKey(destination))||'[]');
    return Array.isArray(items)?items.filter(v=>typeof v==='string').slice(0,100):[];
  } catch{return []}
}
export function rememberStory(key:Item['key'],pages=1) {
  history.replaceState({...history.state,editionReturn:{key,pages,y:window.scrollY}},'');
}
export function restoreStory() {
  const previous=history.state?.editionReturn;
  if(!previous || typeof previous.key!=='string')return;
  const element=Array.from(document.querySelectorAll<HTMLElement>('[data-edition-item]')).find(node=>node.dataset.editionItem===previous.key);
  if(!element)return;
  const link=element.querySelector('a');
  window.scrollTo({top:previous.y,behavior:'instant'});
  const rect=element.getBoundingClientRect();
  if(rect.top<0||rect.top>=innerHeight)element.scrollIntoView({block:'center',behavior:'instant'});
  link?.focus({preventScroll:true});
  history.replaceState({...history.state,editionReturn:undefined},'');
}
