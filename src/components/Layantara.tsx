import React, { useContext, useEffect, useState } from "react";
import { GuideContact } from "./GuideContact";
import { useLanguage } from "../i18n";
import villas from "../data/layantara.json";

const field =
  "min-w-0 w-full min-h-11 bg-white rounded-xl border border-line px-3";
const button =
  "bg-brand text-white rounded-xl font-semibold min-h-11 px-4 disabled:opacity-50";
type Option = { code: string; total: number | null };
type Search = { minimum: number; options: Option[] };
async function call(action: string, body: unknown = {}) {
  const headers =
    action === "search"
      ? {}
      : await (await import("../services/ledgerClient")).authHeaders();
  const r = await fetch("/api/layantara/" + action, {
    method: "POST",
    cache: "no-store",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
export function Layantara() {
  const { t, locale } = useLanguage();
  const contact = useContext(GuideContact);
  const [from, start] = useState(""),
    [until, end] = useState("");
  const [adults, setAdults] = useState(""),
    [children, setChildren] = useState("0");
  const [result, show] = useState<Search>(),
    [selection, choose] = useState<Option[]>([]);
  const [note, say] = useState(""),
    [busy, lock] = useState(false),
    [sent, done] = useState(false);
  const [problem, warn] = useState("");
  const current = React.useRef(selection);
  current.current = selection;
  const min = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bangkok",
  }).format(new Date());
  const money = (v: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "THB",
    }).format(v / 100);
  const duration = (Date.parse(until) - Date.parse(from)) / 86400000;
  const dates = from >= min && duration > 0;
  const reset = () => {
    warn("");
    show(undefined);
    choose([]);
    say("");
    done(false);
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
    async function load() {
      try {
        const next: Search = await call("search", { from, until });
        if (!live) return;
        show(next);
        if (
          current.current.some(
            (s) =>
              !next.options.some(
                (o) => s.code === o.code && s.total === o.total,
              ),
          )
        ) {
          choose([]);
          warn(changed);
        } else if (next.minimum > duration)
          say(t("Минимум ночей", "Minimum nights") + " · " + next.minimum);
        else if (!next.options.length)
          say(
            t(
              "Свободных вилл на весь срок нет. Попробуйте другие даты.",
              "No villa is available throughout this stay. Try different dates.",
            ),
          );
        else say("");
      } catch {
        if (live) {
          show(undefined);
          choose([]);
          say(unavailable);
        }
      }
      if (live) timer = setTimeout(load, 60000);
    }
    void load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [from, until, sent, busy, locale]);
  const selected = selection.filter((s) =>
    result?.options.some((o) => s.code === o.code && s.total === o.total),
  );
  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (!contact || !selected.length || busy) return;
    lock(true);
    try {
      if (!contact.authenticated) {
        await contact.signIn();
        return;
      }
      await call("request", {
        from,
        until,
        selected,
        adults: Number(adults),
        children: Number(children),
      });
      done(true);
      say(
        t(
          "Запрос отправлен. Дождитесь подтверждения курорта до оплаты.",
          "Request sent. Please wait for confirmation from the resort before paying.",
        ),
      );
    } catch (error) {
      choose([]);
      show(undefined);
      warn((error as Error).message === "409" ? changed : unavailable);
    } finally {
      lock(false);
    }
  }
  return (
    <form
      onSubmit={request}
      className="rounded-2xl border border-line p-4 space-y-4"
      id="layantara"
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
      <details className="bg-mist rounded-xl p-3">
        <summary className="cursor-pointer font-semibold">
          {t(
            "Публичные цены и условия проживания",
            "Public rates and stay terms",
          )}
        </summary>
        <p className="my-2">
          {t(
            "Баты за виллу в сутки, включая НДС, сервис, завтрак, воду и электричество. Прайс от 17.10.2026. От 30 ночей — отдельный расчёт, без завтрака, коммунальные услуги по счётчикам.",
            "THB per villa per night including VAT, service, breakfast, water and electricity. Rate card dated 17 Oct 2026. Stays of 30 nights or more are quoted separately, with metered utilities and no breakfast.",
          )}
        </p>
        {[
          [t("Май – сентябрь", "May – September"), "green"],
          [t("Апрель и октябрь", "April and October"), "shoulder"],
          [
            t(
              "1 ноября – 16 декабря и 11 января – 31 марта",
              "1 Nov – 16 Dec and 11 Jan – 31 Mar",
            ),
            "high",
          ],
          [t("17–21 декабря", "17–21 December"), "festive"],
          [t("22 декабря – 10 января", "22 December – 10 January"), "peak"],
        ].map(([title, k]) => (
          <details className="py-2 border-t border-line" key={k}>
            <summary className="cursor-pointer text-brand">{title}</summary>
            {villas.map((c) => (
              <div key={c.id} className="flex justify-between gap-2 py-1">
                <span>{c.name}</span>
                <strong className="whitespace-nowrap">
                  {money(
                    c.publicNightly[k as keyof typeof c.publicNightly] * 100,
                  )}
                </strong>
              </div>
            ))}
          </details>
        ))}
      </details>
      <div className="grid grid-cols-2 gap-2">
        <label>
          {t("Заезд", "Check-in")}
          <input
            className={field}
            type="date"
            min={min}
            disabled={busy}
            value={from}
            onChange={(e) => {
              reset();
              start(e.target.value);
            }}
          />
        </label>
        <label>
          {t("Выезд", "Check-out")}
          <input
            className={field}
            type="date"
            min={from || min}
            disabled={busy}
            value={until}
            onChange={(e) => {
              reset();
              end(e.target.value);
            }}
          />
        </label>
      </div>
      <p>
        {t(
          "Заезд с 15:00, выезд до 12:00. Стоимость за весь период проживания. Размещение и дополнительные услуги подтвердит курорт.",
          "Check in from 15:00 and check out by 12:00. Prices cover the whole stay. The resort confirms capacity and extras.",
        )}
      </p>
      {from && until && !dates && (
        <p role="alert">{t("Проверьте даты", "Check your dates")}</p>
      )}
      {dates && !result && !note && (
        <p>{t("Проверяем наличие…", "Checking availability…")}</p>
      )}
      {problem && <p role="alert">{problem}</p>}
      {note && (
        <p role="status" className="font-semibold text-brand">
          {note}
        </p>
      )}
      {!sent &&
        villas.map((c) => {
          const rows = result?.options.filter((o) => c.units.includes(o.code));
          return (
            <div className="pt-3 border-t border-line" key={c.id}>
              <strong>{c.name}</strong> · {c.area} {t("м²", "m²")}
              <div className="flex flex-wrap gap-2 mt-2">
                {rows?.map((o) => {
                  const active = selected.some((s) => s.code === o.code);
                  return (
                    <button
                      type="button"
                      key={o.code}
                      disabled={busy}
                      aria-pressed={active}
                      className="rounded-xl min-h-11 border border-line px-3 aria-pressed:bg-brand aria-pressed:text-white"
                      onClick={() => {
                        warn("");
                        choose(
                          active
                            ? selected.filter((s) => s.code !== o.code)
                            : [...selected, o],
                        );
                      }}
                    >
                      {o.code} ·{" "}
                      {o.total === null
                        ? t("По запросу", "On request")
                        : money(o.total)}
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
      {selected.length > 0 && !sent && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label>
              {t("Взрослые", "Adults")}
              <input
                required
                min={1}
                max={500}
                type="number"
                className={field}
                value={adults}
                onChange={(e) => setAdults(e.target.value)}
              />
            </label>
            <label>
              {t("Дети", "Children")}
              <input
                required
                min={0}
                max={499}
                type="number"
                className={field}
                value={children}
                onChange={(e) => setChildren(e.target.value)}
              />
            </label>
          </div>
          <p className="font-semibold">
            {selected.map((s) => s.code).join(", ")} ·{" "}
            {selected.some((o) => o.total === null)
              ? t("По запросу", "On request")
              : money(selected.reduce((n, o) => n + o.total!, 0))}
          </p>
          <button
            className={button}
            disabled={
              busy || !contact || Number(adults) + Number(children) > 500
            }
          >
            {contact?.authenticated
              ? t("Запросить бронирование", "Request a booking")
              : t("Войти для отправки запроса", "Sign in to request")}
          </button>
        </>
      )}
    </form>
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
  enabled: boolean;
  revision: number;
  stays: Stay[];
  lastSync: number | null;
  missing: number;
  csv: string;
};
export function ResortDesk({ open }: { open: (id: string) => void }) {
  const [data, set] = useState<Management>(),
    [draft, edit] = useState(""),
    [q, search] = useState(""),
    [busy, lock] = useState(false),
    [message, say] = useState("");
  async function run(action: string) {
    if (busy) return;
    lock(true);
    try {
      if (action !== "manage")
        await call(action, {
          ...(action === "save"
            ? { csv: draft, revision: data?.revision }
            : {}),
        });
      const response: Management = await call("manage");
      set(response);
      if (action !== "sync") edit(response.csv);
      say(
        action === "save"
          ? "Тарифы сохранены"
          : action === "sync"
            ? "Синхронизация завершена"
            : "",
      );
    } catch {
      say(
        "Не удалось обновить данные. Проверьте доступ, версию и пересечения тарифов.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details
      className="rounded-2xl border border-line p-4 my-4 space-y-3"
      onToggle={(e) => {
        if (e.currentTarget.open && !data) void run("manage");
      }}
    >
      <summary className="cursor-pointer font-semibold">
        Layantara · бронирования и тарифы
      </summary>
      {message && <p role="status">{message}</p>}
      {data && (
        <>
          <p>
            {data.enabled ? "Подключение включено" : "Подключение отключено"} ·
            Последний импорт:{" "}
            {data.lastSync
              ? new Date(data.lastSync).toLocaleString("ru-RU", {
                  timeZone: "Asia/Bangkok",
                }) + " (Пхукет)"
              : "—"}{" "}
            · Нет в последней выгрузке: {data.missing}
          </p>
          <button
            type="button"
            className={button}
            disabled={!data.enabled || busy}
            onClick={() => run("sync")}
          >
            Обновить бронирования
          </button>
          <details>
            <summary className="cursor-pointer">
              Нетто-тарифы · THB за ночь
            </summary>
            <p>
              Каждая строка через запятую без заголовка. Код категории или
              виллы, начало, конец без последней даты (ГГГГ-ММ-ДД), нетто в
              батах, минимум и максимум ночей. Учитывайте скидки в нетто. Цена
              для гостя = нетто × 1,20. Ниже публичного минимума или от 30 ночей
              — только по запросу. Тариф виллы важнее категории. Сохранение
              заменяет весь тарифный план.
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
              aria-label="Нетто-тарифы"
            />
            <button
              type="button"
              className={button}
              disabled={busy || !draft.trim() || data.csv === draft}
              onClick={() => run("save")}
            >
              Сохранить тарифы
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
