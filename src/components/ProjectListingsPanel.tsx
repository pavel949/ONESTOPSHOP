import {unitOfferCurrency} from '../domain/inventoryContract';
import {DevelopmentOffers,type BuildOffer} from './DevelopmentOffers'
import {Publications,useProjects} from './ProjectDirectory'
import {CatalogState} from '../domain/catalogState'
import {developmentUnits} from '../domain/developmentInventory'
import {quotedAreaRate} from '../domain/developmentCosts'
import { BrokerRequest } from './BrokerRequest';
import { sameUnit, unitSuggestions } from '../domain/unitRegistry';
import { hasPublicOffer } from '../domain/projectInventory';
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
  ListingVersionConflict,
  type UnitListing,
} from '../services/unitListings';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

const inputCls = 'w-full rounded-lg border border-ink/[0.15] bg-white px-3 py-2 text-sm text-ink';
const PAGE = 30;

type Row = { unit: PhysicalUnit; badge?: string };

export default function ProjectListingsPanel({
  project,
  phases,
  buildings,
  physicalUnits,
  structureReady,
  onApproved,
  onSaleIds,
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
  structureReady:boolean;
  onApproved?: () => void;
  onSaleIds?: (ids:string[]) => void;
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
  const editor = React.useRef<HTMLDivElement>(null);
  const [showForm, setShowForm] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<UnitListing>();
  const [notice, setNotice] = useState('');
  const conflict = t('Данные изменились. Проверьте их и выберите объявление заново.',
    'The listing changed. Review the latest details and select the listing again.');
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
      await removeListing(row.propertyId, row.id, row);
      const retain = (item: UnitListing) => item.propertyId !== row.propertyId || item.id !== row.id;
      setMine(list => list.filter(retain));
      setApproved(list => list.filter(retain));
      setAll(list => list.filter(retain));
      selectRemoval(null);
    } catch (err) {
      if (err instanceof ListingVersionConflict) {
        selectRemoval(null);
        setNotice(conflict);
        await reload();
        return;
      }
      setConfirmation('');
      setDeleteError(true);
    } finally {
      setBusy(false);
      deleteLock.current = false;
    }
  };

  const emptyForm = {
    unitCode: '', floor: '', buildingId: '', bedrooms: '1', bathrooms: '1', areaSqm: '', viewType: '',
    saleKind: 'resale', salePrice: '', tenure: 'leasehold_30' as Tenure, pricePerMonth: '', minStayDays: '30', pricePerNight: '',
  };
  const [f, setF] = useState(emptyForm);
  const openEditor = (row?: UnitListing) => {
    selectRemoval(null);
    setError(null);
    setNotice('');
    setEditing(row);
    setShowForm(true);
    if (!row) return setF(development?{...emptyForm,saleKind:'assignment'}:emptyForm);
    const sale = row.offers.find((o): o is SaleOffer => o.mode === 'sale');
    const monthly = row.offers.find((o): o is RentOffer => o.mode === 'rent' && !!o.pricePerMonth);
    const nightly = row.offers.find((o): o is RentOffer => o.mode === 'rent' && !!o.pricePerNight);
    setF({
      unitCode: row.unitCode, buildingId: row.buildingId ?? '', floor: String(row.floor ?? ''),
      bedrooms: String(row.bedrooms ?? ''), bathrooms: String(row.bathrooms ?? ''), areaSqm: String(row.areaSqm ?? ''),
      viewType: row.viewType ?? '', saleKind:sale?.kind==='assignment'?'assignment':'resale', salePrice: String(sale?.price ?? ''), tenure: sale?.tenures[0] ?? 'leasehold_30',
      pricePerMonth: String(monthly?.pricePerMonth ?? ''), pricePerNight: String(nightly?.pricePerNight ?? ''),
      minStayDays: String(nightly?.minStayDays ?? monthly?.minStayDays ?? 30),
    });
  };

  const [refreshed,setRefreshed]=useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const scope = useMemo(() => ({ active: false, revision: 0 }), [project.id, uid, isOperator]);
  const reload = useCallback(async () => {
    if (!scope.active) return;
    const revision = ++scope.revision;
    setRefreshed(false);
    try {
      const [publicRows, ownRows, reviewRows] = await Promise.all([
        fetchApprovedListings(project.id),
        uid ? fetchMyListings(project.id, uid) : [],
        isOperator ? fetchAllListings(project.id) : [],
      ]);
      if (!scope.active || scope.revision !== revision) return;
      setApproved(publicRows);
      setRefreshed(true);
      setMine(ownRows);
      setAll(reviewRows);
      setLoadFailed(false);
    } catch {
      if (scope.active && scope.revision === revision) setLoadFailed(true);
    }
  }, [project.id, uid, isOperator, scope]);

  useEffect(() => {
    scope.active = true;
    setLoadFailed(false);
    selectRemoval(null);
    setShowForm(false);
    setEditing(undefined);
    setNotice('');
    setMine([]);
    setAll([]);
    setApproved([]);
    void reload();
    return () => { scope.active = false; };
  }, [reload, scope]);

  useEffect(() => {
    if (showForm && editing) editor.current?.focus();
  }, [showForm, editing]);

  const suggestions = useMemo(() => unitSuggestions(physicalUnits, {
    propertyId: project.id, unitCode: f.unitCode, buildingId: f.buildingId,
  }), [physicalUnits, project.id, f.unitCode, f.buildingId]);
  useEffect(() => {
    onSaleIds?.(approved.filter(u=>u.propertyId===project.id && u.physicalUnitId && u.status==='available' &&
      u.offers.some(o=>o.mode==='sale' && o.price > 0)).map(u=>u.physicalUnitId!));
  },[approved,project.id,onSaleIds]);

  const directory=useProjects(project.destinationId,[project]).find(r=>r.key===project.id)
  const development=!!directory?.visible&&directory.offPlan&&!directory.completed&&!directory.operating
  const rows = useMemo<Row[]>(() => {
    const registry = new Map(physicalUnits.map(u => [u.id, u]));
    const linked = approved.filter(unit => {
      if (unit.approvalStatus !== 'approved' || unit.propertyId !== project.id) return false;
      if (!unit.physicalUnitId) return true;
      const record = registry.get(unit.physicalUnitId);
      return record?.status === 'available' && sameUnit(record, unit);
    });
    const list: Row[] = [
      ...physicalUnits.filter(unit=>!linked.some(ad=>ad.status==='available'&&ad.physicalUnitId===unit.id&&ad.offers.some(o=>o.mode==='sale'&&o.price>0))).map((unit) => ({ unit })),
      ...linked.map((unit) => ({ unit, badge: t('предложение', 'offer') })),
    ];
    return list.map(row=>({...row,unit:{...row.unit,offers:row.unit.offers.filter(o=>o.mode!=='sale'||o.kind!=='assignment'||development)}})).filter(({ unit }) => {
      if (phaseFilter !== 'all' && unit.phaseId !== phaseFilter) return false;
      if (buildingFilter !== 'all' && unit.buildingId !== buildingFilter) return false;
      return hasPublicOffer(project.id, unit);
    });
  }, [physicalUnits, approved, phaseFilter, buildingFilter, t, project.id, development]);
  const building = buildings.find((b) => b.id === f.buildingId);
  const tenureOptions = foreignTenureOptions(project.propertyClass, building?.foreignQuota, Number(f.areaSqm) || 0);

  const errorText: Record<ListingError, string> = {
    unit_code: t('Укажите номер квартиры.', 'Enter the unit number.'),
    area: t('Укажите площадь от 1 до 100 000 м².', 'Enter an area from 1 to 100,000 m².'),
    rooms: t('Укажите число спален и санузлов. Для каждого поля допустимо от 0 до 50.', 'Enter 0 to 50 bedrooms and bathrooms.'),
    price: t('Проверьте цены. Чтобы отключить тариф, укажите 0.', 'Check prices. Use 0 to disable a rate.'),
    duration: t('Укажите срок аренды в целых днях, минимум один день.', 'Enter at least one whole day for the minimum stay.'),
    no_offer: t('Укажите цену продажи или аренды.', 'Enter a sale or rent price.'),
    nightly_not_allowed: t(
      'Лицензия отеля не подтверждена. Уберите цену за ночь и укажите условия аренды от 30 дней.',
      'Nightly rental is not available here: no verified hotel licence. Offer rent from 30 days.'
    ),
    tenure_not_allowed: t(
      'Для иностранного покупателя эта форма владения в данном корпусе недоступна. Выберите другую.',
      'This tenure is not open to a foreigner in this building. Pick another.'
    ),
    floor: t('Проверьте этаж.', 'Check the floor.'),
  };

  const submit = async () => {
    if (!uid || busy || !isAuthenticated || (editing && (editing.propertyId !== project.id || editing.ownerId !== uid))) return;
    if (!development && f.saleKind==='assignment' && Number(f.salePrice)>0) {
      setError(t('Для сданной недвижимости выберите вторичную продажу вместо переуступки.', 'For a completed property, choose resale instead of assignment.'))
      return
    }
    if (!editing && buildings.length > 0 && !building) {
      setError(t('Укажите корпус квартиры.', 'Select the apartment building.'));
      return;
    }
    const input: UnitListingInput = {
      unitCode: f.unitCode,
      floor: f.floor === '' ? undefined : Number(f.floor),
      buildingId: f.buildingId || undefined,
      phaseId: editing ? editing.phaseId : building?.phaseId,
      bedrooms: Number(f.bedrooms) || 0,
      bathrooms: Number(f.bathrooms) || 0,
      areaSqm: Number(f.areaSqm) || 0,
      viewType: f.viewType.trim() || undefined,
      saleKind:f.saleKind==='assignment'?'assignment':'resale',
      salePrice: Number(f.salePrice) || 0,
      tenure: editing || tenureOptions.includes(f.tenure) ? f.tenure : tenureOptions[0],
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
      await saveUnitListing(body, editing);
      if (!scope.active) return;
      setEditing(undefined);
      setShowForm(false);
      await reload();
    } catch (err) {
      if (!scope.active) return;
      if (err instanceof ListingVersionConflict) {
        setError(t('Объявление уже есть в списке или его успели изменить. Найдите его и нажмите «Изменить».',
          'The listing already exists or has changed. Check your listings and select Edit on the current version.'));
        await reload();
        return;
      }
      if (err instanceof ListingIdentityConflict) {
        setError(t('Номер уже используется. Проверьте номер квартиры и корпус.', 'Another unit uses this code. Include the building in a unique unit code.'));
        return;
      }
      setError(t('Не удалось отправить объявление. Попробуйте ещё раз.', 'Could not submit. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const saleLabel=(offer:SaleOffer)=>offer.kind==='assignment'?t('Переуступка прав','Assignment of rights'):offer.kind==='new'?t('Застройщик','Developer'):t('Перепродажа','Resale');
  // Owner listings are entered in THB. Physical offers from the project studio use USD.
  const salePrice=(price:number,owner:boolean)=>owner?price.toLocaleString()+' ฿':formatPrice(price);

  const priceLine = (u: PhysicalUnit, owner=true) =>
    u.offers
      .map((o) => {
        if (o.mode === 'sale') return saleLabel(o)+' · '+salePrice(o.price,unitOfferCurrency(o,owner?'sellerListing':'physicalUnit')==='THB');
        const r = o as RentOffer;
        if (r.pricePerNight) return `${salePrice(r.pricePerNight,unitOfferCurrency(r,owner?'sellerListing':'physicalUnit')==='THB')} / ${t('ночь', 'night')}`;
        return `${salePrice(r.pricePerMonth ?? 0,unitOfferCurrency(r,owner?'sellerListing':'physicalUnit')==='THB')} / ${t('мес', 'mo')}`;
      })
      .join(' · ');

  const status = (s: string) =>
    s === 'approved' ? t('опубликовано', 'published') : s === 'rejected' ? t('отклонено', 'rejected') : t('на проверке', 'in review');
  const pending = all.filter((l) => l.propertyId === project.id && l.approvalStatus === 'pending');
  const moderate = async (row: UnitListing, decision: 'approved' | 'rejected') => {
    if (busy || !isOperator || !pending.includes(row)) return;
    setNotice('');
    setBusy(true);
    try {
      await moderateListing(project.id, row.id, decision, row);
      if (scope.active && decision === 'approved') onApproved?.();
      await reload();
    } catch (err) {
      setNotice(err instanceof ListingIdentityConflict ?
        t('Проверьте корпус, номер, площадь, этаж и статус квартиры. При расхождении отклоните заявку и уточните данные.',
          'Check the building, unit number, area, floor and availability. Reject conflicting submissions and verify the details.') :
        err instanceof ListingVersionConflict ? conflict :
        t('Не удалось сохранить решение. Проверьте статус заявки и права доступа.', 'Decision not confirmed. Check status and permissions.'));
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, key: keyof typeof f, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="text-xs space-y-1">
      <span>{label}</span>
      <input className={inputCls} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...props} />
    </label>
  );

  const catalog=React.useContext(CatalogState)
  const publications=React.useContext(Publications)
  const live=catalog==='ready'&&project.approvalStatus==='approved'
  const classified=project.dealModes.filter(m=>m.startsWith('buy_')).length<=1 ||
    publications.loaded&&publications.region===project.destinationId
  const comparison:BuildOffer[]=development&&live&&classified&&structureReady&&refreshed&&!loadFailed?
    developmentUnits(project,directory.setting,{buildings,units:physicalUnits,listings:approved},phaseFilter,buildingFilter)
    .map(o=>({...o,price:o.priceTHB?salePrice(o.priceTHB,true):salePrice(o.priceUsd,false)})):[]
  const missingKind=project.dealModes.filter(m=>m.startsWith('buy_')).length>1&&
    project.unitSummaries?.some(u=>u.availableCount>0&&u.salePrice>0&&!directory?.setting.saleKinds?.[u.unitId])
  const verified=live&&structureReady&&!missingKind&&refreshed&&!loadFailed&&classified&&phaseFilter==='all'&&buildingFilter==='all'
  if (!development && !loadFailed && rows.length === 0 && !isAuthenticated && pending.length === 0) return null;

  return (
    <section className="space-y-4 pt-6 border-t border-line" id="project-listings">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Home className="w-5 h-5" />
          <h2 className="text-section text-ink">{t('Квартиры в этом комплексе', 'Apartments in this complex')}</h2>
        </div>
        {(
          <button
            type="button"
            disabled={busy}
            onClick={() => !isAuthenticated ? onRequireAuth?.() : showForm ? setShowForm(false) : openEditor()}
            className="px-4 py-2 rounded-lg text-sm bg-ink text-white cursor-pointer"
          >
            {showForm ? t('Закрыть форму', 'Close form') : isOperator ? t('Добавить предложение', 'Add offer') : t('Разместить мою квартиру', 'List my apartment')}
          </button>
        )}
      </div>

      {development&&<DevelopmentOffers title={project.title} propertyId={project.id}
        offers={comparison} verified={verified} loading={catalog==='loading'||(!loadFailed&&!refreshed)}/>}
      {!development && !loadFailed && rows.some(({unit})=>unit.offers.some(o=>o.mode==='sale'&&o.kind==='resale'&&o.price>0))&&
        <details open className="rounded-2xl bg-mist p-4">
          <summary className="cursor-pointer font-semibold">{t('Предложения собственников','Owner offers')}</summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
          {rows.flatMap(({unit,badge})=>unit.offers.map((offer,i)=>{
            if(offer.mode!=='sale'||offer.kind!=='resale'||!(offer.price>0))return null
            const perSqm=quotedAreaRate(offer.price,unit.areaSqm??0)
            const subtitle=[saleLabel(offer),buildings.find(b=>b.id===unit.buildingId)?.name,unit.unitCode,unit.areaSqm&&unit.areaSqm+' '+t('м²','m²')].filter(Boolean).join(' · ')
            return <article key={(badge?'listing':'registry')+unit.id+'-'+i} className="rounded-xl border border-line p-4 bg-white space-y-2">
              <h3 className="font-semibold">{subtitle}</h3>
              <p className="text-lg text-brand font-semibold">{salePrice(offer.price,unitOfferCurrency(offer,badge?'sellerListing':'physicalUnit')==='THB')}</p>
              {!!perSqm&&<p className="text-sm">{salePrice(perSqm,unitOfferCurrency(offer,badge?'sellerListing':'physicalUnit')==='THB')} / {t('м²','m²')}</p>}
              <BrokerRequest title={project.title} propertyId={project.id} unitName={unit.unitCode} assignment={false} selection={subtitle+' · '+salePrice(offer.price,unitOfferCurrency(offer,badge?'sellerListing':'physicalUnit')==='THB')} />
            </article>
          }))}</div>
        </details>}
      {loadFailed && <div role="alert" className="text-sm text-red-800">
        {t('Не удалось обновить список квартир.', 'Could not refresh the apartment list.')}
        <button type="button" className="ml-2 underline" disabled={busy} onClick={() => void reload()}>{t('Повторить', 'Retry')}</button>
      </div>}
      {notice && <p role="alert" className="text-sm text-red-800">{notice}</p>}
      {showForm && isAuthenticated && (
        <div ref={editor} tabIndex={-1} className="rounded-2xl border border-ink/[0.1] bg-white p-4 space-y-3">
          {editing && <p className="text-sm">{t('После сохранения объявление снова пройдёт проверку.', 'Editing this listing. Saving returns it to review.')}</p>}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {field(t('Номер квартиры', 'Unit number'), 'unitCode', { readOnly: !!editing })}
            {field(t('Этаж', 'Floor'), 'floor')}
            <label className="text-xs space-y-1">
              <span>{t('Корпус', 'Building')}</span>
              <select className={inputCls} value={f.buildingId} disabled={!!editing} onChange={(e) => setF({ ...f, buildingId: e.target.value })}>
                <option value="">{t('Не указан', 'Not set')}</option>
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </label>
            {field(t('Площадь, м²', 'Area, sqm'), 'areaSqm')}
            {field(t('Спален', 'Bedrooms'), 'bedrooms')}
            {field(t('Ванных комнат', 'Bathrooms'), 'bathrooms')}
            {field(t('Вид из окна', 'View'), 'viewType')}
          </div>
          {!editing && f.unitCode.trim() && (
            <section className="space-y-2 text-sm">
              <p role="status">{suggestions.length
                ? t('Выберите квартиру из списка. Мы заполним характеристики, а вы укажете цены и условия.', 'Choose a unit to fill in its details. Add your own terms below.')
                : t('Квартира не найдена. После проверки её добавят в реестр.', 'No matches yet. New units are registered only after review.')}</p>
              {suggestions.map(u => (
                <button key={u.id} type="button" className="block px-3 min-h-11 border rounded-lg disabled:opacity-60" disabled={u.status !== 'available'}
                  onClick={() => setF({...f,unitCode:u.unitCode,buildingId:u.buildingId || '',floor:String(u.floor??''),
                    bedrooms:String(u.bedrooms??''),bathrooms:String(u.bathrooms??''),areaSqm:String(u.areaSqm??''),viewType:u.viewType??''})}>
                  {[buildings.find(b=>b.id===u.buildingId)?.name, u.unitCode, u.areaSqm && u.areaSqm+t(' м²',' m²'),
                    u.status !== 'available' && t('Недоступна','Unavailable')].filter(Boolean).join(' · ')}
                </button>
              ))}
            </section>
          )}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <label className="text-xs space-y-1">{t('Тип продажи','Sale type')}
              <select className={inputCls} value={f.saleKind} onChange={e=>setF({...f,saleKind:e.target.value})}>
                {(!development||!!editing)&&<option value="resale">{t('Перепродажа','Resale')}</option>}
                {development&&<option value="assignment">{t('Переуступка прав','Assignment of rights')}</option>}
              </select>
            </label>
            {field(t('Цена продажи, ฿', 'Sale price, ฿'), 'salePrice')}
            <label className="text-xs space-y-1">
              <span>{t('Форма владения', 'Tenure')}</span>
              <select className={inputCls} value={f.tenure} onChange={(e) => setF({ ...f, tenure: e.target.value as Tenure })}>
                {editing && !tenureOptions.includes(f.tenure) && (
                  <option disabled value={f.tenure}>{f.tenure} · {t('больше недоступно', 'no longer available')}</option>
                )}
                {tenureOptions.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </label>
            {field(t('Аренда в месяц, ฿', 'Rent per month, ฿'), 'pricePerMonth')}
            {field(t('Минимальный срок аренды в днях', 'Minimum days'), 'minStayDays')}
            {field(t('Цена за ночь, ฿ (только с лицензией)', 'Per night, ฿ (licensed only)'), 'pricePerNight')}
          </div>
          {editing && Number(f.salePrice) > 0 && !tenureOptions.includes(f.tenure) &&
            <p role="alert" className="text-xs text-red-800">{errorText.tenure_not_allowed}</p>}
          {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
          <p className="text-xs text-muted">
            {t(
              'Объявление появится в каталоге, если его одобрит управляющий проектом или администратор.',
              'The apartment goes live after the developer or an admin approves it.'
            )}
          </p>
          <button type="button" disabled={busy} onClick={submit} className="px-4 py-2 rounded-lg text-sm bg-ink text-white disabled:opacity-40 cursor-pointer">
            {busy ? '…' : t('Отправить на проверку', 'Submit for review')}
          </button>
        </div>
      )}

      {myListings.length > 0 && (
        <div className="rounded-2xl border border-ink/[0.1] bg-white p-4 space-y-2">
          <div className="text-sm font-semibold">{t('Мои объявления в этом комплексе', 'My apartments here')}</div>
          {myListings.map((l) => (
            <div key={l.id} className="space-y-2 text-xs">
              <div className="flex justify-between items-center gap-3">
                <span>{l.unitCode} · {priceLine(l)} · <b>{status(l.approvalStatus)}</b></span>
                <button type="button" disabled={busy} className="underline cursor-pointer py-2"
                  onClick={() => openEditor(l)}>{t('Изменить', 'Edit')}</button>
                <button type="button" disabled={busy || editing === l && showForm} aria-expanded={removal === l}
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
                  <p>{t('Все предложения о продаже и аренде в этом объявлении будут удалены. Восстановить их нельзя.',
                    'All sale and rental offers in this listing will be deleted. This cannot be undone.')}</p>
                  <label className="block space-y-1">
                    <span>{t('Для подтверждения введите номер квартиры', 'Enter the unit code to confirm')} <b>{l.unitCode}</b></span>
                    <input type="text" className={inputCls} autoComplete="off" value={confirmation}
                      onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
                      onChange={event => setConfirmation(event.target.value)} />
                  </label>
                  {deleteError && <p role="alert">{t('Не удалось удалить объявление. Обновите список и проверьте права доступа.',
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
          <div className="text-sm font-semibold">{t('На проверке', 'Waiting for review')}: {pending.length}</div>
          {pending.map((l) => (
            <div key={l.id} className="flex flex-wrap justify-between gap-3 text-xs">
              <span>{buildings.find(b => b.id === l.buildingId)?.name || l.buildingId || '—'} · {l.unitCode} · {l.areaSqm} {t('м²', 'sqm')} · {priceLine(l)} · {physicalUnits.some(u => sameUnit(u,l)) ? t('Существующая квартира','Existing unit') : t('Проверить новую квартиру','Verify new unit')}</span>
              <span className="space-x-3">
                <button type="button" className="underline cursor-pointer" disabled={busy||(!development&&l.offers.some(o=>o.mode==='sale'&&o.kind==='assignment'))} onClick={() => void moderate(l, 'approved')}>
                  {t('Одобрить', 'Approve')}
                </button>
                <button type="button" className="underline cursor-pointer" disabled={busy} onClick={() => void moderate(l, 'rejected')}>
                  {t('Отклонить', 'Reject')}
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {rows.length > 0 && (
        <div className="rounded-2xl border border-ink/[0.1] bg-white overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-muted">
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
                <tr key={`${badge ?? 'p'}-${unit.id}`} className="border-t border-ink/[0.06]">
                  <td className="p-2 font-medium">{unit.unitCode}{badge ? <span className="ml-2 text-xs text-muted">{badge}</span> : null}</td>
                  <td className="p-2">{buildings.find((b) => b.id === unit.buildingId)?.name ?? '—'}</td>
                  <td className="p-2">{unit.floor ?? '—'}</td>
                  <td className="p-2">{unit.bedrooms ?? '—'}</td>
                  <td className="p-2">{unit.areaSqm ?? '—'}</td>
                  <td className="p-2 tabular-nums">{priceLine(unit,!!badge)}</td>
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
