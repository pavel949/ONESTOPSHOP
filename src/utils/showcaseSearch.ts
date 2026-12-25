import { areaLabel } from '../domain/areaNames';
import { lifeHref } from '../domain/lifeRoute';
import { visibleSituations, type Situation } from '../domain/situations';
import { bangGuide, districtKeywords } from '../data/bangGuide';
import { serviceHref, shownServices } from '../data/phuketServices';
import { shownTrips } from '../data/phuketTrips';
import type { BangCard } from '../data/bangTypes';

/**
 * The home search reads database records; the site also shows its own cards: homes, restaurants, flowers,
 * trips, services and situations. A visitor sees both, so a search has to find both, with or without the database.
 */
export type ShowcaseGroup = 'stays' | 'dining' | 'trips' | 'services' | 'life' | 'flowers';
export interface ShowcaseHit {
  id: string;
  title: string;
  subtitle: string;
  image?: string;
  href: string;
}
export const showcaseOrder: ShowcaseGroup[] = ['stays', 'dining', 'trips', 'flowers', 'services', 'life'];

// Words that carry no choice of their own: every card here is on Phuket and can be rented, ordered or found.
const FILLER = new Set(('в во на с со из от до для и или у к по за не мне нам где как что нужен нужна нужно нужны найти хочу ищу ' +
  'снять заказать аренда рядом около возле пхукет пхукете phuket the a an in on at for of and or to with near by need want find rent book').split(' '));
const ENDING = /(иями|ями|ами|ого|его|ому|ему|ыми|ими|ая|яя|ое|ее|ые|ие|ый|ий|ой|ом|ем|ам|ям|ах|ях|ов|ев|ей|ую|юю|а|я|о|е|ы|и|у|ю|ь|й)$/;
const MEANING: [RegExp, string][] = [
  // What people type → a word the cards use.
  [/^(кафе|бар|поесть|еда|ужин|обед|завтрак|food|dinner|lunch|breakfast|cafe|eat)$/, 'ресторан'],
  [/^(больница|больницу|госпиталь|доктор|доктора|hospital|clinic)$/, 'врач'],
  [/^(доктор|doctor)$/, 'врач'],
  [/^(дети|детей|детьми|детям|малыш|малышом|child|children|kids?)$/, 'ребёнок'],
  [/^(такси|taxi)$/, 'трансфер'],
  [/^(яхт.*|лодк.*|катер.*|yacht.*|boat.*)$/, 'катамаран'],
  [/^(апартаменты|апартаментов|студия|кондо|condo|apartment|flat)$/, 'квартира'],
];

const fold = (value: string) => value.toLowerCase().normalize('NFKC').replace(/ё/g, 'е');
const wordsOf = (value: string) => fold(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export function stem(word: string) {
  if (!/[а-я]/.test(word)) return word.length > 4 ? word.replace(/(es|s)$/, '') : word;
  const cut = word.replace(ENDING, '');
  return cut.length >= 3 ? cut : word;
}

/** One letter missing, extra, replaced or swapped. */
export function oneSlip(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i === Math.min(a.length, b.length)) return true;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** `key` names what the card is; `more` is its description, where a restaurant can be merely next door. */
type Entry = ShowcaseHit & { group: ShowcaseGroup; key: string; more: string; kind?: string };

function matchWord(word: string, content: string[]) {
  const roots = [...new Set([word, ...MEANING.filter(([typed]) => typed.test(word)).map(([, known]) => fold(known))].map(stem))];
  // A short root must end the word soon: «авто» is not «авторский».
  const begins = (root: string) => (known: string) => known.startsWith(root) && (root.length > 4 || known.length <= root.length + 4);
  if (roots.some((root) => content.some(begins(root)))) return 2;
  // A slip is forgiven only in a word long enough to stay recognisable.
  return roots.some((root) => root.length >= 5 && content.some((known) => oneSlip(root, stem(known)))) ? 1 : 0;
}

export function showcaseSearch(
  query: string,
  opts: { ru: boolean; lang: string; destination?: string; situations: Situation[]; skip?: ReadonlySet<string>; perGroup?: number },
): { group: ShowcaseGroup; hits: ShowcaseHit[]; total: number }[] {
  const { ru, lang, destination = 'phuket', situations, skip, perGroup = 4 } = opts;
  const typed = wordsOf(query);
  const words = typed.filter((word) => !FILLER.has(word));
  if (!words.length || words.join('').length < 2 || typed.length > 12) return [];
  const t = (a: string, b: string) => (ru ? a : b);
  const entries: Entry[] = visibleSituations(situations, destination).map((s) => ({
    group: 'life', id: s.id, title: t(s.ru, s.en), subtitle: '', href: lifeHref(destination, lang, s.id),
    key: [s.ru, s.en, s.words].join(' '), more: '',
  }));
  if (destination === 'phuket') {
    const card = (c: BangCard, group: ShowcaseGroup, href: string, words: string): Entry => ({
      group, id: c.id, title: c.name, subtitle: areaLabel(c.area ?? 'Bangtao', t), image: c.images[0], href,
      kind: [words, ...c.tags, ...c.tagsEn].join(' '),
      key: [c.name, words, districtKeywords(c), c.address, ...c.tags, ...c.tagsEn, ...(c.cuisine ?? []), ...(c.composition ?? []),
        ...(c.project?.amenities ?? []), ...(c.project?.amenitiesEn ?? []), c.project?.developerOrBrand].join(' '),
      more: [c.description, c.en].join(' '),
    });
    const q = (path: string, value: string) => `${path}?${new URLSearchParams({ lang, q: value })}`;
    entries.push(
      ...bangGuide.homes.filter((c: BangCard) => !c.hidden).map((c: BangCard) => {
        const villa = c.project?.propertyClass === 'villa';
        const buy = !!c.development;
        return card(c, 'stays', '/?' + new URLSearchParams(buy
          ? { tab: 'investments', inv: 'directory', project: c.id, lang } : { tab: 'stays', project: c.id, lang }),
        (villa ? 'вилла дом villa house ' : 'квартира кондоминиум condo apartment ') + (buy ? 'купить покупка новостройка buy new build ' : '') + 'жильё home');
      }),
      ...bangGuide.dining.filter((c: BangCard) => !c.hidden).map((c: BangCard) =>
        card(c, 'dining', q('/phuket/experiences/restaurants', c.name), 'ресторан restaurant')),
      ...bangGuide.flowers.filter((c: BangCard) => !c.hidden).map((c: BangCard) =>
        card(c, 'flowers', q('/phuket/services/flowers', c.name), 'цветы букет подарок доставка flowers bouquet gift delivery')),
      ...shownTrips().map((r): Entry => ({
        group: 'trips', id: r.id, title: t(r.ru, r.en), subtitle: '', image: r.image ?? `/demo/${r.photo}.webp`,
        href: q('/phuket/experiences', t(r.ru, r.en)), key: [r.ru, r.en, r.sub].join(' '),
        more: [r.detailRu, r.detailEn].join(' '),
      })),
      ...shownServices().map((s): Entry => ({
        group: 'services', id: s.id, title: t(s.ru, s.en), subtitle: '', image: s.image, href: serviceHref(s.path) + '&lang=' + lang,
        key: [s.ru, s.en, ...s.path.flatMap((node) => [node.ru, node.en])].join(' '), more: [s.detailRu, s.detailEn].join(' '),
      })),
    );
  }
  const matches = entries.filter((entry) => !skip?.has(entry.id)).flatMap((entry) => {
    const key = wordsOf(entry.key);
    const more = wordsOf(entry.more);
    // Homes, restaurants and bouquets carry names of their own, so what they are weighs as much as a title.
    const title = wordsOf(entry.title + ' ' + (entry.kind ?? ''));
    let score = 0;
    let named = true;
    for (const word of words) {
      const hit = matchWord(word, key);
      if (!hit) named = false;
      if (!hit && matchWord(word, more) < 2) return [];
      score += hit + 2 * matchWord(word, title);
    }
    return [{ entry, score, named }];
  });
  // A mention in a description counts only when no card is about the words themselves.
  const found = matches.filter((row) => row.named || !matches.some((other) => other.named)).sort((a, b) => b.score - a.score);
  // The group with the closest card leads; equal groups keep the usual order.
  const best = (group: ShowcaseGroup) => found.find((row) => row.entry.group === group)?.score ?? 0;
  return [...showcaseOrder].sort((a, b) => best(b) - best(a)).flatMap((group) => {
    const rows = found.filter((row) => row.entry.group === group);
    return rows.length ? [{ group, total: rows.length,
      hits: rows.slice(0, perGroup).map(({ entry: { id, title, subtitle, image, href } }) => ({ id, title, subtitle, image, href })) }] : [];
  });
}
