import { ArrowRight, Heart } from 'lucide-react';
import { StayHost } from './StayHost'
import {validLookup,lookupLifetime} from '../domain/resortLookup'
import {ResidenceCounts} from './ResidenceCounts'
import { createContext, useEffect, useState } from "react";
import {useLanguage} from "../i18n";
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
  compactCard = false,
  saved = false,
  onToggleSave,
}: {
  open: () => void;
  t: (a: string, b: string) => string;
  dates?: Selection;
  verify?: (key:string)=>void;
  selectionKey?:string;
  compactCard?: boolean;
  saved?: boolean;
  onToggleSave?: () => void;
}) {
  const {locale}=useLanguage();
  const [refresh,reload]=useState(0)
  const [result, updateResult] = useState({key:"",text:""});
  const { from, until, bedrooms, guests } = dates || {};
  const key = JSON.stringify([from,until,bedrooms,guests,locale,selectionKey]);
  const summary = result.key === key ? result.text : t("Проверяем даты…","Checking dates…");
  useEffect(() => {
    const set = (text:string) => updateResult({key,text});
    verify?.("");
    set(t("Проверяем даты…","Checking dates…"));
    if (!from || !until || until <= from) {
      set(t("Выберите даты заезда и выезда","Choose check-in and check-out dates"));
      return;
    }
    const c = new AbortController();
    let expire:ReturnType<typeof setTimeout>|undefined
    const timer = setTimeout(async () => {
      const timeout = setTimeout(() => {
        c.abort();
        set(t("Не удалось проверить даты · Наличие по запросу","Date check timed out · Availability on request"));
      }, 12000);
      c.signal.addEventListener("abort", () => clearTimeout(timeout), {once:true});
      try {
        const r = await fetch("/api/layantara/search", {
          method: "POST", cache:"no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ from, until, adults:guests, children:0 }),
          signal: c.signal,
        });
        if(r.status===422){
          if(!c.signal.aborted)set(t("Даты вне календаря курорта · Уточнить у специалиста","Dates outside the resort calendar · Ask for availability"));
          return;
        }
        if (!r.ok) throw Error();
        const body=await r.json()
        if(!validLookup(body))throw Error("calendar")
        const {options,minimum}=body
        const nights = (Date.parse(until) - Date.parse(from)) / 86400000;
        if (c.signal.aborted) return;
        expire=setTimeout(()=>{verify?.("");reload(n=>n+1)},lookupLifetime)
        if (nights < minimum) {
          set(t("Минимум ночей", "Minimum nights") + " · " + minimum);
          return;
        }
        const open = options.filter((o: { code: string }) =>
          categories.some(
            (v) => v.bedrooms >= (bedrooms || 0) && v.units.includes(o.code),
          ),
        );
        const matches=open.filter((o:{fit?:string})=>o.fit==='fits')
        if (!matches.length && open.length) {
          set(t('Свободных вилл по календарю','Calendar openings')+' · '+open.length+' · '+t('Уточнить размещение группы','Check group accommodation'))
          return
        }
        if (!c.signal.aborted && matches.length) verify?.(selectionKey || "");
        const min = Math.min(
          ...matches.map(o => o.total ?? Infinity),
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
                      (min / 100).toLocaleString(locale,{maximumFractionDigits:2}) +
                      " THB " +
                      t("за весь срок", "per stay")
                    : " · "+t("Цена по запросу","Price on request"))
              : t("Нет вариантов на весь срок · Измените даты", "No matches for the whole stay · Change dates"),
          );
      } catch {
        if (!c.signal.aborted)
          set(t("Наличие по запросу", "Availability on request"));
      } finally {
        clearTimeout(timeout);
      }
    }, 350);
    return () => {
      c.abort();
      clearTimeout(timer);clearTimeout(expire);
    };
  }, [from, until, guests, bedrooms, t, verify, selectionKey, key, refresh]);

  if (compactCard) {
    return (
      <article
        data-offer-card=""
        className="group relative flex flex-col rounded-2xl bg-white border border-line shadow-[0_2px_12px_rgba(20,23,26,0.04)] hover:shadow-[0_12px_28px_rgba(20,23,26,0.09)] hover:border-brand/40 overflow-hidden transition-all"
      >
        {onToggleSave && (
          <button
            type="button"
            aria-pressed={saved}
            aria-label={saved ? t('Убрать из избранного', 'Remove from saved homes') : t('Добавить в избранное', 'Save home')}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave();
            }}
            className="absolute top-3 right-3 z-10 min-w-11 min-h-11 rounded-full bg-white/92 hover:bg-white grid place-items-center shadow-xs cursor-pointer transition-transform active:scale-95"
          >
            <Heart
              className={`w-4 h-4 ${saved ? 'fill-rose-500 text-rose-500' : 'text-ink hover:text-rose-500'}`}
              strokeWidth={1.75}
            />
          </button>
        )}
        <button
          type="button"
          onClick={open}
          className="text-left flex-1 flex flex-col cursor-pointer"
        >
          <span className="block w-full aspect-[4/3] bg-mist overflow-hidden">
            <img
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
              src="/bang/layantara/hero.jpg"
              alt="Layantara Villa Resort"
              loading="lazy"
              decoding="async"
            />
          </span>
          <span className="flex-1 flex flex-col justify-between gap-2 p-4 w-full">
            <span className="space-y-1">
              <span className="block text-xs font-medium text-muted">
                {t('Пхукет · Вилла-курорт · Команда myUNO', 'Phuket · Villa resort · Hosted by myUNO')}
              </span>
              <strong className="block text-base sm:text-lg font-semibold text-ink group-hover:text-brand transition-colors">
                Layantara Villa Resort
              </strong>
              <span className="block text-xs sm:text-sm text-muted">
                {t('39 вилл с бассейном · 2 или 3 спальни', '39 pool villas · 2 or 3 bedrooms')}
              </span>
              <ResidenceCounts id="layantara-villa-resort"/>
              {from && until && until > from && (
                <span role="status" className="block text-xs text-muted tabular-nums pt-0.5">
                  {summary}
                </span>
              )}
            </span>
            <span className="pt-2 border-t border-line/70 flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-brand">
              <span>{t('Проверить даты', 'Check dates')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </span>
          </span>
        </button>
      </article>
    );
  }

  return (
    <button
      type="button"
      data-offer-card=""
      onClick={open}
      className="w-full text-left my-4 sm:flex items-center bg-white border border-line rounded-2xl overflow-hidden hover:shadow-md"
    >
      <img
        className="w-full aspect-[16/10] sm:aspect-auto sm:w-1/3 sm:h-44 object-cover"
        src="/bang/layantara/hero.jpg"
        alt=""
        loading="lazy"
        decoding="async"
      />
      <span className="block p-5 space-y-2">
        <strong className="block text-xl">Layantara Villa Resort</strong>
        <span className="block">
          {t(
            "39 вилл с бассейном · 2 или 3 спальни",
            "39 pool villas · 2 or 3 bedrooms",
          )}
        </span>
        <ResidenceCounts id="layantara-villa-resort"/>
        <StayHost compact/>
        {from && until && until > from && (
          <span role="status" className="block text-sm tabular-nums">
            <span className="block text-muted">{from.split("-").reverse().join(".")} – {until.split("-").reverse().join(".")}</span>
            {summary}
          </span>
        )}
        <span className="block font-semibold text-brand">
          {t("Выбрать виллу и даты", "Choose a villa and dates")} →
        </span>
      </span>
    </button>
  );
}

