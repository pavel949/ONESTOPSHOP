import { lifePath, planSlug } from './lifeRoute';
import { chapterOf } from './situations';
// Stable public links reuse the existing catalogues, booking flows and query keys.
import {marketNames, salesName} from './marketCopy';
export const hubs = [
  {
    id: 'stays',
    slug: 'real-estate',
    ...marketNames.stays,
    photo: 'c15',
  },
  {
    id: 'experiences',
    slug: 'experiences',
    ...marketNames.experiences,
    photo: 'p08',
  },
  {
    id: 'services',
    slug: 'services',
    ...marketNames.services,
    photo: 'p00',
  },
] as const;
export const salesHub = {id:'investments', slug:'real-estate', ...salesName} as const;
export type Hub = 'investments' | (typeof hubs)[number]['id'];
export function parentHub(tab: string) {
  return tab === 'investments' ? salesHub : hubs.find(h => h.id === tab);
}
export const niches = [
  [
    'stays',
    'rentals',
    'Аренда жилья',
    'Rentals',
    'reMode',
    'rent_short',
    'c16',
  ],
  [
    'investments',
    'new-developments',
    'Новостройки',
    'New developments',
    'inv',
    'new_builds',
    'c17',
  ],
  [
    'investments',
    'resale',
    'Вторичное жильё',
    'Resale',
    'inv',
    'resale',
    'c15',
  ],
  ['investments','projects','Все комплексы','All projects','inv','directory','c16'],
  [
    'investments',
    'developers',
    'Застройщики',
    'Developers',
    'inv',
    'developers',
    'c18',
  ],
  [
    'experiences',
    'events',
    'Афиша событий',
    'Events',
    'exp',
    'events',
    'c09',
  ],
  ['experiences', 'tours', 'Экскурсии', 'Tours', 'exp', 'hub:tours', 'c08'],
  [
    'experiences',
    'yachts',
    'Яхты и катамараны',
    'Yachts & catamarans',
    'exp',
    'hub:yachts',
    'p09',
  ],
  [
    'experiences',
    'restaurants',
    'Рестораны и гастрономия',
    'Restaurants & dining',
    'exp',
    'restaurants',
    'c10',
  ],
  [
    'experiences',
    'shows',
    'Шоу и билеты',
    'Shows & tickets',
    'exp',
    'shows_events',
    'c09',
  ],
  [
    'experiences',
    'family',
    'Семейный досуг',
    'Family leisure',
    'exp',
    'hub:family',
    'c08',
  ],
  [
    'experiences',
    'sports',
    'Спорт и активный отдых',
    'Sports & active',
    'exp',
    'hub:sports',
    'c08',
  ],
  [
    'experiences',
    'wellness',
    'Спа и велнес',
    'Spa & wellness',
    'exp',
    'wellness_nature',
    'c08',
  ],
  [
    'experiences',
    'attractions',
    'Развлечения и достопримечательности',
    'Attractions & sights',
    'exp',
    'hub:attractions',
    'c09',
  ],
  [
    'services',
    'car-rental',
    'Авто и байки',
    'Cars & bikes',
    'svc',
    'auto_rental',
    'p04',
  ],
  [
    'services',
    'fast-track',
    'Fast Track',
    'Fast Track',
    'svc',
    'fast_track',
    'c24',
  ],
  ['services', 'flowers', 'Цветы', 'Flowers', 'svc', 'flowers', 'p12'],
  ['services', 'legal', 'Юристы', 'Legal help', 'svc', 'legal', 'c04'],
  ['services', 'visas', 'Визы', 'Visas', 'svc', 'visa', 'c02'],
  ['services', 'cleaning', 'Уборка', 'Cleaning', 'svc', 'cleaning', 'c00'],
  ['services', 'transfers', 'Трансферы', 'Transfers', 'svc', 'transfer', 'c01'],
] as const;
export const monthly = ['stays','monthly','Помесячная аренда','Monthly rentals','reMode','rent_long','c16'] as const;
export type Niche = (typeof niches)[number] | typeof monthly;
export const regions = ['phuket', 'chiang_mai', 'bali', 'bangkok'];
const routeNiches = [...niches, monthly];
export function marketRoute(path: string) {
  const [, dest, slug, leaf, extra] = path.replace(/\/$/, '').split('/');
  const hub = hubs.find((h) => h.slug === slug);
  if (!hub || !regions.includes(dest) || extra !== undefined) return;
  if (hub.id === 'stays' && leaf === 'sale') return { dest, tab: salesHub.id, hub: salesHub, niche: undefined };
  const niche = routeNiches.find((n) => n[1] === (leaf==='assignments'?'new-developments':leaf) && parentHub(n[0])?.slug === hub.slug);
  if (leaf && !niche) return;
  return { dest, tab: niche?.[0] ?? hub.id, hub: niche ? parentHub(niche[0])! : hub, niche };
}
/** /{destination}/sos is the only emergency page; /{destination}/safety is its former address. */
export function emergencyDestination(path: string) {
  const [, dest] = path.match(/^\/([a-z_]+)\/(?:sos|safety)\/?$/) ?? [];
  return regions.includes(dest) ? dest : undefined;
}
export function marketPath(p: URLSearchParams) {
  const tab = p.get('tab') || '';
  const dest = p.get('dest') || 'phuket';
  if (tab === 'sos') return '/' + (regions.includes(dest) ? dest : 'phuket') + '/sos';
  if ((tab === 'situations' || tab === 'relocation') && regions.includes(dest))
    return '/' + dest + '/life' + (tab === 'relocation' ? '/' + planSlug : p.get('life') ? '/' + p.get('life') : '');
  const hub = parentHub(tab);
  if (!hub || !regions.includes(dest) || p.has('project')) return '/';
  const niche = routeNiches.find(n => n[0] === tab && n[5] === (
    n[4] === 'inv' && p.get('inv') === 'assignments' ? 'new_builds' : p.get(n[4])
  ));
  const leaf = niche?.[1] ?? (tab === 'investments' ? 'sale' : undefined);
  return '/' + dest + '/' + hub.slug + (leaf ? '/' + leaf : '');
}
export function marketParams(path: string, search: string) {
  const p = new URLSearchParams(search);
  const help = emergencyDestination(path);
  if (help || p.get('read') === 'safety' || (p.get('tab') === 'situations' && p.get('sit') === 'emergency_24_7')) {
    p.set('tab', 'sos');
    if (help) p.set('dest', help);
    for (const key of ['project', 'view', 'sit', 'read']) p.delete(key);
    return p;
  }
  const life = lifePath(path);
  if (life && regions.includes(life.dest)) {
    p.set('dest', life.dest);
    p.set('tab', life.id === planSlug ? 'relocation' : 'situations');
    for (const key of ['project', 'view', 'life']) p.delete(key);
    if (life.id && life.id !== planSlug) p.set('life', life.id);
  }
  if (p.get('tab') === 'situations') {
    // Former topic ids become chapters.
    const chapter = chapterOf(p.get('sit'));
    if (chapter && !p.has('life')) p.set('sit', chapter);
    else p.delete('sit');
    if (!/^[a-z][a-z0-9-]{1,39}$/.test(p.get('life') ?? '')) p.delete('life');
  } else p.delete('life');
  const route = marketRoute(path);
  if (route) {
    p.set('tab', route.tab);
    p.set('dest', route.dest);
    // Legacy project links live at /. A copied query must not replace a
    // destination's catalogue with an unrelated project or another hub.
    const searchHasProject = p.has('project');
    p.delete('project');
    if (route.tab !== 'stays' || searchHasProject) p.delete('view');
    for (const [tab, key] of [
      ['services', 'svc'],
      ['experiences', 'exp'],
      ['investments', 'inv'],
      ['stays', 'reMode'],
    ]) {
      if (route.tab !== tab) p.delete(key);
    }
    if (route.niche) {
      const [, , , , key, value] = route.niche;
      // Existing bookmarks select the nested off-plan channel, as do canonical filtered URLs.
      if (key==='inv' && value==='new_builds' && (p.get(key)==='assignments'||/\/assignments\/?$/.test(path)))
        p.set(key,'assignments');
      else if (
        value !== 'rent_short' || p.get(key) !== 'rent_long'
      )
        p.set(key, value);
    }
  }
  if (p.get('tab') === 'charters') p.set('tab', 'experiences');
  if (p.get('project') && !p.get('tab')) p.set('tab', 'stays');
  if (p.get('tab') === 'stays' && p.get('reMode') === 'buy' && !p.has('project')) {
    p.set('tab','investments');
    p.set('inv','resale');
    p.delete('reMode');
    p.delete('view');
  }
  return p;
}

export function marketCanonicalHref(p: URLSearchParams, locale: string) {
  const path = marketPath(p);
  const query = new URLSearchParams();
  if (path === '/') {
    const tab = p.get('tab');
    if (tab && tab !== 'home') query.set('tab', tab);
    const project = p.get('project');
    if (project) query.set('project', project);
    const dest = p.get('dest');
    if (dest && dest !== 'phuket') query.set('dest', dest);
  }
  query.set('lang', locale);
  return path + '?' + query;
}

// Distinguish a project named "rentals" from the rental catalogue. Keep the
// tab prefix used when carrying an existing search into a project detail.
export function marketPageKey(params: URLSearchParams) {
  const tab = params.get('tab') || 'home';
  if (tab === 'sos') return 'sos|' + JSON.stringify([params.get('dest') || 'phuket']);
  const destination = params.get('dest') || 'phuket';
  if (tab === 'situations') return tab + '|' + JSON.stringify([destination, params.get('life')]);
  const project = tab === 'stays' || tab === 'investments' ? params.get('project') : null;
  const niche = tab==='investments' && !project && params.get('inv')==='assignments' ? 'assignments' : marketRoute(marketPath(params))?.niche?.[1];
  return tab + '|' + JSON.stringify([destination, project, niche, tab === 'stays' && !project && params.get('view') === 'featured' ? 'featured' : null,...(params.has('shop')?[params.get('shop')]:[])]);
}

// Exact category queries can open a collection. Keep specific names as search filters.
export function experienceCollection(query:string) {
  const q=query.trim().toLowerCase().replace(/\s+/g,' ');
  if (/^(афиша|афиша событий|события|мероприятия|events|events calendar)$/.test(q)) return {vertical:'events',query:''};
  if (/^(яхты?|яхту|аренда яхты|яхты и катамараны|yachts?|yacht rental|yachts & catamarans)$/.test(q)) return {vertical:'hub:yachts',query:''};
  if (/^(катамаран[ы]?|catamarans?)$/.test(q)) return {vertical:'hub:yachts',query:query.trim()};
  if (/^(restaurants?|ресторан[ы]?|рестораны и гастрономия|гастрономия|restaurants & dining|dining)$/.test(q)) return {vertical:'restaurants',query:''};
  if (/^(экскурсии|tours)$/.test(q)) return {vertical:'hub:tours',query:''};
  if (/^(шоу|шоу и билеты|shows|shows & tickets)$/.test(q)) return {vertical:'shows_events',query:''};
  if (/^(с детьми|семейный досуг|для детей|детям|family|family leisure|kids)$/.test(q)) return {vertical:'hub:family',query:''};
  if (/^(спорт|спорт и активный отдых|активный отдых|гольф|дайвинг|серфинг|sports?|active|golf|diving)$/.test(q)) return {vertical:'hub:sports',query:''};
  if (/^(спа|велнес|спа и велнес|спа, велнес и отдых|spa|wellness|spa & wellness|spa, wellness & leisure)$/.test(q)) return {vertical:'wellness_nature',query:''};
  if (/^(развлечения|достопримечательности|развлечения и достопримечательности|attractions|sights)$/.test(q)) return {vertical:'hub:attractions',query:''};
  return undefined;
}
