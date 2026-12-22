import { niches, type Niche } from '../domain/marketHubs';
import { marketNames } from '../domain/marketCopy';
import { useLanguage } from '../i18n';

import { usePage } from './Storefront';
import { recommendations, type Market } from '../domain/storefront';
export default function MarketAdvice({
  tab,
  open,
  urgent,
  current,
  before = false,
}: {
  tab: string;
  open: (n: Niche) => void;
  urgent: boolean;
  current?: string;
  before?: boolean;
}) {
  const { t } = useLanguage();
  const guide = usePage(
    Object.hasOwn(marketNames, tab) ? (tab as Market) : 'stays',
  );
  if (!Object.hasOwn(marketNames, tab)) return null;
  const targets = recommendations(guide, current);
  const parts = guide.order.filter(
    (k, i) =>
      k !== 'catalog' &&
      i < guide.order.indexOf('catalog') === before &&
      (k === 'tips' ? guide.tips : !urgent && targets.length),
  );
  if (!parts.length) return null;
  return (
    <section className="my-6 border-t border-line pt-5 space-y-4 break-words">
      {parts.map((k) =>
        k === 'tips' ? (
          <div key={k}>
            <h2 className="text-xl font-semibold mb-3">{t(guide.title.ru,guide.title.en)}</h2>
            <div className="grid gap-3 sm:grid-cols-2 text-sm leading-relaxed text-muted">
              <p>{t(guide.first.ru,guide.first.en)}</p>
              <p>{t(guide.second.ru,guide.second.en)}</p>
            </div>
          </div>
        ) : (
          <div key={k} className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold mr-2">
              {t(guide.heading.ru,guide.heading.en)}
            </span>
            {targets.map((id) => {
              const link = niches.find((n) => n[1] === id);
              return (
                link && (
                  <button
                    key={id}
                    type="button"
                    onClick={() => open(link)}
                    className="min-h-11 px-4 rounded-ctl text-brand bg-brand-50 text-sm font-semibold hover:underline"
                  >
                    {t(link[2],link[3])} →
                  </button>
                )
              );
            })}
          </div>
        ),
      )}
    </section>
  );
}
