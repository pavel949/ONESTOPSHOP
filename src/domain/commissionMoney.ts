// New USD commissions settle once in cents. Unmarked direct orders keep the
// rounding in their immutable original contract, including price amendments.
export type CommissionPrecision='usd-cent-v1'
export const CENT_PRECISION:CommissionPrecision='usd-cent-v1'

export function commissionUsd(amount:number,ratePct:number,precision?:CommissionPrecision){
 if(precision===undefined)return Math.round(amount*(ratePct/100))
 const cents=Math.round(amount*100)
 if(precision!==CENT_PRECISION||!Number.isSafeInteger(cents)||amount<0||
    !Number.isFinite(ratePct)||ratePct<0||ratePct>50)return NaN
 const bps=Math.round(Number(ratePct.toFixed(2))*100)
 return Number((BigInt(cents)*BigInt(bps)+5000n)/10000n)/100
}

export function splitUsd(amount:number,ratePct:number){
 const platformCommission=commissionUsd(amount,ratePct,CENT_PRECISION)
 const providerPayout=(Math.round(amount*100)-Math.round(platformCommission*100))/100
 return {platformCommission,providerPayout}
}
