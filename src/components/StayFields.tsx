import {useRef,useState,type KeyboardEvent,type MouseEvent} from 'react'
import {flushSync} from 'react-dom'
import {useLanguage} from '../i18n'
import {opensPicker} from '../domain/dateRange'
import {RangeDialog} from './DateRange'
type Props = {
  t: (ru: string, en: string) => string;
  from: string;
  until: string;
  min: string;
  guests: string | number;
  onArrival: (value: string) => void;
  onDeparture: (value: string) => void;
  onGuests: (value: string) => void;
  childrenCount?: string;
  onChildren?: (value: string) => void;
  maxGuests?: number;
  maxNights?: number;
  /** A night that is already booked: the calendar strikes it out. */
  taken?: (night: string) => boolean;
  form?: string;
  busy?: boolean;
  wide?: boolean;
  hero?: boolean;
  /** One row inside the home search: no box around each field. */
  strip?: boolean;
};
const day = 86400000;
export function StayFields({
  t,
  from,
  until,
  min,
  guests,
  onArrival,
  onDeparture,
  onGuests,
  childrenCount,
  onChildren,
  maxGuests = 16,
  maxNights,
  taken,
  form,
  busy,
  wide,
  hero,
  strip,
}: Props) {
  const {locale}=useLanguage()
  const [choosing,choose]=useState(false)
  // The new arrival can move the departure in the parent, so the departure is set on its fresh callback.
  const depart=useRef(onDeparture)
  depart.current=onDeparture
  function openCalendar(e:MouseEvent|KeyboardEvent){
    const field=e.target
    if(busy||!(field instanceof HTMLInputElement)||field.type!=='date'||!opensPicker(e.nativeEvent))return
    e.preventDefault()
    e.stopPropagation()
    choose(true)
  }
  function display(value:string){
    const date=new Date(value+'T12:00:00')
    return isNaN(+date)?t('Выбрать','Select'):date.toLocaleDateString(locale,strip?{day:'numeric',month:'short',calendar:'gregory'}:{day:'2-digit',month:'short',year:'numeric',calendar:'gregory'})
  }
  const add = (n: number) =>
    new Date(Date.parse(from) + day * n).toISOString().slice(0, 10);
  const nights = (Date.parse(until) - Date.parse(from)) / day;
  const isDay = (v:string) => /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
  const validStart = isDay(from) && from >= min;
  const adults = Number(guests), kids = Number(childrenCount ?? 0);
  const invalidParty = !!onChildren && (!Number.isSafeInteger(adults) || adults<1 ||
    !Number.isSafeInteger(kids) || kids<0 || adults+kids>maxGuests);
  const issue = from && !validStart ? t("Выберите дату заезда не раньше", "Choose a check-in date on or after")+" "+display(min)
    : validStart && until && (!isDay(until) || nights <= 0) ? t("Выезд должен быть позже заезда","Check-out must follow check-in")
    : validStart && maxNights && nights>maxNights ? t("Максимум ночей","Maximum nights")+" · "+maxNights
    : "";
  const valid = validStart && nights > 0 && (!maxNights || nights <= maxNights);
  const input = strip
    ? "w-full min-w-0 max-w-full min-h-7 bg-transparent rounded text-base font-medium text-ink focus:ring-2 focus:ring-ocean"
    : "w-full min-w-0 max-w-full bg-field border border-line rounded-ctl min-h-11 px-3 text-sm font-medium text-ink focus:ring-2 focus:ring-ocean";
  const label = strip
    ? "min-w-0 grid content-center px-3 text-xs font-medium text-muted"
    : "min-w-0 grid gap-1.5 text-xs font-semibold text-muted";
  const attrs = { form, disabled: busy, required: true };
  function count(
    title: string,
    value: string | number,
    set: (n: string) => void,
    low: number,
    high: number,
  ) {
    if (!onChildren)
      return (
        <label className={label}>
          {title}
          <select
            className={input}
            {...attrs}
            id={hero || strip ? "hero-guests" : undefined}
            value={value}
            onChange={(e) => set(e.target.value)}
          >
            {Array.from({ length: high }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      );
    return (
      <label className={label}>
        {title}
        <input
          {...attrs}
          className={input}
          type="number"
          inputMode="numeric"
          min={low}
          aria-invalid={invalidParty}
          max={high}
          value={value}
          onChange={(e) => {
            if (form || e.target.validity.valid) set(e.target.value);
          }}
        />
      </label>
    );
  }
  return (
    <div
      data-stay-dates=""
      onClickCapture={openCalendar}
      onKeyDownCapture={openCalendar}
      className={
        "grid min-w-0 " + (strip ? "" : "gap-3 ") +
        (strip
          ? "grid-cols-[1fr_1fr_5rem] divide-x divide-line border-t border-line pt-2 lg:border-t-0 lg:border-l lg:pt-0"
          : hero
          ? "intro-extra grid-cols-1 sm:grid-cols-2 md:col-span-2 xl:col-span-5 xl:grid-cols-[1fr_1fr_5rem]"
          : wide
            ? "grid-cols-2 md:grid-cols-4"
            : "grid-cols-2")
      }
    >
      {choosing&&<RangeDialog from={from} until={until} min={min} max={maxNights} taken={taken} close={()=>choose(false)}
        apply={(start,end)=>{flushSync(()=>onArrival(start));depart.current(end)}}/>}
      <label className={label}>
        {t("Заезд", "Check-in")}
        <span className={input+" relative flex items-center focus-within:ring-2 focus-within:ring-ocean"}>
          <span aria-hidden="true" className="truncate tabular-nums">{display(from)}</span>
          <input
          {...attrs}
          type="date" aria-label={t("Заезд","Check-in")}
          min={min}
          value={from}
          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
          onChange={(e) => {
            if (e.target.validity.valid || form) onArrival(e.target.value);
          }}
        />
        </span>
      </label>
      <label className={label}>
        {t("Выезд", "Check-out")}
        <span className={input+" relative flex items-center focus-within:ring-2 focus-within:ring-ocean"}>
          <span aria-hidden="true" className="truncate tabular-nums">{display(until)}</span>
          <input
          {...attrs}
          type="date" aria-label={t("Выезд","Check-out")}
          min={validStart ? add(1) : min}
          max={validStart && maxNights ? add(maxNights) : undefined}
          value={until}
          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
          onChange={(e) => {
            if (e.target.validity.valid || form) onDeparture(e.target.value);
          }}
        />
        </span>
      </label>
      {count(
        onChildren ? t("Взрослые", "Adults") : t("Гости", "Guests"),
        guests,
        onGuests,
        1,
        Math.max(1,maxGuests-(kids||0)),
      )}
      {onChildren &&
        count(
          t("Дети", "Children"),
          childrenCount ?? "0",
          onChildren,
          0,
          Math.max(0,maxGuests-(adults||1)),
        )}
      <div
        aria-live="polite"
        className={
          (strip
            ? (issue ? "col-span-full px-3 pt-2 text-sm text-danger" : "sr-only")
            : hero
            ? "self-end rounded-ctl bg-mist text-xs font-medium text-muted px-3 py-2.5 " + (issue || invalidParty ? "sm:col-span-full" : "xl:hidden sm:col-span-full")
            : "self-end rounded-ctl bg-mist text-sm px-3 py-2.5 ") +
          (onChildren ? "col-span-full" : "")
        }
      >
        {issue || (valid
          ? t("Ночей", "Nights") + " · " + nights
          : t("Выберите даты", "Choose dates"))}
        {onChildren &&
          " · " +
            t("Гостей", "Guests") +
            " " +
            (Number.isFinite(adults + kids) ? adults + kids : "—")}
        {invalidParty && <span className="block text-danger">{t("Минимум один взрослый. Всего гостей до","At least one adult. Total guest limit")+" "+maxGuests}</span>}
      </div>
    </div>
  );
}

type ActionProps = {
  t: Props["t"];
  signedIn: boolean;
  busy: boolean;
  disabled: boolean;
  mode: "request" | "invoice" | "pay" | "partner" | "viewing";
  hours?: number;
  /** No account: the answer goes to a messenger, not to the inbox. */
  guest?: boolean;
  onClick?: () => void;
};
export function BookingAction({
  t,
  signedIn,
  busy,
  disabled,
  mode,
  hours,
  guest,
  onClick,
}: ActionProps) {
  const request = mode === "request";
  const label = busy
    ? t("Проверяем…", "Checking…")
    : !signedIn
      ? mode === "viewing"
        ? t("Войти и записаться на просмотр", "Sign in to request a viewing")
        : request
          ? t("Войти для отправки запроса", "Sign in to request")
          : t("Войти и забронировать", "Sign in to reserve")
      : mode === "viewing"
        ? t(
            "Запросить просмотр и расчёт стоимости",
            "Request a viewing and purchase terms",
          )
        : request
          ? t("Запросить бронирование", "Request a booking")
          : mode === "invoice"
            ? t(
                "Забронировать и получить счёт",
                "Reserve and receive an invoice",
              )
            : mode === "partner"
              ? t("Оплатить и отправить запрос", "Pay and request a booking")
              : t("Оплатить и забронировать", "Pay and book");
  return (
    <div className="space-y-2">
      {request && (
        <p className="text-xs text-muted">
          {guest ? t(
            "Сейчас платить не нужно. Проверим даты и напишем вам.",
            "No payment now. We’ll check the dates and write to you.",
          ) : t(
            "Сейчас платить не нужно. После проверки дат вы получите предложение в сообщениях.",
            "No payment now. We’ll send an offer to your inbox after checking availability.",
          )}
        </p>
      )}
      {mode === "partner" && (
        <p className="text-xs text-muted">
          {t(
            "Бронирование требует подтверждения партнёра.",
            "The partner must confirm your booking.",
          )}
          {hours
            ? " " +
              t("Ответ в течение", "Response within") +
              " " +
              hours +
              t(" ч", " h")
            : ""}
        </p>
      )}
      <button
        type={onClick ? "button" : "submit"}
        disabled={disabled || busy}
        onClick={onClick}
        className="w-full min-h-11 px-4 py-3 bg-brand hover:bg-brand-hover text-white font-semibold text-sm rounded-ctl disabled:opacity-50"
      >
        {label}
      </button>
    </div>
  );
}
