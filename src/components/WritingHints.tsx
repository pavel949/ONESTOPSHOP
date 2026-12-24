import type { Limit, Writer } from '../domain/writingHints';

const russian: Writer = (ru) => ru;

/** Characters used against the room the layout has. */
export function Counter({ text, limit, t = russian }: { text: string; limit: Limit; t?: Writer }) {
  const n = text.trim().length;
  const tone = n > limit.max ? 'font-semibold text-danger' : n > limit.good ? 'text-ochre' : 'text-muted';
  return (
    <p data-counter className={'mt-1 text-sm font-normal ' + tone}>
      {n > limit.max
        ? t('Не помещается. Сократите знаков на ', 'Too long. Characters to cut: ') + (n - limit.max)
        : n > limit.good
          ? n + ' · ' + t('лучше до ', 'better under ') + limit.good
          : n + ' / ' + limit.good}
    </p>
  );
}

/** What stops publishing comes first, advice second. */
export function Hints({ stops = [], tips, t = russian }: { stops?: string[]; tips: string[]; t?: Writer }) {
  if (!stops.length && !tips.length) return null;
  return (
    <section aria-label={t('Подсказки', 'Hints')} className="space-y-3 rounded-card border border-line bg-white p-4 text-sm">
      {[[t('Исправьте до публикации', 'Fix before publishing'), stops], [t('Можно улучшить', 'Could be better'), tips]].map(([title, items]) =>
        items.length > 0 && (
          <div key={title as string}>
            <h4 className={'font-semibold ' + (items === stops ? 'text-danger' : 'text-ink')}>{title}</h4>
            <ul className="mt-1 list-disc space-y-1 pl-5">{[...new Set(items as string[])].map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ))}
    </section>
  );
}
