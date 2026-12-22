import villas from '../data/layantara.json'
import {allocationFor,type Allocation,type Fit} from './resortCapacity'

export type VillaOption={code:string;total:number|null;fit?:Fit}
type Draft={
  from:string;until:string;adults:number;children:number;beds:number
  selected:VillaOption[];allocation:Allocation[]|null;created:number
}
const key='layantara:sign-in:v1'
const iso=(value:unknown):value is string=>typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value

// Session drafts contain only display parameters. A new server response must match
// before showing a selected price. Never persist names, contact data or credentials.
export function readDraft(raw:string,today:string,now=Date.now()):Draft|null {
 try{
  if(raw.length>12000)return null
  const {from,until,adults,children,beds,selected,allocation,created}=JSON.parse(raw)
  if(!iso(from)||!iso(until)||from<today||until<=from||
     !Number.isSafeInteger(created)||created>now||now-created>=15*60000||
     !Number.isInteger(adults)||adults<1||!Number.isInteger(children)||children<0||adults+children>500||
     ![0,2,3].includes(beds)||!Array.isArray(selected)||!selected.length||selected.length>39)return null
  const codes=selected.map(s=>s.code)
  if(new Set(codes).size!==codes.length||selected.some(s=>
     !villas.some(v=>(!beds||v.bedrooms===beds)&&v.units.includes(s.code))||
     (s.total!==null&&(!Number.isSafeInteger(s.total)||s.total<=0))||
     ![undefined,'fits','review','exceeds'].includes(s.fit)))return null
  const split=codes.length>1?allocationFor(codes,allocation,adults,children):null
  if(codes.length>1&&!split)return null
  return {from,until,adults,children,beds,created,allocation:split,
    selected:selected.map(({code,total,fit})=>({code,total,fit}))}
 }catch{return null}
}
export function saveDraft(draft:Draft) {
 try{
  const clean=readDraft(JSON.stringify(draft),draft.from,draft.created)
  if(clean)sessionStorage.setItem(key,JSON.stringify(clean))
  else clearDraft()
 }catch{/* If storage is unavailable, retain the mounted form. */}
}
export function loadDraft(today:string) {
 try{
  const value=readDraft(sessionStorage.getItem(key)??'',today)
  if(!value)clearDraft()
  return value
 }catch{return null}
}
export function clearDraft(){try{sessionStorage.removeItem(key)}catch{}}
