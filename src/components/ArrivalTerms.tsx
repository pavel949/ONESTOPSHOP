import { useState } from 'react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import type { PropertyComplex, CalendarDateOverride } from '../types';
import { rentalSnapshot } from '../domain/residenceTerms';

export function ArrivalTerms({
  property,
  date,
  unitId,
  nightly,
}: {
  property: PropertyComplex;
  date: string;
  unitId?: string;
  nightly: boolean;
}) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const terms = rentalSnapshot(property, date, unitId);
  const cancellation = {
    flexible: t('Гибкая', 'Flexible'),
    moderate: t('Умеренная', 'Moderate'),
    strict: t('Строгая', 'Strict'),
    non_refundable: t('Без возврата', 'Non-refundable'),
    unspecified: t('Уточните до оплаты', 'Confirm before paying'),
  };
  const services = {
    included: t('Включены', 'Included'),
    metered_electricity: t('Электричество по счётчику', 'Metered electricity'),
    metered_all: t('По счётчикам', 'Metered'),
    unspecified: t('Уточните до оплаты', 'Confirm before paying'),
  };
  return (
    <section className="rounded-xl bg-stone-50 p-4 text-sm space-y-2 break-words">
      <h3 className="font-semibold">
        {t('Условия аренды', 'Rental conditions')} · {date}
      </h3>
      {nightly && (
        <p>
          {t('Минимум ночей', 'Minimum nights')} · {terms.minNights}
        </p>
      )}
      <p>
        {t('Отмена', 'Cancellation')} · {cancellation[terms.cancellation]}
      </p>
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
  const input = 'block w-full min-w-0 mt-1 rounded-xl bg-white border p-3';
  return (
    <details className="p-4 rounded-xl border bg-stone-50 text-sm">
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
        className="my-3 rounded-xl p-3 bg-teal-900 text-white disabled:opacity-40"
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
            className="text-red-800 min-h-11 px-3"
            onClick={() => change(rows.filter((v) => v.id !== r.id))}
          >
            {t('Удалить', 'Remove')}
          </button>
        </div>
      ))}
    </details>
  );
}
