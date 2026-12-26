import {useEffect,useState,type FormEvent} from 'react';
import {onAuthStateChanged,signInWithPopup} from 'firebase/auth';
import {auth,googleProvider} from '../firebase';
import {eventCategories,type Destination,type Language} from '../domain/edition';
import {instant} from '../domain/editorialWorkflow';
import {deskButton,deskField,primaryButton} from './LifestyleStoryEditor';
import type {EventSource,EventIntake} from '../../server/lifestyleEventIntake';

async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
  const token=await auth.currentUser?.getIdToken();
  if(!token)throw Error('Sign in required');
  const response=await fetch(path,{method,cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw Error(data?.error||'Request failed');
  return data;
}
type Props={destination:Destination;locale:Language};
export function EventSubmission({destination,locale}:Props){
  const t=(ru:string,en:string)=>locale==='ru'?ru:en;
  const [user,setUser]=useState(auth.currentUser),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[sent,setSent]=useState(false);
  useEffect(()=>onAuthStateChanged(auth,setUser),[]);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy)return;
    const form=new FormData(e.currentTarget);
    const get=(k:string)=>String(form.get(k)||'').trim();
    const payload:EventIntake={locale,title:get('title'),summary:get('summary'),venue:get('venue'),area:get('area'),
      startsAt:instant(destination,get('start')),endsAt:instant(destination,get('end')),url:get('url'),
      cost:get('cost'),tags:[get('category'),...form.getAll('flags').map(String)].filter(Boolean)};
    setBusy(true);setStatus('');
    try{
      await api('/api/lifestyle/'+destination+'/event-submissions','POST',payload);
      setSent(true);setStatus(t('Предложение получено. Редакция проверит его перед публикацией.','Submission received. The editorial team will verify it before publication.'));
    }catch(e){setStatus(t('Не удалось передать событие. Проверьте поля и попробуйте ещё раз.','Could not submit the event. Check the fields and try again.'));}
    finally{setBusy(false);}
  }
  const fields=[['title',t('Название','Title'),'text',100],['venue',t('Место','Venue'),'text',250],['area',t('Район','Area'),'text',120],
    ['start',t('Начало (местное время)','Starts (local time)'),'datetime-local',0],['end',t('Окончание (местное время)','Ends (local time)'),'datetime-local',0],
    ['url',t('Официальная ссылка HTTPS','Official HTTPS link'),'url',4096],['cost',t('Стоимость или условия входа','Admission or price'),'text',250]] as const;
  return <section className="mt-5 border border-line rounded-card p-4">
    <button className="ed-link min-h-11" aria-expanded={open} onClick={()=>setOpen(!open)}>{t('Организатор? Предложить событие','Organiser? Submit an event')}</button>
    {open&&(!user?<button className={primaryButton} onClick={()=>void signInWithPopup(auth,googleProvider).catch(()=>setStatus(t('Не удалось войти','Sign-in failed')))}>{t('Войти через Google','Sign in with Google')}</button>:
      !sent&&<form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
        {fields.map(([name,label,type,max])=><label key={name} className="text-sm font-semibold">{label}
          <input className={deskField} name={name} type={type} maxLength={max||undefined} required={name!=='cost'}/>
        </label>)}
        <label className="text-sm font-semibold">{t('Категория','Category')}<select className={deskField} name="category" required>
          <option value="">{t('Выберите','Select')}</option>{Object.entries(eventCategories).map(([id,labels])=><option key={id} value={id}>{labels[locale==='ru'?0:1]}</option>)}
        </select></label>
        <label className="text-sm font-semibold sm:col-span-2">{t('Краткое фактическое описание','Short factual description')}<textarea className={deskField} name="summary" maxLength={300} required rows={3}/></label>
        <div className="flex flex-wrap gap-4 sm:col-span-2">{[['family',t('С детьми','With kids')],['free',t('Бесплатно','Free')],['indoor',t('В помещении','Indoors')]].map(([id,label])=><label key={id} className="flex items-center gap-2 min-h-11"><input name="flags" value={id} type="checkbox"/>{label}</label>)}</div>
        <p className="text-sm text-muted sm:col-span-2">{t('Отправляйте только собственные материалы и проверенные сведения. Анкета не публикуется автоматически.','Submit only your own materials and verified facts. Submissions are not published automatically.')}</p>
        <button className={primaryButton} disabled={busy}>{busy?t('Отправляем…','Sending…'):t('На проверку','Submit for review')}</button>
      </form>)}
    {status&&<p role="status" className="mt-3 text-sm">{status}</p>}
  </section>;
}

type SourceRow=EventSource&{id:string};
type Submission={id:string;candidate:{id:string;content:{title:string;venue:string;area:string;summary:string;event:{startsAt:string;endsAt:string};sources:{url:string;title:string}[]}}};
export function EventIntakeDesk({destination,locale,onDrafts}:Props&{onDrafts:()=>void}){
  const t=(ru:string,en:string)=>locale==='ru'?ru:en;
  const base='/api/editorial/lifestyle/'+destination+'/event-intake';
  const [sources,setSources]=useState<SourceRow[]>([]),[submissions,setSubmissions]=useState<Submission[]>([]),[sourceId,setSourceId]=useState(''),[source,setSource]=useState<EventSource>({name:'',url:'',permission:'',enabled:true});
  const [selected,setSelected]=useState(''),[json,setJson]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function load(){
    const [a,b]=await Promise.all([api<{sources:SourceRow[]}>(base+'/sources'),api<{submissions:Submission[]}>(base+'/submissions')]);
    setSources(a.sources);setSubmissions(b.submissions);
  }
  useEffect(()=>{void load().catch(()=>setMessage(t('Не удалось загрузить источники и заявки.','Could not load sources and submissions.')))},[base]);
  async function run(action:()=>Promise<void>){if(busy)return;setBusy(true);setMessage('');try{await action();await load()}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
  return <section className="border border-line rounded-card p-4 space-y-5">
    <h2 className="font-bold text-xl">{t('Источники и заявки','Sources and submissions')}</h2>
    <p role="status" className="text-sm">{message}</p>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void run(async()=>{await api(base+'/sources/'+encodeURIComponent(sourceId),'PUT',source);setMessage(t('Источник сохранён','Source saved'));})}}>
      <label className="text-sm font-semibold">{t('Код источника','Source ID')}<input required pattern="[a-zA-Z0-9_-]{1,128}" className={deskField} value={sourceId} onChange={e=>setSourceId(e.target.value)}/></label>
      <label className="text-sm font-semibold">{t('Название','Name')}<input required maxLength={150} className={deskField} value={source.name} onChange={e=>setSource({...source,name:e.target.value})}/></label>
      <label className="text-sm font-semibold">{t('Официальный сайт','Official website')}<input required type="url" className={deskField} value={source.url} onChange={e=>setSource({...source,url:e.target.value})}/></label>
      <label className="text-sm font-semibold">{t('Основание использования данных','Data permission / basis')}<input required maxLength={500} className={deskField} value={source.permission} onChange={e=>setSource({...source,permission:e.target.value})}/></label>
      <label className="text-sm font-semibold sm:col-span-2">{t('Разрешённый JSON-файл Google Drive (необязательно)','Approved Google Drive JSON feed (optional)')}<input type="url" className={deskField} value={source.feedUrl||''} onChange={e=>{const {feedUrl,...rest}=source;setSource(e.target.value?{...rest,feedUrl:e.target.value}:rest)}}/></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={source.enabled} onChange={e=>setSource({...source,enabled:e.target.checked})}/>{t('Разрешить импорт','Enable import')}</label>
      <button className={primaryButton} disabled={busy}>{t('Сохранить источник','Save source')}</button>
    </form>
    <ul className="divide-y divide-line">{sources.map(row=><li key={row.id} className="flex flex-wrap items-center gap-2 justify-between py-2">
      <span>{row.name} · {row.enabled?t('Активен','Enabled'):t('Отключён','Disabled')}</span><button className={deskButton} onClick={()=>{const {id,...data}=row;setSourceId(id);setSource(data)}}>{t('Изменить','Edit')}</button>
      {row.enabled&&row.feedUrl&&<button className={deskButton} disabled={busy} onClick={()=>void run(async()=>{const result=await api<{results:{status:string}[]}>(base+'/sources/'+row.id+'/pull','POST');setMessage(t('Новые черновики: ','New drafts: ')+result.results.filter(r=>r.status==='created').length);onDrafts()})}>{t('Загрузить feed','Pull feed')}</button>}
    </li>)}</ul>
    <form className="space-y-2" onSubmit={e=>{e.preventDefault();void run(async()=>{
      const result=await api<{results:{id:string;status:string}[]}>(base+'/import','POST',{sourceId:selected,events:JSON.parse(json)});
      setMessage(t('Новые черновики: ','New drafts: ')+result.results.filter(r=>r.status==='created').length+' · '+t('Уже существуют: ','Existing: ')+result.results.filter(r=>r.status==='existing').length);setJson('');onDrafts();
    })}}>
      <h3 className="font-semibold">{t('Импорт подтверждённых данных в черновики','Import source data into drafts')}</h3>
      <label className="text-sm font-semibold">{t('Источник','Source')}<select required value={selected} onChange={e=>setSelected(e.target.value)} className={deskField}><option value="">{t('Выберите','Select')}</option>{sources.filter(s=>s.enabled).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="text-sm font-semibold">{t('JSON-массив, до 50 событий','JSON array, up to 50 events')}<textarea required className={deskField} rows={6} value={json} onChange={e=>setJson(e.target.value)}/></label>
      <p className="text-sm text-muted">{t('Поля: locale, title, summary, venue, area, startsAt, endsAt, url; дополнительно cost, tags, mapUrl, coordinates, externalId. Повторы — отдельные даты.','Fields: locale, title, summary, venue, area, startsAt, endsAt, url; optional cost, tags, mapUrl, coordinates, externalId. Submit recurring dates separately.')}</p>
      <button className={primaryButton} disabled={busy}>{t('Создать черновики','Create drafts')}</button>
    </form>
    <h3 className="font-semibold">{t('Предложения организаторов','Organiser submissions')} · {submissions.length}</h3>
    {submissions.map(s=><article key={s.id} className="p-3 rounded-card border border-line space-y-2">
      <h4 className="font-semibold">{s.candidate.content.title}</h4><p>{s.candidate.content.venue} · {s.candidate.content.area} · {s.candidate.content.event.startsAt}</p><p>{s.candidate.content.summary}</p>
      <a className="ed-link" href={s.candidate.content.sources[0].url} target="_blank" rel="noopener noreferrer">{t('Первоисточник','Original source')}</a>
      <div className="flex flex-wrap gap-2">{['accept','reject'].map(action=><button key={action} className={action==='accept'?primaryButton:deskButton} disabled={busy} onClick={()=>void run(async()=>{await api(base+'/submissions/'+s.id,'POST',{action});onDrafts();setMessage(t('Решение сохранено','Decision saved'))})}>{action==='accept'?t('В черновики','Create draft'):t('Отклонить','Reject')}</button>)}</div>
    </article>)}
  </section>;
}
