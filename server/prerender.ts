import { aboutCopy, aboutHref, aboutLanguage, aboutPaths, aboutRoute, teamAnchor, type AboutId, type AboutLang } from '../src/domain/about';
import { aboutSchema } from '../src/domain/aboutSchema';
import { AboutContent } from '../src/components/AboutContent';
import { lifestyle,lifestylePage } from '../src/domain/lifestyle';
import { phuketHomes } from '../src/data/phuketHomes';
import { editorialDevelopment } from '../src/data/developments';
import { language, languages, localText, type Locale } from '../src/locales';
import de from '../src/locales/de.json';
import fr from '../src/locales/fr.json';
import th from '../src/locales/th.json';
import zh from '../src/locales/zh.json';
const serverCatalogs = { de, fr, th, zh, en: {}, ru: {} };
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SafetyPage,safetyLang,safetyCopy,safetyLocales,safetyUrl} from '../src/components/Safety';
import {marketRoute} from '../src/domain/marketHubs';
import type { Express, Request, Response } from 'express';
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
const KNOWN_TABS = new Set<string>(['home', ...PUBLIC_TABS]);
const PRIVATE_TABS = new Set(['consoles', 'crm-profile', 'destination-config', 'drive']);

export function notFound(req: Request, res: Response): void {
  res.status(404).set('X-Robots-Tag', 'noindex').set('Cache-Control', 'no-store');
  if (req.path.startsWith('/api/')) {
    res.json({ error: 'Not found' });
    return;
  }
  const en = req.query.lang === 'en';
  res.type('html').send(`<!doctype html><html lang="${en ? 'en' : 'ru'}"><meta charset="utf-8">
    <title>404 · myUNO</title><h1>${en ? 'Page not found' : 'Страница не найдена'}</h1>
    <a href="/?lang=${en ? 'en' : 'ru'}">${en ? 'Home' : 'На главную'}</a></html>`);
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
  const projectId = tab === 'stays' && q.project && SAFE_ID.test(q.project) ? q.project : undefined;
  return { tab, lang: q.lang === 'ru' ? 'ru' : 'en', projectId };
}

const h1For = (tab: MetaTab, lang: 'ru' | 'en', place = 'Phuket'): string => {
  const ru = lang === 'ru';
  const map: Partial<Record<MetaTab, [string, string]>> = {
    home: [`${place}: жильё, впечатления и сервисы`, `${place}: stays, experiences and services`],
    stays: ['Аренда жилья', 'Stays'],
    experiences: ['Впечатления', 'Experiences'],
    services: ['Услуги для жизни на острове', 'Services for island life'],
    situations: ['Особые ситуации', 'Expat life'],
    relocation: ['Переезд и визы', 'Visas & relocation'],
    investments: ['Покупка недвижимости', 'Property for sale'],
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
  const alternates = (['en', 'ru'] as const).map(locale =>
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
  const knownLocation = !!destination && ['phuket', 'chiang_mai', 'bali'].includes(destination);
  const route=req.market?marketRoute(req.market):undefined;
  const heading=route?.niche?.[lang==='ru'?2:3]??route?.hub[lang];
  const meta = pageMeta(tab, lang, place, place === 'Bali' ? 'Indonesia' : 'Thailand', useProject?.title);
  if(heading)meta.title=heading+' · '+place+' | myUNO';
  const description = useProject?.description ? useProject.description.slice(0, 280) :
    useProject && !knownLocation ? meta.title : meta.description;
  const qs = new URLSearchParams();
  if (tab !== 'home') qs.set('tab', tab);
  if (useProject) qs.set('project', useProject.id);
  if (!useProject && destination && destination !== 'phuket' && SAFE_ID.test(destination)) qs.set('dest', destination);
  const forLang = (language: string) => {
    const params = new URLSearchParams(qs);
    params.set('lang', language);
    if(route)return origin+req.market+'?lang='+language;
    return `${origin}/?${params}`;
  };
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
  const preload = html.match(/<link rel="preload" as="image" href="(\/assets\/hero_phuket_villa_[\w-]+\.webp)"[^>]*>/);
  const home = (!req.tab || req.tab === 'home') && (!req.dest || req.dest === 'phuket');
  if (preload && !home) html = html.replace(preload[0], '');
  const safetyLink=home?`<a href="${safetyUrl(lang)}">${safetyCopy(lang,'title')} · ${safetyCopy(lang,'hint')}</a>`:'';
  const aboutLink = home ? `<a href="${aboutHref('about', lang)}">${escapeHtml(aboutCopy[lang].links.about)}</a>` : '';
  if (home && preload) {
    const heading = lang === 'ru' ? 'Жильё и услуги · Пхукет' : 'Homes and services · Phuket';
    const intro = `<div id="root"><header class="launch-header">myUNO</header>
      <main class="launch-home">
        <img src="${preload[1]}" fetchpriority="high" alt=""/>
        <div><h1>${heading}</h1><p>${lang === 'ru' ? 'Найдите квартиру, выберите экскурсию или закажите трансфер.' : 'Rent, buy, explore and get local support.'}</p>
          <nav>${['stays', 'experiences', 'services', 'investments'].map(key =>
            `<a href="/?tab=${key}&amp;lang=${lang}">${escapeHtml(h1For(key as MetaTab, lang))}</a>`
          ).join('')}<a href="/phuket/guides" hreflang="ru">${lang === 'ru' ? 'Гиды по Пхукету' : 'Phuket guides · RU'}</a>${safetyLink}${aboutLink}</nav>
        </div>
      </main></div>`;
    return html.replace('<div id="root"></div>', () => intro);
  }
  const block = `<div id="root"><main><h1>${h1}</h1><p>${escapeHtml(description)}</p>${extra ? `<p>${extra}</p>` : ''}${safetyLink}${aboutLink}</main></div>`;
  return html.replace('<div id="root"></div>', () => block);
}

export function safetyHtml(template:string,origin:string,raw:unknown){
  const locale=safetyLang(raw);
  const title=escapeHtml(safetyCopy(locale,'title')+' · '+safetyCopy(locale,'place')+' | myUNO');
  const description=escapeHtml(safetyCopy(locale,'hint')+' · '+safetyCopy(locale,'urgent'));
  const url=escapeHtml(origin+safetyUrl(locale));
  const alternates=safetyLocales.map(lang=>`<link rel="alternate" hreflang="${lang}" href="${escapeHtml(origin+safetyUrl(lang))}" />`).join('');
  const body=renderToStaticMarkup(createElement(SafetyPage,{locale}));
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
  appUrl: string | undefined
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
      res.type('html').set('Cache-Control', 'public, max-age=300').send(html);
    } catch (error) {
      next(error);
    }
  });
  app.get(['/lifestyle','/lifestyle/phuket','/lifestyle/bali'],async(req,res,next)=>{
    try{
      const id=lifestylePage(req.path);
      if(!id)return notFound(req,res);
      const lang=req.query.lang==='ru'?'ru':'en';
      const origin=publicOrigin(appUrl,req.get('host'),req.protocol);
      const item=lifestyle[id], title=escapeHtml(lang==='ru'?item.ru:item.en);
      const description=escapeHtml(lang==='ru'?item.introRu:item.introEn);
      const canon=escapeHtml(origin+item.path+'?lang='+lang);
      const noindex=id==='bali'||['read','q','section','view'].some(k=>Object.hasOwn(req.query,k));
      const alternates=['ru','en'].map(l=>'<link rel="alternate" hreflang="'+l+'" href="'+escapeHtml(origin+item.path+'?lang='+l)+'" />').join('');
      const links=Object.values(lifestyle).map(row=>'<a href="'+row.path+'?lang='+lang+'">'+row.label+'</a>').join(' ');
      const body='<div id="root"><main class="launch-home"><h1>'+title+'</h1><p>'+description+'</p><nav>'+links+(id==='phuket'?' <a href="/phuket/guides">Phuket guides</a>':'')+'</nav></main></div>';
      const html=(await readTemplate()).replace(/<html lang="[^"]*"/,'<html lang="'+lang+'"')
        .replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+title+' | '+item.label+' · myUNO</title>')
        .replace(/<meta\s+name="description"[^>]*>/,()=>'<meta name="description" content="'+description+'" />')
        .replace(/<link\s+rel="canonical"[^>]*>/,()=>'<link rel="canonical" href="'+canon+'" />'+(noindex?'':alternates))
        .replace(/<meta\s+name="robots"[^>]*>/,()=>'<meta name="robots" content="'+(noindex?'noindex,follow':'index,follow')+'" />')
        .replace(/<meta\s+property="og:title"[^>]*>/,()=>'<meta property="og:title" content="'+title+'" />')
        .replace(/<meta\s+property="og:description"[^>]*>/,()=>'<meta property="og:description" content="'+description+'" />')
        .replace(/<meta\s+property="og:url"[^>]*>/,()=>'<meta property="og:url" content="'+canon+'" />')
        .replace(/<meta\s+name="twitter:title"[^>]*>/,()=>'<meta name="twitter:title" content="'+title+'" />')
        .replace(/<meta\s+name="twitter:description"[^>]*>/,()=>'<meta name="twitter:description" content="'+description+'" />')
        .replace('<div id="root"></div>',()=>body);
      return res.type('html').send(html);
    }catch(error){next(error)}
  });
  app.get('/phuket/safety',async(req,res,next)=>{
    try{
      const origin=publicOrigin(appUrl,req.get('host'),req.protocol);
      res.type('html').send(safetyHtml(await readTemplate(),origin,req.query.lang));
    }catch(error){next(error)}
  });
  app.get(['/','/index.html',/^\/[a-z_]+\/(real-estate|experiences|services)(\/[a-z-]+)?\/?$/], async (req: Request, res: Response, next) => {
    try {
      const origin = publicOrigin(appUrl, req.get('host'), req.protocol);
      const explicitLang = req.query.lang === 'ru' || req.query.lang === 'en';
      if (!explicitLang) res.vary('Accept-Language');
      const firstLanguage = req.get('accept-language')?.split(/[,;]/)[0].trim();
      const preferred = /^ru(?:-|$)/i.test(firstLanguage ?? '') ? 'ru' : 'en';
      const route=marketRoute(req.path);
      if(!route&&!['/','/index.html'].includes(req.path))return notFound(req,res);
      const q:PageRequest = { dest: String(req.query.dest ?? ''), tab: String(req.query.tab ?? ''), lang: explicitLang ? String(req.query.lang) : preferred, project: String(req.query.project ?? '') };
      if(route){q.market=req.path.replace(/\/$/,'');q.tab=route.tab;q.dest=route.dest;q.project=''}
      const { projectId } = normalizeRequest(q);
      const isPrivate = PRIVATE_TABS.has(q.tab) || Boolean(req.query.checkout || req.query.session_id);
      if ((q.tab && !KNOWN_TABS.has(q.tab) && !PRIVATE_TABS.has(q.tab)) || (q.project && !projectId)) {
        return notFound(req, res);
      }
      let project: ProjectSummary | null = null;
      const entry = editorialDevelopment(projectId) ?? (projectId==='layantara-villa-resort'?phuketHomes.find(h=>h.id===projectId):undefined);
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
      if (isPrivate) res.set('X-Robots-Tag', 'noindex, nofollow');
      res.type('html').set('Cache-Control', isPrivate || projectId ? 'private, no-store' : 'public, max-age=300')
        .send(renderPage(await readTemplate(), origin, q, project));
    } catch (err) {
      next(err);
    }
  });
}
