import {validThb,formatThb} from '../domain/seasonRules';
import WeekBookingBars from './WeekBookingBars';
import React, { useEffect, useMemo, useState } from 'react';

import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Lock,
  Unlock,
  Trash2,
  CheckCircle,
} from 'lucide-react';
import { BookingRecord, CalendarDateOverride, PropertyRateCard } from '../types';
import {
  clearCalendarRange,
  buildBookedDatesMap,
  buildMonthGrid,
  diffDaysIso,
  getCanonicalDayInfo,
  toIsoDate,
} from '../utils/pricingCalendar';
import { useCurrency } from '../currency';
import { useLanguage } from '../i18n';

interface CanonicalCalendarProps {
  mode: 'host' | 'guest';
  tone?: 'light' | 'dark';
  propertyId?: string;
  baseNightlyRate: number;
  rateCard?: PropertyRateCard;
  bookings?: BookingRecord[];
  unitId?: string;
  unitName?: string;
  unitInventoryCount?: number;
  lockedNights?:Set<string>;
  // Guest selection props
  selectedCheckIn?: string;
  selectedCheckOut?: string;
  onSelectGuestRange?: (checkIn: string, checkOut: string) => void;
  // Host override editing props
  onBahtRates?: (rates:NonNullable<PropertyRateCard["bahtRates"]>)=>void;
  onChangeOverrides?: (nextOverrides: CalendarDateOverride[]) => void | false;
  unitOptions?: Array<{ id: string; label: string }>;
  activeScopeUnitId?: string;
  onChangeScopeUnitId?: (unitId: string) => void;
}

const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_RU = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

export default function CanonicalCalendar({
  mode,
  tone = 'light',
  propertyId,
  baseNightlyRate,
  rateCard,
  bookings = [],
  unitId,
  unitName,
  unitInventoryCount = 1,
  lockedNights,
  selectedCheckIn,
  selectedCheckOut,
  onSelectGuestRange,
  onBahtRates,
  onChangeOverrides,
  unitOptions,
  activeScopeUnitId = 'all',
  onChangeScopeUnitId,
}: CanonicalCalendarProps) {
  const { lang, t } = useLanguage();
  const { formatPrice, currency, convertFromUsd } = useCurrency();
  const shortRate=(price:number,baht?:number)=>{
    const value=displayCurrency==="THB"&&baht?baht:convertFromUsd(price,displayCurrency);
    if(displayCurrency==='THB'&&value<1000)return formatThb(value);
    if(value<1000)return formatPrice(price);
    const divisor=value>=1000000?1000000:1000;
    return (value/divisor).toLocaleString(lang==='ru'?'ru':'en',{maximumFractionDigits:1})+(divisor===1000?'k':'M');
  };
  const isLight = tone === 'light';

  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const initialDate = useMemo(() => {
    if (selectedCheckIn && /^\d{4}-\d{2}-\d{2}/.test(selectedCheckIn)) {
      const [y, m] = selectedCheckIn.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [selectedCheckIn]);

  const [inspected, inspect] = useState<string | null>(null);
  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.month);

  // Interactive range selection state
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const [rangeEnd, setRangeEnd] = useState<string | null>(null);

  // Host override editor fields
  const [customRateInput, setCustomRateInput] = useState<string>(String(baseNightlyRate || 200));
  const [baht,setBaht]=useState(currency==='THB');
  const [annual,setAnnual]=useState(false);
  const [adjust,setAdjust]=useState(false);
  const [season,setSeason]=useState<CalendarDateOverride['seasonKey']>();
  const [weekly,setWeekly]=useState('');
  const [monthly,setMonthly]=useState('');
  const seasons={green:t('Низкий','Low'),shoulder:t('Переходный','Shoulder'),high:t('Высокий','High'),peak:t('Пиковый','Peak')};
  const invalidPrice=!customRateInput.trim()||!Number.isFinite(+customRateInput)||(adjust?(+customRateInput < -95||+customRateInput>500):baht?!validThb(+customRateInput):+customRateInput<10)||[weekly,monthly].some(x=>!(+x>=0&&+x<=95));
  const [overrideLabel, setOverrideLabel] = useState<string>('');

  const effectiveUnitId =
    mode === 'host'
      ? activeScopeUnitId && activeScopeUnitId !== 'all'
        ? activeScopeUnitId
        : undefined
      : unitId;

  const nativeRates=rateCard?.bahtRates??[];
  const native=nativeRates.find(r=>r.unitId===effectiveUnitId);
  const displayCurrency=mode==='host'&&(native||nativeRates.some(r=>!r.unitId))?'THB':currency;
  const otherRates=nativeRates.filter(r=>r.unitId!==effectiveUnitId);
  const bookedMap = useMemo(
    () =>
      buildBookedDatesMap({
        bookings,
        propertyId,
        unitName,unitId:effectiveUnitId,
        prepBufferDays: rateCard?.prepBufferDays ?? 0,
        unitInventoryCount,
      }),
    [bookings, propertyId, unitName, effectiveUnitId, rateCard?.prepBufferDays, unitInventoryCount]
  );

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const rangeCrossesTaken = (start: string, end: string): boolean => {
    const d = new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)));
    for (let i = 0; i < 400; i++) {
      const iso = toIsoDate(d);
      if (iso >= end) return false;
      const info = getCanonicalDayInfo(iso, { baseNightlyRate, rateCard, unitId, bookedMap, lockedNights, unitInventoryCount });
      if (info.status !== 'available') return true;
      d.setDate(d.getDate() + 1);
    }
    return false;
  };

  const handleDayClick = (iso: string, status: 'available' | 'booked' | 'blocked') => {
    if (mode === 'guest') {
      if (iso < todayIso || status !== 'available') return;
      if (!rangeStart || (rangeStart && rangeEnd)) {
        setRangeStart(iso);
        setRangeEnd(null);
      } else {
        const start = iso < rangeStart ? iso : rangeStart;
        const end = iso < rangeStart ? rangeStart : iso;
        if (start !== end && rangeCrossesTaken(start, end)) {
          // A range may not jump over someone else's nights: restart from the clicked day.
          setRangeStart(iso);
          setRangeEnd(null);
          return;
        }
        if (start === end) {
          // Clicking same day selects 1 night (check-out = next day)
          const nextDay = new Date(
            Number(start.slice(0, 4)),
            Number(start.slice(5, 7)) - 1,
            Number(start.slice(8, 10)) + 1
          );
          const nextIso = toIsoDate(nextDay);
          setRangeStart(start);
          setRangeEnd(nextIso);
          onSelectGuestRange?.(start, nextIso);
        } else {
          setRangeStart(start);
          setRangeEnd(end);
          onSelectGuestRange?.(start, end);
        }
      }
      return;
    }

    // Host mode: select single day or range to block/unblock/override price
    if (!rangeStart || (rangeStart && rangeEnd)) {
      const current=getCanonicalDayInfo(iso,{baseNightlyRate,rateCard,unitId:effectiveUnitId});
      setAdjust(false);
      setAnnual(false);
      setBaht(current.priceThb!=null||currency==='THB');
      setCustomRateInput(String(current.priceThb??(currency==='THB'?convertFromUsd(current.priceUsd,'THB',true):current.priceUsd)));
      setWeekly('');setMonthly('');setSeason(undefined);setOverrideLabel('');
      setRangeStart(iso);
      setRangeEnd(null);
    } else {
      if (iso < rangeStart) {
        setRangeStart(iso);
        setRangeEnd(rangeStart);
      } else {
        setRangeEnd(iso);
      }
    }
  };

  const activeStart = mode === 'guest' ? rangeStart || selectedCheckIn || null : rangeStart;
  const activeEnd = mode === 'guest' ? rangeEnd || selectedCheckOut || null : rangeEnd || rangeStart;

  const applyHostOverride = (action: 'price' | 'block' | 'reset') => {
    if (!onChangeOverrides || !rangeStart) return;
    const start = rangeStart;
    const end = rangeEnd && rangeEnd >= rangeStart ? rangeEnd : rangeStart;
    const existing = rateCard?.dateOverrides || [];

    if (action === 'reset') {
      const cleaned=clearCalendarRange(existing,start,end,effectiveUnitId);
      if(onChangeOverrides(cleaned)===false)return;
      setRangeStart(null);
      setRangeEnd(null);
      return;
    }

    if(action==='price'&&invalidPrice)return;
    const newOv: CalendarDateOverride = {
      id: `ov_${Date.now()}`,
      startDate: start,
      endDate: end,
      ...(effectiveUnitId ? { unitId: effectiveUnitId } : {}),
      ...(action === 'block'
        ? { blocked: true, label: overrideLabel.trim() || 'Host Blocked' }
        : {
            blocked: false,
            ...(annual?{annual:true}:{}),
            ...(adjust?{adjustmentPct:+customRateInput}:baht?{nightlyThb:+customRateInput}:{nightlyRate:Math.round(+customRateInput)}),
            ...(weekly!==''?{weeklyPct:+weekly}:{}),
            ...(monthly!==''?{monthlyPct:+monthly}:{}),
            ...(season?{seasonKey:season}:{}),
            label: overrideLabel.trim() || (season?seasons[season]:t('Особый тариф','Custom rate')),
          }),
    };

    if(onChangeOverrides([...existing, newOv])===false)return;
    setOverrideLabel('');
    setRangeStart(null);
    setRangeEnd(null);
  };

  const overridesList = rateCard?.dateOverrides || [];
  const weekdays = lang === 'ru' ? WEEKDAYS_RU : WEEKDAYS_EN;
  const monthLabel = `${lang === 'ru' ? MONTHS_RU[viewMonth] : MONTHS_EN[viewMonth]} ${viewYear}`;

  return (
    <div
      className="stay-calendar min-w-0 rounded-2xl bg-mist border border-line text-ink text-sm space-y-3"
    >
      {mode==='guest'&&!lockedNights&&<p role="status">{t('Свободные даты пока не подтверждены','Availability not yet confirmed')}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarIcon className={`size-5 shrink-0 ${isLight ? 'text-brand' : 'text-brand'}`} />
          <div>
            <span className={`font-semibold text-lg leading-snug block ${isLight ? 'text-ink' : 'text-ink'}`}>
              {mode === 'host'
                ? t('Календарь цен и занятости', 'Rates and availability')
                : t('Календарь доступности и цен', 'Live Availability & Nightly Rates')}
            </span>
            <span className={`text-xs ${isLight ? 'text-muted' : 'text-muted'}`}>
              {mode === 'host'
                ? t(
                    'Выберите день или период, чтобы задать особую цену или закрыть даты. Брони гостей появляются здесь сами.',
                    'Click a date or range to set custom rates or block dates. Live bookings sync automatically.'
                  )
                : t(
                    'Выберите дату заезда и выезда прямо в календаре — цены учитывают сезон и выходные.',
                    'Pick check-in and check-out dates — nightly rates reflect season, weekends & custom pricing.'
                  )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full [&>select]:w-full [&>div]:max-w-full [&>div]:justify-between [&>div]:grow [&_button]:min-h-11 [&_button]:min-w-11">
          {mode === 'host' && unitOptions && unitOptions.length > 0 && onChangeScopeUnitId && (
            <select
              aria-label={t('Область календаря','Calendar scope')}
              value={activeScopeUnitId}
              onChange={(e) => {setRangeStart(null);setRangeEnd(null);onChangeScopeUnitId(e.target.value)}}
              className={
                isLight
                  ? 'px-2.5 py-1.5 bg-white border border-ink/[0.14] rounded-lg text-xs text-ink'
                  : 'px-2.5 py-1.5 bg-white border border-line rounded-lg text-xs text-ink'
              }
            >
              <option value="all">{t('Весь объект', 'All Units (Property-wide)')}</option>
              {unitOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          )}

          <div
            className={
              isLight
                ? 'inline-flex items-center gap-1 bg-white border border-ink/[0.1] rounded-lg p-0.5'
                : 'inline-flex items-center gap-1 bg-white border border-ink/[0.1] rounded-lg p-0.5'
            }
          >
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label={t('Предыдущий месяц', 'Previous month')}
              className={
                isLight
                  ? 'p-1.5 text-muted hover:text-ink cursor-pointer'
                  : 'p-1.5 text-muted hover:text-ink cursor-pointer'
              }
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span
              className={`px-1 font-semibold min-w-0 grow text-center ${
                isLight ? 'text-ink' : 'text-ink'
              }`}
            >
              {monthLabel} · {displayCurrency}
            </span>
            <button type="button" className="text-brand px-1 py-2 text-xs" onClick={()=>{
              setViewMonth(Number(todayIso.slice(5,7))-1);
              setViewYear(Number(todayIso.slice(0,4)));
              inspect(todayIso);
            }}>{t('Сегодня','Today')}</button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label={t('Следующий месяц', 'Next month')}
              className={
                isLight
                  ? 'p-1.5 text-muted hover:text-ink cursor-pointer'
                  : 'p-1.5 text-muted hover:text-ink cursor-pointer'
              }
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className={`flex flex-wrap items-center gap-3 text-xs ${isLight ? 'text-muted' : 'text-muted'}`}>
        <span className="inline-flex items-center gap-1">
          <span
            className={
              isLight
                ? 'w-2.5 h-2.5 rounded-sm bg-white border border-ink/20'
                : 'w-2.5 h-2.5 rounded-sm bg-white border border-ink/20'
            }
          />
          {t('Свободно', 'Available')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className={
              isLight
                ? 'w-2.5 h-2.5 rounded-sm bg-[#C89B3C]/20 border border-ochre'
                : 'w-2.5 h-2.5 rounded-sm bg-brand/25 border border-brand'
            }
          />
          {t('Особая цена / выходные', 'Custom / Weekend')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className={
              isLight
                ? 'w-2.5 h-2.5 rounded-sm bg-[#ECF7F2] border border-confirmed'
                : 'w-2.5 h-2.5 rounded-sm bg-emerald-500/25 border border-emerald-400'
            }
          />
          {t('Забронировано', 'Booked')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className={
              isLight
                ? 'w-2.5 h-2.5 rounded-sm bg-[#FDECEC] border border-[#C53030]/60'
                : 'w-2.5 h-2.5 rounded-sm bg-rose-500/20 border border-rose-400/60'
            }
          />
          {t('Закрыто владельцем', 'Blocked')}
        </span>
      </div>

      <div className="min-h-14 rounded-xl bg-white px-3 py-2 text-sm text-ink content-center" aria-live="polite">
        {inspected && cells.includes(inspected) ? (() => {
          const day = getCanonicalDayInfo(inspected, { baseNightlyRate, rateCard, unitId: effectiveUnitId, bookedMap, lockedNights, unitInventoryCount });
          return <><time dateTime={inspected}>{inspected.split('-').reverse().join('.')}</time> · <strong>{day.status==='booked'?t('Забронировано','Booked'):day.status==='blocked'?t('Закрыто','Blocked'):(day.priceThb&&displayCurrency==='THB'?formatThb(day.priceThb):formatPrice(day.priceUsd,displayCurrency))+t(' за ночь',' per night')}</strong>{day.status==="available"&&day.label&&mode==="host"&&" · "+day.label}</>;
        })() : t('Выберите дату, чтобы увидеть тариф','Select a date to see the rate')}
      </div>
      {/* Weekday Header */}
      <div
        className={`grid grid-cols-7 gap-1 text-center text-xs font-semibold ${
          isLight ? 'text-muted' : 'text-muted'
        }`}
      >
        {weekdays.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      {/* Day grid. The booking lane belongs to the week, not to a single day. */}
      <div className="grid gap-1">
        {Array.from({length:cells.length/7},(_,index)=>{
          const week=cells.slice(index*7,index*7+7);
          return <div key={week.join(',')+effectiveUnitId} className="grid grid-cols-7 min-w-0 gap-1">
          {week.map((iso, idx) => {
          if (!iso) {
            return <div key={`empty_${idx}`} className="h-12 rounded-lg bg-transparent" />;
          }

          const info = getCanonicalDayInfo(iso, {
            baseNightlyRate,
            rateCard,
            unitId: effectiveUnitId,
            bookedMap,
            lockedNights,
            unitInventoryCount,
          });
          const dayNum = Number(iso.slice(8, 10));
          const isPast = iso < todayIso;
          const isSelectedRange = Boolean(
            activeStart &&
              activeEnd &&
              iso >= activeStart &&
              (mode === 'guest' ? iso < activeEnd || iso === activeStart : iso <= activeEnd)
          );
          const isRangeEdge = iso === activeStart || iso === activeEnd;
          const isDisabledGuest = mode === 'guest' && (isPast || info.status !== 'available');

          let cellStyle = isLight
            ? 'bg-white border-ink/[0.1] text-ink hover:border-brand'
            : 'bg-white border-line text-ink hover:border-brand/70';
          if (info.status === 'booked') {
            cellStyle = isLight
              ? 'bg-[#ECF7F2] border-confirmed/35 text-confirmed'
              : 'bg-emerald-500/15 border-emerald-500/40 text-confirmed';
          } else if (info.status === 'blocked') {
            cellStyle = isLight
              ? 'bg-[#FDECEC] border-[#C53030]/30 text-[#C53030]/85 line-through'
              : 'bg-rose-500/12 border-rose-500/35 text-[#C53030]/80 line-through';
          } else if (info.source === 'override') {
            cellStyle = isLight
              ? 'bg-[#C89B3C]/12 border-ochre/45 text-ink'
              : 'bg-brand/15 border-brand/50 text-ink';
          } else if (info.source === 'weekend') {
            cellStyle = isLight
              ? 'bg-[#FAF3E3] border-brand/35 text-ink'
              : 'bg-amber-500/10 border-amber-500/25 text-ink';
          }

          if (isRangeEdge) {
            cellStyle = isLight
              ? 'bg-brand border-brand text-white font-bold shadow-xs'
              : 'bg-brand border-ink text-white font-bold shadow';
          } else if (isSelectedRange) {
            cellStyle = isLight
              ? 'bg-brand/[0.12] border-brand/50 text-ink'
              : 'bg-brand/25 border-brand text-ink';
          }

          return (
            <button
              key={iso}
              type="button"
              aria-current={iso === todayIso ? "date" : undefined}
              aria-pressed={isRangeEdge || isSelectedRange}
              onFocus={() => inspect(iso)}
              onMouseEnter={() => inspect(iso)}
              disabled={isDisabledGuest}
              onClick={() => { inspect(iso); handleDayClick(iso, info.status); }}
              title={
                info.status === 'booked'
                  ? `Booked${mode==='host' && info.guestName ? ` (${info.guestName})` : ''}`
                  : info.status === 'blocked'
                    ? info.label || 'Blocked by host'
                    : `${displayCurrency==="THB"&&info.priceThb?formatThb(info.priceThb):formatPrice(info.priceUsd,displayCurrency)} / night (${info.source})`
              }
              className={`min-w-0 min-h-16 rounded-xl border px-0.5 py-2 flex flex-col items-center justify-between ${cellStyle} ${
                isPast && mode === 'guest'
                  ? 'opacity-60 cursor-not-allowed'
                  : isDisabledGuest
                    ? 'opacity-70 cursor-not-allowed'
                    : 'cursor-pointer'
              }`}
            >
              <span className="text-base leading-none font-semibold tabular-nums">{dayNum}</span>
              <span
                className={`calendar-rate leading-tight tabular-nums max-w-full break-all ${
                  isRangeEdge
                    ? isLight
                      ? 'text-white/95'
                      : 'text-white'
                    : info.status === 'booked'
                      ? isLight
                        ? 'text-confirmed font-medium'
                        : 'text-confirmed'
                      : info.status === 'blocked'
                        ? isLight
                          ? 'text-[#C53030]'
                          : 'text-[#C53030]'
                        : info.source === 'override'
                          ? isLight
                            ? 'text-ochre font-semibold'
                            : 'text-brand font-semibold'
                          : isLight
                            ? 'text-muted'
                            : 'text-muted'
                }`}
              >
                {info.status === 'booked'
                  ? t('Бронь', 'Booked')
                  : info.status === 'blocked'
                    ? t('Закр.', 'Off')
                    : shortRate(info.priceUsd,info.priceThb)}
              </span>
            </button>
          );
          })}
          {mode==='host' && <WeekBookingBars cells={week} occupied={bookedMap} units={unitOptions}/>}
          </div>;
        })}
      </div>

      {mode==='host'&&onBahtRates&&<details key={effectiveUnitId??'all'} className="p-3 border rounded-xl text-sm">
        <summary className="cursor-pointer">{t('Базовая цена в батах','Base rate in baht')} · {native?formatThb(native.nightly):t('Не задана','Not set')}</summary>
        <p className="my-2">{t('Для выбранной строки заменяет стандартные цены и сезонные ставки в USD. Цены на конкретные даты сохраняют приоритет.','Replaces USD defaults and seasons for this scope. Date rules still take priority.')}</p>
        <div key={JSON.stringify(native)} className="grid grid-cols-2 gap-2">
          <label>{t('За ночь, ฿','Night, ฿')}<input className="w-full border p-2 rounded-lg" type="number" step="0.01" min="1" defaultValue={native?.nightly}/></label>
          <label>{t('Выходные, ฿','Weekend, ฿')}<input className="w-full border p-2 rounded-lg" type="number" step="0.01" min="1" defaultValue={native?.weekend}/></label>
          <button type="button" className="bg-brand text-white p-2 rounded-lg" onClick={e=>{
            const [n,w]=Array.from(e.currentTarget.parentElement!.querySelectorAll('input')) as HTMLInputElement[];
            if(!validThb(+n.value)||(w.value&&!validThb(+w.value)))return alert(t('Укажите цену от 1 до 8 000 000 ฿ с точностью до сатанга.','Enter 1–8,000,000 THB with up to two decimals.'));
            onBahtRates([...otherRates,{...(effectiveUnitId?{unitId:effectiveUnitId}:{}),nightly:+n.value,...(w.value?{weekend:+w.value}:{})}])
          }}>{t('Применить','Apply')}</button>
          {native&&<button type="button" onClick={()=>onBahtRates(otherRates)}>{t('Снять тариф','Remove rate')}</button>}
        </div>
      </details>}
      {/* HOST RANGE ACTION BAR */}
      {mode === 'host' && rangeStart && onChangeOverrides && (
        <div
          className={
            isLight
              ? 'p-3 rounded-xl bg-white border border-brand/35 space-y-2.5'
              : 'p-3 rounded-xl bg-white border border-brand/40 space-y-2.5'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`font-semibold tabular-nums ${isLight ? 'text-brand' : 'text-brand'}`}>
              {t('Выбрано:', 'Selected:')} {lang==='ru'?rangeStart.split('-').reverse().join('.'):rangeStart}
              {rangeEnd && rangeEnd !== rangeStart
                ? ` → ${lang==='ru'?rangeEnd.split('-').reverse().join('.'):rangeEnd} (${diffDaysIso(rangeStart, rangeEnd) + 1} ${t('дн.', 'days')})`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                setRangeStart(null);
                setRangeEnd(null);
              }}
              className={`text-xs cursor-pointer ${
                isLight ? 'text-muted hover:text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {t('Снять выбор', 'Clear')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-12 grid grid-cols-2 gap-2 text-xs [&_input]:w-full [&_input]:border [&_input]:rounded-lg [&_input]:p-2 [&_label]:min-w-0">
              <select className="min-w-0" aria-label={t('Сезон','Season')} value={season??''} onChange={e=>setSeason(e.target.value as CalendarDateOverride['seasonKey'])}>
                <option value="">{t('Особые даты','Custom dates')}</option>
                {Object.entries(seasons).map(([key,name])=><option key={key} value={key}>{name}</option>)}
              </select>
              <select className="min-w-0" aria-label={t('Расчёт цены','Pricing')} value={adjust?'pct':'fixed'} onChange={e=>{setAdjust(e.target.value==='pct');setCustomRateInput('')}}>
                <option value="fixed">{t('Цена за ночь','Nightly rate')}</option><option value="pct">{t('Изменение, %','Adjustment, %')}</option>
              </select>
              {!adjust&&<select className="col-span-2 p-2 border rounded-lg" aria-label={t('Валюта тарифа','Rate currency')} value={baht?'THB':'USD'} onChange={e=>{setBaht(e.target.value==='THB');setCustomRateInput('')}}><option>THB</option><option>USD</option></select>}
              <label className="col-span-2 flex items-center gap-2"><input style={{width:18,height:18}} type="checkbox" checked={annual} onChange={e=>setAnnual(e.target.checked)}/>{t('Повторять тариф ежегодно','Repeat rate annually')}</label>
              <label className="col-span-2">{adjust?t('К сезонной цене с учётом выходных, от −95 до +500 %','Season/weekend adjustment, −95 to +500 %'):baht?t('За ночь, THB','Per night, THB'):t('За ночь, USD (от 10)','Per night, USD (min 10)')}
                <input type="number" step="any" value={customRateInput} onChange={e=>setCustomRateInput(e.target.value)}/>
              </label>
              <label>{t('От 7 ночей, %','7+ nights, %')}<input type="number" step="any" placeholder={t('По умолчанию','Default')} value={weekly} onChange={e=>setWeekly(e.target.value)}/></label>
              <label>{t('От 28 ночей, %','28+ nights, %')}<input type="number" step="any" placeholder={t('По умолчанию','Default')} value={monthly} onChange={e=>setMonthly(e.target.value)}/></label>
              {!invalidPrice&&!adjust&&!baht&&<p className="col-span-2">{t('После округления за ночь','Rounded nightly rate')} · {formatPrice(Math.round(+customRateInput))}</p>}
              <p className="col-span-2">{t('Скидка 0–95 % только на выбранные ночи. Новое правило заменяет предыдущее на этих датах. Закрытые даты остаются закрытыми. Сохраните объект после изменений.','Discount 0–95% on selected nights only. Latest rule replaces previous pricing. Closed nights stay closed. Save the listing after editing.')}</p>
            </div>
            <input
              type="text"
              maxLength={40}
              value={overrideLabel}
              onChange={(e) => setOverrideLabel(e.target.value)}
              placeholder={t('Подпись (Новый год, ремонт…)', 'Label (New Year, Owner stay...)')}
              className={
                isLight
                  ? 'sm:col-span-4 px-2.5 py-1.5 bg-mist border border-ink/[0.14] rounded-lg text-ink'
                  : 'sm:col-span-4 px-2.5 py-1.5 bg-mist border border-line rounded-lg text-ink'
              }
            />
            <div className="sm:col-span-4 flex items-center gap-1.5">
              <button
                type="button"
                disabled={invalidPrice||(annual&&!!rangeEnd&&diffDaysIso(rangeStart,rangeEnd)>=365)} onClick={() => applyHostOverride('price')}
                className={
                  isLight
                    ? 'flex-1 px-2.5 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer'
                    : 'flex-1 px-2.5 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer'
                }
              >
                <CheckCircle className="w-3 h-3" />
                <span>{t('Цена', 'Set Rate')}</span>
              </button>
              <button
                type="button"
                onClick={() => applyHostOverride('block')}
                className={
                  isLight
                    ? 'px-2.5 py-1.5 bg-[#FDECEC] hover:bg-[#FBD8D8] border border-[#C53030]/35 text-[#C53030] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer'
                    : 'px-2.5 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-[#C53030] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer'
                }
              >
                <Lock className="w-3 h-3" />
                <span>{t('Закрыть', 'Block')}</span>
              </button>
              <button
                type="button"
                onClick={() => applyHostOverride('reset')}
                title={t('Сбросить на базовый тариф', 'Reset to default seasonal rate')}
                className={
                  isLight
                    ? 'p-1.5 bg-wash hover:bg-[#E7E2D8] text-ink rounded-lg cursor-pointer'
                    : 'p-1.5 bg-wash hover:bg-[#E9E4DA] text-[#424950] rounded-lg cursor-pointer'
                }
              >
                <Unlock className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HOST ACTIVE OVERRIDES LIST */}
      {mode === 'host' && overridesList.length > 0 && onChangeOverrides && (
        <div className={`pt-2 border-t space-y-1.5 ${isLight ? 'border-line' : 'border-ink/[0.06]'}`}>
          <span className={`text-xs font-medium block ${isLight ? 'text-muted' : 'text-muted'}`}>
            {t('Активные правила и блокировки календаря', 'Active Calendar Rules & Blocks')} ({overridesList.length})
          </span>
          <div className="max-h-32 overflow-y-auto space-y-1">
            {overridesList.map((ov) => (
              <div
                key={ov.id}
                className={
                  isLight
                    ? 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-line text-xs'
                    : 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-ink/[0.06] text-xs'
                }
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className={`tabular-nums ${isLight ? 'text-ink' : 'text-ink'}`}>
                    {ov.startDate} → {ov.endDate} {ov.annual&&t('ежегодно','yearly')}
                  </span>
                  {ov.blocked ? (
                    <span className={`font-semibold ${isLight ? 'text-[#C53030]' : 'text-[#C53030]'}`}>
                      {t('Закрыто', 'Blocked')}
                    </span>
                  ) : (
                    <span className={`tabular-nums font-semibold ${isLight ? 'text-ochre' : 'text-brand'}`}>
                      {ov.nightlyThb!=null?ov.nightlyThb+' ฿':ov.adjustmentPct!=null?ov.adjustmentPct+'%':formatPrice(ov.nightlyRate??0)}
                      {ov.weeklyPct!=null&&' · 7+ −'+ov.weeklyPct+'%'}
                      {ov.monthlyPct!=null&&' · 28+ −'+ov.monthlyPct+'%'}
                    </span>
                  )}
                  {ov.label && (
                    <span className={`truncate ${isLight ? 'text-muted' : 'text-muted'}`}>
                      · {ov.label}
                    </span>
                  )}
                  {ov.unitId && (
                    <span className={`text-xs tabular-nums ${isLight ? 'text-brand' : 'text-[#1D5FA8]'}`}>
                      [{unitOptions?.find((u) => u.id === ov.unitId)?.label || ov.unitId}]
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={t('Удалить правило', 'Delete rule')+' '+ov.startDate+' – '+ov.endDate}
                  onClick={() => {
                    if (ov.id.startsWith('ical_') && !window.confirm(t('Снять блокировку внешнего календаря?', 'Remove this external calendar block?'))) return;
                    onChangeOverrides(overridesList.filter((item) => item.id !== ov.id));
                  }}
                  className={isLight ? 'text-[#C53030] hover:opacity-75 cursor-pointer shrink-0' : 'text-[#C53030] hover:text-[#C53030] cursor-pointer shrink-0'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
