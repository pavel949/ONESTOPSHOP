import { ArrowRight, MapPin } from 'lucide-react';
import { areaLabel } from '../domain/areaNames';
import { useLanguage } from '../i18n';

// Every tile opens a published guide (src/data/phuketAreas.ts), which links on to homes in that area.
export const HOME_AREA_GUIDES = [
  { guide: 'bang', area: 'Bangtao' },
  { guide: 'kamala', area: 'Kamala' },
  { guide: 'surin', area: 'Surin' },
  { guide: 'nai', area: 'Nai Yang' },
] as const;

export function HomeNeighbourhoods({ allHref }: { allHref: string }) {
  const { t, locale } = useLanguage();
  return (
    <section
      data-home-neighbourhoods=""
      aria-label={t('Выберите район', 'Find your neighbourhood')}
      className="min-w-0 space-y-4"
    >
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-section text-ink">{t('Выберите район', 'Find your neighbourhood')}</h2>
        <a
          href={allHref}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:text-brand shrink-0"
        >
          <span>{t('Все комплексы', 'All projects')}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {HOME_AREA_GUIDES.map(({ guide, area }) => (
          <a
            key={guide}
            href={'/lifestyle/phuket?' + new URLSearchParams({ lang: locale, read: guide }) + '#lifestyle-library'}
            className="group flex items-center justify-between gap-3 rounded-card border border-line bg-field p-3.5 sm:p-4 text-left transition-colors hover:border-ocean min-h-11"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ocean-50 text-ocean-ink">
                <MapPin className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink truncate">{areaLabel(area, t)}</span>
                <span className="hidden sm:block text-xs font-medium text-muted">{t('Обзор района', 'Area guide')}</span>
              </span>
            </span>
            <ArrowRight
              className="hidden sm:block size-4 shrink-0 text-ocean transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
        ))}
      </div>
    </section>
  );
}
