import { useGuides } from '../services/guidesLive';
import React from 'react';
import {areaKey, areaLabel} from '../domain/areaNames';
import {editionDay, editionLink, isArticle, type Destination, type Item, type Language} from '../domain/edition';
import {sensitiveArticle} from '../domain/editionActions';
import {lifestyleArticleUrl} from '../domain/lifestyle';
import {lifestyleGuides} from '../domain/lifestyleGuides';
import {emergencyMatches, safetyUrl, UrgentCalls} from './Safety';

type Props = {items:Item[]; destination:Destination; locale:Language; q:string};
type Link = {href:string; label:string};

// Totals refer only to the matching pages already loaded. A route is a catalogue, never inventory.
export default function EditionSearchResults({items, destination, locale, q}:Props) {
  const { rows: guideRows } = useGuides();
  if (!q.trim()) return null;
  const ru = locale === 'ru';
  const t = (a:string, b:string) => ru ? a : b;
  const guides = new Map((destination === 'phuket' ? lifestyleGuides(locale,guideRows) : []).map(g => [g.id,g]));
  const day = editionDay(destination);
  const stories = new Set<string>();
  const places = new Map<string,Link>(), catalogues = new Map<string,Link>(), help = new Map<string,Link>();
  const urgent = emergencyMatches(q).length > 0;
  const sensitiveQuery = urgent || /medical|emergency|safety|hospital|doctor|accident|lost passport|дтп|экстренн|скорую|безопасн|больниц|врач|помощ/i.test(q);
  let sensitive = sensitiveQuery;
  for (const item of items) {
    const a = item.article;
    const guide = item.guideId && guides.get(item.guideId);
    if (!guide && !isArticle(a,destination,locale)) continue;
    const href = guide ? guide.href : lifestyleArticleUrl(a!);
    if (stories.has(href)) continue;
    stories.add(href);
    const article = guide ? undefined : a;
    const needsHelp = !!article && sensitiveArticle(article);
    sensitive ||= needsHelp;
    if (needsHelp || item.section === 'living') help.set(href,{href,label:item.title});
    if (needsHelp || sensitiveQuery || article?.eventPast || (article?.nextReviewAt && article.nextReviewAt < day)) continue;
    const venue = article?.venue?.trim();
    if (venue) {
      const key = areaKey(venue.normalize('NFKC')) + '/' + areaKey(item.area);
      places.set(key,{href,label:[venue,areaLabel(item.area,t)].filter(Boolean).join(' · ')});
    } else if (guide && guide.section === 'areas') {
      places.set(guide.id,{href,label:guide.area});
    }
    const categories = article?.relatedCategories ?? (
      guide && guide.section === 'areas' ? ['stays'] :
      guide && guide.section === 'food' ? ['restaurants'] :
      guide && guide.id === 'phuket-car-rental-return' ? ['car-rental'] : []
    );
    for (const key of categories) {
      const link = editionLink(key,destination,locale,item.area);
      if (!link) continue;
      if (['owners','managed','sales'].includes(key)) help.set(link.href,link);
      else catalogues.set(link.href,key === 'stays' && item.area ?
        {...link,label:link.label + ' · ' + areaLabel(item.area,t)} : link);
    }
  }
  const groups = [
    {title:ru?'Места':'Places',links:places},
    {title:ru?'Каталоги':'Catalogues',links:catalogues},
    {title:ru?'Практическая помощь':'Practical help',links:help},
  ];
  return <section className="mb-4 text-sm" aria-label={ru?'В результатах поиска':'In these search results'}>
    {destination === 'phuket' && sensitive && <>
      {urgent && <UrgentCalls query={q} locale={locale}/>}
      <a className="ed-link min-h-11" href={safetyUrl(locale)}>
        {ru?'Экстренные номера и инструкции на Пхукете':'Phuket emergency numbers and guidance'} →
      </a>
    </>}
    <div className="flex flex-wrap gap-x-5 items-start border-y border-line py-1">
      <span className="inline-flex min-h-11 items-center gap-2">
        {ru?'Материалы':'Stories'} <b>{stories.size}</b>
      </span>
      {groups.map(({title,links})=>links.size ? <details key={title} className="min-w-0 max-w-full">
        <summary className="cursor-pointer min-h-11 py-3 font-semibold text-brand">{title} · {links.size}</summary>
        <ul>{Array.from(links,([key,link])=><li key={key}>
          <a href={link.href} className="ed-link min-h-11 break-words">{link.label} →</a>
        </li>)}</ul>
      </details> : <span className="inline-flex min-h-11 items-center text-muted" key={title}>{title} · 0</span>)}
    </div>
  </section>;
}
