import {Counter,Hints} from './WritingHints';
import {limits,toneHints} from '../domain/writingHints';
import {useEffect,useState,useRef} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {auth} from '../firebase';
import {lifestyleArticleUrl} from '../domain/lifestyle';
import type {IssueContent,AdContent} from '../../server/lifestyleIssues';
type RecordRow={id:string;revision:number;status:string;content:any};
const emptyIssue=():IssueContent=>({locale:'ru',slug:'',title:'',summary:'',articleIds:[],pinnedIds:[],notificationMode:'none'});
const emptyAd=():AdContent=>({locale:'ru',title:'',label:'Реклама',startsAt:new Date().toISOString().slice(0,10),endsAt:new Date().toISOString().slice(0,10),impressionLimit:1000,creativeUrl:'',targetUrl:''});
export default function LifestyleIssueDesk({destination,mode='issues',onAccessDenied}:{destination:'phuket'|'bali';mode?:'issues'|'ads';onAccessDenied?:()=>void}){
 const requestEpoch=useRef(0),selectionEpoch=useRef(0);
 const [uid,setUid]=useState<string|null>(auth.currentUser?.uid||null),[tab,setTab]=useState<'issues'|'ads'>('issues'),[rows,setRows]=useState<RecordRow[]>([]),[articles,setArticles]=useState<any[]>([]),[selected,setSelected]=useState<RecordRow|null>(null),[issue,setIssue]=useState<IssueContent>(emptyIssue),[ad,setAd]=useState<AdContent>(emptyAd),[error,setError]=useState(''),[message,setMessage]=useState(''),[role,setRole]=useState(''),[busy,setBusy]=useState(false),[history,setHistory]=useState<any[]>([]),[candidate,setCandidate]=useState('');
 const viewScope=useRef({uid,destination,tab,mode});viewScope.current={uid,destination,tab,mode};
 const isCurrent=(epoch:number,scope:typeof viewScope.current)=>requestEpoch.current===epoch&&auth.currentUser?.uid===scope.uid&&Object.entries(scope).every(([key,value])=>viewScope.current[key]===value);
 useEffect(()=>{setTab(mode);setSelected(null);setHistory([]);setIssue(emptyIssue());setAd(emptyAd());},[mode]);
 useEffect(()=>onAuthStateChanged(auth,u=>{setUid(u?.uid||null);setRows([]);setSelected(null);setRole('');setHistory([]);setIssue(emptyIssue());setAd(emptyAd());}),[]);
 const clear=()=>{requestEpoch.current++;setRows([]);setSelected(null);setHistory([]);setRole('');setIssue(emptyIssue());setAd(emptyAd());setArticles([]);};
 async function api(path:string,options:RequestInit={}){const actor=auth.currentUser,actorId=uid;if(!actor||actor.uid!==actorId)throw Error('Войдите с редакционной ролью');const token=await actor.getIdToken();if(auth.currentUser?.uid!==actorId)throw Error('Пользователь изменился');const res=await fetch('/api/editorial/lifestyle/'+destination+path,{...options,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...options.headers}});if(auth.currentUser?.uid!==actorId)throw Error('Пользователь изменился');if(res.status===401||res.status===403){clear();onAccessDenied?.();throw Error('Нет редакционного доступа');}const data=await res.json();if(auth.currentUser?.uid!==actorId)throw Error('Пользователь изменился');if(!res.ok)throw Error(data.error||'Операция не выполнена');return data;}
 async function load(){
   const epoch=++requestEpoch.current;
   const scope=viewScope.current;
   setError('');
   try {
     const [access,list]=await Promise.all([api('/access'),api('/'+tab)]);
     if(!isCurrent(epoch,scope))return;
     const published=[];
     if (tab==='issues') {
       let cursor='';
       do {
         const params=new URLSearchParams({format:'links',limit:'200',...(cursor?{cursor}:{})});
         const response=await fetch('/api/lifestyle/'+destination+'/articles?'+params);
         if(!response.ok)throw Error('Материалы недоступны');
         const page=await response.json();
         if(!isCurrent(epoch,scope))return;
         published.push(...page.articles);
         cursor=page.nextCursor;
       } while(cursor);
     }
     setRole(access.role);setRows(list[tab]||[]);setArticles(published);
   } catch(e:any){if(isCurrent(epoch,scope))setError(e.message);}
 }
 useEffect(()=>{setBusy(false);setRows([]);setSelected(null);setHistory([]);setIssue(emptyIssue());setAd(emptyAd());if(uid)void load();return()=>{requestEpoch.current++;};},[uid,destination,tab]);
 function choose(row:RecordRow|null){selectionEpoch.current++;setBusy(false);setSelected(row);setHistory([]);setCandidate('');setMessage('');if(tab==='issues')setIssue(row?.content||emptyIssue());else setAd(row?.content||emptyAd());}
 async function save(action:string){const epoch=requestEpoch.current,selection=selectionEpoch.current,scope=viewScope.current;const current=()=>isCurrent(epoch,scope)&&selectionEpoch.current===selection;setBusy(true);setError('');setMessage('');try{const id=selected?.id||crypto.randomUUID(),data=await api('/'+tab+'/'+id,{method:'PUT',body:JSON.stringify({expectedRevision:selected?.revision||0,action,content:tab==='issues'?issue:ad})}),row=data[tab==='issues'?'issue':'ad'];if(!current())return;setSelected(row);setRows(old=>[row,...old.filter(r=>r.id!==id)]);setMessage('Сохранено. Версия '+row.revision);}catch(e:any){if(current())setError(e.message);}finally{if(current())setBusy(false);}}
 async function loadHistory(){if(!selected)return;const epoch=requestEpoch.current,selection=selectionEpoch.current,scope=viewScope.current;const current=()=>isCurrent(epoch,scope)&&selectionEpoch.current===selection;try{const data=await api('/'+tab+'/'+selected.id+'/history');if(current())setHistory(data.events);}catch(e:any){if(current())setError(e.message);}}
 const field='border rounded-ctl px-3 py-2 w-full min-h-11';
 const btn='border rounded-ctl px-3 min-h-11 disabled:opacity-50';
 const publisher=['publisher','admin'].includes(role);
 const options=articles.filter(a=>a.locale===issue.locale&&a.destination===destination&&a.status==='published');
 function move(id:string,delta:number){const ids=[...issue.articleIds],i=ids.indexOf(id),next=i+delta;if(next<0||next>=ids.length)return;[ids[i],ids[next]]=[ids[next],ids[i]];setIssue({...issue,articleIds:ids});}
 return <section className="space-y-4 min-w-0" aria-label="Выпуски и реклама"><nav className="flex gap-3 flex-wrap"><button disabled={busy} className={btn} onClick={()=>{setTab('issues');choose(null);}}>Выпуски</button><button disabled={busy} className={btn} onClick={()=>{setTab('ads');choose(null);}}>Реклама</button></nav>
 {!uid?<p>Войдите в редакционную учётную запись.</p>:<><p>Остров: {destination} · Роль: {role||'проверяется'}</p>{error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}<div className="grid md:grid-cols-[16rem_1fr] gap-5"><aside><button className={btn} onClick={()=>choose(null)}>{tab==='issues'?'Новый выпуск':'Новая реклама'}</button><ul>{rows.map(row=><li key={row.id}><button className="text-left py-3 break-words w-full underline" onClick={()=>choose(row)}>{row.content.title} · {row.status} · v{row.revision}</button></li>)}</ul></aside><div className="space-y-4 min-w-0"><h2 className="text-xl font-semibold">{tab==='issues'?'Редактор выпуска':'Рекламный блок'}</h2><p>{selected?'Статус: '+selected.status+' · версия '+selected.revision:'Новая запись'}</p>
 {tab==='issues'?<><label className="block">Язык выпуска<select className={field} value={issue.locale} onChange={e=>setIssue({...issue,locale:e.target.value as 'ru'|'en',articleIds:[],pinnedIds:[]})}><option value="ru">RU</option><option value="en">EN</option></select></label><label className="block">Название выпуска<input className={field} value={issue.title} onChange={e=>setIssue({...issue,title:e.target.value})}/></label><Counter text={issue.title} limit={limits.storyTitle}/><label className="block">Адрес выпуска<input className={field} value={issue.slug} onChange={e=>setIssue({...issue,slug:e.target.value})}/></label><label className="block">Описание выпуска<textarea className={field} value={issue.summary} onChange={e=>setIssue({...issue,summary:e.target.value})}/></label><Counter text={issue.summary} limit={limits.storySummary}/><Hints tips={toneHints(issue.title+'\n'+issue.summary,ru=>ru)}/><label className="block">Добавить материал<select className={field} value={candidate} onChange={e=>setCandidate(e.target.value)}><option value="">Выберите опубликованный материал</option>{options.filter(a=>!issue.articleIds.includes(a.id)).map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label><button className={btn} disabled={!candidate} onClick={()=>{setIssue({...issue,articleIds:[...issue.articleIds,candidate]});setCandidate('');}}>Добавить материал</button><ol className="space-y-3">{issue.articleIds.map((id,i)=><li className="border rounded-ctl p-3" key={id}><p>{i+1}. {options.find(a=>a.id===id)?.title||id}</p><div className="flex flex-wrap gap-2"><label className="min-h-11 flex items-center gap-2"><input type="checkbox" aria-label={'Закрепить '+(options.find(a=>a.id===id)?.title||id)} checked={issue.pinnedIds.includes(id)} onChange={e=>setIssue({...issue,pinnedIds:e.target.checked?[...issue.pinnedIds,id]:issue.pinnedIds.filter(x=>x!==id)})}/>Закрепить</label><button className={btn} disabled={i===0} onClick={()=>move(id,-1)}>Выше</button><button className={btn} disabled={i===issue.articleIds.length-1} onClick={()=>move(id,1)}>Ниже</button><button className={btn} onClick={()=>setIssue({...issue,articleIds:issue.articleIds.filter(x=>x!==id),pinnedIds:issue.pinnedIds.filter(x=>x!==id)})}>Удалить из выпуска</button></div></li>)}</ol><p>Island Pulse — недельный выпуск. Мгновенные уведомления требуют отдельного согласия; доставка выключена.</p></>:<><p className="border rounded-ctl p-3">Реклама хранится отдельно. Одобрение не включает рекламную сеть, показ, биллинг или рассылку. Лимит — обязательное условие будущего запуска, показов сейчас нет.</p><label className="block">Язык рекламы<select className={field} value={ad.locale} onChange={e=>setAd({...ad,locale:e.target.value as 'ru'|'en',label:e.target.value==='ru'?'Реклама':'Advertisement'})}><option value="ru">RU</option><option value="en">EN</option></select></label><p>Маркировка: <strong>{ad.label}</strong></p>{([['title','Название рекламы'],['startsAt','Начало рекламы'],['endsAt','Конец рекламы'],['creativeUrl','URL изображения рекламы'],['targetUrl','Целевая ссылка']] as const).map(([key,label])=><label key={key} className="block">{label}<input className={field} type={key.endsWith('At')?'date':key.endsWith('Url')?'url':'text'} value={ad[key]} onChange={e=>setAd({...ad,[key]:e.target.value})}/></label>)}<label className="block">Лимит показов<input className={field} type="number" min="1" max="1000000" value={ad.impressionLimit} onChange={e=>setAd({...ad,impressionLimit:Number(e.target.value)})}/></label><p>Изображение: только Firebase Storage / Google Cloud Storage с проверенными правами.</p></>}
 <div className="flex flex-wrap gap-3"><button disabled={busy||!role} className={btn} onClick={()=>void save('draft')}>{tab==='issues'?'Сохранить черновик выпуска':'Сохранить черновик рекламы'}</button>{role!=='admin'&&<button disabled={busy||!role} className={btn} onClick={()=>void save('review')}>{tab==='issues'?'Выпуск на проверку':'Реклама на проверку'}</button>}{publisher&&<><button disabled={busy||role!=='admin'&&selected?.status!=='review'} className={btn} onClick={()=>void save(tab==='issues'?'publish':'approve')}>{tab==='issues'?'Опубликовать выпуск':'Одобрить рекламу'}</button>{tab==='ads'&&<button disabled={busy||selected?.status!=='approved'} className={btn} onClick={()=>void save('pause')}>Приостановить рекламу</button>}<button disabled={busy||!selected} className={btn} onClick={()=>void save('archive')}>{tab==='issues'?'Архивировать выпуск':'Архивировать рекламу'}</button></>}</div>
 {selected&&<button className={btn} onClick={()=>void loadHistory()}>История версий</button>}<ul>{history.map(e=><li key={e.revision}>v{e.revision} · {e.action} · {e.actor}</li>)}</ul></div></div></>}
 </section>
}

/** Pinning is scoped to an issue; it never changes the article/search ranking. */
type Edition = {
 id:string; destination:'phuket'|'bali'; status:'published'; content:IssueContent;
 stories:{id:string;locale:'ru'|'en';title:string;slug:string}[];
};
export function LifestylePublishedIssues({destination,locale}:{destination:'phuket'|'bali';locale:'ru'|'en'}){
 const [issues,setIssues]=useState<Edition[]>([]);
 useEffect(()=>{
   const controller=new AbortController();
   setIssues([]);
   void fetch('/api/lifestyle/'+destination+'/issues',{signal:controller.signal}).then(async response=>{
     if(!response.ok)return;
     const data=await response.json();
     if(controller.signal.aborted||!Array.isArray(data.issues))return;
     setIssues(data.issues.filter((issue:Edition)=>issue.destination===destination && issue.content.locale===locale &&
       issue.status==='published' && Array.isArray(issue.stories) && issue.stories.length>0));
   }).catch(()=>{ /* Optional issues never replace the article on a network error. */ });
   return ()=>controller.abort();
 },[destination,locale]);
 if(!issues.length)return null;
 return <section aria-label={locale==='ru'?'Выпуски Island Pulse':'Island Pulse issues'} className="my-6 space-y-4">
   <h2 className="text-2xl font-display">Island Pulse</h2>
   {issues.map(issue=>{
     const {articleIds,pinnedIds,title,summary}=issue.content;
     const ordered=[...pinnedIds,...articleIds.filter(id=>!pinnedIds.includes(id))];
     return <details className="border border-line rounded-card p-4 bg-white" key={issue.id}>
       <summary className="min-h-11 cursor-pointer font-semibold">{title}</summary><p>{summary}</p>
       <ol className="list-decimal pl-6">{ordered.map(id=>{
         const article=issue.stories.find(story=>story.id===id);
         if(!article)return null;
         return <li key={id}>
           <a className="inline-flex min-h-11 items-center underline" href={lifestyleArticleUrl({...article,destination})}>
             {pinnedIds.includes(id)?'★ ':''}{article.title}
           </a>
         </li>;
       })}</ol>
     </details>;
   })}
 </section>;
}

