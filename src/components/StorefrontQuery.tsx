import {useRef, type ReactNode} from 'react'
import {CircleHelp, Search, X} from 'lucide-react'
import {useLanguage} from '../i18n'
import './marketplace/shell.css'

export function StorefrontQuery({value, setValue, label, placeholder}:{
  value:string; setValue:(value:string)=>void; label:string; placeholder:string
}){
  const {t}=useLanguage()
  const field=useRef<HTMLInputElement>(null)
  function clear(){
    setValue('')
    field.current?.focus({preventScroll:true})
  }
  return <div role="search" aria-label={label} className="market-search relative text-xs">
    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"/>
    <input ref={field} type="text" enterKeyHint="search" aria-label={label}
      value={value} onChange={e=>setValue(e.target.value)} placeholder={placeholder}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return
        if(e.key==='Escape'&&value){
          e.preventDefault()
          e.stopPropagation()
          clear()
        }else if(e.key==='Enter'){
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
      className="w-full min-h-11 pl-8 pr-12 py-2 bg-mist border border-line rounded-xl text-ink placeholder-subtle focus-visible:ring-2 focus-visible:ring-brand"/>
    {value&&<button type="button" aria-label={t('Очистить поисковый запрос','Clear search text')}
      onClick={clear} className="absolute top-1/2 -translate-y-1/2 right-1 h-11 w-11 grid place-items-center rounded-full hover:bg-white focus-visible:ring-2 focus-visible:ring-brand">
      <X aria-hidden/>
    </button>}
  </div>
}

/**
 * A context field inside the search group (dates, guests, area, budget…).
 * Give `onOpen` to open an existing picker, or `control` to overlay a native
 * input/select so the platform picker opens on tap. The value shown is always
 * the marketplace's own state; this component never owns business rules.
 */
export type SearchField = {
  key:string
  icon:ReactNode
  label:string
  /** Current value, or empty to show the placeholder. */
  value?:string
  placeholder:string
  onOpen?:()=>void
  control?:ReactNode
}

/**
 * The single search container shared by every marketplace:
 * task field → two context fields → Search. On phones it becomes a two-row card
 * (≈102 px tall) so the first photograph lands in the first viewport.
 */
export function MarketplaceSearch({value, setValue, label, placeholder, fields=[], onSubmit, help=false}:{
  value:string; setValue:(value:string)=>void; label:string; placeholder:string
  fields?:SearchField[]; onSubmit?:()=>void; help?:boolean
}){
  const {t}=useLanguage()
  const input=useRef<HTMLInputElement>(null)
  return <form role="search" aria-label={label} className="mk-search" data-fields={fields.length} data-market-search
    onSubmit={e=>{e.preventDefault();input.current?.blur();onSubmit?.()}}>
    <div className="mk-task">
      {help?<CircleHelp aria-hidden/>:<Search aria-hidden/>}
      <label>
        <span className="mk-cap">{label}</span>
        <input ref={input} type="search" enterKeyHint="search" autoComplete="off" maxLength={200}
          aria-label={label} value={value} placeholder={placeholder}
          onChange={e=>setValue(e.target.value)}
          onKeyDown={e=>{
            if(e.nativeEvent.isComposing)return
            if(e.key==='Escape'&&value){e.preventDefault();e.stopPropagation();setValue('')}
          }}/>
      </label>
      {value&&<button type="button" className="mk-clear" aria-label={t('Очистить поисковый запрос','Clear search text')}
        onClick={()=>{setValue('');input.current?.focus({preventScroll:true})}}><X aria-hidden size={18}/></button>}
    </div>
    {fields.map(f=>f.control
      ?<label key={f.key} className="mk-field" data-set={!!f.value}>
        {f.icon}<span className="min-w-0"><span className="mk-cap">{f.label}</span><span className="mk-val">{f.value||f.placeholder}</span></span>
        {f.control}
      </label>
      :<button key={f.key} type="button" className="mk-field" data-set={!!f.value} onClick={f.onOpen}
        aria-label={f.label+': '+(f.value||f.placeholder)}>
        {f.icon}<span className="min-w-0"><span className="mk-cap">{f.label}</span><span className="mk-val">{f.value||f.placeholder}</span></span>
      </button>)}
    <button type="submit" className="mk-go" aria-label={t('Искать','Search')}><Search aria-hidden/><span>{t('Искать','Search')}</span></button>
  </form>
}
