// One gazetteer for every Phuket district and pier. Stored values stay as suppliers typed them;
// filters, chips and searches compare through areaKey(), so a district never appears twice.
// Order matters: a longer name ("Kata Noi", "Phuket Old Town") comes before the name it contains.
const gazetteer:[name:string,aliases:string][]=[
 ['Bangtao','bang[\\s_-]*tao|банг[\\s_-]*тао|บางเทา'],
 ['Cherngtalay','ch(?:er|oe)ng[\\s_-]*t(?:h)?al(?:ay|ey|e)|че(?:н|рн)г?[\\s_-]*тал(?:ай|ей|эй|е)|เชิงทะเล'],
 ['Kamala','kamala|камала|กมลา'],
 ['Rawai','rawai|raway|рава[йи]|ราไวย์'],
 ['Kata Noi','kata[\\s_-]*noi|ката[\\s_-]*но[йи]'],
 ['Kata','kata(?:[\\s_-]*yai)?|ката(?:[\\s_-]*яй)?|กะตะ'],
 ['Karon','karon|карон|กะรน'],
 ['Patong','patong|патонг|ป่าตอง'],
 ['Surin','surin|сурин|สุรินทร์'],
 ['Layan','layan|лаян|ลายัน'],
 ['Laguna','laguna(?:[\\s_-]*phuket)?|лагуна(?:[\\s_-]*пхукет)?'],
 ['Nai Harn','nai[\\s_-]*harn?|най[\\s_-]*харн?|ในหาน'],
 ['Chalong','chalong(?:[\\s_-]*bay)?|чалонг|ฉลอง'],
 ['Phuket Town','phuket[\\s_-]*(?:old[\\s_-]*)?town|old[\\s_-]*town|пхукет[\\s_-]*таун|старый[\\s_-]*город|เมืองภูเก็ต'],
 ['Kathu','kathu|кату|กะทู้'],
 ['Koh Kaew','koh?[\\s_-]*kae[wo]|ко[\\s_-]*кео|เกาะแก้ว'],
 ['Nai Yang','nai[\\s_-]*yang|най[\\s_-]*янг|ในยาง'],
 ['Mai Khao','mai[\\s_-]*khao|май[\\s_-]*(?:кх?|х)ао|ไม้ขาว'],
 ['Nai Thon','nai[\\s_-]*thon|най[\\s_-]*т[хо]?он|ในทอน'],
 ['Cape Panwa','(?:cape[\\s_-]*)?panwa|(?:мыс[\\s_-]*)?панва|พันวา'],
 ['Thep Krasattri','thep[\\s_-]*krasatt?ri|т(?:е|хе)п[\\s_-]*крас[ао]тт?ри|เทพกระษัตรี'],
 ['Thalang','thalang|таланг|ถลาง'],
 ['Ao Po','ao[\\s_-]*po(?:[\\s_-]*grand[\\s_-]*marina)?|ао[\\s_-]*по'],
 ['Pa Khlok','pa[\\s_-]*khlok|paklok|паклок|ป่าคลอก'],
 ['Rassada','rass?ada|расс?ада|รัษฎา'],
 ['Wichit','[wv]ichit|ви[чш]ит|วิชิต'],
 ['Phuket Airport','(?:phuket[\\s_-]*(?:international[\\s_-]*)?|hkt[\\s_-]*)airport|аэропорт[\\s_-]*(?:hkt|пхукета?)'],
]
const districts:[RegExp,string][]=gazetteer.map(([name,aliases])=>
 [new RegExp('(^|[^\\p{L}\\p{N}])(?:'+aliases+')(?![\\p{L}\\p{N}])','giu'),name])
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
