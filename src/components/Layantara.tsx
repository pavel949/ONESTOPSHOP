import { StayHost } from './StayHost'
import {OwnHere} from './OwnHere'
import {resortKey} from '../domain/residenceOffers'
import LayantaraTermsEditor from "./LayantaraTermsEditor";
import {validLookup,freshLookup,lookupLifetime,selectionStillQuoted,resortEnquiry,type ResortEnquiry} from '../domain/resortLookup'
import {RequestReceipt} from './RequestFields'
import { useCurrency } from "../currency";
import {loadDraft,saveDraft,clearDraft,type VillaOption} from '../domain/resortDraft'
import {ResortCapacityEditor} from './ResortCapacityEditor'
import {allocationFor} from '../domain/resortCapacity'
import {StayFields,BookingAction} from './StayFields'
import {StayDates} from './ResortListing'
import { buildAdminWhatsAppUrl } from "../utils/contactRouting";
import { createPortal } from "react-dom";
import { ResortGroups } from "./LayantaraHero";
import React, { useContext, useEffect, useState } from "react";
import { GuideContact } from "./GuideContact";
import {GuestContactFields,replyText,useGuestContact} from "./GuestContact";
import { useLanguage } from "../i18n";
import villas from "../data/layantara.json";
import photoSets from "../data/layantaraPhotos.json";

const field =
  "min-w-0 w-full min-h-11 bg-white rounded-ctl border border-line px-3";
const button =
  "bg-brand text-white rounded-card font-semibold min-h-11 px-4 disabled:opacity-50";
type Option = VillaOption;
type Search = { alternative?:{from:string;until:string;code:string;total:number}|null; minimum: number; options: Option[] };
async function call(action: string, body: unknown = {}, signal?: AbortSignal) {
  const headers =
    action === "search" || action === "calendar"
      ? {}
      : await (await import("../services/ledgerClient")).authHeaders();
  const r = await fetch("/api/layantara/" + action, {
    method: "POST",
    cache: "no-store",
    signal,
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if(action==='request'&&r.status===410)return r.json()
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
export function Layantara({onEnquiry}:{onEnquiry?:(value:ResortEnquiry|undefined)=>void}={}) {
  const { t, locale } = useLanguage();
  const contact = useContext(GuideContact);
  const [mount, setMount] = useState<HTMLElement | null>(null);
  useEffect(() => setMount(document.getElementById("resort-search")), []);
  const [share, setShare] = useState("");
  const initial = (k: string) => {
    if (typeof window === "undefined") return "";
    const value = new URLSearchParams(window.location.search).get(k) || "";
    return /^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value
      ? value
      : "";
  };
  const stay=useContext(StayDates)
  const [from, start] = useState(() => initial("villaIn")||stay?.from||""),
    [until, end] = useState(() => initial("villaOut")||stay?.until||"");
  const [adults, setAdults] = useState(String(stay?.guests||2)),
    [children, setChildren] = useState("0");
  const updateStay=stay?.update
  useEffect(()=>{if(from&&until&&adults&&children)updateStay?.(from,until,Number(adults)+Number(children))},[from,until,adults,children])
  const [result, show] = useState<Search>(),
    [selection, choose] = useState<Option[]>([]);
  const [note, say] = useState(""),
    [busy, lock] = useState(false),
    [sent, done] = useState<{id:string;summary:string;guest?:string}|null>(null);
  const guestForm=useGuestContact();
  const [preferred, prefer] = useState("");
  const [beds, filter] = useState(stay?.bedrooms===3?3:0);
  const [split,setSplit]=useState<Record<string,{adults?:string;children?:string}>>({})
  const [problem, warn] = useState("");
  const current = React.useRef(selection);
  current.current = selection;
  const min = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bangkok",
  }).format(new Date());
  const [resume,setResume]=useState(()=>loadDraft(min))
  const [closedRequest,setClosedRequest]=useState<{key:string;id:string}>()
  const [recheck,setRecheck]=useState(0)
  const checkedAt=React.useRef(0)
  const [lookupFailed,failLookup]=useState(false)
  const retryLookup=()=>{
    failLookup(false);show(undefined);say("");warn("");setRecheck(n=>n+1)
  }
  const { currency, ratesPerUsd, formatPrice } = useCurrency();
  const baht = (v: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "THB",
      minimumFractionDigits: 0,
    }).format(v / 100);
  const money = (v: number) => {
    if (currency === "THB" || !(ratesPerUsd.THB > 0)) return baht(v);
    const estimate = formatPrice(v / 100 / ratesPerUsd.THB, currency, { exact: true });
    return `≈ ${estimate} · ${baht(v)}`;
  };
  const duration = (Date.parse(until) - Date.parse(from)) / 86400000;
  const dates = from >= min && duration > 0;
  const nights =
    dates && duration < 30
      ? Array.from({ length: duration }, (_, i) =>
          new Date(Date.parse(from) + 86400000 * i).toISOString().slice(5, 10),
        )
      : [];
  const full = nights.some((md) => md >= "12-17" || md <= "01-10");
  const flexible = nights.every((md) => md >= "05-01" && md < "10-01");
  const reset = () => {
    setClosedRequest(undefined);failLookup(false);setResume(null);clearDraft();setSplit({});setShare("");
    warn("");
    show(undefined);
    choose([]);
    say("");
    done(null);
  };
  const unavailable = t(
    "Расписание недоступно для этих дат. Уточните наличие у команды курорта.",
    "We cannot verify those dates. Please request availability from the resort team.",
  );
  const changed = t(
    "Цена или наличие изменились. Выберите виллы заново.",
    "Price or availability changed. Please select your villas again.",
  );
  useEffect(() => {
    if (!dates || sent || busy) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let expiry: ReturnType<typeof setTimeout>;
    let request: AbortController;
    async function load() {
      request = new AbortController();
      const deadline = setTimeout(() => request.abort(), 15000);
      try {
        const next: Search = await call("search", { from, until, nearby:true, bedrooms:beds, adults:Number(adults), children:Number(children) },request.signal);
        if (!live) return;
        if(!validLookup(next)||request.signal.aborted)throw Error('calendar')
        checkedAt.current=Date.now()
        failLookup(false)
        clearTimeout(expiry)
        expiry=setTimeout(()=>{
          if(live&&!freshLookup(checkedAt.current)){show(undefined);say(unavailable);failLookup(true)}
        },lookupLifetime)
        show(next);
        if (current.current.length && !selectionStillQuoted(current.current,next,duration)) {
          choose([]);
          warn(changed);
        }
        if (next.minimum > duration)
          say(t("Минимум ночей", "Minimum nights") + " · " + next.minimum);
        else if (!next.options.length)
          say(
            t(
              "Свободных вилл на весь срок нет. Попробуйте другие даты.",
              "No villa is available throughout this stay. Try different dates.",
            ),
          );
        else say("");
      } catch (error) {
        if (live) {
          show(undefined);
          failLookup(true)
          say(error instanceof Error && error.message === "422"
            ? t("Даты вне календаря курорта · Уточнить у специалиста","Dates outside the resort calendar · Ask for availability")
            : unavailable);
        }
      } finally {
        clearTimeout(deadline);
      }
      if (live) timer = setTimeout(load, 60000);
    }
    void load();
    return () => {
      live = false;
      request.abort();
      clearTimeout(timer);clearTimeout(expiry);
    };
  }, [from, until, sent, busy, locale, adults, children, beds,recheck,contact?.authenticated]);
  const selected = dates && result && selectionStillQuoted(selection,result,duration) ? selection : [];
  useEffect(()=>{
    const codes=selection.length ? selection.map(v=>v.code) : [preferred]
    onEnquiry?.(dates && !sent
      ? resortEnquiry(from,until,Number(adults),Number(children),beds,codes,t)
      : undefined)
  },[onEnquiry,dates,from,until,adults,children,beds,selection,preferred,sent,locale])
  const available = result?.options.filter(
    (o) =>
      !beds ||
      villas.some((c) => c.bedrooms === beds && c.units.includes(o.code)),
  );
  const counts = (available ?? []).reduce((acc, option) => {
    acc[option.fit ?? "review"]++;
    return acc;
  }, { fits: 0, review: 0, exceeds: 0 });
  const capacitySummary = [
    t("По календарю · до подтверждения курортом", "Calendar openings · subject to resort confirmation") + " · " + (available?.length ?? 0),
    counts.fits && t("Подходят по вместимости", "Fit your party") + " · " + counts.fits,
    counts.review && t("Вместимость уточнит курорт", "Capacity to be confirmed") + " · " + counts.review,
    counts.exceeds && t("Для части группы", "Part of group only") + " · " + counts.exceeds,
  ].filter(Boolean).join(" / ");
  const total = selected.some(o => o.total === null)
    ? null : selected.reduce((sum, o) => sum + (o.total ?? 0), 0);
  const displayPrice = (value: number | null) =>
    value === null ? t("По запросу", "On request") : money(value);
  const priceDetail = (value: number | null) => (
    <span className="block text-sm font-normal mt-1">
      {t("Ночей", "Nights")} · {duration}
      {value !== null && duration > 1 && (
        <span className="block">{t("В среднем за ночь", "Nightly average")} · {money(value / duration)}</span>
      )}
    </span>
  );
  const requestPanel = React.useRef<HTMLElement>(null);
  const [reviewVisible, setReviewVisible] = useState(false);
  const reviewing = selected.length > 0 && !sent;
  useEffect(() => {
    if (!reviewing || !requestPanel.current) return;
    const target=requestPanel.current.querySelector('[data-request-actions]')??requestPanel.current
    const observer = new IntersectionObserver(([entry]) => setReviewVisible(entry.intersectionRatio>=0.98),
      { rootMargin: "-90px 0px -24px", threshold:[0,0.98,1] });
    observer.observe(target);
    return () => observer.disconnect();
  }, [reviewing]);
  const goToRequest = () => {
    requestPanel.current?.focus({ preventScroll: true });
    const panel=requestPanel.current
    const target=panel?.querySelector('[data-request-actions]')
    if(panel&&target&&target.getBoundingClientRect().bottom-panel.getBoundingClientRect().top>window.innerHeight-180)
      target.scrollIntoView({block:'center'})
    else panel?.scrollIntoView({ block: "start" });
  };
  const featured = available?.find((o) => o.code === preferred);
  const validParty =
    /^[0-9]+$/.test(adults) &&
    /^[0-9]+$/.test(children) &&
    Number(adults) > 0 &&
    Number(adults) + Number(children) <= 500;
  const allocation=selected.length>1?allocationFor(selected.map(o=>o.code),selected.map(({code})=>({
    code,adults:Number(split[code]?.adults),children:Number(split[code]?.children||0)
  })),Number(adults),Number(children)):null
  const invalidSplit=selected.length>1&&!allocation
  const quoteText = [
    t(
      "Запрос на бронирование · Layantara Villa Resort",
      "Booking request · Layantara Villa Resort",
    ),
    from + " — " + until,
    t("Взрослые", "Adults") +
      " " +
      adults +
      " · " +
      t("Дети", "Children") +
      " " +
      children,
    ...(allocation||[]).map(r=>r.code+' · '+r.adults+' '+t('взр.','adults')+' · '+r.children+' '+t('дет.','children')),
    ...selected.map((o) =>
      [
        o.code,
        villas.find((c) => c.units.includes(o.code))?.name,
        o.total === null ? t("По запросу", "On request") : money(o.total),
      ].join(" · "),
    ),
    t(
      "Подтвердите, пожалуйста, наличие и условия.",
      "Please confirm availability and terms.",
    ),
  ].join("\n");
  const selectionKey=JSON.stringify([from,until,selected,allocation,adults,children])
  const repeatOf=closedRequest?.key===selectionKey?closedRequest.id:undefined
  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (!contact || !selected.length || busy || invalidSplit || (selected.length===1&&selected[0].fit==="exceeds")) return;
    if(!freshLookup(checkedAt.current)){retryLookup();return}
    lock(true);
    let keepPlace = false;
    try {
      const guest = contact.authenticated ? undefined : guestForm.value;
      if (guest === null) {
        document.querySelector('#villa-request [data-guest-contact]')?.scrollIntoView({block:'center'});
        warn(t('Укажите имя и телефон с кодом страны.','Add your name and a phone number with the country code.'));
        keepPlace = true;
        return;
      }
      const receipt = await call("request", {
        repeatOf,
        ...(guest ? { guest: guestForm.draft } : {}),
        from,
        until,
        selected,
        allocation,
        adults: Number(adults),
        children: Number(children),
      });
      if(receipt?.closedId){
        setClosedRequest({key:selectionKey,id:receipt.closedId})
        warn(t('Предыдущая заявка закрыта. Для новой заявки подтвердите отправку ещё раз.','Your earlier request is closed. Confirm again to send a new request.'))
        return
      }
      if (!receipt?.id) throw Error("missing confirmation");
      clearDraft();setResume(null);done({id:receipt.id,summary:quoteText,guest:guest&&replyText(guest,t)});
      say(
        (receipt.existing?t('Такая заявка уже есть. Проверьте её статус в переписке.','You already have this request. Open it to check the current status.'):t(
          "Запрос отправлен. Дождитесь подтверждения курорта до оплаты.",
          "Request sent. Please wait for confirmation from the resort before paying.",
        )) +
          " · " +
          selected.map((o) => o.code).join(", ") +
          " · " +
          from +
          " — " +
          until,
      );
    } catch (error) {
      if ((error as Error).message === "409") {
        choose([]);
        show(undefined);
        warn(changed);
      } else if ((error as Error).message === "429") {
        warn(t("Слишком много заявок подряд. Напишите нам в WhatsApp.","Too many requests in a row. Please message us on WhatsApp."));
      } else {
        warn(
          t(
            "Не удалось подтвердить отправку. Проверьте сообщения перед повторной попыткой.",
            "Submission could not be verified. Check messages before trying again.",
          ),
        );
      }
    } finally {
      if (!keepPlace) document
        .getElementById("villa-results")
        ?.scrollIntoView({ block: "start" });
      lock(false);
    }
  }
  async function signInInstead() {
    if (!contact || busy) return;
    saveDraft({from,until,adults:Number(adults),children:Number(children),beds,selected,allocation,created:Date.now()})
    await contact.signIn();
  }
  const picker = (
    <div
      id="villa-dates"
      className="scroll-mt-36 grid grid-cols-2 md:grid-cols-[1fr_1fr_.7fr_.7fr_auto] gap-3 p-4 border border-line rounded-card bg-white shadow-sm items-end text-sm font-medium"
    >
      <div className="col-span-full flex flex-wrap gap-2">
        {resume&&contact?.authenticated&&!sent&&!busy&&<div className="w-full bg-mist rounded-card p-3">
          <p>{t('Черновик до входа','Before sign-in')} · {resume.from} – {resume.until} · {resume.selected.map(v=>v.code).join(', ')}</p>
          <button type="button" className={button} onClick={()=>{
            const draft=loadDraft(min)
            setResume(null)
            if(!draft||draft.created!==resume.created)return
            reset()
            start(draft.from);end(draft.until);filter(draft.beds);prefer('')
            setAdults(String(draft.adults));setChildren(String(draft.children))
            setSplit(Object.fromEntries((draft.allocation??[]).map(v=>[v.code,{adults:String(v.adults),children:String(v.children)}])))
            choose(draft.selected)
            setRecheck(n=>n+1)
          }}>{t('Восстановить и проверить заново','Restore and recheck')}</button>
          <button type="button" className="min-h-11 px-3 text-brand" onClick={()=>{setResume(null);clearDraft()}}>{t('Удалить черновик','Discard draft')}</button>
        </div>}
        {[0, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            className="min-h-11 rounded-full px-4 bg-mist aria-pressed:bg-brand aria-pressed:text-white"
            aria-pressed={beds === n}
            onClick={() => {
              reset();filter(n);
              prefer("");
            }}
          >
            {n
              ? n + " " + t("спальни", "bedrooms")
              : t("Все виллы", "All villas")}
          </button>
        ))}
      </div>
      <StayFields wide t={t} min={min} form="layantara" from={from} until={until} guests={adults} childrenCount={children} busy={busy} maxGuests={500}
        onArrival={value=>{reset();prefer("");if(until<=value)end("");start(value)}}
        onDeparture={value=>{reset();end(value)}} onGuests={v=>{reset();setAdults(v)}} onChildren={v=>{reset();setChildren(v)}}/>
      <button
        type="button"
        disabled={busy}
        className={button + " col-span-2 md:col-span-1"}
        onClick={() => {
          const inputs = Array.from(
            document.querySelectorAll<HTMLInputElement>("#villa-dates input"),
          );
          if (!inputs.every((i) => i.reportValidity())) return;
          if (dates && !sent) {
            retryLookup();
          }
          document
            .getElementById("villa-results")
            ?.scrollIntoView({ block: "start" });
        }}
      >
        {t("Проверить даты", "Check dates")}
      </button>
      {dates && (
        <div className="col-span-full flex flex-wrap gap-2 items-center justify-between">
          <span role="status">
            {note ||
              (result
                ? capacitySummary
                : t("Проверяем наличие…", "Checking availability…"))}
          </span>
          <button
            type="button"
            className="text-brand underline min-h-11"
            onClick={async () => {
              const url = new URL("/", window.location.origin);
              url.search = new URLSearchParams({
                tab: "stays",
                project: "layantara-villa-resort",
                lang: locale.split("-")[0],
                villaIn: from,
                villaOut: until,
              }).toString();
              try {
                await navigator.clipboard.writeText(url.href);
                setShare(t("Ссылка скопирована", "Link copied"));
              } catch {
                setShare(url.href);
              }
            }}
          >
            {t("Поделиться датами", "Share dates")}
          </button>
          {share && (
            <span role="status" className="break-all">
              {share}
            </span>
          )}
        </div>
      )}
    </div>
  );
  return (
    <>
      <form
        onSubmit={request}
        className="rounded-card border border-line p-4 space-y-4"
        id="layantara"
        style={{ scrollMarginTop: 144 }}
      >
        <h2 className="text-lg font-semibold">
          {t("Выберите одну или несколько вилл", "Choose one or more villas")}
        </h2>
        <p>
          {t(
            "39 вилл с собственными бассейнами и кухнями. До пляжа Лаян около 7 минут на шаттле, до аэропорта — около 25 минут на машине. Консьерж доступен круглосуточно.",
            "39 villas with private pools and kitchens. Allow about 7 minutes by shuttle to Layan Beach and 25 minutes by car to the airport. The concierge is available around the clock.",
          )}
        </p>
        <StayHost compact/>
        {mount ? createPortal(picker, mount) : picker}
        <NightBoard
          beds={beds}
          arrival={from}
          disabled={busy}
          onSelect={(d, code) => {
            prefer(code);

            reset();
            start(d);
            if (until <= d) end("");
            document
              .getElementById("villa-dates")
              ?.scrollIntoView({ block: "center" });
          }}
        />
        <details
          id="villa-terms"
          className="scroll-mt-36 bg-mist rounded-card p-4 space-y-2"
        >
          <summary className="font-semibold cursor-pointer">
            {t(
              "Что входит в стоимость и как отменить бронь",
              "Inclusions and cancellation terms",
            )}
          </summary>
          <p>
            {t(
              "До 29 ночей включены завтрак, ежедневная уборка, вода и электричество. От 30 ночей показываем тариф для длительного проживания, если он есть. Иначе цену уточнит курорт. Дополнительная кровать — 1 000 THB за ночь по согласованию.",
              "For up to 29 nights, breakfast, daily housekeeping, water and electricity are included. For 30 nights or more, we show long-stay rates where available. Otherwise, request a quote. An extra bed costs THB 1,000 per night, subject to approval.",
            )}
          </p>
          <p>
            {t(
              "С мая по сентябрь отмена бесплатна не позднее чем за 14 дней. В остальные сезоны предоплата не возвращается. С 17 декабря по 10 января требуется полная оплата, перенос дат невозможен. При смене сезонов действуют более строгие условия.",
              "For stays entirely within May–September, cancel at least 14 days before arrival for a full refund. Prepayments in other seasons are non-refundable. From 17 December to 10 January, full payment is required and dates cannot change. The strictest applicable terms govern the stay.",
            )}
          </p>
          <p>
            {t(
              "Для посуточной аренды залог — 3 000 THB. Возвратный залог за питомца — 10 000 THB, размещение согласуйте заранее. До оплаты дождитесь письменного подтверждения.",
              "Nightly stays require a security deposit of THB 3,000. Pets require prior approval and a refundable THB 10,000 deposit. Wait for written confirmation before paying.",
            )}
          </p>
          <p>
            {t(
              "От 30 до 89 ночей — 50% при бронировании, остаток до приезда. Предоплата невозвратная, залог 35 000 THB. При помесячной аренде уборка и смена белья раз в неделю, завтрак не включён. Электричество и вода по счётчику — 8 и 50 THB за единицу соответственно.",
              "For 30–89 nights, 50% is due at booking and the balance before arrival. The prepayment is non-refundable and the deposit is THB 35,000. Monthly stays include weekly cleaning and linen changes. Breakfast is excluded. Metered electricity and water cost THB 8 and 50 per unit respectively.",
            )}
          </p>
          <p>
            {t(
              "От 3 месяцев первый месяц оплачивается заранее и не возвращается. Дальше оплата ежемесячная. При досрочном выезде предупредите за 30 дней. Депозит — 35 000 THB, от 6 месяцев — месячная аренда. При годовом договоре залог — два месяца, отмена по договору.",
              "For stays from three months, the first month is prepaid and non-refundable, then rent is paid monthly. Give 30 days’ notice for early departure. The deposit is THB 35,000, rising to one month’s rent from six months. Annual leases require two months’ deposit and contractual cancellation terms.",
            )}
          </p>
        </details>
        <p>
          {t(
            "Заезд с 15:00, выезд до 12:00. Стоимость за весь период проживания. Размещение и дополнительные услуги подтвердит курорт.",
            "Check in from 15:00 and check out by 12:00. Prices cover the whole stay. The resort confirms capacity and extras.",
          )}
        </p>
        <div id="villa-results" className="scroll-mt-36" />
        {from && until && !dates && (
          <p role="alert">{t("Проверьте даты", "Check your dates")}</p>
        )}
        {preferred && !until && (
          <p role="status">
            {preferred} ·{" "}
            {t("Укажите дату выезда", "Choose your checkout date")}
          </p>
        )}
        {dates && !result && !note && !sent && (
          <p role="status">
            {t("Проверяем свободные виллы…", "Checking availability…")}
          </p>
        )}
        {dates && !sent && (
          <div className="p-3 bg-mist rounded-card text-sm space-y-1">
            <strong>
              {t("Ночей", "Nights")} · {duration}
            </strong>
            <p>
              {duration >= 30
                ? t(
                    "От 30 ночей показываем цену при наличии тарифа на весь срок. В остальных случаях запросите расчёт у курорта.",
                    "For 30 nights or more, we show a price when a long-stay rate covers your dates. Otherwise, ask the resort for a quote.",
                  )
                : full
                  ? t(
                      "100% для подтверждения. Возврат и перенос дат не предусмотрены.",
                      "100% to confirm. No refunds or date changes.",
                    )
                  : t(
                      "50% для подтверждения, остаток при заезде. ",
                      "50% to confirm, balance at check-in. ",
                    ) +
                    (flexible
                      ? t(
                          "Бесплатная отмена не позднее чем за 14 дней до заезда.",
                          "Free cancellation at least 14 days before arrival.",
                        )
                      : t(
                          "Предоплата не возвращается.",
                          "The prepayment is non-refundable.",
                        ))}
            </p>
            {duration < 30 && (
              <p>
                {t(
                  "Депозит 3 000 THB. Завтрак, уборка, вода и электричество включены.",
                  "THB 3,000 deposit. Breakfast, housekeeping, water and electricity included.",
                )}
              </p>
            )}
          </div>
        )}
        {problem && <p role="alert">{problem}</p>}
        {lookupFailed && !sent && <button type="button" className={button} disabled={busy} onClick={retryLookup}>
          {t("Повторить проверку","Retry availability check")}
        </button>}
        {note && !sent && (
          <button
            type="button"
            className="text-brand underline min-h-11"
            onClick={() => document.getElementById("consult")?.scrollIntoView()}
          >
            {t("Проверить даты", "Check dates")}
          </button>
        )}
        {sent && <div className="grid gap-2">
          {sent.guest ? <div data-request-receipt="" className="rounded-card bg-mist p-3 space-y-1">
            <strong className="block">Layantara Villa Resort</strong>
            <span className="block">{note}</span>
            <span className="block font-semibold">{sent.guest}</span>
          </div> : <RequestReceipt id={sent.id} title="Layantara Villa Resort" detail={note}/>}
          <a className="inline-flex min-h-11 items-center text-brand underline" target="_blank" rel="noopener noreferrer"
            href={buildAdminWhatsAppUrl([t("По заявке","Regarding request")+" #"+sent.id,sent.summary].join("\n"))}>
            {t("Уточнить по заявке в WhatsApp","Follow up on WhatsApp")}
          </a>
        </div>}
        {note && !sent && (
          <p role="status" className="font-semibold text-brand">
            {note}
          </p>
        )}
        {result?.alternative && !sent && !busy && (
          <div className="rounded-card border border-line p-3 space-y-2">
            <p>{t("Ближайшие даты для вашей группы","Nearby dates for your party")} · {result.alternative.code}</p>
            <p className="font-semibold">{result.alternative.from} – {result.alternative.until} · {money(result.alternative.total)} {t("за весь срок","per stay")}</p>
            <button type="button" className={button} onClick={()=>{
              const next=result.alternative
              if(!next)return
              reset();prefer(next.code);start(next.from);end(next.until)
            }}>{t("Проверить эти даты","Check these dates")}</button>
          </div>
        )}
        {available && !sent && !note && (
          <div className="rounded-card bg-mist p-3 space-y-2">
            <p role="status">{capacitySummary}</p>
            {!available.length && (
              <button
                type="button"
                className={button}
                onClick={() => {reset();filter(0)}}
              >
                {t("Все категории", "All categories")}
              </button>
            )}
            {preferred && !featured && !beds && (
              <p>
                {preferred} ·{" "}
                {t(
                  "Недоступна на весь срок. Ниже есть другие варианты.",
                  "Unavailable for the full stay. See alternatives below.",
                )}
              </p>
            )}
            {featured && !selected.some((o) => o.code === preferred) && (
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => choose([...selected, featured])}
              >
                {t("Добавить виллу", "Add villa")} {preferred} ·{" "}
                {featured.total === null
                  ? t("По запросу", "On request")
                  : money(featured.total)}
              </button>
            )}
            {!!selected.length && (
              <button
                type="button"
                className={button}
                onClick={goToRequest}
              >
                {t("К заявке", "Review request")} · {selected.length}
              </button>
            )}
          </div>
        )}
        <p className="text-xs text-muted">
          {t(
            "У каждой категории — фото конкретных вилл: переключайте номер виллы над галереей и листайте снимки. Обстановка может немного отличаться.",
            "Each category shows photos of specific villas: pick a villa number above the gallery and swipe through. Furnishings may vary slightly.",
          )}
        </p>
        <div
          id="villa-types"
          className="scroll-mt-36 grid gap-4 md:grid-cols-2"
        >
          {!sent &&
            villas.map((c, index) => {
              if (beds && beds !== c.bedrooms) return null;
              const rows = result?.options.filter((o) =>
                c.units.includes(o.code),
              );
              if (result?.options.length && !rows?.length) return null;
              return (
                <div className="pt-3 border-t border-line" key={c.id}>
                  <VillaPhotos index={index} />
                  <div className="grid gap-2 mt-2">
                    {rows?.map((o) => {
                      const active = selected.some((s) => s.code === o.code);
                      return (
                        <button
                          type="button"
                          key={o.code}
                          disabled={busy}
                          aria-pressed={active}
                          className="rounded-ctl min-h-11 border border-line p-3 text-left hover:border-brand aria-pressed:bg-brand aria-pressed:text-white"
                          onClick={() => {
                            warn("");
                            choose(
                              active
                                ? selected.filter((s) => s.code !== o.code)
                                : [...selected, o],
                            );
                          }}
                        >
                          <span className="flex justify-between gap-2 font-semibold">
                            <span>{o.code} · {displayPrice(o.total)}</span>
                            <span aria-hidden="true">{active ? "✓" : "+"}</span>
                          </span>
                          {priceDetail(o.total)}
                          <span className="block text-sm font-medium mt-1">
                            {o.fit === "exceeds" ? t("Для части группы", "Part of group only")
                              : o.fit === "fits" ? t("Подходит по вместимости", "Fits your party")
                              : t("Вместимость уточнит курорт", "Capacity to be confirmed")}
                          </span>
                        </button>
                      );
                    })}
                    {rows && !rows.length && !!result?.options.length && (
                      <span>
                        {t("Нет на эти даты", "Unavailable for these dates")}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
        {reviewing && !reviewVisible && createPortal(
          <div className="lg:hidden fixed inset-x-0 z-30 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] bg-white border-t border-line shadow-lg p-3 flex items-center justify-between gap-2">
            <div role="status" className="min-w-0 text-sm">
              <span className="block truncate">{t("Выбрано", "Selected")} · {selected.map(o => o.code).join(", ")}</span>
              <strong>{displayPrice(total)}</strong>
            </div>
            <button type="button" className={button + " shrink-0 text-sm"} onClick={goToRequest}>
              {t("Продолжить", "Continue")}
            </button>
          </div>, document.body
        )}
        {reviewing && (
          <section ref={requestPanel} id="villa-request" tabIndex={-1} className="scroll-mt-36 space-y-3">
            <h3 className="text-lg font-semibold">{t("Ваша заявка", "Your request")}</h3>
            <StayHost compact/>
            <p className="font-semibold">
              {from} – {until} · {t("Гостей", "Guests")}{" "}
              {Number(adults) + Number(children)}
              <br />
              {selected.map((s) => (
                <button
                  type="button"
                  key={s.code}
                  disabled={busy}
                  aria-label={t("Убрать виллу ", "Remove villa ") + s.code}
                  className="min-h-11 px-3 rounded-full bg-mist mr-2"
                  onClick={() =>
                    choose(selected.filter((x) => x.code !== s.code))
                  }
                >
                  {s.code} ·{" "}
                  {villas.find((c) => c.units.includes(s.code))?.name} ×
                </button>
              ))}
              <span className="block mt-2">{t("Итого за проживание", "Stay total")} · {displayPrice(total)}</span>
              {priceDetail(total)}
            </p>
            {selected.some(o => !o.fit || o.fit === "review") && (
              <p>{t("Курорт проверит вместимость перед подтверждением.", "The resort will check capacity before confirming your stay.")}</p>
            )}
            {selected.length>1&&<fieldset className="space-y-2" disabled={busy}>
              <legend>{t('Распределите гостей по виллам','Assign guests to each villa')}</legend>
              {selected.map(({code})=><div key={code} className="grid grid-cols-[auto_1fr_1fr] items-center gap-2">
                <strong>{code}</strong>
                {(['adults','children'] as const).map(k=><label key={k} className="min-w-0">
                  <span className="sr-only">{code} </span>{k==='adults'?t('Взрослые','Adults'):t('Дети','Children')}
                  <input className={field+' w-full'} type="number" inputMode="numeric" min={k==='adults'?1:0}
                    max={k==='adults'?adults:children} value={split[code]?.[k]??(k==='children'?'0':'')}
                    onChange={e=>{const v=e.currentTarget.value;setSplit(prev=>({...prev,[code]:{...prev[code],[k]:v}}))}}/>
                </label>)}
              </div>)}
              <p role="status">{invalidSplit?t('Распределите всех гостей, минимум один взрослый на виллу.','Assign all guests with at least one adult per villa.'):t('Распределение должен подтвердить курорт.','The resort must confirm the allocation.')}</p>
            </fieldset>}
            {contact&&!contact.authenticated&&<GuestContactFields contact={guestForm} id="villa-guest" busy={busy} signIn={()=>void signInInstead()}/>}
            {problem&&!contact?.authenticated&&<p role="alert">{problem}</p>}
            <div data-request-actions="" className="space-y-2">
            {selected.length===1&&selected[0].fit==='exceeds'?<p role="alert">{t('Нужна ещё одна вилла или меньшая группа','Select another villa or reduce the group')}</p>:
            repeatOf?<button type="submit" className={button} disabled={busy||!contact||!validParty||invalidSplit}>{t("Отправить новую заявку","Send a new request")}</button>:
            <BookingAction t={t} signedIn guest={!contact?.authenticated} busy={busy} disabled={!contact||!validParty||invalidSplit} mode="request"/>}
            {!validParty && (
              <p role="alert">
                {t(
                  "Проверьте число взрослых и детей.",
                  "Check the adult and child counts.",
                )}
              </p>
            )}
            {validParty && !busy && !invalidSplit && (
              <div>
                <a
                  className="inline-flex items-center text-brand min-h-11 underline"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={buildAdminWhatsAppUrl(quoteText)}
                >
                  {t("Открыть запрос в WhatsApp", "Open request in WhatsApp")}
                </a>
                <p className="text-sm text-muted">
                  {t(
                    "Нажмите «Отправить» в WhatsApp. Вилла будет забронирована после подтверждения курорта.",
                    "Tap Send in WhatsApp. Your stay requires confirmation by the resort.",
                  )}
                </p>
              </div>
            )}
            </div>
          </section>
        )}
      </form>
      <ResortGroups dates={dates ? from + " — " + until : ""} />
      <OwnHere project={resortKey} name="Layantara Villa Resort" villas />
    </>
  );
}

type Stay = {
  id: string;
  name: string;
  clientId: string;
  arrival: string;
  departure: string;
  units: string[];
  status: string;
  contact: string;
  nationality: string;
  channel: string;
  paymentStatus: string;
  adults: string;
  children: string;
  rateType: string;
  breakfast: string;
  included: string;
  excluded: string;
};
type Management = {
  capacityCsv:string;
  enabled: boolean;
  revision: number;
  stays: Stay[];
  lastSync: number | null;
  missing: number;
  csv: string;
};
export function ResortDesk({ open }: { open: (id: string) => void }) {
  const {t,locale}=useLanguage()
  const [data, set] = useState<Management>(),
    [draft, edit] = useState(""),
    [q, search] = useState(""),
    [busy, lock] = useState(false),
    [message, say] = useState("");
  const [policy,changePolicy]=useState("")
  async function run(action: string) {
    if (busy) return;
    lock(true);
    try {
      if (action !== "manage")
        await call(action, {
          ...(action==="capacity"?{csv:policy, revision:data?.revision}:action === "save"
            ? { csv: draft, revision: data?.revision }
            : {}),
        });
      const response: Management = await call("manage");
      if(data && ((action!=="capacity"&&policy!==data.capacityCsv&&response.capacityCsv!==data.capacityCsv)||
        (action!=="save"&&draft!==data.csv&&response.csv!==data.csv)))throw Error("stale draft")
      set(response);
      if(action==="capacity"||action==="manage")changePolicy(response.capacityCsv)
      if(action==="save"||action==="manage")edit(response.csv);
      say(
        action==="capacity"?t("Вместимость сохранена","Occupancy limits saved"):action === "save"
          ? t("Тарифы сохранены","Rates saved")
          : action === "sync"
            ? t("Синхронизация завершена","Import complete")
            : "",
      );
    } catch {
      say(
        t("Не удалось обновить данные. Проверьте доступ, версию и пересечения тарифов.","Update failed. Check permissions, version and overlapping rules."),
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details
      className="rounded-card border border-line p-4 my-4 space-y-3"
      onToggle={(e) => {
        if (e.currentTarget.open && !data) void run("manage");
      }}
    >
      <summary className="cursor-pointer font-semibold">
        Layantara · {t("бронирования и тарифы","bookings and rates")}
      </summary>
      {message && <p role="status">{message}</p>}
      {data && (
        <>
          <p>
            {data.enabled ? t("Подключение включено","Connection enabled") : t("Подключение отключено","Connection disabled")} ·
            {t("Последний импорт","Last import")}:{" "}
            {data.lastSync
              ? new Date(data.lastSync).toLocaleString(locale, {
                  timeZone: "Asia/Bangkok",
                }) + t(" (Пхукет)"," (Phuket)")
              : "—"}{" "}
            · {t("Нет в последней выгрузке","Missing from latest import")}: {data.missing}
          </p>
          <button
            type="button"
            className={button}
            disabled={!data.enabled || busy}
            onClick={() => run("sync")}
          >
            {t("Обновить бронирования","Refresh bookings")}
          </button>
          <ResortCapacityEditor csv={policy} saved={data.capacityCsv} busy={busy} change={changePolicy} save={()=>run("capacity")}/>
          <LayantaraTermsEditor/>
          <details>
            <summary className="cursor-pointer">
              {t("Нетто-тарифы · THB за ночь","Net rates · THB per night")}
            </summary>
            <p>
              {t("Каждая строка через запятую без заголовка. Код категории или виллы, начало, конец без последней даты (ГГГГ-ММ-ДД), нетто в батах, минимум и максимум ночей. Учитывайте скидки в нетто. Цена для гостя = нетто плюс наценка платформы из условий Layantara выше. От 30 ночей нужен отдельный тариф на весь срок, иначе цена по запросу. Тариф виллы важнее категории. Сохранение заменяет ручные настройки. Если их нет, используется таблица Daily Net Rates.","One comma-separated row per rate, without a header. Enter category or villa code, start, exclusive end (YYYY-MM-DD), discounted net THB, minimum and maximum nights. Guest price is the net plus the platform markup from the Layantara terms above. For 30 nights or more, add a long-stay rate covering the entire stay. Otherwise guests must request a quote. Villa rates take precedence. Saving replaces manual overrides. Daily Net Rates supplies the base rates.")}
            </p>
            <p className="break-words">
              {t("Пример для 30–365 ночей", "Example for 30–365 nights")} ·{" "}
              <code>V1,2027-01-01,2028-01-01,5000,30,365</code>
            </p>
            {villas.map((c) => (
              <p key={c.id}>
                {c.id} · {c.name} · {c.units.join(", ")}
              </p>
            ))}
            <textarea
              className={field + " font-mono py-3"}
              rows={7}
              value={draft}
              disabled={busy}
              onChange={(e) => edit(e.target.value)}
              aria-label={t("Нетто-тарифы","Net rates")}
            />
            <button
              type="button"
              className={button}
              disabled={busy || !draft.trim() || data.csv === draft}
              onClick={() => run("save")}
            >
              {t("Сохранить тарифы","Save rates")}
            </button>
          </details>
          <input
            className={field}
            placeholder="Гость, код виллы или номер брони"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {data.stays
            .filter((s) =>
              [s.name, s.id, ...s.units]
                .join(" ")
                .toLowerCase()
                .includes(q.toLowerCase()),
            )
            .map((s) => (
              <details
                key={s.id}
                className="border-t border-line py-2 break-words"
              >
                <summary className="cursor-pointer">
                  {s.id} · {s.name} · {s.units.join(", ")} · {s.arrival} —{" "}
                  {s.departure} · {s.status}
                </summary>
                <p>
                  {s.contact} · {s.nationality} · {s.channel} ·{" "}
                  {s.paymentStatus}
                </p>
                <p>
                  Взрослые: {s.adults || "—"} · Дети: {s.children || "—"} ·{" "}
                  {s.rateType} · Завтрак: {s.breakfast || "—"}
                </p>
                <p>
                  Включено: {s.included || "—"} · Дополнительно:{" "}
                  {s.excluded || "—"}
                </p>
                {s.clientId ? (
                  <button
                    type="button"
                    className="underline"
                    onClick={() => open(s.clientId)}
                  >
                    Открыть контакт
                  </button>
                ) : (
                  <span>Проверьте контакт вручную</span>
                )}
              </details>
            ))}
        </>
      )}
    </details>
  );
}

type Board = {
  dates: string[];
  units: { code: string; nights: (number | null)[] }[];
};
function NightBoard({
  beds,
  arrival,
  onSelect,
  disabled,
}: {
  beds: number;
  arrival: string;
  onSelect: (date: string, code: string) => void;
  disabled: boolean;
}) {
  const { t, locale } = useLanguage();
  const [board, update] = useState<Board>();
  const [error, fail] = useState(false);
  const [category, select] = useState(villas[0].id);
  const [offset, move] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const data: Board = await call("calendar");
        if (!live) return;
        update(data);
        fail(false);
        move((n) => (n < data.dates.length ? n : 0));
      } catch {
        if (live) {
          update(undefined);
          fail(true);
        }
      }
      if (live) timer = setTimeout(load, 60000);
    }
    void load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  const categories = villas.filter((c) => !beds || c.bedrooms === beds);
  const cat = categories.find((c) => c.id === category) ?? categories[0];
  const firstDay = board?.dates[0];
  useEffect(() => {
    if (firstDay && arrival >= firstDay) {
      const diff = (Date.parse(arrival) - Date.parse(firstDay)) / 86400000;
      if (diff < 60) move(Math.floor(diff / 7) * 7);
    }
  }, [arrival, firstDay]);
  const dates = board?.dates.slice(offset, offset + 7) ?? [];
  return (
    <section
      className="rounded-card bg-mist p-3 min-w-0 space-y-3"
      id="layantara-calendar"
    >
      <h3 className="font-semibold">
        {t("Календарь вилл · THB за ночь", "Villa calendar · THB per night")}
      </h3>
      <select
        className={field}
        value={cat.id}
        onChange={(e) => select(e.target.value)}
        aria-label={t("Категория виллы", "Villa category")}
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {board ? (
        <>
          <div className="flex justify-between items-center gap-2">
            <button
              type="button"
              aria-label={t("Предыдущая неделя", "Previous week")}
              disabled={!offset}
              className="w-11 h-11 rounded-full bg-white disabled:opacity-40"
              onClick={() => move((n) => Math.max(n - 7, 0))}
            >
              ←
            </button>
            <strong>
              {dates[0]} – {dates.at(-1)}
            </strong>
            <button
              type="button"
              aria-label={t("Следующая неделя", "Next week")}
              className="w-11 h-11 rounded-full bg-white disabled:opacity-40"
              disabled={offset + 7 >= board.dates.length}
              onClick={() => move((n) => n + 7)}
            >
              →
            </button>
          </div>
          <div className="overflow-auto max-h-96 rounded-card bg-white">
            <table className="w-full whitespace-nowrap tabular-nums text-sm">
              <thead className="sticky top-0 bg-white z-10">
                <tr>
                  <th className="sticky left-0 bg-white">№</th>
                  {dates.map((d) => (
                    <th key={d} className="p-2">
                      {new Date(d + "T12:00:00").toLocaleDateString(locale, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {board.units
                  .filter((r) => cat.units.includes(r.code))
                  .map((r) => (
                    <tr key={r.code}>
                      <th className="sticky left-0 px-2 bg-white">{r.code}</th>
                      {dates.map((d, i) => {
                        const price = r.nights[offset + i];
                        return (
                          <td key={d}>
                            <button
                              type="button"
                              disabled={disabled || price === -1}
                              title={r.code + " · " + d}
                              className="w-full min-h-11 px-3 rounded-ctl text-brand bg-brand-50 disabled:bg-wash disabled:text-muted"
                              onClick={() => onSelect(d, r.code)}
                            >
                              {price === -1
                                ? "—"
                                : price == null
                                  ? "?"
                                  : (price / 100).toLocaleString(locale)}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs">
            {t(
              "Выберите ночь, чтобы задать дату заезда. Прочерк — недоступно, ? — цена по запросу.",
              "Select a night to set your arrival date. A dash means unavailable, ? means a quote is required.",
            )}
          </p>
        </>
      ) : (
        <p>
          {error
            ? t(
                "Доступность уточняется. Отправьте запрос с датами проживания.",
                "Availability needs confirmation. Send us your preferred dates.",
              )
            : t("Проверяем наличие…", "Checking availability…")}
        </p>
      )}
    </section>
  );
}

const details = [
  [
    "Тропический сад и две спальни с ванными комнатами.",
    "A tropical garden and two en-suite bedrooms.",
  ],
  ["Обе спальни выходят к бассейну.", "Both bedrooms overlook the pool."],
  [
    "Одноэтажная вилла с двумя спальнями и садом у бассейна.",
    "A single-level two-bedroom villa with a garden beside the pool.",
  ],
  [
    "Три спальни с ванными комнатами. В отделке сочетаются тайские и колониальные мотивы.",
    "Three en-suite bedrooms with Thai and colonial design details.",
  ],
  [
    "Все комнаты одноэтажной виллы выходят к бассейну.",
    "All rooms face the pool in this single-storey villa.",
  ],
  [
    "Собственный сад, беседка у воды и ванна в главной спальне.",
    "A private garden, poolside sala and a tub in the main suite.",
  ],
  [
    "Длинный бассейн для плавания ведёт к садовой беседке.",
    "A long lap pool leads to a garden sala.",
  ],
  [
    "Самая большая вилла курорта с открытой гостиной вокруг бассейна.",
    "The largest villa at Layantara, with open-plan living around a large pool.",
  ],
];
type VillaPhoto = { n: string; w: number; h: number; ru: string; en: string };
const villaPhotos = photoSets as Record<string, VillaPhoto[]>;

function VillaPhotos({ index }: { index: number }) {
  const { t } = useLanguage();
  const villa = villas[index];
  const units = villa.units.filter((u) => villaPhotos[u]?.length);
  const [unit, setUnit] = useState(units[0] ?? "");
  const [photo, set] = useState(0);
  const strip = React.useRef<HTMLDivElement>(null);
  const info = (
    <>
      <h3 className="font-semibold text-base">{villa.name}</h3>
      <p>{t(details[index][0], details[index][1])}</p>
      <p className="text-muted">
        {villa.area} {t("м²", "m²")} · {villa.units.join(", ")}
      </p>
    </>
  );
  if (!units.length) return <CategoryPhotos index={index}>{info}</CategoryPhotos>;
  const list = villaPhotos[unit];
  const base = "/bang/layantara/villas/" + unit + "/";
  const go = (next: number) => {
    const i = (next + list.length) % list.length;
    set(i);
    const el = strip.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };
  return (
    <div className="space-y-2">
      {units.length > 1 && (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={t("Фото виллы", "Villa photos")}
        >
          {units.map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={u === unit}
              className="rounded-full min-h-9 border border-line px-3 text-sm aria-pressed:bg-brand aria-pressed:text-white"
              onClick={() => {
                setUnit(u);
                set(0);
                strip.current?.scrollTo({ left: 0 });
              }}
            >
              {u}
            </button>
          ))}
        </div>
      )}
      <div className="relative overflow-hidden rounded-card bg-ink">
        <div
          ref={strip}
          className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            const el = e.currentTarget;
            const i = Math.round(el.scrollLeft / Math.max(el.clientWidth, 1));
            if (i !== photo) set(i);
          }}
        >
          {list.map((p, i) => (
            <a
              key={unit + p.n}
              href={base + p.n + "-1200.webp"}
              target="_blank"
              rel="noreferrer"
              className="block w-full shrink-0 snap-center"
            >
              <img
                alt={villa.name + " · " + unit + " · " + t(p.ru, p.en)}
                className={
                  "w-full aspect-[3/2] " +
                  (p.h > p.w ? "object-contain" : "object-cover")
                }
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
                width={p.w}
                height={p.h}
                src={base + p.n + "-1200.webp"}
                srcSet={
                  base + p.n + "-600.webp 600w, " + base + p.n + "-1200.webp 1200w"
                }
                sizes="(min-width: 768px) 45vw, 100vw"
              />
            </a>
          ))}
        </div>
        <span className="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">
          {unit} · {t(list[photo]?.ru ?? "", list[photo]?.en ?? "")}
        </span>
        <div className="absolute bottom-2 right-2 flex items-center bg-white rounded-full shadow">
          <button
            className="h-11 w-11"
            type="button"
            aria-label={t("Предыдущее фото", "Previous photo")}
            onClick={() => go(photo - 1)}
          >
            ←
          </button>
          <span>
            {photo + 1} / {list.length}
          </span>
          <button
            className="h-11 w-11"
            type="button"
            aria-label={t("Следующее фото", "Next photo")}
            onClick={() => go(photo + 1)}
          >
            →
          </button>
        </div>
      </div>
      {info}
    </div>
  );
}

function CategoryPhotos({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [photo, set] = useState(1);
  const prefix = ["2gr", "2sup", "2gd", "3gr", "3sup", "3gd15", "3gd67", "g8"][
    index
  ];
  const count = index === 4 ? 3 : 4;
  const src = "/bang/layantara/" + prefix + "-" + photo + ".jpg";
  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-card">
        <a href={src} target="_blank" rel="noreferrer">
          <img
            alt={villas[index].name + " · " + photo}
            className="w-full aspect-[3/2] object-cover"
            loading="lazy"
            width="900"
            height="600"
            src={src}
          />
        </a>
        <div className="absolute bottom-2 right-2 flex items-center bg-white rounded-full shadow">
          <button
            className="h-11 w-11"
            type="button"
            aria-label={t("Предыдущее фото", "Previous photo")}
            onClick={() => set(photo === 1 ? count : photo - 1)}
          >
            ←
          </button>
          <span>
            {photo} / {count}
          </span>
          <button
            className="h-11 w-11"
            type="button"
            aria-label={t("Следующее фото", "Next photo")}
            onClick={() => set((photo % count) + 1)}
          >
            →
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}
