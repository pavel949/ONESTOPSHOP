import {validLookup,lookupLifetime} from '../domain/resortLookup'
import { createContext, useEffect, useState } from "react";
import { ArrowRight, Heart } from "lucide-react";
import { AvailabilityLabel } from "./marketplace/Offer";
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
  dates, verify, selectionKey, verified, saved, onSave,
}: {
  open: () => void;
  t: (a: string, b: string) => string;
  dates?: Selection;
  verify?: (key:string)=>void;
  selectionKey?:string;
  /** Key the live calendar last confirmed (from `verify`). */
  verified?:string;
  saved?:boolean;
  onSave?:()=>void;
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
          if(!c.signal.aborted)set(t("Даты вне календаря курорта · Уточнить у менеджера","Dates outside the resort calendar · Ask for availability"));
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
  // The live resort calendar is the only thing that turns this card into confirmed availability.
  const confirmed = !!selectionKey && verified === selectionKey;
  return (
    <article className="mk-card" data-offer>
      <button type="button" data-offer-card="" className="mk-cover !border-0 !shadow-none !rounded-none !bg-transparent" onClick={open}>
        <span className="mk-frame">
          <img src="/bang/layantara/2gd-1.jpg" alt={t("Вилла с бассейном в Layantara","Pool villa at Layantara")} decoding="async" fetchPriority="high"/>
        </span>
        <span className="mk-minor">{t("Пхукет · Курорт вилл · Принимает myUNO","Phuket · Villa resort · Hosted by myUNO")}</span>
        <span className="mk-name">Layantara Villa Resort</span>
        <span className="mk-body">
          {t("Курорт: 39 вилл с бассейном · 2 или 3 спальни","Resort of 39 pool villas · 2 or 3 bedrooms")}
          {from && until && until > from && (
            <span role="status" className="block tabular-nums">
              {from.split("-").reverse().join(".")} – {until.split("-").reverse().join(".")} · {summary}
            </span>
          )}
        </span>
        <span className="flex flex-wrap gap-1.5 mb-2"><AvailabilityLabel state={confirmed ? "confirmed" : "on_request"}/></span>
        <span className="mk-price">
          {confirmed ? t("Выбрать виллу и даты", "Choose a villa and dates") : t("Запросить наличие", "Request availability")}
          <ArrowRight aria-hidden size={18}/>
        </span>
      </button>
      {onSave && <button type="button" className="mk-fav" aria-pressed={!!saved} onClick={onSave}
        aria-label={(saved ? t("Убрать из избранного: ","Remove from saved: ") : t("Сохранить: ","Save: ")) + "Layantara Villa Resort"}><Heart aria-hidden size={20}/></button>}
    </article>
  );
}
