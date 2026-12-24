import type { RelocationTask } from '../types';
import type { SosTopicId } from './sosTopics';

// A situation is a signpost. It names what happened and points to guides, catalogue services and
// homes. Steps, prices and terms stay with their owners, so nothing here can contradict them.
export type ChapterId = 'before' | 'here' | 'move' | 'live' | 'own' | 'biz';
export type HomesLink = 'rent' | 'rent_long' | 'buy';
export interface Situation {
  id: string;
  chapter: ChapterId;
  ru: string;
  en: string;
  /** Shown under the title. Empty: the first paragraph of the first guide. */
  leadRu?: string;
  leadEn?: string;
  guides: string[];
  /** Service ids of the catalogue tree (marketTree). */
  services: string[];
  homes?: HomesLink;
  sos?: SosTopicId;
  /** Extra words people type for this situation, in any language. */
  words?: string;
  /** A Thai procedure: hidden where the destination is in another country. */
  thai?: boolean;
  hidden?: boolean;
}

export const chapters: { id: ChapterId; ru: string; en: string; task: RelocationTask['category'] }[] = [
  { id: 'before', ru: 'Перед поездкой', en: 'Before you travel', task: 'arrival' },
  { id: 'here', ru: 'Вы на острове', en: 'While you are here', task: 'arrival' },
  { id: 'move', ru: 'Переезд', en: 'Moving here', task: 'housing' },
  { id: 'live', ru: 'Живу здесь', en: 'Living here', task: 'housing' },
  { id: 'own', ru: 'Свой дом', en: 'Your own home', task: 'housing' },
  { id: 'biz', ru: 'Бизнес', en: 'Business', task: 'banking' },
];
export const isChapter = (id: unknown): id is ChapterId => chapters.some((c) => c.id === id);

const s = (chapter: ChapterId, id: string, ru: string, en: string, guides: string[], services: string[], more: Partial<Situation> = {}): Situation => ({
  id, chapter, ru, en, guides, services, ...more,
});
export const defaultSituations: Situation[] = [
  s('before', 'entry', 'Проверить правила въезда', 'Check the entry rules', ['visa-2026', 'tdac-2025', 'abc-2026', 'border-help'], ['border', 'visa'],
    { sos: 'border', thai: true, words: 'граница паспорт штамп бордерран безвиз immigration border stamp tdac fast track' }),
  s('before', 'arrive', 'Добраться из аэропорта до жилья', 'Get from the airport to your home', [], ['airport', 'fast', 'driver'],
    { homes: 'rent', words: 'трансфер такси прилёт рейс водитель transfer taxi flight' }),
  s('here', 'doctor', 'Найти врача или больницу', 'Find a doctor or a hospital', ['health', 'bangkok-hospital-phuket', 'siriroj-hospital', 'vachira-hospital'], [],
    { sos: 'medical', words: 'клиника лечение болит стоматолог аптека clinic dentist pharmacy' }),
  s('here', 'car', 'Взять машину или байк и вернуть залог', 'Rent a car or a motorbike and get the deposit back', ['rental-check', 'phuket-car-rental-return'], ['rental', 'scooter', 'motorbike', 'driver'],
    { words: 'прокат аренда авто скутер мотоцикл страховка права hire scooter licence insurance' }),
  s('here', 'kids', 'Провести день с детьми', 'Spend a day with children', ['beach-day', 'phuket-kata-morning'], ['nanny', 'airport'],
    { words: 'ребёнок семья пляж няня family beach nanny' }),
  s('here', 'party', 'Устроить праздник', 'Plan a celebration', ['event', 'table-request', 'charter-check', 'flower-delivery'], ['chef', 'bouquet', 'basket'],
    { words: 'день рождения свадьба цветы яхта ресторан ужин birthday wedding flowers yacht dinner' }),
  s('move', 'area', 'Выбрать район', 'Choose an area', ['phuket-neighbourhood-trial', 'bang', 'surin', 'rawai'], [],
    { homes: 'rent', words: 'где жить поселиться бангтао раваи камала чалонг neighbourhood district live' }),
  s('move', 'lease', 'Снять жильё надолго', 'Rent a home long term', ['rent-check', 'phuket-rental-handover', 'lease'], ['legal', 'clean'],
    { homes: 'rent_long', words: 'аренда договор залог депозит квартира вилла месяц lease contract deposit condo villa' }),
  s('move', 'visa', 'Оформить визу и остаться дольше', 'Get a visa and stay longer', ['move', 'report-90', 'phuket-immigration'], ['visa', 'dtv'],
    { thai: true, words: 'продление внж dtv пенсионная студенческая extension permit retirement' }),
  s('move', 'school', 'Найти школу ребёнку', 'Find a school', ['phuket-school-shortlist', 'school', 'bis-school', 'headstart-north', 'uwc-school'], ['tutor'],
    { homes: 'rent_long', words: 'детский сад обучение образование kindergarten education' }),
  s('move', 'insurance', 'Выбрать страховку', 'Choose insurance', [], [], { words: 'медицинская полис health policy' }),
  s('live', 'deposit', 'Вернуть залог за жильё', 'Get your rental deposit back', ['phuket-rental-handover', 'lease'], ['legal'],
    { words: 'депозит хозяин выезд акт спор landlord move out dispute' }),
  s('live', 'bills', 'Разобраться со счетами за дом', 'Sort out household bills', ['phuket-home-bills'], [],
    { words: 'электричество вода свет интернет оплата electricity water payment' }),
  s('live', 'repair', 'Починить и убрать в доме', 'Repairs and cleaning at home', [], ['ac_repair', 'ac_clean', 'clean', 'deep', 'pest'],
    { words: 'кондиционер протечка уборка насекомые мастер aircon leak insects handyman' }),
  s('live', 'tm30', 'Подать TM30 и отчёт за 90 дней', 'File the TM30 and the 90-day report', ['tm30', 'report-90', 'phuket-immigration'], ['visa'],
    { thai: true, words: 'tm47 уведомление регистрация адрес иммиграция notification address immigration' }),
  s('live', 'papers', 'Получить документы в консульстве', 'Get papers from the consulate', ['russian-consulate'], [],
    { sos: 'passport', thai: true, words: 'паспорт доверенность нотариус справка passport power of attorney notary' }),
  s('live', 'childcare', 'Найти няню или репетитора', 'Find a nanny or a tutor', [], ['nanny', 'tutor'],
    { words: 'ребёнок уроки английский babysitter lessons english' }),
  s('own', 'check', 'Проверить квартиру перед покупкой', 'Check a home before you buy', ['buy', 'developer-check', 'condo-transfer', 'phuket-land-office'], ['contract', 'legal'],
    { homes: 'buy', words: 'купить застройщик новостройка договор собственность фрихолд лизхолд purchase developer title freehold leasehold' }),
  s('own', 'manage', 'Передать квартиру в управление', 'Hand your home over for management', ['owner', 'tm30'], ['care', 'garden', 'clean', 'accounts'],
    { words: 'сдавать собственник арендаторы присмотр rent out owner tenants' }),
  s('biz', 'company', 'Открыть компанию', 'Set up a company', ['business', 'phuket-business-before-lease'], ['company', 'boi', 'tax', 'accounts'],
    { words: 'бизнес регистрация налоги разрешение работа ресторан work permit registration tax' }),
];

const strings = (value: unknown, max: number) =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string' && /^[\w-]{1,80}$/.test(v)))].slice(0, max) : [];
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** The saved list decides order and content. Situations added to the code later join at the end of the list. */
export function mergeSituations(saved: unknown): Situation[] {
  if (!Array.isArray(saved)) return defaultSituations;
  const rows: Situation[] = [];
  for (const raw of saved) {
    const id = text(raw?.id, 40);
    const base = defaultSituations.find((d) => d.id === id);
    const [ru, en] = [text(raw?.ru, 120), text(raw?.en, 120)];
    if (!/^[a-z][a-z0-9-]{1,39}$/.test(id) || id === 'plan' || !isChapter(raw.chapter) || !ru || !en || rows.some((r) => r.id === id)) continue;
    rows.push({
      id, chapter: raw.chapter, ru, en,
      leadRu: text(raw.leadRu, 400), leadEn: text(raw.leadEn, 400), words: text(raw.words, 400),
      guides: strings(raw.guides, 12), services: strings(raw.services, 12),
      ...(['rent', 'rent_long', 'buy'].includes(raw.homes) ? { homes: raw.homes } : {}),
      ...(base?.sos ? { sos: base.sos } : {}),
      ...(raw.thai === true ? { thai: true } : {}),
      ...(raw.hidden === true ? { hidden: true } : {}),
    });
  }
  return [...rows, ...defaultSituations.filter((d) => !rows.some((r) => r.id === d.id))];
}

/** What a visitor of this destination may see. Guides and reference services describe Phuket only. */
export function visibleSituations(rows: Situation[], destination = 'phuket'): Situation[] {
  return rows.filter((r) => !r.hidden && !(r.thai && destination === 'bali'))
    .map((r) => (destination === 'phuket' ? r : { ...r, leadRu: '', leadEn: '', guides: [], services: [] }));
}

// Addresses with the former topics keep working.
const former: Record<string, ChapterId> = {
  family_kids: 'move', events_celebrations: 'here', relocation_pmzh: 'move', arrival_everyday: 'before',
  health_safety: 'here', legal_property_protection: 'own', business_finance: 'biz',
};
export const chapterOf = (value: string | null | undefined): ChapterId | undefined =>
  isChapter(value) ? value : value && Object.hasOwn(former, value) ? former[value] : undefined;

const split = (value: string) => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
const stem = (word: string) => (/[а-я]/.test(word) && word.length > 3 ? word.replace(/(?:ами|ями|ого|ему|ов|ом|ем|ах|ях|ам|ям|[аеиоуыэюяйь]{1,2})$/, '') : word);
/** Every word typed must start a word of the text, so "визы" finds "визу" and "сос" does not find "способ". */
export function matchesWords(source: string, query: string) {
  const words = split(source);
  const typed = split(query);
  const joined = words.map((w, i) => w + (words[i + 1] ?? ''));
  return typed.length > 0 && typed.every((q) => [...words, ...joined].some((w) => w.startsWith(stem(q))));
}
export const situationText = (row: Situation) => {
  const chapter = chapters.find((c) => c.id === row.chapter)!;
  return [row.ru, row.en, row.leadRu, row.leadEn, row.words, chapter.ru, chapter.en].join(' ');
};

/** Steps added from a situation remember it in the details field of the task. */
export const planNote = (id: string) => 'life:' + id;
export const planSituation = (task: Pick<RelocationTask, 'details'>) => /^life:([a-z][a-z0-9-]{1,39})$/.exec(task.details)?.[1];
