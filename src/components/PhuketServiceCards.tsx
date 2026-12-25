import type { ReactNode } from 'react';
import { MARKET_CTA_CLASS, MARKET_GRID_CLASS, MarketHeartButton, UnifiedMarketCard } from './UnifiedMarketCard';
import { LocalCollections } from './LocalCollections';
import { serviceUnits } from '../data/phuketServices';
import type { LocalService } from '../domain/phuketReferences';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { PlatformIcon } from './PlatformIcon';
import { CategoryArt } from './CategoryArt';
import { photoFor, photos } from '../data/photos';
import { useShelf } from './Shelf';
import { FIRST_PAGE } from './MarketResults';
import { AddToRequest } from '../conciergeList';

/** Services sold as a case, not as a day in a calendar. */
const PAPERWORK = new Set(['law', 'visas', 'business']);

export function PhuketServiceCards({
  rows,
  total,
  discovery,
  ask,
  ids,
  toggle,
  headerAction,
  helperStrip,
}: {
  rows: LocalService[];
  total: number;
  discovery?: boolean;
  ask: (title: string, id: string, category?: string) => void;
  ids: string[];
  toggle: (id: string) => void;
  headerAction?: ReactNode;
  helperStrip?: ReactNode;
}) {
  const { lang, t } = useLanguage();
  const shelf = useShelf();
  const { formatPrice, ratesPerUsd } = useCurrency();

  if (!rows.length) return null;

  const showcaseRows = discovery ? rows.slice(0, FIRST_PAGE) : rows;
  const remainingRows = discovery ? rows.slice(FIRST_PAGE) : [];

  const renderCard = (row: LocalService) => {
    const title = t(row.ru, row.en);
    const saved = ids.includes(row.id);
    const leaf = row.path[2];
    const caption = shelf.find('services', 2, leaf) ?? leaf;
    const paperwork = PAPERWORK.has(row.path[0].id);
    const ctaLabel = paperwork ? t('Уточнить условия', 'Ask for terms') : t('Проверить даты', 'Check dates');
    const photoKey = photoFor(row.leaf, row.path[1].id);
    const photoCode = Object.hasOwn(photos, photoKey) ? photos[photoKey] : null;
    const unitPair = serviceUnits[row.leaf];
    const unitSuffix = unitPair ? ' ' + t(unitPair[0], unitPair[1]) : '';
    const askCategory = row.category === 'fast_track' ? 'fast_track' : row.path[0].id;
    const eyebrowText =
      row.leaf === 'airport'
        ? t('Аэропорт Пхукета · Трансфер', 'Phuket Airport · Transfer')
        : row.path[0].id === 'flowers'
          ? t('Цветы и подарки', 'Flowers & gifts')
          : row.leaf === 'rental'
            ? t('Пхукет · Аренда авто', 'Phuket · Car hire')
            : lang === 'ru'
              ? caption.ru
              : caption.en;

    const priceDisplay =
      row.price !== null && row.price > 0
        ? ratesPerUsd.THB > 0
          ? formatPrice(row.price / ratesPerUsd.THB)
          : `${row.price.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')} ฿`
        : null;

    return (
      <UnifiedMarketCard
        key={row.id}
        dataAttrs={{ 'data-service-reference': row.id }}
        onCardClick={() => ask(title, row.id, askCategory)}
        icon={<PlatformIcon iconKey={row.path[0].id === 'visas' ? 'rule_default' : 'legal'} category="sector" size="sm" />}
        media={
          paperwork && !row.image ? undefined : row.image || photoCode ? (
            <img
              src={row.image ?? `/demo/${photoCode}.webp`}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="h-full w-full [&>span]:mb-0 [&>span]:h-full [&>span]:aspect-auto [&>span]:rounded-none">
              <CategoryArt drawn id={row.path[0].id} />
            </div>
          )
        }
        mediaOverlays={<AddToRequest item={{ id: row.id, ru: row.ru, en: row.en, priceThb: row.price ?? undefined }} />}
        heart={
          <MarketHeartButton
            saved={saved}
            label={(saved ? t('Убрать из избранного', 'Remove from saved') : t('В избранное', 'Save')) + ' · ' + title}
            onClick={(e) => {
              e.stopPropagation();
              toggle(row.id);
            }}
          />
        }
        eyebrow={eyebrowText}
        title={title}
        onTitleClick={(e) => {
          e.stopPropagation();
          ask(title, row.id, askCategory);
        }}
        facts={t(row.detailRu, row.detailEn)}
        price={
          priceDisplay ? (
            <>
              <span className="whitespace-nowrap">{t('от ', 'from ')}{priceDisplay}</span>
              {unitSuffix && (
                <>{' '}<span className="inline-block font-sans text-xs font-normal text-muted">{unitSuffix.trim()}</span></>
              )}
            </>
          ) : undefined
        }
        action={
          <button
            type="button"
            data-offer-action=""
            aria-label={ctaLabel + ' · ' + title}
            onClick={(e) => {
              e.stopPropagation();
              ask(title, row.id, askCategory);
            }}
            className={MARKET_CTA_CLASS}
          >
            {ctaLabel}
          </button>
        }
      />
    );
  };

  return (
    <section className="space-y-4" data-phuket-directory="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">
          {discovery
            ? t('Повседневные услуги', 'Everyday essentials')
            : t('Подбор через консьержа', 'Concierge requests')}{' '}
          {!discovery && <span className="text-muted font-normal">· {total}</span>}
        </h2>
        {headerAction}
      </div>

      <div className={MARKET_GRID_CLASS}>
        {showcaseRows.map(renderCard)}
      </div>

      {helperStrip}

      {remainingRows.length > 0 && (
        <div className="pt-2 space-y-4">
          <LocalCollections
            rows={remainingRows}
            group={(row) => {
              const root = row.path[0].id;
              if (['travel', 'cars', 'bikes'].includes(root))
                return t('По прилёте и в дороге', 'Arrivals and transport');
              if (['law', 'visas', 'business'].includes(root))
                return t('Документы и бизнес', 'Documents and business');
              if (root === 'flowers') return t('Цветы и подарки', 'Flowers and gifts');
              return t('Для дома и семьи', 'Home and family');
            }}
            render={renderCard}
          />
        </div>
      )}
    </section>
  );
}
