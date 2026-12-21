import { regionalCurrencies } from '../domain/destinationPolicy';
import type { DestinationConfig } from '../types';
import React from 'react';
import { ChevronDown } from 'lucide-react';
import { CurrencyCode, useCurrency } from '../currency';
import { useLanguage } from '../i18n';

/** The one app-wide currency control (header). */
export const HeaderCurrencySelect: React.FC<{destination?: DestinationConfig}> = ({destination}) => {
  const { currency, availableCurrencies, setCurrency } = useCurrency();
  const { t } = useLanguage();
  return (
    <label className="relative shrink-0">
      <span className="sr-only">{t('Валюта', 'Currency')}</span>
      <select
        value={currency}
        onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
        className="h-9 pl-3 pr-7 bg-white border border-line hover:border-brand/40 rounded-full text-xs font-mono font-semibold text-ink appearance-none cursor-pointer outline-none"
      >
        {regionalCurrencies(availableCurrencies, destination).map((c) => (
          <option key={c.code} value={c.code}>
            {c.code}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted" />
    </label>
  );
};
