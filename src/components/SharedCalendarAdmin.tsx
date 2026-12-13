import React, { useState } from 'react';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';

const options = {
  unit: ['properties', 'stays'],
  yacht: ['charters'],
  vehicle: ['charters', 'mobility'],
  slot: ['serviceProviders', 'catalogOfferings'],
};
type Kind = keyof typeof options;
const member = (kind: Kind) => ({
  source: options[kind][0],
  listingId: '',
  target: '',
});
export function SharedCalendarAdmin() {
  const { t } = useLanguage();
  const [kind, setKind] = useState<Kind>('unit');
  const [rows, setRows] = useState([member(kind), member(kind)]);
  const [asset, setAsset] = useState('');
  const [project, setProject] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const names = {
    unit: t('Квартира', 'Apartment'),
    yacht: t('Яхта', 'Yacht'),
    vehicle: t('Транспорт', 'Vehicle'),
    slot: t('Ресурс с почасовой записью', 'Hourly resource'),
  };
  const labels: Record<string, string> = {
    properties: t('Комплекс', 'Project'),
    stays: t('Отдельное жильё', 'Stay'),
    charters: t('Автомобили и яхты', 'Fleet'),
    mobility: t('Аренда транспорта', 'Vehicle rental'),
    serviceProviders: t('Услуга', 'Service'),
    catalogOfferings: t('Каталог', 'Catalog'),
  };
  const common = {
    required: true,
    pattern: '[A-Za-z0-9_\\-]{1,128}',
    maxLength: 128,
    className: 'block min-h-11 w-full border rounded-lg p-2',
  };
  async function lookup() {
    if (busy) return;
    setBusy(true);
    setConfirmed(false);
    setNotice('');
    try {
      const result = await fetch('/api/ledger/direct/calendar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(await authHeaders()),
        },
        body: JSON.stringify({
          action: 'lookup',
          kind,
          assetId: asset,
          ...(kind === 'unit' ? { propertyId: project } : {}),
        }),
      });
      if (!result.ok) throw Error();
      const { members } = await result.json();
      if (!members.length)
        return setNotice(t('Для этого объекта ещё нет общего календаря.', 'No saved links'));
      setRows(
        members.map(
          (m: {
            source: string;
            listingId: string;
            unitId?: string;
            resourceId?: string;
          }) => ({
            source: m.source,
            listingId: m.listingId,
            target: m.unitId ?? m.resourceId ?? '',
          }),
        ),
      );
      setNotice(
        t('Предложения из общего календаря загружены.', 'Linked offers loaded'),
      );
    } catch {
      setNotice(
        t(
          'Не удалось загрузить предложения. Проверьте ID объекта и права доступа.',
          'Could not load links. Check IDs and permissions.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmed || busy) return;
    setBusy(true);
    setNotice('');
    const members = rows.map(({ source, listingId, target }) => ({
      source,
      listingId,
      ...(source === 'properties'
        ? { unitId: target }
        : kind === 'slot'
          ? { resourceId: target }
          : {}),
    }));
    try {
      const result = await fetch('/api/ledger/direct/calendar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(await authHeaders()),
        },
        body: JSON.stringify({
          kind,
          assetId: asset,
          ...(kind === 'unit' ? { propertyId: project } : {}),
          members,
        }),
      });
      if (!result.ok || (await result.json()).count !== rows.length)
        throw Error();
      setNotice(
        t(
          'Календарь сохранён. Чтобы добавить посредника, загрузите сохранённые предложения, добавьте новое и сохраните весь список.',
          'Linked. To add an agent, submit the complete list again.',
        ),
      );
    } catch {
      setNotice(
        t(
          'Не удалось подтвердить изменения. Проверьте права доступа, ID, настройки оплаты и прежние связи. Для квартиры проверьте, подтверждена ли сдача комплекса. Для почасовой записи сверьте вместимость.',
          'Not confirmed. Check permissions, IDs, handover, capacity, payment policy and existing bindings.',
        ),
      );
    } finally {
      setBusy(false);
      setConfirmed(false);
    }
  }
  return (
    <details className="bg-white border rounded-xl p-4 mb-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t('Общий календарь посредников', 'Shared agent calendar')}
      </summary>
      <form onSubmit={save} className="pt-3">
        <fieldset
          disabled={busy}
          className="space-y-3 min-w-0"
          onChange={() => {
            setNotice('');
            setConfirmed(false);
          }}
        >
          <p>
            {t(
              'Для каждого предложения аренды выберите «Только поставщик». У каждого посредника выбранный тип размещения должен соответствовать одной квартире. Для почасовой записи укажите одинаковую вместимость во всех расписаниях.',
              'Set payment to supplier for every direct rental. Each unit type must represent one apartment. Hourly resources require equal capacity.',
            )}
          </p>
          <label className="block">
            {t('Объект', 'Asset')}
            <select
              {...common}
              value={kind}
              onChange={(e) => {
                const k = e.target.value as Kind;
                setKind(k);
                setRows([member(k), member(k)]);
                setAsset('');
                setProject('');
              }}
            >
              {(Object.keys(options) as Kind[]).map((k) => (
                <option key={k} value={k}>
                  {names[k]}
                </option>
              ))}
            </select>
          </label>
          {kind === 'unit' && (
            <label className="block">
              {t('ID комплекса в реестре', 'Registry project ID')}
              <input
                {...common}
                value={project}
                onChange={(e) => setProject(e.target.value)}
              />
            </label>
          )}
          <label className="block">
            {kind === 'unit'
              ? t('ID квартиры в реестре', 'Physical unit ID')
              : t('Постоянный ID объекта', 'Stable shared asset ID')}
            <input
              {...common}
              value={asset}
              onChange={(e) => setAsset(e.target.value)}
            />
          </label>
          <button
            className="text-teal-800 min-h-11"
            disabled={!asset || (kind === 'unit' && !project)}
            type="button"
            onClick={lookup}
          >
            {t(
              'Загрузить предложения из календаря',
              'Load rows from saved calendar',
            )}
          </button>
          {rows.map((r, i) => {
            const update = (value: typeof r) =>
              setRows(rows.map((v, n) => (n === i ? value : v)));
            return (
              <fieldset
                key={i}
                className="grid sm:grid-cols-3 gap-2 border rounded-xl p-3 min-w-0"
              >
                <legend>
                  {t('Предложение', 'Offer')} {i + 1}
                </legend>
                <label>
                  {t('Источник', 'Source')}
                  <select
                    {...common}
                    value={r.source}
                    onChange={(e) =>
                      update({ ...member(kind), source: e.target.value })
                    }
                  >
                    {options[kind].map((o) => (
                      <option value={o} key={o}>
                        {labels[o]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {r.source === 'properties'
                    ? t('ID проекта', 'Project ID')
                    : t('ID предложения', 'Listing ID')}
                  <input
                    {...common}
                    value={r.listingId}
                    onChange={(e) =>
                      update({ ...r, listingId: e.target.value })
                    }
                  />
                </label>
                {(kind === 'slot' || r.source === 'properties') && (
                  <label>
                    {kind === 'slot'
                      ? t('ID ресурса в расписании', 'Schedule resource ID')
                      : t('ID типа размещения', 'Unit type ID')}
                    <input
                      {...common}
                      value={r.target}
                      onChange={(e) => update({ ...r, target: e.target.value })}
                    />
                  </label>
                )}
                {rows.length > 2 && (
                  <button
                    type="button"
                    className="min-h-11"
                    onClick={() => setRows(rows.filter((_, n) => n !== i))}
                  >
                    {t('Убрать строку', 'Remove row')}
                  </button>
                )}
              </fieldset>
            );
          })}
          {rows.length < 12 && (
            <button
              className="min-h-11 text-teal-800"
              type="button"
              onClick={() => setRows([...rows, member(kind)])}
            >
              {t('+ Добавить предложение', '+ Add offer')}
            </button>
          )}
        </fieldset>
        <label className="block py-3">
          <input
            type="checkbox"
            disabled={busy}
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />{' '}
          {t(
            'Подтверждаю, что все предложения относятся к одному объекту и действующие брони проверены. Связь постоянная. Брони не переносятся и не отменяются автоматически.',
            'I checked the asset and existing bookings. This link is permanent. No reservations will be moved or cancelled.',
          )}
        </label>
        <button
          disabled={busy || !confirmed}
          className="min-h-11 bg-teal-900 text-white px-4 rounded-xl disabled:opacity-50"
        >
          {t('Объединить календари', 'Link calendars')}
        </button>
        <p role="status">{notice}</p>
      </form>
    </details>
  );
}
