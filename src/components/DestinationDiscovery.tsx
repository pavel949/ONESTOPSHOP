import {ChevronRight} from 'lucide-react'
import {useLanguage} from '../i18n'

const guides = [
 ['phuket-neighbourhood-trial','Как выбрать район для переезда','Choosing a neighbourhood'],
 ['phuket-school-shortlist','Как сравнить школы','Comparing schools'],
 ['phuket-rental-handover','Чек-лист при заселении','Rental handover checklist'],
 ['local','Жильё, визы и местные правила','Housing, visas and local rules'],
] as const
export default function DestinationDiscovery({openGuide}:{openGuide:(id:string)=>void}){
 const {t}=useLanguage()
 return <section className="space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <h2 className="text-section">{t('Бесплатные гиды по Пхукету','Free Phuket guides')}</h2>
    <button type="button" className="home-tool text-sm" aria-haspopup="dialog" onClick={()=>openGuide('all')}>{t('Все гиды','Browse all guides')} <ChevronRight size={16}/></button>
   </div>
   <div className="grid grid-cols-3 gap-2 sm:gap-4">
    {Object.entries({bang:'Bangtao',kamala:'Kamala',rawai:'Rawai'}).map(([id,name])=>
     <button type="button" key={id} aria-haspopup="dialog" className="overflow-hidden rounded-xl border border-line hover:border-brand text-brand bg-white" onClick={()=>openGuide(id)}>
       <img src={'/guides/'+id+'.webp'} className="aspect-[2/1] object-cover w-full" loading="lazy" alt=""/>
       <span className="flex min-h-11 items-center justify-center gap-1 text-sm font-semibold">{name}<ChevronRight size={14}/></span>
     </button>)}
   </div>
   <div className="grid sm:grid-cols-2 gap-3">
    {guides.map(([key,ru,en])=><button type="button" key={key} aria-haspopup="dialog" onClick={()=>openGuide(key)}
      className="flex items-center justify-between text-left p-4 border border-line rounded-xl font-semibold hover:bg-mist hover:border-brand">
      {t(ru,en)}<ChevronRight size={18} className="shrink-0 text-brand"/>
    </button>)}
   </div>
 </section>
}
