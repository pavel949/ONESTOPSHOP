import type { Express } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { publicOrigin } from './seo';
import { editionDay, eventFilters, matchItem, sectionIds, sections, storyItem, type Section } from '../src/domain/edition';
import {
  editorialByline, publicByline, lifestyle, lifestyleArticleUrl,
  type LifestyleArticle,
} from '../src/domain/lifestyle';

type Language = LifestyleArticle['locale'];
type Island = LifestyleArticle['destination'];
type Media = LifestyleArticle['media'][number];
type RenderOptions = {
  alternates?: Partial<Record<Language, string>>;
  unavailable?: boolean;
  next?: string;
};
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]!));
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
const iso = (n?: number | null) => n && Number.isFinite(new Date(n).getTime()) ? new Date(n).toISOString() : undefined;
const slugOk = (s: string) => s.length <= 128 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const other = (l: Language) => l === 'ru' ? 'en' : 'ru';

export function lifestyleSeoRoute(path: string) {
  const clean = path.replace(/\/$/, '');
  if (clean === '/lifestyle') return {destination: 'phuket' as Island, kind: 'destination', slug: ''};
  const m = clean.match(/^\/lifestyle\/(phuket|bali)(?:\/(articles|category)\/([^/]+)|\/(archive))?$/);
  if (!m) return null;
  try {
    const slug = decodeURIComponent(m[3] || '');
    if (m[2] === 'articles' && (!slugOk(slug) || slug !== m[3])) return null;
    if (m[2] === 'category' && (!slug.trim() || slug.length > 120 || /[/\\\x00-\x1f]/.test(slug))) return null;
    return {destination: m[1] as Island, kind: m[2] || m[4] || 'destination', slug};
  } catch { return null; }
}

// The CMS accepts HTTPS editorial sources and excludes quarantined media.
function publicUrl(url?: string) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch { return false; }
}

function videoEmbed(url: string) {
  const u = new URL(url);
  const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) :
    ['youtube.com','www.youtube.com'].includes(u.hostname) && u.pathname === '/watch' ? u.searchParams.get('v') : '';
  return id && /^[\w-]{11}$/.test(id) ? 'https://www.youtube-nocookie.com/embed/' + id : undefined;
}

function mediaHtml(m: Media, ru: boolean) {
  const caption = [m.caption || m.alt, m.credit, m.capturedAt, m.license].filter(Boolean).map(esc).join(' · ');
  const src = esc(m.url), alt = esc(m.alt);
  const file = m.kind === 'image' ? `<img loading="lazy" src="${src}" alt="${alt}">` :
    (m.kind === 'video' && publicUrl(m.poster) ? `<img loading="lazy" src="${esc(m.poster)}" alt="">` : '') +
    `<a href="${src}" rel="noopener noreferrer">${m.kind === 'pdf' ? 'PDF' : ru ? 'Видео' : 'Video'} · ${alt}</a>`;
  const transcript = m.kind === 'video' && m.transcript ?
    `<details><summary>${ru ? 'Текст видео' : 'Video transcript'}</summary><p>${esc(m.transcript)}</p></details>` : '';
  return `<figure>${file}<figcaption>${caption}</figcaption>${transcript}</figure>`;
}

function articleContent(a: LifestyleArticle, origin: string, canonical: string) {
  const ru = a.locale === 'ru';
  const author = publicByline(a.author);
  const sources = a.sources.filter(s => publicUrl(s.url));
  const media = a.media.filter(m => publicUrl(m.url));
  const absolute = (url: string) => new URL(url, origin).href;
  const images = media.filter(m => m.kind === 'image').map(m => absolute(m.url));
  const videos = media.flatMap(m => {
    if (m.kind !== 'video' || !m.transcript || !publicUrl(m.poster) || !iso(a.publishedAt) || !m.url.startsWith('https://')) return [];
    const embedUrl = videoEmbed(m.url);
    if (!embedUrl) return [];
    return [{
      '@type':'VideoObject', name:m.alt, description:m.caption || a.summary,
      thumbnailUrl:absolute(m.poster!), uploadDate:iso(a.publishedAt), transcript:m.transcript,
      embedUrl, ...(m.durationSeconds ? {duration:'PT' + m.durationSeconds + 'S'} : {}),
    }];
  });
  const event = a.kind === 'event' && a.event && a.venue ?
    {'@type':'Event', name:a.title, startDate:a.event.startsAt, endDate:a.event.endsAt,
      location:{'@type':'Place', name:a.venue, ...((a.coordinates||a.event.coordinates)?{geo:{'@type':'GeoCoordinates',latitude:(a.coordinates||a.event.coordinates)!.lat,longitude:(a.coordinates||a.event.coordinates)!.lng}}:{}), ...(publicUrl(a.mapUrl) ? {hasMap:a.mapUrl} : {})}} : undefined;
  const schema = {
    '@context':'https://schema.org', '@type':a.kind === 'news' ? 'NewsArticle' : 'Article',
    headline:a.title, description:a.summary, inLanguage:a.locale, mainEntityOfPage:canonical,
    author:{'@type':author === editorialByline ? 'Organization' : 'Person', name:author},
    publisher:{'@type':'Organization', name:'myUNO', url:origin},
    datePublished:iso(a.publishedAt), dateModified:iso(a.updatedAt),
    citation:sources.map(s => absolute(s.url)), about:event,
    spatialCoverage:{'@type':'Place', name:[a.area, a.destination === 'phuket' ? 'Phuket' : 'Bali'].filter(Boolean).join(', ')},
    ...(images.length ? {image:images} : {}), ...(videos.length ? {video:videos} : {}),
  };
  const dates = a.event ? `<p><time datetime="${esc(a.event.startsAt)}">${esc(a.event.startsAt)}</time> – <time datetime="${esc(a.event.endsAt)}">${esc(a.event.endsAt)}</time></p>` : '';
  const info = [a.area, a.venue, a.cost].filter(Boolean).map(esc).join(' · ');
  const map = publicUrl(a.mapUrl) ? `<a href="${esc(a.mapUrl)}">${ru ? 'На карте' : 'View map'}</a>` : '';
  const html = `<article><h1>${esc(a.title)}</h1><p>${esc(a.summary)}</p>
    <p>${esc(author)} · ${ru ? 'Проверено' : 'Checked'} <time datetime="${esc(a.checkedAt)}">${esc(a.checkedAt)}</time></p>
    ${a.disclosure ? '<p>' + esc(a.disclosure) + '</p>' : ''}
    ${a.eventPast ? '<p>' + (ru ? 'Мероприятие завершилось' : 'This event has ended') + '</p>' : ''}
    ${dates}${info || map ? '<p>' + info + ' ' + map + '</p>' : ''}
    ${a.body.split(/\n\s*\n/).map(p => '<p>' + esc(p).replace(/\n/g,'<br>') + '</p>').join('')}
    ${media.map(m => mediaHtml(m, ru)).join('')}
    ${a.correction ? '<p>' + (ru ? 'Исправление · ' : 'Correction · ') + esc(a.correction) + '</p>' : ''}
    <h2>${ru ? 'Источники' : 'Sources'}</h2><ul>
    ${sources.map(s => `<li><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.title)}</a></li>`).join('')}
    </ul></article>`;
  return {html, schema, image: images[0] || videos[0]?.thumbnailUrl};
}

/** The CMS controls publication, expiry and review. Do not pass draft collections here. */
export function renderLifestyleHtml(
  path: string, articles: LifestyleArticle[], origin: string, locale: Language, query = '', options: RenderOptions = {},
) {
  const route = lifestyleSeoRoute(path);
  if (!route) return null;
  const {destination, kind, slug} = route;
  const ru = locale === 'ru', base = origin.replace(/\/$/, '');
  const edition = lifestyle[destination], root = edition.path + '?lang=' + locale;
  const published = articles.filter(a => a.status === 'published' && a.destination === destination && slugOk(a.slug));
  const list = published.filter(a => a.locale === locale && (kind === 'archive' || kind === 'articles' || !a.eventPast));
  const article = kind === 'articles' ? list.find(a => a.slug === slug) : undefined;
  const day = editionDay(destination);
  const params = new URLSearchParams();
  const selected = kind === 'category' ?
    list.filter(a => matchItem(storyItem(a), slug, params, day, destination)) : list;
  const missing = kind === 'articles' && !article;
  const original = missing && published.find(a => a.slug === slug && a.locale !== locale);
  const category = slug==='events' ? (ru?'Афиша событий':'Events calendar') : sectionIds.includes(slug as Section) ? sections[slug as Section][ru ? 0 : 1] : slug;
  const section = kind === 'archive' ? (ru ? 'Архив' : 'Archive') : kind === 'category' ? category : '';
  const title = article?.title || (missing ? (ru ? 'Материал не найден' : 'Story not found') :
    [section, ru ? edition.ru : edition.en].filter(Boolean).join(' · '));
  const description = article?.summary || (ru ? edition.introRu : edition.introEn);
  const suffix = kind === 'articles' ? '/articles/' + slug : kind === 'category' ? '/category/' + encodeURIComponent(slug) :
    kind === 'archive' ? '/archive' : '';
  const canonical = base + edition.path + suffix + '?lang=' + locale;
  const noindex = missing || !selected.length || !!query || !!options.unavailable;
  const otherLang = other(locale);
  // Equal slugs across languages can refer to unrelated articles. Only an explicit translation link counts.
  const translated = article?.storyId && (options.alternates?.[otherLang] ||
    published.find(a => a.locale === otherLang && a.storyId === article.storyId)?.slug);
  const alternate = translated && slugOk(translated) ?
    lifestyleArticleUrl({destination, locale:otherLang, slug:translated}) : '';
  const alternates = !noindex && alternate ?
    `<link rel="alternate" hreflang="${locale}" href="${esc(canonical)}"><link rel="alternate" hreflang="${otherLang}" href="${esc(base + alternate)}">` : '';
  const otherLink = original ? lifestyleArticleUrl(original) : alternate;
  const languageLink = otherLink ? `<a href="${esc(otherLink)}" lang="${otherLang}">${otherLang === 'ru' ? 'Читать на русском' : 'Read in English'}</a>` : '';
  const archive = `<a href="${edition.path}/archive?lang=${locale}">${ru ? 'Архив' : 'Archive'}</a>`;
  const guides = destination === 'phuket' ? `<a href="/phuket/guides?lang=${locale}">${ru ? 'Гиды по Пхукету' : 'Phuket guides'}</a>` : '';
  const story = article && articleContent(article, base, canonical);
  const cards = selected.map(a => `<article><h2><a href="${esc(lifestyleArticleUrl(a))}">${esc(a.title)}</a></h2><p>${esc(a.summary)}</p></article>`).join('');
  const next = options.next ? `<a rel="next" href="${esc(options.next)}">${ru ? 'Ещё материалы' : 'More stories'}</a>` : '';
  const feed = options.unavailable ? (ru ? 'Журнал временно недоступен.' : 'The magazine is temporarily unavailable.') :
    missing ? languageLink : cards || (ru ? 'Пока нет публикаций.' : 'No published stories yet.');
  const body = `<main class="launch-home"><nav><a href="/?lang=${locale}">myUNO</a> · <a href="${root}">${edition.label}</a></nav>
    ${story ? story.html + languageLink : '<h1>' + esc(title) + '</h1>' + feed + next}
    <nav>${archive} ${guides}</nav></main>`;
  const schema = story?.schema || (!noindex ? {
    '@context':'https://schema.org', '@type':'CollectionPage', name:title, url:canonical, description, inLanguage:locale,
    mainEntity:{'@type':'ItemList', itemListElement:selected.map((a,i) =>
      ({'@type':'ListItem', position:i+1, url:base + lifestyleArticleUrl(a), name:a.title}))},
  } : null);
  const pageTitle = esc(title + ' | myUNO Lifestyle');
  const image = story?.image;
  const head = `<title>${pageTitle}</title><meta name="description" content="${esc(description)}">
    <link rel="canonical" href="${esc(canonical)}">${alternates}
    <meta name="robots" content="${noindex ? 'noindex,follow' : 'index,follow'}">
    <meta property="og:site_name" content="myUNO"><meta property="og:type" content="${article ? 'article' : 'website'}">
    <meta property="og:title" content="${pageTitle}"><meta property="og:description" content="${esc(description)}">
    <meta property="og:url" content="${esc(canonical)}">
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
    <meta name="twitter:title" content="${pageTitle}"><meta name="twitter:description" content="${esc(description)}">
    ${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:image" content="${esc(image)}">` : ''}
    ${schema ? `<script type="application/ld+json">${json(schema)}</script>` : ''}`;
  return {status:missing ? 404 : 200, title, description, canonical, noindex, head, body};
}

type SitemapStory = Pick<LifestyleArticle, 'destination'|'slug'|'locale'|'status'|'checkedAt'|'updatedAt'|'eventPast'>;
export function lifestyleSitemapEntries<T extends SitemapStory>(articles: T[], origin: string) {
  return articles.filter(a => a.status === 'published' && slugOk(a.slug)).map(a => ({
    loc:origin.replace(/\/$/, '') + lifestyleArticleUrl(a), lastmod:iso(a.updatedAt) || a.checkedAt,
    ...(a.eventPast ? {archive:true} : {}),
  }));
}

/** Full enumeration is reserved for the sitemap. Retain only URL facts between CMS pages. */
export async function listPublishedLifestyle(db: Firestore | null): Promise<SitemapStory[]> {
  if (!db) return [];
  const {listLifestyleStories} = await import('./lifestyleCms');
  const groups = await Promise.all((['phuket','bali'] as const).map(async destination => {
    const result: SitemapStory[] = [];
    let cursor: string | undefined;
    do {
      const page = await listLifestyleStories(db, destination, {limit:200, cursor, archive:'1'});
      for (const {slug, locale, status, checkedAt, updatedAt, eventPast} of page.articles)
        result.push({destination, slug, locale, status, checkedAt, updatedAt, eventPast});
      if (cursor && page.nextCursor === cursor) throw new Error('Lifestyle cursor did not advance');
      cursor = page.nextCursor || undefined;
    } while (cursor);
    return result;
  }));
  return groups.flat();
}

function withEditionTemplate(html: string, locale: Language, result: {head:string;body:string}) {
  return html.replace(/<html[^>]*>/i, '<html lang="' + locale + '">')
    .replace(/<link rel="preload" as="image" href="[^"]*hero_[^"]+"[^>]*>/gi, '')
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+(?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/gi, '')
    .replace(/<link\s+rel="(?:canonical|alternate)"[^>]*>/gi, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi, '')
    .replace('</head>', () => result.head + '</head>')
    .replace('<div id="root"></div>', () => '<div id="root">' + result.body + '</div>');
}

export function registerLifestylePages(
  app: Express, template: () => Promise<string>, db: Firestore | null, appUrl: string | undefined,
) {
  app.get(/^\/lifestyle(?:\/(?:phuket|bali)(?:\/.*)?)?\/?$/, async (req, res, next) => {
    const route = lifestyleSeoRoute(req.path);
    if (!route) {
      res.status(404).set('X-Robots-Tag', 'noindex').type('html').send(
        '<!doctype html><html><title>404</title><h1>Страница не найдена / Page not found</h1><a href="/lifestyle">Lifestyle</a></html>');
      return;
    }
    const {destination, kind, slug} = route;
    const param = (key: string) => typeof req.query[key] === 'string' ? req.query[key] as string : '';
    const requested = param('lang') || req.get('accept-language')?.split(/[,;]/)[0] || 'en';
    const locale: Language = /^ru(?:-|$)/i.test(requested) ? 'ru' : 'en';
    const origin = publicOrigin(appUrl, req.get('host'), req.protocol);
    const articles: LifestyleArticle[] = [];
    const options: RenderOptions = {unavailable:!db};
    let status = !db && kind === 'articles' ? 503 : 0;
    const filters = ['q','audience','area','kind','when',...eventFilters];
    const filtered = ['read','topic','section','view','cursor','saved',...filters].some(k => Object.hasOwn(req.query,k));
    try {
      if (db) {
        const {findLifestyleStory, listLifestyleStories} = await import('./lifestyleCms');
        if (kind === 'articles') {
          const story = await findLifestyleStory(db, destination, locale, slug);
          if (story) {
            articles.push(story.article);
            options.alternates = story.alternates;
          } else {
            const original = await findLifestyleStory(db, destination, other(locale), slug);
            if (original) articles.push(original.article);
          }
        } else {
          const section = kind === 'category' ? slug :
            (param('view') || param('read') ? '' : (param('topic') || param('section')).slice(0,120));
          const active = Object.fromEntries(filters.map(key => [key, param(key).trim().slice(0,100)] as const).filter(([,value])=>value));
          const page = await listLifestyleStories(db, destination, {
            lang:locale, limit:50, section, ...active, cursor:param('cursor') || undefined,
            ...(kind === 'archive' ? {archive:'1' as const} : {}),
          });
          articles.push(...page.articles);
          if (page.nextCursor) {
            const params = new URLSearchParams({lang:locale, cursor:page.nextCursor});
            if (section && kind !== 'category') params.set('section', section);
            for (const [key,value] of Object.entries(active)) params.set(key,value);
            options.next = req.path + '?' + params;
          }
        }
      }
    } catch (e) {
      if ((e as {status?:number})?.status === 400) status = 400;
      else { status = 503; options.unavailable = true; }
    }
    const result = renderLifestyleHtml(req.path, articles, origin, locale, filtered ? 'filtered' : '', options);
    if (!result) return next();
    if (status === 503) res.set('Retry-After','60');
    try {
      const html = withEditionTemplate(await template(), locale, result);
      res.status(status || result.status).set('Cache-Control','no-store')
        .set('X-Robots-Tag', result.noindex ? 'noindex,follow' : 'index,follow').type('html').send(html);
    } catch (error) { next(error); }
  });
}
