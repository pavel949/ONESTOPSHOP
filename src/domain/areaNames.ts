// One dictionary for every Phuket district: the id is what filters, URLs and supplier
// records store; the names are what a guest reads; aliases are spellings we accept.
// Unknown values pass through untouched, so literal addresses are never rewritten.
type District = {id:string; ru:string; en:string; aliases:string[]}
const district=(id:string,ru:string,en=id,...aliases:string[]):District=>({id,ru,en,aliases})
export const districts:District[]=[
 district('Bangtao','Бангтао','Bang Tao','Банг Тао','บางเทา'),
 district('Cherngtalay','Чернгталай','Cherngtalay','Cherng Talay','Choeng Thale','Чернгтале','Ченгталай','Чонг Тале','เชิงทะเล'),
 district('Laguna','Лагуна','Laguna','Laguna Phuket'),
 district('Layan','Лаян','Layan','ลายัน'),
 district('Surin','Сурин','Surin','สุรินทร์'),
 district('Kamala','Камала','Kamala','กมลา'),
 district('Patong','Патонг','Patong','ป่าตอง'),
 district('Karon','Карон','Karon','กะรน'),
 district('Kata Noi','Ката Ной','Kata Noi','Ката Нои'),
 district('Kata','Ката','Kata','Kata Yai','Ката Яй','กะตะ'),
 district('Nai Harn','Най Харн','Nai Harn','Nai Han','Най Хан','ในหาน'),
 district('Rawai','Раваи','Rawai','Raway','Равай','ราไวย์'),
 district('Chalong','Чалонг','Chalong','ฉลอง'),
 district('Cape Panwa','Мыс Панва','Cape Panwa','Panwa','Панва'),
 district('Wichit','Вичит','Wichit','Vichit','Вишит'),
 district('Phuket Town','Пхукет-таун','Phuket Town','Phuket Old Town','Old Town','Старый город','Talat Yai','Талат Яй'),
 district('Rassada','Расада','Rassada','Ratsada'),
 district('Kathu','Кату','Kathu'),
 district('Koh Kaew','Ко-Кео','Koh Kaew','Ko Kaeo','Ko Kaew','Ко Кэу','Ко Кеу'),
 district('Pa Khlok','Паклок','Pa Khlok','Paklok','Па Клок'),
 district('Ao Po','Ао По'),
 district('Thap Lamu','Тап Ламу','Thap Lamu','Tap Lamu','Тап Лам'),
 district('Thalang','Таланг'),
 district('Thep Krasattri','Тепкрасаттри','Thep Krasattri','Thep Krasatti','Тхепкрасаттри'),
 district('Nai Yang','Найянг','Nai Yang','ในยาง'),
 district('Nai Thon','Найтон','Nai Thon','Най Тхон','Най Тон'),
 district('Mai Khao','Май Кхао','Mai Khao','Май Као'),
 district('Phuket Airport','Аэропорт Пхукета','Phuket Airport','Airport','HKT','Аэропорт HKT','Аэропорт'),
 district('Island-wide','Весь Пхукет','All Phuket','Phuket','Пхукет','All of Phuket'),
]
const bare=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'')
const names=(d:District)=>[d.id,d.en,d.ru,...d.aliases]
const byName=new Map(districts.flatMap(d=>names(d).map(name=>[bare(name),d] as const)))
// Free text (titles, search queries) is only rewritten for unambiguous names: "Кату" is also
// Kata in the accusative, and "airport" or "Phuket" are ordinary words.
const wholeValueOnly=new Set(['Kathu','Phuket Airport','Island-wide'])
const loose=(name:string)=>name.replace(/[\s_-]+/g,' ').replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/ /g,'[\\s_-]*')
const inText=districts.filter(d=>!wholeValueOnly.has(d.id))
 .flatMap(d=>[...new Set(names(d))].map(name=>({name,id:d.id})))
 .sort((a,b)=>b.name.length-a.name.length)
const textPattern=new RegExp('(^|[^\\p{L}\\p{N}])('+inText.map(x=>loose(x.name)).join('|')+')(?![\\p{L}\\p{N}])','giu')

export function canonicalArea(value:string){
 return (value??'').trim().replace(textPattern,(all,before,name)=>before+(byName.get(bare(name))?.id??name))
}
export function areaKey(value:string){
 return bare(byName.get(bare(value??''))?.id??canonicalArea(value))
}
/** Guest-facing district name. Pass the t() of useLanguage; combined values ("Bangtao / Layan") are named part by part. */
export function areaLabel(value:string|null|undefined,t:(ru:string,en:string)=>string):string{
 const text=(value??'').trim()
 const known=byName.get(bare(text))
 if(known)return t(known.ru,known.en)
 return text.includes(' / ')?text.split(' / ').map(part=>areaLabel(part,t)).join(' / '):text
}
/** Whether a partly typed name, in any known spelling, points to this district. */
export function areaStartsLike(value:string,query:string){
 const term=bare(query),known=byName.get(bare(value))
 return !!term&&(known?names(known):[value]).some(name=>bare(name).includes(term))
}
export function areaChoices(values:readonly string[],t?:(ru:string,en:string)=>string):[string,string][]{
 const choices=new Map<string,[string,string]>()
 for(const id of values){
   const key=areaKey(id)
   if(key&&!choices.has(key))choices.set(key,[id,t?areaLabel(id,t):canonicalArea(id)])
 }
 const list=[...choices.values()]
 // Named for a person to read, so in alphabetical order. Ids alone keep the order they came in.
 return t?list.sort((a,b)=>a[1].localeCompare(b[1],t('ru','en'))):list
}
// A supplier who covers the whole island must stay visible in every district.
const wholeIsland=/^(?:(?:весь[\s_-]*)?(?:пхукет|остров)|(?:all[\s_-]*)?phuket|phuket[\s_-]*island|island[\s_-]*wide|ภูเก็ต)$/iu
export const isWholeIsland=(value?:string)=>wholeIsland.test((value??'').trim())
/** "Bangtao / Airport" serves both places. */
export const areaParts=(value?:string)=>(value??'').split(/\s*[\/,;]\s*/).map(v=>v.trim()).filter(Boolean)
export function inDistricts(value:string|undefined,selected:readonly string[]){
 if(!selected.length)return true
 const parts=areaParts(value),keys=new Set(parts.map(areaKey))
 return parts.some(isWholeIsland)||selected.some(area=>keys.has(areaKey(area)))
}

/** A home also answers for the neighbouring districts named in searchAreas. */
export const homeInDistricts=(home:{area?:string;searchAreas?:readonly string[]},selected:readonly string[])=>
 !selected.length||[home.area,...(home.searchAreas??[])].some(area=>inDistricts(area,selected))

export const quickChip='inline-flex items-center justify-center min-h-11 max-w-full px-3 py-1.5 rounded-full border border-line bg-white text-sm font-semibold leading-snug text-brand hover:bg-mist hover:border-brand focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50'

export const phuketDistricts=['Bangtao','Cherngtalay','Kamala','Rawai','Kata','Karon','Patong','Surin','Layan','Laguna','Nai Harn','Chalong','Phuket Town','Kathu','Koh Kaew','Nai Yang','Mai Khao','Nai Thon','Cape Panwa','Thep Krasattri','Thalang']
export function rentalDistricts(dest:string,values:string[]){
 return areaChoices(dest==='phuket'?[...values,...phuketDistricts]:values).map(([id])=>id)
}
/** Where a partner works: the whole island first, then every district guests can search by. */
export function partnerDistricts(dest:string,values:string[]){
 return dest==='phuket'?['Island-wide',...rentalDistricts(dest,values)]:rentalDistricts(dest,values)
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
