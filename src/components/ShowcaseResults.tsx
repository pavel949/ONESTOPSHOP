import React from 'react';
import { ArrowRight } from 'lucide-react';
import { marketNames } from '../domain/marketCopy';
import { useLanguage } from '../i18n';
import type { ShowcaseGroup, showcaseSearch } from '../utils/showcaseSearch';

const names: Record<ShowcaseGroup, [string, string]> = {
  life: [marketNames.situations.ru, marketNames.situations.en],
  stays: ['Виллы и комплексы', 'Villas and residences'],
  dining: ['Рестораны и гастрономия', 'Restaurants & dining'],
  trips: [marketNames.experiences.ru, marketNames.experiences.en],
  services: [marketNames.services.ru, marketNames.services.en],
  flowers: ['Цветы', 'Flowers'],
};

/** Cards of the site that match the home search, grouped like the menu. */
export function ShowcaseResults({ groups }: { groups: ReturnType<typeof showcaseSearch> }) {
  const { t } = useLanguage();
  if (!groups.length) return null;
  return (
    <div data-showcase-results="" className="mt-2 grid gap-3 rounded-card border border-line bg-white p-3 md:grid-cols-2">
      {groups.map(({ group, hits, total }) => (
        <section key={group} data-showcase-group={group} className="min-w-0">
          <h2 className="font-semibold">{t(...names[group])} <span className="text-sm font-normal text-muted tabular-nums">{total}</span></h2>
          {hits.map((hit) => (
            <a key={hit.id} href={hit.href} className="flex min-h-12 items-center gap-3 border-b border-line py-2 last:border-0 hover:bg-mist">
              {hit.image && <img src={hit.image} alt="" loading="lazy" className="size-12 shrink-0 rounded-ctl bg-mist object-cover" />}
              <span className="min-w-0 flex-1 text-sm font-semibold">
                {hit.title}
                {hit.subtitle && <span className="block font-normal text-muted">{hit.subtitle}</span>}
              </span>
              <ArrowRight className="size-4 shrink-0 text-brand" aria-hidden="true" />
            </a>
          ))}
        </section>
      ))}
    </div>
  );
}
