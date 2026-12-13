import React, { useState } from 'react';
import {
  ArrowRight,
  ShieldCheck,
  CalendarCheck2,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  CalendarOwnership,
  CanonicalCommissionsRegistry,
  PlatformPromotion,
} from '../types';
import { useLanguage } from '../i18n';
import { promoBadge } from '../utils/enumLabels';

interface PromoSpotlightBandProps {
  promotions: PlatformPromotion[];
  onSelectPromo: (promo: PlatformPromotion) => void;
}

export const PromoSpotlightBand: React.FC<PromoSpotlightBandProps> = ({
  promotions,
  onSelectPromo,
}) => {
  const { t, lang } = useLanguage();
  if (!promotions || promotions.length === 0) return null;

  const hero =
    promotions.find((p) => p.placement === 'hero_spotlight') || promotions[0];
  const isRu = lang === 'ru';
  const badge = promoBadge(hero, t);
  const title = (isRu && hero.titleRu) || hero.title;
  const cta =
    hero.targetType === 'experience'
      ? t('Смотреть программы', 'View experiences')
      : hero.targetType === 'service'
        ? t('Все услуги', 'View services')
        : hero.targetType === 'destination'
          ? t('Открыть предложение', 'View offer')
          : t('Смотреть объекты', 'View homes');

  return (
    <section
      aria-label={t('Специальное предложение', 'Featured platform offer')}
      className="bg-white border border-brand/35 rounded-2xl px-4 py-3 md:px-5 shadow-[0_2px_10px_rgba(20,23,26,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-3"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 text-xs">
        <span className="font-semibold text-ochre shrink-0">
          {badge}
        </span>
        <span className="text-ink/20" aria-hidden="true">·</span>
        <span className="font-display font-bold text-ink truncate">
          {title}
        </span>
        {hero.promoCode && (
          <>
            <span className="text-ink/20 hidden sm:inline" aria-hidden="true">·</span>
            <span className="font-mono text-muted shrink-0">
              {t('Промокод', 'Code')}: <strong className="text-brand">{hero.promoCode}</strong>
            </span>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => onSelectPromo(hero)}
        className="px-3.5 py-2 bg-mist hover:bg-brand text-brand hover:text-white border border-brand/25 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <span>{cta}</span>
        <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
    </section>
  );
};

interface HybridCalendarTrustBadgeProps {
  calendarOwnership: CalendarOwnership;
  slaHours?: number;
  compact?: boolean;
  tone?: 'light' | 'dark';
  commissionsRegistry?: CanonicalCommissionsRegistry;
}

export const HybridCalendarTrustBadge: React.FC<HybridCalendarTrustBadgeProps> = ({
  calendarOwnership,
  slaHours = 4,
  compact = false,
  tone = 'light',
  commissionsRegistry,
}) => {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);

  const isOwned = calendarOwnership === 'platform_owned';
  const isDark = tone === 'dark';

  if (compact) {
    return (
      <div
        className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${
          isDark ? 'text-muted' : 'text-muted'
        }`}
      >
        <span
          className={`inline-flex items-center gap-1 font-medium ${
            isOwned
              ? isDark
                ? 'text-confirmed'
                : 'text-confirmed'
              : isDark
                ? 'text-brand'
                : 'text-ochre'
          }`}
        >
          {isOwned ? (
            <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
          ) : (
            <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
          )}
          <span>
            {isOwned
              ? t('Мгновенная бронь', 'Instant Book · Owned Calendar')
              : t(`На ответ — до ${slaHours} ч`, `Verified Request · ${slaHours}h SLA`)}
          </span>
        </span>
        <span className={isDark ? 'text-white/20' : 'text-ink/20'} aria-hidden="true">
          ·
        </span>
        <span
          className={`inline-flex items-center gap-1 ${
            isDark ? 'text-[#424950]' : 'text-ink'
          }`}
        >
          <ShieldCheck
            className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-confirmed' : 'text-brand'}`}
            strokeWidth={1.6}
          />
          <span>{t('Оплата картой', 'Card payment')}</span>
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl p-3.5 space-y-2 text-xs border ${
        isDark
          ? 'bg-mist border-line'
          : isOwned
            ? 'bg-[#ECF7F2] border-confirmed/20'
            : 'bg-[#FDF6E9] border-brand/30'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <div
            className={`inline-flex items-center gap-1.5 font-semibold ${
              isOwned
                ? isDark
                  ? 'text-confirmed'
                  : 'text-confirmed'
                : isDark
                  ? 'text-brand'
                  : 'text-[#9A6B17]'
            }`}
          >
            {isOwned ? (
              <CalendarCheck2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <Clock className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            )}
            <span>
              {isOwned
                ? t(
                    'При мгновенном бронировании даты проверяются автоматически',
                    'Instant Book · Live Platform Calendar'
                  )
                : t(
                    `Владелец проверит даты. На ответ отведено до ${slaHours} ч`,
                    `Verified Request · Partner Confirmation within ${slaHours}h`
                  )}
            </span>
          </div>
          <div
            className={`flex items-center gap-1.5 text-[11px] ${
              isDark ? 'text-[#424950]' : 'text-ink'
            }`}
          >
            <ShieldCheck
              className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-confirmed' : 'text-brand'}`}
              strokeWidth={1.75}
            />
            <span>
              {t(
                'Статус бронирования можно проверить в личном кабинете',
                'One-Stop Abroad: we vet listings and confirm every booking by hand'
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className={`p-1 cursor-pointer shrink-0 ${
            isDark ? 'text-muted hover:text-ink' : 'text-muted hover:text-ink'
          }`}
          aria-label={t('Показать условия защиты', 'Toggle protection details')}
        >
          {expanded ? (
            <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
          )}
        </button>
      </div>

      {expanded && (
        <div
          className={`pt-2 border-t space-y-1.5 text-[11px] leading-relaxed ${
            isDark
              ? 'border-ink/[0.06] text-muted'
              : 'border-line text-[#4A525A]'
          }`}
        >
          <p>
            {commissionsRegistry
              ? t(
                  commissionsRegistry.escrowHoldPolicyRu,
                  commissionsRegistry.escrowHoldPolicyEn
                )
              : t(
                  'Если владелец не подтвердит даты вовремя, напишите нам. Поможем найти другой вариант. Условия возврата указаны в правилах бронирования.',
                  'If the owner does not confirm the dates in time, our concierge will propose an equivalent option. Refund terms are in the listing\'s booking policy.'
                )}
          </p>
        </div>
      )}
    </div>
  );
};
