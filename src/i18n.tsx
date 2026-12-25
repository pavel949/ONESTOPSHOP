import {canonicalArea} from './domain/areaNames';
import {language,dictionary,localText,type Locale,type Catalog} from './locales';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type AppLang = 'ru' | 'en';

interface LanguageContextValue {
  lang: AppLang;
  locale: Locale;
  setLang: (next: Locale) => void;
  t: (ru: string, en: string) => string;
}

export const LanguageContext = createContext<LanguageContextValue>({
  lang: 'ru',locale:'ru',
  setLang: () => {},
  t: (ru) => ru,
});

const STORAGE_KEY = 'osa_lang';

// Keep the first visit in sync with server/prerender.ts and the static HTML.
// Explicit links take priority over this browser's saved language.
export function detectInitialLang(
  browser: (Pick<Window, 'location' | 'localStorage'> & {navigator?: Pick<Navigator, 'language'>}) | undefined = typeof window === 'undefined' ? undefined : window
): Locale {
  if (!browser) return 'en';
  try {
    const paramLang = new URLSearchParams(browser.location.search).get('lang');
    if (language(paramLang)) return language(paramLang)!;

    const stored = browser.localStorage.getItem(STORAGE_KEY);
    if (language(stored)) return language(stored)!;
  } catch {
    // Storage may be disabled in embedded previews.
  }
  return language(browser.navigator?.language)??'en';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLangState] = useState<Locale>(detectInitialLang);
  // Existing content records and business rules use only the two source languages.
  const lang:AppLang=locale==='ru'?'ru':'en';
  const [loaded,setLoaded]=useState<{code:Locale;data:Catalog}>();
  useEffect(()=>{
    let active=true;
    dictionary(locale).then(data=>{if(active)setLoaded({code:locale,data})}).catch(()=>{if(active)setLoaded(undefined)});
    return ()=>{active=false};
  },[locale]);

  const setLang = useCallback((next: Locale) => {
    setLangState(next);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('lang', next);
        window.history.replaceState(window.history.state, '', url);
      } catch {
        // Embedded views may restrict History API access.
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage quota
      }
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale==='zh'?'zh-Hans':locale;
    }
  }, [locale]);

  useEffect(() => {
    const restoreLanguage = () => setLangState(detectInitialLang());
    window.addEventListener('popstate', restoreLanguage);
    return () => window.removeEventListener('popstate', restoreLanguage);
  }, []);

  const t = useCallback(
    (ru: string, en: string) => (lang === 'ru' ? ru : loaded?.code===locale ? localText(loaded.data,en):en),
    [lang,locale,loaded]
  );

  return (
    <LanguageContext.Provider value={{ lang, locale, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

/**
 * Normalizes Russian search terms & transliterations into English tokens
 * so Russian-speaking users can search English-titled Phuket/Bali properties effortlessly.
 */
const RU_TO_EN_SEARCH_ALIASES: Array<[RegExp, string]> = [
  [/邦涛|บางเทา|bang[ -]tao/i,'bangtao'],
  [/ภูเก็ต|普吉岛|普吉/i,'phuket'],
  [/公寓|คอนโด|appartement|wohnung/i,'condo'],
  [/别墅|วิลล่า|villen/i,'villa'],
  [/酒店|โรงแรม|hôtel/i,'hotel'],
  [/泳池|สระว่ายน้ำ|piscine|schwimmbad/i,'pool'],
  [/保洁|清洁|ทำความสะอาด|ménage|reinigung/i,'cleaning'],
  [/租车|รถเช่า|location de voiture|mietwagen/i,'car rental'],
  [/律师|ทนาย|avocat|anwalt/i,'legal'],
  [/банг\s?тао|бангтао/i, 'bangtao'],
  [/лагаун|лагуна/i, 'laguna'],
  [/камала/i, 'kamala'],
  [/сурин/i, 'surin'],
  [/равай|раваи/i, 'rawai'],
  [/най\s?харн|найхарн/i, 'nai harn'],
  [/патонг/i, 'patong'],
  [/ката\b/i, 'kata'],
  [/карон/i, 'karon'],
  [/чернг\s?талай|чернгталай|чонг\s?тале/i, 'cherngtalay'],
  [/май\s?кхао|майкхао/i, 'mai khao'],
  [/най\s?янг|найянг/i, 'naiyang'],
  [/чалонг/i, 'chalong'],
  [/катху|кату\b/i, 'kathu'],
  [/лаян/i, 'layan'],
  [/капри/i, 'capri'],
  [/х[еэ]рит[еэ]й?дж|херитаж/i, 'heritage'],
  [/легендари|леджендари/i, 'legendary'],
  [/серенити/i, 'serenity'],
  [/судара/i, 'sudara'],
  [/лаянтара/i, 'layantara'],
  [/оушен\s?стоун/i, 'oceanstone'],
  [/пхукет/i, 'phuket'],
  [/бали/i, 'bali'],
  [/чанг\s?май|чиангмай/i, 'chiang mai'],
  [/чангу/i, 'canggu'],
  [/семиньяк/i, 'seminyak'],
  [/улувату/i, 'uluwatu'],
  [/убуд/i, 'ubud'],
  [/вилла|виллы|виллу|вилл/i, 'villa'],
  [/отель|отели|гостиница/i, 'hotel'],
  [/курорт|резорт/i, 'resort'],
  [/кондо|апартамент|апартаменты|квартира|квартиры/i, 'condo'],
  [/таунхаус/i, 'townhouse'],
  [/земля|участок/i, 'land'],
  [/бассейн/i, 'pool'],
  [/пляж|море|берег/i, 'beach'],
  [/новостройка|новостройки|от застройщика/i, 'off-plan'],
  [/вторичка/i, 'resale'],
  [/фрихолд|собственность/i, 'freehold'],
  [/лизхолд/i, 'leasehold'],
  [/катамаран(?:ы|а|ов)?/i, 'catamaran'],
  [/яхта|катер/i, 'yacht'],
  [/школа|школы/i, 'school'],
  [/питомц|животн|собак/i, 'pet'],
];

export function matchesBilingualQuery(haystack: string, rawQuery: string): boolean {
  haystack = haystack || ''; rawQuery = rawQuery || '';
  const q = canonicalArea(rawQuery).toLowerCase();
  if (!q) return true;
  const hay = (canonicalArea(haystack) + ' ' + haystack).toLowerCase();
  if (hay.includes(q) || haystack.toLowerCase().includes(rawQuery.trim().toLowerCase())) return true;

  // First expand multi-word Russian phrases across the entire query
  let normalizedQuery = q;
  for (const [pattern, replacement] of RU_TO_EN_SEARCH_ALIASES) {
    normalizedQuery = normalizedQuery.replace(new RegExp(pattern.source, 'gi'), replacement);
  }
  if (normalizedQuery !== q && hay.includes(normalizedQuery.trim())) return true;

  // Match all tokens (after multi-word normalization) against haystack
  const tokens = normalizedQuery
    .split(/[\s,]+/)
    .map((tok) => tok.trim())
    .filter(Boolean);

  if (tokens.length === 0) return true;

  return tokens.every((tok) => {
    if (hay.includes(tok)) return true;
    for (const [pattern, replacement] of RU_TO_EN_SEARCH_ALIASES) {
      if (pattern.test(tok) && hay.includes(replacement)) {
        return true;
      }
    }
    return false;
  });
}


const AMENITY_RU_MAP: Record<string, string> = {
  'Pool': 'Бассейн',
  'Private Pool': 'Свой бассейн',
  'Beachfront Access': 'Выход на пляж',
  'Fiber 1Gbps Wi-Fi': 'Оптика Wi-Fi 1 Гбит/с',
  'Full Kitchen': 'Оборудованная кухня',
  'Air Conditioning': 'Кондиционеры',
  '24/7 Concierge & Security': 'Консьерж и охрана 24/7',
  'EV / Covered Parking': 'Крытая парковка / EV',
  'Resort Spa & Gym': 'Спа и фитнес курорта',
  'In-Villa Chef Available': 'Повар на виллу',
  'Airport VIP Transfer Included': 'VIP-трансфер из аэропорта',
  'Workspace & Ergonomic Desk': 'Рабочая зона',
  'Child-Safe Pool Fence': 'Защита бассейна для детей',
  '24/7 Security': 'Охрана 24/7',
  'Resort Pool': 'Бассейн курорта',
  'Gym & Sauna': 'Тренажёрный зал и сауна',
  'Kids Club': 'Детский клуб',
  'Kids Club & Waterpark': 'Детский клуб и аквапарк',
  'Beach Club Access': 'Доступ в пляжный клуб',
  'Shuttle to Beach': 'Шаттл до пляжа',
  'Daily Housekeeping': 'Ежедневная уборка',
  'Co-Working Lounge': 'Коворкинг-зона',
  "Lagoon Swimming Pool": "Бассейн-лагуна",
  "Rooftop Infinity Pool": "Панорамный бассейн на крыше",
  "Fitness Center & Gym": "Фитнес-центр и тренажёрный зал",
  "Spa & Sauna / Ice Bath": "Спа, сауна, ледяная купель",
  "Coworking Lounge": "Коворкинг",
  "Kids Club & Playground": "Детский клуб и площадка",
  "Private Beach Club Access": "Доступ в пляжный клуб",
  "Tennis / Padel Court": "Теннисный или падел-корт",
  "24/7 Reception & Concierge": "Круглосуточная стойка и консьерж",
  "Complimentary Beach Shuttle": "Бесплатный шаттл до пляжа",
  "Covered Resident Parking": "Крытая парковка для жильцов",
  "EV Charging Station": "Зарядка для электромобилей",
  "On-site Laundry Service": "Прачечная на территории",
  "Daily Housekeeping Available": "Ежедневная уборка по запросу",
  "TM30 Visa Registration Support": "Помощь с регистрацией TM30",
  "Backup Power Generator": "Резервный генератор",
  "Lobby Lounge & Reception": "Лобби и стойка регистрации",
  "On-site Restaurant & Bar": "Ресторан и бар",
  "Specialty Coffee Shop": "Кофейня",
  "Visitor Parking Area": "Парковка для посетителей",
  "Beach Club Restaurant": "Ресторан пляжного клуба",
  "Co-working Day Pass": "Коворкинг на день",
  "Spa & Wellness (Walk-in)": "Спа без абонемента",
  "Garden Promenade": "Прогулочный сад",
  "Fiber 500+ Mbps Wi-Fi": "Wi-Fi от 500 Мбит/с",
  "Washer / Dryer": "Стиральная и сушильная машины",
  "Bathtub / Rain Shower": "Ванна или тропический душ",
  "Espresso Machine": "Кофемашина",
  "Dedicated Work Desk": "Рабочий стол",
  "Dishwasher": "Посудомоечная машина",
  "Smart TV (Netflix/YouTube)": "Smart TV с Netflix и YouTube",
  "Sea / Garden Balcony": "Балкон с видом на море или сад",
  "Blackout Curtains": "Плотные шторы",
  "Air Purifier": "Очиститель воздуха",
  "Outdoor BBQ & Dining": "Барбекю и столовая на улице",
  "Jacuzzi / Plunge Pool": "Джакузи или купель",
  "Smoke Alarm": "Датчик дыма",
  "Fire Extinguisher": "Огнетушитель",
  "First Aid Kit": "Аптечка",
  "Digital In-Room Safe": "Сейф с кодом",
  "Smart Lock / Keycard": "Электронный замок или ключ-карта",
  "Gate & Corridor CCTV": "Камеры у входа и в коридорах",
  "Child Pool Fence": "Ограждение бассейна для детей",
  "24/7 Gated Security": "Охраняемая территория",
  "Infinity Pool": "Панорамный бассейн",
  "Beach Club Shuttle": "Шаттл до пляжного клуба",
  "Fitness & Sauna": "Фитнес и сауна",
  "Concierge Reception": "Стойка консьержа",
  "Covered Parking & EV": "Крытая парковка и зарядка EV",
  "Onsite Restaurant & Spa": "Ресторан и спа на территории",
  "High-Speed Fiber Wi-Fi": "Быстрый оптический Wi-Fi",
  "Dedicated Workspace": "Рабочее место",
  "Full Western Kitchen": "Полноценная кухня",
  "Washer & Dryer": "Стиральная и сушильная машины",
  "Smart Lock Check-In": "Заселение по электронному замку",
  "Sea View Terrace": "Терраса с видом на море",
  "Water Filtration": "Фильтр для воды",
  "Pet Friendly": "Можно с питомцем",
  'Private Garden': 'Частный сад',
};

export function translateAmenity(amenity: string, lang: AppLang): string {
  if (lang === 'en') return amenity;
  return AMENITY_RU_MAP[amenity] || amenity;
}

const DEST_RU_MAP: Record<string, { name: string; country: string }> = {
  phuket: { name: 'Пхукет', country: 'Таиланд' },
  bali: { name: 'Бали', country: 'Индонезия' },
  chiang_mai: { name: 'Чиангмай', country: 'Таиланд' },
  bangkok: { name: 'Бангкок', country: 'Таиланд' },
};

const DEST_LOCAL_MAP: Record<string, Partial<Record<Locale, {name:string;country:string}>>> = {
  phuket: {fr:{name:'Phuket',country:'Thaïlande'},de:{name:'Phuket',country:'Thailand'},th:{name:'ภูเก็ต',country:'ประเทศไทย'},zh:{name:'普吉岛',country:'泰国'}},
  bali: {fr:{name:'Bali',country:'Indonésie'},de:{name:'Bali',country:'Indonesien'},th:{name:'บาหลี',country:'อินโดนีเซีย'},zh:{name:'巴厘岛',country:'印度尼西亚'}},
  chiang_mai: {fr:{name:'Chiang Mai',country:'Thaïlande'},de:{name:'Chiang Mai',country:'Thailand'},th:{name:'เชียงใหม่',country:'ประเทศไทย'},zh:{name:'清迈',country:'泰国'}},
  bangkok: {fr:{name:'Bangkok',country:'Thaïlande'},de:{name:'Bangkok',country:'Thailand'},th:{name:'กรุงเทพมหานคร',country:'ประเทศไทย'},zh:{name:'曼谷',country:'泰国'}},
};

export function localizeDestinationName(
  destId: string,
  fallbackName: string,
  lang: Locale
): string {
  if (lang === 'en') return fallbackName;
  return (lang === 'ru' ? DEST_RU_MAP[destId]?.name : DEST_LOCAL_MAP[destId]?.[lang]?.name) || fallbackName;
}

export function localizeDestinationCountry(
  destId: string,
  fallbackCountry: string,
  lang: Locale
): string {
  if (lang === 'en') return fallbackCountry;
  return (lang === 'ru' ? DEST_RU_MAP[destId]?.country : DEST_LOCAL_MAP[destId]?.[lang]?.country) || fallbackCountry;
}

export function StaticLocalizedCopy({ru,en}:{ru:string;en:string}){
 const {t}=useLanguage()
 return <>{t(ru,en)}</>
}
