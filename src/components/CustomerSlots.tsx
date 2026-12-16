import {BookingDate} from './RequestFields'
import { askConfirm } from './ConfirmDialog';
import {tableRequest} from '../domain/localMarkets';
import {firstTableHour,tableStillOpen,tableFits,waitlistHours,tableHours} from '../domain/diningSearch';
import {SlotInvoice} from "./SlotInvoice";
import {VisitBill,type BillRow} from './SlotCommerce';
import {BouquetChange,SlotIssue,incidentState,type IncidentRow} from './SlotIncidents';
import {AddressPresets} from './BangGuide';
import DeliveryPointPicker from './DeliveryPointPicker';
import {DeliveryPointLink} from './DeliveryPointLink';
import type {DeliveryPoint} from '../domain/deliveryPoint';
import { isDemoDocument } from '../data/demoIds';
import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import { destinationDay } from '../domain/destinationClock';
import { slotCall } from '../services/slotsClient';
import type { UnifiedUserProfile } from '../types';

type Props = {
  requestWaitlist?:(date:string,guests:number,message:string)=>Promise<void>;
  listingId: string;
  ownerId: string;
  source: 'catalogOfferings' | 'serviceProviders';
  title: string;
  destinationId: string;
  buyer?: UnifiedUserProfile | null;
  onSignIn: () => void;
  initialDate?: string;
  guests?: number;
  kind: 'restaurant' | 'flowers' | 'service';
};
type Availability = {
  tableWindows?:{hour:number;capacity:number}[];
  cutoff?:string;pastCutoff?:boolean;
  version: number;
  zone: string;
  resources: { id: string; name: string }[];
  slots: { resourceId: string; hour: number; remaining: number }[];
};
type Reservation = IncidentRow & BillRow & {
  title?:string
  zone?:string
  mayReview?:boolean
  reviewed?:boolean
  id: string;
  date: string;
  resourceId: string;
  resourceName?: string;
  deliveryPoint?: DeliveryPoint;
  address?: string;
  hour: number;
  quantity: number;
};
const clock = (hour: number) => String(hour).padStart(2, '0') + ':00';
const field =
  'block mt-1 p-2 min-h-11 rounded-xl bg-white border w-full min-w-0';

export default function CustomerSlots(props: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  if (
    isDemoDocument(props.source, props.listingId) ||
    props.ownerId === props.buyer?.userId
  )
    return null;
  return (
    <>
      <button
        type="button"
        className="min-h-11 px-3 py-2 rounded-xl text-xs font-medium text-teal-900 bg-teal-50 hover:bg-teal-100"
        onClick={() => (props.buyer?.userId ? setOpen(true) : props.onSignIn())}
      >
        {t('Расписание и мои брони', 'Schedule & my reservations')}{props.kind==='restaurant'&&t(' · Выбрать столик',' · Choose a table')}
      </button>
      {open && props.buyer?.userId && (
        <Picker
          key={JSON.stringify([
            props.buyer.userId,
            props.source,
            props.listingId,
            props.destinationId,
          ])}
          {...props}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Picker({
  requestWaitlist,
  listingId,
  source,
  title,
  destinationId,
  buyer,
  initialDate,
  guests,
  kind,
  close,
}: Props & { close: () => void; key?: string }) {
  const { t } = useLanguage();
  const dining = kind === 'restaurant';
  const flowers = kind === 'flowers';
  const dialog = useRef<HTMLDialogElement>(null);
  const today = destinationDay(destinationId);
  const latest = new Date(Date.parse(today) + 730 * 86400000)
    .toISOString()
    .slice(0, 10);
  const [date, setDate] = useState(
    initialDate && initialDate >= today && initialDate <= latest
      ? initialDate
      : today,
  );
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<Availability>();
  const [rows, setRows] = useState<Reservation[]>([]);
  const [failed, setFailed] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [contact, setContact] = useState(buyer?.phone || buyer?.email || '');
  const [quantity, setQuantity] = useState(
    String(dining ? Math.max(1, guests || 1) : 1),
  );
  const [hour,selectHour]=useState('')
  const [sent,recordSent]=useState<string[]>([])
  const [,tick]=useState(0)
  useEffect(()=>{
    if(!dining)return
    const update=()=>tick(v=>v+1)
    const timer=window.setInterval(update,30000)
    window.addEventListener('focus',update)
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',update)}
  },[dining])
  const firstHour=dining?firstTableHour(destinationId,date):0
  const availableHours=dining&&data?tableHours(data.slots,Number(quantity)).filter(h=>h>=firstHour):[]
  const waiting=dining&&data&&requestWaitlist?waitlistHours(data.tableWindows??[],data.slots,Number(quantity),hour).filter(h=>h>=firstHour):[]
  const fits=(slot:Availability['slots'][number])=>dining?slot.hour>=firstHour&&tableFits(slot.remaining,Number(quantity),slot.hour,hour):slot.remaining>0
  const [point,setPoint] = useState<DeliveryPoint>();
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState('');
  const [cancelId, setCancelId] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const retry = useRef<{ key: string; id: string } | undefined>(undefined);
  const selection = data && choice !== undefined ? data.slots[choice] : undefined;
  const chosen = selection && fits(selection) ? selection : undefined;
  useEffect(()=>{
    if(!dining||busy)return
    if(hour&&Number(hour)<firstHour)selectHour('')
    if(selection&&selection.hour<firstHour){
      setChoice(undefined)
      setMessage(t('Выбранное время уже прошло. Выберите другое время.','Your selected time has passed. Choose another time.'))
    }
  },[dining,busy,hour,firstHour,selection,t])
  const valid =
    chosen &&
    Number.isSafeInteger(Number(quantity)) &&
    Number(quantity) > 0 &&
    Number(quantity) <= chosen.remaining &&
    contact.trim().length >= 3 &&
    contact.trim().length <= 150 &&
    (!address.trim() || address.trim().length >= 3) &&
    (!flowers || !!point || !!address.trim());
  const resource = (id: string) =>
    data?.resources.find((x) => x.id === id)?.name || id;
  const refresh = () => {
    setData(undefined);
    setFailed(false);
    setChoice(undefined);
    setCancelId('');
    setReload((v) => v + 1);
  };
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    let ignore = false;
    const base = { listingId, source };
    Promise.all([
      slotCall<Availability>('read', { ...base, date }),
      slotCall<{ reservations: Reservation[] }>('list', {
        ...base,
        mine: true,
      }),
    ])
      .then(([schedule, history]) => {
        if (ignore) return;
        if (
          !Array.isArray(schedule.resources) ||
          !Array.isArray(schedule.slots) ||
          !Array.isArray(history.reservations)
        )
          throw Error('Malformed response');
        setData(schedule);
        setRows(history.reservations);
      })
      .catch(() => {
        if (!ignore) setFailed(true);
      });
    return () => {
      ignore = true;
    };
  }, [listingId, source, date, reload]);
  const askWaitlist=async(h:number)=>{
    const key=[date,h,quantity].join('_')
    if(lock.current||!dining||!requestWaitlist||!waiting.includes(h)||sent.includes(key))return
    lock.current=true
    setBusy(true)
    setMessage('')
    try{
      const fresh=await slotCall<Availability>('read',{listingId,source,date})
      const party=Number(quantity)
      const current=waitlistHours(fresh.tableWindows??[],fresh.slots,party,hour)
      const table=tableRequest(destinationId,date,clock(h),party,100)
      if(!table||!current.includes(h)){
        setData(fresh)
        setChoice(undefined)
        setMessage(t('Расписание изменилось. Проверьте столики заново.','The schedule changed. Check available tables again.'))
        return
      }
      await requestWaitlist(date,party,'Waitlist only · '+table.message+' · Contact me if a table becomes available. No reservation.')
      recordSent(prev=>[...prev,key])
      setMessage(t('Запрос в лист ожидания отправлен. Брони нет. Следите за сообщениями.','Waitlist request sent. No table has been reserved. Check Messages for replies.'))
    }catch{
      setMessage(t('Не удалось подтвердить отправку. Проверьте сообщения перед повтором.','Submission unconfirmed. Check Messages before retrying.'))
    }finally{lock.current=false;setBusy(false)}
  }
  const submit = async (id?: string, acknowledge = false) => {
    if (lock.current || !data || (!id && (!valid || !chosen))) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      if (id && acknowledge) {
        await slotCall('acknowledge',{id});
        setMessage(t('Получение подтверждено. Оплата не изменена.', 'Delivery confirmed. Payment unchanged.'));
      } else if (id) {
        const result = await slotCall<Reservation>('cancel', { id });
        if (result.status !== 'cancelled') throw Error('Unknown cancellation');
        setMessage(t('Бронь отменена.', 'Reservation cancelled.'));
      } else if (chosen) {
        const payload = {
          listingId,
          source,
          date,
          resourceId: chosen.resourceId,
          hour: chosen.hour,
          quantity: Number(quantity),
          version: data.version,
          contact: contact.trim(),
          ...(!dining && address.trim() ? { address: address.trim() } : {}),
          ...(!dining && point ? { deliveryPoint: point } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        };
        const key = JSON.stringify(payload);
        if (retry.current?.key !== key) {
          // Retry uncertain submissions with their original id even if they used the last seats.
          if(dining){
            const fresh=await slotCall<Availability>('read',{listingId,source,date})
            if(!tableStillOpen(fresh,data.version,chosen,Number(quantity),destinationId,date)){
              setMessage(t('Столик или время больше недоступны. Проверьте расписание.','This table or time is no longer available. Check the schedule.'))
              return
            }
          }
          retry.current = { key, id: crypto.randomUUID() };
        }
        const result = await slotCall<Reservation>('reserve', {
          ...payload,
          requestId: retry.current.id,
        });
        if (!result.id || result.status !== 'confirmed')
          throw Error('Unknown reservation');
        retry.current = undefined;
        setMessage(
          t(
            'Время забронировано. Платёж не проводился.',
            'Time reserved. No payment was made.',
          ),
        );
        setAddress('');
        setPoint(undefined);
        setNotes('');
      }
    } catch (err) {
      const status = (err as { status?: number })?.status;
      setMessage(
        status === 409
          ? t(
              'Условия изменились. Проверьте расписание и свои брони.',
              'Availability changed. Check your reservations and the schedule.',
            )
          : status === 400
            ? t(
                'Проверьте дату, количество и контактные данные.',
                'Check date, quantity and contact details.',
              )
            : t(
                'Результат не подтверждён. Сначала проверьте свои брони.',
                'Status unknown. Check your reservations before retrying.',
              ),
      );
    } finally {
      refresh();
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!lock.current) close();
      }}
      className="m-auto w-[94vw] max-w-md max-h-[90dvh] rounded-2xl p-4 text-sm text-slate-900 space-y-3 overflow-auto backdrop:bg-black/50"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold break-words min-w-0">{title}</h3>
        <button
          type="button"
          disabled={busy}
          className="min-h-11 px-2 underline"
          onClick={close}
        >
          {t('Закрыть', 'Close')}
        </button>
      </div>
      <p className="text-xs">
        {t(
          'Бронируется только время на один час. Стоимость и оплату согласуйте с поставщиком. Обычная заявка не резервирует время.',
          'Reserve one hour only. Agree price and payment with the provider. A standard request does not hold a time slot.',
        )}
      </p>
      {message && (
        <p role="status" className="p-3 bg-amber-50 rounded-xl">
          {message}
        </p>
      )}
      <fieldset disabled={busy} className="space-y-3 min-w-0">
        <div className="flex items-end gap-2">
          <label className="flex-1 min-w-0">
            {t('Дата', 'Date')} · {data?.zone}
            <BookingDate
              type="date"
              className={field}
              value={date}
              min={today}
              max={latest}
              onChange={(e) => {
                if (
                  !e.target.value ||
                  e.target.value < today ||
                  e.target.value > latest
                )
                  return;
                setDate(e.target.value);
                selectHour('');
                setMessage('');
                refresh();
              }}
            />
          </label>
          <button
            type="button"
            className="min-h-11 underline"
            onClick={refresh}
          >
            {t('Обновить', 'Refresh')}
          </button>
        </div>
        {failed ? (
          <p role="alert">
            {t(
              'Не удалось загрузить расписание. Повторите попытку.',
              'Could not load the schedule. Try again.',
            )}
          </p>
        ) : !data ? (
          <p role="status">{t('Загрузка…', 'Loading…')}</p>
        ) : (
          <>
            <h4 className="font-semibold">
              {t(
                'Мои брони по этому предложению',
                'My reservations for this offer',
              )}
            </h4>
            {!rows.length && (
              <p>{t('Броней пока нет.', 'No reservations yet.')}</p>
            )}
            {rows.map((row) => (
              <div
                key={row.id}
                className="p-2 bg-slate-50 rounded-xl break-words"
              >
                {row.date} · {clock(row.hour)} ·{' '}
                {row.resourceName || resource(row.resourceId)} × {row.quantity}
                {row.address && <p>{row.address}</p>}
                <DeliveryPointLink point={row.deliveryPoint} />
                <BouquetChange row={row} disabled={busy} saved={refresh} ended={row.date<today||(row.date===today&&row.hour<Number(new Intl.DateTimeFormat('en-GB',{timeZone:data.zone,hour:'2-digit',hourCycle:'h23'}).format(new Date())))}/>
                <SlotInvoice row={row} disabled={busy} saved={refresh}/>
                {dining&&<VisitAftercare row={row} busy={busy} saved={refresh}/>}
                <VisitBill row={row} disabled={busy} saved={refresh}/>
                <SlotIssue row={row} disabled={busy} saved={refresh} started={row.date<today||(row.date===today&&row.hour<=Number(new Intl.DateTimeFormat('en-GB',{timeZone:data.zone,hour:'2-digit',hourCycle:'h23'}).format(new Date())))} ended={false}/>
                {incidentState(row.status)?null:row.status === 'completed' ? dining?t('Посещение подтверждено','Visit confirmed'):t('Получение подтверждено','Delivery confirmed') :
                 row.status === 'fulfilled' ? (
                   <button type="button" disabled={busy} className="min-h-11 text-teal-900 underline" onClick={async ()=>{
                     if((await askConfirm(t('Подтвердить получение услуги и закрыть заявку? Оплата не изменится.', 'Confirm delivery and close the request? Payment remains unchanged.')))) void submit(row.id,true);
                   }}>{t('Подтвердить получение','Confirm delivery')}</button>
                 ) : row.status === 'cancelled' ? (
                  <p>{t('Отменено', 'Cancelled')}</p>
                ) : (
                  <>
                    <p className="text-teal-800">
                      {t('Подтверждено', 'Confirmed')}
                    </p>
                    {row.date < today ||
                    (row.date === today &&
                      row.hour <=
                        Number(
                          new Intl.DateTimeFormat('en-GB', {
                            timeZone: data.zone,
                            hour: '2-digit',
                            hourCycle: 'h23',
                          }).format(new Date()),
                        )) ? null : cancelId === row.id ? (
                      <div className="flex flex-wrap gap-4">
                        <button
                          type="button"
                          className="min-h-11 text-red-800"
                          onClick={() => void submit(row.id)}
                        >
                          {t('Да, отменить бронь', 'Yes, cancel reservation')}
                        </button>
                        <button
                          type="button"
                          className="min-h-11"
                          onClick={() => setCancelId('')}
                        >
                          {t('Сохранить', 'Keep')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="min-h-11 underline"
                        onClick={() => setCancelId(row.id)}
                      >
                        {t('Отменить бронь', 'Cancel reservation')}
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
            {dining&&data.resources.length>0&&<div className="grid grid-cols-2 gap-3">
              <label>{t('Гостей','Guests')}<input type="number" min={1} max={100} className={field} value={quantity}
                onChange={e=>{if(chosen&&!tableFits(chosen.remaining,Number(e.target.value),chosen.hour,hour))setChoice(undefined);setQuantity(e.target.value)}}/></label>
              <label>{t('Местное время','Local time')}<select className={field} value={hour} onChange={e=>{setChoice(undefined);selectHour(e.target.value)}}>
                <option value="">{t('Любое','Any')}</option>
                {[...new Set<number>(data.tableWindows?.map(s=>s.hour)??data.slots.map(s=>s.hour))].filter(h=>h>=firstHour).sort((a,b)=>a-b).map(h=><option value={h} key={h}>{clock(h)}</option>)}
              </select></label>
            </div>}
            {availableHours.length>0&&<div role="group" aria-label={t('Свободное время','Available times')} className="flex flex-wrap gap-2">
              <p className="w-full text-sm">{t('Свободное время','Available times')} · {data.zone}</p>
              {availableHours.map(h=><button key={h} type="button" aria-pressed={String(h)===hour}
                className="rounded-xl min-h-11 px-3 border aria-pressed:bg-brand aria-pressed:text-white"
                onClick={()=>{setChoice(undefined);selectHour(hour===String(h)?'':String(h))}}>
                {clock(h)}
              </button>)}
            </div>}
            {waiting.length>0&&<details className="rounded-xl bg-mist p-3">
              <summary className="min-h-11 cursor-pointer font-semibold">{t('Лист ожидания на занятое время','Waitlist for unavailable times')}</summary>
              <p>{t('Ресторан получит запрос. Это не бронь и не гарантия места.','The restaurant will receive your request. No table is held or guaranteed.')} · {data.zone}</p>
              {waiting.map(h=>{
                const done=sent.includes([date,h,quantity].join('_'))
                return <button key={h} type="button" className="min-h-11 px-3 mt-2 rounded-xl bg-brand text-white disabled:opacity-50"
                  disabled={done} onClick={()=>void askWaitlist(h)}>
                  {clock(h)} · {done?t('Запрос отправлен','Request sent'):t('Отправить запрос','Request waitlist')}
                </button>
              })}
            </details>}
            {data.cutoff&&<p role="status">{data.pastCutoff?t('Заказы на сегодня закрыты. Выберите другую дату.','Same-day orders are closed. Choose another day.'):t('Заказы на сегодня до','Same-day orders close at')} · {data.cutoff} {data.zone}</p>}
            {!data.resources.length ? (
              <p>
                {t(
                  'Расписание пока не опубликовано. Отправьте обычную заявку.',
                  'No published schedule yet. Send a standard request.',
                )}
              </p>
            ) : !data.slots.some(fits) ? (
              <p>
                {t(
                  dining?'Нет подходящих столиков. Измените время или дату.':'Нет свободного времени. Выберите другую дату.',
                  dining?'No matching tables. Try another time or date.':'No openings. Pick another date.',
                )}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {data.slots.map(
                    (s, i) =>
                      fits(s) && (
                        <button
                          type="button"
                          key={i}
                          aria-pressed={choice === i}
                          onClick={() => setChoice(i)}
                          className="min-h-11 border rounded-xl p-2 break-words aria-pressed:bg-teal-900 aria-pressed:text-white"
                        >
                          {resource(s.resourceId)} · {clock(s.hour)} ·{' '}
                          {t('до', 'up to')} {s.remaining}
                        </button>
                      ),
                  )}
                </div>
                {chosen && (
                  <>
                    {!dining&&<label className="block">
                      {t('Количество', 'Quantity')}{' '}
                      (1–{chosen.remaining})
                      <input
                        className={field}
                        min={1}
                        max={chosen.remaining}
                        type="number"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                      />
                    </label>}
                    <label className="block">
                      {t(
                        'Телефон или email для поставщика',
                        'Phone or email for the supplier',
                      )}
                      <input
                        className={field}
                        maxLength={150}
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                      />
                    </label>
                    {!dining && <>
                      <AddressPresets destinationId={destinationId} onChoose={(address,point)=>{setAddress(address);setPoint(point)}}/>
                      <label className="block">
                        {flowers ? t('Адрес доставки', 'Delivery address') : t('Адрес оказания услуги','Service address')}
                        <input
                          className={field}
                          maxLength={300}
                          value={address}
                          onChange={(e) => {setAddress(e.target.value);setPoint(undefined)}}
                        />
                      </label>
                      {flowers && <p>{t('Укажите адрес или точку на карте.', 'Enter an address or choose a map pin.')}</p>}
                      {address.trim() && address.trim().length < 3 && <p role="alert">{t('Уточните адрес (минимум 3 символа).','Enter at least 3 characters for the address.')}</p>}
                      <DeliveryPointPicker value={point} onChange={setPoint} destinationId={destinationId} />
                    </>}
                    <label className="block">
                      {flowers
                        ? t(
                            'Текст открытки и пожелания',
                            'Gift card and requests',
                          )
                        : t('Пожелания', 'Requests')}
                      <textarea
                        className={field}
                        maxLength={500}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!valid}
                      className="w-full min-h-11 rounded-xl bg-teal-900 text-white disabled:opacity-50"
                      onClick={() => void submit()}
                    >
                      {t('Забронировать время', 'Reserve time')} ·{' '}
                      {clock(chosen.hour)}
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
      </fieldset>
    </dialog>
  );
}


function VisitAftercare({row,busy,saved}:{row:Reservation;busy:boolean;saved:()=>void}){
 const {t}=useLanguage()
 const [rating,rate]=useState(0)
 const [comment,change]=useState('')
 const [sending,send]=useState(false)
 const [error,fail]=useState(false)
 if(row.status==='confirmed'&&row.title){
   const voucher=['One Stop Shop',t('Бронь столика','Table reservation'),row.id,
     row.title,row.date+' · '+clock(row.hour)+' '+(row.zone||''),row.resourceName,
     t('Гостей','Guests')+' · '+row.quantity,
     t('Перед визитом проверьте статус брони. Ваучер не подтверждает оплату.','Check reservation status before visiting. This voucher is not proof of payment.')
   ].filter(Boolean).join('\n')
   return <a download={'table-'+row.id+'.txt'} href={'data:text/plain;charset=utf-8,'+encodeURIComponent(voucher)}
     className="min-h-11 inline-flex items-center text-brand underline">{t('Скачать ваучер на столик','Download table voucher')}</a>
 }
 if(row.reviewed)return <p>{t('Спасибо за отзыв!','Thank you for your review!')}</p>
 if(!row.mayReview)return null
 return <fieldset className="space-y-2" disabled={busy||sending}>
  <legend>{t('Оцените посещение','Rate your visit')}</legend>
  <select aria-label={t('Оценка','Rating')} className={field} value={rating} onChange={e=>rate(Number(e.target.value))}>
   <option value={0}>{t('Выберите оценку','Select rating')}</option>
   {[1,2,3,4,5].map(v=><option key={v} value={v}>{v} / 5</option>)}
  </select>
  <label>{t('Публичный отзыв без личных данных','Public review without personal details')}
   <textarea maxLength={600} className={field} value={comment} onChange={e=>change(e.target.value)}/>
  </label>
  <button type="button" disabled={!rating||comment.trim().length<3} className="min-h-11 text-brand underline disabled:opacity-50"
    onClick={async()=>{
      fail(false);send(true)
      try{await slotCall('review',{id:row.id,rating,comment});saved()}
      catch{fail(true)}finally{send(false)}
    }}>{t('Опубликовать отзыв','Publish review')}</button>
  {error&&<p role="alert">{t('Не удалось опубликовать. Обновите расписание.','Could not publish. Refresh the schedule.')}</p>}
 </fieldset>
}
