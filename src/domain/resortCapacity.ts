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
