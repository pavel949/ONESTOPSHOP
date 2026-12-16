import type {PartnerAccount} from '../types'
export const segments={owner:'Собственники',management:'Управляющие компании',provider:'Поставщики'}
export function segment(a:PartnerAccount){
 return a.track!=='property_owner'?'provider':a.portfolioSummary?.startsWith('[management_company]')?'management':'owner'
}
export function candidates(rows:PartnerAccount[]){
 const groups=new Map<string,PartnerAccount[]>()
 for(const a of rows){
   if(a.status!=='pending')continue
   const key=JSON.stringify([a.destinationId,a.userId,segment(a),a.companyName.trim().replace(/\s+/g,' ').toLowerCase()])
   const group=groups.get(key)??[]
   group.push(a)
   groups.set(key,group)
 }
 return [...groups].map(([key,group])=>({
   key, row:group.sort((a,b)=>(b.createdAtText||'').localeCompare(a.createdAtText||'')||a.id.localeCompare(b.id))[0],
   areas:[...new Set(group.flatMap(r=>r.districtsServed))],count:group.length
 }))
}
export async function partnerDealId(key:string){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('partner-queue:'+key))
 return 'manual_'+Array.from(new Uint8Array(digest).slice(0,10),b=>b.toString(16).padStart(2,'0')).join('')
}

// Deal IDs survive repeat submissions. Never associate another company simply
// because it shares a representative, email or phone number.
export function checkPartnerLink(a:PartnerAccount,d:{contactId?:string;destinationId:string;userId:string}){
 if(d.contactId!=='u_'+a.userId||d.userId!==a.userId||d.destinationId!==a.destinationId)
   throw Error('Partner deal link mismatch')
}
export function partnerIdentity(rows:PartnerAccount[],region:string){
 const byUser=new Map<string,PartnerAccount>()
 for(const a of rows){
   if(a.destinationId!==region||!a.userId||!['approved','pending'].includes(a.status))continue
   const prior=byUser.get(a.userId)
   if(!prior||(a.status==='approved'&&prior.status!=='approved')||
      (a.status===prior.status&&(a.createdAtText||'')>(prior.createdAtText||'')))byUser.set(a.userId,a)
 }
 return byUser
}
