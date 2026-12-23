import React from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { useLanguage } from '../i18n';

const AREAS = [
  { id: 'laguna', ru: 'Лагуна', en: 'Laguna', query: 'Laguna' },
  { id: 'kamala', ru: 'Камала', en: 'Kamala', query: 'Kamala' },
  { id: 'surin', ru: 'Сурин', en: 'Surin', query: 'Surin' },
  { id: 'bangtao', ru: 'Банг-Тао', en: 'Bangtao', query: 'Bangtao' },
] as const;

interface HomeNeighbourhoodsProps {
  onSelectArea: (area: string) => void;
  onAllAreas: () => void;
}

export const HomeNeighbourhoods: React.FC<HomeNeighbourhoodsProps> = ({
  onSelectArea,
  onAllAreas,
}) => {
  const { t } = useLanguage();

  return (
    <section
      data-home-neighbourhoods=""
      aria-label={t('Выберите район', 'Find your neighbourhood')}
      className="min-w-0 space-y-4"
    >
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-section text-ink">
          {t('Выберите район', 'Find your neighbourhood')}
        </h2>
        <button
          type="button"
          onClick={onAllAreas}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:text-brand shrink-0 cursor-pointer"
        >
          <span>{t('Все комплексы', 'All projects')}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {AREAS.map((area) => (
          <button
            key={area.id}
            type="button"
            onClick={() => onSelectArea(area.query)}
            className="group flex items-center justify-between gap-3 rounded-card border border-line bg-field p-3.5 sm:p-4 text-left transition-colors hover:border-ocean cursor-pointer min-h-11"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ocean-50 text-ocean-ink">
                <MapPin className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink truncate">
                  {t(area.ru, area.en)}
                </span>
                <span className="hidden sm:block text-xs font-medium text-muted">
                  {t('Жильё в районе', 'Homes in this area')}
                </span>
              </span>
            </span>
            <ArrowRight
              className="hidden sm:block size-4 shrink-0 text-ocean transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </section>
  );
};
