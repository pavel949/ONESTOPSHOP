import {ChevronRight} from 'lucide-react'
import {useLanguage} from '../i18n'
import {lifestyleArticleUrl,safeLifestyleUrl} from '../domain/lifestyle'
import {usePublishedArticles} from './LifestyleSuggestions'

const reading = [
 ['phuket-neighbourhood-trial','bang','Как выбрать район для переезда','Choosing a neighbourhood'],
 ['phuket-school-shortlist','kamala','Как сравнить школы','Comparing schools'],
 ['phuket-rental-handover','rawai','Что проверить при заселении','Rental handover checklist'],
] as const

export default function DestinationDiscovery({dest,openGuide}:{dest:'phuket'|'bali';openGuide:(id:string)=>void}){
 const {t,lang}=useLanguage()
 const latest=usePublishedArticles(dest).sort((a,b)=>(b.publishedAt??0)-(a.publishedAt??0)).slice(0,3)
 const magazine='/lifestyle/'+dest+'?lang='+lang
 const cards=latest.map(article=>{
   const image=article.media?.find(item=>item.kind==='image')
   return {href:lifestyleArticleUrl(article),title:article.title,summary:article.summary,
     src:image&&safeLifestyleUrl(image.url),alt:image?.alt||''}
 })
 if(dest==='phuket')for(const [id,image,ru,en] of reading){
   if(cards.length===3)break
   cards.push({href:magazine+'&read='+id+'#lifestyle-library',title:t(ru,en),summary:'',src:'/guides/'+image+'.webp',alt:''})
 }
 return <section data-magazine className="space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <h2 className="text-section">{t('Журнал Lifestyle','Lifestyle magazine')} · {dest==='phuket'?t('Пхукет','Phuket'):t('Бали','Bali')}</h2>
    <a className="home-tool text-sm" href={magazine}>{t('Открыть журнал','Open magazine')} <ChevronRight size={16}/></a>
   </div>
   {!!cards.length&&<div className="flex gap-4 overflow-x-auto snap-x pb-2 sm:grid sm:grid-cols-3">
    {cards.map(({href,title,src,summary,alt},slot)=><a key={slot} href={href}
      className="w-[83%] shrink-0 snap-start sm:w-auto min-w-0 overflow-hidden rounded-2xl border border-line hover:border-brand bg-white break-words">
      {src&&<img key={src} src={src} className="aspect-[2/1] object-cover w-full" loading="lazy" alt={alt} onError={e=>e.currentTarget.hidden=true}/>}
      <h3 className="flex items-center justify-between gap-2 p-4 font-semibold">{title}<ChevronRight size={16} className="shrink-0 text-brand"/></h3>
      {summary&&<p className="mx-4 mb-4 text-sm line-clamp-3">{summary}</p>}
    </a>)}
   </div>}
   {dest==='phuket'&&<div className="flex flex-wrap gap-x-5 text-sm font-semibold text-brand">
    {Object.entries({bang:'Bangtao',kamala:'Kamala',rawai:'Rawai'}).map(([id,name])=>
      <a key={id} className="inline-flex items-center min-h-11 hover:underline" href={magazine+'&read='+id+'#lifestyle-library'}>{name}<ChevronRight size={14}/></a>)}
    <button type="button" className="min-h-11 hover:underline" aria-haspopup="dialog" onClick={()=>openGuide('all')}>{t('Все гиды','Browse all guides')}</button>
   </div>}
 </section>
}
