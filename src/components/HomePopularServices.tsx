import React from 'react';
import {
  ArrowRight,
  Bike,
  Calendar,
  Car,
  Flower2,
  Headset,
  Languages,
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
import { marketLabel } from '../domain/marketCopy';
import { prioritizePhuketDemand } from '../domain/phuketDemand';
import { niches, type Hub, type Niche } from '../domain/marketHubs';

interface HomePopularServicesProps {
  onOpen: (entry: Hub | Niche) => void;
  onOpenShop: (category: string) => void;
  demandOrder?: boolean;
}

type ShortcutChip = {
  ru: string;
  en: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  slug: string;
  /** Category inside the services catalogue, when no niche page matches exactly. */
  shop?: string;
};

const SERVICE_CHIPS: ShortcutChip[] = [
  { slug: 'transfers', ru: 'Трансферы', en: 'Transfers', Icon: PlaneLanding },
  { slug: 'car-rental', ru: 'Аренда авто', en: 'Car rental', Icon: Car },
  { slug: 'bike-rental', ru: 'Аренда байков', en: 'Bike rental', Icon: Bike, shop: 'bikes' },
  { slug: 'fast-track', ru: 'Fast Track', en: 'Fast Track', Icon: Zap },
  { slug: 'flowers', ru: 'Цветы', en: 'Flowers', Icon: Flower2 },
  { slug: 'cleaning', ru: 'Уборка', en: 'Cleaning', Icon: Sparkles },
  { slug: 'visas', ru: 'Визы', en: 'Visas', Icon: Stamp },
];

const EXPERIENCE_CHIPS: ShortcutChip[] = [
  { slug: 'events', ru: 'Афиша событий', en: 'Events', Icon: Calendar },
  { slug: 'tours', ru: 'Экскурсии', en: 'Tours', Icon: Map },
  { slug: 'yachts', ru: 'Яхты и катамараны', en: 'Yachts & catamarans', Icon: Sailboat },
  { slug: 'restaurants', ru: 'Рестораны и гастрономия', en: 'Restaurants & dining', Icon: Utensils },
  { slug: 'shows', ru: 'Шоу и билеты', en: 'Shows & tickets', Icon: Ticket },
  { slug: 'wellness', ru: 'Спа, велнес и отдых', en: 'Spa, wellness & leisure', Icon: Sparkles },
];

export const HomePopularServices: React.FC<HomePopularServicesProps> = ({
  onOpen,
  onOpenShop,
  demandOrder = false,
}) => {
  const { t } = useLanguage();

  const handleChip = (chip: ShortcutChip, fallbackHub: Hub) => {
    if (chip.shop) return onOpenShop(chip.shop);
    onOpen(niches.find((n) => n[1] === chip.slug) ?? fallbackHub);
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

  const groups: Array<{
    hub: Hub;
    title: string;
    allLabel: string;
    chips: ShortcutChip[];
  }> = [
    {
      hub: 'experiences',
      title: marketLabel(t, 'experiences'),
      allLabel: t('Все впечатления', 'All experiences'),
      chips: EXPERIENCE_CHIPS,
    },
    {
      hub: 'services',
      title: marketLabel(t, 'services'),
      allLabel: t('Все услуги', 'All services'),
      chips: prioritizePhuketDemand(demandOrder, SERVICE_CHIPS, (chip) => chip.slug),
    },
  ];

  return (
    <section
      data-home-popular-services=""
      aria-label={t('Разделы платформы', 'Platform sections')}
      className="min-w-0 space-y-6"
    >
      <div className="space-y-5">
        {groups.map((group) => (
          <div key={group.hub} className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-section text-ink">{group.title}</h2>
              <button
                type="button"
                onClick={() => onOpen(group.hub)}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:text-brand shrink-0 cursor-pointer"
              >
                <span>{group.allLabel}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              {group.chips.map((chip) => {
                const { Icon } = chip;
                return (
                  <button
                    key={chip.slug}
                    data-shortcut={chip.slug}
                    type="button"
                    onClick={() => handleChip(chip, group.hub)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-field px-4 text-sm font-semibold text-ink transition-colors cursor-pointer whitespace-nowrap hover:border-ocean hover:text-ocean"
                  >
                    <Icon className="size-4 shrink-0 text-ocean" strokeWidth={1.8} aria-hidden="true" />
                    <span>{t(chip.ru, chip.en)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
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
