import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useLanguage } from "../i18n";
import { PropertyCover, type CoverMedia } from "./PropertyCover";
import { buildAdminWhatsAppUrl } from "../utils/contactRouting";
import villas from "../data/layantara.json";

const total = villas.reduce((n, c) => n + c.units.length, 0);
const rooms = villas.reduce((n, c) => n + c.bedrooms * c.units.length, 0);

function jump(id: string) {
  const el = document.getElementById(id);
  if (el instanceof HTMLDetailsElement) el.open = true;
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Bundled with the app rather than kept in the media bucket, so a release brings its own cover.
// Frames come unaltered from the resort film (pool.mp4): the palm drive, a garden pool, a villa terrace.
// A function, so the addresses are resolved when the header renders, not when a page that can show it loads.
const cover = (): CoverMedia => ({
  poster: {
    src: new URL("../assets/images/layantara_cover_1272.webp", import.meta.url).href,
    small: new URL("../assets/images/layantara_cover_800.webp", import.meta.url).href,
  },
  loop: new URL("../assets/images/layantara_cover.mp4", import.meta.url).href,
  film: "/bang/layantara/pool.mp4",
});

export function LayantaraHero({
  images = [],
  onOpenImage,
}: {
  images?: string[];
  onOpenImage: (index: number) => void;
}) {
  const { t } = useLanguage();
  const bedrooms = [...new Set(villas.map((c) => c.bedrooms))].sort().join("–");

  return (
    <div className="space-y-4">
      <PropertyCover
        name="Layantara Villa Resort"
        place={t("Теп Красаттри · Пхукет · Таиланд", "Thep Krasattri · Phuket · Thailand")}
        facts={[
          `${total} ${t("вилл с бассейном", "pool villas")}`,
          `${bedrooms} ${t("спальни", "bedrooms")}`,
          t("Пляж Лаян — 7 минут на шаттле", "Layan Beach: 7 min by shuttle"),
        ]}
        text={t(
          "Одноэтажные виллы с собственной кухней и закрытым садом. На территории ресторан, завтрак и уборка включены при проживании до 29 ночей.",
          "Single-storey villas with a full kitchen and an enclosed garden. There is a restaurant on site; breakfast and housekeeping are included for stays of up to 29 nights.",
        )}
        media={cover()}
        images={images}
        onOpenImage={onOpenImage}
      />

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
