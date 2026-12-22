// Known clock zones by destination id. A destination document may override its zone (`timeZone`); when staff save
// the editor the zone is registered here so that client and server read the same zone for that id.
const zones:Record<string,string>={phuket:'Asia/Bangkok',chiang_mai:'Asia/Bangkok',bangkok:'Asia/Bangkok',bali:'Asia/Makassar'};
const valid=(zone:string)=>{ try { new Intl.DateTimeFormat('en-US',{timeZone:zone}); return true; } catch { return false; } };
export const registerDestinationZones=(list:readonly {id:string;timeZone?:string}[])=>{
  for(const d of list) if(d.timeZone&&valid(d.timeZone)) zones[d.id]=d.timeZone;
};
export const destinationZone=(id?:string)=>id&&Object.hasOwn(zones,id)?zones[id]:'UTC';
export const destinationDay=(id?:string,now=new Date())=>
  new Intl.DateTimeFormat('sv-SE',{timeZone:destinationZone(id)}).format(now);
