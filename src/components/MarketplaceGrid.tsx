import React from 'react';
import { AlertTriangle, ArrowRight, ShieldCheck, Users } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import {
  charterCarSuv,
  experienceSeaCatamaran,
  experienceWellnessCulinary,
  heroPhuketVilla,
  stayLagunaCondo,
} from '../assets/media';

export type MarketplaceTab = 'stays' | 'experiences' | 'services' | 'situations' | 'investments';

export interface MarketplaceStat {
  count: number;
  fromUsd?: number;
  unit?: 'night' | 'item' | 'total';
}

interface Props {
  stats: Record<MarketplaceTab, MarketplaceStat>;
  onOpen: (tab: MarketplaceTab) => void;
  onOpenSos: () => void;
  staffLabel: string;
}

/** The five marketplaces as one front door, in the same order as the header nav. */

function ruPlural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export default function MarketplaceGrid({ stats, onOpen, onOpenSos, staffLabel }: Props) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();

  const items: Array<{ id: MarketplaceTab; title: string; text: string; image: string }> = [
    {
      id: 'stays',
      title: t('Аренда', 'Stays'),
      text: t('Виллы, кондо и курорты — посуточно и помесячно', 'Villas, condos and resorts — nightly or monthly'),
      image: heroPhuketVilla,
    },
    {
      id: 'experiences',
      title: t('Впечатления', 'Experiences'),
      text: t('Яхты, катамараны, шеф-ужины и программы', 'Yachts, catamarans, private chefs and programs'),
      image: experienceSeaCatamaran,
    },
    {
      id: 'services',
      title: t('Сервисы', 'Services'),
      text: t('Уборка, трансферы, авто, юристы и визы', 'Cleaning, transfers, cars, lawyers and visas'),
      image: charterCarSuv,
    },
    {
      id: 'situations',
      title: t('Особые ситуации', 'Expat life'),
      text: t('Школа, врач, праздник, переезд — возьмём на себя', 'School, doctor, celebration, move — handled end to end'),
      image: experienceWellnessCulinary,
    },
    {
      id: 'investments',
      title: t('Покупка и ROI', 'Buy & ROI'),
      text: t('Новостройки и готовое жильё с проверкой и расчётом доходности', 'New builds and resale, vetted, with yield data'),
      image: stayLagunaCondo,
    },
  ];

  const priceLine = (s: MarketplaceStat) => {
    if (!s.fromUsd) return null;
    const unit = s.unit === 'night' ? t(' / ночь', ' / night') : '';
    return `${t('от', 'from')} ${formatPrice(s.fromUsd)}${unit}`;
  };

  return (
    <section aria-labelledby="marketplaces-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="marketplaces-heading" className="text-section text-[#14171A]">
          {t('Всё для жизни за рубежом — в одном месте', 'Everything for life abroad, in one place')}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5E666E]">
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#0F4C4C]" strokeWidth={1.75} /> {staffLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F4C4C]" strokeWidth={1.75} />
            {t('Бронь подтверждает команда', 'Bookings confirmed by our team')}
          </span>
          <button
            type="button"
            onClick={onOpenSos}
            className="inline-flex items-center gap-1.5 font-semibold text-[#C53030] hover:underline cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} /> {t('SOS 24/7', 'SOS 24/7')}
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((item) => {
          const s = stats[item.id];
          const price = priceLine(s);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className="group text-left rounded-2xl overflow-hidden bg-white border border-[#14171A]/[0.08] hover:border-[#0F4C4C]/40 hover:shadow-[0_8px_30px_rgba(20,23,26,0.08)] transition-all cursor-pointer flex flex-col"
            >
              <div className="relative aspect-[4/3] overflow-hidden">
                <img
                  src={item.image}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                />
                {s.count > 0 && (
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-white/95 text-[11px] font-semibold text-[#14171A] tabular-nums">
                    {t(`${s.count} ${ruPlural(s.count, 'предложение', 'предложения', 'предложений')}`, `${s.count} ${s.count === 1 ? 'offer' : 'offers'}`)}
                  </span>
                )}
              </div>
              <div className="p-4 flex flex-col gap-1.5 flex-1">
                <span className="text-card text-[#14171A]">{item.title}</span>
                <span className="text-xs text-[#5E666E] leading-relaxed flex-1">{item.text}</span>
                <span className="flex items-center justify-between pt-1">
                  <span className="text-xs font-mono font-semibold text-[#14171A] tabular-nums">{price}</span>
                  <ArrowRight className="w-4 h-4 text-[#0F4C4C] group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
