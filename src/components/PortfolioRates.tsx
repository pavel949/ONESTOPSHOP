import { askConfirm } from './ConfirmDialog';
import { useState } from 'react';
import type { PropertyComplex } from '../types';
import { db } from '../firebase';
import { destinationDay } from '../domain/destinationClock';
import { validRate } from '../domain/hostRates';
import { addDaysToIso, diffDaysIso } from '../utils/pricingCalendar';
import { savePortfolioRate } from '../services/portfolioRates';
import { useLanguage } from '../i18n';

export default function PortfolioRates({
  properties,
  refresh,
}: {
  properties: PropertyComplex[];
  refresh: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const list = properties.filter((p) => p.dealModes?.includes('rent_short'));
  const destination = list[0]?.destinationId;
  const today = destinationDay(destination);
  const [selection, setSelection] = useState(new Map<string, string[]>());
  const [start, setStart] = useState(today);
  const [checkout, setCheckout] = useState(addDaysToIso(today, 1));
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'THB'>('THB');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  if (!list.length) return null;
  const targets = list
    .filter((p) => selection.has(p.id))
    .map((p) => ({
      id: p.id,
      units: selection.get(p.id)!,
      prior: p.rateCard?.dateOverrides ?? [],
    }));
  const days = diffDaysIso(start, checkout),
    amount = Number(price.replace(',', '.'));
  const valid =
    targets.length > 0 &&
    targets.length === selection.size &&
    targets.length <= 10 &&
    validRate(amount, currency) &&
    start >= today &&
    checkout > start &&
    days <= 366;
  const input = 'mt-1 w-full min-w-0 rounded-ctl border p-2 bg-white';
  async function apply() {
    if (
      !valid ||
      saving ||
      !(await askConfirm(
        t(
          'Изменить тарифы сразу во всех выбранных объектах?',
          'Update all selected properties now?',
        ) +
          ' ' +
          targets.length +
          ' · ' +
          start +
          ' → ' +
          checkout +
          ' · ' +
          amount +
          ' ' +
          currency,
      ))
    )
      return;
    setSaving(true);
    try {
      await savePortfolioRate(db, {
        destination,
        start,
        checkout,
        targets,
        amount,
        currency,
      });
      setSelection(new Map());
      setMessage(t('Тарифы сохранены.', 'Rates saved.'));
      try {
        await refresh();
      } catch {
        setMessage(
          t(
            'Тарифы сохранены. Обновите страницу.',
            'Saved. Reload to see the rates.',
          ),
        );
      }
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setMessage(
        code === 'limit'
          ? t(
              'У одного из объектов будет больше 365 правил. Изменения не сохранены.',
              'A property would exceed 365 rules. No changes saved.',
            )
          : code === 'stale'
            ? t(
                'Данные изменились. Обновите страницу и выберите объекты заново.',
                'Data changed. Refresh before retrying.',
              )
            : t(
                'Не удалось подтвердить сохранение. Проверьте доступ и обновите страницу.',
                'Save not confirmed. Check access and refresh.',
              ),
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="rounded-card border border-line p-3 text-sm">
      <summary className="cursor-pointer py-2 font-semibold text-brand">
        {t(
          'Изменить тарифы нескольких объектов',
          'Update rates across properties',
        )}
      </summary>
      <fieldset
        disabled={saving}
        className="min-w-0 space-y-3"
        onChange={() => setMessage('')}
      >
        <p>
          {t(
            'Выберите до 10 объектов. Для отдельных квартир и категорий номеров отметьте их под названием объекта. Если ничего не отмечено, изменится общий тариф. Индивидуальные цены имеют приоритет.',
            'Select up to 10 properties. Check units or room categories under each property or leave them unchecked to edit its general rate. Unit prices take priority.',
          )}
        </p>
        <div className="max-h-72 overflow-auto divide-y">
          {list.map((p) => (
            <div key={p.id}>
              <label className="flex gap-2 py-3">
                <input
                  type="checkbox"
                  checked={selection.has(p.id)}
                  onChange={(e) => {
                    const next = new Map(selection);
                    if (e.target.checked) next.set(p.id, []);
                    else next.delete(p.id);
                    setSelection(next);
                  }}
                />
                {p.title} · {p.propertyCode || p.id}
              </label>
              {selection.has(p.id) &&
                p.unitSummaries
                  ?.filter((u) => u.pricePerNight > 0)
                  .map((u) => (
                    <label className="ml-5 flex gap-2 py-2" key={u.unitId}>
                      <input
                        type="checkbox"
                        checked={
                          selection.get(p.id)?.includes(u.unitId) ?? false
                        }
                        onChange={(e) => {
                          const ids = selection.get(p.id) ?? [];
                          setSelection(
                            new Map(selection).set(
                              p.id,
                              e.target.checked
                                ? [...ids, u.unitId]
                                : ids.filter((id) => id !== u.unitId),
                            ),
                          );
                        }}
                      />
                      {[u.name, u.unitCode].filter(Boolean).join(' · ')}
                    </label>
                  ))}
            </div>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-4 [&_label]:min-w-0">
          <label>
            {t('Первая ночь', 'First night')}
            <input
              className={input}
              type="date"
              min={today}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            {t('Выезд (не включён)', 'Checkout (excluded)')}
            <input
              className={input}
              type="date"
              min={addDaysToIso(start, 1)}
              value={checkout}
              onChange={(e) => setCheckout(e.target.value)}
            />
          </label>
          <label>
            {t('Валюта', 'Currency')}
            <select
              className={input}
              value={currency}
              onChange={(e) => {
                setPrice('');
                setCurrency(e.target.value as 'THB' | 'USD');
              }}
            >
              <option>THB</option>
              <option>USD</option>
            </select>
          </label>
          <label>
            {t('Цена за ночь', 'Nightly rate')}
            <input
              className={input}
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
        </div>
        <p>
          {t(
            'До 366 ночей. Новая цена заменяет прежнее правило для выбранных дат на этом уровне. Закрытые даты и существующие брони сохранятся.',
            'Up to 366 nights. Replaces existing pricing at the selected scope and dates. Closures and existing bookings remain unchanged.',
          )}
        </p>
        <button
          className="rounded-ctl bg-brand p-3 text-white disabled:opacity-50"
          type="button"
          disabled={!valid}
          onClick={apply}
        >
          {t('Сохранить тарифы', 'Save rates')} · {targets.length}
        </button>
      </fieldset>
      <p role="status">{message}</p>
    </details>
  );
}
