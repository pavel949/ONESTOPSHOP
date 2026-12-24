import { useLanguage } from '../i18n'
import {bands,type DiningChoice,type Venue} from '../domain/diningDiscovery'
const names:Record<string,string>={
 Thai:'Тайская',Italian:'Итальянская',Mediterranean:'Средиземноморская',International:'Международная',Fusion:'Фьюжн',Seafood:'Морепродукты',
 Bangtao:'Бангтао',Laguna:'Лагуна','Choeng Thale':'Чернгталай',
 Breakfast:'Завтрак',Brunch:'Бранч',Dinner:'Ужин',Lunch:'Обед',Sunset:'На закате',Beachfront:'У моря',
 'Pizza night':'Вечер пиццы','Date night':'Свидание','Special occasion':'Особый случай'
}
export function diningChipLabel(group:keyof DiningChoice,id:string,t:(ru:string,en:string)=>string){
 if(group==='budget'){
  const prices:Record<string,string>={low:t('До 500 ฿','Up to ฿500'),mid:'501–1 000 ฿',high:'1 001–2 000 ฿',premium:t('Свыше 2 000 ฿','Over ฿2,000'),ask:t('Цена по запросу','Price on request')}
  return prices[id]||id
 }
 return t(names[id]||id,id)
}
export function DiningFacets({venues,value,change}:{venues:Venue[],value:DiningChoice,change:(next:DiningChoice)=>void}){
 const {t}=useLanguage()
 const headings={occasion:t('Повод и атмосфера','Occasion and setting'),cuisine:t('Кухни','Cuisines'),place:t('Где поесть','Location'),budget:t('Бюджет на человека','Budget per person')}
 const prices:Record<string,string>={low:t('До 500 ฿','Up to ฿500'),mid:'501–1 000 ฿',high:'1 001–2 000 ฿',premium:t('Свыше 2 000 ฿','Over ฿2,000'),ask:t('Цена по запросу','Price on request')}
 return <div className="space-y-4 text-sm">
 <p className="text-muted">{t('В каждом разделе можно выбрать несколько вариантов.','Select as many options as you like in each group.')}</p>
 {(Object.keys(headings) as (keyof DiningChoice)[]).map(k=>{
  const choices=[...new Set([...venues.flatMap(v=>v[k]),...value[k]])]
  if(k==='budget')choices.sort((a,b)=>bands.indexOf(a)-bands.indexOf(b))
  if(!choices.length)return null
  return <fieldset key={k}><legend className="mb-2 font-semibold">{headings[k]}</legend>
   <div className="flex flex-wrap gap-2">{choices.map(x=>{
    const checked=value[k].includes(x)
    return <button type="button" key={x} aria-pressed={checked}
     className="min-h-11 px-3 rounded-ctl border border-line text-ink hover:border-brand aria-pressed:bg-brand aria-pressed:text-white"
     onClick={()=>change({...value,[k]:checked?value[k].filter(y=>x!==y):[...value[k],x]})}>
     {checked?'✓ ':''}{k==='budget'?prices[x]||x:t(names[x]||x,x)}
    </button>
   })}</div>
   {k==='budget'&&choices.includes('ask')&&<p className="mt-2 text-xs text-muted">{t('Если цена не указана, напишите свой бюджет в заявке. Консьерж уточнит меню и стоимость.','For unpriced venues, include your budget in the request. Our concierge will check the menu and price.')}</p>}
  </fieldset>
 })}
 </div>
}
