import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Home } from 'lucide-react';
import type { PhysicalUnit, ProjectBuilding, ProjectPhase, PropertyComplex, SaleOffer, RentOffer, Tenure } from '../types';
import { buildListingBody, type ListingError, type UnitListingInput } from '../domain/unitListing';
import { foreignTenureOptions } from '../domain/realEstate';
import {
  fetchAllListings,
  fetchApprovedListings,
  fetchMyListings,
  moderateListing,
  removeListing,
  saveUnitListing,
  ListingIdentityConflict,
  type UnitListing,
} from '../services/unitListings';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

const inputCls = 'w-full rounded-lg border border-[#14171A]/[0.15] bg-white px-3 py-2 text-sm text-[#14171A]';
const PAGE = 30;

type Row = { unit: PhysicalUnit; badge?: string };

export default function ProjectListingsPanel({
  project,
  phases,
  buildings,
  physicalUnits,
  phaseFilter,
  buildingFilter,
  uid,
  isOperator,
  isAuthenticated,
  onRequireAuth,
}: {
  project: PropertyComplex;
  phases: ProjectPhase[];
  buildings: ProjectBuilding[];
  physicalUnits: PhysicalUnit[];
  phaseFilter: string;
  buildingFilter: string;
  uid?: string;
  isOperator: boolean;
  isAuthenticated: boolean;
  onRequireAuth?: () => void;
}) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [approved, setApproved] = useState<UnitListing[]>([]);
  const [mine, setMine] = useState<UnitListing[]>([]);
  const [all, setAll] = useState<UnitListing[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removal, setRemoval] = useState<UnitListing | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState(false);
  const deleteLock = React.useRef(false);
  const myListings = isAuthenticated && uid
    ? mine.filter(row => row.propertyId === project.id && row.ownerId === uid)
    : [];

  const selectRemoval = (row: UnitListing | null) => {
    setRemoval(row);
    setConfirmation('');
    setDeleteError(false);
  };

  const canRemove = (row: UnitListing) => !busy && row === removal && myListings.includes(row) &&
    !!row.unitCode.trim() && confirmation.trim() === row.unitCode.trim();

  const confirmRemoval = async (row: UnitListing) => {
    if (!canRemove(row) || deleteLock.current) return;
    deleteLock.current = true;
    setBusy(true);
    setDeleteError(false);
    try {
      await removeListing(row.propertyId, row.id);
      const retain = (item: UnitListing) => item.propertyId !== row.propertyId || item.id !== row.id;
      setMine(list => list.filter(retain));
      setApproved(list => list.filter(retain));
      setAll(list => list.filter(retain));
      selectRemoval(null);
    } catch {
      setConfirmation('');
      setDeleteError(true);
    } finally {
      setBusy(false);
      deleteLock.current = false;
    }
  };

  const [f, setF] = useState({
    unitCode: '', floor: '', buildingId: '', bedrooms: '1', bathrooms: '1', areaSqm: '', viewType: '',
    salePrice: '', tenure: 'leasehold_30' as Tenure, pricePerMonth: '', minStayDays: '30', pricePerNight: '',
  });

  const reload = useCallback(async () => {
    try {
      setApproved(await fetchApprovedListings(project.id));
      if (uid) setMine(await fetchMyListings(project.id, uid));
      if (isOperator) setAll(await fetchAllListings(project.id));
    } catch {
      /* the panel is optional: a failed read just leaves it empty */
    }
  }, [project.id, uid, isOperator]);

  useEffect(() => {
    selectRemoval(null);
    void reload();
  }, [reload]);

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = [
      ...physicalUnits.map((unit) => ({ unit })),
      ...approved.map((unit) => ({ unit, badge: t('от собственника', 'by owner') })),
    ];
    return list.filter(({ unit }) => {
      if (phaseFilter !== 'all' && unit.phaseId !== phaseFilter) return false;
      if (buildingFilter !== 'all' && unit.buildingId !== buildingFilter) return false;
      return unit.offers.length > 0;
    });
  }, [physicalUnits, approved, phaseFilter, buildingFilter, t]);

  const building = buildings.find((b) => b.id === f.buildingId);
  const tenureOptions = foreignTenureOptions(project.propertyClass, building?.foreignQuota, Number(f.areaSqm) || 0);

  const errorText: Record<ListingError, string> = {
    unit_code: t('Укажите номер квартиры.', 'Enter the unit number.'),
    area: t('Укажите площадь от 1 до 100 000 м².', 'Enter an area from 1 to 100,000 m².'),
    rooms: t('Укажите от 0 до 50 спален и санузлов.', 'Enter 0 to 50 bedrooms and bathrooms.'),
    price: t('Проверьте цены. Для отключения тарифа укажите 0.', 'Check prices. Use 0 to disable a rate.'),
    duration: t('Минимальный срок укажите целым числом дней от 1.', 'Enter at least one whole day for the minimum stay.'),
    no_offer: t('Укажите цену продажи или аренды.', 'Enter a sale or rent price.'),
    nightly_not_allowed: t(
      'Посуточная аренда в этом проекте недоступна: нет подтверждённой лицензии отеля. Оставьте аренду от 30 дней.',
      'Nightly rental is not available here: no verified hotel licence. Offer rent from 30 days.'
    ),
    tenure_not_allowed: t(
      'Эта форма владения недоступна иностранцу в этом корпусе. Выберите другую.',
      'This tenure is not open to a foreigner in this building. Pick another.'
    ),
    floor: t('Проверьте этаж.', 'Check the floor.'),
  };

  const submit = async () => {
    if (!uid) return;
    const input: UnitListingInput = {
      unitCode: f.unitCode,
      floor: f.floor === '' ? undefined : Number(f.floor),
      buildingId: f.buildingId || undefined,
      phaseId: building?.phaseId,
      bedrooms: Number(f.bedrooms) || 0,
      bathrooms: Number(f.bathrooms) || 0,
      areaSqm: Number(f.areaSqm) || 0,
      viewType: f.viewType.trim() || undefined,
      salePrice: Number(f.salePrice) || 0,
      tenure: tenureOptions.includes(f.tenure) ? f.tenure : tenureOptions[0],
      pricePerMonth: Number(f.pricePerMonth) || 0,
      minStayDays: Number(f.minStayDays) || 30,
      pricePerNight: Number(f.pricePerNight) || 0,
    };
    const { body, errors } = buildListingBody({
      propertyId: project.id, uid, input, propertyClass: project.propertyClass, legal: project.legal, quota: building?.foreignQuota,
    });
    if (!body) {
      setError(errors.map((e) => errorText[e]).join(' '));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveUnitListing(body);
      setShowForm(false);
      await reload();
    } catch (err) {
      if (err instanceof ListingIdentityConflict) {
        setError(t('Код занят другим лотом. Укажите уникальный код с корпусом.', 'Another unit uses this code. Include the building in a unique unit code.'));
        return;
      }
      setError(t('Не удалось отправить. Попробуйте ещё раз.', 'Could not submit. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const priceLine = (u: PhysicalUnit) =>
    u.offers
      .map((o) => {
        if (o.mode === 'sale') return `${formatPrice((o as SaleOffer).price)}`;
        const r = o as RentOffer;
        if (r.pricePerNight) return `${formatPrice(r.pricePerNight)} / ${t('ночь', 'night')}`;
        return `${formatPrice(r.pricePerMonth ?? 0)} / ${t('мес', 'mo')}`;
      })
      .join(' · ');

  const status = (s: string) =>
    s === 'approved' ? t('опубликовано', 'published') : s === 'rejected' ? t('отклонено', 'rejected') : t('на проверке', 'in review');
  const pending = all.filter((l) => l.approvalStatus === 'pending');

  const field = (label: string, key: keyof typeof f, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="text-xs space-y-1">
      <span>{label}</span>
      <input className={inputCls} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...props} />
    </label>
  );

  if (rows.length === 0 && !isAuthenticated && pending.length === 0) return null;

  return (
    <section className="space-y-4 pt-6 border-t border-[#14171A]/[0.08]" id="project-listings">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Home className="w-5 h-5" />
          <h2 className="text-section text-[#14171A]">{t('Квартиры в этом комплексе', 'Apartments in this complex')}</h2>
        </div>
        {!isOperator && (
          <button
            type="button"
            onClick={() => (isAuthenticated ? setShowForm((v) => !v) : onRequireAuth?.())}
            className="px-4 py-2 rounded-lg text-sm bg-[#14171A] text-white cursor-pointer"
          >
            {t('Разместить мою квартиру', 'List my apartment')}
          </button>
        )}
      </div>

      {showForm && (
        <div className="rounded-2xl border border-[#14171A]/[0.1] bg-white p-4 space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {field(t('Номер квартиры', 'Unit number'), 'unitCode')}
            {field(t('Этаж', 'Floor'), 'floor')}
            <label className="text-xs space-y-1">
              <span>{t('Корпус', 'Building')}</span>
              <select className={inputCls} value={f.buildingId} onChange={(e) => setF({ ...f, buildingId: e.target.value })}>
                <option value="">{t('Не указан', 'Not set')}</option>
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </label>
            {field(t('Площадь, м²', 'Area, sqm'), 'areaSqm')}
            {field(t('Спален', 'Bedrooms'), 'bedrooms')}
            {field(t('Ванных', 'Bathrooms'), 'bathrooms')}
            {field(t('Вид из окна', 'View'), 'viewType')}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {field(t('Цена продажи, ฿', 'Sale price, ฿'), 'salePrice')}
            <label className="text-xs space-y-1">
              <span>{t('Форма владения', 'Tenure')}</span>
              <select className={inputCls} value={f.tenure} onChange={(e) => setF({ ...f, tenure: e.target.value as Tenure })}>
                {tenureOptions.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </label>
            {field(t('Аренда в месяц, ฿', 'Rent per month, ฿'), 'pricePerMonth')}
            {field(t('Минимум дней аренды', 'Minimum days'), 'minStayDays')}
            {field(t('Цена за ночь, ฿ (только с лицензией)', 'Per night, ฿ (licensed only)'), 'pricePerNight')}
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <p className="text-[11px] text-[#5E666E]">
            {t(
              'Квартира появится после проверки застройщиком или администратором.',
              'The apartment goes live after the developer or an admin approves it.'
            )}
          </p>
          <button type="button" disabled={busy} onClick={submit} className="px-4 py-2 rounded-lg text-sm bg-[#14171A] text-white disabled:opacity-40 cursor-pointer">
            {busy ? '…' : t('Отправить на проверку', 'Submit for review')}
          </button>
        </div>
      )}

      {myListings.length > 0 && (
        <div className="rounded-2xl border border-[#14171A]/[0.1] bg-white p-4 space-y-2">
          <div className="text-sm font-semibold">{t('Мои квартиры здесь', 'My apartments here')}</div>
          {myListings.map((l) => (
            <div key={l.id} className="space-y-2 text-xs">
              <div className="flex justify-between items-center gap-3">
                <span>{l.unitCode} · {priceLine(l)} · <b>{status(l.approvalStatus)}</b></span>
                <button type="button" disabled={busy} aria-expanded={removal === l}
                  className="underline cursor-pointer py-2 disabled:opacity-50"
                  onClick={() => selectRemoval(removal === l ? null : l)}>
                  {t('Удалить', 'Remove')}
                </button>
              </div>
              {removal === l && (
                <fieldset disabled={busy} className="space-y-3 rounded-xl border border-red-300 bg-red-50 p-3 text-red-950"
                  onKeyDown={event => {
                    if (event.key === 'Escape' && !busy) {
                      event.stopPropagation();
                      selectRemoval(null);
                    }
                  }}>
                  <legend className="font-semibold">{t('Удалить объявление навсегда?', 'Permanently delete this listing?')}</legend>
                  <p className="break-words">
                    {project.title} · {buildings.find(b => b.id === l.buildingId)?.name ?? l.buildingId} · {l.unitCode}
                  </p>
                  <p>{t('Все предложения продажи и аренды из этого объявления будут удалены. Отменить удаление нельзя.',
                    'All sale and rental offers in this listing will be deleted. This cannot be undone.')}</p>
                  <label className="block space-y-1">
                    <span>{t('Для подтверждения введите номер квартиры', 'Enter the unit code to confirm')} <b>{l.unitCode}</b></span>
                    <input type="text" className={inputCls} autoComplete="off" value={confirmation}
                      onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
                      onChange={event => setConfirmation(event.target.value)} />
                  </label>
                  {deleteError && <p role="alert">{t('Не удалось подтвердить удаление. Обновите список и проверьте права доступа перед повтором.',
                    'Deletion could not be confirmed. Refresh the list and check your permissions before retrying.')}</p>}
                  <div className="flex flex-wrap gap-3">
                    <button type="button" className="rounded-lg border px-4 py-3 bg-white" onClick={() => selectRemoval(null)}>
                      {t('Отмена', 'Cancel')}
                    </button>
                    <button type="button" disabled={!canRemove(l)} className="rounded-lg bg-red-800 text-white px-4 py-3 disabled:opacity-50"
                      onClick={() => void confirmRemoval(l)}>
                      {busy ? t('Подождите…', 'Please wait…') : t('Удалить навсегда', 'Delete permanently')}
                    </button>
                  </div>
                </fieldset>
              )}
            </div>
          ))}
        </div>
      )}

      {isOperator && pending.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2">
          <div className="text-sm font-semibold">{t('Ждут проверки', 'Waiting for review')}: {pending.length}</div>
          {pending.map((l) => (
            <div key={l.id} className="flex flex-wrap justify-between gap-3 text-xs">
              <span>{l.unitCode} · {l.areaSqm} {t('м²', 'sqm')} · {priceLine(l)}</span>
              <span className="space-x-3">
                <button type="button" className="underline cursor-pointer" onClick={async () => { await moderateListing(project.id, l.id, 'approved'); await reload(); }}>
                  {t('Одобрить', 'Approve')}
                </button>
                <button type="button" className="underline cursor-pointer" onClick={async () => { await moderateListing(project.id, l.id, 'rejected'); await reload(); }}>
                  {t('Отклонить', 'Reject')}
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {rows.length > 0 && (
        <div className="rounded-2xl border border-[#14171A]/[0.1] bg-white overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-[#5E666E]">
              <tr>
                <th className="p-2">{t('Номер', 'Unit')}</th>
                <th className="p-2">{t('Корпус', 'Building')}</th>
                <th className="p-2">{t('Этаж', 'Floor')}</th>
                <th className="p-2">{t('Спален', 'Beds')}</th>
                <th className="p-2">{t('м²', 'sqm')}</th>
                <th className="p-2">{t('Цена', 'Price')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map(({ unit, badge }) => (
                <tr key={`${badge ?? 'p'}-${unit.id}`} className="border-t border-[#14171A]/[0.06]">
                  <td className="p-2 font-medium">{unit.unitCode}{badge ? <span className="ml-2 text-[10px] text-[#5E666E]">{badge}</span> : null}</td>
                  <td className="p-2">{buildings.find((b) => b.id === unit.buildingId)?.name ?? '—'}</td>
                  <td className="p-2">{unit.floor ?? '—'}</td>
                  <td className="p-2">{unit.bedrooms ?? '—'}</td>
                  <td className="p-2">{unit.areaSqm ?? '—'}</td>
                  <td className="p-2 tabular-nums">{priceLine(unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > shown && (
            <button type="button" className="w-full p-2 text-xs underline cursor-pointer" onClick={() => setShown(shown + PAGE)}>
              {t('Показать ещё', 'Show more')} ({rows.length - shown})
            </button>
          )}
        </div>
      )}
    </section>
  );
}
