import {isDemoDocument} from '../data/demoIds'
import type {PartnerAccount,CatalogOffering,CatalogVertical,PropertyComplex,CharterListing,ServiceProvider} from '../types'
export type SupplyInput={
 partnerAccounts?:PartnerAccount[]
 destinationId:string
 catalogVerticals:CatalogVertical[]
 catalogOfferings:CatalogOffering[]
 propertyComplexes:PropertyComplex[]
 providers:ServiceProvider[]
 charters:CharterListing[]
}
export function supplyAudit(data:SupplyInput,area=''){
 const partners=new Map((data.partnerAccounts??[]).map(a=>[a.id,a]))
 const review=new Map<string,{id:string,title:string,reason:'unknown'|'inactive'|'mismatch'}[]>()
 const groups=new Map<string,{approved:number,pending:number,unassigned:number,owners:Set<string>}>()
 const group=(key:string)=>{
  let item=groups.get(key)
  if(!item){item={approved:0,pending:0,unassigned:0,owners:new Set()};groups.set(key,item)}
  return item
 }
 for(const category of ['legal','tax','visa','cleaning','driver','tutor','fast_track','transfer','household','business','auto_rental'])group('service:'+category)
 const seen=new Set<string>()
 const areas=new Set<string>()
 for(const v of data.catalogVerticals)if(v.isActive)group('catalog:'+v.id)
 for(const key of ['housing:rent','housing:sale','fleet:car','fleet:yacht'])group(key)
 function add(key:string,row:Pick<CatalogOffering,'id'|'approvalStatus'|'ownerId'|'destinationId'> & {area?:string,partnerId?:string,title?:string,name?:string}){
  if(!row.id||row.destinationId!==data.destinationId||!['pending','approved'].includes(row.approvalStatus))return
  const source=key.startsWith('catalog:')?'catalogOfferings':key.startsWith('service:')?'serviceProviders':key.startsWith('fleet:')?'charters':'properties'
  if(isDemoDocument(source,row.id))return
  if(row.area)areas.add(row.area)
  if(area&&row.area!==area)return
  const id=JSON.stringify([key,row.id])
  if(seen.has(id))return
  seen.add(id)
  const g=group(key)
  if(row.approvalStatus==='pending'){g.pending++;return}
  if(row.partnerId){
   const a=partners.get(row.partnerId)
   const reason=!a?'unknown':a.status!=='approved'?'inactive':a.destinationId!==row.destinationId||a.userId!==row.ownerId?'mismatch':null
   if(reason){
    const list=review.get(key)??[]
    list.push({id:row.id,title:row.title||row.name||row.id,reason})
    review.set(key,list)
    return
   }
  }
  g.approved++
  if(row.ownerId?.trim())g.owners.add(row.ownerId)
  else g.unassigned++
 }
 for(const o of data.catalogOfferings)if(groups.has('catalog:'+o.verticalId))add('catalog:'+o.verticalId,o)
 for(const o of data.providers)add('service:'+o.category,o)
 for(const o of data.charters)add('fleet:'+o.category,o)
 for(const o of data.propertyComplexes){
  if(o.dealModes?.some(mode=>mode.startsWith('rent_')))add('housing:rent',o)
  if(o.dealModes?.some(mode=>mode.startsWith('buy_')))add('housing:sale',o)
 }
 const rows=Array.from(groups,([key,g])=>({...g,key,owners:g.owners.size}))
 return {review,areas:Array.from(areas).sort(),rows:rows.sort((a,b)=>a.owners-b.owners||a.approved-b.approved)}
}
