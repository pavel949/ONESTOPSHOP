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
  ShieldCheck,
  Ship,
  Users,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { niches, type Hub, type Niche } from '../domain/marketHubs';

interface HomePopularServicesProps {
  onOpen: (entry: Hub | Niche) => void;
  onOpenSos: () => void;
}

const SERVICE_CHIPS: Array<{
  id: string;
  ru: string;
  en: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  slug?: string;
  urgent?: boolean;
}> = [
  { id: 'yachts', ru: 'Яхты', en: 'Yachts', Icon: Sailboat, slug: 'yachts' },
  { id: 'speedboats', ru: 'Катера', en: 'Speedboats', Icon: Ship, slug: 'yachts' },
  { id: 'transfers', ru: 'Трансфер из аэропорта', en: 'Airport transfer', Icon: PlaneLanding, slug: 'transfers' },
  { id: 'flowers', ru: 'Цветы', en: 'Flowers', Icon: Flower2, slug: 'flowers' },
  { id: 'car-rental', ru: 'Аренда авто', en: 'Car rental', Icon: Car, slug: 'car-rental' },
  { id: 'bike-rental', ru: 'Аренда байков', en: 'Bike rental', Icon: Bike, slug: 'car-rental' },
  { id: 'urgent', ru: 'Срочная помощь', en: 'Urgent help', Icon: LifeBuoy, urgent: true },
];

export const HomePopularServices: React.FC<HomePopularServicesProps> = ({
  onOpen,
  onOpenSos,
}) => {
  const { t } = useLanguage();

  const handleChip = (chip: (typeof SERVICE_CHIPS)[number]) => {
    if (chip.urgent) {
      onOpenSos();
      return;
    }
    const found = chip.slug ? niches.find((n) => n[1] === chip.slug) : undefined;
    onOpen(found ?? 'services');
  };

  const trustItems = [
    {
      Icon: Users,
      ru: 'Команда 40+ на Пхукете',
      en: 'A team of 40+ in Phuket',
    },
    {
      Icon: Languages,
      ru: 'Английский, русский и тайский',
      en: 'English, Russian & Thai',
    },
    {
      Icon: ShieldCheck,
      ru: 'Прозрачные условия',
      en: 'Transparent terms',
    },
    {
      Icon: Headset,
      ru: 'Живая помощь по запросу',
      en: 'Human help on demand',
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
        {SERVICE_CHIPS.map((chip) => {
          const { Icon } = chip;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleChip(chip)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                chip.urgent
                  ? 'bg-ochre-50 text-ochre border border-ochre/20 hover:border-ochre/50'
                  : 'bg-field text-ink border border-line hover:border-ocean hover:text-ocean'
              }`}
            >
              <Icon
                className={`size-4 shrink-0 ${chip.urgent ? 'text-ochre' : 'text-ocean'}`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span>{t(chip.ru, chip.en)}</span>
            </button>
          );
        })}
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
