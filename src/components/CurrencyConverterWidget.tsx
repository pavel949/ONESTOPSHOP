import { regionalCurrencies } from "../domain/destinationPolicy";
import type { DestinationConfig } from "../types";
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, ChevronDown } from 'lucide-react';
import { CurrencyCode, useCurrency } from '../currency';
import { useLanguage } from '../i18n';

interface CurrencyConverterWidgetProps {
  compact?: boolean;
  usdReferenceAmount?: number;
  showRateHint?: boolean;
  tone?: 'light' | 'dark';
  className?: string;
}

export const CurrencyConverterWidget: React.FC<CurrencyConverterWidgetProps> = ({
  compact = false,
  usdReferenceAmount,
  showRateHint = false,
  tone = 'light',
  className = '',
}) => {
  const { currency, availableCurrencies, setCurrency, formatPrice, getAllConversions, ratesPerUsd } =
    useCurrency();
  const { t } = useLanguage();

  const handleSelect = (e: React.MouseEvent, code: CurrencyCode) => {
    e.stopPropagation();
    setCurrency(code);
  };

  const isDark = tone === 'dark';

  return (
    <div
      className={`inline-flex flex-col gap-1.5 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="inline-flex items-center gap-1.5 flex-wrap">
        <div
          className={`inline-flex items-center rounded-lg border ${
            isDark
              ? 'bg-[#FAF8F4] border-[#14171A]/[0.1]'
              : 'bg-[#F2EFE9] border-[#14171A]/[0.08]'
          } ${compact ? 'p-0.5' : 'p-1'}`}
          role="group"
          aria-label={t('Валюта расчёта', 'Display currency')}
        >
          {availableCurrencies.map((meta) => {
            const active = currency === meta.code;
            return (
              <button
                key={meta.code}
                type="button"
                onClick={(e) => handleSelect(e, meta.code)}
                title={`${meta.code} — ${t(meta.labelRu, meta.labelEn)}`}
                className={`${
                  compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
                } font-mono font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? isDark
                      ? 'bg-[#0F4C4C] text-white'
                      : 'bg-[#0F4C4C] text-white shadow-xs'
                    : isDark
                      ? 'text-[#5E666E] hover:text-[#14171A]'
                      : 'text-[#5E666E] hover:text-[#14171A]'
                }`}
              >
                {meta.symbol} {meta.code}
              </button>
            );
          })}
        </div>

        {showRateHint && currency !== 'USD' && ratesPerUsd[currency] && (
          <span
            className={`text-[11px] font-mono tabular-nums whitespace-nowrap ${
              isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'
            }`}
          >
            1 USD ≈ {ratesPerUsd[currency]} {currency}
          </span>
        )}
      </div>

      {typeof usdReferenceAmount === 'number' && usdReferenceAmount > 0 && (
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-lg p-2 border ${
            isDark
              ? 'bg-[#FAF8F4]/80 border-[#14171A]/[0.06]'
              : 'bg-[#FAF8F4] border-[#14171A]/[0.08]'
          }`}
        >
          {getAllConversions(usdReferenceAmount).map((item) => {
            const isCurrent = item.code === currency;
            return (
              <button
                key={item.code}
                type="button"
                onClick={(e) => handleSelect(e, item.code)}
                className={`text-left px-2 py-1 rounded-md transition-colors cursor-pointer border ${
                  isCurrent
                    ? isDark
                      ? 'bg-[#0F4C4C]/15 border-[#0F4C4C]/40'
                      : 'bg-[#0F4C4C]/[0.08] border-[#0F4C4C]/30'
                    : isDark
                      ? 'hover:bg-[#14171A]/[0.04] border-transparent'
                      : 'hover:bg-white border-transparent'
                }`}
              >
                <div
                  className={`text-[10px] font-mono uppercase tracking-wider ${
                    isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'
                  }`}
                >
                  {item.code}
                </div>
                <div
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    isCurrent
                      ? isDark
                        ? 'text-[#0F4C4C]'
                        : 'text-[#0F4C4C]'
                      : isDark
                        ? 'text-[#14171A]'
                        : 'text-[#14171A]'
                  }`}
                >
                  {item.formatted}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {showRateHint && typeof usdReferenceAmount === 'number' && currency !== 'USD' && (
        <div className={`text-[11px] ${isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'}`}>
          {t(
            `Ориентировочно, по курсу платформы · ${formatPrice(usdReferenceAmount, 'USD')}`,
            `Indicative canonical FX · settlement baseline ${formatPrice(usdReferenceAmount, 'USD')}`
          )}
        </div>
      )}
    </div>
  );
};

interface InstantPriceConverterProps {
  usdAmount: number;
  suffix?: string;
  prefix?: string;
  secondaryUsdAmount?: number;
  secondarySuffix?: string;
  priceClassName?: string;
  align?: 'left' | 'right';
  compact?: boolean;
  tone?: 'light' | 'dark';
  /** Per-price currency menu. Off by default: the header picker sets the currency app-wide. */
  interactive?: boolean;
}

export const InstantPriceConverter: React.FC<InstantPriceConverterProps> = ({
  usdAmount,
  suffix = '',
  prefix = '',
  secondaryUsdAmount,
  secondarySuffix = '',
  priceClassName = 'text-base font-mono font-bold text-[#14171A] tabular-nums',
  align = 'left',
  compact = false,
  tone = 'light',
  interactive = false,
}) => {
  const { currency, availableCurrencies, setCurrency, formatPrice, getAllConversions } =
    useCurrency();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDark = tone === 'dark';

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const conversions = getAllConversions(usdAmount);
  const codeStrip = availableCurrencies
    .slice(0, 4)
    .map((c) => c.code)
    .join('·');

  return (
    <div
      ref={containerRef}
      className="relative inline-flex flex-col"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="inline-flex items-baseline gap-1.5 flex-wrap">
        <span className={priceClassName}>
          {prefix}
          {formatPrice(usdAmount, currency)}
        </span>
        {suffix && (
          <span
            className={`text-xs font-sans font-normal ${
              isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'
            }`}
          >
            {suffix}
          </span>
        )}
        {interactive && <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((prev) => !prev);
          }}
          title={t('Конвертер валют', 'Instant currency converter')}
          className={`inline-flex items-center gap-0.5 ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-1.5 py-0.5 text-[11px]'
          } font-mono font-semibold rounded border transition-colors cursor-pointer ${
            isDark
              ? 'text-[#0F4C4C] bg-[#FAF8F4] border-[#14171A]/[0.12] hover:border-[#0F4C4C]/60'
              : 'text-[#0F4C4C] bg-[#F2EFE9] border-[#14171A]/[0.08] hover:border-[#0F4C4C]/40'
          }`}
        >
          <ArrowLeftRight className="w-2.5 h-2.5" strokeWidth={1.75} />
          <span>{currency}</span>
          <ChevronDown
            className={`w-2.5 h-2.5 transition-transform ${open ? 'rotate-180' : ''}`}
            strokeWidth={1.75}
          />
        </button>}
      </div>

      {typeof secondaryUsdAmount === 'number' && secondaryUsdAmount > 0 && (
        <div
          className={`text-[11px] font-mono tabular-nums ${
            isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'
          }`}
        >
          {formatPrice(secondaryUsdAmount, currency)}
          {secondarySuffix}
        </div>
      )}

      {open && (
        <div
          className={`absolute bottom-full mb-2 z-50 w-56 rounded-xl shadow-xl p-2.5 border ${
            isDark
              ? 'bg-white border-[#14171A]/[0.16]'
              : 'bg-white border-[#14171A]/[0.12]'
          } ${align === 'right' ? 'right-0' : 'left-0'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className={`flex items-center justify-between pb-1.5 mb-1.5 border-b ${
              isDark ? 'border-[#14171A]/[0.08]' : 'border-[#14171A]/[0.08]'
            }`}
          >
            <span
              className={`text-[10px] font-mono uppercase tracking-wider ${
                isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'
              }`}
            >
              {t('Конвертер', 'Instant converter')}
            </span>
            <span
              className={`text-[10px] font-mono ${isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'}`}
            >
              {codeStrip}
            </span>
          </div>
          <div className="space-y-1 max-h-52 overflow-y-auto">
            {conversions.map((item) => {
              const isSelected = item.code === currency;
              const meta = availableCurrencies.find((c) => c.code === item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrency(item.code);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer border ${
                    isSelected
                      ? isDark
                        ? 'bg-[#0F4C4C]/15 text-[#14171A] border-[#0F4C4C]/40'
                        : 'bg-[#0F4C4C]/[0.08] text-[#14171A] border-[#0F4C4C]/30'
                      : isDark
                        ? 'text-[#424950] hover:bg-[#14171A]/[0.05] border-transparent'
                        : 'text-[#14171A] hover:bg-[#FAF8F4] border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-xs font-mono font-bold w-8 ${
                        isDark ? 'text-[#0F4C4C]' : 'text-[#0F4C4C]'
                      }`}
                    >
                      {item.code}
                    </span>
                    <span
                      className={`text-[10px] truncate max-w-[68px] ${
                        isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'
                      }`}
                    >
                      {meta
                        ? t(meta.labelRu.split(' ')[0], meta.labelEn.split(' ')[0])
                        : item.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isDark ? 'text-[#14171A]' : 'text-[#14171A]'
                      }`}
                    >
                      {item.formatted}
                    </span>
                    {isSelected && (
                      <Check
                        className={`w-3 h-3 ${isDark ? 'text-[#0F4C4C]' : 'text-[#0F4C4C]'}`}
                        strokeWidth={2}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default CurrencyConverterWidget;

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
        className="h-9 pl-3 pr-7 bg-white border border-[#14171A]/[0.12] hover:border-[#0F4C4C]/40 rounded-full text-xs font-mono font-semibold text-[#14171A] appearance-none cursor-pointer outline-none"
      >
        {regionalCurrencies(availableCurrencies, destination).map((c) => (
          <option key={c.code} value={c.code}>
            {c.code}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-[#5E666E]" />
    </label>
  );
};
