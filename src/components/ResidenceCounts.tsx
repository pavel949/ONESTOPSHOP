import React from 'react'
import {Publications} from './ProjectPublications'
import {GuideContact} from './GuideContact'
import {CatalogState} from '../domain/catalogState'
import {managedSalesFor,residenceOffers,resortKey,saleCountExact} from '../domain/residenceOffers'
import {useLanguage} from '../i18n'

export function useResidenceInventory(id:string){
  const contact=React.useContext(GuideContact)
  const ready=React.useContext(CatalogState)==='ready'
  const projects=contact?.projects
  const linked=contact?.linkedProject?.(id)?.propertyId
  const source=projects?.find(p=>p.id===(linked??id))
  const canonical=projects&&source?contact?.referenceId?.(source.id)??id:id
  const live=ready?source:undefined
  const {items}=React.useContext(Publications)
  const placement=items[canonical]??items[linked??id]
  const withdrawn=placement?.directory===false?managedSalesFor(canonical).map(s=>s.id):placement?.withdrawnResales
  return {canonical,ready,live,withdrawn,sales:managedSalesFor(canonical,live,withdrawn)}
}

/** `homes` is the exact number a project page knows from the register of homes. */
export function ResidenceCounts({id,empty=null,homes}:{id:string;empty?:React.ReactNode;homes?:number}){
  const {t}=useLanguage()
  const {canonical,ready,live,withdrawn,sales}=useResidenceInventory(id)
  const offers=residenceOffers(canonical,live,withdrawn)
  const rent=offers.rent,sale=homes===undefined?offers.sale:homes+sales.length
  const counted=homes!==undefined||saleCountExact(live)
  const isResortSize=canonical===resortKey&&sale===0
  if(!rent&&!sale)return <>{empty}</>
  return <span className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium tabular-nums text-brand" data-inventory={canonical}>
    {!isResortSize&&(ready||sale>0) ? <>{rent>0&&<span>{t('В аренду','For rent')} · {rent}</span>}
    {sale>0&&<span>{t('На продажу','For sale')}{counted&&' · '+sale}</span>}</> : rent>0 ? <span>{t('Объектов в комплексе','Units in the complex')} · {rent}</span> : null}
  </span>
}
