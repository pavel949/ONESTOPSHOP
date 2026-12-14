export const kinds=['overview','plans','pricing','construction','media','legal','terms'] as const
export type SourceKind=typeof kinds[number]
export type Material={kind:SourceKind;url:string;title:string;version?:string}
export const fields=['website','salesKit','pricing','construction'] as const
export type DeveloperSources=Partial<Record<typeof fields[number],string>>&{
  watch?:boolean;facts?:ProjectFact[];checkedAt?:string;materials?:Material[];digest?:string
}
export type SourceReport={url:string;digest:string;items:number}
export type DeveloperPreview={reports?:SourceReport[];conflicts?:string[];truncated?:boolean;materials:Material[];description:string;checkedAt:string;digest:string;incomplete:string[]}

export function publicLink(value:unknown){
 if(typeof value!=='string'||value.length>1500)return ''
 try{
  const u=new URL(value.trim())
  if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||u.hostname.endsWith('.local')||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname))return ''
  for(const key of u.searchParams.keys())if(/token|password|signature|api.key|secret|auth/i.test(key))return ''
  return u.href
 }catch{return ''}
}

export function classify(title:string):SourceKind{
 if(/construction|progress|строител|ход работ|site update/i.test(title))return 'construction'
 if(/plan|layout|планир|генплан/i.test(title))return 'plans'
 if(/price|pricing|inventory|availab|прайс|цен[аы]/i.test(title))return 'pricing'
 if(/payment|fees|furnitur|houseware|installment|оплат|рассроч/i.test(title))return 'terms'
 if(/video|gallery|photo|tour|360|рендер|фото|видео/i.test(title))return 'media'
 if(/legal|permit|\bEIA\b|license|разрешен/i.test(title))return 'legal'
 return 'overview'
}

export function safeMaterials(data:unknown):Material[]{
 if(!Array.isArray(data))return []
 const seen=new Set<string>()
 return data.slice(0,100).filter(m=>{
  const key=publicLink(m?.url)
  if(!key||seen.has(key)||!kinds.includes(m.kind)||typeof m.title!=='string'||m.title.length>180||!m.title.trim())return false
  seen.add(key)
  return true
 })
}

export type ProjectFact={kind:SourceKind;page:number;url:string;quote:string;text:Record<'ru'|'en'|'de'|'fr'|'zh'|'th',string>}
export function reviewedFacts(value:unknown,source?:string):ProjectFact[]{
 if(!Array.isArray(value))return []
 const seen=new Set<string>()
 return value.slice(0,30).flatMap(f=>{
  const url=publicLink(source||f?.url)
  if(!url||!kinds.includes(f?.kind)||!Number.isInteger(f?.page)||f.page<1||f.page>1000||typeof f.quote!=='string'||!f.quote.trim()||f.quote.length>350)return []
  const key=url+'#'+f.page+'#'+f.quote.trim()
  if(seen.has(key))return []
  const text={} as ProjectFact['text']
  for(const lang of ['ru','en','de','fr','th','zh'] as const){
   const entry=f.text?.[lang]
   if(typeof entry!=='string'||!entry.trim()||entry.length>400)return []
   text[lang]=entry.trim()
  }
  seen.add(key)
  return [{kind:f.kind,page:f.page,url,quote:f.quote.trim(),text}]
 })
}

export function materialChange(row:Material,current:Material[],latest:Material[]){
 const previous=current.find(m=>m.url===row.url)
 const next=latest.find(m=>m.url===row.url)
 if(!next)return 'missing'
 if(!previous)return 'added'
 return previous.title!==next.title||previous.version!==next.version||previous.kind!==next.kind?'changed':'same'
}

export function completePreview(draft:DeveloperPreview){
 return !draft.incomplete.length&&!draft.conflicts?.length&&!draft.truncated
}
