import type {CatalogOffering,CharterListing,ServiceProvider} from '../types'
import type {VehicleTerms} from './vehicleTerms'

export type VehicleSource=CharterListing|CatalogOffering|ServiceProvider
export type TermRegistry=Record<string,VehicleTerms>
// Keep the operational record and booking history in the source collection.
// Only join identical resource ids with the same supplier and destination.
export function vehicleInventory(inputs:{listing:VehicleSource;key:string;kind:string}[],terms:TermRegistry){
 const byResource=new Map<string,{source:string;kind:string;listing:VehicleSource;legacy:string[]}>()
 const shown=new Set<VehicleSource>()
 for(const {listing,key,kind} of inputs){
  if(!key){shown.add(listing);continue}
  if(listing.approvalStatus!=='approved')continue
  const resource=listing.ownerId?JSON.stringify([listing.destinationId,listing.ownerId,kind,listing.id]):key
  const current=byResource.get(resource)
  if(current){
   if(!current.legacy.includes(key))current.legacy.push(key)
   continue
  }
  byResource.set(resource,{source:key,kind,listing,legacy:[key]})
  shown.add(listing)
 }
 const bindings:Record<string,{id:string;legacy:string[]}>={}
 const resolved:TermRegistry={}
 for(const {source,kind,listing,legacy} of byResource.values()){
  const id=listing.ownerId?'unit_'+encodeURIComponent(JSON.stringify([listing.ownerId,listing.id,kind])):source
  bindings[source]={id,legacy}
  const data=resolveTerms(terms,id,legacy)
  if(data)resolved[source]=data
 }
 return {bindings,terms:resolved,visible:(row:VehicleSource)=>shown.has(row)}
}
export function resolveTerms(terms:TermRegistry,id:string,legacy:string[]){
 return terms[id]??legacy.map(k=>terms[k]).find(Boolean)
}
// Lazy migration on the first admin edit. A conflicting legacy record remains
// intact for review and never silently overwrites the selected terms.
export function saveTerms(terms:TermRegistry,id:string,legacy:string[],base:string,next:VehicleTerms){
 if(JSON.stringify(resolveTerms(terms,id,legacy)||{})!==base)throw Error('Vehicle terms changed')
 const result={...terms,[id]:next}
 for(const k of legacy)if(k!==id&&JSON.stringify(terms[k])===base)delete result[k]
 return result
}

// Migrate only unambiguous, currently inventoried records. Unpublished offers,
// unknown keys and differing source terms remain available for manual review.
export function migrateTerms(terms:TermRegistry,bindings:Record<string,{id:string;legacy:string[]}>){
 const next={...terms}
 const conflicts:string[]=[]
 let moved=0
 const comparable=(v:VehicleTerms)=>JSON.stringify(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)))
 for(const {id,legacy} of Object.values(bindings)){
   const keys=legacy.filter(k=>k!==id&&Object.hasOwn(terms,k))
   if(!keys.length)continue
   const value=terms[id]??terms[keys[0]]
   if(keys.some(k=>comparable(terms[k])!==comparable(value))){conflicts.push(...keys);continue}
   next[id]=value
   for(const k of keys)delete next[k]
   moved++
 }
 return {terms:next,moved,conflicts}
}
