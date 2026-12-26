import { aboutCopy, aboutHref, aboutLanguage, aboutPaths, aboutRoute, teamAnchor, type AboutId, type AboutLang } from '../src/domain/about';
import { aboutSchema } from '../src/domain/aboutSchema';
import { AboutContent } from '../src/components/AboutContent';
import { homes } from '../src/data/bangGuide';
import { language, languages, localText, type Locale } from '../src/locales';
import de from '../src/locales/de.json';
import fr from '../src/locales/fr.json';
import th from '../src/locales/th.json';
import zh from '../src/locales/zh.json';
const serverCatalogs = { de, fr, th, zh, en: {}, ru: {} };
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {EmergencyPage,safetyLang,safetyCopy,safetyLocales,safetyUrl} from '../src/components/Safety';
import {emergencyDestination, marketCanonicalHref, marketParams, marketPath, marketRoute, regions} from '../src/domain/marketHubs';
import { lifeHref, lifePath, planSlug } from '../src/domain/lifeRoute';
import { chapters, defaultSituations, visibleSituations, type Situation } from '../src/domain/situations';
import type { Express, Request, Response } from 'express';
import { marketNames, salesName } from '../src/domain/marketCopy';
import { pageMeta, type MetaTab } from '../src/domain/pageMeta';
import { PUBLIC_TABS, publicOrigin } from './seo';

/**
 * Crawler-ready HTML. The SPA still renders in the browser; what is added here is the part a search engine
 * or a link preview reads without running scripts: title, description, canonical, one H1, a short text,
 * and JSON-LD for a project. React replaces the static block on mount, so there is no hydration to keep in sync.
 */

export interface ProjectSummary {
  editorialLocale?: Locale;
  id: string;
  title: string;
  destinationId?: string;
  description?: string;
  area?: string;
  developer?: string;
  completionQuarter?: string;
  minSalePriceUsd?: number;
  image?: string;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
// HTML names hashed bundles that a new deploy removes, so browsers revalidate it (ETag) every time.
export const HTML_CACHE = 'public, no-cache';
const KNOWN_TABS = new Set<string>(['home', 'sos', ...PUBLIC_TABS]);
const PRIVATE_TABS = new Set(['trip', 'consoles', 'crm-profile', 'destination-config', 'drive']);

export function notFound(req: Request, res: Response): void {
  res.status(404).set('X-Robots-Tag', 'noindex').set('Cache-Control', 'no-store');
  if (req.path.startsWith('/api/')) {
    res.json({ error: 'Not found' });
    return;
  }
  const lang = req.query.lang === 'en' || req.query.lang === 'ru' ? req.query.lang
    : /^ru(?:-|$)/i.test(req.get('accept-language')?.trim() ?? '') ? 'ru' : 'en';
  const ru = lang === 'ru';
  const link = (href: string, text: string) => `<a href="${href}${href.includes('?') ? '&amp;' : '?'}lang=${lang}">${escapeHtml(text)}</a>`;
  // Not the application shell: an unknown address must stay a real 404, but people still need a way on.
  res.type('html').send(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>404 · myUNO</title><style>
      body{margin:0;background:#FFF9EF;color:#1D1B16;font:16px/1.5 system-ui,sans-serif}
      header{padding:16px 24px;border-bottom:1px solid #E8E2D8;font-weight:700;font-size:20px}
      main{max-width:640px;margin:0 auto;padding:48px 24px}h1{font-size:28px;line-height:1.2;margin:0 0 12px}
      a{color:#0D2530}header a{color:inherit;text-decoration:none}nav{display:grid;gap:8px;margin-top:24px}
      nav a{display:flex;align-items:center;min-height:48px;padding:0 16px;border:1px solid #E8E2D8;border-radius:8px;background:#fff;font-weight:600;text-decoration:none}
    </style></head><body><header>${link('/', 'myUNO')}</header><main>
    <h1>${ru ? 'Страница не найдена' : 'Page not found'}</h1>
    <p>${ru ? 'Возможно, объект снят с публикации или в ссылке ошибка. Выберите раздел, чтобы продолжить.'
      : 'The listing may have been withdrawn, or the link has a mistake. Pick a section to continue.'}</p>
    <nav>${(['stays', 'investments', 'experiences', 'services'] as const).map((tab) => link('/?tab=' + tab, h1For(tab, lang))).join('')}</nav>
    </main></body></html>`);
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** JSON-LD must not close the script tag early. */
function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export interface PageRequest {
  market?:string;
  tab?: string;
  lang?: string;
  project?: string;
  dest?: string;
}

/** Only known tabs and well-formed ids are honoured; everything else falls back to the home page. */
export function normalizeRequest(q: PageRequest): { tab: MetaTab; lang: 'ru' | 'en'; projectId?: string } {
  const tab = (q.tab && KNOWN_TABS.has(q.tab) ? q.tab : 'home') as MetaTab;
  const projectId = (tab === 'stays' || tab === 'investments') && q.project && SAFE_ID.test(q.project) ? q.project : undefined;
  return { tab, lang: q.lang === 'ru' ? 'ru' : 'en', projectId };
}

const h1For = (tab: MetaTab, lang: 'ru' | 'en', place = 'Phuket'): string => {
  const ru = lang === 'ru';
  const map: Partial<Record<MetaTab, [string, string]>> = {
    home: [`${place}: аренда, впечатления и услуги`, `${place}: rent, experiences and services`],
    stays: [marketNames.stays.ru, marketNames.stays.en],
    experiences: [marketNames.experiences.ru, marketNames.experiences.en],
    services: [marketNames.services.ru, marketNames.services.en],
    situations: [marketNames.situations.ru, marketNames.situations.en],
    sos: ['Экстренная помощь', 'Emergency help'],
    relocation: ['Мой план', 'My plan'],
    investments: [salesName.ru, salesName.en],
    'become-partner': ['Стать партнёром', 'Become a partner'],
  };
  const [r, e] = map[tab] ?? ['myUNO', 'myUNO'];
  return ru ? r : e;
};

function setTag(html: string, pattern: RegExp, replacement: string): string {
  return pattern.test(html) ? html.replace(pattern, () => replacement) : html;
}

function renderHead(template: string, displayLocale: string, pageTitle: string, description: string, url: string): string {
  const title = escapeHtml(pageTitle);
  const desc = escapeHtml(description);
  const safeUrl = escapeHtml(url);
  let html = template;
  html = setTag(html, /<html lang="[^"]*"/, `<html lang="${displayLocale}"`);
  html = setTag(html, /<title>[\s\S]*?<\/title>/, `<title>${title}</title>`);
  html = setTag(html, /<meta\s+name="description"\s+content="[^"]*"\s*\/>/, `<meta name="description" content="${desc}" />`);
  html = setTag(html, /<link\s+rel="canonical"\s+href="[^"]*"[^>]*>/, `<link rel="canonical" href="${safeUrl}" />`);
  html = setTag(html, /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/, `<meta property="og:title" content="${title}" />`);
  html = setTag(html, /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/, `<meta property="og:description" content="${desc}" />`);
  html = setTag(html, /<meta\s+property="og:url"\s+content="[^"]*"[^>]*>/, `<meta property="og:url" content="${safeUrl}" />`);
  html = setTag(html, /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${title}" />`);
  html = setTag(html, /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${desc}" />`);
  return html;
}

export function renderAboutPage(template: string, origin: string, page: AboutId, lang: AboutLang) {
  const { title, description } = pageMeta('about', lang, 'Phuket', 'Thailand', undefined, page);
  const head = renderHead(template, lang, title, description, origin + aboutHref(page, lang))
    .replace('property="og:type" content="website"', page === 'founder' ? 'property="og:type" content="profile"' : 'property="og:type" content="website"');
  const alternates = (Object.keys(aboutCopy) as AboutLang[]).map(locale =>
    `<link rel="alternate" hreflang="${locale}" href="${escapeHtml(origin + aboutHref(page, locale))}" />`
  ).join('\n');
  const schema = jsonLd(aboutSchema(page, lang, origin));
  const article = renderToStaticMarkup(createElement(AboutContent, {page, lang}));
  return head
    .replace(/<link rel="preload" as="image"[^>]*>/g, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
    .replace('</head>', () => `${alternates}\n<script type="application/ld+json" id="myuno-information-schema">${schema}</script></head>`)
    .replace('<div id="root"></div>', () => `<div id="root"><main>${article}</main></div>`);
}

export function renderPage(template: string, origin: string, req: PageRequest, project?: ProjectSummary | null): string {
  const { tab, lang, projectId } = normalizeRequest(req);
  const useProject = projectId && project && project.id === projectId ? project : undefined;
  // A project's stored location takes precedence over a visitor's previous search.
  const destination = useProject ? useProject.destinationId : req.dest;
  const place = destination==='bangkok'?'Bangkok':destination === 'bali' ? 'Bali' : destination === 'chiang_mai' ? 'Chiang Mai' : 'Phuket';
  const knownLocation = !!destination && ['phuket', 'chiang_mai', 'bali', 'bangkok'].includes(destination);
  const qs = new URLSearchParams({ tab });
  if (destination) qs.set('dest', destination);
  if (useProject) qs.set('project', useProject.id);
  const params = marketParams(req.market ?? '/', qs.toString());
  const route = marketRoute(marketPath(params));
  const heading=route?.niche?.[lang==='ru'?2:3]??route?.hub[lang];
  const meta = pageMeta(tab, lang, place, place === 'Bali' ? 'Indonesia' : 'Thailand', useProject?.title, 'about', undefined, route?.niche?.[1]);
  if(heading)meta.title=heading+' · '+place+' | myUNO';
  const description = useProject?.description ? useProject.description.slice(0, 280) :
    useProject && !knownLocation ? meta.title : meta.description;
  const forLang = (language: string) => origin + marketCanonicalHref(params, language);
  const displayLocale = useProject?.editorialLocale ?? lang;
  const url = forLang(displayLocale);

  let html = renderHead(template, displayLocale, meta.title, description, url);

  // Use the deployment origin for the WebSite entity.
  html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () =>
    `<script type="application/ld+json">${jsonLd({
      '@context': 'https://schema.org', '@type': 'WebSite', '@id': origin + '/#website', name: 'myUNO', url: origin + '/',
    })}</script>`);
  let extraHead = (useProject?.editorialLocale ? Object.keys(languages) : ['ru', 'en']).map(language =>
    `<link rel="alternate" hreflang="${language}" href="${escapeHtml(forLang(language))}" />`).join('\n');

  if (useProject) {
    extraHead += `<script type="application/ld+json">${jsonLd({
      '@context': 'https://schema.org',
      '@type': 'Residence',
      name: useProject.title,
      description,
      url,
      ...(useProject.image && /^https:\/\//.test(useProject.image) ? { image: useProject.image } : {}),
      ...(knownLocation || useProject.area ? { address: {
        '@type': 'PostalAddress', addressLocality: useProject.area || place,
        ...(knownLocation ? {addressCountry: place === 'Bali' ? 'ID' : 'TH'} : {}),
      } } : {}),
      ...(useProject.minSalePriceUsd && useProject.minSalePriceUsd > 0
        ? { offers: { '@type': 'Offer', priceCurrency: 'USD', price: Math.round(useProject.minSalePriceUsd) } }
        : {}),
    })}</script>`;
  }
  if (extraHead) html = html.replace('</head>', () => `${extraHead}\n  </head>`);

  const h1 = escapeHtml(useProject ? useProject.title : heading || h1For(tab, lang, place));
  const extra = useProject
    ? [useProject.developer, useProject.area, useProject.completionQuarter].filter(Boolean).map((x) => escapeHtml(String(x))).join(' · ')
    : '';
  // Paint the same high-priority image before the JS clients initialise.
  const preload = html.match(/<link rel="preload" as="image" href="(\/assets\/hero_[\w-]+\.webp)"(?: imagesrcset="([^"]*)")?[^>]*>/);
  const home = (!req.tab || req.tab === 'home') && (!req.dest || req.dest === 'phuket');
  if (preload && !home) html = html.replace(preload[0], '');
  const headerDest = knownLocation ? destination! : !destination ? 'phuket' : undefined;
  const headerSosHref = headerDest === 'phuket' ? safetyUrl(lang) : headerDest ? `/${headerDest}/sos?lang=${lang}` : '';
  const headerNavLinks = [
    { href: `/?tab=stays&amp;lang=${lang}`, label: lang === 'ru' ? 'Аренда' : 'Rent' },
    { href: `/?tab=investments&amp;lang=${lang}`, label: lang === 'ru' ? 'Покупка' : 'Buy' },
    { href: `/?tab=experiences&amp;lang=${lang}`, label: lang === 'ru' ? 'Впечатления' : 'Experiences' },
    { href: `/?tab=services&amp;lang=${lang}`, label: lang === 'ru' ? 'Услуги' : 'Services' },
    { href: headerDest ? lifeHref(headerDest, lang) : `/?tab=situations&amp;lang=${lang}`, label: lang === 'ru' ? 'Жизнь на острове' : 'Island life' },
    { href: `/?tab=become-partner&amp;lang=${lang}`, label: lang === 'ru' ? 'Партнёрам' : 'Partners' },
  ];
  const launchHeader = `<header class="launch-header"><div class="launch-masthead"><a class="launch-brand" href="/?lang=${lang}"><svg width="28" height="28" viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="10.5" r="5.5" fill="var(--color-gold)"/><g stroke="currentColor" stroke-linecap="round"><path d="M5 6v14a15 15 0 0 0 30 0V6" stroke-width="5.5"/><path d="M11.5 22q4.25-3.5 8.5 0t8.5 0" stroke-width="3.2"/></g></svg><span>myUNO</span></a><nav class="launch-nav" aria-label="${lang === 'ru' ? 'Основная навигация' : 'Primary navigation'}">${headerNavLinks.map((item) => `<a href="${item.href}">${escapeHtml(item.label)}</a>`).join('')}</nav><div class="launch-tools">${headerSosHref ? `<a class="launch-sos" href="${headerSosHref}" title="${escapeHtml(safetyCopy(lang, 'title'))}">SOS</a>` : ''}</div></div></header>`;
  const safetyLink=home?`<a href="${safetyUrl(lang)}">${safetyCopy(lang,'title')} · ${safetyCopy(lang,'hint')}</a>`:'';
  const lifestyleLink = home ? `<a href="/lifestyle/phuket?lang=${lang}">Phuket Lifestyle</a>` : '';
  const aboutLink = home ? `<a href="${aboutHref('about', lang)}">${escapeHtml(aboutCopy[lang].links.about)}</a>` : '';
  if (home && preload) {
    const heroTitle = lang === 'ru'
      ? 'Виллы и жильё на Пхукете с местной командой'
      : 'Villas and stays in Phuket, backed by a local team';
    const heroSubtitle = lang === 'ru'
      ? 'Аренда и покупка жилья, впечатления и бытовые услуги в одном месте.'
      : 'Rent or buy a home, book island experiences, and get everyday errands handled in one place.';
    const intro = `<div id="root">${launchHeader}<main class="launch-home"><section class="launch-hero"><img src="${preload[1]}"${preload[2] ? ` srcset="${preload[2]}" sizes="100vw"` : ''} fetchpriority="high" alt=""/><span class="launch-hero-scrim" aria-hidden="true"></span><div class="launch-hero-copy"><h1>${heroTitle}</h1><p>${heroSubtitle}</p></div></section><nav class="launch-links"><a href="/phuket/guides" hreflang="ru">${lang === 'ru' ? 'Гиды по Пхукету' : 'Phuket guides · RU'}</a>${safetyLink}${aboutLink}${lifestyleLink}</nav></main></div>`;
    return html.replace('<div id="root"></div>', () => intro);
  }
  const block = `<div id="root">${launchHeader}<main class="launch-page"><h1>${h1}</h1><p>${escapeHtml(description)}</p>${extra ? `<p>${extra}</p>` : ''}${safetyLink}${aboutLink}${lifestyleLink}</main></div>`;
  return html.replace('<div id="root"></div>', () => block);
}

export interface LifeContent {
  situations: Situation[];
  guides: { id: string; title: string }[];
}

/** «Жизнь на острове» and one situation, readable without scripts. Undefined: no such page. */
export function renderLifePage(template: string, origin: string, dest: string, lang: 'ru' | 'en', content: LifeContent, id?: string) {
  const ru = lang === 'ru';
  const rows = visibleSituations(content.situations, dest);
  const row = id && id !== planSlug ? rows.find((r) => r.id === id) : undefined;
  if (id && id !== planSlug && !row) return undefined;
  const place = dest === 'bangkok' ? 'Bangkok' : dest === 'bali' ? 'Bali' : dest === 'chiang_mai' ? 'Chiang Mai' : 'Phuket';
  const meta = pageMeta(id === planSlug ? 'relocation' : 'situations', lang, place, dest === 'bali' ? 'Indonesia' : 'Thailand',
    undefined, 'about', row && (ru ? row.ru : row.en));
  const lead = (row && (ru ? row.leadRu : row.leadEn)) || meta.description;
  const url = (l: string) => origin + lifeHref(dest, l, id);
  const link = (href: string, text: string) => `<li><a href="${escapeHtml(href)}">${escapeHtml(text)}</a></li>`;
  const guides = row ? row.guides.flatMap((g) => content.guides.filter((x) => x.id === g)) : [];
  const list = row
    ? (guides.length ? `<h2>${ru ? 'Гиды' : 'Guides'}</h2><ul>${guides.map((g) => link('/phuket/guides/' + g.id, g.title)).join('')}</ul>` : '')
      + `<p><a href="${lifeHref(dest, lang)}">${ru ? 'Все ситуации' : 'All situations'}</a></p>`
    : id ? '' : chapters.map((c) => {
      const own = rows.filter((r) => r.chapter === c.id);
      return own.length ? `<h2>${escapeHtml(ru ? c.ru : c.en)}</h2><ul>${own.map((r) => link(lifeHref(dest, lang, r.id), ru ? r.ru : r.en)).join('')}</ul>` : '';
    }).join('');
  const h1 = row ? (ru ? row.ru : row.en) : h1For(id ? 'relocation' : 'situations', lang);
  return renderHead(template, lang, meta.title, lead, url(lang))
    .replace(/<link rel="preload" as="image"[^>]*>/g, '')
    .replace('</head>', () => ['ru', 'en'].map((l) => `<link rel="alternate" hreflang="${l}" href="${escapeHtml(url(l))}" />`).join('\n') + '\n  </head>')
    .replace('<div id="root"></div>', () => `<div id="root"><main><h1>${escapeHtml(h1)}</h1><p>${escapeHtml(lead)}</p>${list}</main></div>`);
}

export function emergencyHtml(template:string,origin:string,raw:unknown){
  const locale=safetyLang(raw);
  const title=escapeHtml(safetyCopy(locale,'title')+' · '+safetyCopy(locale,'place')+' | myUNO');
  const description=escapeHtml(safetyCopy(locale,'hint')+' · '+safetyCopy(locale,'urgent'));
  const url=escapeHtml(origin+safetyUrl(locale));
  const alternates=safetyLocales.map(lang=>`<link rel="alternate" hreflang="${lang}" href="${escapeHtml(origin+safetyUrl(lang))}" />`).join('');
  const body=renderToStaticMarkup(createElement(EmergencyPage,{locale}));
  return template.replace(/<html lang="[^"]*"/,`<html lang="${locale}"`)
    .replace(/<link rel="preload" as="image"[^>]*>/g,'')
    .replace(/<title>.*?<\/title>/,`<title>${title}</title>`)
    .replace(/<link rel="canonical"[^>]*>/,()=>`<link rel="canonical" href="${url}" />${alternates}`)
    .replace(/(<meta (?:name|property)="(?:og:|twitter:)?(title|description|url)" content=")[^"]*"/g,
      (_,prefix,key)=>prefix+(key==='url'?url:key==='title'?title:description)+'"')
    .replace('<div id="root"></div>',()=>`<div id="root">${body}</div>`)
}

export function registerPrerender(
  app: Express,
  readTemplate: () => Promise<string>,
  loadProject: (id: string) => Promise<ProjectSummary | null>,
  appUrl: string | undefined,
  loadLife: () => Promise<LifeContent> = async () => ({ situations: defaultSituations, guides: [] })
): void {
  // People with short bios share the team page. Preserve referral and language parameters.
  app.get(['/about/olga-ignateva', '/about/reyaa'], (req, res) => {
    const anchor = teamAnchor(req.path);
    if (!anchor) return notFound(req, res);
    const query = new URL(req.originalUrl, 'https://localhost').search;
    res.redirect(308, aboutPaths.team + query + anchor);
  });
  app.get(Object.values(aboutPaths), async (req, res, next) => {
    try {
      const page = aboutRoute(req.path);
      if (!page) return notFound(req, res);
      const explicit = language(typeof req.query.lang === 'string' ? req.query.lang : null);
      if (!explicit) res.vary('Accept-Language');
      const lang = aboutLanguage(explicit || req.get('accept-language')?.split(/[,;]/)[0]);
      const origin = publicOrigin(appUrl, req.get('host'), req.protocol);
      const html = renderAboutPage(await readTemplate(), origin, page, lang);
      res.type('html').set('Cache-Control', HTML_CACHE).send(html);
    } catch (error) {
      next(error);
    }
  });
  // registerLifestylePages owns the edition, archives and articles, including /lifestyle.
  // One emergency page. The former safety guide address keeps its language on the way there.
  app.get(/^\/([a-z_]+)\/safety\/?$/, (req, res) => {
    const dest = emergencyDestination(req.path);
    if (!dest) return notFound(req, res);
    res.redirect(308, '/' + dest + '/sos' + new URL(req.originalUrl, 'https://localhost').search);
  });
  app.get('/phuket/sos', async (req, res, next) => {
    try {
      const origin = publicOrigin(appUrl, req.get('host'), req.protocol);
      const lang = language(typeof req.query.lang === 'string' ? req.query.lang : null);
      if (!lang) res.vary('Accept-Language');
      const preferred = lang ?? language(req.get('accept-language')?.split(/[,;]/)[0] ?? '') ?? 'en';
      res.type('html').send(emergencyHtml(await readTemplate(), origin, preferred));
    } catch (error) { next(error) }
  });
  app.get(/^\/[a-z_]+\/life(\/[^/]+)?\/?$/, async (req, res, next) => {
    try {
      const route = lifePath(req.path);
      if (!route || !regions.includes(route.dest)) return notFound(req, res);
      const explicit = req.query.lang === 'ru' || req.query.lang === 'en';
      if (!explicit) res.vary('Accept-Language');
      const lang = explicit ? (req.query.lang as 'ru' | 'en') : /^ru(?:-|$)/i.test(req.get('accept-language')?.split(/[,;]/)[0].trim() ?? '') ? 'ru' : 'en';
      const html = renderLifePage(await readTemplate(), publicOrigin(appUrl, req.get('host'), req.protocol), route.dest, lang, await loadLife(), route.id);
      if (!html) return notFound(req, res);
      // The plan is personal: nothing in it for a search engine.
      if (route.id === planSlug) res.set('X-Robots-Tag', 'noindex, nofollow');
      res.type('html').set('Cache-Control', HTML_CACHE).send(html);
    } catch (error) {
      next(error);
    }
  });
  app.get(['/','/index.html',/^\/[a-z_]+\/sos\/?$/,/^\/[a-z_]+\/(real-estate|experiences|services)(\/[a-z-]+)?\/?$/], async (req: Request, res: Response, next) => {
    try {
      const origin = publicOrigin(appUrl, req.get('host'), req.protocol);
      const explicitLang = req.query.lang === 'ru' || req.query.lang === 'en';
      if (!explicitLang) res.vary('Accept-Language');
      const firstLanguage = req.get('accept-language')?.split(/[,;]/)[0].trim();
      const preferred = /^ru(?:-|$)/i.test(firstLanguage ?? '') ? 'ru' : 'en';
      const isSosRoute = Boolean(emergencyDestination(req.path));
      const route=marketRoute(req.path);
      if(!isSosRoute&&!route&&!['/','/index.html'].includes(req.path))return notFound(req,res);
      const url = new URL(req.originalUrl, 'http://localhost');
      const params = marketParams(req.path, url.search);
      const q: PageRequest = {
        dest: params.get('dest') ?? '',
        tab: params.get('tab') ?? '',
        lang: explicitLang ? String(req.query.lang) : preferred,
        project: params.get('project') ?? '',
      };
      if (!q.project && marketRoute(marketPath(params))) q.market = marketPath(params);
      const { projectId } = normalizeRequest(q);
      const isPrivate = PRIVATE_TABS.has(q.tab) || Boolean(req.query.checkout || req.query.session_id);
      if ((q.tab && !KNOWN_TABS.has(q.tab) && !PRIVATE_TABS.has(q.tab)) || (q.project && !projectId)) {
        return notFound(req, res);
      }
      let project: ProjectSummary | null = null;
      // Complexes that ship with the site open from a shared or reloaded link just as they do from the catalogue.
      const entry = projectId ? homes.find(h => h.id === projectId) : undefined;
      if (entry) {
        const locale = language(String(req.query.lang ?? firstLanguage ?? '')) ?? preferred;
        q.lang = locale === 'ru' ? 'ru' : 'en';
        project = {
          id: entry.id, title: entry.name, area: entry.area, destinationId: 'phuket',
          editorialLocale: locale, image: new URL(entry.images[0], origin).href,
          description: locale === 'ru' ? entry.description : localText(serverCatalogs[locale], entry.en),
        };
      } else if (projectId) {
        try {
          project = await loadProject(projectId);
        } catch {
          // No authoritative lookup. Keep client-side recovery available and allow a later crawl.
          res.status(503).set('Retry-After', '60').set('Cache-Control', 'no-store')
            .type('html').send(renderPage(await readTemplate(), origin, q));
          return;
        }
        if (!project || project.id !== projectId) return notFound(req, res);
      }
      if (project?.destinationId && project.destinationId !== (q.dest || 'phuket')) {
        url.searchParams.set('dest', project.destinationId);
        return res.set('Cache-Control', 'private, no-store').redirect(302, '/' + url.search + url.hash);
      }
      if (isPrivate) res.set('X-Robots-Tag', 'noindex, nofollow');
      res.type('html').set('Cache-Control', isPrivate || projectId ? 'private, no-store' : HTML_CACHE)
        .send(renderPage(await readTemplate(), origin, q, project));
    } catch (err) {
      next(err);
    }
  });
}
