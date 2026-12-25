import React from 'react'
import {KeyRound} from 'lucide-react'
import ContactActions from './ContactActions'
import {GuideContact} from './GuideContact'
import {useResidenceInventory} from './ResidenceCounts'
import {residenceSaleSummary,saleCountExact} from '../domain/residenceOffers'
import {activeOffers,localizedPost} from '../domain/projectContent'
import {useCurrency} from '../currency'
import {useLanguage} from '../i18n'
import {track} from '../utils/analytics'
import type {ProjectUpdate} from '../types'

/**
 * The bridge from a stay to a purchase: on a rental page, what can be bought in the same residence
 * today, the developer's live offers, and one tap to the team with the residence already named.
 * Most buyers first stay in a place, so this sits where they already are, not in a separate section.
 */
export function OwnHere({project,name,unitName,villas=false}:{project:string;name:string;unitName?:string;villas?:boolean}){
  const {t,lang,locale}=useLanguage()
  const homes=villas?t('виллы','villas'):t('квартиры','homes')
  const {formatPrice,ratesPerUsd}=useCurrency()
  const contact=React.useContext(GuideContact)
  const {canonical,live,withdrawn}=useResidenceInventory(project)
  const {count,fromUsd}=residenceSaleSummary(canonical,ratesPerUsd.THB,live,withdrawn)
  const exact=saleCountExact(live)
  const [offers,setOffers]=React.useState<ProjectUpdate[]>([])
  const box=React.useRef<HTMLElement>(null)
  const liveId=live?.id

  // The developer's offers live in Firestore: ask only once the block is on screen, so a guest
  // who never scrolls this far never loads the database for it.
  React.useEffect(()=>{
    const el=box.current
    if(!liveId||!el||typeof IntersectionObserver==='undefined')return
    let alive=true
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)return
      observer.disconnect()
      track('project_view',{project:canonical,kind:'own_here'})
      import('../services/projectChain')
        .then(m=>m.fetchProjectUpdates(liveId))
        .then(list=>alive&&setOffers(activeOffers(list,{seesOwnersContent:false}).slice(0,2)))
        .catch(()=>{})
    },{rootMargin:'200px 0px'})
    observer.observe(el)
    return ()=>{alive=false;observer.disconnect()}
  },[liveId,canonical])

  const openSales=(e:React.MouseEvent<HTMLAnchorElement>)=>{
    track('contact_click',{channel:'directory',project:canonical,kind:'buy'})
    if(!contact?.openBuyerProject||e.metaKey||e.ctrlKey||e.shiftKey||e.button!==0)return
    e.preventDefault()
    contact.openBuyerProject(project)
  }

  return <section ref={box} data-own-here={canonical} className="rounded-card border border-brand/25 bg-white p-5 space-y-3">
    <h2 className="flex items-center gap-2 text-xl font-semibold">
      <KeyRound className="w-5 h-5 text-brand shrink-0" aria-hidden="true"/>
      {t('Купить в ','Own a home at ')}{name}
    </h2>
    {count>0?<>
      <p>{t('Многие покупают там, где уже пожили. Пока вы здесь, посмотрите '+homes+' на продажу в этом же комплексе.','Many buyers choose a place they have already stayed in. While you are here, see the '+homes+' for sale in this residence.')}</p>
      <p className="font-semibold text-brand tabular-nums" data-own-here-count={count}>
        {t('В продаже','For sale')}{exact&&' · '+count}{fromUsd!=null&&<> · {(count>1||!exact)&&t('от ','from ')}{formatPrice(fromUsd)}</>}
      </p>
    </>:<p>{t((villas?'Сейчас вилл':'Сейчас квартир')+' на продажу здесь нет. Напишите нам, и мы сообщим о старте продаж, новых ценах и скидках в этом комплексе.',(villas?'No villas':'No homes')+' are for sale here right now. Message us and we will tell you about sales launches, new prices and discounts in this residence.')}</p>}
    {offers.length>0&&<ul className="space-y-2">{offers.map(o=>{
      const post=localizedPost(o,lang)
      return <li key={o.id} className="rounded-ctl bg-mist p-3 text-sm">
        <strong className="block">{post.title}</strong>
        {post.body&&<span className="block text-muted line-clamp-2">{post.body}</span>}
        {o.validUntil&&<span className="block text-xs text-muted">{t('До ','Until ')}{new Date(o.validUntil+'T00:00:00').toLocaleDateString(locale)}</span>}
      </li>
    })}</ul>}
    <ContactActions compact topic={{projectCode:canonical,projectTitle:name,unitName,intent:'buy'}}/>
    {count>0&&<a className="inline-flex min-h-11 items-center font-semibold text-brand underline" onClick={openSales}
      href={'/?lang='+locale+'&tab=investments&inv=directory&project='+project}>
      {t('Все '+homes+' на продажу','All '+homes+' for sale')} →
    </a>}
  </section>
}
