import { phuketAreas } from './phuketAreas';
import { phuketOutings } from './phuketOutings';
import { phuketPlaybooks } from './phuketPlaybooks';
import { blankGuide, starterGuides } from './islandGuides';
import { readArticle, writeArticle } from '../domain/guideText';
import type { Guide } from '../domain/guides';

// Every built-in guide in the editor's own format, in full. The console opens exactly this text,
// so publishing an edit can never drop a guide's steps, checklist or English version.
const topicsById: Record<string, string> = {
  'phuket-school-shortlist': 'Школы',
  'phuket-neighbourhood-trial': 'Переезд',
  'phuket-rental-handover': 'Аренда',
  'phuket-business-before-lease': 'Бизнес',
  'phuket-home-bills': 'Аренда',
  'phuket-car-rental-return': 'Транспорт',
};
export const articles = [...phuketAreas, ...phuketPlaybooks, ...phuketOutings];
const english = (a: (typeof articles)[number]) => ({ title: a.title[1], body: writeArticle(a, 1) });

const districts = starterGuides.map((g): Guide => {
  const area = phuketAreas.find((a) => a.id === g.id);
  if (!area) return g;
  const more = readArticle(g.body);
  return {
    ...g,
    title: area.title[0],
    body: writeArticle(area, 0, [
      ...(more.intro ? [{ heading: 'Что важно знать о районе', body: more.intro }] : []),
      ...more.sections,
    ]),
    en: english(area),
  };
});
export const defaultGuides: Guide[] = [
  ...districts,
  ...phuketOutings.map((p): Guide => {
    const district = starterGuides.find((g) => g.id === p.district)!;
    return {
      ...blankGuide, id: p.id, topic: p.category === 'food' ? 'Рестораны' : 'Отдых', area: district.area,
      title: p.title[0], body: writeArticle(p, 0), image: district.image, en: english(p),
    };
  }),
  ...phuketPlaybooks.map((p): Guide => ({
    ...blankGuide, id: p.id, topic: topicsById[p.id] ?? 'Переезд',
    title: p.title[0], body: writeArticle(p, 0), en: english(p),
  })),
];
