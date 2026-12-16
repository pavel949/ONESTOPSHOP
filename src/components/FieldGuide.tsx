import {niches} from '../domain/marketHubs'
import {useState,type ReactNode} from 'react'
import {phuketAreas} from '../data/phuketAreas'
import {phuketPlaybooks} from '../data/phuketPlaybooks'
import {beaches,starterGuides} from '../data/islandGuides'
import {phuketOutings} from '../data/phuketOutings'
import {lifestyleGuides} from '../domain/lifestyleGuides'
import {guideDestination} from '../domain/guides'
import type {Guide} from '../domain/guides'
import type {LifeSituationCategoryId} from '../types'

export interface ReaderActions {
  explore?:(mode:'rent'|'services',query:string, vertical?:typeof niches[number][5])=>void
  situation?:(id:LifeSituationCategoryId)=>void
  panels?:Record<string,ReactNode>
}
const topicsById:Record<string,string>={
 'phuket-school-shortlist':'Школы','phuket-neighbourhood-trial':'Переезд',
 'phuket-rental-handover':'Аренда','phuket-business-before-lease':'Бизнес',
 'phuket-home-bills':'Аренда','phuket-car-rental-return':'Транспорт'
}
export const defaults:Guide[]=[...starterGuides,...phuketOutings.map(p=>{
 const district=starterGuides.find(g=>g.id===p.district)!
 return {
   id:p.id,topic:p.category==='food'?'Рестораны':'Отдых',kind:'Инструкция',area:district.area,
   title:p.title[0],body:p.intro[0],image:district.image,source:'',video:'',services:'',review:'',published:0,updated:0
 }
}),...phuketPlaybooks.map(p=>({
 id:p.id,topic:topicsById[p.id]??'Переезд',kind:'Инструкция',area:'Весь Пхукет',title:p.title[0],body:p.intro[0],
 source:'',image:'',video:'',services:'',review:'',published:0,updated:0
}))]
const articles=[...phuketAreas,...phuketPlaybooks,...phuketOutings]
export function field(g:Guide){
 return defaults.includes(g)?articles.find(p=>p.id===g.id):undefined
}
export type IndexEntry=Guide & {article?:typeof articles[number]}
export function indexEntry(g:Guide,i:0|1):IndexEntry{
 const article=field(g)
 if(!article)return g
 return {...g,article,title:article.title[i],body:[article.intro[i],...article.title,...article.intro,...article.sections.flatMap(s=>[...s.heading,...s.body]),...article.checklist.flat(),g.body].join(' ')}
}
export function FieldGuide({article:p,i,image,go}:{article:typeof articles[number],i:0|1,image:string,go:NonNullable<ReaderActions['explore']>}){
 const key='phuket-check-v1:'+p.id
 const [done,set]=useState<number[]>(()=>{
   try{const saved=JSON.parse(sessionStorage.getItem(key)||'[]');return p.checklist.map((_,n)=>n).filter(n=>Array.isArray(saved)&&saved.includes(n))}catch{return []}
 })
 function save(items:number[]){set(items);try{sessionStorage.setItem(key,JSON.stringify(items))}catch{}}
 const area='area' in p?p.area:''
 const card=lifestyleGuides(i?'en':'ru').find(card=>card.id===p.id)
 const cover=card?.image || image
 const credit=beaches[/^\/guides\/([a-z]+)\.webp$/.exec(cover)?.[1] ?? '']
 const outing='district' in p
 const activity=outing&&guideDestination(p.category==='food'?'Рестораны':'Отдых')
 const service=p.id.includes('car-rental')?'car-rental':p.id.includes('business')?'legal':p.id.includes('home-bills')||p.id.includes('handover')?'cleaning':'transfers'
 const niche=niches.find(n=>n[1]===service)
 return <article className="mx-auto max-w-3xl space-y-6 text-base leading-relaxed">
   <h2 className="text-section font-semibold">{p.title[i]}</h2>
   {cover&&<figure>
     <img src={cover} alt={card?.alt || ''} className="w-full aspect-[5/2] rounded-2xl object-cover"/>
     {credit&&<figcaption className="mt-2 text-xs text-muted">
       {i?'Photo':'Фото'} · <a className="underline" href={'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(credit[3])}>{i ? credit[4].replace(' (предположительно)', ' (attributed)') : credit[4]}</a>
       {' · '}{credit[5]?<a className="underline" href={'https://creativecommons.org/licenses/'+credit[5]+'/'}>CC {credit[5].toUpperCase()}</a>:i?'Public domain':'Общественное достояние'}
       {' · '}{i?'WebP crop':'WebP, кадрирование'}
     </figcaption>}
   </figure>}
   <p className="text-lg">{p.intro[i]}</p>
   {p.sections.map(s=><section key={s.heading[0]}><h3 className="font-semibold text-xl mb-2">{s.heading[i]}</h3><p>{s.body[i]}</p></section>)}
   <section className="bg-white rounded-2xl p-4 border border-line">
     <h3 className="font-semibold text-xl" aria-live="polite">{i?'Checklist':'Чек-лист'} · {done.length}/{p.checklist.length}</h3>
     {p.checklist.map((item,n)=><label key={n} className="flex items-center gap-3 min-h-12 py-2 cursor-pointer">
       <input className="size-5 shrink-0 accent-teal-800" type="checkbox" checked={done.includes(n)} onChange={e=>save(e.target.checked?[...done,n]:done.filter(x=>x!==n))}/>{item[i]}
     </label>)}
     <button type="button" disabled={!done.length} onClick={()=>save([])} className="underline text-brand min-h-11 disabled:opacity-50">{i?'Clear checks':'Снять отметки'}</button>
   </section>
   <div className="flex gap-2 flex-wrap">
    {activity&&<a className="home-tool" href={activity[0]+'?lang='+(i?'en':'ru')}>
      {p.category==='food'?(i?'Explore restaurants':'Смотреть рестораны'):(i?'Explore tours':'Смотреть экскурсии')} →
    </a>}
    {!outing&&<button type="button" className="home-tool" onClick={()=>go('rent',area)}>{i?'Find stays':'Найти жильё'}{area?' · '+area:''} →</button>}
    {niche&&(!outing||p.category!=='food')&&<button type="button" className="home-tool" onClick={()=>go('services','',niche[5])}>{niche[i?3:2]} →</button>}
   </div>
 </article>
}
