import { areaLabel } from '../domain/areaNames';
import { editionDay, isUpcomingEvent, readableDate } from '../domain/edition';
import { lifestyleArticleUrl } from '../domain/lifestyle';
import { useLanguage } from '../i18n';
import { usePublishedArticles } from './LifestyleSuggestions';

/** Confirmed events only. With an empty calendar the section is absent, not a promise. */
export function HomeToday({ all }: { all: () => void }) {
  const { t, lang } = useLanguage();
  const { articles } = usePublishedArticles('phuket', 120);
  const day = editionDay('phuket');
  const events = articles
    .filter((a) => isUpcomingEvent(a, day, 'phuket'))
    .sort((a, b) => a.event!.startsAt.localeCompare(b.event!.startsAt))
    .slice(0, 3);
  if (!events.length) return null;
  return (
    <section data-home-today aria-labelledby="home-today" className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="home-today" className="text-home text-ink">{t('Скоро на острове', 'Coming up on the island')}</h2>
        <button type="button" onClick={all} className="min-h-11 text-base font-semibold text-ocean hover:underline cursor-pointer">
          {t('Вся афиша', 'All events')}
        </button>
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {events.map((a) => (
          <li key={a.id}>
            <a href={lifestyleArticleUrl(a)} className="group flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <span className="text-sm text-muted tabular-nums sm:w-56 sm:shrink-0">{readableDate(a.event!.startsAt, lang, 'phuket')}</span>
              <span className="text-panel text-ink group-hover:underline sm:flex-1">{a.title}</span>
              {a.area && <span className="text-sm text-muted">{areaLabel(a.area, t)}</span>}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
