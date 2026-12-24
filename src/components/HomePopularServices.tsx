import React from 'react';
import {
  ArrowRight,
  Bike,
  Car,
  Flower2,
  Headset,
  Languages,
  LifeBuoy,
  PlaneLanding,
  Sailboat,
  Map,
  ShieldCheck,
  Sparkles,
  Stamp,
  Ticket,
  Utensils,
  Zap,
  Users,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { prioritizePhuketDemand } from '../domain/phuketDemand';
import { niches, type Hub, type Niche } from '../domain/marketHubs';

interface HomePopularServicesProps {
  onOpen: (entry: Hub | Niche) => void;
  onOpenShop: (category: string) => void;
  onOpenSos: () => void;
  demandOrder?: boolean;
}

const SERVICE_CHIPS: Array<{
  ru: string;
  en: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  slug: string;
  /** Category inside the services catalogue, when no niche page matches exactly. */
  shop?: string;
}> = [
  { slug: 'transfers', ru: 'Трансферы', en: 'Transfers', Icon: PlaneLanding },
  { slug: 'car-rental', ru: 'Аренда авто', en: 'Car rental', Icon: Car },
  { slug: 'bike-rental', ru: 'Аренда байков', en: 'Bike rental', Icon: Bike, shop: 'bikes' },
  { slug: 'fast-track', ru: 'Fast Track', en: 'Fast Track', Icon: Zap },
  { slug: 'flowers', ru: 'Цветы', en: 'Flowers', Icon: Flower2 },
  { slug: 'cleaning', ru: 'Уборка', en: 'Cleaning', Icon: Sparkles },
  { slug: 'visas', ru: 'Визы', en: 'Visas', Icon: Stamp },
  { slug: 'yachts', ru: 'Яхты', en: 'Yachts', Icon: Sailboat },
  { slug: 'tours', ru: 'Экскурсии', en: 'Tours', Icon: Map },
  { slug: 'restaurants', ru: 'Рестораны', en: 'Restaurants', Icon: Utensils },
  { slug: 'shows', ru: 'Шоу и билеты', en: 'Shows & tickets', Icon: Ticket },
];

export const HomePopularServices: React.FC<HomePopularServicesProps> = ({
  onOpen,
  onOpenShop,
  onOpenSos,
  demandOrder = false,
}) => {
  const { t } = useLanguage();

  const handleChip = (chip: (typeof SERVICE_CHIPS)[number]) => {
    if (chip.shop) return onOpenShop(chip.shop);
    onOpen(niches.find((n) => n[1] === chip.slug) ?? 'services');
  };

  const trustItems = [
    {
      Icon: Users,
      ru: 'Местная команда на Пхукете',
      en: 'A local team in Phuket',
    },
    {
      Icon: Languages,
      ru: 'Английский, русский и тайский',
      en: 'English, Russian & Thai',
    },
    {
      Icon: ShieldCheck,
      ru: 'Условия видны до оплаты',
      en: 'Terms shown before you pay',
    },
    {
      Icon: Headset,
      ru: 'Отвечает человек, не бот',
      en: 'A person answers, not a bot',
    },
  ];

  return (
    <section
      data-home-popular-services=""
      aria-label={t('Популярные услуги', 'Popular services')}
      className="min-w-0 space-y-5"
    >
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-section text-ink">
          {t('Популярные услуги', 'Popular services')}
        </h2>
        <button
          type="button"
          onClick={() => onOpen('services')}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:text-brand shrink-0 cursor-pointer"
        >
          <span>{t('Все услуги', 'All services')}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        {prioritizePhuketDemand(demandOrder, SERVICE_CHIPS, chip=>chip.slug).map((chip) => {
          const { Icon } = chip;
          return (
            <button
              key={chip.slug}
              data-shortcut={chip.slug}
              type="button"
              onClick={() => handleChip(chip)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-field px-4 text-sm font-semibold text-ink transition-colors cursor-pointer whitespace-nowrap hover:border-ocean hover:text-ocean"
            >
              <Icon className="size-4 shrink-0 text-ocean" strokeWidth={1.8} aria-hidden="true" />
              <span>{t(chip.ru, chip.en)}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenSos}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ochre/20 bg-ochre-50 px-4 text-sm font-semibold text-ochre transition-colors cursor-pointer whitespace-nowrap hover:border-ochre/50"
        >
          <LifeBuoy className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>{t('Экстренная помощь', 'Emergency help')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 rounded-card border border-line bg-mist p-4 sm:p-5">
        {trustItems.map(({ Icon, ru, en }) => (
          <div key={en} className="flex items-center gap-2.5 text-sm text-ink">
            <Icon className="size-4 shrink-0 text-ocean" strokeWidth={1.8} aria-hidden="true" />
            <span>{t(ru, en)}</span>
          </div>
        ))}
      </div>
    </section>
  );
};
