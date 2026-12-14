export type VehicleTerms={lateHourThb?:number;lateGraceMinutes?:number;seats?:number;gear?:'auto'|'manual';insurance?:string;deposit?:string;excess?:string;mileage?:string;driver?:string;delivery?:string;engine?:string;fuel?:string;cancel?:string}
export function vehicleKey(root:string,source:string,id:string){
 return ['cars','bikes'].includes(root)?source+'_'+id:''
}
export function vehicleMatches(key:string,terms:VehicleTerms|undefined,capacity:number|undefined,seats:string,gear:string){
 if(seats==='all'&&gear==='all')return true
 if(!key||gear!=='all'&&terms?.gear!==gear)return false
 const n=capacity||terms?.seats||0
 return seats==='all'||(Number.isInteger(n)&&n>0&&(seats==='up_to_5'?n<=5:n>=6))
}
export function validTerms(v:VehicleTerms){
 return (v.lateHourThb===undefined||Number.isSafeInteger(v.lateHourThb)&&v.lateHourThb>=0&&v.lateHourThb<=1000000)&&
 (v.lateGraceMinutes===undefined||v.lateHourThb!==undefined&&Number.isSafeInteger(v.lateGraceMinutes)&&v.lateGraceMinutes>=0&&v.lateGraceMinutes<=1439)&&
 (!v.gear||v.gear==='auto'||v.gear==='manual')&&(v.seats===undefined||Number.isInteger(v.seats)&&v.seats>0&&v.seats<=99)&&
 Object.values(v).every(x=>typeof x==='number'||typeof x==='string'&&x.length<=220)
}

// Non-binding supplier estimate only. The order stays in the quote workflow
// because inventory turnover and other charges still require confirmation.
export function lateReturnEstimate(terms:VehicleTerms|undefined,pickup:string,dropoff:string) {
 const clock=/^([01]\d|2[0-3]):[0-5]\d$/
 if(!terms || !validTerms(terms) || terms.lateHourThb===undefined ||
    !clock.test(pickup)||!clock.test(dropoff)||dropoff<=pickup)return null
 const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3))
 const lateMinutes=minutes(dropoff)-minutes(pickup)
 const hours=Math.ceil(Math.max(0,lateMinutes-(terms.lateGraceMinutes??0))/60)
 return {lateMinutes,hours,feeThb:hours*terms.lateHourThb}
}
