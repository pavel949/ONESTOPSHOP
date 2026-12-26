export const editorialByline = 'myUNO Editorial';
// Resolve only the former house byline. Keep signed articles and stored revisions intact.
export function publicByline(author: string) {
  return author === 'OneStopShop Editorial' ? editorialByline : author;
}

export const lifestyle = {
  home: { path: '/lifestyle', label: 'Lifestyle', ru: 'Lifestyle: жизнь на островах', en: 'Lifestyle: island life', introRu: 'Места, открытия, идеи на выходные и вопросы, которые меняют жизнь на островах.', introEn: 'Places to go, new openings, weekend ideas and the questions shaping island life.' },
  phuket: { path: '/lifestyle/phuket', label: 'Phuket Lifestyle', ru: 'Жизнь на Пхукете', en: 'Living in Phuket', introRu: 'Рыбные рестораны, семейные маршруты, районы и городская среда. Практические советы и отдельный взгляд на то, как меняется Пхукет.', introEn: 'Seafood, family days out, neighbourhoods and urban life. Practical guides and perspectives on how Phuket is changing.' },
  bali: { path: '/lifestyle/bali', label: 'Bali Lifestyle', ru: 'Жизнь на Бали', en: 'Living in Bali', introRu: 'Семейные маршруты, районы, еда и повседневная жизнь на Бали.', introEn: 'Family itineraries, neighbourhoods, food and everyday life in Bali.' },
} as const;
export type LifestylePageId = keyof typeof lifestyle;
export function lifestylePage(path: string): LifestylePageId | null {
  const clean = path.replace(/\/$/, '');
  if (/^\/lifestyle\/(phuket|bali)\/(?:articles\/[a-z0-9-]+|category\/[^/]+|archive)$/.test(clean)) return clean.split('/')[2] as LifestylePageId;
  return (Object.keys(lifestyle) as LifestylePageId[]).find(id => lifestyle[id].path === clean) ?? null;
}
const topicAliases = new Map([
  ['food','Рестораны'], ['family','Школы'], ['weekend','Отдых'], ['civic','Планы развития'], ['news','Новость'], ['owners','Собственникам'],
]);
export function lifestyleFilter(url:URL) {
  return { q: (url.searchParams.get('q') || '').slice(0, 100), group:topicAliases.has(url.searchParams.get('section') || '') ? url.searchParams.get('section')! : '', view: ['photos','tools'].includes(url.searchParams.get('view') || '') ? url.searchParams.get('view')! : '' };
}
export const lifestyleTopic = (group:string) => topicAliases.get(group) || '';
export const lifestyleRank = (title:string, query:string) => {
  const norm=(v:string)=>v.normalize('NFKC').toLocaleLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const n=norm(title), q=norm(query);
  if(!q)return 0;
  if(n===q)return 100;
  return (n.startsWith(q)?30:n.includes(q)?15:0)+q.split(' ').filter(w=>n.split(' ').some(token=>token.startsWith(w))).length*3;
};
export const eventCategories = [
  'music',
  'family',
  'sports',
  'food',
  'culture',
  'wellness',
  'market',
  'nightlife',
  'community',
] as const;
export type EventCategory = (typeof eventCategories)[number];
export const eventCategoryLabels: Record<EventCategory, [ru: string, en: string]> = {
  music: ['Музыка и концерты', 'Music & live'],
  family: ['С детьми', 'Family & kids'],
  sports: ['Спорт и активность', 'Sports & active'],
  food: ['Гастрономия', 'Food & dining'],
  culture: ['Культура и искусство', 'Culture & art'],
  wellness: ['Спа и велнес', 'Wellness & yoga'],
  market: ['Ярмарки и маркеты', 'Markets & fairs'],
  nightlife: ['Вечерняя программа', 'Evening & nightlife'],
  community: ['Сообщество и встречи', 'Community & talks'],
};
export type EventCoordinates = { lat: number; lng: number };
export type LifestyleArticle = {
  id:string; destination:'phuket'|'bali'; locale:'ru'|'en'; slug:string;
  title:string; summary:string; body:string; topic:string; audience:string[]; kind:string;
  area:string; author:string; checkedAt:string; sources:{title:string;url:string}[];
  media:{
    kind:'image'|'pdf'|'video'; url:string; alt:string; license:string; transcript?:string;
    caption?:string; capturedAt?:string; credit?:string; poster?:string; durationSeconds?:number;
  }[];
  relatedCategories:string[]; revision:number; status:string; updatedAt:number|null; publishedAt?:number|null;
  event?:{startsAt:string;endsAt:string;coordinates?:{lat:number;lng:number}}; eventPast?:boolean; venue?:string; mapUrl?:string; cost?:string; tags?:string[];
  organizer?:string; eventCategory?:EventCategory; ageRange?:string; coordinates?:EventCoordinates;
  isFree?:boolean; registrationRequired?:boolean; bookableOfferingId?:string; sourceId?:string;
  eventStatus?:'scheduled'|'postponed'|'cancelled';
  storyId?:string; nextReviewAt?:string; disclosure?:string; correction?:string;
  publishAt?:string; expiresAt?:string;
};
export function lifestyleArticleUrl(article:Pick<LifestyleArticle,'destination'|'slug'|'locale'>) {return '/lifestyle/'+article.destination+'/articles/'+article.slug+'?lang='+article.locale;}
export function safeLifestyleUrl(value:string){try{const u=new URL(value, 'https://local.invalid');return u.protocol==='https:'&&(u.hostname!=='local.invalid'||value.startsWith('/'))?value:null;}catch{return null;}}
