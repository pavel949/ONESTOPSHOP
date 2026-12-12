import type { Express } from 'express';

/** Pages a search engine should index. Everything else (consoles, hub, settings) is private or per-user. */
export const PUBLIC_TABS = ['stays', 'experiences', 'services', 'situations', 'relocation', 'investments', 'become-partner'] as const;

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;

function xmlEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function buildRobots(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /*?*tab=consoles',
    'Disallow: /*?*tab=crm-profile',
    'Disallow: /*?*tab=destination-config',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemap(origin: string, projectIds: string[], lastmod?: string): string {
  const urls = [
    `${origin}/`,
    ...PUBLIC_TABS.map((tab) => `${origin}/?tab=${tab}`),
    ...projectIds.filter((id) => SAFE_ID.test(id)).map((id) => `${origin}/?tab=stays&project=${encodeURIComponent(id)}`),
  ];
  const body = urls
    .map((loc) => `  <url><loc>${xmlEscape(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** The public origin, from APP_URL when set, otherwise from the request. Never trusts a client-supplied scheme list. */
export function publicOrigin(appUrl: string | undefined, host: string | undefined, protocol: string): string {
  if (appUrl) {
    try {
      const url = new URL(appUrl);
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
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
  appUrl: string | undefined
): void {
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(buildRobots(publicOrigin(appUrl, req.get('host'), req.protocol)));
  });
  app.get('/sitemap.xml', async (req, res) => {
    let ids: string[] = [];
    try {
      ids = await listProjectIds();
    } catch {
      res.status(503).set('Retry-After', '60').set('Cache-Control', 'no-store').end();
      return;
    }
    res
      .type('application/xml')
      .set('Cache-Control', 'public, max-age=3600')
      .send(buildSitemap(publicOrigin(appUrl, req.get('host'), req.protocol), ids));
  });
}
