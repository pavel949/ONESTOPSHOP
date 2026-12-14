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
