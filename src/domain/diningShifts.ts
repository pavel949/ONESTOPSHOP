/** Exceptions belong to one published offer and resource. Dates are local service dates. */
export type DiningShifts = {hours:number[]; closedShifts?:Record<string,number[]>}
export function acceptsShift(resource:DiningShifts,date:string,hour:number){
 return resource.hours.includes(hour)&&!resource.closedShifts?.[date]?.includes(hour)
}
export function validShifts(value:unknown){
 if(!value || typeof value!=='object' || Array.isArray(value))return false
 const entries=Object.entries(value)
 return entries.length<=731 && entries.every(([day,hours])=>
  /^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day&&
  Array.isArray(hours)&&hours.length<=24&&hours.length===new Set(hours).size&&
  hours.every(hour=>Number.isInteger(hour)&&hour>=0&&hour<=23))
}
export function toggleShift(resource:DiningShifts,date:string,hour:number){
 const next={...resource.closedShifts}
 const hours=next[date]??[]
 next[date]=hours.includes(hour)?hours.filter(h=>h!==hour):[...hours,hour].sort((a,b)=>a-b)
 if(!next[date].length)delete next[date]
 return next
}
