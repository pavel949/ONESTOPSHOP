import {useRef} from 'react'
import {Search, X} from 'lucide-react'
import {useLanguage} from '../i18n'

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
