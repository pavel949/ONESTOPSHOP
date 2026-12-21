import {lifestyleGuides} from '../domain/lifestyleGuides'
import {ChevronRight} from 'lucide-react'
import {useLanguage} from '../i18n'
import {lifestyleArticleUrl,safeLifestyleUrl} from '../domain/lifestyle'
import {usePublishedArticles} from './LifestyleSuggestions'

const reading = [
 ['phuket-neighbourhood-trial','Как выбрать район для переезда','Choosing a neighbourhood'],
 ['phuket-school-shortlist','Как сравнить школы','Comparing schools'],
 ['phuket-rental-handover','Что проверить при заселении','Rental handover checklist'],
] as const

export default function DestinationDiscovery({dest,magazine}:{dest:'phuket'|'bali';magazine:string}){
 const {t,lang}=useLanguage()
 const {articles,state}=usePublishedArticles(dest)
 const latest=articles.slice(0,3)
 const cards=latest.map(article=>{
   const image=article.media?.find(item=>item.kind==='image'&&safeLifestyleUrl(item.url))
   return {href:lifestyleArticleUrl(article),title:article.title,summary:article.summary,
     src:image?.url,alt:image?.alt||'',guide:false,
     label:article.publishedAt?new Intl.DateTimeFormat(lang,{day:'numeric',month:'long',year:'numeric',timeZone:dest==='phuket'?'Asia/Bangkok':'Asia/Makassar'}).format(article.publishedAt):'Lifestyle'}
 })
 const guides=dest==='phuket'?lifestyleGuides(lang):[]
 if(dest==='phuket'&&state!=='loading')for(const [id,ru,en] of reading){
   if(cards.length===3)break
   const article=guides.find(g=>g.id===id)
   if(article)cards.push({href:article.href,title:t(ru,en),summary:article.summary,src:article.image,alt:article.alt,guide:true,label:t('Гид','Guide')})
 }
 return <section data-magazine className="space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <h2 className="text-section">{t('Журнал о Пхукете','Phuket journal')} · {dest==='phuket'?t('Пхукет','Phuket'):t('Бали','Bali')}</h2>
    <a data-open-edition className="home-tool text-sm min-h-11" href={magazine}>{t('Открыть журнал','Open magazine')} <ChevronRight size={16}/></a>
   </div>
   {state==='error'&&<p role="status" className="text-sm text-muted">{cards.length?t('Не удалось загрузить свежие статьи. Путеводители по Пхукету доступны.','Latest stories couldn’t load. Phuket guides are still available.'):t('Журнал временно недоступен.','The magazine is temporarily unavailable.')}</p>}
   {state==='ready'&&!cards.length&&<p role="status" className="text-sm text-muted">{t('Публикаций пока нет.','No published stories yet.')}</p>}
   {!!cards.length&&<div className="flex gap-4 overflow-x-auto snap-x pb-2 sm:grid sm:grid-cols-3">
    {cards.map(({href,title,src,summary,alt,guide,label})=><a key={href} href={href} data-story-kind={guide?'guide':'article'}
      className="w-[83%] shrink-0 snap-start focus-visible:outline-brand focus-visible:outline-offset-[-3px] sm:w-auto min-w-0 overflow-hidden rounded-2xl border border-line hover:border-brand bg-white break-words">
      {src&&<img key={src} src={src} className="aspect-video object-cover w-full" loading="lazy" alt={alt} onError={e=>e.currentTarget.hidden=true}/>}
      <span className="block text-sm text-brand mx-4 mt-3">{label}</span>
      <h3 className="flex items-center justify-between gap-2 p-4 pt-1 font-semibold">{title}<ChevronRight size={16} className="shrink-0 text-brand"/></h3>
      {summary&&<p className="mx-4 mb-4 text-sm line-clamp-3">{summary}</p>}
    </a>)}
   </div>}
   {dest==='phuket'&&<div className="flex flex-wrap items-center gap-x-5 text-sm font-semibold text-brand">
    <span className="text-ink">{t('Гиды по Пхукету','Phuket guides')}</span>
    {Object.entries({bang: t('Банг-Тао', 'Bangtao'), kamala: t('Камала', 'Kamala'), rawai: t('Раваи', 'Rawai')}).map(([id,name])=>
      <a key={id} className="inline-flex items-center min-h-11 hover:underline" href={magazine+'&read='+id+'#lifestyle-library'}>{name}<ChevronRight size={14}/></a>)}
    <a href={magazine+'#lifestyle-library'} className="inline-flex items-center min-h-11 hover:underline">{t('Все гиды','Browse all guides')}</a>
   </div>}
 </section>
}
