import { phuketPlaces } from '../data/areas';
export const topics = [
  'Районы',
  'Экстренная помощь',
  'Медицина',
  'Переезд',
  'Школы',
  'Покупка жилья',
  'Аренда',
  'Собственникам',
  'Бизнес',
  'Мероприятия',
  'Транспорт',
  'Отдых',
  'Документы',
  'Законодательство',
  'Яхты',
  'Рестораны',
  'Доставка',
];
export const kinds = [
  'Статья', 'Видео', 'Подборка', 'Планы развития',
  'Район',
  'Инструкция',
  'Новость',
  'Изменение правил',
  'Справочник',
];
export const areas = [
  'Весь Пхукет',
  'Бангтао / Лаян',
  'Камала',
  'Сурин',
  'Найянг',
  ...phuketPlaces.map((p) => p.name),
];
export type Guide = {
  id: string;
  topic: string;
  kind: string;
  area: string;
  title: string;
  body: string;
  source: string;
  image: string;
  video: string;
  services: string;
  review: string;
  published: number;
  updated: number;
  /** English edition. Absent until someone writes one: a Russian text is never shown as English. */
  en?: { title: string; body: string };
};
export const safeLink = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
};
export const keyFor = (g: Guide) => [g.topic, g.area];
export function selectGuides(
  rows: Guide[],
  text: string,
  topic: string,
  area: string,
  kind: string,
  sort: string,
  following: string[],
) {
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^а-яa-z0-9]/g, '');
  const terms = text.trim().split(/\s+/).map(normalize);
  const place = [
    ['бангтао', 'бангтаолаян', 'лаян', 'bangtao', 'layan', 'bangtaolayan'],
    ['камала', 'kamala'],
    ['сурин', 'surin'],
    ['найянг', 'naiyang'],
    ...phuketPlaces.map((p) => [p.name, ...p.aliases].map(normalize)),
  ].findIndex((names) => names.includes(normalize(text)));
  return rows
    .filter(
      (g) =>
        (!topic || g.topic === topic) &&
        (!area || g.area === area) &&
        (!kind || g.kind === kind) &&
        (sort !== 'Подписки' || keyFor(g).some((k) => following.includes(k))) &&
        (place >= 0
          ? g.area === areas[place + 1]
          : terms.every((term) =>
              normalize(
                [g.title, g.body, g.topic, g.area, g.kind].join(' '),
              ).includes(term),
            )),
    )
    .sort((a, b) =>
      sort === 'По названию'
        ? a.title.localeCompare(b.title, 'ru')
        : sort === 'По дате выхода'
          ? b.published - a.published
          : b.updated - a.updated,
    );
}
export const phuketDay = (ms: number) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(ms);
export function airportDistance(lat: number, lng: number) {
  const rad = Math.PI / 180;
  return Math.round(
    12742 *
      Math.asin(
        Math.sqrt(
          Math.sin(((lat - 8.1132) * rad) / 2) ** 2 +
            Math.cos(lat * rad) *
              Math.cos(8.1132 * rad) *
              Math.sin(((lng - 98.3169) * rad) / 2) ** 2,
        ),
      ),
  );
}

// Keep the static guide page and the reader connected to the same catalogue routes.
const guideDestinations = new Map([
  ['Транспорт', ['/phuket/services/car-rental', 'Автомобили и байки']],
  ['Отдых', ['/phuket/experiences/tours', 'Экскурсии']],
  ['Яхты', ['/phuket/experiences/yachts', 'Яхты и катамараны']],
  ['Рестораны', ['/phuket/experiences/restaurants', 'Рестораны']],
  ['Доставка', ['/phuket/services/flowers', 'Цветы с доставкой']],
]);
export const guideDestination = (topic: string) => guideDestinations.get(topic);
const resources = new Set([
  'health',
  'move',
  'school',
  'buy',
  'lease',
  'owner',
  'event',
  'flower-delivery',
  'table-request',
  'beach-day',
  'rental-check',
  'charter-check',
]);
export const guideLinkLabel = (id: string) =>
  resources.has(id) ? 'Полезная ссылка' : 'Источник';

export function editorialReview(g: Guide, now: number) {
  const today = phuketDay(now);
  const week = phuketDay(now + 7 * 86400000);
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(g.review) &&
    Number.isFinite(Date.parse(g.review)) &&
    new Date(g.review).toISOString().slice(0, 10) === g.review;
  const issues: string[] = [];
  if (!valid) issues.push('Укажите дату проверки');
  else if (g.review <= today) issues.push('Пора проверить');
  else if (g.review <= week) issues.push('Проверить в ближайшие 7 дней');
  if (!safeLink(g.source)) issues.push('Уточните источник');
  if (g.kind === 'Район' && !g.image) issues.push('Добавьте фото района');
  return { issues, valid, overdue: !valid || g.review <= today };
}
