import React, { useEffect, useMemo, useState } from 'react';

import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Lock,
  Unlock,
  DollarSign,
  Trash2,
  CheckCircle,
} from 'lucide-react';
import { BookingRecord, CalendarDateOverride, PropertyRateCard } from '../types';
import {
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
  onChangeOverrides?: (nextOverrides: CalendarDateOverride[]) => void;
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
  onChangeOverrides,
  unitOptions,
  activeScopeUnitId = 'all',
  onChangeScopeUnitId,
}: CanonicalCalendarProps) {
  const { lang, t } = useLanguage();
  const { formatPrice } = useCurrency();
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
  const [overrideLabel, setOverrideLabel] = useState<string>('');

  const effectiveUnitId =
    mode === 'host'
      ? activeScopeUnitId && activeScopeUnitId !== 'all'
        ? activeScopeUnitId
        : undefined
      : unitId;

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
      const cleaned = existing.filter((ov) => {
        if (ov.id.startsWith('ical_')) return true;
        const sameScope = (ov.unitId || 'all') === (effectiveUnitId || 'all');
        const overlaps = !(ov.endDate < start || ov.startDate > end);
        return !(sameScope && overlaps);
      });
      onChangeOverrides(cleaned);
      setRangeStart(null);
      setRangeEnd(null);
      return;
    }

    const newOv: CalendarDateOverride = {
      id: `ov_${Date.now()}`,
      startDate: start,
      endDate: end,
      ...(effectiveUnitId ? { unitId: effectiveUnitId } : {}),
      ...(action === 'block'
        ? { blocked: true, label: overrideLabel.trim() || 'Host Blocked' }
        : {
            blocked: false,
            nightlyRate: Math.max(10, Number(customRateInput) || baseNightlyRate || 150),
            label: overrideLabel.trim() || 'Custom Rate',
          }),
    };

    onChangeOverrides([...existing, newOv]);
    setOverrideLabel('');
    setRangeStart(null);
    setRangeEnd(null);
  };

  const overridesList = rateCard?.dateOverrides || [];
  const weekdays = lang === 'ru' ? WEEKDAYS_RU : WEEKDAYS_EN;
  const monthLabel = `${lang === 'ru' ? MONTHS_RU[viewMonth] : MONTHS_EN[viewMonth]} ${viewYear}`;

  return (
    <div
      className={
        isLight
          ? 'bg-mist border border-ink/[0.1] rounded-2xl p-4 space-y-3.5 text-xs text-ink'
          : 'bg-mist border border-ink/[0.1] rounded-xl p-4 space-y-3.5 text-xs'
      }
    >
      {mode==='guest'&&!lockedNights&&<p role="status">{t('Свободные даты пока не подтверждены','Availability not yet confirmed')}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarIcon className={`w-4 h-4 ${isLight ? 'text-brand' : 'text-brand'}`} />
          <div>
            <span className={`font-semibold block ${isLight ? 'text-ink' : 'text-ink'}`}>
              {mode === 'host'
                ? t('Календарь цен и занятости', 'Canonical Platform Calendar')
                : t('Календарь доступности и цен', 'Live Availability & Nightly Rates')}
            </span>
            <span className={`text-[11px] ${isLight ? 'text-muted' : 'text-muted'}`}>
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
          {mode === 'host' && unitOptions && unitOptions.length > 1 && onChangeScopeUnitId && (
            <select
              value={activeScopeUnitId}
              onChange={(e) => onChangeScopeUnitId(e.target.value)}
              className={
                isLight
                  ? 'px-2.5 py-1.5 bg-white border border-ink/[0.14] rounded-lg text-[11px] text-ink'
                  : 'px-2.5 py-1.5 bg-white border border-line rounded-lg text-[11px] text-ink'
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
              className={`px-2 font-medium min-w-0 grow text-center ${
                isLight ? 'text-ink' : 'text-ink'
              }`}
            >
              {monthLabel}
            </span>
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
      <div className={`flex flex-wrap items-center gap-3 text-[10px] ${isLight ? 'text-muted' : 'text-muted'}`}>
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

      {/* Weekday Header */}
      <div
        className={`grid grid-cols-7 gap-1 text-center text-[10px] font-mono uppercase tracking-wider ${
          isLight ? 'text-muted' : 'text-muted'
        }`}
      >
        {weekdays.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="min-h-10 rounded-xl bg-white px-3 py-2 text-sm text-ink" aria-live="polite">
        {inspected && cells.includes(inspected) ? (() => {
          const day = getCanonicalDayInfo(inspected, { baseNightlyRate, rateCard, unitId: effectiveUnitId, bookedMap, lockedNights, unitInventoryCount });
          return <><time dateTime={inspected}>{inspected.split('-').reverse().join('.')}</time> · <strong>{day.status==='booked'?t('Забронировано','Booked'):day.status==='blocked'?t('Закрыто','Blocked'):formatPrice(day.priceUsd)+t(' за ночь',' per night')}</strong></>;
        })() : t('Выберите дату, чтобы увидеть тариф','Select a date to see the rate')}
      </div>
      {/* Day Grid */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((iso, idx) => {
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
              aria-pressed={isRangeEdge || isSelectedRange}
              onFocus={() => inspect(iso)}
              onMouseEnter={() => inspect(iso)}
              disabled={isDisabledGuest}
              onClick={() => { inspect(iso); handleDayClick(iso, info.status); }}
              title={
                info.status === 'booked'
                  ? `Booked${info.guestName ? ` (${info.guestName})` : ''}`
                  : info.status === 'blocked'
                    ? info.label || 'Blocked by host'
                    : `${formatPrice(info.priceUsd)} / night (${info.source})`
              }
              className={`min-w-0 h-14 rounded-xl border px-0.5 py-2 flex flex-col items-center justify-between transition-all ${cellStyle} ${
                isPast && mode === 'guest'
                  ? 'opacity-35 cursor-not-allowed'
                  : isDisabledGuest
                    ? 'opacity-70 cursor-not-allowed'
                    : 'cursor-pointer'
              }`}
            >
              <span className="text-sm leading-none font-semibold tabular-nums">{dayNum}</span>
              <span
                className={`text-[9px] leading-none font-mono truncate max-w-full ${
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
                    : formatPrice(info.priceUsd)}
              </span>
            </button>
          );
        })}
      </div>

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
            <span className={`font-semibold font-mono ${isLight ? 'text-brand' : 'text-brand'}`}>
              {t('Выбрано:', 'Selected:')} {rangeStart}
              {rangeEnd && rangeEnd !== rangeStart
                ? ` → ${rangeEnd} (${diffDaysIso(rangeStart, rangeEnd) + 1} ${t('дн.', 'days')})`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                setRangeStart(null);
                setRangeEnd(null);
              }}
              className={`text-[11px] cursor-pointer ${
                isLight ? 'text-muted hover:text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {t('Снять выбор', 'Clear')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-4 relative">
              <DollarSign
                className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${
                  isLight ? 'text-brand' : 'text-brand'
                }`}
              />
              <input
                type="number"
                min={10}
                value={customRateInput}
                onChange={(e) => setCustomRateInput(e.target.value)}
                placeholder={t('USD / ночь', 'USD / night')}
                className={
                  isLight
                    ? 'w-full pl-7 pr-2.5 py-1.5 bg-mist border border-ink/[0.14] rounded-lg font-mono text-ink'
                    : 'w-full pl-7 pr-2.5 py-1.5 bg-mist border border-line rounded-lg font-mono text-ink'
                }
              />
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
                onClick={() => applyHostOverride('price')}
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
          <span className={`text-[11px] font-medium block ${isLight ? 'text-muted' : 'text-muted'}`}>
            {t('Активные правила и блокировки календаря', 'Active Calendar Rules & Blocks')} ({overridesList.length})
          </span>
          <div className="max-h-32 overflow-y-auto space-y-1">
            {overridesList.map((ov) => (
              <div
                key={ov.id}
                className={
                  isLight
                    ? 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-line text-[11px]'
                    : 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-ink/[0.06] text-[11px]'
                }
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className={`font-mono ${isLight ? 'text-ink' : 'text-ink'}`}>
                    {ov.startDate} → {ov.endDate}
                  </span>
                  {ov.blocked ? (
                    <span className={`font-semibold ${isLight ? 'text-[#C53030]' : 'text-[#C53030]'}`}>
                      {t('Закрыто', 'Blocked')}
                    </span>
                  ) : (
                    <span className={`font-mono font-semibold ${isLight ? 'text-ochre' : 'text-brand'}`}>
                      ${ov.nightlyRate}/nt
                    </span>
                  )}
                  {ov.label && (
                    <span className={`truncate ${isLight ? 'text-muted' : 'text-muted'}`}>
                      · {ov.label}
                    </span>
                  )}
                  {ov.unitId && (
                    <span className={`text-[10px] font-mono ${isLight ? 'text-brand' : 'text-[#1D5FA8]'}`}>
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
