import {useLanguage} from '../i18n'
import {ChevronDown} from 'lucide-react'

export function Facet({title,items,values,change,hideSingle=false}:{hideSingle?:boolean;title:string;items:[string,string][];values:string[];change:(next:string[])=>void}){
  const {t}=useLanguage()
  const options=new Map(items)
  if(!options.size&&!values.length)return null
  return <details className="catalog-facet">
    <summary>{title}{values.length>(hideSingle?1:0)&&<strong>{values.length}</strong>}<ChevronDown size={16}/></summary>
    <div role="group" aria-label={title}>
      {[...options].map(([id,label])=><label key={id}>
        <input type="checkbox" checked={values.includes(id)} onChange={e=>change(e.target.checked?[...values,id]:values.filter(v=>v!==id))}/>
        {label}
      </label>)}
    </div>
    <button type="button" disabled={!values.length} onClick={()=>change([])}>{t('Сбросить','Reset')}</button>
    <button type="button" onClick={e=>{const el=e.currentTarget.closest('details')!;el.open=false;el.querySelector('summary')?.focus()}}>{t('Готово','Done')}</button>
  </details>
}
