import type { Express, Request, Response } from 'express';
import { pageMeta, type MetaTab } from '../src/domain/pageMeta';
import { PUBLIC_TABS, publicOrigin } from './seo';
import { VERTICALS, allNavPaths, subPath } from '../src/config/navigation';
import { legacyQueryToPath, pathToState } from '../src/domain/routes';

/**
 * Crawler-ready HTML. The SPA still renders in the browser; what is added here is the part a search engine
 * or a link preview reads without running scripts: title, description, canonical, one H1, a short text,
 * and JSON-LD for a project. React replaces the static block on mount, so there is no hydration to keep in sync.
 */

export interface ProjectSummary {
  id: string;
  title: string;
  description?: string;
  area?: string;
  developer?: string;
  completionQuarter?: string;
  minSalePriceUsd?: number;
  image?: string;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const KNOWN_TABS = new Set<string>(['home', ...PUBLIC_TABS]);
const PLACE = 'Phuket';
const COUNTRY = 'Thailand';

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** JSON-LD must not close the script tag early. */
function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export interface PageRequest {
  tab?: string;
  lang?: string;
  project?: string;
  /** clean path, e.g. /experiences/yachts-fishing */
  path?: string;
  exp?: string;
  svc?: string;
}

/** Sub-marketplace title/description for a clean path, from the nav config. */
function subPageFor(path: string | null, lang: 'ru' | 'en') {
  if (!path) return null;
  for (const v of VERTICALS) {
    for (const c of v.children) {
      if (subPath(v, c) === path) return { title: c.title[lang], description: c.description[lang], parent: v.title[lang] };
    }
  }
  return null;
}

/** The canonical clean path for a request, whether it came as a path or as a legacy ?tab= URL. */
export function canonicalPath(q: PageRequest): string | null {
  if (q.path && pathToState(q.path)) return q.path.replace(/\/+$/, '').toLowerCase();
  if (q.project) return null;
  return legacyQueryToPath({ tab: q.tab, exp: q.exp, svc: q.svc });
}

/** Only known tabs and well-formed ids are honoured; everything else falls back to the home page. */
export function normalizeRequest(q: PageRequest): { tab: MetaTab; lang: 'ru' | 'en'; projectId?: string } {
  const fromPath = q.path ? pathToState(q.path) : null;
  const tabIn = fromPath ? fromPath.tab : q.tab;
  const tab = (tabIn && KNOWN_TABS.has(tabIn) ? tabIn : 'home') as MetaTab;
  const projectId = tab === 'stays' && q.project && SAFE_ID.test(q.project) ? q.project : undefined;
  return { tab, lang: q.lang === 'ru' ? 'ru' : 'en', projectId };
}

const h1For = (tab: MetaTab, lang: 'ru' | 'en'): string => {
  const ru = lang === 'ru';
  const map: Partial<Record<MetaTab, [string, string]>> = {
    home: [`${PLACE}: жильё, впечатления и сервисы`, `${PLACE}: stays, experiences and services`],
    stays: ['Аренда жилья', 'Stays'],
    experiences: ['Впечатления', 'Experiences'],
    services: ['Сервисы для жизни на острове', 'Services for island life'],
    situations: ['Особые ситуации', 'Expat life'],
    relocation: ['Переезд и визы', 'Visas & relocation'],
    investments: ['Покупка и ROI', 'Buy & ROI'],
    'become-partner': ['Стать партнёром', 'Become a partner'],
  };
  const [r, e] = map[tab] ?? ['One-Stop Abroad', 'One-Stop Abroad'];
  return ru ? r : e;
};

function setTag(html: string, pattern: RegExp, replacement: string): string {
  return pattern.test(html) ? html.replace(pattern, () => replacement) : html;
}

export function renderPage(template: string, origin: string, req: PageRequest, project?: ProjectSummary | null): string {
  const { tab, lang, projectId } = normalizeRequest(req);
  const useProject = projectId && project && project.id === projectId ? project : undefined;
  const meta = pageMeta(tab, lang, PLACE, COUNTRY, useProject?.title);
  const cPath = useProject ? null : canonicalPath(req);
  const sub = subPageFor(cPath, lang);
  const description = useProject?.description
    ? useProject.description.slice(0, 280)
    : sub
      ? `${sub.description}. ${sub.parent} · ${PLACE}`
      : meta.description;
  const qs = new URLSearchParams();
  if (!cPath && tab !== 'home') qs.set('tab', tab);
  if (useProject) qs.set('project', useProject.id);
  if (lang === 'ru') qs.set('lang', 'ru');
  const url = `${origin}${cPath ?? '/'}${qs.toString() ? `?${qs.toString()}` : ''}`;

  const title = escapeHtml(sub ? `${sub.title} — ${PLACE} | One-Stop Abroad` : meta.title);
  const desc = escapeHtml(description);
  const safeUrl = escapeHtml(url);
  let html = template;
  html = setTag(html, /<html lang="[^"]*"/, `<html lang="${lang}"`);
  html = setTag(html, /<title>[\s\S]*?<\/title>/, `<title>${title}</title>`);
  html = setTag(html, /<meta\s+name="description"\s+content="[^"]*"\s*\/>/, `<meta name="description" content="${desc}" />`);
  html = setTag(html, /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/, `<link rel="canonical" href="${safeUrl}" />`);
  html = setTag(html, /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/, `<meta property="og:title" content="${title}" />`);
  html = setTag(html, /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/, `<meta property="og:description" content="${desc}" />`);
  html = setTag(html, /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/, `<meta property="og:url" content="${safeUrl}" />`);
  html = setTag(html, /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${title}" />`);
  html = setTag(html, /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${desc}" />`);

  let extraHead = '';
  if (useProject) {
    extraHead = `<script type="application/ld+json">${jsonLd({
      '@context': 'https://schema.org',
      '@type': 'Residence',
      name: useProject.title,
      description,
      url,
      ...(useProject.image && /^https:\/\//.test(useProject.image) ? { image: useProject.image } : {}),
      address: { '@type': 'PostalAddress', addressLocality: useProject.area || PLACE, addressCountry: 'TH' },
      ...(useProject.minSalePriceUsd && useProject.minSalePriceUsd > 0
        ? { offers: { '@type': 'Offer', priceCurrency: 'USD', price: Math.round(useProject.minSalePriceUsd) } }
        : {}),
    })}</script>`;
  }
  if (extraHead) html = html.replace('</head>', () => `${extraHead}\n  </head>`);

  const h1 = escapeHtml(useProject ? useProject.title : sub ? sub.title : h1For(tab, lang));
  const extra = useProject
    ? [useProject.developer, useProject.area, useProject.completionQuarter].filter(Boolean).map((x) => escapeHtml(String(x))).join(' · ')
    : '';
  const block = `<div id="root"><main><h1>${h1}</h1><p>${desc}</p>${extra ? `<p>${extra}</p>` : ''}</main></div>`;
  return html.replace('<div id="root"></div>', () => block);
}

export function registerPrerender(
  app: Express,
  readTemplate: () => Promise<string>,
  loadProject: (id: string) => Promise<ProjectSummary | null>,
  appUrl: string | undefined
): void {
  app.get(['/', ...allNavPaths(), '/help', '/relocation'], async (req: Request, res: Response, next) => {
    try {
      const origin = publicOrigin(appUrl, req.get('host'), req.protocol);
      const q = {
        tab: String(req.query.tab ?? ''),
        lang: String(req.query.lang ?? ''),
        project: String(req.query.project ?? ''),
        exp: String(req.query.exp ?? ''),
        svc: String(req.query.svc ?? ''),
        path: req.path === '/' ? '' : req.path,
      };
      const { projectId } = normalizeRequest(q);
      let project: ProjectSummary | null = null;
      if (projectId) {
        try {
          project = await loadProject(projectId);
        } catch {
          project = null;
        }
      }
      res.type('html').set('Cache-Control', 'public, max-age=300').send(renderPage(await readTemplate(), origin, q, project));
    } catch (err) {
      next(err);
    }
  });
}
