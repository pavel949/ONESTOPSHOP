import { ArrowRight, Building2, Car, Compass, House, Ship, Handshake, Users, KeyRound, BriefcaseBusiness, MapPin } from 'lucide-react';
import type { Locale } from '../locales';
import { demandCopy, demandHref, demandRoute, matchPhuketDemand } from '../domain/phuketDemand';

const tiles = [
  ['stays', House], ['transport', Car], ['experiences', Ship],
  ['buy', Building2], ['services', Handshake], ['explore', Compass],
] as const;
const scenarios = [
  ['family', Users], ['monthly', KeyRound], ['invest', BriefcaseBusiness], ['resident', MapPin],
] as const;

export function PhuketDemandHome({locale}:{locale:Locale}) {
  return <div className="space-y-4" data-phuket-demand-home>
    <section aria-labelledby="phuket-demand-categories" className="space-y-2">
      <h2 id="phuket-demand-categories" className="text-lg font-semibold text-ink">{demandCopy(locale,{en:'What do you need?',ru:'Что вам нужно?',zh:'您需要什么？',th:'คุณต้องการอะไร?'})}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map(([id, Icon]) => {
          const route=demandRoute(id);
          return <a key={id} data-demand-category={id} href={demandHref(route,locale)}
            className="flex min-h-24 flex-col gap-1 rounded-card border border-line bg-white p-3 text-ink hover:border-brand hover:bg-mist focus-visible:ring-2 focus-visible:ring-brand">
            <Icon aria-hidden="true" className="size-5 text-brand"/>
            <span className="text-sm font-semibold">{demandCopy(locale,route.label)}</span>
            <span className="text-xs text-muted leading-snug">{demandCopy(locale,route.description)}</span>
          </a>;
        })}
      </div>
    </section>
    <section aria-labelledby="phuket-demand-scenarios" className="space-y-2">
      <h2 id="phuket-demand-scenarios" className="text-lg font-semibold text-ink">{demandCopy(locale,{en:'Phuket for your plans',ru:'Пхукет для вашей ситуации',zh:'适合您的普吉岛',th:'ภูเก็ตสำหรับแผนของคุณ'})}</h2>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {scenarios.map(([id,Icon])=>{
          const route=demandRoute(id);
          return <a key={id} data-demand-scenario={id} href={demandHref(route,locale)}
            className="flex min-h-20 items-start gap-2 rounded-card border border-line bg-mist p-3 text-ink hover:border-brand focus-visible:ring-2 focus-visible:ring-brand">
            <Icon aria-hidden="true" className="size-5 shrink-0 text-brand"/>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{demandCopy(locale,route.label)}</span><span className="block text-xs text-muted">{demandCopy(locale,route.description)}</span></span>
            <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-brand"/>
          </a>;
        })}
      </div>
    </section>
  </div>;
}

export function PhuketDemandSuggestion({locale,query}:{locale:Locale;query:string}) {
  const route=matchPhuketDemand(query,'phuket');
  if (!route) return null;
  return <a data-demand-search-route={route.id} href={demandHref(route,locale)}
    className="my-2 flex min-h-12 items-center justify-between gap-3 rounded-card border border-line bg-white p-3 hover:border-brand focus-visible:ring-2 focus-visible:ring-brand">
    <span className="min-w-0"><span className="block text-xs text-muted">{demandCopy(locale,{en:'Explore a related category',ru:'Перейти в подходящий раздел',zh:'浏览相关类别',th:'ดูหมวดหมู่ที่เกี่ยวข้อง'})}</span>
    <span className="block text-sm font-semibold text-ink">{demandCopy(locale,route.label)}</span></span>
    <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-brand"/>
  </a>;
}
