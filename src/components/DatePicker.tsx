import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,X} from 'lucide-react'
import {useLanguage} from '../i18n'
import {opensPicker} from '../domain/dateRange'

const iso=(date:Date)=>[String(date.getFullYear()).padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
const parse=(value:string)=>new Date(value+'T12:00:00')

// Keep form validation, manual input and existing change handlers on the real field.
export function DatePicker(){
  const [field,setField]=useState<HTMLInputElement|null>(null)
  useEffect(()=>{
    function activate(e:MouseEvent|KeyboardEvent){
      const target=e.target
      if(!(target instanceof HTMLInputElement)||(target.type!=='date'&&target.type!=='time')||target.disabled||target.readOnly||!opensPicker(e))return
      // Check-in and check-out are chosen together: StayFields opens its own calendar.
      if(target.type==='date'&&target.closest('[data-stay-dates]'))return
      e.preventDefault()
      e.stopPropagation()
      setField(target)
    }
    document.addEventListener('click',activate,true)
    document.addEventListener('keydown',activate,true)
    return ()=>{
      document.removeEventListener('click',activate,true)
      document.removeEventListener('keydown',activate,true)
    }
  },[])
  if(field?.type==="time")return <TimeDialog field={field} dismiss={()=>setField(null)}/>
  return field?<CalendarDialog field={field} dismiss={()=>setField(null)}/>:null
}

function CalendarDialog({field,dismiss}:{field:HTMLInputElement;dismiss:()=>void}){
  const {locale,t}=useLanguage()
  const dialog=useRef<HTMLDialogElement>(null)
  const today=iso(new Date())
  const {min,max,value}=field
  const clamp=(v:string)=>min&&v<min?min:max&&v>max?max:v
  const [cursor,setCursor]=useState(()=>parse(clamp(value||today)))
  const year=cursor.getFullYear(),month=cursor.getMonth()
  const first=new Date(year,month,1,12)
  const days=new Date(year,month+1,0).getDate()
  const format=(date:Date,options:Intl.DateTimeFormatOptions)=>date.toLocaleDateString(locale,{...options,calendar:'gregory'})
  const valid=(v:string)=>(!min||v>=min)&&(!max||v<=max)
  const label=field.getAttribute('aria-label')||field.labels?.[0]?.textContent?.trim()||t('Дата','Date')
  useLayoutEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>{el.close();if(field.isConnected)field.focus({preventScroll:true})}
  },[field])
  useLayoutEffect(()=>{dialog.current?.querySelector<HTMLButtonElement>('[data-cursor=true]')?.focus({preventScroll:true})},[cursor])
  function choose(v:string){
    if(!field.isConnected){dismiss();return}
    if(v&&!valid(v))return
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,v)
    field.dispatchEvent(new Event('input',{bubbles:true}))
    field.dispatchEvent(new Event('change',{bubbles:true}))
    dismiss()
  }
  function shift(n:number){
    const day=Math.min(cursor.getDate(),new Date(year,month+n+1,0).getDate())
    setCursor(parse(clamp(iso(new Date(year,month+n,day,12)))))
  }
  return <dialog ref={dialog} className="date-panel" aria-label={label}
    onCancel={dismiss} onClick={e=>{if(e.target===dialog.current)dismiss()}}
    onKeyDown={e=>{
      if(e.key==='Escape'){e.stopPropagation();return}
      if(!(e.target as HTMLElement).hasAttribute('data-cursor'))return
      const delta=({ArrowRight:1,ArrowLeft:-1,ArrowUp:-7,ArrowDown:7} as Record<string,number>)[e.key]
      if(delta){e.preventDefault();setCursor(parse(clamp(iso(new Date(year,month,cursor.getDate()+delta,12)))))}
      if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();shift(e.key==='PageUp'?-1:1)}
    }}>
    <div className="p-4">
      <div className="flex items-center justify-between gap-2 text-sm text-muted"><span>{label}</span>
        <button type="button" aria-label={t('Закрыть','Close')} onClick={dismiss}><X size={19}/></button>
      </div>
      <div className="flex items-center justify-between font-semibold">
        <button type="button" disabled={!!min&&iso(first)<=min} aria-label={t('Предыдущий месяц','Previous month')} onClick={()=>shift(-1)}><ChevronLeft/></button>
        <span aria-live="polite">{format(first,{month:'long',year:'numeric'})}</span>
        <button type="button" disabled={!!max&&iso(new Date(year,month,days))>=max} aria-label={t('Следующий месяц','Next month')} onClick={()=>shift(1)}><ChevronRight/></button>
      </div>
      <div className="grid grid-cols-7 text-center text-sm">
        {Array.from({length:7},(_,i)=><span key={i} className="py-2 text-muted">{format(new Date(2024,0,i+1),{weekday:'short'})}</span>)}
        {Array.from({length:days},(_,i)=>{
          const date=new Date(year,month,i+1,12),v=iso(date),active=v===iso(cursor)
          return <button type="button" key={v} style={i===0?{gridColumnStart:(first.getDay()+6)%7+1}:undefined}
            data-cursor={active} tabIndex={active?0:-1} disabled={!valid(v)} aria-label={format(date,{dateStyle:'full'})}
            aria-current={v===today?'date':undefined} aria-pressed={v===value} onClick={()=>choose(v)}>{i+1}</button>
        })}
      </div>
      <div className="flex justify-between items-center border-t border-line mt-3 pt-2 text-sm text-brand font-semibold">
        <button type="button" onClick={()=>shift(-12)} disabled={!!min&&year<=Number(min.slice(0,4))}>‹ {year-1}</button>
        <button type="button" disabled={!valid(today)} onClick={()=>choose(today)}>{t('Сегодня','Today')}</button>
        {!field.required&&value&&<button type="button" onClick={()=>choose('')}>{t('Сбросить','Reset')}</button>}
        <button type="button" onClick={()=>shift(12)} disabled={!!max&&year>=Number(max.slice(0,4))}>{year+1} ›</button>
      </div>
    </div>
  </dialog>
}

// Use the same native validity constraints as the original input, including
// overnight ranges and minute steps. No implicit time is committed on dismiss.
function TimeDialog({field,dismiss}:{field:HTMLInputElement;dismiss:()=>void}){
 const {t}=useLanguage()
 const dialog=useRef<HTMLDialogElement>(null)
 const [value,set]=useState(field.value.slice(0,5)||field.min.slice(0,5)||'12:00')
 const probe=field.cloneNode() as HTMLInputElement
 probe.value=value
 const valid=probe.validity.valid
 const label=field.getAttribute('aria-label')||field.labels?.[0]?.textContent?.trim()||t('Время','Time')
 useLayoutEffect(()=>{
   const el=dialog.current!
   el.showModal()
   return ()=>{el.close();if(field.isConnected)field.focus({preventScroll:true})}
 },[field])
 function apply(v:string){
   if(field.isConnected){
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,v)
     field.dispatchEvent(new Event('input',{bubbles:true}))
     field.dispatchEvent(new Event('change',{bubbles:true}))
   }
   dismiss()
 }
 const options=(n:number)=>Array.from({length:n},(_,i)=><option key={i}>{String(i).padStart(2,'0')}</option>)
 const cls="rounded-ctl border border-line bg-field px-4 min-h-12 text-xl font-semibold tabular-nums"
 return <dialog ref={dialog} className="date-panel p-4" aria-label={label} onCancel={dismiss} onClick={e=>{if(e.target===dialog.current)dismiss()}}>
   <div className="flex justify-between items-center"><strong>{label}</strong><button type="button" aria-label={t('Закрыть','Close')} onClick={dismiss}><X/></button></div>
   <div className="flex gap-3 justify-center items-center py-5">
    <select className={cls} aria-label={t('Часы','Hours')} value={value.slice(0,2)} onChange={e=>set(e.target.value+value.slice(2))}>{options(24)}</select>
    <span>:</span>
    <select className={cls} aria-label={t('Минуты','Minutes')} value={value.slice(3)} onChange={e=>set(value.slice(0,3)+e.target.value)}>{options(60)}</select>
   </div>
   {!valid&&<p role="alert" className="text-sm">{probe.validationMessage}</p>}
   <div className="flex justify-end gap-3">
    {!field.required&&<button type="button" onClick={()=>apply('')}>{t('Очистить','Clear')}</button>}
    <button type="button" className="bg-brand px-5 text-white" disabled={!valid} onClick={()=>apply(value)}>{t('Выбрать время','Select time')}</button>
   </div>
 </dialog>
}
