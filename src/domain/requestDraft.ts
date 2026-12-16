// Only scheduling fields may cross reloads. Never store free text, recipients or quotes.
const prefix='oss:schedule:1:'
const rules={
 date:/^20\d\d-\d\d-\d\d$/,returnDate:/^20\d\d-\d\d-\d\d$/,
 start:/^([01]\d|2[0-3]):[0-5]\d$/,end:/^([01]\d|2[0-3]):[0-5]\d$/,
 adults:/^[1-9]\d?$/,children:/^\d{1,2}$/,direction:/^(in|out)$/,
 zone:/^\d{1,2}$/,van:/^[01]$/,back:/^[01]$/,domestic:/^[01]$/,round:/^[01]$/,seats:/^[0-8]$/,bags:/^(\d|1[0-6]|16\+)$/
}
export type Schedule=Partial<Record<keyof typeof rules,string>>
export function cleanSchedule(values:Schedule,today:string){
 const result:Schedule={}
 for(const key of Object.keys(rules) as (keyof Schedule)[]){
  const v=values[key]
  if((key==='date'||key==='returnDate')&&v&&!rules[key].test(v))return {}
  if(typeof v!=='string'||!rules[key].test(v))continue
  if(key==='date'||key==='returnDate'){
   const ms=Date.parse(v)
   if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==v||v<today)return {}
  }
  result[key]=v
 }
 if(result.returnDate&&result.date&&result.returnDate<result.date)return {}
 return result
}
export function forgetSchedule(id:string){
 try{sessionStorage.removeItem(prefix+id)}catch{}
}
export function clearSchedules(){
 try{Object.keys(sessionStorage).filter(k=>k.startsWith(prefix)).forEach(k=>sessionStorage.removeItem(k))}catch{}
}
export function storeSchedule(id:string,data:Schedule,today:string){
 const fields=cleanSchedule(data,today)
 if(!Object.keys(fields).length)return false
 try{sessionStorage.setItem(prefix+id,JSON.stringify({fields,expires:Date.now()+1800000}));return true}catch{return false}
}
export function readSchedule(id:string,today:string):Schedule|undefined{
 try{
  const item=JSON.parse(sessionStorage.getItem(prefix+id)||'null')
  if(!item)return
  const fields=cleanSchedule(item.fields,today)
  if(item.expires>Date.now()&&Object.keys(fields).length)return fields
 }catch{}
 forgetSchedule(id)
}
