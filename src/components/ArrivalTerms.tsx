import { cancellationText } from '../domain/cancellationTerms';
import { destinationDay } from '../domain/destinationClock';
import { useState } from 'react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import type { PropertyComplex, CalendarDateOverride } from '../types';
import {
  rentalSnapshot,
  bookingNotice,
  type StayPolicy,
} from '../domain/residenceTerms';

export function ArrivalTerms({
  property,
  date,
  unitId,
  nightly,
  nights,
}: {
  property: PropertyComplex;
  date: string;
  unitId?: string;
  nightly: boolean;
  nights: number;
}) {
  const { t, locale } = useLanguage();
  const { formatPrice } = useCurrency();
  const terms = rentalSnapshot(property, date, unitId, nights);
  const notice = bookingNotice(
    property.rateCard,
    date,
    unitId,
    property.destinationId,
  );
  const day = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const services = {
    included: t('Включены', 'Included'),
    metered_electricity: t('Электричество по счётчику', 'Metered electricity'),
    metered_all: t('По счётчикам', 'Metered'),
    unspecified: t('Уточните до оплаты', 'Confirm before paying'),
  };
  return (
    <section className="rounded-card bg-mist p-4 text-sm space-y-2 break-words">
      <h3 className="font-semibold">
        {t('Условия аренды', 'Rental conditions')}{date && ' · ' + day(date)}
      </h3>
      {nightly && (
        <p>
          {t('Минимум ночей', 'Minimum nights')} · {terms.minNights}
        </p>
      )}
      <p>
        {t('Отмена', 'Cancellation')} · {cancellationText(terms.cancellation, date, destinationDay(property.destinationId), t, day)}
      </p>
      {terms.cancellationDetails && <p>{terms.cancellationDetails}</p>}
      {notice.days > 0 ? (
        <p>
          {t('Минимальный срок до заезда в днях', 'Minimum notice in days')} ·{' '}
          {notice.days}
        </p>
      ) : (
        notice.cutoff && (
          <p>
            {t('Бронирование на сегодня до', 'Same-day booking before')}{' '}
            {notice.cutoff} {t('по местному времени', 'local time')}
          </p>
        )
      )}
      {date && notice.closed && (
        <p role="alert" className="text-danger">
          {t(
            'Приём заявок на эту дату завершён. Выберите более поздний заезд.',
            'Booking has closed for this date. Choose a later arrival.',
          )}
        </p>
      )}
      <p>
        {t('Коммунальные услуги', 'Utilities')} · {services[terms.utilities]}
      </p>
      {terms.depositUsd > 0 && (
        <p>
          {t('Возвратный залог', 'Refundable deposit')} ·{' '}
          {formatPrice(terms.depositUsd)}
        </p>
      )}
      {terms.common.length > 0 && (
        <details>
          <summary className="cursor-pointer">
            {t('Общие правила объекта', 'Property rules')}
          </summary>
          {terms.common.map((r, i) => (
            <p key={i}>{r}</p>
          ))}
        </details>
      )}
      {terms.unit.length > 0 && (
        <div>
          <b>{t('Правила выбранного жилья', 'Unit rules')}</b>
          {terms.unit.map((r, i) => (
            <p key={i}>{r}</p>
          ))}
        </div>
      )}
      {terms.notes.length > 0 && (
        <div>
          <b>{t('Особые условия на дату заезда', 'Arrival date conditions')}</b>
          {terms.notes.map((r, i) => (
            <p key={i}>{r}</p>
          ))}
        </div>
      )}
    </section>
  );
}

export function ArrivalEditor({
  units,
  rows,
  change,
}: {
  units: { id?: string; name: string }[];
  rows: CalendarDateOverride[];
  change: (rows: CalendarDateOverride[]) => void;
}) {
  const { t } = useLanguage();
  const [startDate, start] = useState(''),
    [endDate, end] = useState(''),
    [unitId, unit] = useState(''),
    [label, note] = useState(''),
    [minimum, min] = useState('1');
  const options = units.map((u, i) => ({
    id: u.id || 'unit_' + i,
    name: u.name || '#' + (i + 1),
  }));
  const invalid =
    !startDate ||
    !endDate ||
    endDate < startDate ||
    !Number.isInteger(+minimum) ||
    +minimum < 1 ||
    +minimum > 180 ||
    (!label.trim() && +minimum === 1) ||
    rows.length >= 30 ||
    (!!unitId && !options.some((u) => u.id === unitId));
  const input = 'block w-full min-w-0 mt-1 rounded-card bg-white border p-3';
  return (
    <details className="p-4 rounded-card border bg-mist text-sm">
      <summary className="cursor-pointer font-semibold">
        {t('Условия по датам заезда', 'Arrival date conditions')} ·{' '}
        {rows.length}
      </summary>
      <p className="my-3">
        {t(
          'Обе даты включены. Для каждого уровня действует последняя подходящая запись. Правила объекта и жилья дополняют друг друга. Для посуточной аренды действует самый большой минимум ночей.',
          'Both dates included. Last match at each level applies. Unit terms supplement property rules. The longest nightly minimum applies.',
        )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          {t('Для кого', 'Applies to')}
          <select
            className={input}
            value={unitId}
            onChange={(e) => unit(e.target.value)}
          >
            <option value="">{t('Весь объект', 'Whole property')}</option>
            {options.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Минимум ночей', 'Minimum nights')}
          <input
            className={input}
            type="number"
            min={1}
            max={180}
            value={minimum}
            onChange={(e) => min(e.target.value)}
          />
        </label>
        <label>
          {t('Заезд с', 'Arrival from')}
          <input
            type="date"
            className={input}
            value={startDate}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          {t('Заезд по', 'Arrival through')}
          <input
            type="date"
            className={input}
            min={startDate}
            value={endDate}
            onChange={(e) => end(e.target.value)}
          />
        </label>
      </div>
      <label>
        {t(
          'Дополнительные условия для гостя',
          'Additional terms for the guest',
        )}
        <textarea
          className={input}
          maxLength={500}
          value={label}
          onChange={(e) => note(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="my-3 rounded-ctl p-3 bg-brand text-white disabled:opacity-40"
        disabled={invalid}
        onClick={() => {
          change([
            ...rows,
            {
              id: crypto.randomUUID(),
              startDate,
              endDate,
              ...(unitId ? { unitId } : {}),
              label: label.trim(),
              minNights: +minimum,
            },
          ]);
          note('');
          min('1');
        }}
      >
        {t('Добавить в черновик', 'Add to draft')}
      </button>
      {rows.map((r) => (
        <div key={r.id} className="border-t py-2 break-words">
          {options.find((o) => o.id === r.unitId)?.name ||
            t('Весь объект', 'Whole property')}{' '}
          · {r.startDate} — {r.endDate} · {t('Ночей от', 'Min nights')}{' '}
          {r.minNights} · {r.label}
          <button
            type="button"
            className="text-danger min-h-11 px-3"
            onClick={() => change(rows.filter((v) => v.id !== r.id))}
          >
            {t('Удалить', 'Remove')}
          </button>
        </div>
      ))}
    </details>
  );
}

export function StayPolicyEditor({
  units,
  rows,
  change,
}: {
  units: { id?: string; name: string }[];
  rows: StayPolicy[];
  change: (next: StayPolicy[]) => void;
}) {
  const { t } = useLanguage();
  const [scope, setScope] = useState('');
  const options = units.map((unit, i) => ({
    id: unit.id || 'unit_' + i,
    name: unit.name || '#' + (i + 1),
  }));
  const unitId = options.find((o) => o.id === scope)?.id;
  const row = rows.find((r) => r.unitId === unitId) ?? {};
  const rest = rows.filter((r) => r.unitId !== unitId);
  const update = (patch: StayPolicy) => {
    const next = { ...row, ...patch, ...(unitId ? { unitId } : {}) };
    const clean = Object.fromEntries(
      Object.entries(next).filter(([, v]) => v !== undefined && v !== ''),
    );
    change(
      Object.keys(clean).some((key) => key !== 'unitId')
        ? [...rest, clean]
        : rest,
    );
  };
  const input = 'block w-full min-w-0 mt-1 rounded-card bg-white border p-3';
  return (
    <details className="bg-mist border rounded-card p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t('Сроки бронирования и отмена', 'Booking deadlines and cancellation')}
      </summary>
      <div className="mt-3 space-y-3">
        <label className="block">
          {t('К чему применить', 'Apply to')}
          <select
            className={input}
            value={unitId ?? ''}
            onChange={(e) => setScope(e.target.value)}
          >
            <option value="">{t('Весь объект', 'Whole property')}</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <p>
          {t(
            'Пустые поля наследуют общие настройки. Сроки считаются по местному времени объекта.',
            'Blank fields inherit defaults. Deadlines use local property time.',
          )}
        </p>
        <label className="block">
          {t(
            'За сколько дней до заезда принимать заявки',
            'Minimum days before arrival',
          )}
          <select
            className={input}
            value={row.noticeDays ?? ''}
            onChange={(e) =>
              update({
                noticeDays: e.target.value === '' ? undefined : +e.target.value,
                cutoff: undefined,
              })
            }
          >
            <option value="">{t('По умолчанию', 'Default')}</option>
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i} value={i}>
                {i || t('В день заезда', 'Same day')}
              </option>
            ))}
          </select>
        </label>
        {row.noticeDays === 0 && (
          <label className="block">
            {t(
              'Заявки на сегодня принимаем до',
              'Same-day requests accepted before',
            )}
            <input
              type="time"
              className={input}
              value={row.cutoff ?? ''}
              onChange={(e) => update({ cutoff: e.target.value })}
            />
          </label>
        )}
        {(['short', 'long'] as const).map((period) => {
          const key =
            period === 'short' ? 'shortCancellation' : 'longCancellation';
          const text = period === 'short' ? 'shortTerms' : 'longTerms';
          return (
            <div className="border-t pt-3" key={key}>
              <label>
                {period === 'short'
                  ? t('Отмена до 28 ночей', 'Cancellation under 28 nights')
                  : t('Отмена от 28 ночей', 'Cancellation from 28 nights')}
                <select
                  className={input}
                  value={row[key] ?? ''}
                  onChange={(e) =>
                    update({ [key]: e.target.value, [text]: '' })
                  }
                >
                  <option value="">{t('По умолчанию', 'Default')}</option>
                  <option value="flexible">{t('Гибкая', 'Flexible')}</option>
                  <option value="moderate">{t('Умеренная', 'Moderate')}</option>
                  <option value="strict">{t('Строгая', 'Strict')}</option>
                  <option value="non_refundable">
                    {t('Без возврата', 'Non-refundable')}
                  </option>
                </select>
              </label>
              {row[key] && (
                <label>
                  {t(
                    'Срок отмены и сумма возврата для гостя',
                    'Cancellation deadline and refund for guest',
                  )}
                  <textarea
                    className={input}
                    maxLength={400}
                    value={row[text] ?? ''}
                    onChange={(e) => update({ [text]: e.target.value })}
                  />
                </label>
              )}
            </div>
          );
        })}
        <p>
          {t(
            'Условия увидит гость. Возвраты оформляются вручную.',
            'Guests see these terms. Refunds are handled manually.',
          )}
        </p>
        <button
          type="button"
          className="underline text-brand min-h-11"
          onClick={() => change(rest)}
        >
          {t('Восстановить общие настройки', 'Restore defaults')}
        </button>
      </div>
    </details>
  );
}
