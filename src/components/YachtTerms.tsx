import {useState,useEffect} from 'react'
import {doc,onSnapshot,runTransaction,serverTimestamp} from 'firebase/firestore'
import {db} from '../firebase'
import {useLanguage} from '../i18n'
import {areaLabel} from '../domain/areaNames'
import {FilterChecks,FilterOptions} from './FilterOptions'
import {parseTerms,type YachtTerms,type YachtFilters} from '../domain/yachtOptions'
import type {CharterListing} from '../types'

const ref=(id:string)=>doc(db,'platformRegistries','yachts_'+id)
export function useBoatTerms(region:string){
 const [data,set]=useState<{region:string;items:Record<string,YachtTerms>}>()
 useEffect(()=>onSnapshot(ref(region),snap=>{
   const items:Record<string,YachtTerms>=Object.create(null)
   for(const [id,value] of Object.entries(snap.data()?.payload?.boats||{})){
     const terms=parseTerms(value)
     if(terms)items[id]=terms
   }
   set({region,items})
 },()=>set(undefined)),[region])
 return data?.region===region?data.items:{} as Record<string,YachtTerms>
}
const field="rounded-ctl border p-2 min-h-11 min-w-0 w-full bg-white"
export function BoatFilters({boats,items,f,change}:{boats:CharterListing[],items:Record<string,YachtTerms>,f:YachtFilters,change:(v:YachtFilters)=>void}){
 const {t}=useLanguage()
 return <>
  {(['marina','route'] as const).map(k=>{
   const values=[...new Set(boats.flatMap(b=>k==='marina'?[b.area]:items[b.id]?.routes||[]).filter(Boolean))].sort()
   return <FilterOptions key={k} title={k==='marina'?t('Марина','Marina'):t('Маршрут','Route')} single any={t('Любой','Any')} items={values.map(v=>[v,k==='marina'?areaLabel(v,t):v] as const)}
     values={f[k]?[f[k]]:[]} change={([v])=>change({...f,[k]:v??''})}/>
  })}
  <FilterChecks title={t('Включено в цену','Included')} items={[
   [t('С экипажем','With crew'),f.crew,crew=>change({...f,crew})],
   [t('Топливо включено','Fuel included'),f.fuel,fuel=>change({...f,fuel})],
  ]}/>
 </>
}
export function BoatDetail({boat,terms,admin}:{boat:CharterListing;terms?:YachtTerms;admin:boolean}){
 const {t}=useLanguage()
 const [status,report]=useState('')
 const [busy,saving]=useState(false)
 return <>
 {terms&&<p className="text-sm whitespace-pre-line break-words">{[terms.routes.map(x=>terms.rates?.[x]?x+' · '+terms.rates[x]+' ฿/'+t('день','day'):x).join(', '),terms.crew&&t('Экипаж включён','Crew included'),terms.fuel&&t('Топливо включено','Fuel included'),terms.conditions].filter(Boolean).join(' · ')}</p>}
 {admin&&<details>
 <summary className="text-sm py-2 cursor-pointer">{t('Настроить маршруты и условия','Manage routes and terms')}</summary>
 <form key={JSON.stringify(terms)} className="grid gap-2 text-sm" onSubmit={async e=>{
   e.preventDefault()
   if(busy)return
   const data=new FormData(e.currentTarget)
   const value=parseTerms({extras:String(data.get('extras')).split('\n').map(x=>x.trim()).filter(Boolean),routes:String(data.get('routes')).split('\n').map(x=>x.trim()).filter(Boolean),conditions:String(data.get('conditions')).trim(),crew:data.has('crew'),fuel:data.has('fuel')})
   if(!value)return report(t('Проверьте маршруты, цены и список услуг','Check routes, rates and extras'))
   saving(true)
   try{
    await runTransaction(db,async tx=>{
     const r=ref(boat.destinationId)
     const boats=(await tx.get(r)).data()?.payload?.boats||{}
     if(JSON.stringify(parseTerms(boats[boat.id]))!==JSON.stringify(terms))throw Error()
     tx.set(r,{id:r.id,registryType:'taxonomies',updatedAt:serverTimestamp(),payload:{boats:{...boats,[boat.id]:value}}})
    })
    report(t('Сохранено','Saved'))
   }catch{report(t('Обновите данные и проверьте доступ','Refresh and check permissions'))}finally{saving(false)}
 }}>
 <label>{t('По одному маршруту в строке. Для особого тарифа укажите Маршрут | THB за день','One route per line. For custom quotes use Route | THB per day')}<textarea className={field} name="routes" defaultValue={terms?.routes.map(x=>terms.rates?.[x]?x+' | '+terms.rates[x]:x).join('\n')}/></label>
 <label>{t('Услуги по запросу. До 12 уникальных названий, каждое с новой строки, до 50 символов','Optional extras on request. Up to 12 unique names, one per line, 50 characters each')}<textarea className={field} name="extras" defaultValue={terms?.extras?.join('\n')}/></label>
 <label><input type="checkbox" name="crew" defaultChecked={terms?.crew}/> {t('Экипаж включён','Crew included')}</label>
 <label><input type="checkbox" name="fuel" defaultChecked={terms?.fuel}/> {t('Топливо включено','Fuel included')}</label>
 <label>{t('Доплаты, депозит и отмена','Extras, deposit and cancellation')}<textarea name="conditions" maxLength={600} className={field} defaultValue={terms?.conditions}/></label>
 <button disabled={busy} className={field}>{t('Сохранить','Save')}</button>
 <p role="status">{status}</p></form></details>}
 </>
}
