const zones:Record<string,string>={phuket:'Asia/Bangkok',chiang_mai:'Asia/Bangkok',bangkok:'Asia/Bangkok',bali:'Asia/Makassar'};
export const destinationZone=(id?:string)=>id&&Object.hasOwn(zones,id)?zones[id]:'UTC';
export const destinationDay=(id?:string,now=new Date())=>
  new Intl.DateTimeFormat('sv-SE',{timeZone:destinationZone(id)}).format(now);
