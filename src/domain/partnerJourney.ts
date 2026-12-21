import type {PartnerAccount} from '../types'
import {partnerCapability,partnerKey} from './partnerQueue'

// Reapply from the latest unsuccessful submission only. Never copy review notes into a new application.
export function revisionFields(account:PartnerAccount,accounts:PartnerAccount[],districts:string[]){
  if(account.status!=='rejected'||accounts.some(a=>a.id!==account.id&&partnerKey(a)===partnerKey(account)&&
    (a.status!=='rejected'||(a.createdAtText||'')>(account.createdAtText||''))))return
  return {
    path:partnerCapability(account),
    companyName:account.companyName,contactName:account.contactName,email:account.email,phone:account.phone,
    destinationId:account.destinationId,calendarPreference:account.calendarPreference,
    districts:[...new Set(account.districtsServed.filter(d=>districts.includes(d)))].slice(0,15),
    count:account.unitOrServiceCount,summary:account.portfolioSummary.replace(/^(?:\[management_company\]\s*)+/i,'')
  }
}

type Candidate={key:string;ownerId?:string;partnerId?:string;createdAt?:unknown;approvalStatus?:string}
function time(source:object){
  const stamp='createdAt' in source?source.createdAt:null
  if(!stamp||typeof stamp!=='object'||!('toMillis' in stamp)||typeof stamp.toMillis!=='function')return
  const ms=stamp.toMillis()
  return Number.isSafeInteger(ms)&&ms>0?ms:undefined
}

// The caller supplies the destination/track filtered collection. Never infer an agreement from userId alone.
export function firstListing(account:PartnerAccount,rows:Candidate[]){
  const linked=rows.filter(r=>r.ownerId===account.userId&&r.partnerId===account.id)
  const started=time(account)
  const times=linked.map(time)
  const first=started&&times.length&&times.every(ms=>ms!==undefined)?Math.min(...times as number[]):undefined
  return {
    linked:linked.length,
    live:linked.filter(r=>r.approvalStatus==='approved').length,
    pending:linked.filter(r=>r.approvalStatus==='pending').length,
    unlinked:rows.filter(r=>r.ownerId===account.userId&&!r.partnerId).length,
    minutes:started&&first&&first>=started?Math.ceil((first-started)/60000):undefined,
  }
}

export function assignmentReview(account:PartnerAccount,candidates:Candidate[],picked:string[]){
  if(picked.length>100||picked.length!==new Set(picked).size)throw Error('invalid assignments')
  return picked.map(key=>{
    const row=candidates.find(c=>c.key===key)
    if(!row||row.partnerId||!row.ownerId)throw Error('stale listing')
    return {...row,ownerId:row.ownerId,transfer:row.ownerId!==account.userId}
  })
}

type Scope={ownerId?:string;destinationId:string;partnerId?:string}
export function samePublicationScope(a:Scope,b:Scope){
  return !!a.ownerId&&!!a.destinationId&&a.ownerId===b.ownerId&&a.destinationId===b.destinationId&&a.partnerId===b.partnerId
}
