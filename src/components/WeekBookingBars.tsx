import { useState } from 'react';
import type { BookingRecord } from '../types';
import { useLanguage } from '../i18n';
import { weekSegments } from '../domain/bookingBars';

export default function WeekBookingBars({
  cells,
  occupied,
  units,
}: {
  cells: (string | null)[];
  occupied: Map<string, BookingRecord[]>;
  units?: Array<{ id: string; label: string }>;
}) {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string>();
  const bars = weekSegments(cells, occupied);
  if (!bars.length) return null;
  const hidden = bars.filter((b) => b.lane >= 3).length;
  const labels = {
    pending: t('Запрос', 'Request'),
    active: t('Бронь', 'Booked'),
    escrow: t('В резерве', 'Escrow'),
    completed: t('Завершено', 'Completed'),
    cancelled: t('Отменено', 'Cancelled'),
  };
  const format = (iso: string) => iso.split('-').reverse().join('.');
  const visible = expanded ? bars : bars.filter((b) => b.lane < 3);
  const current = visible.find((b) => b.booking.id === selected);
  function details({ booking, start, end }: (typeof bars)[number]) {
    const unit = units?.find((u) => u.id === booking.unitId)?.label;
    return [
      labels[booking.status],
      unit,
      booking.clientName,
      format(start) + ' → ' + format(end),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return (
    <div
      className="col-span-full grid grid-cols-7 gap-1 min-w-0"
      role="group"
      aria-label={t('Брони за неделю', 'Weekly stays')}
    >
      {visible.map((bar) => {
        const { booking, first, last, lane, fromPrevious, toNext } = bar;
        const pending = booking.status === 'pending';
        return (
          <button
            type="button"
            key={booking.id}
            aria-label={details(bar)}
            aria-pressed={selected === booking.id}
            title={details(bar)}
            onClick={() =>
              setSelected(selected === booking.id ? undefined : booking.id)
            }
            style={{
              gridColumn: first + 1 + ' / ' + (last + 2),
              gridRow: lane + 1,
            }}
            className={
              'min-w-0 flex items-center justify-center gap-0.5 px-1 h-9 text-xs font-semibold border focus-visible:outline-2 aria-pressed:ring-2 aria-pressed:ring-brand ' +
              (pending
                ? 'border-dashed border-amber-700 bg-amber-50 text-amber-950'
                : 'bg-brand text-white border-brand') +
              (fromPrevious ? '' : ' rounded-l-full') +
              (toNext ? '' : ' rounded-r-full')
            }
          >
            {fromPrevious && <span aria-hidden>‹</span>}
            <span className="truncate">
              {first === last
                ? pending
                  ? '?'
                  : '✓'
                : labels[booking.status] +
                  (booking.clientName ? ' · ' + booking.clientName : '')}
            </span>
            {toNext && <span aria-hidden>›</span>}
          </button>
        );
      })}
      {current && (
        <p
          className="col-span-full text-xs p-2 rounded-xl bg-white text-ink break-words"
          aria-live="polite"
        >
          {details(current)}
        </p>
      )}
      {hidden > 0 && (
        <button
          type="button"
          className="col-span-full text-brand font-medium text-xs py-2"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
            setSelected(undefined);
          }}
        >
          {expanded
            ? t('Свернуть', 'Collapse')
            : t('Ещё бронирований', 'More reservations') + ' · ' + hidden}
        </button>
      )}
    </div>
  );
}
