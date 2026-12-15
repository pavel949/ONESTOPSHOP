import { askConfirm } from './ConfirmDialog';
import { useState } from 'react';
import { useLanguage } from '../i18n';
import { maxCalendarBytes, readIcal, replaceSnapshot, type CalendarSource } from '../domain/ical';
import type { CalendarDateOverride } from '../types';

type Props = {
  overrides: CalendarDateOverride[];
  unitId: string;
  capacity: number;
  onChange: (rows: CalendarDateOverride[])=>void;
};

export default function IcalImport(props: Props) {
  return <div key={props.unitId}><Importer {...props}/></div>;
}

function Importer({overrides,unitId,capacity,onChange}: Props) {
  const {t}=useLanguage();
  const [source,setSource]=useState<CalendarSource>('Airbnb');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [snapshot,setSnapshot]=useState<ReturnType<typeof readIcal>>();
  if(capacity !== 1) return <p>{t('Импорт iCal доступен для одной квартиры. У группы квартир общий календарь.','Import requires a single apartment. A unit group shares one calendar.')}</p>;

  async function read(file:File) {
    setBusy(true);
    setMessage('');
    setSnapshot(undefined);
    try {
      if (file.size>maxCalendarBytes) throw Error('size');
      const blocks=readIcal(await file.text(),new Date().toISOString().slice(0,10));
      replaceSnapshot(overrides,unitId,source,blocks,capacity);
      setSnapshot(blocks);
    } catch(err) {
      setMessage(err instanceof Error && err.message==='limit'
        ? t('Превышен лимит 365 исключений. Даты не изменены.','Over 365 exceptions. No dates changed.')
        : t('Проверьте файл .ics до 512 КБ. Только целые дни без повторов на 3 года. Собственный экспорт не принимается.','Use an external .ics file up to 512 KB, all-day events without recurrence within three years.'));
    } finally {setBusy(false)}
  }
  const existing=overrides.filter(o=>o.unitId===unitId&&o.id.startsWith('ical_'+source+'_'));
  return <details className="text-sm rounded-xl border p-3 space-y-3">
    <summary className="cursor-pointer font-semibold">{t('Импорт занятых дат из .ics','Import unavailable dates from .ics')}</summary>
    <p>{t('Загружайте полный календарь вручную после каждого изменения. Он заменит прежние блокировки выбранного канала для этой квартиры. Проверьте пересечения с бронями.','Upload a complete calendar manually after each change. It replaces prior blocks for this channel and apartment. Check for booking conflicts.')}</p>
    <label>{t('Канал','Channel')} <select className="border rounded p-2" disabled={busy} value={source} onChange={e=>{
      setSource(e.target.value as CalendarSource);setSnapshot(undefined);setMessage('');
    }}>
      <option>Airbnb</option><option>Booking</option><option value="Other">{t('Другой','Other')}</option>
    </select></label>
    <input aria-label={t('Внешний календарь','External calendar')} type="file" className="block max-w-full" accept=".ics,text/calendar" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0];e.target.value='';if(file)void read(file);
    }}/>
    {snapshot&&<div>
      <p>{t('Старых интервалов','Prior intervals')} · {existing.length} → {snapshot.length}</p>
      <p>{t('Закрытые ночи включительно','Blocked nights inclusive')}</p>
      <ul className="max-h-36 overflow-auto">{snapshot.map(b=><li key={b.startDate}>{b.startDate} — {b.endDate}</li>)}</ul>
      {!snapshot.length&&<p className="text-red-800">{t('Нет занятых ночей. Все прежние блокировки этого канала будут сняты.','No busy nights. All prior blocks for this channel will be removed.')}</p>}
      <button type="button" className="rounded-lg bg-teal-900 text-white p-3" onClick={async ()=>{
        if(existing.length&&!(await askConfirm(t('Заменить закрытые даты этого канала?','Replace blocked dates for this channel?'))))return;
        try{
          onChange(replaceSnapshot(overrides,unitId,source,snapshot,capacity).next);
          setMessage(t('Даты перенесены в черновик. Сохраните объект.','Draft updated. Save the listing.'));
          setSnapshot(undefined);
        }catch{setMessage(t('Проверьте лимит 365 исключений.','Check the 365 exception limit.'))}
      }}>{t('Применить в черновике','Apply to draft')}</button>
    </div>}
    <p role="status">{busy?'…':message}</p>
  </details>;
}
