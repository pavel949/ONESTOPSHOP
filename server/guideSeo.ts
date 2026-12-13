import {guideDestination, guideLinkLabel} from '../src/domain/guides';
import type { Express } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import {
  collection,
  doc,
  getDocs,
  getDoc,
  type Firestore as PublicDb,
} from 'firebase/firestore/lite';
import { beaches, starterGuides } from '../src/data/islandGuides';
import {
  airportDistance,
  phuketDay,
  safeLink,
  type Guide,
} from '../src/domain/guides';
import { escapeHtml as esc, notFound } from './prerender';
import { publicOrigin } from './seo';

const root = '/phuket/guides';
const idPattern = /^[a-zA-Z0-9_-]{1,128}$/;
const path = 'guideBooks/phuket/published';
type Entry = { id: string; data(): Record<string, unknown> | undefined };
type Reader = { all(): Promise<Entry[]>; one(id: string): Promise<Entry> };

// Public reads also work without a payment ledger. Never read drafts, even with admin credentials.
export function publicationReader(
  admin: Firestore | null,
  db?: PublicDb,
): Reader {
  if (admin) {
    const ref = admin.collection(path);
    return {
      all: async () =>
        (
          await ref
            .select(
              'hidden',
              'published',
              'updated',
              'content.title',
              'content.body',
              'content.topic',
            )
            .get()
        ).docs,
      one: (id) => ref.doc(id).get(),
    };
  }
  if (!db) throw new Error('Missing guide database');
  const ref = collection(db, path);
  return {
    all: async () => (await getDocs(ref)).docs,
    one: (id) => getDoc(doc(ref, id)),
  };
}

function millis(x: unknown): number {
  if (
    !x ||
    typeof x !== 'object' ||
    !('toMillis' in x) ||
    typeof x.toMillis !== 'function'
  )
    return NaN;
  return new Date(x.toMillis()).getTime();
}

function resolveGuide(entry: Entry): Guide | undefined {
  const data = entry.data();
  if (!data) return starterGuides.find((item) => item.id === entry.id);
  const published = millis(data.published),
    updated = millis(data.updated);
  if (
    data.hidden !== false ||
    !Number.isFinite(published) ||
    !Number.isFinite(updated)
  )
    return;
  const content = data.content as Partial<Guide> | null;
  if (
    typeof content?.title !== 'string' ||
    !content.title.trim() ||
    typeof content.body !== 'string' ||
    !content.body.trim()
  )
    return;
  const field = (key: keyof Guide) =>
    typeof content[key] === 'string' ? (content[key] as string) : '';
  return {
    id: entry.id,
    published,
    updated,
    title: content.title,
    body: content.body,
    kind: field('kind'),
    topic: field('topic'),
    area: field('area'),
    review: field('review'),
    image: field('image'),
    source: field('source'),
    video: field('video'),
    services: '',
  };
}

export async function guideIndex(reader: Reader) {
  const list = new Map(starterGuides.map((g) => [g.id, g]));
  for (const entry of await reader.all()) {
    if (!idPattern.test(entry.id) || entry.id === 'all') continue;
    const value = resolveGuide(entry);
    if (value) list.set(entry.id, value);
    else list.delete(entry.id);
  }
  return [...list.values()].sort((a, b) => b.updated - a.updated);
}

const style = `
body{margin:auto;max-width:48rem;padding:0 1.1rem 3rem;background:#faf9f6;color:#202728;font:1.06rem/1.65 system-ui,sans-serif;overflow-wrap:anywhere}
nav,footer{display:flex;flex-wrap:wrap;gap:.8rem;justify-content:space-between;align-items:center;border-block:1px solid #d4dcd6;padding:1.1rem 0}
a{color:#075c57;text-underline-offset:.2em}
h1{font-size:clamp(1.8rem,4vw,2.7rem);line-height:1.15;margin:.6em 0}
h2{font-size:1.25rem;line-height:1.3;margin-bottom:.2rem}
img{width:100%;height:auto;border-radius:1rem}
small,time{color:#505e5b;font-size:.9rem}
figure{margin:1rem 0}
.action{display:inline-block;background:#094e4c;color:white;padding:.8rem 1rem;border-radius:.65rem;text-decoration:none}
aside{background:#ffefbe;padding:1rem}
section{border-block-start:1px solid #d4dcd6;padding-bottom:1rem}
`;
const date = (ms: number) =>
  `<time datetime="${new Date(ms).toISOString()}">${new Date(ms).toLocaleString('ru-RU', { timeZone: 'Asia/Bangkok', dateStyle: 'long', timeStyle: 'short' })}</time>`;

function illustration(g: Guide, image: string) {
  const place = Object.hasOwn(beaches, g.id) ? beaches[g.id] : undefined;
  const credit =
    place?.[3] && g.image === '/guides/' + g.id + '.webp'
      ? `<figcaption><small>Фото · <a href="https://commons.wikimedia.org/wiki/File:${esc(place[3])}">${esc(place[4])}</a> · ${place[5] ? `<a href="https://creativecommons.org/licenses/${esc(place[5])}/">CC ${esc(place[5].toUpperCase())}</a>` : 'Общественное достояние'} · WebP, кадрирование</small></figcaption>`
      : '';
  const figure = image
    ? `<figure><img src="${esc(image)}" alt="${esc(g.title)}" referrerpolicy="no-referrer">${credit}</figure>`
    : '';
  return `${figure}${place ? `<p>От аэропорта до ориентира около ${airportDistance(place[0], place[1])} км по прямой. <a href="https://www.google.com/maps/dir/?api=1&amp;origin=8.1132,98.3169&amp;destination=${place[0]},${place[1]}">Построить маршрут</a></p>` : ''}`;
}

function article(g: Guide, image: string) {
  const target = guideDestination(g.topic);
  const body = g.body
    .split(/\n\n+/)
    .map((s) => {
      if (g.kind === 'Справочник' && /^\+66[\d ]{8,14}$/.test(s)) {
        return `<p><a href="tel:${s.replace(/ /g, '')}">${s}</a></p>`;
      }
      const [first, ...lines] = s.split('\n');
      return lines.length
        ? `<h2>${esc(first)}</h2><p>${lines.map(esc).join('<br>')}</p>`
        : `<p>${esc(first)}</p>`;
    })
    .join('\n');
  return `<article><p>${esc(g.topic)} · ${esc(g.area)}</p><h1>${esc(g.title)}</h1>
 <small>Опубликовано ${date(g.published)}<br>Обновлено ${date(g.updated)} по времени Пхукета</small>
 ${g.review && g.review <= phuketDay(Date.now()) ? '<aside>Материал требует обновления. Уточните условия перед тем, как принять решение.</aside>' : ''}
 ${g.topic === 'Экстренная помощь' ? '<p><a href="tel:1669">Скорая помощь · 1669</a> · <a href="tel:191">Полиция · 191</a></p>' : ''}
 ${illustration(g, image)}${body}
 ${target ? `<p><a href="${esc(target[0])}">Перейти в каталог · ${esc(target[1])}</a></p>` : ''}
 ${safeLink(g.source) ? `<p><a href="${esc(g.source)}">${guideLinkLabel(g.id)} · ${esc(new URL(g.source).hostname)}</a></p>` : ''}
 ${safeLink(g.video) ? `<p><a href="${esc(g.video)}">Посмотреть видео</a></p>` : ''}
 </article>`;
}

export function guideHtml(origin: string, rows: Guide[], g?: Guide) {
  const url = origin + root + (g ? '/' + g.id : '');
  const heading = g?.title ?? 'Гиды по Пхукету';
  const title = esc(heading + ' · OneStopShop');
  const description = g
    ? g.body.replace(/\s+/g, ' ').slice(0, 195)
    : 'Районы, переезд, жильё и экстренная помощь на Пхукете. Пошаговые инструкции и полезные адреса.';
  const image =
    g && /^\/guides\/[\w-]+\.webp$/.test(g.image)
      ? origin + g.image
      : g && safeLink(g.image)
        ? g.image
        : '';
  const metadata = {
    '@context': 'https://schema.org',
    url,
    inLanguage: 'ru',
    description,
    ...(g
      ? {
          '@type':
            g.kind === 'Справочник'
              ? 'WebPage'
              : g.kind === 'Новость'
                ? 'NewsArticle'
                : 'Article',
          headline: heading,
          author: {
            '@type': 'Organization',
            name: 'OneStopShop',
            url: origin + '/',
          },
          datePublished: new Date(g.published).toISOString(),
          dateModified: new Date(g.updated).toISOString(),
          ...(image ? { image } : {}),
        }
      : { '@type': 'CollectionPage', name: heading }),
  };
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>${title}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(url)}">
 <meta property="og:type" content="${g ? 'article' : 'website'}"><meta property="og:title" content="${title}">
 <meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}">
 ${image ? `<meta property="og:image" content="${esc(image)}">` : ''}
 <script type="application/ld+json">${JSON.stringify(metadata).replace(/</g, '\\u003c')}</script><style>${style}</style></head>
 <body><nav><a href="/?dest=phuket&amp;lang=ru">OneStopShop</a><a href="${root}">Все гиды по Пхукету</a></nav>
 <main>${g ? article(g, image) : `<h1>${heading}</h1><p>${description}</p>${rows.map((r) => `<section><h2><a href="${root}/${r.id}">${esc(r.title)}</a></h2><small>${esc(r.topic)} · ${date(r.updated)}</small></section>`).join('')}`}</main>
 <footer><a class="action" href="/?lang=ru&amp;dest=phuket&amp;read=${g?.id ?? 'all'}">${g ? 'Подписаться или задать вопрос' : 'Поиск по гидам и подписки'}</a></footer></body></html>`;
}

export function registerGuidePages(
  app: Express,
  reader: Reader,
  appUrl?: string,
) {
  app.get([root, root + '/:id'], async (req, res) => {
    const id = req.params.id;
    if (id && (!idPattern.test(id) || id === 'all')) return notFound(req, res);
    try {
      const origin = publicOrigin(appUrl, req.get('host'), req.protocol);
      const item = id ? resolveGuide(await reader.one(id)) : undefined;
      if (id && !item) return notFound(req, res);
      const rows = id ? [] : await guideIndex(reader);
      res
        .set('Cache-Control', 'no-store')
        .type('html')
        .send(guideHtml(origin, rows, item));
    } catch {
      res
        .status(503)
        .set('Cache-Control', 'no-store')
        .set('Retry-After', '60')
        .type('text')
        .send('Не удалось загрузить гиды. Попробуйте ещё раз через минуту.');
    }
  });
}
