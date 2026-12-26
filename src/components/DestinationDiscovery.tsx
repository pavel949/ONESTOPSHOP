import { useGuides } from '../services/guidesLive';
import {lifestyleGuides} from '../domain/lifestyleGuides'
import {ChevronRight} from 'lucide-react'
import {useLanguage} from '../i18n'
import {lifestyleArticleUrl,safeLifestyleUrl} from '../domain/lifestyle'
import {usePublishedArticles} from './LifestyleSuggestions'
import {eventHref,readableDate} from '../domain/edition'
import {CardImage} from './CardImage'

const reading = [
 ['phuket-neighbourhood-trial','Как выбрать район для переезда','Choosing a neighbourhood'],
 ['phuket-school-shortlist','Как сравнить школы','Comparing schools'],
 ['phuket-rental-handover','Что проверить при заселении','Rental handover checklist'],
] as const

export function HomeEventCalendar({dest}:{dest:'phuket'|'bali'}){
 const {t,lang}=useLanguage();
 const {articles,state}=usePublishedArticles(dest,3,'section=events&when=today');
 return <section className="space-y-2" data-home-events>
   <nav className="rounded-card border border-line bg-field p-4 flex flex-wrap items-center gap-2" aria-label={t('Афиша','Events')}>
     <h3 className="font-semibold text-ink mr-2">{t('Афиша событий','Events calendar')}</h3>
     {([{when:'today',label:t('Сегодня','Today')},{when:'tomorrow',label:t('Завтра','Tomorrow')},{when:'weekend',label:t('Выходные','Weekend')},{when:'today',family:'1',label:t('Сегодня с детьми','Today with kids')}]).map(({label,...filter})=>
       <a key={label} href={eventHref(dest,lang,new URLSearchParams(Object.entries(filter).filter(([,v])=>v!==undefined) as [string,string][]))} className="rounded-ctl border border-line px-3 min-h-11 inline-flex items-center font-semibold text-sm text-ocean hover:border-ocean">{label}</a>)}
     <a href={eventHref(dest,lang)} className="text-sm font-semibold text-ocean inline-flex items-center min-h-11">{t('Все события','All events')} <ChevronRight size={16}/></a>
   </nav>
   {state==='ready'&&articles.length>0&&<div className="grid gap-2 sm:grid-cols-3">
     {articles.map(a=><a key={a.id} href={lifestyleArticleUrl(a)} className="p-3 rounded-card border border-line bg-field hover:border-ocean break-words">
       <h3 className="font-semibold text-ink">{a.title}</h3><p className="text-sm text-muted">{a.event?readableDate(a.event.startsAt,lang,dest):''} · {a.venue||a.area}</p>
     </a>)}
   </div>}
 </section>;
}
export default function DestinationDiscovery({dest,magazine}:{dest:'phuket'|'bali';magazine:string}){
 const {t,lang}=useLanguage()
 const {rows:guideRows}=useGuides()
 const {articles,state}=usePublishedArticles(dest)
 const latest=articles.slice(0,3)
 const cards=latest.map(article=>{
   const image=article.media?.find(item=>item.kind==='image'&&safeLifestyleUrl(item.url))
   return {href:lifestyleArticleUrl(article),title:article.title,summary:article.summary,
     src:image?.url,alt:image?.alt||'',guide:false,
     label:article.publishedAt?new Intl.DateTimeFormat(lang,{day:'numeric',month:'long',year:'numeric',timeZone:dest==='phuket'?'Asia/Bangkok':'Asia/Makassar'}).format(article.publishedAt):'Lifestyle'}
 })
 const guides=dest==='phuket'?lifestyleGuides(lang,guideRows):[]
 if(dest==='phuket'&&state!=='loading')for(const [id,ru,en] of reading){
   if(cards.length===3)break
   const article=guides.find(g=>g.id===id)
   if(article)cards.push({href:article.href,title:t(ru,en),summary:article.summary,src:article.image,alt:article.alt,guide:true,label:t('Гид','Guide')})
 }
 return <section data-magazine className="space-y-4">
   <div className="flex flex-wrap items-end justify-between gap-2">
    <h2 className="text-section text-ink">{dest==='phuket'?t('Журнал о Пхукете','Phuket journal'):t('Журнал о Бали','Bali journal')}</h2>
    <a data-open-edition className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:text-brand" href={magazine}>{t('Открыть журнал','Open magazine')} <ChevronRight size={16}/></a>
   </div>
   {state==='error'&&<p role="status" className="text-sm text-muted">{cards.length?t('Не удалось загрузить свежие статьи. Путеводители по Пхукету доступны.','Latest stories couldn’t load. Phuket guides are still available.'):t('Журнал временно недоступен.','The magazine is temporarily unavailable.')}</p>}
   {state==='ready'&&!cards.length&&<p role="status" className="text-sm text-muted">{t('Публикаций пока нет.','No published stories yet.')}</p>}
   {!!cards.length&&<div className="flex gap-4 overflow-x-auto snap-x pb-2 sm:grid sm:grid-cols-3 items-stretch">
    {cards.map(({href,title,src,summary,alt,guide,label})=><a key={href} href={href} data-story-kind={guide?'guide':'article'}
      className="flex flex-col w-[84%] shrink-0 snap-start focus-visible:outline-brand focus-visible:outline-offset-[-3px] sm:w-auto min-w-0 overflow-hidden rounded-card border border-line hover:border-ocean bg-field break-words">
      {src&&<CardImage src={src} alt={alt} />}
      <span className="block text-xs font-semibold text-ocean mx-4 mt-3.5">{label}</span>
      <h3 className="flex items-start justify-between gap-2 px-4 pt-1 pb-2 text-base font-semibold text-ink">{title}<ChevronRight size={16} className="shrink-0 mt-1 text-ocean"/></h3>
      {summary&&<p className="mx-4 mb-4 text-sm text-muted line-clamp-3">{summary}</p>}
    </a>)}
   </div>}
   {dest==='phuket'&&<div className="flex flex-wrap items-center gap-x-5 text-sm font-semibold text-ocean">
    <span className="text-ink">{t('Гиды по Пхукету','Phuket guides')}</span>
    {Object.entries({bang: t('Бангтао', 'Bang Tao'), kamala: t('Камала', 'Kamala'), rawai: t('Раваи', 'Rawai')}).map(([id,name])=>
      <a key={id} className="inline-flex items-center min-h-11 hover:underline" href={magazine+'&read='+id+'#lifestyle-library'}>{name}<ChevronRight size={14}/></a>)}
    <a href={magazine+'#lifestyle-library'} className="inline-flex items-center min-h-11 hover:underline">{t('Все гиды','Browse all guides')}</a>
   </div>}
 </section>
}
