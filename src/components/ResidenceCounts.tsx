import React from 'react'
import {GuideContact} from './GuideContact'
import {CatalogState} from '../domain/catalogState'
import {managedSalesFor,residenceOffers} from '../domain/residenceOffers'
import {useLanguage} from '../i18n'

export function useResidenceInventory(id:string){
  const contact=React.useContext(GuideContact)
  const ready=React.useContext(CatalogState)==='ready'
  const projects=contact?.projects
  const linked=contact?.linkedProject?.(id)?.propertyId
  const source=projects?.find(p=>p.id===(linked??id))
  const canonical=projects&&source?contact?.referenceId?.(source.id)??id:id
  const live=ready?source:undefined
  return {canonical,ready,live,sales:managedSalesFor(canonical,live)}
}

export function ResidenceCounts({id}:{id:string}){
  const {t}=useLanguage()
  const {canonical,ready,live}=useResidenceInventory(id)
  const {rent,sale}=residenceOffers(canonical,live)
  return <span className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium tabular-nums text-brand" data-inventory={canonical}>
    {ready||sale>0 ? <><span>{t('В аренду','For rent')} · {rent}</span>
    <span>{t('На продажу','For sale')} · {sale}</span></> : rent>0 ? <span>{t('Объектов в комплексе','Units in the complex')} · {rent}</span> : null}
  </span>
}
