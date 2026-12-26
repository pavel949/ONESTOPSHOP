import {flowerFacets,occasions,selectFlowers} from '../domain/flowerSelection'
import type {BangCard} from '../data/bangTypes'
import {useLanguage} from '../i18n'
import {FilterOptions} from './FilterOptions'

export const defaultFlowers={type:'',order:'',facets:[] as string[]}

/** What a guest can ask of a bouquet. Only what the examples have is offered. */
export function FlowerSelection({value,change,rows}:{value:typeof defaultFlowers;change:(value:typeof defaultFlowers)=>void;rows:BangCard[]}){
  const {t}=useLanguage()
  const has=(facet:string)=>selectFlowers(rows,'','','',[facet]).length>0||value.facets.includes(facet)
  const kinds=(occasion:boolean)=>flowerFacets.filter(([key])=>occasions.has(key)===occasion&&has(key)).map(([key,ru,en])=>[key,t(ru,en)] as const)
  const sizes=([['size-S','S · Маленький','S · Small'],['size-M','M · Средний','M · Medium'],['size-L','L · Большой','L · Large']] as const).filter(([key])=>has(key)).map(([key,ru,en])=>[key,t(ru,en)] as const)
  const own=(items:readonly (readonly [string,string])[])=>value.facets.filter(key=>items.some(([id])=>id===key))
  const set=(items:readonly (readonly [string,string])[],next:string[])=>change({...value,facets:[...value.facets.filter(key=>!items.some(([id])=>id===key)),...next]})
  const flowers=kinds(false),reasons=kinds(true)
  return <>
    <FilterOptions title={t('Цветы','Flowers')} any={t('Все','All')} items={flowers} values={own(flowers)} change={next=>set(flowers,next)}/>
    <FilterOptions title={t('Повод','Occasion')} any={t('Любой','Any')} items={reasons} values={own(reasons)} change={next=>set(reasons,next)}/>
    <FilterOptions title={t('Размер букета','Bouquet size')} single any={t('Любой','Any')} items={sizes} values={own(sizes)} change={next=>set(sizes,next)}/>
    <FilterOptions title={t('Композиция','Arrangement')} single any={t('Любая','Any')} items={[['bouquet',t('Букет','Bouquet')],['box',t('В коробке','Flower box')],['basket',t('В корзине','Basket')]]}
      values={value.type?[value.type]:[]} change={([type])=>change({...value,type:type??''})}/>
  </>
}
