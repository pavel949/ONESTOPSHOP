import { canonicalArea, phuketDistricts } from './areaNames';
import type { DynamicCollectionId } from './dailyCollections';
import type { EventCategory } from './lifestyle';

export type IntentTarget = 'events' | 'experiences' | 'services' | 'stays' | 'buy' | 'situations';

export interface ParsedSearchIntent {
  target: IntentTarget;
  /** Cleaned query for specialized marketplace filters when needed. */
  cleanQuery: string;
  /** Detected period or attribute for Events/Agenda. */
  when?: 'today' | 'tomorrow' | 'weekend' | 'week';
  family?: boolean;
  free?: boolean;
  indoor?: boolean;
  eventCategory?: EventCategory;
  collectionId?: DynamicCollectionId;
  /** Detected canonical district name (e.g. Bangtao, Rawai, Kamala). */
  area?: string;
  /** Specialized Experiences showcase vertical (e.g. events, restaurants, hub:family). */
  expVertical?: string;
  /** Specialized Services category (e.g. auto_rental, transfer, visa, cleaning). */
  svcCategory?: string;
  /** Specialized Stays deal mode. */
  rentalMode?: 'rent_short' | 'rent_long';
  /** Suggested action button copy in RU & EN. */
  labelRu: string;
  labelEn: string;
  /** Confidence signal so callers only show an intent action when genuinely recognized. */
  confident: boolean;
}

const DISTRICT_PATTERNS: [RegExp, string][] = [
  [/банг\s*-?\s*тао|bang\s*-?\s*tao|лагуна|laguna|чернг\s*талай|cherng\s*talay/i, 'Bangtao'],
  [/камал[аеу]|kamala/i, 'Kamala'],
  [/сурин[еа]?|surin/i, 'Surin'],
  [/лаян[еа]?|layan/i, 'Layan'],
  [/рава[ийя]|rawai/i, 'Rawai'],
  [/най\s*харн|nai\s*harn/i, 'Nai Harn'],
  [/най\s*янг|найянг|nai\s*yang/i, 'Nai Yang'],
  [/кат[аеу](?:\s|$|[.,?])|kata\b/i, 'Kata'],
  [/карон[еа]?|karon/i, 'Karon'],
  [/патонг[еа]?|patong/i, 'Patong'],
  [/чалонг[еа]?|chalong/i, 'Chalong'],
  [/старый\s*город|пхукет\s*таун|old\s*town|phuket\s*town/i, 'Phuket Town'],
  [/май\s*кхао|mai\s*khao/i, 'Mai Khao'],
  [/панв[аеу]|panwa/i, 'Cape Panwa'],
  [/кат[уе]\b|kathu/i, 'Kathu'],
];

export function detectDistrictInQuery(query: string): string | undefined {
  for (const [pattern, area] of DISTRICT_PATTERNS) {
    if (pattern.test(query)) return canonicalArea(area);
  }
  const lower = query.toLowerCase();
  const direct = phuketDistricts.find((d) => lower.includes(d.toLowerCase()));
  return direct ? canonicalArea(direct) : undefined;
}

const TODAY_RE = /сегодня|today|tonight|вечером\s+сегодня/i;
const TOMORROW_RE = /завтра|tomorrow/i;
const WEEKEND_RE = /выходн|суббот|воскресен|weekend|saturday|sunday/i;
const WEEK_RE = /на\s+недел|ближайш[а-яё]*\s+7|this\s+week|next\s+7\s+days|for\s+a\s+week/i;
const FAMILY_RE = /с\s+детьми|для\s+детей|детям|семейн|реб[её]н|with\s+kids|for\s+kids|family|children/i;
const FREE_RE = /бесплатн|даром|свободн[а-яё]*\s+вход|free\b|no\s+cost/i;
const INDOOR_RE = /дожд|в\s+помещен|крыт|rainy|rain\b|indoor/i;
const MUSIC_RE = /жив[а-яё]*\s+музык|концерт|джаз|выступлен|live\s+music|concert|jazz|gig/i;
const DINING_RE = /поужинат|пообедат|позавтракат|ресторан|кафе|где\s+поесть|гастроном|dinner|eat\b|restaurant|dining|brunch|cafe/i;
const CAR_RE = /машин|автомоб|арендовать\s+авто|прокат\s+авто|байк|скутер|rent\s+a\s+car|car\s+rental|motorbike|scooter/i;
const TRANSFER_RE = /трансфер|такси|аэропорт|transfer|airport\s+pickup|taxi/i;
const VISA_RE = /виз[ауы]|dtv|внж|иммиграц|visa\b|immigration/i;
const VILLA_RENT_RE = /вилл|квартир|апартамент|кондо|жиль[её]|снять|отель|villa|apartment|condo|rent\s+(a\s+)?(villa|house|home|apartment|condo)|stay\b/i;
const MONTHLY_RE = /на\s+месяц|помесячн|долгосрочн|for\s+a\s+month|monthly|long\s*-?\s*term/i;
const BUY_RE = /купить\s+(вилл|квартир|недвижим|кондо|апартамент)|новостройк|вторичк|инвестиц|buy\s+(a\s+)?(villa|condo|property|home)|investment/i;
const YACHT_RE = /яхт|катамаран|катер|морск[а-яё]*\s+прогулк|yacht|catamaran|boat\s+charter/i;
const SPORT_RE = /спорт|гольф|дайвинг|серфинг|йог[ау]|активн[а-яё]*\s+отдых|sport|golf|diving|surfing|yoga/i;
const SPA_RE = /спа(?:\s|$|[.,?])|массаж|велнес|spa\b|massage|wellness/i;
const EVENT_RE = /мероприят|событи|афиш|куда\s+пойти|что\s+делать|куда\s+сходить|event|what\s+to\s+do|things\s+to\s+do|happening|agenda|calendar/i;

/**
 * Understands natural-language user intent in RU and EN and routes to the
 * right myUNO section with specialized filters preserved.
 */
export function parseSearchIntent(rawQuery: string): ParsedSearchIntent | null {
  const query = rawQuery.trim();
  if (query.length < 2) return null;

  const area = detectDistrictInQuery(query);
  const when: ParsedSearchIntent['when'] = TODAY_RE.test(query)
    ? 'today'
    : TOMORROW_RE.test(query)
      ? 'tomorrow'
      : WEEKEND_RE.test(query)
        ? 'weekend'
        : WEEK_RE.test(query)
          ? 'week'
          : undefined;
  const family = FAMILY_RE.test(query);
  const free = FREE_RE.test(query);
  const indoor = INDOOR_RE.test(query);

  // 1. Real estate purchase
  if (BUY_RE.test(query)) {
    return {
      target: 'buy',
      cleanQuery: area || query,
      area,
      labelRu: area ? `Недвижимость на продажу · ${area}` : 'Перейти к покупке недвижимости',
      labelEn: area ? `Properties for sale · ${area}` : 'Open property sales',
      confident: true,
    };
  }

  // 2. Real estate rental (e.g. "Найти виллу на месяц")
  if (VILLA_RENT_RE.test(query)) {
    const monthly = MONTHLY_RE.test(query);
    return {
      target: 'stays',
      cleanQuery: area || (query.match(/вилл|villa/i) ? 'villa' : ''),
      area,
      rentalMode: monthly ? 'rent_long' : 'rent_short',
      labelRu: monthly
        ? `Долгосрочная аренда жилья${area ? ` · ${area}` : ''}`
        : `Аренда жилья${area ? ` · ${area}` : ''}`,
      labelEn: monthly
        ? `Monthly rentals${area ? ` · ${area}` : ''}`
        : `Stays & rentals${area ? ` · ${area}` : ''}`,
      confident: true,
    };
  }

  // 3. Car / bike rental (e.g. "Арендовать машину на неделю")
  if (CAR_RE.test(query)) {
    return {
      target: 'services',
      cleanQuery: '',
      svcCategory: 'auto_rental',
      area,
      labelRu: 'Аренда авто и байков',
      labelEn: 'Car & motorbike rental',
      confident: true,
    };
  }

  // 4. Transfers & visas
  if (TRANSFER_RE.test(query)) {
    return {
      target: 'services',
      cleanQuery: '',
      svcCategory: 'transfer',
      area,
      labelRu: 'Трансферы и аэропорт',
      labelEn: 'Airport & island transfers',
      confident: true,
    };
  }
  if (VISA_RE.test(query)) {
    return {
      target: 'services',
      cleanQuery: '',
      svcCategory: 'visa',
      labelRu: 'Визы и документы',
      labelEn: 'Visas & legal help',
      confident: true,
    };
  }

  // 5. Dining (e.g. "Где поужинать в Бангтао?")
  if (DINING_RE.test(query)) {
    return {
      target: 'experiences',
      cleanQuery: area || '',
      expVertical: 'restaurants',
      area,
      labelRu: area ? `Рестораны и гастрономия · ${area}` : 'Рестораны и гастрономия',
      labelEn: area ? `Restaurants & dining · ${area}` : 'Restaurants & dining',
      confident: true,
    };
  }

  // 6. Live music (e.g. "Где послушать живую музыку?")
  if (MUSIC_RE.test(query)) {
    return {
      target: 'events',
      cleanQuery: '',
      expVertical: 'events',
      eventCategory: 'music',
      when,
      area,
      labelRu: area ? `Афиша: живая музыка · ${area}` : 'Афиша: живая музыка и концерты',
      labelEn: area ? `Events: live music · ${area}` : 'Events: live music & concerts',
      confident: true,
    };
  }

  // 7. Yachts
  if (YACHT_RE.test(query)) {
    return {
      target: 'experiences',
      cleanQuery: '',
      expVertical: 'hub:yachts',
      area,
      labelRu: 'Яхты и катамараны',
      labelEn: 'Yachts & catamarans',
      confident: true,
    };
  }

  // 8. Rainy day / indoor
  if (indoor) {
    return {
      target: 'events',
      cleanQuery: '',
      expVertical: 'events',
      indoor: true,
      collectionId: 'rainy-day',
      area,
      labelRu: 'Подборка на дождливый день и в помещении',
      labelEn: 'Rainy day & indoor ideas',
      confident: true,
    };
  }

  // 9. Events & Calendar intents (e.g. "Что делать сегодня с детьми?", "Какие мероприятия будут в субботу?")
  if (EVENT_RE.test(query) || when || family || free) {
    const collectionId: DynamicCollectionId | undefined =
      family && (when === 'weekend' || !when)
        ? 'weekend-kids'
        : when === 'today'
          ? 'today'
          : free
            ? 'free'
            : when === 'week'
              ? 'week-plan'
              : undefined;
    const partsRu: string[] = ['Афиша событий'];
    const partsEn: string[] = ['Events agenda'];
    if (when === 'today') {
      partsRu.push('сегодня');
      partsEn.push('today');
    } else if (when === 'tomorrow') {
      partsRu.push('завтра');
      partsEn.push('tomorrow');
    } else if (when === 'weekend') {
      partsRu.push('в выходные');
      partsEn.push('this weekend');
    } else if (when === 'week') {
      partsRu.push('на 7 дней');
      partsEn.push('next 7 days');
    }
    if (family) {
      partsRu.push('с детьми');
      partsEn.push('with kids');
    }
    if (free) {
      partsRu.push('бесплатно');
      partsEn.push('free');
    }
    if (area) {
      partsRu.push(area);
      partsEn.push(area);
    }
    return {
      target: 'events',
      cleanQuery: '',
      expVertical: 'events',
      when,
      family,
      free,
      area,
      collectionId,
      labelRu: partsRu.join(' · '),
      labelEn: partsEn.join(' · '),
      confident: true,
    };
  }

  // 10. Sports / Spa
  if (SPORT_RE.test(query)) {
    return {
      target: 'experiences',
      cleanQuery: '',
      expVertical: 'hub:sports',
      collectionId: 'sports-active',
      area,
      labelRu: 'Спорт и активный отдых',
      labelEn: 'Sports & active leisure',
      confident: true,
    };
  }
  if (SPA_RE.test(query)) {
    return {
      target: 'experiences',
      cleanQuery: '',
      expVertical: 'wellness_nature',
      area,
      labelRu: 'Спа и велнес',
      labelEn: 'Spa & wellness',
      confident: true,
    };
  }

  return null;
}
