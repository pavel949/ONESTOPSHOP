import React from 'react'
import {useLanguage} from '../i18n'
import {BrokerRequest} from './BrokerRequest'

export type BuildOffer={id:string;kind:'new'|'assignment';unit:string;price:string;count:number}

export function DevelopmentOffers({title,propertyId,selection,offers=[],verified=false,loading=false}:{
  title:string;propertyId:string;selection?:string;offers?:BuildOffer[];verified?:boolean;loading?:boolean
}){
  const {t}=useLanguage()
  return <section className="space-y-3" data-development-offers="">
    <h3 className="font-semibold text-lg">{t('Сравните варианты покупки','Compare purchase options')}</h3>
    <div className="grid gap-3 xl:grid-cols-2">
      {(['new','assignment'] as const).map(kind=>{
        const assignment=kind==='assignment'
        const heading=assignment?t('Переуступка договора','Contract assignment'):t('От застройщика','From the developer')
        const items=offers.filter(o=>o.kind===kind)
        const find=assignment?t('Найти переуступку','Find an assignment'):t('Запросить варианты у застройщика','Ask for developer inventory')
        return <div key={kind} className="min-w-0 rounded-card border border-line bg-white p-4 space-y-3 text-sm">
          <h4 className="text-base font-semibold">{heading}</h4>
          <p>{assignment?t('Вы принимаете права и обязательства первого покупателя до передачи квартиры. Уточните, что включено в цену, остаток и график платежей, согласие застройщика и сбор за переуступку.','You take over the original buyer’s rights and obligations before handover. Verify what the price includes, remaining instalments, developer consent and transfer fees.'):t('Вы заключаете договор напрямую с застройщиком. Перед резервом проверьте комплектацию, сроки передачи и график платежей.','You contract directly with the developer. Check inclusions, handover dates and the payment schedule before reserving.')}</p>
          <p role="status" className="font-semibold text-brand">
            {items.length>0? <>{t('Опубликовано квартир','Listed units')} · {items.reduce((sum,o)=>sum+o.count,0)}</>:verified?assignment?t('Нет опубликованных квартир','No published units'):t('Наличие и цены по запросу','Ask for availability and pricing'):null}
            {!verified&&<span className="block font-normal">{loading?t('Проверяем предложения…','Checking listings…'):t('Полный список не подтверждён. Уточните наличие у брокера.','We could not verify the full list. Ask our team to check availability.')}</span>}
          </p>
          {items.map(o=><details key={o.id+o.price} className="border-t border-line py-2">
            <summary className="cursor-pointer min-h-11 break-words">{o.unit}{o.count>1?' × '+o.count:''} · <strong>{o.price}</strong>
              <span className="block underline text-brand">{t('Уточнить условия','Check terms')}</span>
            </summary>
            <BrokerRequest title={title} propertyId={propertyId} unitName={o.unit} assignment={assignment} selection={[heading,o.unit,o.price].join(' · ')}/>
          </details>)}
          <details key={selection}><summary className="cursor-pointer text-brand underline font-semibold min-h-11 py-2">{find}</summary>
            <BrokerRequest title={title} propertyId={propertyId} assignment={assignment} selection={[find,selection].filter(Boolean).join(' · ')}/>
          </details>
        </div>
      })}
    </div>
  </section>
}
