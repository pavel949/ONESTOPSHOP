import { aboutPaths, aboutHref, type AboutId } from '../src/domain/about';
import { developments } from '../src/data/developments';
import { languages } from '../src/locales';
import { marketPath } from '../src/domain/marketHubs';
import { PILOT_PROJECT, PILOT_SERVICE_PATH } from '../src/domain/pilot';
import type { Express } from 'express';

/** Pages a search engine should index. Everything else (consoles, hub, settings) is private or per-user. */
export const PUBLIC_TABS = [
  'stays',
  'experiences',
  'services',
  'situations',
  'relocation',
  'investments',
  'become-partner',
] as const;

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildRobots(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /*?*tab=consoles',
    'Disallow: /*?*tab=crm-profile',
    'Disallow: /*?*tab=destination-config',
    'Disallow: /*?*tab=drive',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

/** While the pilot is on, search engines get only the pages a guest can really order from, plus help and legal pages. */
export function buildPilotSitemap(origin: string): string {
  const pages = [
    `${origin}/`,
    ...['ru', 'en'].flatMap(lang => [
      `${origin}/?tab=stays&project=${PILOT_PROJECT}&lang=${lang}`,
      `${origin}${PILOT_SERVICE_PATH}?lang=${lang}`,
      `${origin}/phuket/safety?lang=${lang}`,
      `${origin}/phuket/sos?lang=${lang}`,
    ]),
    ...(Object.keys(aboutPaths) as AboutId[]).flatMap(page => (['en', 'ru'] as const).map(lang => origin + aboutHref(page, lang))),
  ];
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map(loc => `  <url><loc>${xmlEscape(loc)}</loc></url>`).join('\n') + '\n</urlset>\n';
}

type GuideMap = { id: string; updated: number }[];
type LifestyleMap = {loc:string; lastmod:string; archive?:boolean}[];
export function buildSitemap(
  origin: string,
  projectIds: string[],
  lastmod?: string,
  guides?: GuideMap,
  lifestyleEntries: LifestyleMap = [],
): string {
  // Discover only editions with a public story in this language. Preserve the legacy guide index.
  const editions = new Set<string>();
  for (const entry of lifestyleEntries) {
    if (!entry.loc.startsWith(origin + '/lifestyle/')) continue;
    const match = entry.loc.slice(origin.length).match(/^\/lifestyle\/(phuket|bali)\/articles\/[a-z0-9-]+\?lang=(ru|en)$/);
    if (match) editions.add(origin + '/lifestyle/' + match[1] + (entry.archive ? '/archive' : '') + '?lang=' + match[2]);
  }
  const urls = [
    ...editions,
    `${origin}/`,
    ...(Object.keys(aboutPaths) as AboutId[]).flatMap(page =>
      (['en','ru'] as const).map(lang => origin + aboutHref(page, lang))),
    ...['ru','en','th','fr','de','zh'].map(lang=>origin+'/phuket/safety?lang='+lang),
    ...['ru','en'].map(lang=>origin+'/phuket/sos?lang='+lang),
    ...(guides ? [origin + '/phuket/guides'] : []),
    ...PUBLIC_TABS.map(tab => {
      const path = marketPath(new URLSearchParams({ tab }));
      return origin + (path === '/' ? '/?tab=' + tab : path);
    }),
    ...developments.flatMap(item => Object.keys(languages).map(lang =>
      origin+'/?tab=stays&project='+encodeURIComponent(item.id)+'&lang='+lang)),
    ...projectIds
      .filter((id) => SAFE_ID.test(id))
      .map((id) => `${origin}/?tab=stays&project=${encodeURIComponent(id)}`),
  ];
  const body = urls
    .map(
      (loc) =>
        `  <url><loc>${xmlEscape(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`,
    )
    .concat(
      (guides ?? [])
        .filter((g) => SAFE_ID.test(g.id))
        .map(
          (g) =>
            `  <url><loc>${xmlEscape(origin)}/phuket/guides/${g.id}</loc><lastmod>${new Date(g.updated).toISOString()}</lastmod></url>`,
        ),
    )
    .concat(lifestyleEntries.map(e=>`  <url><loc>${xmlEscape(e.loc)}</loc><lastmod>${xmlEscape(e.lastmod)}</lastmod></url>`))
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** The public origin, from APP_URL when set, otherwise from the request. Never trusts a client-supplied scheme list. */
export function publicOrigin(
  appUrl: string | undefined,
  host: string | undefined,
  protocol: string,
): string {
  if (appUrl) {
    try {
      const url = new URL(appUrl);
      if (url.protocol === 'https:' || url.protocol === 'http:')
        return url.origin;
    } catch {
      /* fall through to the request */
    }
  }
  const safeHost = host && /^[A-Za-z0-9.:-]+$/.test(host) ? host : 'localhost';
  return `${protocol === 'https' ? 'https' : 'http'}://${safeHost}`;
}

export function registerSeoRoutes(
  app: Express,
  listProjectIds: () => Promise<string[]>,
  appUrl: string | undefined,
  listGuides?: () => Promise<GuideMap>,
  listLifestyle?:(origin:string)=>Promise<LifestyleMap>,
  pilot?: () => Promise<boolean>,
): void {
  app.get('/robots.txt', (req, res) => {
    res
      .type('text/plain')
      .send(buildRobots(publicOrigin(appUrl, req.get('host'), req.protocol)));
  });
  const sitemapCache = new Map<string, { at: number; xml: string }>();
  const SITEMAP_TTL_MS = 5 * 60 * 1000;
  app.get('/sitemap.xml', async (req, res) => {
    const origin = publicOrigin(appUrl, req.get('host'), req.protocol);
    if (await pilot?.().catch(() => false)) {
      res.type('application/xml').set('Cache-Control', 'public, max-age=300').send(buildPilotSitemap(origin));
      return;
    }
    const cached = sitemapCache.get(origin);
    if (cached && Date.now() - cached.at < SITEMAP_TTL_MS) {
      res.type('application/xml').set('Cache-Control', 'public, max-age=300').send(cached.xml);
      return;
    }
    let ids: string[] = [];
    let guides: GuideMap | undefined;
    let lifestyleEntries: LifestyleMap = [];
    try {
      [ids, guides, lifestyleEntries] = await Promise.all([listProjectIds(), listGuides?.(),listLifestyle?.(publicOrigin(appUrl,req.get('host'),req.protocol))||Promise.resolve([])]);
    } catch {
      res
        .status(503)
        .set('Retry-After', '60')
        .set('Cache-Control', 'no-store')
        .end();
      return;
    }
    const xml = buildSitemap(origin, ids, undefined, guides, lifestyleEntries);
    if (sitemapCache.size >= 4) sitemapCache.clear();
    sitemapCache.set(origin, { at: Date.now(), xml });
    res.type('application/xml').set('Cache-Control', 'public, max-age=300').send(xml);
  });
}
