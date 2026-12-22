import {isDemoDocument} from '../data/demoIds';
import { SlotManager } from './SlotManager';
import { useEffect, useState } from 'react';
import { auth } from '../firebase';
import { rangeAvailability, watchInventory } from '../services/inventoryAvailability';
import { useLanguage } from '../i18n';
import type { CatalogVertical, CatalogOffering, CharterListing, ServiceProvider } from '../types';

interface Props {
  admin?: boolean;
  verticals: CatalogVertical[];
  uid: string;
  destinationId: string;
  providers: ServiceProvider[];
  offerings: CatalogOffering[];
  charters: CharterListing[];
}

export function SupplierAvailability({ admin, verticals, uid, destinationId, providers, offerings, charters }: Props) {
  const { t, lang } = useLanguage();
  const timed = (row: ServiceProvider | CatalogOffering | CharterListing) =>
    'verticalId' in row ? verticals.some(v=>v.id===row.verticalId&&v.isActive&&(v.group==='services'||v.id==='restaurants')) :
    'name' in row && row.category!=='auto_rental';
  const items = [
    ...providers.map(row => ({ row, source: 'serviceProviders', title: lang === 'ru' && row.nameRu || row.name })),
    ...offerings.filter(row => admin || !row.managedByInHouseTeam).map(row => ({
      row, source: 'catalogOfferings', title: lang === 'ru' && row.titleRu || row.title,
    })),
    ...charters.map(row => ({ row, source: 'charters', title: lang === 'ru' && row.titleRu || row.title })),
  ].filter(({row,source}) => (row.ownerId === uid || (admin && timed(row) && !isDemoDocument(source,row.id))) && row.destinationId === destinationId && row.approvalStatus === 'approved');
  const [key, select] = useState('');
  const selected = items.find(({source,row}) => source + '/' + row.id === key);
  if (!items.length) return null;
  return <section className="availability-panel space-y-4 rounded-card border border-line p-4 bg-white text-ink">
    <h3 className="text-lg font-bold">{t('Доступность предложений', 'Listing availability')}</h3>
    <p className="text-sm">{t('Закрытие дат останавливает новые заявки. Действующие заказы сохраняются.',
      'Closing dates stops new requests. Existing orders stay in place.')}</p>
    <select className="w-full min-w-0 rounded-ctl border p-3" value={selected ? key : ''}
      aria-label={t('Предложение', 'Listing')} onChange={event => select(event.target.value)}>
      <option value="">{t('Выберите предложение', 'Choose a listing')}</option>
      {items.map(({source,row,title}) => <option key={source + '/' + row.id} value={source + '/' + row.id}>
        {title} · {row.id.slice(-6)}
      </option>)}
    </select>
    {selected && <div key={key}>
      {selected.row.ownerId===uid && !('managedByInHouseTeam' in selected.row && selected.row.managedByInHouseTeam) &&
        <Schedule capacity={'pricingUnit' in selected.row&&selected.row.pricingUnit==='per_person'?selected.row.capacity:undefined} uid={uid} source={selected.source} resourceId={selected.row.id}/>}
      {timed(selected.row) && !isDemoDocument(selected.source,selected.row.id) && <SlotManager source={selected.source} listingId={selected.row.id}
        destinationId={destinationId} vertical={'verticalId' in selected.row ? selected.row.verticalId : ('offerType' in selected.row && ['bouquet','basket'].includes(selected.row.offerType??'') ? 'flowers' : '')}/>}
    </div>}
  </section>;
}

function Schedule({uid,source,resourceId,capacity}: {capacity?:number;uid:string;source:string;resourceId:string}) {
  const { t } = useLanguage();
  const today = new Date().toISOString().slice(0,10);
  const max = new Date(Date.now()+730*86400000).toISOString().slice(0,10);
  const [from,start] = useState(today);
  const [through,end] = useState(today);
  const [days,setDays] = useState<string[] | null>(null);
  const [failed,setFailed] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [refresh,setRefresh] = useState(0);
  useEffect(() => watchInventory(
    signal => rangeAvailability(resourceId, today, max, signal),
    rows => {
      setFailed(rows === null);
      if (rows) setDays(rows.filter(row => row.supplierBlock && row.source === source).map(row => row.slot));
    },
  ), [source,resourceId,today,max,refresh]);
  const valid = from >= today && through >= from && through <= max && Date.parse(through)-Date.parse(from)<90*86400000;
  const [quota,setQuota]=useState('');
  async function save(blocked:boolean|undefined, seats?:number|null) {
    setMessage('');
    setBusy(true);
    try {
      const user = auth.currentUser;
      if (!user || user.uid !== uid) throw new Error();
      const response = await fetch('/api/ledger/direct/availability', {
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer ' + await user.getIdToken()},
        body:JSON.stringify({source,resourceId,from,through,blocked,quota:seats}),
      });
      if (response.status === 409) return setMessage(t('Есть занятые даты. Выберите другой период.',
        'Dates already reserved. Choose a different period.'));
      if (!response.ok || !(await response.json()).updated) throw new Error();
      setRefresh(n => n + 1);
      setMessage(t('Доступность обновлена.', 'Availability updated.'));
    } catch {
      setMessage(t('Изменение не подтверждено. Проверьте доступ и обновите страницу.',
        'Update unconfirmed. Check your access and refresh.'));
    } finally { setBusy(false); }
  }
  return <div className="space-y-3 text-sm">
    <p>{t('Закрытые вами даты', 'Your closed dates')} · {failed ? t('Ошибка загрузки','Load failed') :
      days === null ? '…' : days.length ? <span className="mt-2 flex flex-wrap gap-2">{days.map(day=><time dateTime={day} key={day} className="rounded-ctl bg-mist px-2 py-1 tabular-nums">{day}</time>)}</span> : t('нет','none')}</p>
    <fieldset disabled={busy} className="flex flex-wrap gap-3">
      <legend>{t('До 90 дней включительно', 'Up to 90 days inclusive')}</legend>
      <label>{t('С','From')} <input type="date" value={from} min={today} max={max}
        onChange={e=>{start(e.target.value);end(e.target.value);setMessage('');}}/></label>
      <label>{t('По','Through')} <input type="date" value={through} min={from} max={max}
        onChange={e=>{end(e.target.value);setMessage('');}}/></label>
      {[true,false].map(blocked => <button type="button" key={String(blocked)} disabled={!valid || failed || !days}
        className="rounded-ctl border p-3 disabled:opacity-50" onClick={()=>save(blocked)}>
        {blocked ? t('Закрыть даты','Close dates') : t('Открыть даты','Reopen dates')}
      </button>)}
      {!!capacity&&<div className="basis-full flex flex-wrap gap-2 items-end">
        <label>{t('Мест на каждый день, включая подтверждённые','Daily seats including confirmed bookings')}
          <input type="number" className="block border rounded-ctl p-2 w-32" min={0} max={capacity} value={quota} onChange={e=>{setQuota(e.target.value);setMessage('')}}/>
        </label>
        <button type="button" className="rounded-ctl border p-3 disabled:opacity-50" disabled={!valid||!quota||!Number.isInteger(+quota)||+quota<0||+quota>capacity} onClick={()=>save(undefined,+quota)}>{t('Применить лимит','Set quota')}</button>
        <button type="button" className="rounded-ctl border p-3" disabled={!valid} onClick={()=>save(undefined,null)}>{t('Вернуть вместимость','Restore capacity')} · {capacity}</button>
      </div>}
    </fieldset>
    <p role="status">{valid ? message : t('Проверьте даты и длительность.', 'Check the dates and duration.')}</p>
  </div>;
}
