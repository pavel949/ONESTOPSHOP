import {canonicalArea,inDistricts} from './areaNames'
import type {EvidenceProblem,EvidenceScope} from './supplyEvidence'
import {catalogTrack,charterTrack} from './partnerScope'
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
export type CoverageIssue='owner'|'title'|'image'|'amount'|'onRequest'|'capacity'|'assignment'
type SupplyRecord=Pick<CatalogOffering,'id'|'approvalStatus'|'ownerId'|'destinationId'> & {
 updatedAt?: EvidenceScope['listingUpdatedAt'];area?:string;partnerId?:string;title?:string;name?:string;image?:string;galleryImages?:string[]
 pricePerDay?:number;priceAmount?:number;capacity?:number;dealModes?:PropertyComplex['dealModes']
 handoverConfirmed?:boolean;newDevelopmentSpecs?:PropertyComplex['newDevelopmentSpecs']
 unitSummaries?:PropertyComplex['unitSummaries'];minSalePrice?:number;minPricePerNight?:number;minPricePerMonth?:number
}
function issues(key:string,row:SupplyRecord){
 const problems:CoverageIssue[]=[]
 if(!row.ownerId?.trim())problems.push('owner')
 if(!(row.title||row.name)?.trim())problems.push('title')
 if(!row.image?.trim()&&!row.galleryImages?.some(s=>s?.trim()))problems.push('image')
 if(key.startsWith('fleet:')&&!(Number.isSafeInteger(row.capacity)&&Number(row.capacity)>0))problems.push('capacity')
 if(key==='housing:sale'&&row.dealModes?.includes('buy_assignment')&&
   (row.handoverConfirmed||!['presale','foundation','structure','finishing'].includes(row.newDevelopmentSpecs?.constructionStage||'')))problems.push('assignment')
 // A missing price is a request for a manual quote. A negative or malformed amount requires correction.
 const sale=key==='housing:sale'
 const prices=key.startsWith('housing:')?
  row.unitSummaries?.length?row.unitSummaries.filter(u=>u.availableCount>0).flatMap(u=>sale?[u.salePrice]:[u.pricePerNight,u.pricePerMonth]):
  sale?[row.minSalePrice]:[row.minPricePerNight,row.minPricePerMonth]
  :[key.startsWith('fleet:')?row.pricePerDay:row.priceAmount]
 if(prices.some(n=>n!=null&&(!Number.isFinite(n)||n<0)))problems.push('amount')
 else if(!prices.some(n=>n!=null&&n>0))problems.push('onRequest')
 return problems
}
export type AuditedListing = {
 scope:EvidenceScope
 key:string
 title:string
 approvalStatus:'approved'|'pending'
 problems:CoverageIssue[]
 link?:'unknown'|'inactive'|'mismatch'
}
// Triage only. A known price never proves live inventory or authorizes publication.
export function offerReviewAction(row:AuditedListing,evidence:EvidenceProblem[]){
 if(row.link||evidence.length||row.problems.some(issue=>issue!=='onRequest'))return 'draft'
 return row.problems.includes('onRequest')?'request':'verify_instant'
}

export function supplyAudit(data:SupplyInput,area=''){
 const listings:AuditedListing[]=[]
 const tracks=new Map(data.catalogVerticals.map(v=>[v.id,catalogTrack(v.group)]))

 const quality=new Map<string,{id:string;title:string;source:string;problems:CoverageIssue[]}[]>()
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
 function add(key:string,row:SupplyRecord){
  if(!row.id||row.destinationId!==data.destinationId||!['pending','approved'].includes(row.approvalStatus))return
  const source=key.startsWith('catalog:')?'catalogOfferings':key.startsWith('service:')?'serviceProviders':key.startsWith('fleet:')?'charters':'properties'
  if(isDemoDocument(source,row.id))return
  if(row.area)areas.add(canonicalArea(row.area))
  if(area&&!inDistricts(row.area,[area]))return
  const id=JSON.stringify([key,row.id])
  if(seen.has(id))return
  seen.add(id)
  const g=group(key)
  const title=row.title||row.name||row.id
  const mode=key==='housing:rent'?'rent':key==='housing:sale'?'sale':'offer'
  const scope:EvidenceScope={source,mode,listingId:row.id,destinationId:row.destinationId,
   ownerId:row.ownerId||'',partnerId:row.partnerId||'',listingUpdatedAt:row.updatedAt}
  const problems=issues(key,row)
  const listing:AuditedListing={scope,key,title,problems,approvalStatus:row.approvalStatus==='pending'?'pending':'approved'}
  listings.push(listing)
  if(row.partnerId){
   const a=partners.get(row.partnerId)
   const track=source==='catalogOfferings'?tracks.get(key.slice(8)):source==='charters'?charterTrack(key.slice(6)):
    source==='properties'?'property_owner':'service_provider'
   const reason=!a?'unknown':a.status!=='approved'?'inactive':
    !track||a.track!==track||a.destinationId!==row.destinationId||a.userId!==row.ownerId?'mismatch':null
   if(reason){
    listing.link=reason
    const list=review.get(key)??[]
    list.push({id:row.id,title,reason})
    review.set(key,list)
   }
  }
  if(row.approvalStatus==='pending'){g.pending++;return}

  if(problems.length){
    const list=quality.get(key)??[]
    list.push({id:row.id,title:row.title||row.name||row.id,source,problems})
    quality.set(key,list)
  }
  if(listing.link)return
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
 return {listings,review,quality,areas:Array.from(areas).sort(),rows:rows.sort((a,b)=>a.owners-b.owners||a.approved-b.approved)}
}
