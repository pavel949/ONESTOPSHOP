import {useEffect,useState} from 'react'
import {authHeaders} from '../services/ledgerClient'
import {useLanguage} from '../i18n'
import {editionDay,readableDate,type Destination} from '../domain/edition'
import type {LifestyleArticle} from '../domain/lifestyle'

export default function EditorialListings({dest,query}:{dest:Destination;query:string}){
  const {t,lang}=useLanguage()
  const [expanded,show]=useState(false)
  const [status,select]=useState('')
  const [result,set]=useState<{busy:boolean;error?:boolean;items:LifestyleArticle[]}>({busy:false,items:[]})
  const [retry,refresh]=useState(0)
  useEffect(()=>{
    if(!expanded)return
    const controller=new AbortController()
    set({busy:true,items:[]})
    void (async()=>{
      const headers=await authHeaders(),items:LifestyleArticle[]=[]
      let cursor=''
      do{
        const params=new URLSearchParams({kind:'event',limit:'100'})
        if(cursor)params.set('cursor',cursor)
        const response=await fetch('/api/editorial/lifestyle/'+dest+'/articles?'+params,{headers,signal:controller.signal,cache:'no-store'})
        if(!response.ok)throw Error()
        const page=await response.json()
        if(!Array.isArray(page.articles)||page.nextCursor&&page.nextCursor===cursor)throw Error()
        items.push(...page.articles.filter((a:LifestyleArticle)=>a.kind==='event'&&a.destination===dest))
        cursor=page.nextCursor
      }while(cursor)
      if(!controller.signal.aborted)set({busy:false,items})
    })().catch(()=>{if(!controller.signal.aborted)set({busy:false,error:true,items:[]})})
    return ()=>controller.abort()
  },[expanded,dest,retry])
  const states:Record<string,string>={draft:t('Черновики','Drafts'),review:t('На проверке','In review'),published:t('Опубликовано','Published'),archived:t('Архив','Archived')}
  const today=editionDay(dest)
  const words=query.trim().toLowerCase().split(/\s+/)
  const matches=result.items.filter(a=>(!status||a.status===status)&&words.every(w=>[a.title,a.venue,a.area,a.id].join(' ').toLowerCase().includes(w)))
  return <details className="px-3 rounded-ctl border border-line" onToggle={e=>show(e.currentTarget.open)}>
    <summary className="py-3 font-semibold cursor-pointer">{t('События в редакции','Editorial events')}</summary>
    {expanded&&<div className="space-y-2 pb-3">
      <div className="flex gap-3 flex-wrap items-center">
        <select aria-label={t('Статус события','Event status')} value={status} className="min-h-11 rounded-ctl border border-line px-3" onChange={e=>select(e.target.value)}>
          <option value="">{t('Все статусы','All statuses')}</option>
          {Object.entries(states).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
        <button className="min-h-11 underline" onClick={()=>refresh(v=>v+1)}>{t('Обновить','Refresh')}</button>
        <span role="status">{result.busy?t('Загрузка…','Loading…'):result.error?t('Не удалось загрузить события','Events unavailable'):t('Найдено','Found')+' · '+matches.length}</span>
      </div>
      {matches.map(a=>{
        const end=a.event?.endsAt
        const ended=end&&(end.length===10?end<today:Date.parse(end)<=Date.now())
        return <a key={a.id} className="block break-words border-t border-line py-3" href={'/lifestyle/editorial?'+new URLSearchParams({destination:dest,lang,desk:'events',eventId:a.id})}>
          <strong>{a.title||t('Без названия','Untitled')} · {a.locale.toUpperCase()}</strong>
          <p className="text-sm text-muted">{[a.event&&readableDate(a.event.startsAt,lang,dest),a.venue,a.area,states[a.status],ended&&t('Завершено','Ended'),!a.checkedAt&&t('Нет даты проверки','Verification missing'),!a.sources?.length&&t('Нет источника','Source missing')].filter(Boolean).join(' · ')}</p>
        </a>
      })}
    </div>}
  </details>
}
