import {fingerprint, operation} from './intent'
import type {PurchaseInquiryParams} from '../types'

type Intent = PurchaseInquiryParams & {userId:string}

/** Client transient intent. Only hashes and opaque tokens reach session storage. */
export async function purchaseIntent(p: Intent){
  const key=await fingerprint(['property-purchase',p.userId,p.complex.destinationId,p.complex.id,
    p.complex.ownerId,p.unitId||'',p.unitName,p.phaseId||'',p.buildingId||'',p.dealMode,p.salePrice,p.notes?.trim()||''])
  const pending=operation(key)
  const inquiryId='pinq_'+await fingerprint([key,pending.id])
  return {inquiryId,dealId:'deal_'+inquiryId,complete:pending.complete}
}

type RecordData=Record<string,unknown>
export function samePurchase(p:Intent,id:string,inquiry?:RecordData,deal?:RecordData) {
  return !!inquiry && !!deal && inquiry.id===id && deal.id==='deal_'+id && deal.inquiryId===id &&
    inquiry.userId===p.userId && deal.userId===p.userId &&
    inquiry.destinationId===p.complex.destinationId && deal.destinationId===p.complex.destinationId &&
    inquiry.propertyOwnerId===p.complex.ownerId && deal.ownerId===p.complex.ownerId &&
    inquiry.propertyId===p.complex.id && deal.projectId===p.complex.id &&
    inquiry.customBudget===p.salePrice && deal.dealMode===p.dealMode &&
    (deal.unitId??'')===(p.unitId??'')
}
