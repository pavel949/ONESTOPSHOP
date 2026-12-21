import type { ReactNode } from 'react';
import { ArrowRight, Heart } from 'lucide-react';
import { LocalCollections } from './LocalCollections';
import type { LocalService } from '../domain/phuketReferences';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { CategoryArt } from './CategoryArt';
import { photoFor, photos } from '../data/photos';
import { useShelf } from './Shelf';

const UNIT_LABELS: Record<string, [string, string]> = {
  airport: ['за поездку', 'per car'],
  transfer: ['за поездку', 'per car'],
  bouquet: ['за букет', 'per box'],
  basket: ['за корзину', 'per basket'],
  rental: ['в сутки', 'per day'],
  scooter: ['в сутки', 'per day'],
  motorbike: ['в сутки', 'per day'],
  clean: ['в час', 'per hour'],
  deep: ['за визит', 'per visit'],
  nanny: ['в час', 'per hour'],
  chef: ['за заказ', 'per booking'],
  tutor: ['за урок', 'per lesson'],
  accounts: ['в месяц', 'per month'],
  fast: ['за гостя', 'per person'],
  border: ['за консультацию', 'per consultation'],
  dtv: ['за заявку', 'per application'],
  driver: ['за поездку', 'per booking'],
};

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

  const showcaseRows = discovery ? rows.slice(0, 3) : rows;
  const remainingRows = discovery ? rows.slice(3) : [];

  const renderCard = (row: LocalService) => {
    const title = t(row.ru, row.en);
    const saved = ids.includes(row.id);
    const leaf = row.path[2];
    const caption = shelf.find('services', 2, leaf) ?? leaf;
    const photoKey = photoFor(row.leaf, row.path[1].id);
    const photoCode = Object.hasOwn(photos, photoKey) ? photos[photoKey] : null;
    const unitPair = UNIT_LABELS[row.leaf];
    const unitSuffix = unitPair ? ' ' + t(unitPair[0], unitPair[1]) : '';
    const askCategory = row.category === 'fast_track' ? 'fast_track' : row.path[0].id;
    const eyebrowText =
      row.leaf === 'airport'
        ? t('Аэропорт Пхукета · Индивидуальный трансфер', 'Phuket Airport · Private transfer')
        : row.path[0].id === 'flowers'
          ? t('Доставка цветов · Подарки', 'Flower delivery · Gifts')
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
      <article
        key={row.id}
        data-offer-card=""
        data-service-reference={row.id}
        className="flex flex-col rounded-2xl border border-line bg-white overflow-hidden hover:border-brand/35 shadow-[0_2px_10px_rgba(20,23,26,0.03)] transition-colors group"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-wash">
          {row.image || photoCode ? (
            <img
              src={row.image ?? `/demo/${photoCode}.webp`}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full">
              <CategoryArt id={photoKey} />
            </div>
          )}
          <button
            type="button"
            aria-pressed={saved}
            aria-label={t('В избранное', 'Save') + ' · ' + title}
            onClick={() => toggle(row.id)}
            className="absolute top-2.5 right-2.5 grid min-h-11 min-w-11 place-items-center rounded-full bg-white/95 text-teal-900 shadow-xs hover:bg-white transition-colors cursor-pointer"
          >
            <Heart size={19} fill={saved ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div className="flex flex-col flex-1 p-4 gap-2">
          <p className="text-xs font-medium text-muted truncate">{eyebrowText}</p>
          <h3 className="text-base leading-snug font-semibold text-ink tracking-tight">
            {title}
          </h3>
          <p className="text-xs text-muted leading-relaxed line-clamp-2 grow">
            {t(row.detailRu, row.detailEn)}
          </p>

          <div className="flex items-center justify-between gap-2 pt-3 mt-1 border-t border-stone-100">
            <span className="text-sm font-semibold text-ink tabular-nums">
              {priceDisplay ? (
                <>
                  {t('От ', 'From ')}
                  {priceDisplay}
                  {unitSuffix && (
                    <span className="font-normal text-muted">{unitSuffix}</span>
                  )}
                </>
              ) : (
                t('По запросу', 'Request a quote')
              )}
            </span>
            <button
              type="button"
              data-offer-action=""
              aria-label={t('Проверить даты', 'Check dates') + ' · ' + title}
              onClick={() => ask(title, row.id, askCategory)}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl text-brand hover:bg-mist font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t('Проверить даты', 'Check dates')}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </article>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
