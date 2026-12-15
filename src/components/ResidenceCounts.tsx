import React from 'react'
import {GuideContact} from './GuideContact'
import {CatalogState} from '../domain/catalogState'
import {residenceOffers} from '../domain/residenceOffers'
import {useLanguage} from '../i18n'

export function ResidenceCounts({id}:{id:string}){
  const {t}=useLanguage()
  const contact=React.useContext(GuideContact)
  const ready=React.useContext(CatalogState)==='ready'
  const projects=contact?.projects
  const linked=contact?.linkedProject?.(id)?.propertyId
  const source=projects?.find(p=>p.id===(linked??id))
  const canonical=projects&&source?contact?.referenceId?.(source.id)??id:id
  const {rent,sale}=residenceOffers(canonical,ready?source:undefined)
  return <span className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium tabular-nums text-brand" data-inventory={canonical}>
    <span>{t('В аренду','For rent')} · {ready||rent?rent:'—'}</span>
    <span>{t('На продажу','For sale')} · {ready?sale:'—'}</span>
  </span>
}
