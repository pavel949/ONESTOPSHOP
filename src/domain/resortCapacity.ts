import villas from '../data/layantara.json'
type Rule={key:string,start:string,end:string,people:number,adults:number,children:number,source:string}
export type Fit='fits'|'review'|'exceeds'
const day=(d:string)=>/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
export function parseCapacity(csv:string):Rule[]{
 if(typeof csv!=='string'||csv.length>50000)throw Error()
 const result:Rule[]=[]
 for(const line of csv.split(/\r?\n/)){
  if(!line.trim())continue
  const fields=line.split(',').map(v=>v.trim())
  const [key,start,end,p,a,c,source]=fields
  const people=Number(p),adults=Number(a),children=Number(c)
  if(fields.length!==7||!source||!villas.some(v=>v.id===key||v.units.includes(key))||
     !day(start)||!day(end)||end<=start||![p,a,c].every(v=>/^\d{1,3}$/.test(v))||
     !adults||people>500||adults>people||children>people||adults+children<people||
     result.some(r=>r.key===key&&r.start<end&&r.end>start))throw Error()
  result.push({key,start,end,people,adults,children,source})
 }
 return result
}
// Take the strictest limits across every night, with narrower physical-unit restrictions.
export function partyFit(rules:Rule[],codes:string[],from:string,until:string,adults:number,children:number):Fit{
 if(!codes.length||new Set(codes).size!==codes.length||!Number.isInteger(adults)||adults<1||!Number.isInteger(children)||children<0||adults+children>500||!day(from)||!day(until)||until<=from)return 'exceeds'
 if(adults<codes.length)return 'exceeds'
 let maxPeople=0,maxAdults=0,maxChildren=0,unknown=false
 for(const code of codes){
  const category=villas.find(v=>v.units.includes(code))
  if(!category)return 'exceeds'
  const rows=rules.filter(r=>(r.key===category.id||r.key===code)&&r.start<until&&r.end>from).sort((a,b)=>a.start.localeCompare(b.start))
  let cursor=from,cap=500,a=500,c=500
  for(const r of rows){
   if(r.start>cursor)unknown=true
   if(r.end>cursor)cursor=r.end
   cap=Math.min(cap,r.people);a=Math.min(a,r.adults);c=Math.min(c,r.children)
  }
  if(cursor<until)unknown=true
  maxPeople+=cap;maxAdults+=Math.min(a,cap);maxChildren+=Math.min(c,cap-1)
 }
 // Per-villa assignment needs explicit confirmation for multiple units.
 if(adults>maxAdults||children>maxChildren||adults+children>maxPeople)return 'exceeds'
 return unknown||codes.length>1?'review':'fits'
}

export type Allocation={code:string;adults:number;children:number}
// Canonicalize in inventory order. Reject missing, duplicate, foreign or inconsistent entries.
export function allocationFor(codes:string[],party:unknown,adults:number,children:number):Allocation[]|null{
 if(!Array.isArray(party)||party.length!==codes.length||!codes.length||new Set(codes).size!==codes.length)return null
 const result:Allocation[]=[]
 for(const code of codes){
   const unit=party.find(row=>row?.code===code)
   if(!unit||!Number.isSafeInteger(unit.adults)||unit.adults<1||unit.adults>500||
      !Number.isSafeInteger(unit.children)||unit.children<0||unit.children>500)return null
   result.push({code,adults:unit.adults,children:unit.children})
   adults-=unit.adults
   children-=unit.children
 }
 return adults===0&&children===0?result:null
}
export function allocationFit(rules:Rule[],codes:string[],from:string,until:string,adults:number,children:number,party?:unknown):Fit{
 const fit=partyFit(rules,codes,from,until,adults,children)
 if(fit==='exceeds'||party==null)return fit
 const units=allocationFor(codes,party,adults,children)
 if(!units)return 'exceeds'
 const states=units.map(row=>partyFit(rules,[row.code],from,until,row.adults,row.children))
 return states.includes('exceeds')?'exceeds':states.includes('review')?'review':'fits'
}

export type CapacityDraft = Record<keyof Rule,string>

// Keep the editor, bulk import and API on the same format and validator.
export function editCapacity(csv:string,index:number,next:CapacityDraft|null){
 const rows=parseCapacity(csv).map(r=>[r.key,r.start,r.end,r.people,r.adults,r.children,r.source].join(','))
 if(!Number.isInteger(index)||index<0||index>rows.length||(!next&&index===rows.length))throw Error()
 if(next){
   const cells=[next.key,next.start,next.end,next.people,next.adults,next.children,next.source]
   if(cells.some(value=>/[,\r\n]/.test(value)))throw Error()
   rows[index]=cells.map(v=>v.trim()).join(',')
 }else rows.splice(index,1)
 const updated=rows.join('\n')
 parseCapacity(updated)
 return updated
}
