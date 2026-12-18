import {routes,type TransferEstimate} from '../src/domain/airportTransfer'
import {guestFare,readTransferTerms,TRANSFER_TERMS_ID,type TransferTerms} from '../src/domain/transferTerms'
import type {Firestore} from 'firebase-admin/firestore'

// Prices, the markup and the supplier are operator data in commercialTerms (see transferTerms.ts).
// Without valid terms every quote is "price on request"; no built-in fare is ever used.
const priced=(terms:TransferTerms,net:number,seats:number)=>{
 if(seats>0&&!terms.childSeatNet)return null
 const base=guestFare(terms,net)
 const seat=terms.childSeatNet
 return {base,min:base+(seat?seats*guestFare(terms,seat.min):0),max:base+(seat?seats*guestFare(terms,seat.max):0)}
}

export function transferQuote(terms:TransferTerms|undefined,zone:number,van:boolean,people:number,seats:number,time:string,returning:boolean){
 if(!Number.isInteger(zone)||!routes[zone]||!Number.isInteger(people)||people<1||people>(van?8:3)||!Number.isInteger(seats)||seats<0||seats>people||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return
 const night=returning&&(time>='22:00'||time<'06:00')
 if(!terms)return {night,price:null}
 const net=night?terms.nightNet[van?'van':'sedan']:terms.zones[zone][van?'van':'sedan']
 return {night,price:net===null?null:priced(terms,net,seats)}
}

// Only the price of this one journey leaves the server. No passenger identity or net is disclosed.
export function estimateTransfer(input:unknown,terms?:TransferTerms):TransferEstimate|undefined{
 if(!input || typeof input!=='object' || Array.isArray(input))return
 const {zone,van,people,seats,time,returning,date,bags}=input as Record<string,unknown>
 if(typeof zone!=='number'||typeof van!=='boolean'||typeof people!=='number'||typeof seats!=='number'||typeof time!=='string'||typeof returning!=='boolean')return
 if(date!==undefined&&date!==''&&!day(date))return
 if(bags!==undefined&&bags!=='16+'&&!(typeof bags==='number'&&Number.isInteger(bags)&&bags>=0&&bags<=15))return
 const quote=transferQuote(terms,zone,van,people,seats,time,returning)
 if(!quote)return
 const {night}=quote
 if(bags==='16+')return {night,price:null,baggage:'review'}
 if(!terms||!terms.tariffs.length)return bags===undefined||bags===0||!quote.price?quote:{...quote,baggage:'unverified'}
 // A dated register replaces the zone table in full. Missing coverage never falls back to it.
 const row=terms.tariffs.find(r=>r.zone===zone&&r.van===van&&day(date)&&date>=r.from&&date<=r.through)
 if(!row)return {night,price:null}
 if(typeof bags==='number'&&row.maxBags!==null&&bags>row.maxBags)return {night,price:null,baggage:'review'}
 const net=night?row.nightNet:row.net
 const price=net===null?null:priced(terms,net,seats)
 return {night,price,...(price&&bags&&row.maxBags===null?{baggage:'unverified' as const}:{})}
}

function day(value:unknown):value is string{
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return false
 const d=new Date(value)
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value
}

// Server-side read of the staff-maintained terms, cached briefly. Invalid or missing data quotes on request.
let cached:{at:number;terms?:TransferTerms}|undefined
export async function loadTransferTerms(db:Firestore|null,now=Date.now()):Promise<TransferTerms|undefined>{
 if(cached&&now-cached.at<60000)return cached.terms
 let terms:TransferTerms|undefined
 try{
  const snap=db?await db.collection('commercialTerms').doc(TRANSFER_TERMS_ID).get():undefined
  terms=snap?.exists?readTransferTerms(snap.get('terms')):undefined
 }catch(error){
  console.warn('Transfer terms unavailable:',(error as Error).message)
  terms=undefined
 }
 cached={at:now,terms}
 return terms
}
export function forgetTransferTerms(){cached=undefined}
