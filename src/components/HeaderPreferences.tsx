import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Globe, Moon, Sun } from 'lucide-react';
import { useLanguage } from '../i18n';
import { languages, type Locale } from '../locales';
import { useCurrency, type CurrencyCode } from '../currency';
import { regionalCurrencies } from '../domain/destinationPolicy';
import type { DestinationConfig } from '../types';

const THEME_KEY = 'myuno_theme';

export function useThemePreference() {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    try {
      window.localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {}
  }, [dark]);

  return { dark, setDark, toggleDark: () => setDark((d) => !d) };
}

interface HeaderPreferencesProps {
  destination?: DestinationConfig;
  dark: boolean;
  onToggleTheme: () => void;
}

/**
 * Single compact preferences pill (`EN · ฿`) grouping Language, Currency, and Theme
 * in one accessible popover dropdown next to Requests and Sign in.
 */
export const HeaderPreferences: React.FC<HeaderPreferencesProps> = ({
  destination,
  dark,
  onToggleTheme,
}) => {
  const { locale, setLang, t } = useLanguage();
  const { currency, availableCurrencies, setCurrency } = useCurrency();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const currencies = regionalCurrencies(availableCurrencies, destination);
  const activeCurrency = currencies.find((c) => c.code === currency);
  const symbol = activeCurrency?.symbol || currency;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('Язык, валюта и тема', 'Language, currency and theme')} · ${locale.toUpperCase()} · ${currency}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-mist px-3 text-xs font-semibold text-ink transition-colors hover:bg-wash cursor-pointer whitespace-nowrap"
      >
        <Globe className="size-4 text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="tabular-nums">
          {locale.toUpperCase()} · {symbol}
        </span>
        <ChevronDown
          className={`size-3.5 text-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t('Настройки интерфейса', 'Preferences')}
          className="absolute right-0 mt-2 w-64 rounded-card border border-line bg-field p-3.5 shadow-raised z-50 space-y-3.5 text-xs"
        >
          <label className="grid gap-1.5 font-semibold text-muted">
            <span>{t('Язык', 'Language')}</span>
            <select
              value={locale}
              onChange={(e) => setLang(e.target.value as Locale)}
              className="min-h-11 w-full rounded-ctl border border-line bg-mist px-3 text-sm font-medium text-ink cursor-pointer"
            >
              {Object.entries(languages).map(([code, name]) => (
                <option key={code} value={code} lang={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1.5 font-semibold text-muted">
            <span>{t('Валюта', 'Currency')}</span>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="min-h-11 w-full rounded-ctl border border-line bg-mist px-3 text-sm font-medium text-ink cursor-pointer tabular-nums"
            >
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.symbol}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-line-soft">
            <span className="font-semibold text-muted">
              {t('Тема', 'Theme')}
            </span>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={dark}
              onClick={onToggleTheme}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-mist px-3 text-xs font-semibold text-ink hover:bg-wash cursor-pointer"
            >
              {dark ? (
                <>
                  <Sun className="size-3.5 text-ocean" aria-hidden="true" />
                  <span>{t('Светлая', 'Light')}</span>
                </>
              ) : (
                <>
                  <Moon className="size-3.5 text-brand" aria-hidden="true" />
                  <span>{t('Тёмная', 'Dark')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
