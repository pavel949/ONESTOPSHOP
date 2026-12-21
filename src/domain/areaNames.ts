// Only known district aliases are normalized. Keep original IDs for stored
// filters, supplier records, literal addresses and external place lookups.
const districts: [RegExp,string][]=[
 [/(^|[^\p{L}\p{N}])(?:bang[\s_-]*tao|банг[\s_-]*тао|บางเทา)(?![\p{L}\p{N}])/giu,'Bangtao'],
 [/(^|[^\p{L}\p{N}])(?:kamala|камала|กมลา)(?![\p{L}\p{N}])/giu,'Kamala'],
 [/(^|[^\p{L}\p{N}])(?:rawai|raway|рава[йи]|ราไวย์)(?![\p{L}\p{N}])/giu,'Rawai'],
]
export function canonicalArea(value:string){
 let text=(value??'').trim()
 for(const [pattern,name] of districts)text=text.replace(pattern,'$1'+name)
 return text
}
export function areaKey(value:string){
 return canonicalArea(value).toLowerCase().replace(/[\s_-]/g,'')
}
export function areaChoices(values:readonly string[]):[string,string][]{
 const choices=new Map<string,[string,string]>()
 for(const id of values){
   const key=areaKey(id)
   if(key&&!choices.has(key))choices.set(key,[id,canonicalArea(id)])
 }
 return [...choices.values()]
}
export const quickChip='inline-flex items-center justify-center min-h-11 max-w-full px-3 py-1.5 rounded-full border border-line bg-white text-sm font-semibold leading-snug text-brand hover:bg-mist hover:border-brand focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50'

export const phuketDistricts=['Bangtao','Cherngtalay','Kamala','Rawai','Kata','Karon','Patong','Surin','Layan','Laguna','Nai Harn','Chalong','Phuket Town','Kathu','Koh Kaew','Nai Yang','Mai Khao','Nai Thon','Cape Panwa','Thalang']
export function rentalDistricts(dest:string,values:string[]){
 return areaChoices(dest==='phuket'?[...values,...phuketDistricts]:values).map(([id])=>id)
}
export function decodeDistricts(value:string|null){
 if(!value||value.length>4096)return []
 try{
  const list=JSON.parse(value)
  if(!Array.isArray(list))return []
  return areaChoices(list.filter((v):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=100).slice(0,50)).map(([id])=>id)
 }catch{return []}
}

// Suggest a single edit or transposition. Never change a submitted query silently.
export function nearName(a:string,b:string){
 if(a.length<4||Math.abs(a.length-b.length)>1||a===b)return false
 let i=0
 while(a[i]===b[i])i++
 if(a.length===b.length)return a.slice(i+1)===b.slice(i+1)||
 (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
 return a.length>b.length?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1)
}
