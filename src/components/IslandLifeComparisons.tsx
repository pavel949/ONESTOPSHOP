import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../i18n';
import { homes } from '../data/bangHomes';
import { phuketAreas } from '../data/phuketAreas';
import { responsive } from '../utils/responsiveImage';
import { CardImage } from './CardImage';

// Text and photos come from our own area guides, so this block cannot drift from them.
// The Bangtao guide only has a narrow banner strip, so its card shows a residence there.
const photos: Record<string, string> = { bang: homes.find((home) => home.area === 'Bangtao')!.images[0] };
const picks = ['bang', 'surin', 'rawai', 'nai'].map((id) => phuketAreas.find((area) => area.id === id)!);

export function IslandLifeComparisons() {
  const { t, locale } = useLanguage();
  const guides = '/lifestyle/phuket?lang=' + locale;
  return (
    <section className="space-y-4" aria-label={t('Где поселиться', 'Where to base yourself')}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-section text-ink">{t('Где поселиться', 'Where to base yourself')}</h2>
        <a
          href={guides + '#lifestyle-library'}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:text-brand"
        >
          {t('Все гиды', 'Browse all guides')}
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {picks.map((area) => (
          <article key={area.id} className="flex flex-col overflow-hidden rounded-card border border-line bg-field shadow-card">
            <CardImage {...responsive(photos[area.id] ?? '/guides/' + area.id + '.webp', '(min-width: 1280px) 290px, (min-width: 640px) 50vw, 100vw')} alt="" />
            <div className="flex grow flex-col gap-2 p-4">
              <h3 className="text-card text-ink">{t(...area.title)}</h3>
              <p className="line-clamp-4 text-sm text-muted">{t(...area.intro)}</p>
              <div className="mt-auto flex flex-wrap gap-x-4 border-t border-line-soft pt-1 text-sm font-semibold text-ocean">
                <a className="inline-flex min-h-11 items-center hover:text-brand" href={guides + '&read=' + area.id + '#lifestyle-library'}>
                  {t('Гид по району', 'Area guide')}
                </a>
                <a
                  className="inline-flex min-h-11 items-center hover:text-brand"
                  href={'/?' + new URLSearchParams({ tab: 'stays', dest: 'phuket', lang: locale, stayAreas: JSON.stringify([area.area]) })}
                >
                  {t('Жильё в районе', 'Homes in this area')}
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
