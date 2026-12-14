export type VehicleTerms={seats?:number;gear?:'auto'|'manual';insurance?:string;deposit?:string;excess?:string;mileage?:string;driver?:string;delivery?:string;engine?:string;fuel?:string;cancel?:string}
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
 return (!v.gear||v.gear==='auto'||v.gear==='manual')&&(v.seats===undefined||Number.isInteger(v.seats)&&v.seats>0&&v.seats<=99)&&
 Object.values(v).every(x=>typeof x==='number'||typeof x==='string'&&x.length<=220)
}
