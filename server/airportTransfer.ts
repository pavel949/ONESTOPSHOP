const gross=(net:number)=>net*140/100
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
 const base=gross(net)
 return {night,price:{base,min:base+seats*gross(200),max:base+seats*gross(300)}}
}

// Only the price of this one journey leaves the server. No passenger identity is needed.
export function estimateTransfer(input:unknown){
 if(!input || typeof input!=='object' || Array.isArray(input))return
 const {zone,van,people,seats,time,returning}=input as Record<string,unknown>
 if(typeof zone!=='number'||typeof van!=='boolean'||typeof people!=='number'||typeof seats!=='number'||typeof time!=='string'||typeof returning!=='boolean')return
 return transferQuote(zone,van,people,seats,time,returning)
}
