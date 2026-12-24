import type { Locale } from '../locales';
import { marketPath } from './marketHubs';
import { federatedSearch, type MarketGroup, type SearchSources } from '../utils/federatedSearch';

// Reviewed intent vocabulary (observed phrases plus curated locale equivalents). Source: Phuket Demand Intelligence, public Google
// Autocomplete observations (24 Dec 2026, TH interface), not search volume or AI logs.
// Exact phrases only: never silently remove a budget, area, party size or other qualifier.
type Copy = Record<'en'|'ru'|'zh'|'th', string>;
export const demandCopy = (locale: Locale, copy: Copy) =>
  copy[locale as keyof Copy] ?? copy.en;
export type DemandRoute = {
  id: string;
  label: Copy;
  description: Copy;
  tab?: 'stays'|'services'|'experiences'|'investments';
  filter?: readonly [string,string];
  group?: MarketGroup;
  alias?: string;
  phrases?: readonly string[];
};

export const demandRoutes: readonly DemandRoute[] = [
  {id:'stays',label:{en:'Stays',ru:'Проживание',zh:'住宿',th:'ที่พัก'},
    description:{en:'Hotels, villas and condos',ru:'Отели, виллы и апартаменты',zh:'酒店、别墅和公寓',th:'โรงแรม วิลล่า และคอนโด'},
    tab:'stays',group:'rentals',phrases:['ที่พักภูเก็ต','пхукет аренда жилья']},
  {id:'hotels',label:{en:'Hotels and resorts',ru:'Отели и резорты',zh:'酒店和度假村',th:'โรงแรมและรีสอร์ต'},
    description:{en:'Browse available stays',ru:'Посмотреть каталог жилья',zh:'浏览住宿',th:'ดูที่พัก'},tab:'stays',group:'rentals',alias:'hotel',
    phrases:['phuket hotels','пхукет отели','普吉岛酒店','普 吉 酒店','โรงแรมภูเก็ต']},
  {id:'villas',label:{en:'Villa rentals',ru:'Аренда вилл',zh:'别墅出租',th:'เช่าวิลล่า'},
    description:{en:'Browse stays',ru:'Посмотреть жильё',zh:'浏览住宿',th:'ดูที่พัก'},tab:'stays',group:'rentals',alias:'villa',
    phrases:['phuket villa rental','phuket villa rentals','пхукет аренда виллы','普吉岛别墅出租','เช่าวิลล่าภูเก็ต']},
  {id:'transport',label:{en:'Transport',ru:'Транспорт',zh:'交通出行',th:'การเดินทาง'},
    description:{en:'Car rental and transfers',ru:'Аренда авто и трансферы',zh:'租车与接送',th:'รถเช่าและรถรับส่ง'},tab:'services',filter:['svc','group:auto_rental'],group:'services'},
  {id:'cars',label:{en:'Car rental',ru:'Аренда авто',zh:'租车',th:'รถเช่า'},
    description:{en:'Browse cars and bikes',ru:'Посмотреть авто и байки',zh:'浏览车辆',th:'ดูรถเช่า'},
    tab:'services',filter:['svc','auto_rental'],group:'services',alias:'car rental',
    phrases:['phuket car rental','car rental phuket','пхукет аренда авто','普吉岛租车','普 吉 租车','เช่ารถภูเก็ต']},
  {id:'transfer',label:{en:'Airport transfers',ru:'Трансфер из аэропорта',zh:'机场接送',th:'รถรับส่งสนามบิน'},
    description:{en:'Browse transfer options',ru:'Посмотреть варианты трансфера',zh:'浏览接送服务',th:'ดูบริการรถรับส่ง'},
    tab:'services',filter:['svc','transfer'],group:'services',alias:'transfer',
    phrases:['phuket airport transfer','пхукет трансфер','пхукет трансфер из аэропорта','普吉岛机场接送','รถรับส่งสนามบินภูเก็ต']},
  {id:'experiences',label:{en:'Experiences',ru:'Впечатления',zh:'体验活动',th:'กิจกรรม'},
    description:{en:'Tours, yachts and things to do',ru:'Экскурсии, яхты и развлечения',zh:'游览、游艇和活动',th:'ทัวร์ เรือยอชต์ และกิจกรรม'},
    tab:'experiences',group:'experiences'},
  {id:'tours',label:{en:'Tours',ru:'Экскурсии',zh:'旅游团',th:'ทัวร์'},
    description:{en:'Browse tours',ru:'Посмотреть экскурсии',zh:'浏览旅游团',th:'ดูทัวร์'},
    tab:'experiences',filter:['exp','hub:tours'],group:'experiences',alias:'tour',
    phrases:['phuket tours','пхукет экскурсии','普吉岛旅游团','ทัวร์ภูเก็ต']},
  {id:'buy',label:{en:'Homes for sale',ru:'Недвижимость',zh:'房产购买',th:'ซื้ออสังหาริมทรัพย์'},
    description:{en:'New developments and resale',ru:'Новостройки и вторичка',zh:'新房和二手房',th:'โครงการใหม่และบ้านมือสอง'},
    tab:'investments',group:'buy',
    phrases:['phuket property for sale','property for sale phuket','пхукет недвижимость купить','пхукет недвижимость покупка','普 吉 岛 买房','普 吉 买房','ซื้อบ้านภูเก็ต']},
  {id:'services',label:{en:'Local services',ru:'Услуги',zh:'本地服务',th:'บริการในพื้นที่'},
    description:{en:'Home care, documents and more',ru:'Бытовые и профессиональные',zh:'家政、证件及其他服务',th:'ดูแลบ้าน เอกสาร และอื่น ๆ'},
    tab:'services',group:'services'},
  {id:'explore',label:{en:'Explore Phuket',ru:'О Пхукете',zh:'探索普吉岛',th:'สำรวจภูเก็ต'},
    description:{en:'Local guides and lifestyle',ru:'Районы, пляжи и гиды',zh:'当地指南与生活',th:'คู่มือท้องถิ่นและไลฟ์สไตล์'},
    phrases:['phuket things to do','普吉岛旅游','普吉岛旅游攻略','ภูเก็ต ที่เที่ยว']},
  {id:'family',label:{en:'Travelling with kids',ru:'Отдых с детьми',zh:'亲子旅行',th:'เที่ยวกับครอบครัว'},
    description:{en:'Find experiences for your family',ru:'Выбрать семейные развлечения',zh:'寻找亲子活动',th:'หากิจกรรมสำหรับครอบครัว'},
    tab:'experiences',group:'experiences',
    phrases:['phuket with kids','пхукет с детьми','пхукет отдых с детьми','普吉岛亲子','ภูเก็ต ที่เที่ยวเด็ก']},
  {id:'monthly',label:{en:'Moving to Phuket',ru:'Переезжаю на Пхукет',zh:'移居普吉岛',th:'ย้ายมาอยู่ภูเก็ต'},
    description:{en:'Find long-term rentals',ru:'Найти долгосрочную аренду',zh:'寻找长期租房',th:'หาที่พักระยะยาว'},
    tab:'stays',filter:['reMode','rent_long'],group:'rentals',
    phrases:['phuket long term rentals','phuket villa rental monthly','phuket villa rental long term','пхукет аренда жилья на длительный срок','пхукет аренда квартиры на месяц','ที่พักภูเก็ตรายเดือน','บ้านเช่าภูเก็ต']},
  {id:'invest',label:{en:'Invest in property',ru:'Хочу инвестировать',zh:'房产投资',th:'ลงทุนอสังหาริมทรัพย์'},
    description:{en:'Explore homes for sale',ru:'Посмотреть недвижимость',zh:'浏览待售房产',th:'ดูอสังหาริมทรัพย์สำหรับขาย'},
    tab:'investments',group:'buy',
    phrases:['недвижимость пхукет инвестиции']},
  {id:'resident',label:{en:'Already living here',ru:'Уже живу на Пхукете',zh:'已经住在这里',th:'อาศัยอยู่ที่นี่แล้ว'},
    description:{en:'Everyday services',ru:'Повседневные услуги',zh:'日常服务',th:'บริการประจำวัน'},tab:'services',group:'services'},
];
const canonical = (value: string) => value.normalize('NFKC').toLowerCase().trim()
  .replace(/ё/g,'е').replace(/\s+/g,' ')
  .replace(/\s+(?=[\p{Script=Han}])/gu,'').replace(/(?<=[\p{Script=Han}])\s+/gu,'');
const queryIndex = new Map(demandRoutes.flatMap(route =>
  (route.phrases ?? []).map(phrase => [canonical(phrase),route] as const)));
export function matchPhuketDemand(query:string, destination:string) {
  return destination === 'phuket' ? queryIndex.get(canonical(query)) : undefined;
}
export const demandRoute = (id:string) => demandRoutes.find(route => route.id===id)!;
export function demandHref(route:DemandRoute, locale:Locale) {
  if (!route.tab) return '/lifestyle/phuket?' + new URLSearchParams({lang:locale});
  const params = new URLSearchParams({dest:'phuket',tab:route.tab});
  if (route.filter) params.set(...route.filter);
  const search = new URLSearchParams({lang:locale});
  if (route.filter) search.set(...route.filter);
  return marketPath(params) + '?' + search;
}

// Preserve literal/exact matches. A reviewed generic alias may supplement only
// the intended empty marketplace; all existing visibility/price/capacity checks run.
export function searchPhuketDemand(query:string, src:SearchSources,
  opts:Parameters<typeof federatedSearch>[2], enabled:boolean) {
  const original=federatedSearch(query,src,opts);
  const route=enabled ? matchPhuketDemand(query,opts.destinationId??'') : undefined;
  if (!route?.alias || !route.group || original.totals[route.group]) return original;
  const fallback=federatedSearch(route.alias,src,opts);
  return {groups:{...original.groups,[route.group]:fallback.groups[route.group]},
    totals:{...original.totals,[route.group]:fallback.totals[route.group]}};
}

export const phuketHero = {
  headline:{en:'All of Phuket in one place',ru:'Весь Пхукет в одном месте',zh:'一站探索普吉岛',th:'ครบทุกเรื่องภูเก็ตในที่เดียว'},
  description:{en:'Find a place to stay, book experiences, get local services or explore property.',ru:'Найдите жильё, впечатления, услуги и недвижимость.',zh:'寻找住宿、体验、本地服务和房产。',th:'ค้นหาที่พัก กิจกรรม บริการในพื้นที่ และอสังหาริมทรัพย์'},
  placeholder:{en:'What are you looking for in Phuket?',ru:'Что вы ищете на Пхукете?',zh:'您在普吉岛想找什么？',th:'คุณกำลังมองหาอะไรในภูเก็ต?'},
};
