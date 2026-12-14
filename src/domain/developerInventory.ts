import {BULK_MAX_UNITS} from './bulkUnits'

export type StudioInventory = {unitCode?:string, areaSqm:number, salePrice:number, availableCount:number}
export const inventoryColumns='unitCode,areaSqm,currency,price,availableCount'
const money=/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/
const validCode=/^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/

// Strict, non-publishing preview. Do not guess locale, exchange rate, project or unit aliases.
export function stageDeveloperInventory(input:string, inventory:StudioInventory[]){
 if(input.length>256000)throw Error('size')
 const lines=input.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
 const split=lines[0].includes('\t')?'\t':','
 if(lines[0].split(split).join(',')!==inventoryColumns||lines.length<2)throw Error('columns')
 if(lines.length>BULK_MAX_UNITS+1)throw Error('size')
 const records=lines.slice(1).map((line,index)=>{
   const cells=line.split(split).map(c=>c.trim())
   const [code,area,currency,price,available]=cells
   return {row:index+2,code,area,currency,price,available,length:cells.length}
 })
 const seen=new Set(records.map(r=>r.code))
 const rows=records.map(r=>{
   const matches=inventory.filter(u=>u.unitCode===r.code)
   const duplicate=matches.length>1||records.filter(o=>o.code===r.code).length>1
   const previous=matches.length===1 ? matches[0] : undefined
   const bad=r.length!==5||!validCode.test(r.code)||!money.test(r.area)||Number(r.area)<=0||
     !['USD','THB'].includes(r.currency)||!/^\d{1,5}$/.test(r.available)||Number(r.available)>5000||
     (r.price!==''&&!money.test(r.price))
   const state=bad?'invalid':duplicate?'duplicate':!Number(r.price)?'unknown':
     !previous?'unmatched':previous.areaSqm!==Number(r.area)?'area':
     r.currency!=='USD'?'currency':previous.salePrice!==Number(r.price)||previous.availableCount!==Number(r.available)?'changed':'same'
   return {...r,state,previous}
 })
 const missing=inventory.flatMap(u=>u.unitCode&&!seen.has(u.unitCode)?[u.unitCode]:[])
 return {rows,missing,uncoded:inventory.filter(u=>!u.unitCode).length}
}

/** Explicit, all-or-nothing edit of the current unsaved developer-only draft. */
export function applyInventoryReview<T extends StudioInventory>(
 input:string, units:T[], reviewedRows:number[], modes:string[]
){
 if(modes.length!==1||modes[0]!=='buy_new'||!reviewedRows.length)throw Error('scope')
 const preview=stageDeveloperInventory(input,units)
 const approved=preview.rows.filter(r=>reviewedRows.includes(r.row))
 if(approved.length!==reviewedRows.length||approved.some(r=>r.state!=='changed'))throw Error('quarantine')
 const after=units.map(unit=>{
  const edit=approved.find(r=>r.previous===unit)
  return edit?{...unit,availableCount:Number(edit.available),salePrice:Number(edit.price)}:unit
 })
 return {before:units,after}
}
