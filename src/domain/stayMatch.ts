/**
 * Stay matching: a guest describes what they want in their own words, the platform
 * shortlists real homes from its own catalogue and hands the brief to a manager.
 *
 * The model only reads the request into a brief (see server/stayBrief.ts). Picking
 * homes is deterministic and limited to catalogue ids, so a home that does not exist
 * can never be suggested.
 */

import { areaLabel, areaKey, canonicalArea, phuketDistricts } from './areaNames';

export const STAY_AREAS = ['Bangtao', 'Nai Yang', 'Layan'] as const;
export type StayArea = (typeof STAY_AREAS)[number];
export const STAY_NEEDS = ['workspace', 'parking', 'washer', 'kitchen', 'privatePool', 'nearBeach'] as const;
export type StayNeed = (typeof STAY_NEEDS)[number];

export interface StayBrief {
  guests?: number;
  bedrooms?: number;
  kind?: 'villa' | 'apartment';
  area?: StayArea;
  /** A Phuket district the guest named where we manage no homes yet. Told plainly, never dropped. */
  otherArea?: string;
  /** Upper nightly budget in Thai baht. */
  maxNightlyThb?: number;
  needs: StayNeed[];
  /** Length of stay in nights, when the guest names it. */
  nights?: number;
}

export interface StayCandidate {
  id: string;
  kind: 'villa' | 'apartment';
  project: string;
  name: string;
  label: string;
  area: StayArea;
  bedrooms?: number;
  capacity?: number;
  beachM?: number;
  /** Lowest public nightly price; unknown for homes quoted on request. */
  fromThb?: number;
  features: string[];
}

export interface StayPick {
  candidate: StayCandidate;
  score: number;
  reasons: { ru: string; en: string }[];
}

const int = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : undefined;

/** Accepts only known fields and sane ranges. Used on the model's output and on any client input. */
export function normalizeBrief(raw: unknown): StayBrief {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const brief: StayBrief = { needs: [] };
  const guests = int(r.guests, 1, 16);
  const bedrooms = int(r.bedrooms, 0, 6);
  const budget = int(r.maxNightlyThb, 500, 500000);
  const nights = int(r.nights, 1, 365);
  if (guests) brief.guests = guests;
  if (bedrooms !== undefined && bedrooms > 0) brief.bedrooms = bedrooms;
  if (budget) brief.maxNightlyThb = budget;
  if (nights) brief.nights = nights;
  if (r.kind === 'villa' || r.kind === 'apartment') brief.kind = r.kind;
  if (STAY_AREAS.includes(r.area as StayArea)) brief.area = r.area as StayArea;
  else {
    const other = typeof r.otherArea === 'string' ? canonicalArea(r.otherArea) : '';
    const known = phuketDistricts.find((id) => areaKey(id) === areaKey(other));
    if (known && !ownArea(known)) brief.otherArea = known;
  }
  if (Array.isArray(r.needs))
    brief.needs = [...new Set(r.needs.filter((n): n is StayNeed => STAY_NEEDS.includes(n as StayNeed)))];
  return brief;
}

/** Districts our own homes serve; Laguna and Cherngtalay are a few minutes from Bang Tao. */
const ownArea = (id: string) => ['Laguna', 'Cherngtalay'].includes(id) || STAY_AREAS.includes(id as StayArea);

/** The first other district named in free text, in any spelling the district dictionary knows. */
function namedDistrict(text: string): string | undefined {
  // Russian case endings the dictionary does not list: "в Камале", "на Патонге", "в Чалонге".
  const s = canonicalArea(text.replace(/стар\S{1,3} город\S?|пхукет[\s-]?таун\S?/gi, 'Phuket Town').replace(/([а-яё]{3,})(е|у|ом|а)(?![а-яё])/gi, (all, stem) =>
    [stem, stem + 'а'].find((form) => canonicalArea(form) !== form) ?? all));
  return phuketDistricts
    .map((id) => [s.search(new RegExp(`(?<![A-Za-z])${id}(?![A-Za-z])`)), id] as const)
    .filter(([at, id]) => at >= 0 && !ownArea(id))
    .sort((a, b) => a[0] - b[0])[0]?.[1];
}

const words: Record<string, number> = {
  один: 1, одна: 1, вдвоем: 2, вдвоём: 2, двое: 2, два: 2, две: 2, трое: 3, три: 3, четверо: 4, четыре: 4,
  пятеро: 5, пять: 5, шестеро: 6, шесть: 6, one: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6,
};
const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : words[s.toLowerCase()]);

/** Best-effort reading without the model, so matching works when AI is unavailable. */
export function localBrief(text: string): StayBrief {
  const s = text.toLowerCase().replace(/\s+/g, ' ');
  const raw: Record<string, unknown> = {};
  const n = '(\\d+|' + Object.keys(words).join('|') + ')';
  const guests = s.match(new RegExp(n + ' ?(?:человек|чел\\b|гост|взросл|people|persons?|guests?|adults?)'));
  if (guests) raw.guests = num(guests[1]);
  else if (/вдво[её]м|couple|for two|на двоих/.test(s)) raw.guests = 2;
  else {
    const collective = s.match(/(?:^|[^а-я])(двое|трое|четверо|пятеро|шестеро)(?![а-я])/);
    if (collective) raw.guests = num(collective[1]);
  }
  const kids = s.match(new RegExp(n + ' ?(?:реб[её]н|дет|kids?|child)'));
  if (kids && typeof raw.guests === 'number') raw.guests = raw.guests + (num(kids[1]) || 0);
  const beds = s.match(/(\d)\s?(?:-?х)?\s?(?:спал|bed(?:room)?s?|br\b|комнат)/);
  if (beds) raw.bedrooms = Number(beds[1]);
  if (/вилл|villa|private pool|свой бассейн|с бассейном/.test(s)) raw.kind = 'villa';
  else if (/квартир|кондо|апартамент|condo|apartment|flat/.test(s)) raw.kind = 'apartment';
  if (/банг ?тао|бангтао|bang ?tao|лагун|laguna|чернгтал|cherngtal/.test(s)) raw.area = 'Bangtao';
  else if (/най ?янг|nai ?yang|аэропорт|airport/.test(s)) raw.area = 'Nai Yang';
  else if (/лаян|layan/.test(s)) raw.area = 'Layan';
  else raw.otherArea = namedDistrict(text);
  const budget = s.match(/(\d[\d\s.,]{2,})\s?(?:бат|thb|฿|baht)/);
  if (budget) {
    const value = Number(budget[1].replace(/[\s.,]/g, ''));
    const after = s.slice((budget.index ?? 0) + budget[0].length, (budget.index ?? 0) + budget[0].length + 16);
    raw.maxNightlyThb = /^\s*(?:в ?месяц|\/ ?мес|per month|a month|\/ ?month|monthly)/.test(after) ? Math.round(value / 30) : value;
  }
  const nights = s.match(/(\d+)\s?(?:ноч|дн|сут|nights?|days?)/);
  if (nights) raw.nights = Number(nights[1]);
  else if (/месяц|month/.test(s)) raw.nights = 30;
  const needs: StayNeed[] = [];
  if (/работ|удал[её]н|workspace|desk|remote|рабоч/.test(s)) needs.push('workspace');
  if (/парков|машин|parking|car\b/.test(s)) needs.push('parking');
  if (/стирал|washer|laundry/.test(s)) needs.push('washer');
  if (/кухн|готов|kitchen|cook/.test(s)) needs.push('kitchen');
  if (/свой бассейн|private pool|с бассейном/.test(s)) needs.push('privatePool');
  if (/у моря|у пляжа|рядом с пляж|near (?:the )?beach|beachfront|walk to (?:the )?beach/.test(s)) needs.push('nearBeach');
  raw.needs = needs;
  return normalizeBrief(raw);
}

const featureOf: Partial<Record<StayNeed, string>> = {
  workspace: 'desk', parking: 'parking', washer: 'washer', kitchen: 'kitchen',
};

/** Ranks catalogue homes. Hard limits (guests, bedrooms, kind, budget) exclude; preferences add score. */
export function rankStays(brief: StayBrief, candidates: StayCandidate[], limit = 3): StayPick[] {
  const picks: StayPick[] = [];
  for (const c of candidates) {
    if (brief.kind && c.kind !== brief.kind) continue;
    if (brief.guests && c.capacity && c.capacity < brief.guests) continue;
    if (brief.guests && !c.capacity && (c.bedrooms ?? 1) * 2 < brief.guests) continue;
    if (brief.bedrooms && (c.bedrooms ?? 0) < brief.bedrooms) continue;
    if (brief.maxNightlyThb && c.fromThb && c.fromThb > brief.maxNightlyThb) continue;
    if (brief.needs.includes('privatePool') && c.kind !== 'villa') continue;
    const reasons: StayPick['reasons'] = [];
    let score = 0;
    if (brief.area) {
      if (c.area === brief.area) {
        score += 4;
        reasons.push({ ru: `Район ${areaRu[c.area]}`, en: `In ${c.area}` });
      } else score -= 2;
    }
    // Prefer the home that fits rather than one far too large.
    if (brief.guests && (c.capacity || c.bedrooms))
      score += 2 - Math.min(2, Math.max(0, ((c.capacity ?? (c.bedrooms ?? 1) * 2) - brief.guests) / 2));
    if (brief.bedrooms && c.bedrooms === brief.bedrooms) score += 1;
    if (brief.needs.includes('nearBeach') || brief.needs.includes('privatePool')) {
      if (c.beachM && c.beachM <= 900) {
        score += 3 - c.beachM / 450;
        reasons.push({ ru: `До пляжа ~${c.beachM} м`, en: `About ${c.beachM} m to the beach` });
      }
    }
    if (c.kind === 'villa' && (brief.kind === 'villa' || brief.needs.includes('privatePool'))) {
      score += 2;
      reasons.push({ ru: 'Вилла с собственным бассейном', en: 'Villa with a private pool' });
    }
    for (const need of brief.needs) {
      const f = featureOf[need];
      if (f && c.features.includes(f)) {
        score += 1;
        reasons.push(needLabel[need]);
      }
    }
    if (brief.maxNightlyThb && c.fromThb) {
      score += 1;
      reasons.push({
        ru: `От ${c.fromThb.toLocaleString('ru-RU')} ฿ за ночь`,
        en: `From ${c.fromThb.toLocaleString('en-US')} ฿ a night`,
      });
    }
    // Size comes last: what the guest asked for matters more than a generic fact.
    if (brief.guests && (c.capacity || c.bedrooms))
      reasons.push(
        c.capacity
          ? { ru: `До ${c.capacity} гостей`, en: `Sleeps up to ${c.capacity}` }
          : { ru: `${c.bedrooms} спальни`, en: `${c.bedrooms} bedrooms` },
      );
    picks.push({ candidate: c, score, reasons: reasons.slice(0, 3) });
  }
  picks.sort((a, b) => b.score - a.score || (a.candidate.fromThb ?? 1e9) - (b.candidate.fromThb ?? 1e9));
  // At most two homes from one residence, so the shortlist shows a real choice.
  const perProject = new Map<string, number>();
  return picks
    .filter((p) => {
      const n = perProject.get(p.candidate.project) ?? 0;
      perProject.set(p.candidate.project, n + 1);
      return n < 2;
    })
    .slice(0, limit);
}

const areaRu: Record<StayArea, string> = { Bangtao: 'Бангтао', 'Nai Yang': 'Найянг', Layan: 'Лаян' };
const needLabel: Record<StayNeed, { ru: string; en: string }> = {
  workspace: { ru: 'Есть рабочее место', en: 'Has a workspace' },
  parking: { ru: 'Есть парковка', en: 'Parking' },
  washer: { ru: 'Есть стиральная машина', en: 'Washing machine' },
  kitchen: { ru: 'Оборудованная кухня', en: 'Equipped kitchen' },
  privatePool: { ru: 'Собственный бассейн', en: 'Private pool' },
  nearBeach: { ru: 'Близко к пляжу', en: 'Near the beach' },
};

/** One line per known field, for the manager and for showing the guest what was understood. */
export function describeBrief(brief: StayBrief, lang: 'ru' | 'en'): string[] {
  const ru = lang === 'ru';
  const out: string[] = [];
  if (brief.guests) out.push(ru ? `Гостей: ${brief.guests}` : `Guests: ${brief.guests}`);
  if (brief.bedrooms) out.push(ru ? `Спален: от ${brief.bedrooms}` : `Bedrooms: ${brief.bedrooms}+`);
  if (brief.kind) out.push(brief.kind === 'villa' ? (ru ? 'Вилла' : 'Villa') : ru ? 'Квартира' : 'Apartment');
  if (brief.area) out.push(ru ? `Район: ${areaRu[brief.area]}` : `Area: ${brief.area}`);
  if (brief.otherArea) out.push((ru ? 'Район: ' : 'Area: ') + areaLabel(brief.otherArea, (r, e) => (ru ? r : e)));
  if (brief.maxNightlyThb)
    out.push(
      ru
        ? `Бюджет: до ${brief.maxNightlyThb.toLocaleString('ru-RU')} ฿ за ночь`
        : `Budget: up to ${brief.maxNightlyThb.toLocaleString('en-US')} ฿ a night`,
    );
  if (brief.nights) out.push(ru ? `Срок: ${brief.nights} ноч.` : `Stay: ${brief.nights} nights`);
  for (const need of brief.needs) out.push(ru ? needLabel[need].ru : needLabel[need].en);
  return out;
}

/** WhatsApp / Telegram text: the guest's words, what we understood and the homes shown. */
export function handoffMessage(text: string, brief: StayBrief, picks: StayPick[], lang: 'ru' | 'en', dates?: string): string {
  const ru = lang === 'ru';
  const lines = [ru ? 'Здравствуйте. Помогите подобрать жильё на Пхукете.' : 'Hello! Please help me choose a place to stay in Phuket.'];
  if (text.trim()) lines.push((ru ? 'Запрос: ' : 'Request: ') + text.trim().slice(0, 400));
  const understood = describeBrief(brief, lang);
  // The page always has some dates set; say where they come from rather than imply the guest chose them.
  if (dates) understood.unshift((ru ? 'Даты в фильтре сайта: ' : 'Dates set on the site: ') + dates);
  if (understood.length) lines.push(understood.join('; '));
  if (picks.length)
    lines.push(
      (ru ? 'Понравились варианты: ' : 'Options I saw: ') +
        picks.map((p) => `${p.candidate.name} ${p.candidate.label}`.trim()).join(', '),
    );
  lines.push(ru ? 'Подскажите наличие и цену на мои даты.' : 'Please confirm availability and price for my dates.');
  return lines.join('\n');
}
