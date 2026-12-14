import { createContext, useEffect, useState } from "react";
import categories from "../data/layantara.json";
type Selection = {
  from: string;
  until: string;
  guests: number;
  bedrooms: number;
  update?:(from:string,until:string,guests:number)=>void;
};
export const StayDates = createContext<Selection | null>(null);
export function ResortListing({
  open,
  t,
  dates, verify, selectionKey,
}: {
  open: () => void;
  t: (a: string, b: string) => string;
  dates?: Selection;
  verify?: (key:string)=>void;
  selectionKey?:string;
}) {
  const [summary, set] = useState("");
  const { from, until, bedrooms } = dates || {};
  useEffect(() => {
    set("");
    verify?.("");
    if (!from || !until || until <= from) return;
    const c = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/layantara/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ from, until }),
          signal: c.signal,
        });
        if (!r.ok) throw Error();
        const { options } = await r.json();
        const matches = options.filter((o: { code: string }) =>
          categories.some(
            (v) => v.bedrooms >= (bedrooms || 0) && v.units.includes(o.code),
          ),
        );
        if (!c.signal.aborted && matches.length) verify?.(selectionKey || "");
        const min = Math.min(
          ...matches.map((o: { total: number }) => o.total || Infinity),
        );
        if (!c.signal.aborted)
          set(
            matches.length
              ? t("Свободных вилл", "Available villas") +
                  " · " +
                  matches.length +
                  (isFinite(min)
                    ? " · " +
                      t("от ", "from ") +
                      (min / 100).toLocaleString() +
                      " THB " +
                      t("за весь срок", "per stay")
                    : "")
              : t("Выберите другие даты", "Try different dates"),
          );
      } catch {
        if (!c.signal.aborted)
          set(t("Наличие по запросу", "Availability on request"));
      }
    }, 350);
    return () => {
      c.abort();
      clearTimeout(timer);
    };
  }, [from, until, bedrooms, t, verify, selectionKey]);
  return (
    <button
      type="button"
      onClick={open}
      className="w-full text-left my-4 sm:flex items-center bg-white border border-line rounded-2xl overflow-hidden hover:shadow-md"
    >
      <img
        className="w-full sm:w-1/3 h-44 object-cover"
        src="/bang/layantara/hero.jpg"
        alt=""
      />
      <span className="block p-5 space-y-2">
        <strong className="block text-xl">Layantara Villa Resort</strong>
        <span className="block">
          {t(
            "39 вилл с бассейном · 2 или 3 спальни",
            "39 pool villas · 2 or 3 bedrooms",
          )}
        </span>
        {summary && <span className="block text-sm">{summary}</span>}
        <span className="block font-semibold text-brand">
          {t("Выбрать виллу и даты", "Choose a villa and dates")} →
        </span>
      </span>
    </button>
  );
}
