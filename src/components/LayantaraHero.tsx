import React, { useState, useEffect, useRef } from "react";
import { useLanguage } from "../i18n";
import { buildAdminWhatsAppUrl } from "../utils/contactRouting";
import villas from "../data/layantara.json";
const total = villas.reduce((n, c) => n + c.units.length, 0);
const rooms = villas.reduce((n, c) => n + c.bedrooms * c.units.length, 0);
function jump(id: string) {
  const el = document.getElementById(id);
  if (el instanceof HTMLDetailsElement) el.open = true;
  el?.scrollIntoView({ block: "start" });
}
export function LayantaraHero({ gallery }: { gallery: () => void }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLVideoElement>(null);
  const film = useRef<HTMLDialogElement>(null);
  const resume = useRef(false);
  const [playing, set] = useState(false);
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
      !(navigator as Navigator & { connection?: { saveData: boolean } })
        .connection?.saveData
    )
      void ref.current?.play().catch(() => {});
  }, []);
  return (
    <div className="space-y-4">
      <div className="relative isolate overflow-hidden rounded-3xl bg-teal-950 text-white">
        <video
          ref={ref}
          className="absolute inset-0 w-full h-full object-cover scale-[1.24]"
          onLoadedMetadata={(e) => {
            e.currentTarget.playbackRate = 0.72;
          }}
          preload="none"
          muted
          playsInline
          loop
          poster="/bang/layantara/hero.jpg"
          src="/bang/layantara/pool.mp4"
          onPlay={() => set(true)}
          onPause={() => set(false)}
          onError={() => fail(true)}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(0deg,rgba(3,29,25,.88),rgba(3,29,25,.18) 90%),linear-gradient(90deg,rgba(3,29,25,.64),rgba(3,29,25,.36) 55%,transparent)",
          }}
        />
        <div className="relative flex flex-col justify-end items-start min-h-[420px] md:min-h-[570px] p-6 md:p-12 gap-4">
          <p className="text-xs uppercase tracking-[.18em] font-medium text-amber-100">
            {t("Лаян · Пхукет · Таиланд", "Layan · Phuket · Thailand")}
          </p>
          <h1 className="font-serif font-normal tracking-tight text-[2.75rem] md:text-7xl leading-none">
            Layantara
            <br />
            Villa Resort
          </h1>
          <p className="max-w-md text-base md:text-lg">
            {t(
              "Виллы с двумя или тремя спальнями, собственной кухней и личным бассейном. До пляжа Лаян — около 7 минут на шаттле.",
              "Two or three bedrooms, a full kitchen and your own pool. Layan Beach is about seven minutes away by shuttle.",
            )}
          </p>
          <div className="flex gap-2 flex-wrap">
            <button type="button"
              className="rounded-xl min-h-12 bg-white text-teal-950 font-semibold px-5"
              onClick={() => jump("villa-dates")}
            >
              {t("Выбрать виллу", "Choose a villa")}
            </button>
            <button
              type="button"
              className="rounded-xl min-h-12 border border-white/70 px-4 bg-black/20"
              onClick={() => {
                resume.current = playing;
                ref.current?.pause();
                film.current?.showModal();
                const video = film.current?.querySelector("video");
                if (video) {
                  video.currentTime = 0;
                  void video.play().catch(() => {});
                }
              }}
            >
              ▷ {t("Смотреть фильм", "Watch the film")}
            </button>
            <button type="button"
              className="rounded-xl min-h-12 border border-white/70 px-4"
              onClick={gallery}
            >
              {t("Все фото", "All photos")}
            </button>
          </div>
        </div>
        {!failed && (
          <button
            type="button"
            aria-label={
              playing ? t("Пауза", "Pause") : t("Смотреть видео", "Play video")
            }
            className="absolute top-4 right-4 rounded-full bg-black/50 w-11 h-11"
            onClick={() =>
              playing
                ? ref.current?.pause()
                : ref.current?.play().catch(() => {})
            }
          >
            {playing ? "Ⅱ" : "▶"}
          </button>
        )}
        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-4 mx-6 md:mx-12 py-5 border-t border-white/30 text-sm">
          {[
            [total, t("вилл с бассейном", "pool villas")],
            [rooms, t("спальни", "bedrooms")],
            [villas.length, t("категорий", "villa types")],
            [t("24/7", "24/7"), t("консьерж", "concierge")],
          ].map(([n, s]) => (
            <div key={s}>
              <strong className="block text-3xl font-serif font-normal text-white">
                {n}
              </strong>
              {s}
            </div>
          ))}
        </div>
      </div>
      <dialog
        ref={film}
        className="m-auto bg-black text-white rounded-xl w-[94vw] max-w-5xl backdrop:bg-black/80"
        onClose={() => {
          film.current?.querySelector("video")?.pause();
          if (resume.current) void ref.current?.play().catch(() => {});
        }}
      >
        <button
          type="button"
          className="block ml-auto px-4 min-h-11"
          onClick={() => film.current?.close()}
        >
          {t("Закрыть", "Close")} ×
        </button>
        <video
          className="w-full max-h-[78vh]"
          src="/bang/layantara/pool.mp4"
          playsInline
          controls
          preload="none"
        />
      </dialog>
      <div id="resort-search" />
      <nav className="flex gap-2 flex-wrap">
        {[
          ["about-resort", t("О курорте", "The resort")],
          ["layantara-calendar", t("Календарь", "Calendar")],
          ["villa-types", t("Категории вилл", "Villa types")],
          ["villa-terms", t("Условия", "Policies")],
          ["mice", t("Группы и MICE", "Groups & MICE")],
          ["location", t("На карте", "Location")],
          ["consult", t("Задать вопрос", "Ask a question")],
        ].map(([id, s]) => (
          <button
            type="button"
            className="min-h-11 rounded-full px-4 border border-line text-sm font-medium hover:bg-mist"
            key={id}
            onClick={() => jump(id)}
          >
            {s}
          </button>
        ))}
      </nav>
      <ResortAbout />
    </div>
  );
}
const showcase = [
  villas[5].photos[0],
  villas[3].photos[2],
  villas[7].photos[0],
  villas[4].photos[0],
  villas[6].photos[3],
];
function ResortAbout() {
  const { t } = useLanguage();
  const facts: [string, string, string][] = [
    [t("7 минут", "7 min"), t("до пляжа Лаян", "to Layan Beach"), t("на шаттле курорта", "by resort shuttle")],
    [t("3 минуты", "3 min"), t("до Laguna Phuket", "to Laguna Phuket"), t("рестораны и магазины", "restaurants and shopping")],
    [t("25 минут", "25 min"), t("до аэропорта", "to the airport"), t("трансфер по запросу", "transfer on request")],
  ];
  const service: [string, string][] = [
    [t("Вилла целиком", "The whole villa"), t("Одноэтажная вилла: две или три спальни с ванными, гостиная, столовая, полная кухня и свой бассейн.", "A single-storey villa with two or three en-suite bedrooms, living and dining rooms, a full kitchen and your own pool.")],
    [t("Сервис отеля", "Hotel service"), t("Ресторан, консьерж 24/7, ежедневные завтрак и уборка, охраняемая территория.", "A restaurant, 24/7 concierge, daily breakfast and housekeeping on a guarded estate.")],
    [t("Для семей и групп", "For families and groups"), t("Соседние виллы для друзей и семей, весь курорт — для ретритов и MICE.", "Neighbouring villas for friends and families, the whole resort for retreats and MICE.")],
    [t("Долгий отдых", "Long stays"), t("Помесячная аренда и годовой договор, коммунальные по счётчику.", "Monthly stays and annual leases, with metered utilities.")],
    [t("С питомцами", "Pet friendly"), t("Можно с питомцем по согласованию, возвратный депозит 10 000 THB.", "Pets welcome by arrangement, with a refundable THB 10,000 deposit.")],
    [t("Сад и сала", "Garden and sala"), t("У вилл Grand Deluxe — собственный сад и открытая сала для ужинов у воды.", "Grand Deluxe villas add a private garden and an open sala for poolside dinners.")],
  ];
  return (
    <section id="about-resort" className="scroll-mt-36 space-y-5 pt-2">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-start">
        <div className="space-y-4 min-w-0">
          <p className="text-xs uppercase tracking-[.18em] font-semibold text-brand">
            {t("О курорте", "The resort")}
          </p>
          <h2 className="font-serif text-3xl md:text-4xl leading-tight">
            {t("Приватность своей виллы и сервис отеля", "The privacy of your own villa, the service of a hotel")}
          </h2>
          <p className="leading-relaxed">
            {t(
              "39 вилл с собственными бассейнами на одной закрытой территории в Лаяне, на тихом северо-западе Пхукета. Гости возвращаются сюда годами — за простор, тишину, сервис и расположение рядом с Laguna и пляжем.",
              "39 private pool villas on one gated estate in Layan, on Phuket’s quiet north-west coast. Guests return year after year for the space, privacy, service and location close to Laguna and the beach.",
            )}
          </p>
          <dl className="grid grid-cols-3 gap-3 border-y border-line py-4">
            {facts.map(([n, a, b]) => (
              <div key={a} className="min-w-0">
                <dt className="font-serif text-2xl md:text-3xl text-brand">{n}</dt>
                <dd className="text-sm font-semibold">{a}</dd>
                <dd className="text-xs text-muted">{b}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="grid grid-cols-3 grid-rows-2 gap-2 h-72 md:h-96">
          {showcase.map((src, i) => (
            <img
              key={src}
              src={src}
              alt={"Layantara · " + (i + 1)}
              loading="lazy"
              className={"w-full h-full object-cover rounded-xl " + (i === 0 ? "col-span-2 row-span-2" : i > 2 ? "hidden" : "")}
            />
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {service.map(([h, p]) => (
          <div key={h} className="rounded-2xl border border-line bg-white p-4 space-y-1">
            <h3 className="font-semibold">{h}</h3>
            <p className="text-sm text-muted leading-relaxed">{p}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
export function ResortGroups({ dates }: { dates: string }) {
  const { t } = useLanguage();
  const [count, change] = useState("");
  const [single, update] = useState("");
  const valid =
    Number(count) > 0 &&
    Number(single) <= Number(count) &&
    Number.isInteger(+count) &&
    Number.isInteger(+single) &&
    +single >= 0;
  const needed = +single + Math.ceil((+count - Number(single)) / 2);
  const msg = [
    t("Layantara · Запрос для группы", "Layantara · Group enquiry"),
    dates,
    valid
      ? [
          t("Участников", "Guests"),
          count,
          t("Отдельных спален", "Single occupancy"),
          single || 0,
        ].join(" ")
      : "",
    t(
      "Пожалуйста, уточните наличие вилл, питание и трансферы.",
      "Please check villas, catering and transfers.",
    ),
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <section
      id="mice"
      className="scroll-mt-36 space-y-3 rounded-2xl bg-mist p-5"
    >
      <h2 className="font-semibold text-xl">
        {t("Группы и MICE", "Groups & MICE")}
      </h2>
      <p>
        {t(
          "Для корпоративной поездки, ретрита или семейного праздника можно запросить несколько вилл рядом или весь курорт. В ресторане можно организовать общие завтраки и ужины. До аэропорта около 25 минут на машине.",
          "Request neighbouring villas or the whole resort for a team trip, retreat or family celebration. The restaurant can arrange group breakfasts and dinners. The airport is about 25 minutes away by car.",
        )}
      </p>
      <p>
        {dates ||
          t(
            "Даты можно выбрать в календаре выше.",
            "Choose dates in the calendar above.",
          )}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          [t("Всего участников", "Guests"), count, change],
          [
            t("Нужна отдельная спальня", "Guests needing a private bedroom"),
            single,
            update,
          ],
        ].map(([name, value, fn]) => (
          <label key={String(name)}>
            {String(name)}
            <input
              className="block min-h-11 rounded-xl px-3 w-full"
              type="number"
              min="0"
              value={String(value)}
              onChange={(e) => (fn as typeof change)(e.target.value)}
            />
          </label>
        ))}
      </div>
      {count && (
        <p role="status">
          {!valid
            ? t(
                "Проверьте число участников и отдельных спален.",
                "Check guest and bedroom counts.",
              )
            : needed > rooms
              ? t(
                  "Для такого размещения потребуется больше спален, чем есть на курорте.",
                  "This arrangement exceeds the resort bedroom count.",
                )
              : t(
                  "Потребуется спален при размещении остальных по двое",
                  "Bedrooms needed if other guests share in pairs",
                ) +
                " · " +
                needed +
                " / " +
                rooms}
        </p>
      )}
      <p className="text-sm">
        {t(
          "Состав вилл, вместимость и стоимость подтвердит команда курорта.",
          "The resort team will confirm villa allocation, capacity and price.",
        )}
      </p>
      {(!count || valid) && (
        <a
          href={buildAdminWhatsAppUrl(msg)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center rounded-xl px-4 min-h-11 bg-brand text-white font-semibold"
        >
          {t(
            "Запросить расчёт в WhatsApp",
            "Request a group quote on WhatsApp",
          )}
        </a>
      )}
    </section>
  );
}
