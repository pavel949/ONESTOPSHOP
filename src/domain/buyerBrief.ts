// These fields are attached only to a staff-routed purchase enquiry.
const purposes=['personal','investment','off_market','quick_sale'] as const
export type PurchaseBrief={
  purpose:typeof purposes[number]
  area:string
  maxThb?:number
  contactAllowed:true
}
export function buyerBrief(purpose:unknown,area:unknown,budget:unknown,consent:unknown):PurchaseBrief|undefined {
  const selected=purposes.find(p=>p===purpose)
  if(!selected || typeof area!=='string'||area.trim().length<2||area.trim().length>100||consent!=='on')return
  if(typeof budget!=='string'||budget!==''&&!/^[1-9]\d{0,11}$/.test(budget))return
  return {purpose:selected,area:area.trim(),...(budget?{maxThb:Number(budget)}:{}),contactAllowed:true}
}
