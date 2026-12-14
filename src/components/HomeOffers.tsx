import {useLanguage} from '../i18n'
import {useCurrency} from '../currency'
import {homeOffers,type HomeLane} from '../domain/homeOffers'
import type {PropertyComplex} from '../types'
import {ArrowRight} from 'lucide-react'
import {useContext} from 'react'
import {CatalogState} from '../domain/catalogState'

export function HomeOffers({projects,region,open,more}:{projects:PropertyComplex[];region:string;open:(p:PropertyComplex,lane:HomeLane)=>void;more:(lane:HomeLane)=>void}){
  const {t}=useLanguage()
  const {formatPrice}=useCurrency()
  const state=useContext(CatalogState)
  const offers=homeOffers(projects,region)
  if(!offers.length||state!=='ready')return null
  const labels={rentals:t('Аренда жилья','Stays'),'new-developments':t('Новостройки','New developments'),resale:t('Вторичное жильё','Resale homes')}
  return <section data-home-homes="">
    <h2 className="text-xl font-semibold tracking-tight mb-3">{t('Недвижимость','Real estate')}</h2>
    <div className="grid gap-3 md:grid-cols-3">
      {offers.map(({p,photo,price,lane,night})=><article key={lane} className="min-w-0 overflow-hidden border border-line rounded-2xl">
        <button type="button" onClick={()=>more(lane)} className="flex items-center justify-between w-full text-sm text-brand font-semibold px-3 min-h-11 hover:bg-teal-50">{labels[lane]}<ArrowRight size={16}/></button>
        <button type="button" onClick={()=>open(p,lane)} className="text-left flex md:flex-col w-full hover:bg-mist">
          {photo&&<img src={photo} alt="" className="w-28 h-28 md:w-full md:h-40 object-cover shrink-0" onError={e=>e.currentTarget.hidden=true}/>}
          <span className="block p-3 min-w-0">
            <strong className="block text-sm md:text-base leading-snug line-clamp-2 break-words">{p.title}</strong>
            <span className="block text-sm text-muted">{p.area}</span>
            <span className="block mt-1 text-brand text-sm font-bold tabular-nums">{t('от ','from ')}{formatPrice(price)}{lane==='rentals'?(night?t(' / ночь',' / night'):t(' / месяц',' / month')):''}</span>
          </span>
        </button>
      </article>)}
    </div>
  </section>
}
