import { useLanguage } from '../i18n'
import {FilterOptions} from './FilterOptions'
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
 return <>
 {(Object.keys(headings) as (keyof DiningChoice)[]).map(k=>{
  const choices=[...new Set([...venues.flatMap(v=>v[k]),...value[k]])]
  if(k==='budget')choices.sort((a,b)=>bands.indexOf(a)-bands.indexOf(b))
  return <FilterOptions key={k} title={headings[k]} items={choices.map(x=>[x,diningChipLabel(k,x,t)] as const)} values={value[k]} change={next=>change({...value,[k]:next})}/>
 })}
 </>
}
