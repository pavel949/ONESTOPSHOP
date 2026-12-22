import {FieldPath,type QueryDocumentSnapshot,type Firestore,type Transaction} from 'firebase-admin/firestore'
import type {BusinessReport} from './businessReport'
const clean=(v:unknown)=>typeof v==='string'?v.trim().slice(0,160):''
const valid=(v:string)=>/^[\w-]{1,160}$/.test(v)
// Only used by the verified owner's regional report. No contact details or message fields.
export async function ownerOrders(db:Firestore,tx:Transaction,report:BusinessReport){
 const region=report.destination
 const sources=['bookings','serviceTickets','directOrders','deals'] as const
 // Bound the entire projection, allowing a busy vertical to use unused capacity.
 const docs:QueryDocumentSnapshot[][]=[]
 let remaining=20000
 for(const s of sources){
  const query=db.collection(s).where('destinationId','==',region)
  .select('userId','buyerId','clientName','stayTitle','providerName','title','projectTitle','stayId','providerId','listingId','projectId',
    'verticalKey','category','source','status','durationUnit','durationMonths','termDays','directOrderId','createdAt','unitId')
  .orderBy(FieldPath.documentId())
  const rows:QueryDocumentSnapshot[]=[]
  for(;;){
   const size=Math.min(1000,remaining+1)
   const page=await tx.get((rows.length?query.startAfter(rows[rows.length-1]):query).limit(size))
   if(page.size>remaining)return null
   rows.push(...page.docs)
   remaining-=page.size
   if(page.size<size)break
  }
  docs.push(rows)
 }
 const posted=new Set(report.rows.map(r=>r.orderSource+':'+r.orderId))
 const assets=new Set<string>()
 for(const r of report.rows)if(r.assetSource&&r.assetId&&valid(r.assetSource)&&valid(r.assetId))assets.add(r.assetSource+'/'+r.assetId)
 const names=new Map<string,string>()
 const list=[...assets]
 for(let i=0;i<list.length;i+=150){
  const batch=await tx.getAll(...list.slice(i,i+150).map(path=>db.doc(path)),{fieldMask:['destinationId','verticalId','category','title','name']})
  for(const d of batch)if(d.exists&&d.get('destinationId')===region){
   const code=clean(d.get('verticalId'))||clean(d.get('category'))
   if(code)names.set(d.ref.path,code)
  }
 }
 const paths=new Map(report.rows.map(r=>[r.orderSource+':'+r.orderId,r.assetSource+'/'+r.assetId]))
 return docs.flatMap((snapshot,i)=>snapshot.flatMap(doc=>{
  const source=sources[i],r=doc.data(),key=source+':'+doc.id
  if(!posted.has(key)&&(source==='deals'||source==='directOrders'||r.directOrderId))return []
  const item=clean(r.stayId)||clean(r.providerId)||clean(r.listingId)||clean(r.projectId)
  const customer=clean(source==='directOrders'?r.buyerId:r.userId)
  const type=clean(r.verticalKey)
  const vertical=source==='deals'?'property_sale':
   type==='short_term_rental'||type==='long_term_rental'?type:item==='layantara-villa-resort'?
   (r.durationMonths>=28?'long_term_rental':'short_term_rental'):
   names.get(paths.get(key)??'')||clean(r.category)||type||
   (r.source==='properties'||r.source==='stays'?(r.termDays>=28?'long_term_rental':'short_term_rental'):clean(r.source))
  const created=r.createdAt?.toDate?.()
  return [{key,customer,name:customer?clean(r.clientName):'',item,vertical,
   title:clean(r.stayTitle)||clean(r.providerName)||clean(r.projectTitle)||clean(r.title),unit:clean(r.unitId),
   state:clean(r.status),date:created instanceof Date?created.toISOString().slice(0,10):''}]
 }))
}
