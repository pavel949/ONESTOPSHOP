import { useLanguage } from '../i18n';
import { responsive } from '../utils/responsiveImage';

// Every tile opens a published guide (src/data/phuketAreas.ts), which links on to homes in that area.
export const HOME_AREA_GUIDES = [
  { guide: 'surin', area: 'Surin', name: ['Сурин', 'Surin'], line: ['Небольшая бухта под пальмами', 'A small bay under the palms'] },
  { guide: 'kata', area: 'Kata', name: ['Ката', 'Kata'], line: ['Длинный пляж для утра с детьми', 'A long beach for a family morning'] },
  { guide: 'oldtown', area: 'Phuket Town', name: ['Старый город', 'Old Town'], line: ['Прогулка на полдня', 'A half-day walk'] },
  { guide: 'rawai', area: 'Rawai', name: ['Раваи', 'Rawai'], line: ['Лодки и рынок морепродуктов', 'Boats and the seafood market'] },
] as const;

export function HomeNeighbourhoods({ allHref }: { allHref: string }) {
  const { t, locale } = useLanguage();
  return (
    <section data-home-neighbourhoods="" aria-labelledby="home-areas" className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="home-areas" className="text-home text-ink">{t('Какой Пхукет ваш?', 'Which Phuket is yours?')}</h2>
        <a href={allHref + '#lifestyle-library'} className="inline-flex min-h-11 items-center text-base font-semibold text-ocean hover:underline">
          {t('Все районы и гиды', 'All areas and guides')}
        </a>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {HOME_AREA_GUIDES.map(({ guide, name, line }) => (
          <a
            key={guide}
            href={'/lifestyle/phuket?' + new URLSearchParams({ lang: locale, read: guide }) + '#lifestyle-library'}
            className="group relative isolate flex h-[250px] flex-col justify-end overflow-hidden rounded-sheet bg-navy-surface p-4 text-white sm:h-[320px] sm:p-5 lg:h-[380px]"
          >
            <img
              {...responsive(`/guides/${guide}.webp`, '(min-width: 1024px) 320px, 50vw')}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
            />
            <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-navy-surface/90 via-navy-surface/25 to-transparent" />
            <strong className="text-panel">{t(name[0], name[1])}</strong>
            <span className="text-sm">{t(line[0], line[1])}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
