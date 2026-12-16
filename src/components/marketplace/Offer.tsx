import type {ReactNode} from 'react'
import {ArrowRight, CalendarCheck, Clock3, Heart, Info} from 'lucide-react'
import {useLanguage} from '../../i18n'
import './shell.css'

/**
 * The three commercial states a guest must be able to tell apart on every card.
 * - confirmed: a live calendar or supplier slot says it is free.
 * - on_request: the team checks with the property or supplier before confirming.
 * - indicative: the price is a reference; the final total is confirmed before payment.
 */
export type OfferState = 'confirmed'|'on_request'|'indicative'

export function AvailabilityLabel({state}:{state:OfferState}){
  const {t}=useLanguage()
  const copy={
    confirmed:[<CalendarCheck key="i" aria-hidden/>,t('Наличие подтверждено','Confirmed availability')],
    on_request:[<Clock3 key="i" aria-hidden/>,t('Наличие по запросу','Availability on request')],
    indicative:[<Info key="i" aria-hidden/>,t('Ориентировочная цена','Indicative pricing')],
  } as const
  return <span className="mk-avail" data-state={state} data-offer-state={state}>{copy[state][0]}{copy[state][1]}</span>
}

/** Photo-first offer card shared by the storefronts. */
export function OfferCard({image, alt='', minor, name, body, price, states=[], onOpen, saved, onSave, href}:{
  image?:string; alt?:string; minor?:ReactNode; name:string; body?:ReactNode; price:ReactNode
  states?:OfferState[]; onOpen:()=>void; saved?:boolean; onSave?:()=>void; href?:string
}){
  const {t}=useLanguage()
  const inner=<>
    <span className="mk-frame">{image&&<img src={image} alt={alt} loading="lazy" decoding="async"/>}</span>
    {minor&&<span className="mk-minor">{minor}</span>}
    <span className="mk-name">{name}</span>
    {body&&<span className="mk-body">{body}</span>}
    {states.length>0&&<span className="flex flex-wrap gap-1.5 mb-2">{states.map(s=><span key={s}><AvailabilityLabel state={s}/></span>)}</span>}
    <span className="mk-price">{price}<ArrowRight aria-hidden size={18}/></span>
  </>
  return <article className="mk-card" data-offer>
    {href
      ?<a className="mk-cover" href={href} onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();onOpen()}}}>{inner}</a>
      :<button type="button" className="mk-cover" onClick={onOpen}>{inner}</button>}
    {onSave&&<button type="button" className="mk-fav" aria-pressed={!!saved} onClick={onSave}
      aria-label={(saved?t('Убрать из избранного: ','Remove from saved: '):t('Сохранить: ','Save: '))+name}><Heart aria-hidden size={20}/></button>}
  </article>
}

/** Results heading with an optional sort/aside control. */
export function ResultsBar({title, aside, id}:{title:ReactNode; aside?:ReactNode; id?:string}){
  return <div className="mk-bar" id={id} data-results-bar><h2>{title}</h2>{aside}</div>
}
