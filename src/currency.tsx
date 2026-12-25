import {useLanguage} from './i18n';
import {intlLocale} from './locales';
import {DEFAULT_THB_PER_USD, isValidThbPerUsd, setRuntimeThbPerUsd, subscribeThbPerUsd} from './domain/seasonRules';
import {loadPaymentRails} from './services/paymentRails';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CanonicalCurrencyEntry } from './types';

export type CurrencyCode = string;

interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  labelRu: string;
  labelEn: string;
  ratePerUsd: number;
  locale: string;
  roundStep: number;
  active?: boolean;
}

export const DEFAULT_CANONICAL_CURRENCIES: CanonicalCurrencyEntry[] = [
  {
    code: 'USD',
    symbol: '$',
    labelRu: 'Доллар США',
    labelEn: 'US Dollar',
    ratePerUsd: 1,
    locale: 'en-US',
    roundStep: 1,
    active: true,
  },
  {
    code: 'RUB',
    symbol: '₽',
    labelRu: 'Российский рубль',
    labelEn: 'Russian Ruble',
    ratePerUsd: 92.5,
    locale: 'ru-RU',
    roundStep: 100,
    active: true,
  },
  {
    code: 'EUR',
    symbol: '€',
    labelRu: 'Евро',
    labelEn: 'Euro',
    ratePerUsd: 0.92,
    locale: 'de-DE',
    roundStep: 1,
    active: true,
  },
  {
    code: 'THB',
    symbol: '฿',
    labelRu: 'Тайский бат',
    labelEn: 'Thai Baht',
    ratePerUsd: DEFAULT_THB_PER_USD,
    locale: 'en-US',
    roundStep: 1,
    active: true,
  },
];


const CURRENCY_META: Record<string, CurrencyMeta> = DEFAULT_CANONICAL_CURRENCIES.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<string, CurrencyMeta>
);

interface FormatCurrencyOptions {
  compact?: boolean;
  exact?: boolean;
}

interface CurrencyContextValue {
  currency: CurrencyCode;
  availableCurrencies: CanonicalCurrencyEntry[];
  setCurrency: (code: CurrencyCode) => void;
  cycleCurrency: () => void;
  syncCanonicalCurrencies: (entries: CanonicalCurrencyEntry[]) => void;
  convertFromUsd: (usdAmount: number, target?: CurrencyCode, exact?: boolean) => number;
  formatPrice: (usdAmount: number, target?: CurrencyCode, options?: FormatCurrencyOptions) => string;
  getAllConversions: (usdAmount: number) => Array<{
    code: CurrencyCode;
    symbol: string;
    amount: number;
    formatted: string;
  }>;
  ratesPerUsd: Record<string, number>;
}

const STORAGE_KEY = 'osa_currency';

function roundConverted(value: number, meta: CurrencyMeta, exact?: boolean): number {
  if (!Number.isFinite(value)) return 0;
  if(meta.code==='THB'||(exact&&meta.code==='USD'))return Math.round(value*100)/100;
  if (exact || meta.code === 'USD' || meta.code === 'EUR' || meta.roundStep <= 1) {
    return Math.round(value);
  }
  if (Math.abs(value) >= 10000 && meta.roundStep > 1) {
    return Math.round(value / meta.roundStep) * meta.roundStep;
  }
  if (Math.abs(value) >= 1000 && meta.code === 'RUB') {
    return Math.round(value / 50) * 50;
  }
  return Math.round(value);
}

function formatAmountWithMeta(
  usdAmount: number,
  meta: CurrencyMeta,
  options?: FormatCurrencyOptions,
  displayLocale?:string
): string {
  const raw = usdAmount * meta.ratePerUsd;
  // Satang belong to an exact amount to pay. Everywhere else a price is in whole baht.
  const converted = meta.code === 'THB' && !options?.exact ? Math.round(raw) : roundConverted(raw, meta, options?.exact);

  if(displayLocale&&/^(fr|de|zh|th)/.test(displayLocale)&&/^[A-Z]{3}$/.test(meta.code)){
    return new Intl.NumberFormat(displayLocale,{style:'currency',currency:meta.code,minimumFractionDigits:0,maximumFractionDigits:2,notation:options?.compact?'compact':'standard'}).format(converted)
  }
  if (options?.compact) {
    const abs = Math.abs(converted);
    if (abs >= 1_000_000) {
      const m = (converted / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2).replace(/\.00$/, '');
      return meta.code === 'RUB' ? `${m}M ${meta.symbol}` : `${meta.symbol}${m}M`;
    }
    if (abs >= 10_000 && meta.code === 'RUB') {
      const k = Math.round(converted / 1_000);
      return `${k.toLocaleString('ru-RU')}k ${meta.symbol}`;
    }
  }

  const formattedNum = converted.toLocaleString(meta.code === 'RUB' ? 'ru-RU' : 'en-US');
  if (meta.code === 'RUB') {
    return `${formattedNum} ${meta.symbol}`;
  }
  return `${meta.symbol}${formattedNum}`;
}


// USD is the stored accounting base, not an automatically reactivated exchange option.
export function activeDisplayCurrencies(entries:CanonicalCurrencyEntry[]) {
  const active=entries.filter(c=>c.active!==false);
  return active.length?active:[DEFAULT_CANONICAL_CURRENCIES[0]];
}
const CurrencyContext = createContext<CurrencyContextValue | undefined>(undefined);

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {locale}=useLanguage();
  const [currencies, setCurrencies] = useState<CanonicalCurrencyEntry[]>(
    DEFAULT_CANONICAL_CURRENCIES
  );

  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) return saved.toUpperCase();
    } catch {
      // ignore storage errors
    }
    // Contracts and prices in Phuket are in baht, so guests see baht until they choose otherwise.
    return 'THB';
  });

  const activeCurrencies=useMemo(()=>activeDisplayCurrencies(currencies),[currencies]);

  const currencyMap = useMemo(() => {
    const map: Record<string, CurrencyMeta> = {};
    for (const item of activeCurrencies) {
      map[item.code] = item;
    }
    if (!map.USD) {
      map.USD = DEFAULT_CANONICAL_CURRENCIES[0];
    }
    return map;
  }, [activeCurrencies]);

  useEffect(() => {
    if (!activeCurrencies.some(c=>c.code===currency)) {
      setCurrencyState(activeCurrencies[0]?.code || 'USD');
    }
  }, [currency, currencyMap, activeCurrencies]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, currency);
    } catch {
      // ignore storage errors
    }
  }, [currency]);

  const hasAdminRegistryRef = useRef(false);

  useEffect(() => {
    let alive = true;
    const applyThb = (rate: number) => {
      if (!alive || !isValidThbPerUsd(rate)) return;
      setCurrencies((prev) =>
        prev.map((entry) =>
          entry.code === 'THB' && entry.ratePerUsd !== rate ? { ...entry, ratePerUsd: rate } : entry,
        ),
      );
      if (CURRENCY_META.THB) {
        CURRENCY_META.THB = { ...CURRENCY_META.THB, ratePerUsd: rate };
      }
    };
    loadPaymentRails().then((rails) => {
      if (!hasAdminRegistryRef.current && isValidThbPerUsd(rails.thbPerUsd)) {
        applyThb(rails.thbPerUsd);
      }
    });
    const unsubscribe = subscribeThbPerUsd(applyThb);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const syncCanonicalCurrencies = useCallback((entries: CanonicalCurrencyEntry[]) => {
    if (!entries) return;
    hasAdminRegistryRef.current = true;
    setCurrencies(entries);
    // Keep module-level CURRENCY_META and runtime THB/USD rate synchronized across the entire platform
    for (const entry of entries) {
      CURRENCY_META[entry.code] = entry;
      if (entry.code === 'THB' && entry.active !== false && isValidThbPerUsd(entry.ratePerUsd)) {
        setRuntimeThbPerUsd(entry.ratePerUsd);
      }
    }
  }, []);

  const setCurrency = useCallback(
    (code: CurrencyCode) => {
      const normalized = code.toUpperCase();
      if (activeCurrencies.some(c=>c.code===normalized)) {
        setCurrencyState(normalized);
      }
    },
    [activeCurrencies]
  );

  const cycleCurrency = useCallback(() => {
    setCurrencyState((prev) => {
      const codes = activeCurrencies.map((c) => c.code);
      const idx = codes.indexOf(prev);
      return codes[(idx + 1) % codes.length] || 'USD';
    });
  }, [activeCurrencies]);

  const value = useMemo<CurrencyContextValue>(() => {
    const convertFromUsd = (usdAmount: number, target: CurrencyCode = currency, exact = false) => {
      const meta = currencyMap[target] || currencyMap.USD;
      return roundConverted(usdAmount * meta.ratePerUsd, meta, exact);
    };

    const formatPrice = (
      usdAmount: number,
      target: CurrencyCode = currency,
      options?: FormatCurrencyOptions
    ) => {
      const meta = currencyMap[target] || currencyMap.USD;
      return formatAmountWithMeta(usdAmount, meta, options,intlLocale(locale));
    };

    const getAllConversions = (usdAmount: number) =>
      activeCurrencies.map((meta) => ({
        code: meta.code,
        symbol: meta.symbol,
        amount: convertFromUsd(usdAmount, meta.code),
        formatted: formatAmountWithMeta(usdAmount, meta,undefined,intlLocale(locale)),
      }));

    const ratesPerUsd: Record<string, number> = {};
    for (const meta of activeCurrencies) {
      ratesPerUsd[meta.code] = meta.ratePerUsd;
    }

    return {
      currency,
      availableCurrencies: activeCurrencies,
      setCurrency,
      cycleCurrency,
      syncCanonicalCurrencies,
      convertFromUsd,
      formatPrice,
      getAllConversions,
      ratesPerUsd,
    };
  }, [locale,currency, activeCurrencies, currencyMap, setCurrency, cycleCurrency, syncCanonicalCurrencies]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
};

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return ctx;
}
