import React, { useState, useRef } from "react";
import { Images, Play, Pause, ArrowRight } from "lucide-react";
import { useLanguage } from "../i18n";
import { responsive } from "../utils/responsiveImage";
import { buildAdminWhatsAppUrl } from "../utils/contactRouting";
import villas from "../data/layantara.json";

const total = villas.reduce((n, c) => n + c.units.length, 0);
const rooms = villas.reduce((n, c) => n + c.bedrooms * c.units.length, 0);

function jump(id: string) {
  const el = document.getElementById(id);
  if (el instanceof HTMLDetailsElement) el.open = true;
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function LayantaraHero({
  gallery,
  images = [],
  onOpenImage,
}: {
  gallery: () => void;
  images?: string[];
  onOpenImage?: (index: number) => void;
}) {
  const { t } = useLanguage();
  const ref = useRef<HTMLVideoElement>(null);
  const film = useRef<HTMLDialogElement>(null);
  const resume = useRef(false);
  const [playing, set] = useState(false);
  const [failed, fail] = useState(false);

  const previewImages = images.slice(0, 5);

  return (
    <div className="space-y-4">
      <div className="relative isolate overflow-hidden rounded-sheet bg-ink text-white">
        <video
          ref={ref}
          className="absolute inset-0 w-full h-full object-cover"
          onLoadedMetadata={(e) => {
            e.currentTarget.playbackRate = 0.72;
          }}
          preload="none"
          muted
          playsInline
          loop
          poster="/bang/layantara/hero.jpg"
          src="/bang/layantara/resort-loop.mp4"
          onPlay={() => set(true)}
          onPause={() => set(false)}
          onError={() => fail(true)}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(0deg,rgba(12,26,24,.90),rgba(12,26,24,.22) 85%),linear-gradient(90deg,rgba(12,26,24,.68),rgba(12,26,24,.32) 55%,transparent)",
          }}
        />
        <div className="relative flex flex-col justify-end items-start min-h-[380px] md:min-h-[480px] p-6 md:p-10 lg:p-12 gap-4">
          <p className="text-xs font-medium tracking-[0.14em] text-ochre-50">
            {t("Теп Красаттри · Пхукет · Таиланд", "Thep Krasattri · Phuket · Thailand")}
          </p>
          <h1 className="font-serif font-normal tracking-tight text-[2.5rem] md:text-6xl leading-[1.02] text-balance">
            Layantara Villa Resort
          </h1>
          <p className="max-w-xl text-sm md:text-base text-white/90 leading-relaxed">
            {t(
              "Одноэтажные виллы с двумя или тремя спальнями, собственной кухней и закрытым садом с бассейном. До пляжа Лаян — около 7 минут на шаттле.",
              "Single-storey pool villas with two or three bedrooms, a full kitchen and an enclosed garden. Layan Beach is about 7 minutes away by shuttle.",
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              className="rounded-ctl min-h-11 bg-white text-ink font-semibold text-sm px-5 hover:bg-mist transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              onClick={() => jump("villa-dates")}
            >
              {t("Выбрать виллу", "Choose a villa")}
            </button>
            <button
              type="button"
              className="rounded-ctl min-h-11 border border-white/60 px-4 bg-black/25 hover:bg-black/40 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>{t("Смотреть фильм", "Watch the film")}</span>
            </button>
            <button
              type="button"
              className="rounded-ctl min-h-11 border border-white/60 px-4 hover:bg-white/10 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              onClick={gallery}
            >
              <Images className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t("Все фото", "All photos")}</span>
            </button>
          </div>
        </div>
        {!failed && (
          <button
            type="button"
            aria-label={
              playing ? t("Пауза", "Pause") : t("Смотреть видео", "Play video")
            }
            className="absolute top-4 right-4 rounded-full bg-black/45 hover:bg-black/65 w-11 h-11 grid place-items-center transition-colors cursor-pointer"
            onClick={() =>
              playing
                ? ref.current?.pause()
                : ref.current?.play().catch(() => {})
            }
          >
            {playing ? (
              <Pause className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            )}
          </button>
        )}
        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-4 px-6 md:px-10 lg:px-12 py-4 border-t border-white/20 text-xs sm:text-sm">
          {[
            [total, t("вилл с бассейном", "pool villas")],
            [rooms, t("спальни", "bedrooms")],
            [villas.length, t("категорий вилл", "villa categories")],
            [t("24/7", "24/7"), t("консьерж на месте", "on-site concierge")],
          ].map(([n, s]) => (
            <div key={String(s)}>
              <strong className="block text-2xl sm:text-3xl font-serif font-normal text-white tabular-nums">
                {n}
              </strong>
              <span className="text-white/80">{s}</span>
            </div>
          ))}
        </div>
      </div>

      {previewImages.length > 0 && (
        <div
          className="grid grid-cols-2 sm:grid-cols-5 gap-2"
          aria-label={t("Галерея курорта", "Resort gallery")}
        >
          {previewImages.map((src, i) => (
            <button
              type="button"
              key={src}
              onClick={() => (onOpenImage ? onOpenImage(i) : gallery())}
              className={
                "group relative overflow-hidden rounded-card bg-mist cursor-pointer focus-visible:outline-2 focus-visible:outline-brand " +
                (i === 4 ? "hidden sm:block" : "")
              }
            >
              <img
                {...responsive(src, "(min-width: 640px) 20vw, 50vw")}
                alt={`Layantara Villa Resort · ${i + 1}`}
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
                className="w-full aspect-[4/3] object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
              {i === previewImages.length - 1 && images.length > 5 && (
                <span className="absolute inset-0 bg-ink/50 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5">
                  <Images className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {t("Все фото", "All photos")} · {images.length}
                  </span>
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <dialog
        ref={film}
        className="m-auto bg-black text-white rounded-card w-[94vw] max-w-5xl backdrop:bg-black/80"
        onClose={() => {
          film.current?.querySelector("video")?.pause();
          if (resume.current) void ref.current?.play().catch(() => {});
        }}
      >
        <button
          type="button"
          className="block ml-auto px-4 min-h-11 text-sm font-medium cursor-pointer"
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

      <div id="resort-search" className="scroll-mt-24" />

      <nav
        aria-label={t("Разделы курорта", "Resort sections")}
        className="flex items-center gap-1 overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {[
          ["villa-types", t("Категории вилл", "Villa categories")],
          ["layantara-calendar", t("Календарь", "Calendar")],
          ["villa-terms", t("Условия", "Policies")],
          ["resort-overview", t("О курорте", "Overview")],
          ["location", t("На карте", "Location")],
          ["mice", t("Группы и MICE", "Groups & MICE")],
          ["consult", t("Связаться с хостом", "Contact host")],
        ].map(([id, s]) => (
          <button
            type="button"
            className="min-h-11 px-3.5 text-sm font-medium text-muted hover:text-ink border-b-2 border-transparent hover:border-brand/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            key={id}
            onClick={() => jump(id)}
          >
            {s}
          </button>
        ))}
      </nav>
    </div>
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
      className="scroll-mt-28 rounded-card bg-mist p-5 space-y-3 h-full flex flex-col"
    >
      <div className="space-y-1.5">
        <h2 className="font-semibold text-lg text-ink">
          {t("Группы и MICE", "Groups & MICE")}
        </h2>
        <p className="text-sm text-body leading-relaxed">
          {t(
            "Запросите несколько вилл рядом или весь курорт для корпоративной поездки, ретрита или семейного праздника. В ресторане организуют общие завтраки и ужины. До аэропорта около 25 минут на машине.",
            "Request neighbouring villas or the full resort for a team trip, retreat or family celebration. The restaurant arranges group breakfasts and dinners. The airport is about 25 minutes away by car.",
          )}
        </p>
      </div>
      <p className="text-xs text-muted tabular-nums">
        {dates
          ? `${t("Выбранные даты", "Selected dates")}: ${dates}`
          : t(
              "Даты можно выбрать в поиске выше.",
              "Select dates in the search bar above.",
            )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 text-sm">
        {[
          [t("Всего участников", "Guests"), count, change],
          [
            t("Нужна отдельная спальня", "Private bedrooms needed"),
            single,
            update,
          ],
        ].map(([name, value, fn]) => (
          <label key={String(name)} className="block space-y-1 font-medium text-ink">
            <span className="text-xs text-muted">{String(name)}</span>
            <input
              className="block min-h-11 rounded-ctl border border-line bg-white px-3 w-full text-sm tabular-nums"
              type="number"
              min="0"
              value={String(value)}
              onChange={(e) => (fn as typeof change)(e.target.value)}
            />
          </label>
        ))}
      </div>
      {count && (
        <p role="status" className="text-xs font-medium text-ink tabular-nums">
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
      <div className="pt-2 mt-auto flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">
          {t(
            "Состав вилл и стоимость подтвердит команда курорта.",
            "The resort team confirms villa allocation and quote.",
          )}
        </p>
        {(!count || valid) && (
          <a
            href={buildAdminWhatsAppUrl(msg)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-ctl px-4 min-h-11 bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span>
              {t("Запросить расчёт в WhatsApp", "Request a group quote")}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </a>
        )}
      </div>
    </section>
  );
}
