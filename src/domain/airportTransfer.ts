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
