export const outcomes = {
  requested: 'Ожидаем поставщика',
  available: 'Наличие подтверждено',
  alternative: 'Предложена замена',
  declined: 'Поставщик отказал',
}
export type Handoff = { supplier:string; outcome:keyof typeof outcomes; details:string; expires:string }
export const blankHandoff:Handoff={supplier:'',outcome:'requested',details:'',expires:''}
export const expired=(h:Handoff,today:string)=>!!h.expires && h.expires<today
export function handoffLabel(h:Handoff,today:string){
  return h.supplier+' · '+outcomes[h.outcome]+(h.expires?' · '+(expired(h,today)?'Истекло ':'До ')+h.expires:'')
}
export function checkHandoff(h:Handoff){
  if(!h.supplier.trim()||!h.details.trim()||h.supplier.length>120||h.details.length>500||!Object.hasOwn(outcomes,h.outcome))
    throw Error('Проверьте поставщика и результат контакта.')
  if(h.expires && (!/^\d{4}-\d{2}-\d{2}$/.test(h.expires)||!Number.isFinite(Date.parse(h.expires))||new Date(h.expires).toISOString().slice(0,10)!==h.expires))
    throw Error('Проверьте срок действия предложения.')
}
