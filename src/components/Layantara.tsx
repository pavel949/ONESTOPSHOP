import { StayHost } from "./StayHost";
import { OwnHere } from "./OwnHere";
import { track } from "../utils/analytics";
import { resortKey } from "../domain/residenceOffers";
import LayantaraTermsEditor from "./LayantaraTermsEditor";
import {
  validLookup,
  freshLookup,
  lookupLifetime,
  selectionStillQuoted,
  resortEnquiry,
  type ResortEnquiry,
} from "../domain/resortLookup";
import { RequestReceipt } from "./RequestFields";
import { useCurrency } from "../currency";
import { usePaymentRails } from "../services/paymentRails";
import {
  loadDraft,
  saveDraft,
  clearDraft,
  type VillaOption,
} from "../domain/resortDraft";
import { ResortCapacityEditor } from "./ResortCapacityEditor";
import { allocationFor } from "../domain/resortCapacity";
import { StayFields, BookingAction } from "./StayFields";
import { StayDates } from "./ResortListing";
import { buildAdminWhatsAppUrl } from "../utils/contactRouting";
import { createPortal } from "react-dom";
import { ResortGroups } from "./LayantaraHero";
import { focusVilla, focusedVilla } from "../domain/villaFocus";
import React, { useContext, useEffect, useRef, useState } from "react";
import { GuideContact } from "./GuideContact";
import {
  GuestContactFields,
  replyText,
  useGuestContact,
} from "./GuestContact";
import { useLanguage } from "../i18n";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Images,
  Plus,
  X,
} from "lucide-react";
import villas from "../data/layantara.json";
import photoSets from "../data/layantaraPhotos.json";

const field =
  "min-w-0 w-full min-h-11 bg-white rounded-ctl border border-line px-3";
const button =
  "bg-brand hover:bg-brand-hover text-white rounded-ctl font-semibold min-h-11 px-4 disabled:opacity-50 transition-colors cursor-pointer";

type Option = VillaOption;
type Search = {
  alternative?: {
    from: string;
    until: string;
    code: string;
    total: number;
  } | null;
  minimum: number;
  options: Option[];
};

type VillaCategory = (typeof villas)[number];
type VillaPhoto = { n: string; w: number; h: number; ru: string; en: string };
const villaPhotos = photoSets as Record<string, VillaPhoto[]>;

const categoryDetails: [string, string][] = [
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

const categoryShortSpecs: [string, string][] = [
  ["Закрытый сад · 2 спальни с ванными", "Enclosed garden · 2 en-suite bedrooms"],
  ["Вид на бассейн из обеих спален", "Pool view from both bedrooms"],
  ["Сад у бассейна · одноэтажная вилла", "Poolside garden · single-storey"],
  ["Тайский стиль · 3 спальни с ванными", "Thai-colonial · 3 en-suite bedrooms"],
  ["Все комнаты выходят к бассейну", "Every room faces the pool"],
  ["Сала у воды · ванна в главной спальне", "Poolside sala · main-suite bathtub"],
  ["Бассейн для плавания · садовая сала", "Lap pool · garden sala"],
  ["Флагманская вилла · открытая гостиная", "Largest villa · open-plan pool living"],
];

function formatAreaShort(raw: string): string {
  const parts = raw.split("–").map((s) => Math.round(Number(s.trim())));
  if (parts.some((n) => !Number.isFinite(n))) return raw;
  return parts.length === 2 && parts[0] !== parts[1]
    ? `${parts[0]}–${parts[1]}`
    : String(parts[0]);
}

function getCategoryCover(index: number): {
  src: string;
  srcSet?: string;
  unitLabel: string;
  photoCount: number;
  isSample: boolean;
} {
  const cat = villas[index];
  const photographedUnits = cat.units.filter((u) => villaPhotos[u]?.length);
  if (photographedUnits.length > 0) {
    const firstUnit = photographedUnits[0];
    const list = villaPhotos[firstUnit];
    const base = `/bang/layantara/villas/${firstUnit}/`;
    const first = list[0];
    return {
      src: `${base}${first.n}-1200.webp`,
      srcSet: `${base}${first.n}-600.webp 600w, ${base}${first.n}-1200.webp 1200w`,
      unitLabel: firstUnit,
      photoCount: list.length,
      isSample: photographedUnits.length < cat.units.length,
    };
  }
  const prefix = ["2gr", "2sup", "2gd", "3gr", "3sup", "3gd15", "3gd67", "g8"][
    index
  ];
  const count = index === 4 ? 3 : 4;
  return {
    src: `/bang/layantara/${prefix}-1.jpg`,
    unitLabel: "",
    photoCount: count,
    isSample: true,
  };
}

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
  if (action === "request" && r.status === 410) return r.json();
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}

export function Layantara({
  onEnquiry,
  overview,
}: {
  onEnquiry?: (value: ResortEnquiry | undefined) => void;
  overview?: React.ReactNode;
} = {}) {
  const { t, locale } = useLanguage();
  const { layantaraLive } = usePaymentRails();
  const contact = useContext(GuideContact);
  const [mount, setMount] = useState<HTMLElement | null>(null);
  useEffect(() => setMount(document.getElementById("resort-search")), []);
  const [share, setShare] = useState("");
  const [viewMode, setViewMode] = useState<"cards" | "compare">("cards");
  const [policyTab, setPolicyTab] = useState<"short" | "monthly" | "long">(
    "short",
  );
  const [modalCategoryIdx, setModalCategoryIdx] = useState<number | null>(() => {
    const index = villas.findIndex((v) => v.id === focusedVilla());
    return index < 0 ? null : index;
  });
  useEffect(() => focusVilla(""), []);

  const initial = (k: string) => {
    if (typeof window === "undefined") return "";
    const value = new URLSearchParams(window.location.search).get(k) || "";
    return /^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value
      ? value
      : "";
  };

  const stay = useContext(StayDates);
  const [from, start] = useState(() => initial("villaIn") || stay?.from || ""),
    [until, end] = useState(() => initial("villaOut") || stay?.until || "");
  const [adults, setAdults] = useState(String(stay?.guests || 2)),
    [children, setChildren] = useState("0");
  const updateStay = stay?.update;
  useEffect(() => {
    if (from && until && adults && children)
      updateStay?.(from, until, Number(adults) + Number(children));
  }, [from, until, adults, children]);

  const [result, show] = useState<Search>(),
    [selection, choose] = useState<Option[]>([]);
  const [note, say] = useState(""),
    [busy, lock] = useState(false),
    [sent, done] = useState<{
      id: string;
      summary: string;
      guest?: string;
    } | null>(null);
  const guestForm = useGuestContact();
  const [preferred, prefer] = useState("");
  const [beds, filter] = useState(stay?.bedrooms === 3 ? 3 : 0);
  const [split, setSplit] = useState<
    Record<string, { adults?: string; children?: string }>
  >({});
  const [problem, warn] = useState("");
  const current = React.useRef(selection);
  current.current = selection;

  const min = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bangkok",
  }).format(new Date());
  const [resume, setResume] = useState(() => loadDraft(min));
  const [closedRequest, setClosedRequest] = useState<{
    key: string;
    id: string;
  }>();
  const [recheck, setRecheck] = useState(0);
  const checkedAt = React.useRef(0);
  const [lookupFailed, failLookup] = useState(false);
  const retryLookup = () => {
    failLookup(false);
    show(undefined);
    say("");
    warn("");
    setRecheck((n) => n + 1);
  };

  const { currency, ratesPerUsd, formatPrice } = useCurrency();
  const baht = (satang: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "THB",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(satang / 100);
  const formatThb = (wholeThb: number) => baht(wholeThb * 100);
  const money = (satang: number) => {
    if (currency === "THB" || !(ratesPerUsd.THB > 0)) return baht(satang);
    return formatPrice(satang / 100 / ratesPerUsd.THB, currency, {
      exact: false,
    });
  };
  const moneyWhole = (wholeThb: number) => money(wholeThb * 100);
  const moneyDetailed = (satang: number) => {
    if (currency === "THB" || !(ratesPerUsd.THB > 0)) return baht(satang);
    const estimate = formatPrice(satang / 100 / ratesPerUsd.THB, currency, {
      exact: true,
    });
    return `${estimate} (${baht(satang)})`;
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
    setClosedRequest(undefined);
    failLookup(false);
    setResume(null);
    clearDraft();
    setSplit({});
    setShare("");
    warn("");
    show(undefined);
    choose([]);
    say("");
    done(null);
  };

  const unavailable = t(
    "Живой календарь курорта не подключён — выберите виллу и отправьте запрос, команда проверит даты.",
    "Live resort calendar is offline — choose a villa and send a request for our team to confirm dates.",
  );
  const changed = t(
    "Цена или наличие изменились. Выберите виллы заново.",
    "Price or availability changed. Please select your villas again.",
  );

  useEffect(() => {
    if (!dates || sent || busy) return;
    if (layantaraLive === false) {
      show(undefined);
      failLookup(false);
      say(unavailable);
      return;
    }
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let expiry: ReturnType<typeof setTimeout>;
    let request: AbortController;
    async function load() {
      request = new AbortController();
      const deadline = setTimeout(() => request.abort(), 15000);
      let calendarOffline = false;
      try {
        const next: Search = await call(
          "search",
          {
            from,
            until,
            nearby: true,
            bedrooms: beds,
            adults: Number(adults),
            children: Number(children),
          },
          request.signal,
        );
        if (!live) return;
        if (!validLookup(next) || request.signal.aborted)
          throw Error("calendar");
        checkedAt.current = Date.now();
        failLookup(false);
        clearTimeout(expiry);
        expiry = setTimeout(() => {
          if (live && !freshLookup(checkedAt.current)) {
            show(undefined);
            say(unavailable);
            failLookup(true);
          }
        }, lookupLifetime);
        show(next);
        if (
          current.current.length &&
          !selectionStillQuoted(current.current, next, duration)
        ) {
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
          const status = error instanceof Error ? error.message : "";
          calendarOffline = status === "503";
          failLookup(!calendarOffline);
          say(
            status === "422"
              ? t(
                  "Даты вне календаря курорта · Уточнить у специалиста",
                  "Dates outside the resort calendar · Ask for availability",
                )
              : unavailable,
          );
        }
      } finally {
        clearTimeout(deadline);
      }
      if (live && !calendarOffline) timer = setTimeout(load, 60000);
    }
    void load();
    return () => {
      live = false;
      request.abort();
      clearTimeout(timer);
      clearTimeout(expiry);
    };
  }, [
    from,
    until,
    sent,
    busy,
    locale,
    adults,
    children,
    beds,
    recheck,
    contact?.authenticated,
    layantaraLive,
  ]);

  const selected =
    dates && result && selectionStillQuoted(selection, result, duration)
      ? selection
      : [];

  useEffect(() => {
    const codes = selection.length ? selection.map((v) => v.code) : [preferred];
    onEnquiry?.(
      dates && !sent
        ? resortEnquiry(
            from,
            until,
            Number(adults),
            Number(children),
            beds,
            codes,
            t,
          )
        : undefined,
    );
  }, [
    onEnquiry,
    dates,
    from,
    until,
    adults,
    children,
    beds,
    selection,
    preferred,
    sent,
    locale,
  ]);

  const available = result?.options.filter(
    (o) =>
      !beds ||
      villas.some((c) => c.bedrooms === beds && c.units.includes(o.code)),
  );
  const counts = (available ?? []).reduce(
    (acc, option) => {
      acc[option.fit ?? "review"]++;
      return acc;
    },
    { fits: 0, review: 0, exceeds: 0 },
  );
  const capacitySummary = [
    t("Свободно по календарю", "Available on calendar") +
      " · " +
      (available?.length ?? 0),
    counts.fits && t("Подходят для группы", "Fit your party") + " · " + counts.fits,
    counts.review &&
      t("Вместимость уточнит курорт", "Capacity TBC") + " · " + counts.review,
    counts.exceeds &&
      t("Для части группы", "Part of group only") + " · " + counts.exceeds,
  ]
    .filter(Boolean)
    .join(" · ");

  const total = selected.some((o) => o.total === null)
    ? null
    : selected.reduce((sum, o) => sum + (o.total ?? 0), 0);
  const displayPrice = (value: number | null) =>
    value === null ? t("По запросу", "On request") : moneyDetailed(value);

  const requestPanel = React.useRef<HTMLElement>(null);
  const [reviewVisible, setReviewVisible] = useState(false);
  const reviewing = selected.length > 0 && !sent;

  useEffect(() => {
    if (!reviewing || !requestPanel.current) return;
    const target =
      requestPanel.current.querySelector("[data-request-actions]") ??
      requestPanel.current;
    const observer = new IntersectionObserver(
      ([entry]) => setReviewVisible(entry.intersectionRatio >= 0.9),
      { rootMargin: "-90px 0px -24px", threshold: [0, 0.9, 1] },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [reviewing]);

  const goToRequest = () => {
    requestPanel.current?.focus({ preventScroll: true });
    const panel = requestPanel.current;
    const target = panel?.querySelector("[data-request-actions]");
    if (
      panel &&
      target &&
      target.getBoundingClientRect().bottom -
        panel.getBoundingClientRect().top >
        window.innerHeight - 180
    )
      target.scrollIntoView({ block: "center", behavior: "smooth" });
    else panel?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const toggleVillaOption = (o: Option) => {
    warn("");
    const active = selected.some((s) => s.code === o.code);
    choose(
      active ? selected.filter((s) => s.code !== o.code) : [...selected, o],
    );
  };

  const featured = available?.find((o) => o.code === preferred);
  const validParty =
    /^[0-9]+$/.test(adults) &&
    /^[0-9]+$/.test(children) &&
    Number(adults) > 0 &&
    Number(adults) + Number(children) <= 500;
  const allocation =
    selected.length > 1
      ? allocationFor(
          selected.map((o) => o.code),
          selected.map(({ code }) => ({
            code,
            adults: Number(split[code]?.adults),
            children: Number(split[code]?.children || 0),
          })),
          Number(adults),
          Number(children),
        )
      : null;
  const invalidSplit = selected.length > 1 && !allocation;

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
    ...(allocation || []).map(
      (r) =>
        r.code +
        " · " +
        r.adults +
        " " +
        t("взр.", "adults") +
        " · " +
        r.children +
        " " +
        t("дет.", "children"),
    ),
    ...selected.map((o) =>
      [
        o.code,
        villas.find((c) => c.units.includes(o.code))?.name,
        o.total === null ? t("По запросу", "On request") : moneyDetailed(o.total),
      ].join(" · "),
    ),
    t(
      "Подтвердите, пожалуйста, наличие и условия.",
      "Please confirm availability and terms.",
    ),
  ].join("\n");

  const selectionKey = JSON.stringify([
    from,
    until,
    selected,
    allocation,
    adults,
    children,
  ]);
  const repeatOf =
    closedRequest?.key === selectionKey ? closedRequest.id : undefined;

  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (
      !contact ||
      !selected.length ||
      busy ||
      invalidSplit ||
      (selected.length === 1 && selected[0].fit === "exceeds")
    )
      return;
    if (!freshLookup(checkedAt.current)) {
      retryLookup();
      return;
    }
    lock(true);
    let keepPlace = false;
    try {
      const guest = contact.authenticated ? undefined : guestForm.value;
      if (guest === null) {
        document
          .querySelector("#villa-request [data-guest-contact]")
          ?.scrollIntoView({ block: "center" });
        warn(
          t(
            "Укажите имя и телефон с кодом страны.",
            "Add your name and a phone number with the country code.",
          ),
        );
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
      if (receipt?.closedId) {
        setClosedRequest({ key: selectionKey, id: receipt.closedId });
        warn(
          t(
            "Предыдущая заявка закрыта. Для новой заявки подтвердите отправку ещё раз.",
            "Your earlier request is closed. Confirm again to send a new request.",
          ),
        );
        return;
      }
      if (!receipt?.id) throw Error("missing confirmation");
      if (!receipt.existing) track("enquiry_submit", { kind: "booking_inquiry", destination: "phuket" });
      clearDraft();
      setResume(null);
      done({
        id: receipt.id,
        summary: quoteText,
        guest: guest && replyText(guest, t),
      });
      say(
        (receipt.existing
          ? t(
              "Такая заявка уже есть. Проверьте её статус в переписке.",
              "You already have this request. Open it to check the current status.",
            )
          : t(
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
        warn(
          t(
            "Слишком много заявок подряд. Напишите нам в WhatsApp.",
            "Too many requests in a row. Please message us on WhatsApp.",
          ),
        );
      } else {
        warn(
          t(
            "Не удалось подтвердить отправку. Проверьте сообщения перед повторной попыткой.",
            "Submission could not be verified. Check messages before trying again.",
          ),
        );
      }
    } finally {
      if (!keepPlace)
        document
          .getElementById("villa-results")
          ?.scrollIntoView({ block: "start" });
      lock(false);
    }
  }

  async function signInInstead() {
    if (!contact || busy) return;
    saveDraft({
      from,
      until,
      adults: Number(adults),
      children: Number(children),
      beds,
      selected,
      allocation,
      created: Date.now(),
    });
    await contact.signIn();
  }

  const picker = (
    <div
      id="villa-dates"
      className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-3 p-4 border border-line rounded-card bg-white shadow-sm items-start text-sm font-medium"
    >
      <div className="col-span-full flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line/70">
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-mist rounded-ctl"
          role="group"
          aria-label={t("Число спален", "Bedrooms")}
        >
          {[0, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              className="min-h-9 rounded-ctl px-3.5 text-xs sm:text-sm font-medium text-muted hover:text-ink aria-pressed:bg-white aria-pressed:text-brand aria-pressed:font-semibold aria-pressed:shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-pressed={beds === n}
              onClick={() => {
                reset();
                filter(n);
                prefer("");
              }}
            >
              {n
                ? n + " " + t("спальни", "bedrooms")
                : t("Все виллы", "All villas")}
            </button>
          ))}
        </div>
        {dates && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span role="status" className="font-medium text-ink tabular-nums">
              {note === unavailable
                ? t("Наличие по запросу", "Availability on request")
                : note ||
                  (result
                    ? capacitySummary
                    : t("Проверяем наличие…", "Checking availability…"))}
            </span>
            <button
              type="button"
              className="text-brand hover:underline min-h-9 whitespace-nowrap cursor-pointer"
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
              <span role="status" className="break-all text-confirmed">
                {share}
              </span>
            )}
          </div>
        )}
      </div>

      {resume && contact?.authenticated && !sent && !busy && (
        <div className="col-span-full bg-mist rounded-ctl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>
            {t("Черновик до входа", "Before sign-in")} · {resume.from} –{" "}
            {resume.until} · {resume.selected.map((v) => v.code).join(", ")}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={button + " text-xs min-h-9 px-3"}
              onClick={() => {
                const draft = loadDraft(min);
                setResume(null);
                if (!draft || draft.created !== resume.created) return;
                reset();
                start(draft.from);
                end(draft.until);
                filter(draft.beds);
                prefer("");
                setAdults(String(draft.adults));
                setChildren(String(draft.children));
                setSplit(
                  Object.fromEntries(
                    (draft.allocation ?? []).map((v) => [
                      v.code,
                      {
                        adults: String(v.adults),
                        children: String(v.children),
                      },
                    ]),
                  ),
                );
                choose(draft.selected);
                setRecheck((n) => n + 1);
              }}
            >
              {t("Восстановить и проверить заново", "Restore and recheck")}
            </button>
            <button
              type="button"
              className="min-h-9 px-2 text-brand hover:underline cursor-pointer"
              onClick={() => {
                setResume(null);
                clearDraft();
              }}
            >
              {t("Удалить черновик", "Discard draft")}
            </button>
          </div>
        </div>
      )}

      <StayFields
        wide
        t={t}
        min={min}
        form="layantara"
        from={from}
        until={until}
        guests={adults}
        childrenCount={children}
        busy={busy}
        maxGuests={500}
        onArrival={(value) => {
          reset();
          prefer("");
          if (until <= value) end("");
          start(value);
        }}
        onDeparture={(value) => {
          reset();
          end(value);
        }}
        onGuests={(v) => {
          reset();
          setAdults(v);
        }}
        onChildren={(v) => {
          reset();
          setChildren(v);
        }}
      />
      <button
        type="button"
        disabled={busy}
        className={button + " lg:mt-[1.375rem] whitespace-nowrap"}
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
            ?.scrollIntoView({ block: "start", behavior: "smooth" });
        }}
      >
        {t("Проверить даты", "Check dates")}
      </button>
    </div>
  );

  const visibleCategories = villas
    .map((c, index) => ({ c, index }))
    .filter(({ c }) => !beds || c.bedrooms === beds);

  const activeCategoryIndex = modalCategoryIdx;
  const activeCategoryRows =
    activeCategoryIndex !== null
      ? result?.options.filter((o) =>
          villas[activeCategoryIndex].units.includes(o.code),
        )
      : undefined;

  return (
    <div className="space-y-10">
      <form onSubmit={request} className="space-y-8" id="layantara">
        {mount ? createPortal(picker, mount) : picker}

        <div id="villa-results" className="scroll-mt-24 space-y-3">
          {from && until && !dates && (
            <p role="alert" className="text-sm font-medium text-danger">
              {t("Проверьте даты", "Check your dates")}
            </p>
          )}
          {preferred && !until && (
            <p role="status" className="text-sm text-ink">
              {preferred} ·{" "}
              {t("Укажите дату выезда", "Choose your checkout date")}
            </p>
          )}
          {dates && !result && !note && !sent && (
            <p role="status" className="text-sm text-muted">
              {t("Проверяем свободные виллы…", "Checking availability…")}
            </p>
          )}
          {problem && (
            <p role="alert" className="text-sm font-medium text-danger">
              {problem}
            </p>
          )}
          {lookupFailed && !sent && (
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={retryLookup}
            >
              {t("Повторить проверку", "Retry availability check")}
            </button>
          )}
          {dates && !sent && (
            <div className="rounded-card bg-mist px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <strong className="text-ink tabular-nums">
                  {t("Проживание", "Stay")} · {duration}{" "}
                  {t("ноч.", "nights")} ({from} – {until})
                </strong>
                <p className="text-xs text-muted">
                  {duration >= 30
                    ? t(
                        "От 30 ночей показываем цену при наличии тарифа на весь срок. В остальных случаях запросите расчёт у курорта.",
                        "For 30 nights or more, we show a price when a long-stay rate covers your dates. Otherwise, ask the resort for a quote.",
                      )
                    : full
                      ? t(
                          "100% для подтверждения · возврат и перенос не предусмотрены · завтрак, уборка, вода и электричество включены",
                          "100% to confirm · non-refundable · breakfast, housekeeping, water and electricity included",
                        )
                      : t(
                          "50% для подтверждения, остаток при заезде · депозит 3 000 THB · завтрак и уборка включены",
                          "50% to confirm, balance at check-in · THB 3,000 deposit · breakfast & housekeeping included",
                        ) +
                        (flexible
                          ? t(
                              " · бесплатная отмена за 14 дней",
                              " · free cancellation 14 days prior",
                            )
                          : "")}
                </p>
              </div>
              {featured && !selected.some((o) => o.code === preferred) && (
                <button
                  type="button"
                  className={button + " text-xs min-h-10 px-3.5"}
                  disabled={busy}
                  onClick={() => toggleVillaOption(featured)}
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
                  className={button + " text-xs min-h-10 px-3.5"}
                  onClick={goToRequest}
                >
                  {t("К заявке", "Review request")} · {selected.length}
                </button>
              )}
            </div>
          )}

          {sent && (
            <div className="space-y-2">
              {sent.guest ? (
                <div
                  data-request-receipt=""
                  className="rounded-card bg-mist p-4 space-y-1 text-sm"
                >
                  <strong className="block">Layantara Villa Resort</strong>
                  <span className="block">{note}</span>
                  <span className="block font-semibold">{sent.guest}</span>
                </div>
              ) : (
                <RequestReceipt
                  id={sent.id}
                  title="Layantara Villa Resort"
                  detail={note}
                />
              )}
              <a
                className="inline-flex min-h-11 items-center text-sm text-brand underline"
                target="_blank"
                rel="noopener noreferrer"
                href={buildAdminWhatsAppUrl(
                  [t("По заявке", "Regarding request") + " #" + sent.id, sent.summary].join(
                    "\n",
                  ),
                )}
              >
                {t("Уточнить по заявке в WhatsApp", "Follow up on WhatsApp")}
              </a>
            </div>
          )}

          {note && !sent && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-white px-4 py-3 text-sm">
              <p role="status" className="font-medium text-brand">
                {note}
              </p>
              <button
                type="button"
                className="text-brand underline min-h-10 cursor-pointer"
                onClick={() =>
                  document
                    .getElementById("consult")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                {t("Связаться с хостом", "Contact your host")}
              </button>
            </div>
          )}

          {result?.alternative && !sent && !busy && (
            <div className="rounded-card border border-line bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <p className="text-xs text-muted">
                  {t("Ближайшие даты для вашей группы", "Nearby dates for your party")} ·{" "}
                  {result.alternative.code}
                </p>
                <p className="font-semibold text-ink tabular-nums">
                  {result.alternative.from} – {result.alternative.until} ·{" "}
                  {moneyDetailed(result.alternative.total)}{" "}
                  {t("за весь срок", "per stay")}
                </p>
              </div>
              <button
                type="button"
                className={button + " text-xs"}
                onClick={() => {
                  const next = result.alternative;
                  if (!next) return;
                  reset();
                  prefer(next.code);
                  start(next.from);
                  end(next.until);
                }}
              >
                {t("Проверить эти даты", "Check these dates")}
              </button>
            </div>
          )}

          {available && !sent && !note && !available.length && (
            <div className="rounded-card bg-mist p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>
                {t(
                  "По выбранному фильтру свободных вилл нет.",
                  "No villas match this bedroom filter.",
                )}
              </span>
              <button
                type="button"
                className={button + " text-xs"}
                onClick={() => {
                  reset();
                  filter(0);
                }}
              >
                {t("Все категории", "All categories")}
              </button>
            </div>
          )}
        </div>

        {/* BAND 2: FULL-WIDTH VILLA CATEGORIES SHOWCASE */}
        <section id="villa-types" className="scroll-mt-24 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">
                {t("Категории вилл", "Villa categories")} ·{" "}
                <span className="font-normal text-muted tabular-nums">
                  {visibleCategories.length}
                </span>
              </h2>
              <p className="text-sm text-muted">
                {dates && result
                  ? t(
                      "Показаны цены за весь выбранный срок. Откройте категорию, чтобы посмотреть фото и выбрать конкретную виллу.",
                      "Totals shown for your selected dates. Open any category to browse photos and choose a specific villa.",
                    )
                  : t(
                      "Базовые сезонные цены за ночь (низкий сезон). Укажите даты выше для точного расчёта.",
                      "Starting green-season nightly rates. Select dates above for exact stay totals.",
                    )}
              </p>
            </div>

            <div
              className="inline-flex items-center gap-1 p-1 bg-mist rounded-ctl shrink-0"
              role="group"
              aria-label={t("Вид списка", "Layout view")}
            >
              <button
                type="button"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                className="min-h-9 px-3.5 rounded-ctl text-xs font-medium text-muted hover:text-ink aria-pressed:bg-white aria-pressed:text-ink aria-pressed:font-semibold aria-pressed:shadow-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                {t("Карточки", "Cards")}
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "compare"}
                onClick={() => setViewMode("compare")}
                className="min-h-9 px-3.5 rounded-ctl text-xs font-medium text-muted hover:text-ink aria-pressed:bg-white aria-pressed:text-ink aria-pressed:font-semibold aria-pressed:shadow-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                {t("Сравнить", "Compare")}
              </button>
            </div>
          </div>

          {viewMode === "cards" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleCategories.map(({ c, index }) => {
                const cover = getCategoryCover(index);
                const rows = result?.options.filter((o) =>
                  c.units.includes(o.code),
                );
                const chosenInCat = selected.filter((o) =>
                  c.units.includes(o.code),
                );
                const minQuoted =
                  rows && rows.length
                    ? rows.reduce<number | null>((acc, o) => {
                        if (o.total === null) return acc;
                        return acc === null ? o.total : Math.min(acc, o.total);
                      }, null)
                    : null;
                const unavailableForDates = Boolean(
                  dates && result && !note && rows && rows.length === 0,
                );
                const singleOpen =
                  rows && rows.length === 1 && !unavailableForDates
                    ? rows[0]
                    : null;
                const areaLabel = formatAreaShort(c.area);

                return (
                  <article
                    key={c.id}
                    className={`group flex flex-col rounded-card bg-white overflow-hidden border transition-all min-w-0 ${
                      chosenInCat.length > 0
                        ? "border-brand shadow-md"
                        : "border-line hover:border-brand/40 hover:shadow-md"
                    } ${unavailableForDates ? "opacity-75" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => setModalCategoryIdx(index)}
                      className="relative aspect-[4/3] w-full overflow-hidden bg-mist cursor-pointer text-left"
                    >
                      <img
                        src={cover.src}
                        srcSet={cover.srcSet}
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        alt={c.name}
                        loading={index < 3 ? "eager" : "lazy"}
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 bg-ink/75 text-white text-xs font-medium px-2 py-1 rounded-full tabular-nums">
                        <Images className="w-3.5 h-3.5" aria-hidden="true" />
                        {cover.photoCount}
                      </span>
                      {cover.isSample && cover.unitLabel && (
                        <span className="pointer-events-none absolute left-2.5 bottom-2.5 bg-ink/70 text-white text-xs px-2 py-0.5 rounded-ctl">
                          {t("Пример", "Sample")}: {cover.unitLabel}
                        </span>
                      )}
                    </button>

                    <div className="p-4 flex-1 flex flex-col gap-2">
                      <p className="text-xs text-muted tabular-nums">
                        {c.bedrooms} {t("сп.", "BR")} · {areaLabel}{" "}
                        {t("м²", "m²")} · {c.units.length}{" "}
                        {c.units.length === 1
                          ? t("вилла", "villa")
                          : t("вилл", "villas")}
                      </p>

                      <button
                        type="button"
                        onClick={() => setModalCategoryIdx(index)}
                        className="text-left text-base font-semibold text-ink group-hover:text-brand transition-colors cursor-pointer"
                      >
                        {c.name}
                      </button>

                      <p className="text-xs text-muted line-clamp-1">
                        {t(categoryShortSpecs[index][0], categoryShortSpecs[index][1])}
                      </p>

                      <div className="mt-auto pt-3 border-t border-line/70 flex items-end justify-between gap-3">
                        <div className="min-w-0 tabular-nums">
                          {dates && result && !note ? (
                            unavailableForDates ? (
                              <span className="block text-sm font-medium text-muted">
                                {t("Занято на даты", "Unavailable")}
                              </span>
                            ) : minQuoted !== null ? (
                              <>
                                <span className="block text-base font-semibold text-ink">
                                  {rows && rows.length > 1
                                    ? t("от ", "from ")
                                    : ""}
                                  {money(minQuoted)}
                                </span>
                                <span className="block text-xs text-muted">
                                  {duration} {t("ноч.", "nights")} ·{" "}
                                  {rows?.length}{" "}
                                  {t("свободно", "open")}
                                </span>
                              </>
                            ) : (
                              <span className="block text-sm font-semibold text-ink">
                                {t("Цена по запросу", "Price on request")}
                              </span>
                            )
                          ) : (
                            <>
                              <span className="block text-base font-semibold text-ink">
                                {t("от ", "from ")}
                                {moneyWhole(c.publicNightly.green)}
                                <span className="text-xs font-normal text-muted">
                                  {" "}
                                  / {t("ночь", "night")}
                                </span>
                              </span>
                              <span className="block text-xs text-muted">
                                {currency !== "THB" && ratesPerUsd.THB > 0
                                  ? `${formatThb(c.publicNightly.green)} · `
                                  : ""}
                                {t("низкий сезон", "green season")}
                              </span>
                            </>
                          )}
                        </div>

                        {singleOpen && !sent ? (
                          <button
                            type="button"
                            disabled={busy}
                            aria-pressed={chosenInCat.length > 0}
                            onClick={() => toggleVillaOption(singleOpen)}
                            className={`min-h-10 px-3.5 rounded-ctl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              chosenInCat.length > 0
                                ? "bg-brand text-white"
                                : "border border-brand text-brand hover:bg-brand hover:text-white"
                            }`}
                          >
                            {chosenInCat.length > 0 ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                {t("Выбрана", "Selected")}
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                {t("Выбрать", "Select")}
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setModalCategoryIdx(index)}
                            className={`min-h-10 px-3.5 rounded-ctl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              chosenInCat.length > 0
                                ? "bg-brand text-white"
                                : unavailableForDates
                                  ? "border border-line text-muted hover:text-ink"
                                  : "bg-brand hover:bg-brand-hover text-white"
                            }`}
                          >
                            {chosenInCat.length > 0
                              ? `${t("Выбрано", "Selected")} · ${chosenInCat.length}`
                              : dates && rows && rows.length > 0
                                ? t("Выбрать виллу", "Choose villa")
                                : t("Подробнее", "View details")}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-card border border-line bg-white">
              <table className="w-full text-left text-sm tabular-nums whitespace-nowrap">
                <thead className="bg-mist text-xs text-muted border-b border-line">
                  <tr>
                    <th className="py-3 px-4 font-semibold">
                      {t("Категория", "Category")}
                    </th>
                    <th className="py-3 px-3 font-semibold">
                      {t("Спальни", "Bedrooms")}
                    </th>
                    <th className="py-3 px-3 font-semibold">
                      {t("Площадь", "Area")}
                    </th>
                    <th className="py-3 px-3 font-semibold">
                      {t("Вилл", "Villas")}
                    </th>
                    <th className="py-3 px-3 font-semibold">
                      {t("Особенность", "Highlight")}
                    </th>
                    <th className="py-3 px-3 font-semibold">
                      {dates && result
                        ? t("Итого за срок", "Stay total")
                        : t("От / ночь", "From / night")}
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">
                      {t("Действие", "Action")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleCategories.map(({ c, index }) => {
                    const rows = result?.options.filter((o) =>
                      c.units.includes(o.code),
                    );
                    const minQuoted =
                      rows && rows.length
                        ? rows.reduce<number | null>((acc, o) => {
                            if (o.total === null) return acc;
                            return acc === null
                              ? o.total
                              : Math.min(acc, o.total);
                          }, null)
                        : null;
                    return (
                      <tr key={c.id} className="hover:bg-mist/50">
                        <td className="py-3 px-4 font-semibold text-ink">
                          {c.name}
                        </td>
                        <td className="py-3 px-3 text-body">{c.bedrooms}</td>
                        <td className="py-3 px-3 text-body">
                          {formatAreaShort(c.area)} {t("м²", "m²")}
                        </td>
                        <td className="py-3 px-3 text-body">
                          {c.units.length}
                        </td>
                        <td className="py-3 px-3 text-muted text-xs max-w-[260px] truncate">
                          {t(
                            categoryShortSpecs[index][0],
                            categoryShortSpecs[index][1],
                          )}
                        </td>
                        <td className="py-3 px-3 font-semibold text-ink">
                          {dates && result && !note
                            ? rows && rows.length > 0
                              ? minQuoted !== null
                                ? `${t("от ", "from ")}${money(minQuoted)}`
                                : t("По запросу", "On request")
                              : t("Нет мест", "Unavailable")
                            : `${t("от ", "from ")}${moneyWhole(c.publicNightly.green)}`}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setModalCategoryIdx(index)}
                            className="text-xs font-semibold text-brand hover:underline min-h-9 cursor-pointer"
                          >
                            {t("Открыть", "Open")} →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* STICKY SUMMARY BAR WHEN VILLAS SELECTED & PANEL OUT OF VIEW */}
        {reviewing &&
          !reviewVisible &&
          createPortal(
            <div className="fixed inset-x-0 z-30 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-4 lg:max-w-3xl lg:mx-auto lg:rounded-card bg-white border-t lg:border border-line shadow-lg px-4 py-3 flex items-center justify-between gap-3">
              <div role="status" className="min-w-0 text-sm tabular-nums">
                <span className="block truncate text-xs text-muted">
                  {t("Выбрано", "Selected")} ·{" "}
                  {selected.map((o) => o.code).join(", ")} · {duration}{" "}
                  {t("ноч.", "nights")}
                </span>
                <strong className="text-ink">{displayPrice(total)}</strong>
              </div>
              <button
                type="button"
                className={button + " shrink-0 text-sm whitespace-nowrap"}
                onClick={goToRequest}
              >
                {t("Перейти к заявке", "Review request")}
              </button>
            </div>,
            document.body,
          )}

        {/* LIVE BOOKING REQUEST PANEL */}
        {reviewing && (
          <section
            ref={requestPanel}
            id="villa-request"
            tabIndex={-1}
            className="scroll-mt-24 rounded-card border border-brand/30 bg-white p-5 sm:p-6 space-y-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
              <div>
                <h3 className="text-xl font-semibold text-ink">
                  {t("Ваша заявка", "Your request")}
                </h3>
                <p className="text-sm text-muted tabular-nums mt-0.5">
                  {from} – {until} · {duration} {t("ноч.", "nights")} ·{" "}
                  {t("Гостей", "Guests")} {Number(adults) + Number(children)}
                </p>
              </div>
              <div className="text-left sm:text-right tabular-nums">
                <span className="block text-xs text-muted">
                  {t("Итого за проживание", "Stay total")}
                </span>
                <strong className="text-xl font-semibold text-ink">
                  {displayPrice(total)}
                </strong>
                {total !== null && duration > 1 && (
                  <span className="block text-xs text-muted">
                    {t("В среднем за ночь", "Nightly average")} ·{" "}
                    {moneyDetailed(total / duration)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {selected.map((s) => (
                <button
                  type="button"
                  key={s.code}
                  disabled={busy}
                  aria-label={t("Убрать виллу ", "Remove villa ") + s.code}
                  className="min-h-10 px-3.5 rounded-full bg-mist hover:bg-wash text-sm font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
                  onClick={() =>
                    choose(selected.filter((x) => x.code !== s.code))
                  }
                >
                  <span>
                    {s.code} ·{" "}
                    {villas.find((c) => c.units.includes(s.code))?.name}
                  </span>
                  <X className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
                </button>
              ))}
            </div>

            {selected.some((o) => !o.fit || o.fit === "review") && (
              <p className="text-sm text-muted">
                {t(
                  "Курорт проверит вместимость перед подтверждением.",
                  "The resort will check capacity before confirming your stay.",
                )}
              </p>
            )}

            {selected.length > 1 && (
              <fieldset className="space-y-3" disabled={busy}>
                <legend className="text-sm font-semibold text-ink">
                  {t(
                    "Распределите гостей по виллам",
                    "Assign guests to each villa",
                  )}
                </legend>
                {selected.map(({ code }) => (
                  <div
                    key={code}
                    className="grid grid-cols-[auto_1fr_1fr] items-center gap-3"
                  >
                    <strong className="text-sm font-mono w-14">{code}</strong>
                    {(["adults", "children"] as const).map((k) => (
                      <label key={k} className="min-w-0 text-xs text-muted">
                        <span className="sr-only">{code} </span>
                        {k === "adults"
                          ? t("Взрослые", "Adults")
                          : t("Дети", "Children")}
                        <input
                          className={field + " w-full mt-1 text-sm text-ink"}
                          type="number"
                          inputMode="numeric"
                          min={k === "adults" ? 1 : 0}
                          max={k === "adults" ? adults : children}
                          value={
                            split[code]?.[k] ?? (k === "children" ? "0" : "")
                          }
                          onChange={(e) => {
                            const v = e.currentTarget.value;
                            setSplit((prev) => ({
                              ...prev,
                              [code]: { ...prev[code], [k]: v },
                            }));
                          }}
                        />
                      </label>
                    ))}
                  </div>
                ))}
                <p role="status" className="text-xs text-muted">
                  {invalidSplit
                    ? t(
                        "Распределите всех гостей, минимум один взрослый на виллу.",
                        "Assign all guests with at least one adult per villa.",
                      )
                    : t(
                        "Распределение должен подтвердить курорт.",
                        "The resort must confirm the allocation.",
                      )}
                </p>
              </fieldset>
            )}

            {contact && !contact.authenticated && (
              <GuestContactFields
                contact={guestForm}
                id="villa-guest"
                busy={busy}
                signIn={() => void signInInstead()}
              />
            )}
            {problem && !contact?.authenticated && (
              <p role="alert" className="text-sm text-danger">
                {problem}
              </p>
            )}

            <div
              data-request-actions=""
              className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-line"
            >
              <StayHost compact />
              <div className="flex flex-wrap items-center gap-3">
                {selected.length === 1 && selected[0].fit === "exceeds" ? (
                  <p role="alert" className="text-sm text-danger">
                    {t(
                      "Нужна ещё одна вилла или меньшая группа",
                      "Select another villa or reduce the group",
                    )}
                  </p>
                ) : repeatOf ? (
                  <button
                    type="submit"
                    className={button}
                    disabled={busy || !contact || !validParty || invalidSplit}
                  >
                    {t("Отправить новую заявку", "Send a new request")}
                  </button>
                ) : (
                  <BookingAction
                    t={t}
                    signedIn
                    guest={!contact?.authenticated}
                    busy={busy}
                    disabled={!contact || !validParty || invalidSplit}
                    mode="request"
                  />
                )}
                {validParty && !busy && !invalidSplit && (
                  <a
                    className="inline-flex items-center text-sm text-brand min-h-11 underline"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={buildAdminWhatsAppUrl(quoteText)}
                  >
                    {t("Открыть запрос в WhatsApp", "Open request in WhatsApp")}
                  </a>
                )}
              </div>
              {!validParty && (
                <p role="alert" className="w-full text-sm text-danger">
                  {t(
                    "Проверьте число взрослых и детей.",
                    "Check the adult and child counts.",
                  )}
                </p>
              )}
            </div>
          </section>
        )}

        {/* BAND 3: COLLAPSIBLE CATEGORY/VILLA CALENDAR */}
        <NightBoard
          beds={beds}
          arrival={from}
          disabled={busy}
          onSelect={(d, code) => {
            prefer(code);
            if (!until || until <= d) {
              reset();
              start(d);
              end("");
            } else {
              reset();
              start(d);
              end(until);
            }
            document
              .getElementById("villa-dates")
              ?.scrollIntoView({ block: "center", behavior: "smooth" });
          }}
        />

        {/* BAND 4: TABBED POLICIES & STAY TERMS */}
        <section
          id="villa-terms"
          className="scroll-mt-24 rounded-card border border-line bg-white p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-ink">
              {t("Условия проживания и отмены", "Stay & cancellation policies")}
            </h2>
            <div
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-mist rounded-ctl"
              role="group"
              aria-label={t("Срок проживания", "Length of stay")}
            >
              {(
                [
                  ["short", t("До 29 ночей", "1–29 nights")],
                  ["monthly", t("30–89 ночей", "30–89 nights")],
                  ["long", t("От 3 месяцев", "3+ months / annual")],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={policyTab === id}
                  onClick={() => setPolicyTab(id)}
                  className="min-h-9 px-3 rounded-ctl text-xs font-medium text-muted hover:text-ink aria-pressed:bg-white aria-pressed:text-brand aria-pressed:font-semibold aria-pressed:shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm pb-4 border-b border-line tabular-nums">
            <div>
              <dt className="text-xs text-muted">{t("Заезд", "Check-in")}</dt>
              <dd className="font-semibold text-ink mt-0.5">15:00</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t("Выезд", "Check-out")}</dt>
              <dd className="font-semibold text-ink mt-0.5">12:00</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">
                {t("Залог", "Security deposit")}
              </dt>
              <dd className="font-semibold text-ink mt-0.5">
                {policyTab === "short"
                  ? "3 000 THB"
                  : policyTab === "monthly"
                    ? "35 000 THB"
                    : t("от 35 000 THB / 1–2 мес.", "From THB 35,000")}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">
                {t("Питомцы / доп. кровать", "Pets / extra bed")}
              </dt>
              <dd className="font-semibold text-ink mt-0.5">
                {t("10 000 / 1 000 THB", "THB 10,000 / 1,000")}
              </dd>
            </div>
          </dl>

          {policyTab === "short" && (
            <div className="grid gap-4 sm:grid-cols-2 text-sm text-body leading-relaxed">
              <p>
                {t(
                  "До 29 ночей включены завтрак, ежедневная уборка, вода и электричество. Дополнительная кровать — 1 000 THB за ночь по согласованию. Размещение с питомцем требует предварительного согласования и возвратного залога 10 000 THB.",
                  "For up to 29 nights, breakfast, daily housekeeping, water and electricity are included. An extra bed costs THB 1,000 per night, subject to approval. Pets require prior approval and a refundable THB 10,000 deposit.",
                )}
              </p>
              <p>
                {t(
                  "С мая по сентябрь отмена бесплатна не позднее чем за 14 дней. В остальные сезоны предоплата не возвращается. С 17 декабря по 10 января требуется полная оплата, перенос дат невозможен. При смене сезонов действуют более строгие условия.",
                  "For stays entirely within May–September, cancel at least 14 days before arrival for a full refund. Prepayments in other seasons are non-refundable. From 17 December to 10 January, full payment is required and dates cannot change. The strictest applicable terms govern the stay.",
                )}
              </p>
            </div>
          )}

          {policyTab === "monthly" && (
            <p className="text-sm text-body leading-relaxed max-w-3xl">
              {t(
                "От 30 до 89 ночей — 50% при бронировании, остаток до приезда. Предоплата невозвратная, залог 35 000 THB. При помесячной аренде уборка и смена белья раз в неделю, завтрак не включён. Электричество и вода по счётчику — 8 и 50 THB за единицу соответственно.",
                "For 30–89 nights, 50% is due at booking and the balance before arrival. The prepayment is non-refundable and the deposit is THB 35,000. Monthly stays include weekly cleaning and linen changes. Breakfast is excluded. Metered electricity and water cost THB 8 and 50 per unit respectively.",
              )}
            </p>
          )}

          {policyTab === "long" && (
            <p className="text-sm text-body leading-relaxed max-w-3xl">
              {t(
                "От 3 месяцев первый месяц оплачивается заранее и не возвращается. Дальше оплата ежемесячная. При досрочном выезде предупредите за 30 дней. Депозит — 35 000 THB, от 6 месяцев — месячная аренда. При годовом договоре залог — два месяца, отмена по договору.",
                "For stays from three months, the first month is prepaid and non-refundable, then rent is paid monthly. Give 30 days’ notice for early departure. The deposit is THB 35,000, rising to one month’s rent from six months. Annual leases require two months’ deposit and contractual cancellation terms.",
              )}
            </p>
          )}
        </section>
      </form>

      {/* BAND 5 & 6: OVERVIEW, FACILITIES, CONTACT HOST & LOCATION */}
      {overview}

      {/* BAND 7: SECONDARY SCENARIOS (GROUPS/MICE + OWNERSHIP) */}
      <div className="grid gap-6 lg:grid-cols-2 items-stretch pt-2 border-t border-line">
        <ResortGroups dates={dates ? from + " — " + until : ""} />
        <div className="h-full [&>section]:h-full">
          <OwnHere
            project={resortKey}
            name="Layantara Villa Resort"
            villas
          />
        </div>
      </div>

      {/* CATEGORY DETAIL MODAL */}
      {activeCategoryIndex !== null && (
        <CategoryModal
          index={activeCategoryIndex}
          close={() => setModalCategoryIdx(null)}
          datesSet={Boolean(dates && result && !note)}
          duration={duration}
          rows={activeCategoryRows}
          selected={selected}
          busy={busy}
          sent={Boolean(sent)}
          onToggleUnit={toggleVillaOption}
          money={money}
          moneyWhole={moneyWhole}
          formatThb={formatThb}
          currency={currency}
          ratesPerUsd={ratesPerUsd}
          onJumpDates={() => {
            setModalCategoryIdx(null);
            document
              .getElementById("villa-dates")
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
        />
      )}
    </div>
  );
}

function CategoryModal({
  index,
  close,
  datesSet,
  duration,
  rows,
  selected,
  busy,
  sent,
  onToggleUnit,
  money,
  moneyWhole,
  formatThb,
  currency,
  ratesPerUsd,
  onJumpDates,
}: {
  index: number;
  close: () => void;
  datesSet: boolean;
  duration: number;
  rows?: Option[];
  selected: Option[];
  busy: boolean;
  sent: boolean;
  onToggleUnit: (o: Option) => void;
  money: (satang: number) => string;
  moneyWhole: (wholeThb: number) => string;
  formatThb: (wholeThb: number) => string;
  currency: string;
  ratesPerUsd: Record<string, number>;
  onJumpDates: () => void;
}) {
  const { t } = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cat: VillaCategory = villas[index];
  const photographedUnits = cat.units.filter((u) => villaPhotos[u]?.length);
  const [unit, setUnit] = useState(photographedUnits[0] ?? "");
  const [photoIdx, setPhotoIdx] = useState(0);

  const prefix = ["2gr", "2sup", "2gd", "3gr", "3sup", "3gd15", "3gd67", "g8"][
    index
  ];
  const fallbackCount = index === 4 ? 3 : 4;
  const photos: { src: string; caption: string }[] =
    photographedUnits.length > 0 && villaPhotos[unit]
      ? villaPhotos[unit].map((p) => ({
          src: `/bang/layantara/villas/${unit}/${p.n}-1200.webp`,
          caption: t(p.ru, p.en),
        }))
      : Array.from({ length: fallbackCount }, (_, i) => ({
          src: `/bang/layantara/${prefix}-${i + 1}.jpg`,
          caption: `${cat.name} · ${i + 1}`,
        }));

  const move = (delta: number) =>
    setPhotoIdx((i) => (i + delta + photos.length) % photos.length);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (!d.open) d.showModal();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      if (d.open) d.close();
    };
  }, []);

  const currentPhoto = photos[photoIdx % photos.length];

  return (
    <dialog
      ref={dialogRef}
      aria-label={cat.name}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialogRef.current) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}
      className="m-auto w-[94vw] max-w-4xl max-h-[90dvh] rounded-sheet bg-white text-ink backdrop:bg-ink/65 overflow-hidden p-0"
    >
      <div className="max-h-[90dvh] overflow-y-auto">
        <div className="relative bg-ink">
          <img
            src={currentPhoto.src}
            alt={`${cat.name} · ${currentPhoto.caption}`}
            className="w-full h-[min(48dvh,420px)] object-contain bg-ink"
          />
          <button
            type="button"
            aria-label={t("Закрыть", "Close")}
            onClick={close}
            className="absolute top-3 right-3 w-11 h-11 rounded-full bg-white/95 text-ink grid place-items-center shadow cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          {photos.length > 1 && (
            <>
              <button
                type="button"
                aria-label={t("Предыдущее фото", "Previous photo")}
                onClick={() => move(-1)}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/95 text-ink grid place-items-center shadow cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={t("Следующее фото", "Next photo")}
                onClick={() => move(1)}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/95 text-ink grid place-items-center shadow cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
              <span className="absolute bottom-3 left-3 bg-ink/75 text-white text-xs px-3 py-1 rounded-full">
                {unit ? `${unit} · ` : ""}
                {currentPhoto.caption}
              </span>
              <span className="absolute bottom-3 right-3 bg-ink/75 text-white text-xs px-3 py-1 rounded-full tabular-nums">
                {(photoIdx % photos.length) + 1} / {photos.length}
              </span>
            </>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {photographedUnits.length > 1 && (
            <div className="space-y-1.5">
              <p className="text-xs text-muted">
                {t(
                  "Фото конкретной виллы:",
                  "Switch photos by villa number:",
                )}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {photographedUnits.map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={u === unit}
                    onClick={() => {
                      setUnit(u);
                      setPhotoIdx(0);
                    }}
                    className="min-h-9 px-3 rounded-ctl border border-line text-xs font-medium text-ink aria-pressed:bg-brand aria-pressed:border-brand aria-pressed:text-white cursor-pointer"
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          )}

          {photographedUnits.length < cat.units.length &&
            photographedUnits.length > 0 && (
              <p className="text-xs text-muted">
                {t(
                  `Фотографии приведены на примере виллы ${unit}. Интерьер остальных вилл категории (${cat.units.length}) может незначительно отличаться.`,
                  `Photos show sample villa ${unit}. Interiors vary slightly across the ${cat.units.length} villas in this category.`,
                )}
              </p>
            )}

          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
            <div className="space-y-1">
              <h3 className="text-2xl font-semibold text-ink">{cat.name}</h3>
              <p className="text-sm text-body">
                {t(categoryDetails[index][0], categoryDetails[index][1])}
              </p>
              <p className="text-xs text-muted tabular-nums">
                {cat.bedrooms} {t("спальни", "bedrooms")} · {cat.area}{" "}
                {t("м²", "m²")} · {t("Вилл в категории", "Villas")}:{" "}
                {cat.units.length}
              </p>
            </div>
            <div className="text-left sm:text-right tabular-nums">
              <span className="block text-xs text-muted">
                {t("Сезонный диапазон / ночь", "Seasonal range / night")}
              </span>
              <strong className="text-base font-semibold text-ink">
                {moneyWhole(cat.publicNightly.green)} –{" "}
                {moneyWhole(cat.publicNightly.peak)}
              </strong>
              {currency !== "THB" && ratesPerUsd.THB > 0 && (
                <span className="block text-xs text-muted">
                  {formatThb(cat.publicNightly.green)} –{" "}
                  {formatThb(cat.publicNightly.peak)}
                </span>
              )}
              <span className="block text-xs text-muted">
                {t("Новогодний пик", "Festive")}:{" "}
                {moneyWhole(cat.publicNightly.festive)}
              </span>
            </div>
          </div>

          {datesSet && !sent ? (
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-ink">
                {t(
                  "Доступные виллы на ваши даты",
                  "Available villas for your dates",
                )}{" "}
                · {rows?.length ?? 0}
              </h4>
              {rows && rows.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {rows.map((o) => {
                    const active = selected.some((s) => s.code === o.code);
                    return (
                      <button
                        key={o.code}
                        type="button"
                        disabled={busy}
                        aria-pressed={active}
                        onClick={() => onToggleUnit(o)}
                        className={`rounded-ctl border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? "border-brand bg-brand text-white"
                            : "border-line bg-white hover:border-brand text-ink"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold text-sm tabular-nums">
                          <span>{o.code}</span>
                          <span>
                            {o.total === null
                              ? t("По запросу", "On request")
                              : money(o.total)}
                          </span>
                        </div>
                        <div
                          className={`text-xs mt-1 tabular-nums ${
                            active ? "text-white/90" : "text-muted"
                          }`}
                        >
                          {duration} {t("ноч.", "nights")}
                          {o.total !== null && duration > 1
                            ? ` · ${money(o.total / duration)} / ${t("ночь", "night")}`
                            : ""}
                        </div>
                        <div
                          className={`text-xs mt-1 flex items-center justify-between gap-2 ${
                            active ? "text-white" : "text-confirmed"
                          }`}
                        >
                          <span>
                            {o.fit === "exceeds"
                              ? t("Для части группы", "Part of group only")
                              : o.fit === "fits"
                                ? t("Подходит для группы", "Fits your party")
                                : t("Вместимость уточним", "Capacity TBC")}
                          </span>
                          <span className="font-semibold">
                            {active ? "✓" : "+"}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {t(
                    "На выбранные даты свободных вилл в этой категории нет.",
                    "No villas available in this category for your selected dates.",
                  )}
                </p>
              )}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={close}
                  className={button + " text-sm"}
                >
                  {t("Готово", "Done")}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-mist rounded-card p-4">
              <p className="text-sm text-body">
                {t(
                  "Выберите даты заезда и выезда, чтобы проверить свободные виллы и точную стоимость.",
                  "Choose your arrival and departure dates to check open villas and exact stay totals.",
                )}
              </p>
              <button
                type="button"
                onClick={onJumpDates}
                className={button + " text-sm whitespace-nowrap"}
              >
                {t("Выбрать даты", "Choose dates")}
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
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
  capacityCsv: string;
  enabled: boolean;
  revision: number;
  stays: Stay[];
  lastSync: number | null;
  missing: number;
  csv: string;
};

export function ResortDesk({ open }: { open: (id: string) => void }) {
  const { t, locale } = useLanguage();
  const [data, set] = useState<Management>(),
    [draft, edit] = useState(""),
    [q, search] = useState(""),
    [busy, lock] = useState(false),
    [message, say] = useState("");
  const [policy, changePolicy] = useState("");

  async function run(action: string) {
    if (busy) return;
    lock(true);
    try {
      if (action !== "manage")
        await call(action, {
          ...(action === "capacity"
            ? { csv: policy, revision: data?.revision }
            : action === "save"
              ? { csv: draft, revision: data?.revision }
              : {}),
        });
      const response: Management = await call("manage");
      if (
        data &&
        ((action !== "capacity" &&
          policy !== data.capacityCsv &&
          response.capacityCsv !== data.capacityCsv) ||
          (action !== "save" &&
            draft !== data.csv &&
            response.csv !== data.csv))
      )
        throw Error("stale draft");
      set(response);
      if (action === "capacity" || action === "manage")
        changePolicy(response.capacityCsv);
      if (action === "save" || action === "manage") edit(response.csv);
      say(
        action === "capacity"
          ? t("Вместимость сохранена", "Occupancy limits saved")
          : action === "save"
            ? t("Тарифы сохранены", "Rates saved")
            : action === "sync"
              ? t("Синхронизация завершена", "Import complete")
              : "",
      );
    } catch {
      say(
        t(
          "Не удалось обновить данные. Проверьте доступ, версию и пересечения тарифов.",
          "Update failed. Check permissions, version and overlapping rules.",
        ),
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
        Layantara · {t("бронирования и тарифы", "bookings and rates")}
      </summary>
      {message && <p role="status">{message}</p>}
      {data && (
        <>
          <p>
            {data.enabled
              ? t("Подключение включено", "Connection enabled")
              : t("Подключение отключено", "Connection disabled")}{" "}
            · {t("Последний импорт", "Last import")}:{" "}
            {data.lastSync
              ? new Date(data.lastSync).toLocaleString(locale, {
                  timeZone: "Asia/Bangkok",
                }) + t(" (Пхукет)", " (Phuket)")
              : "—"}{" "}
            · {t("Нет в последней выгрузке", "Missing from latest import")}:{" "}
            {data.missing}
          </p>
          <button
            type="button"
            className={button}
            disabled={!data.enabled || busy}
            onClick={() => run("sync")}
          >
            {t("Обновить бронирования", "Refresh bookings")}
          </button>
          <ResortCapacityEditor
            csv={policy}
            saved={data.capacityCsv}
            busy={busy}
            change={changePolicy}
            save={() => run("capacity")}
          />
          <LayantaraTermsEditor />
          <details>
            <summary className="cursor-pointer">
              {t("Нетто-тарифы · THB за ночь", "Net rates · THB per night")}
            </summary>
            <p>
              {t(
                "Каждая строка через запятую без заголовка. Код категории или виллы, начало, конец без последней даты (ГГГГ-ММ-ДД), нетто в батах, минимум и максимум ночей. Учитывайте скидки в нетто. Цена для гостя = нетто плюс наценка платформы из условий Layantara выше. От 30 ночей нужен отдельный тариф на весь срок, иначе цена по запросу. Тариф виллы важнее категории. Сохранение заменяет ручные настройки. Если их нет, используется таблица Daily Net Rates.",
                "One comma-separated row per rate, without a header. Enter category or villa code, start, exclusive end (YYYY-MM-DD), discounted net THB, minimum and maximum nights. Guest price is the net plus the platform markup from the Layantara terms above. For 30 nights or more, add a long-stay rate covering the entire stay. Otherwise guests must request a quote. Villa rates take precedence. Saving replaces manual overrides. Daily Net Rates supplies the base rates.",
              )}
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
              aria-label={t("Нетто-тарифы", "Net rates")}
            />
            <button
              type="button"
              className={button}
              disabled={busy || !draft.trim() || data.csv === draft}
              onClick={() => run("save")}
            >
              {t("Сохранить тарифы", "Save rates")}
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
  const { currency, ratesPerUsd, formatPrice } = useCurrency();
  const [board, update] = useState<Board>();
  const [error, fail] = useState(false);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"category" | "villa">("category");
  const [category, select] = useState(villas[0].id);
  const [offset, move] = useState(0);

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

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
  const formatCell = (satang: number | null) => {
    if (satang === -1) return "—";
    if (satang == null) return "?";
    if (currency !== "THB" && ratesPerUsd.THB > 0) {
      return formatPrice(satang / 100 / ratesPerUsd.THB, currency, {
        exact: false,
      });
    }
    return (satang / 100).toLocaleString(locale, { maximumFractionDigits: 0 });
  };

  return (
    <details
      id="layantara-calendar"
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="scroll-mt-24 rounded-card border border-line bg-white overflow-hidden"
    >
      <summary className="cursor-pointer list-none px-5 py-4 flex flex-wrap items-center justify-between gap-2 hover:bg-mist/50 transition-colors">
        <span className="inline-flex items-center gap-2 font-semibold text-base text-ink">
          <CalendarDays className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
          <span>
            {t("Календарь вилл", "Villa calendar")} ·{" "}
            <span className="font-normal text-sm text-muted">
              {currency === "THB"
                ? t("цены за ночь в THB", "nightly rates in THB")
                : t(`цены за ночь (${currency})`, `nightly rates (${currency})`)}
            </span>
          </span>
        </span>
        <span className="text-xs font-medium text-brand">
          {open ? t("Свернуть", "Hide") : t("Открыть таблицу", "Show rates")}
        </span>
      </summary>

      <div className="px-5 pb-5 pt-2 border-t border-line space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-mist rounded-ctl">
            <button
              type="button"
              aria-pressed={mode === "category"}
              onClick={() => setMode("category")}
              className="min-h-9 px-3 rounded-ctl text-xs font-medium text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:font-semibold aria-pressed:shadow-xs cursor-pointer"
            >
              {t("По категориям", "By category")}
            </button>
            <button
              type="button"
              aria-pressed={mode === "villa"}
              onClick={() => setMode("villa")}
              className="min-h-9 px-3 rounded-ctl text-xs font-medium text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:font-semibold aria-pressed:shadow-xs cursor-pointer"
            >
              {t("По виллам", "By villa")}
            </button>
          </div>

          {mode === "villa" && (
            <select
              className="min-h-10 rounded-ctl border border-line bg-white px-3 text-sm"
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
          )}
        </div>

        {board ? (
          <>
            <div className="flex justify-between items-center gap-2">
              <button
                type="button"
                aria-label={t("Предыдущая неделя", "Previous week")}
                disabled={!offset}
                className="w-10 h-10 rounded-full border border-line bg-white disabled:opacity-40 grid place-items-center cursor-pointer"
                onClick={() => move((n) => Math.max(n - 7, 0))}
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <strong className="text-sm tabular-nums text-ink">
                {dates[0]} – {dates.at(-1)}
              </strong>
              <button
                type="button"
                aria-label={t("Следующая неделя", "Next week")}
                className="w-10 h-10 rounded-full border border-line bg-white disabled:opacity-40 grid place-items-center cursor-pointer"
                disabled={offset + 7 >= board.dates.length}
                onClick={() => move((n) => n + 7)}
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-x-auto max-h-96 rounded-card border border-line bg-white">
              <table className="w-full whitespace-nowrap tabular-nums text-xs sm:text-sm">
                <thead className="sticky top-0 bg-mist z-10 border-b border-line">
                  <tr>
                    <th className="sticky left-0 bg-mist px-3 py-2.5 text-left font-semibold text-muted">
                      {mode === "category"
                        ? t("Категория", "Category")
                        : "№"}
                    </th>
                    {dates.map((d) => (
                      <th key={d} className="p-2.5 font-medium text-muted">
                        {new Date(d + "T12:00:00").toLocaleDateString(locale, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {mode === "category"
                    ? categories.map((c) => {
                        const unitRows = board.units.filter((r) =>
                          c.units.includes(r.code),
                        );
                        return (
                          <tr key={c.id}>
                            <th className="sticky left-0 bg-white px-3 py-2 text-left font-medium text-ink">
                              {c.name}
                            </th>
                            {dates.map((d, i) => {
                              const openUnits = unitRows.filter(
                                (u) => u.nights[offset + i] !== -1,
                              );
                              if (!openUnits.length) {
                                return (
                                  <td key={d} className="p-1 text-center">
                                    <span className="inline-flex min-h-9 w-full items-center justify-center rounded-ctl bg-wash px-2 text-muted">
                                      —
                                    </span>
                                  </td>
                                );
                              }
                              const priced = openUnits
                                .map((u) => ({
                                  code: u.code,
                                  price: u.nights[offset + i],
                                }))
                                .filter(
                                  (x): x is { code: string; price: number } =>
                                    x.price !== null && x.price >= 0,
                                )
                                .sort((a, b) => a.price - b.price);
                              const best = priced[0] ?? {
                                code: openUnits[0].code,
                                price: null,
                              };
                              return (
                                <td key={d} className="p-1">
                                  <button
                                    type="button"
                                    disabled={disabled}
                                    title={`${c.name} · ${best.code} · ${d}`}
                                    className="w-full min-h-9 px-2.5 rounded-ctl text-brand bg-brand-50 hover:bg-brand hover:text-white transition-colors cursor-pointer"
                                    onClick={() => onSelect(d, best.code)}
                                  >
                                    {formatCell(best.price)}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    : board.units
                        .filter((r) => cat.units.includes(r.code))
                        .map((r) => (
                          <tr key={r.code}>
                            <th className="sticky left-0 px-3 py-2 bg-white text-left font-medium text-ink">
                              {r.code}
                            </th>
                            {dates.map((d, i) => {
                              const price = r.nights[offset + i];
                              return (
                                <td key={d} className="p-1">
                                  <button
                                    type="button"
                                    disabled={disabled || price === -1}
                                    title={r.code + " · " + d}
                                    className="w-full min-h-9 px-2.5 rounded-ctl text-brand bg-brand-50 hover:bg-brand hover:text-white disabled:bg-wash disabled:text-muted transition-colors cursor-pointer"
                                    onClick={() => onSelect(d, r.code)}
                                  >
                                    {formatCell(price)}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted">
              {t(
                "Нажмите на дату, чтобы задать заезд. Прочерк — занято, ? — цена по запросу.",
                "Select a cell to set your check-in date. A dash means unavailable, ? means a quote is required.",
              )}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">
            {error
              ? t(
                  "Доступность уточняется. Отправьте запрос с датами проживания.",
                  "Availability needs confirmation. Send us your preferred dates.",
                )
              : t("Проверяем наличие…", "Checking availability…")}
          </p>
        )}
      </div>
    </details>
  );
}
