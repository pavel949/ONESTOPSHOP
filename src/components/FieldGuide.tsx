import type { ChapterId } from '../domain/situations';
import {niches} from '../domain/marketHubs'
import type {ReactNode} from 'react'
import {beaches} from '../data/islandGuides'
import {articles,defaultGuides} from '../data/guideDefaults'
import {plainText,readArticle} from '../domain/guideText'
import {InlineText,useGuideTicks} from './GuideText'
import {lifestyleGuides} from '../domain/lifestyleGuides'
import {guideDestination} from '../domain/guides'
import type {Guide} from '../domain/guides'

export interface ReaderActions {
  explore?:(mode:'rent'|'services',query:string, vertical?:typeof niches[number][5])=>void
  situation?:(id:ChapterId)=>void
  panels?:Record<string,ReactNode>
}
export const defaults=defaultGuides
type Pair=[ru:string,en:string]
/** The structured page for districts, playbooks and outings, read from the guide's current text. */
export type StructuredGuide={id:string;area?:string;category?:string;district?:string;title:Pair;intro:Pair;sections:{heading:Pair;body:Pair}[];checklist:Pair[]}
const parsed=new WeakMap<Guide,StructuredGuide>()
export function field(g:Guide):StructuredGuide|undefined{
 const known=articles.find(p=>p.id===g.id)
 if(!known)return undefined
 const cached=parsed.get(g)
 if(cached)return cached
 const ru=readArticle(g.body),en=readArticle(g.en?.body??'')
 const pair=(a='',b=''):Pair=>[a,b]
 const both=<T,U>(a:T[],b:T[],make:(x:T|undefined,y:T|undefined)=>U)=>Array.from({length:Math.max(a.length,b.length)},(_,n)=>make(a[n],b[n]))
 const article:StructuredGuide={
  id:g.id,...('area' in known?{area:known.area}:{}),...('category' in known?{category:known.category}:{}),...('district' in known?{district:known.district}:{}),
  title:pair(g.title,g.en?.title),intro:pair(ru.intro,en.intro),
  sections:both(ru.sections,en.sections,(a,b)=>({heading:pair(a?.heading,b?.heading),body:pair(a?.body,b?.body)})),
  checklist:both(ru.checklist,en.checklist,(a,b)=>pair(a,b)),
 }
 parsed.set(g,article)
 return article
}
export type IndexEntry=Guide & {article?:StructuredGuide;summary:string;local:boolean}
/** A row for one reader language. `local` is false when only a Russian text exists. */
export function indexEntry(g:Guide,i:0|1):IndexEntry{
 const local=!i||!!g.en
 const text=i&&g.en?g.en:g
 const article=local?field(g):undefined
 return {...g,article,local,title:text.title,summary:plainText(readArticle(text.body).intro||text.body),body:[text.body,g.title,g.body,g.en?.title,g.en?.body].join(' ')}
}
export function FieldGuide({article:p,i,image,go}:{article:StructuredGuide,i:0|1,image:string,go:NonNullable<ReaderActions['explore']>}){
 const checklist=p.checklist.map(item=>item[i]).filter(Boolean)
 const [done,tick,clear]=useGuideTicks(p.id,checklist.length)
 const area=p.area??''
 const card=lifestyleGuides(i?'en':'ru').find(card=>card.id===p.id)
 const cover=image || card?.image
 const credit=beaches[/^\/guides\/([a-z]+)\.webp$/.exec(cover)?.[1] ?? '']
 const outing=!!p.district
 const activity=outing&&guideDestination(p.category==='food'?'Рестораны':'Отдых')
 const service=p.id.includes('car-rental')?'car-rental':p.id.includes('business')?'legal':p.id.includes('home-bills')||p.id.includes('handover')?'cleaning':'transfers'
 const niche=niches.find(n=>n[1]===service)
 return <article className="mx-auto max-w-3xl space-y-6 text-base leading-relaxed">
   <h2 className="text-section font-semibold">{p.title[i]}</h2>
   {cover&&<figure>
     <img src={cover} alt={card?.alt || ''} className="w-full aspect-[5/2] rounded-card object-cover"/>
     {credit&&<figcaption className="mt-2 text-xs text-muted">
       {i?'Photo':'Фото'} · <a className="underline" href={'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(credit[3])}>{i ? credit[4].replace(' (предположительно)', ' (attributed)') : credit[4]}</a>
       {' · '}{credit[5]?<a className="underline" href={'https://creativecommons.org/licenses/'+credit[5]+'/'}>CC {credit[5].toUpperCase()}</a>:i?'Public domain':'Общественное достояние'}
       {' · '}{i?'WebP crop':'WebP, кадрирование'}
     </figcaption>}
   </figure>}
   <p className="text-lg whitespace-pre-line"><InlineText text={p.intro[i]}/></p>
   {p.sections.filter(s=>s.heading[i]).map((s,n)=><section key={n}><h3 className="font-semibold text-xl mb-2">{s.heading[i]}</h3><p className="whitespace-pre-line"><InlineText text={s.body[i]}/></p></section>)}
   {checklist.length>0&&<section className="bg-white rounded-card p-4 border border-line">
     <h3 className="font-semibold text-xl" aria-live="polite">{i?'Checklist':'Чек-лист'} · {done.length}/{checklist.length}</h3>
     {checklist.map((item,n)=><label key={n} className="flex items-center gap-3 min-h-12 py-2 cursor-pointer">
       <input className="size-5 shrink-0 accent-brand" type="checkbox" checked={done.includes(n)} onChange={()=>tick(n)}/><span><InlineText text={item}/></span>
     </label>)}
     <button type="button" disabled={!done.length} onClick={clear} className="underline text-brand min-h-11 disabled:opacity-50">{i?'Clear checks':'Снять отметки'}</button>
   </section>}
   <div className="flex gap-2 flex-wrap">
    {activity&&<a className="home-tool" href={activity[0]+'?lang='+(i?'en':'ru')}>
      {p.category==='food'?(i?'Explore restaurants':'Смотреть рестораны'):(i?'Explore tours':'Смотреть экскурсии')} →
    </a>}
    {!outing&&<button type="button" className="home-tool" onClick={()=>go('rent',area)}>{i?'Find stays':'Найти жильё'}{area?' · '+area:''} →</button>}
    {niche&&(!outing||p.category!=='food')&&<button type="button" className="home-tool" onClick={()=>go('services','',niche[5])}>{niche[i?3:2]} →</button>}
   </div>
 </article>
}
