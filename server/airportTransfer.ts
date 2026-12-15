import type {TransferEstimate} from '../src/domain/airportTransfer'
// Customer price = supplier net + 50%, rounded up to a whole baht.
const gross=(net:number)=>Math.ceil(net*150/100)
const priced=(net:number,seats:number)=>{
 const base=gross(net)
 return {base,min:base+seats*gross(200),max:base+seats*gross(300)}
}
const routes=[
 [500,700],
 [600,800],
 [600,800],
 [600,800],
 [700,900],
 [600,null],
 [500,700],
 [500,700],
 [600,700],
 [300,300],
 [500,700],
 [1500,1900],
 [2000,2600],
] as const
export function transferQuote(zone:number,van:boolean,people:number,seats:number,time:string,returning:boolean){
 if(!Number.isInteger(zone)||!routes[zone]||!Number.isInteger(people)||people<1||people>(van?8:3)||!Number.isInteger(seats)||seats<0||seats>people||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return
 const night=returning&&(time>='22:00'||time<'06:00')
 const net=night?(van?4500:3000):routes[zone][van?1:0]
 if(net===null)return {night,price:null}
 return {night,price:priced(net,seats)}
}

// Only the price of this one journey leaves the server. No passenger identity is needed.
export function estimateTransfer(input:unknown,registry=process.env.TRANSFER_TARIFFS_JSON):TransferEstimate|undefined{
 if(!input || typeof input!=='object' || Array.isArray(input))return
 const {zone,van,people,seats,time,returning,date,bags}=input as Record<string,unknown>
 if(typeof zone!=='number'||typeof van!=='boolean'||typeof people!=='number'||typeof seats!=='number'||typeof time!=='string'||typeof returning!=='boolean')return
 if(date!==undefined&&date!==''&&!day(date))return
 if(bags!==undefined&&bags!=='16+'&&!(typeof bags==='number'&&Number.isInteger(bags)&&bags>=0&&bags<=15))return
 const quote=transferQuote(zone,van,people,seats,time,returning)
 if(!quote)return
 const {night}=quote
 if(bags==='16+')return {night,price:null,baggage:'review'}
 if(registry===undefined)return bags===undefined||bags===0?quote:{...quote,baggage:'unverified'}
 let row:Tariff|undefined
 try{
  row=readTariffs(registry).find(r=>r.zone===zone&&r.van===van&&day(date)&&date>=r.from&&date<=r.through)
 }catch{return {night,price:null}}
 if(!row)return {night,price:null}
 if(typeof bags==='number'&&row.maxBags!==null&&bags>row.maxBags)return {night,price:null,baggage:'review'}
 const net=night?row.nightNet:row.net
 return {night,price:net===null?null:priced(net,seats),...(bags&&row.maxBags===null?{baggage:'unverified'}:{})}
}

// Server-only. A configured register replaces the fallback table in full.
// Missing or disputed coverage never falls back to a different supplier's rate.
type Tariff={
 from:string; through:string; zone:number; van:boolean
 net:number|null; nightNet:number|null; maxBags:number|null
}
function day(value:unknown):value is string{
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return false
 const d=new Date(value)
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value
}
const validFare=(v:unknown)=>v===null||typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&Number.isSafeInteger(v*150)
export function readTariffs(raw:string):Tariff[]{
 const rows=JSON.parse(raw)
 if(!Array.isArray(rows))throw Error('Expected transfer tariff rows')
 const groups=new Map<string,Tariff[]>()
 for(const row of rows){
  if(!row||!day(row.from)||!day(row.through)||row.from>row.through||
    !Number.isInteger(row.zone)||!routes[row.zone]||typeof row.van!=='boolean'||
    !validFare(row.net)||!validFare(row.nightNet)||
    !(row.maxBags===null||Number.isSafeInteger(row.maxBags)&&row.maxBags>=0))throw Error('Invalid transfer tariff')
  const key=row.zone+':'+row.van
  const group=groups.get(key)??[]
  if(group.some(other=>other.from<=row.through&&other.through>=row.from))throw Error('Overlapping transfer tariffs')
  group.push(row)
  groups.set(key,group)
 }
 return rows
}
