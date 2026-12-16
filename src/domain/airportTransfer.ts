export const routes=[
 ['Бангтао, Чонг Тале, Лагуна','Bangtao, Choeng Thale, Laguna'],
 ['Сурин, Камала','Surin, Kamala'],
 ['Патонг','Patong'],
 ['Карон, Ката','Karon, Kata'],
 ['Раваи, Най Харн','Rawai, Nai Harn'],
 ['Чалонг','Chalong'],
 ['Пхукет-таун','Phuket Town'],
 ['Ко Кео','Koh Kaew'],
 ['Кату','Kathu'],
 ['Най Янг, Май Кхао','Nai Yang, Mai Khao'],
 ['Май Кхао — пирс Ао По','Mai Khao – Ao Po Pier'],
 ['Као Лак','Khao Lak'],
 ['Краби','Krabi'],
] as const
export type TransferEstimate={night:boolean;baggage?:'review'|'unverified';price:null|{base:number;min:number;max:number}}

export interface Leg {zone:number;van:boolean;people:number;seats:number;time:string;returning:boolean}
export function secondLeg(first:Leg,time:string):Leg {
 return {...first, time, returning:!first.returning}
}
export function roundTripPrice(a?:TransferEstimate|null,b?:TransferEstimate|null){
 if(!a?.price||!b?.price)return null
 const min=a.price.min+b.price.min,max=a.price.max+b.price.max
 return Number.isSafeInteger(min)&&Number.isSafeInteger(max)?{min,max}:null
}

// Validate restored drafts too. Date.parse normalizes impossible calendar dates.
export function validTransferSchedule(date:string,time:string,back?:{date:string;time:string},now=Date.now()){
 const local=(day:string,clock:string)=>{
   if(!/^\d{4}-\d\d-\d\d$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock))return NaN
   const ms=Date.parse(day+'T'+clock+':00Z')
   return Number.isFinite(ms)&&new Date(ms).toISOString().startsWith(day+'T')?ms-7*3600000:NaN
 }
 const start=local(date,time)
 return start>now&&(!back||local(back.date,back.time)>start)
}

// Integer THB. Use the actual leg totals rather than duplicating server seat tariffs.
export function transferFeeRange(price:NonNullable<TransferEstimate['price']>){
 const {base,min,max}=price
 if(![base,min,max].every(Number.isSafeInteger)||base<=0||min<base||max<min)throw Error('Invalid transfer estimate')
 return {min:min-base,max:max-base}
}

export function sameTransferTerms(a:TransferEstimate,b:TransferEstimate){
 return a.night===b.night && a.baggage===b.baggage &&
  a.price?.base===b.price?.base && a.price?.min===b.price?.min && a.price?.max===b.price?.max
}
