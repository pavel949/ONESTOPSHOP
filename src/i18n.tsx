import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type AppLang = 'ru' | 'en';

interface LanguageContextValue {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  t: (ru: string, en: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'ru',
  setLang: () => {},
  t: (ru) => ru,
});

const STORAGE_KEY = 'osa_lang';

// Keep the first visit in sync with server/prerender.ts and the static HTML.
// Explicit links take priority over this browser's saved language.
export function detectInitialLang(
  browser: (Pick<Window, 'location' | 'localStorage'> & {navigator?: Pick<Navigator, 'language'>}) | undefined = typeof window === 'undefined' ? undefined : window
): AppLang {
  if (!browser) return 'en';
  try {
    const paramLang = new URLSearchParams(browser.location.search).get('lang');
    if (paramLang === 'ru' || paramLang === 'en') return paramLang;

    const stored = browser.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ru' || stored === 'en') return stored;
  } catch {
    // Storage may be disabled in embedded previews.
  }
  return /^ru(?:-|$)/i.test(browser.navigator?.language ?? '') ? 'ru' : 'en';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(detectInitialLang);

  const setLang = useCallback((next: AppLang) => {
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
      document.documentElement.lang = lang;
    }
  }, [lang]);

  useEffect(() => {
    const restoreLanguage = () => setLangState(detectInitialLang());
    window.addEventListener('popstate', restoreLanguage);
    return () => window.removeEventListener('popstate', restoreLanguage);
  }, []);

  const t = useCallback(
    (ru: string, en: string) => (lang === 'ru' ? ru : en),
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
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
  [/банг\s?тао|бангтао/i, 'bangtao'],
  [/лагаун|лагуна/i, 'laguna'],
  [/камала/i, 'kamala'],
  [/сурин/i, 'surin'],
  [/равай|раваи/i, 'rawai'],
  [/най\s?харн|найхарн/i, 'nai harn'],
  [/патонг/i, 'patong'],
  [/ката\b/i, 'kata'],
  [/карон/i, 'karon'],
  [/чернг\s?талай|чернгталай/i, 'cherngtalay'],
  [/май\s?кхао|майкхао/i, 'mai khao'],
  [/лаян/i, 'layan'],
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
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const hay = haystack.toLowerCase();
  if (hay.includes(q)) return true;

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

export function formatRuDate(dateStr: string, lang: AppLang): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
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
};

export function localizeDestinationName(
  destId: string,
  fallbackName: string,
  lang: AppLang
): string {
  if (lang === 'en') return fallbackName;
  return DEST_RU_MAP[destId]?.name || fallbackName;
}

export function localizeDestinationCountry(
  destId: string,
  fallbackCountry: string,
  lang: AppLang
): string {
  if (lang === 'en') return fallbackCountry;
  return DEST_RU_MAP[destId]?.country || fallbackCountry;
}
