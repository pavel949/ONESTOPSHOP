import {useLanguage} from '../i18n'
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
  form?: string;
  busy?: boolean;
  wide?: boolean;
  hero?: boolean;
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
  form,
  busy,
  wide,
  hero,
}: Props) {
  const {locale}=useLanguage()
  function display(value:string){
    const date=new Date(value+'T12:00:00')
    return isNaN(+date)?t('Выбрать','Select'):date.toLocaleDateString(locale,{day:'2-digit',month:'short',year:'numeric',calendar:'gregory'})
  }
  const add = (n: number) =>
    new Date(Date.parse(from) + day * n).toISOString().slice(0, 10);
  const nights = (Date.parse(until) - Date.parse(from)) / day;
  const validStart = !!from && from >= min && Number.isFinite(Date.parse(from));
  const valid = validStart && nights > 0 && (!maxNights || nights <= maxNights);
  const input =
    "w-full min-w-0 max-w-full bg-white border border-line rounded-xl min-h-11 px-2 text-sm text-ink focus:ring-2 focus:ring-brand";
  const label = "min-w-0 grid gap-1 text-xs font-medium text-muted";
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
            id={hero ? "hero-guests" : undefined}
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
      className={
        "grid grid-cols-2 gap-2 min-w-0 " +
        (hero
          ? "intro-extra md:col-span-2 xl:col-span-5 xl:grid-cols-[1fr_1fr_4rem]"
          : wide
            ? "col-span-full md:grid-cols-4"
            : "")
      }
    >
      <label className={label}>
        {t("Заезд", "Check-in")}
        <span className={input+" relative flex items-center focus-within:ring-2 focus-within:ring-brand"}>
          <span aria-hidden="true">{display(from)}</span>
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
        <span className={input+" relative flex items-center focus-within:ring-2 focus-within:ring-brand"}>
          <span aria-hidden="true">{display(until)}</span>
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
        maxGuests,
      )}
      {onChildren &&
        count(
          t("Дети", "Children"),
          childrenCount ?? "0",
          onChildren,
          0,
          maxGuests - 1,
        )}
      <div
        aria-live="polite"
        className={
          (hero
            ? "self-end rounded-xl bg-mist text-sm px-2 py-3 xl:hidden "
            : "self-end rounded-xl bg-mist text-sm px-2 py-3 ") +
          (onChildren ? "col-span-full" : "")
        }
      >
        {valid
          ? t("Ночей", "Nights") + " · " + nights
          : t("Выберите даты", "Choose dates")}
        {onChildren &&
          " · " +
            t("Гостей", "Guests") +
            " " +
            (Number(guests) + Number(childrenCount))}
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
  onClick?: () => void;
};
export function BookingAction({
  t,
  signedIn,
  busy,
  disabled,
  mode,
  hours,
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
          {t(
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
        className="w-full min-h-11 px-4 py-3 bg-brand hover:bg-brand-hover text-white font-semibold text-sm rounded-xl disabled:opacity-50"
      >
        {label}
      </button>
    </div>
  );
}
