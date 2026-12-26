import {appendEventToTrip,emptyTrip,readLocalTrip,writeLocalTrip} from '../domain/tripPlan';
import {areaLabel} from '../domain/areaNames';
import {editionTrip} from '../domain/editionTrip';
import React, {useEffect, useState} from 'react';
import {ArrowLeft, ArrowUpRight, Bookmark, Calendar, CirclePlay, Link2, MapPin, UserCheck} from 'lucide-react';
import {eventCategoryLabels,publicByline,lifestyleArticleUrl,safeLifestyleUrl,type LifestyleArticle} from '../domain/lifestyle';
import {editionDay,editionHref,editionLink,eventNeedsRegistration,formats,isArticle,isEventFree,readableDate,sectionFor,sections,type Destination,type Language} from '../domain/edition';
import {editionAction, sensitiveArticle} from '../domain/editionActions';
import {useDailyPreferences} from '../domain/personalization';
import {safetyUrl} from './Safety';
import {buildAdminWhatsAppUrl} from '../utils/contactRouting';

export function SaveStory({saved,toggle,lang,compact=false}:{saved:boolean;toggle:()=>void;lang:Language;compact?:boolean}) {
  const label=lang==='ru'?(saved?'Сохранено':'Сохранить'):(saved?'Saved':'Save');
  return <button type="button" aria-label={label} aria-pressed={saved} title={label} onClick={toggle}
    className={compact?'ed-bookmark ed-icon':'ed-link'}>
    <Bookmark size={18} fill={saved?'currentColor':'none'}/>{!compact&&label}
  </button>
}

function EventTripButton({article:a,locale}:{article:LifestyleArticle;locale:Language}){
  const t=(ru:string,en:string)=>locale==='ru'?ru:en;
  const [status,setStatus]=useState<'idle'|'saved'|'failed'>('idle');
  const destination=a.destination,day=editionDay(destination);
  const title=[a.title,readableDate(a.event!.startsAt,locale,destination),a.venue].filter(Boolean).join(' · ');
  const id='lifestyle-'+a.id;
  function add(){
    const current=readLocalTrip(destination,day)||{...emptyTrip(),own:[]};
    const next=appendEventToTrip(current,id,title);
    if(!next){setStatus('failed');return;}
    writeLocalTrip(destination,next);
    setStatus(readLocalTrip(destination,day)?.own.some(x=>x.id===id||x.title===title.slice(0,200))?'saved':'failed');
  }
  return <div className="flex flex-wrap gap-3 items-center">
    <button className="ed-link min-h-11" onClick={add} disabled={status==='saved'}>{status==='saved'?t('Добавлено в план','Added to plan'):t('Добавить в план поездки','Add to trip plan')}</button>
    {status==='saved'&&<a className="ed-link" href={'/?'+new URLSearchParams({tab:'trip',dest:destination,lang:locale})}>{t('Открыть мой план','Open my plan')}</a>}
    {status==='failed'&&<span role="status" className="text-sm text-ochre">{t('Не удалось сохранить план на этом устройстве.','Could not save the plan on this device.')}</span>}
  </div>;
}
type Media = LifestyleArticle['media'][number];
function player(url:string) {
  try {
    const u=new URL(url);
    const id=u.hostname==='youtu.be'?u.pathname.slice(1):['www.youtube.com','youtube.com'].includes(u.hostname)?u.searchParams.get('v'):null;
    return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube-nocookie.com/embed/'+id:null;
  } catch{return null}
}
function Asset({media:m,lang,lead}:{media:Media;lang:Language;lead?:boolean}) {
  const [play,setPlay]=useState(false);
  const ru=lang==='ru';
  const src=safeLifestyleUrl(m.url);
  if(!src)return null;
  const embed=m.kind==='video'&&player(src);
  return <figure className="my-7">
    {m.kind==='image'?<img className="w-full rounded-card max-h-[70vh] object-contain bg-mist" src={src} alt={m.alt} loading={lead?'eager':'lazy'}/>:
      m.kind==='pdf'?<a className="ed-link" href={src} target="_blank" rel="noopener noreferrer">PDF · {m.alt}<ArrowUpRight size={16}/></a>:<>
        {embed&&(play?<iframe title={m.alt} className="w-full aspect-video rounded-card" sandbox="allow-scripts allow-same-origin allow-presentation" allow="fullscreen" referrerPolicy="strict-origin-when-cross-origin" src={embed}/>:
          <button onClick={()=>setPlay(true)} className="w-full rounded-ctl bg-ink text-white aspect-video relative flex items-center justify-center overflow-hidden">
            {m.poster&&safeLifestyleUrl(m.poster)&&<img loading="lazy" className="absolute w-full h-full object-cover opacity-50" alt="" src={m.poster}/>}
            <span className="relative flex gap-2 items-center font-semibold"><CirclePlay size={30}/>{ru?'Смотреть':'Watch'}{m.durationSeconds?' · '+Math.floor(m.durationSeconds/60)+':'+String(m.durationSeconds%60).padStart(2,'0'):''}</span>
          </button>)}
        <a href={src} target="_blank" rel="noopener noreferrer" className="ed-link">{m.alt} ↗</a>
        {m.transcript&&<details><summary className="min-h-11 cursor-pointer font-semibold text-brand">{ru?'Текст видео':'Video transcript'}</summary><p className="whitespace-pre-line">{m.transcript}</p></details>}
      </>}
    <figcaption className="text-muted text-sm mt-2">{[m.caption||m.alt,m.credit,m.capturedAt,m.license].filter(Boolean).join(' · ')}</figcaption>
  </figure>;
}

export interface EditionProps {
  destination:Destination;locale:Language;
  setAlternates:(options:Partial<Record<Language,string>>)=>void;
}
type Props=EditionProps&{slug:string;back:string;saved:string[];toggle:(key:string,article?:LifestyleArticle)=>void};
export default function LifestyleArticlePage({destination,locale,slug,back,setAlternates,saved,toggle}:Props) {
  const ru=locale==='ru';
  const t=(a:string,b:string)=>ru?a:b;
  const {prefs,toggleFollowOrganizer,toggleReminder}=useDailyPreferences(destination);
  const [article,setArticle]=useState<LifestyleArticle>();
  const [missing,setMissing]=useState(false);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [copied,setCopied]=useState(false);
  const [showUrl,setShowUrl]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    const load=async(lang:Language)=>{
      const res=await fetch('/api/lifestyle/'+destination+'/articles/by-slug/'+lang+'/'+encodeURIComponent(slug),{signal});
      if(res.status===404)return null;
      if(!res.ok)throw Error();
      const data=await res.json();
      if(!isArticle(data.article,destination,lang)||data.article.slug!==slug)throw Error();
      return data;
    };
    setFailed(false);
    void (async()=>{
      const data=await load(locale) || await load(locale==='ru'?'en':'ru');
      if(signal.aborted)return;
      if(!data){setMissing(true);return}
      const current:LifestyleArticle=data.article;
      const alternates:Partial<Record<Language,string>>={[current.locale]:current.slug};
      for(const l of ['en','ru'] as const) if(/^[a-z0-9-]{1,128}$/.test(data.alternates?.[l]||''))alternates[l]=data.alternates[l];
      setAlternates(alternates);
      setArticle(current);
      document.title=current.title+' · myUNO Lifestyle';
      editionAction(destination,'read',current);
    })().catch(()=>{if(!signal.aborted)setFailed(true)});
    return ()=>controller.abort();
  },[destination,locale,slug,retry,setAlternates]);
  const home=editionHref(destination,locale);
  if(!article)return <section className="py-12 max-w-xl mx-auto">
    <h1 className="text-2xl font-bold" role="status">{failed?t('Не удалось загрузить статью','Could not load this story'):missing?t('Статья недоступна','Story unavailable'):t('Загружаем статью…','Loading story…')}</h1>
    {failed&&<button className="ed-link mr-5" onClick={()=>setRetry(n=>n+1)}>{t('Повторить','Retry')}</button>}
    <a className="ed-link" href={home}>{t('Все материалы','All stories')}</a>
  </section>;
  const a:LifestyleArticle=article;
  const url=location.origin+lifestyleArticleUrl(a);
  const key='article-'+a.id;
  const date=(v:string)=>readableDate(v,locale,destination);
  const section=sectionFor(a.topic,a.kind);
  const overdue=a.nextReviewAt&&a.nextReviewAt<=editionDay(destination);
  const sensitive=sensitiveArticle(a);
  const freeEvent=a.kind==='event'&&isEventFree(a);
  const needsReg=eventNeedsRegistration(a);
  const map=a.mapUrl&&safeLifestyleUrl(a.mapUrl);
  const coordsMap=!map&&a.coordinates?`https://www.google.com/maps/search/?api=1&query=${a.coordinates.lat},${a.coordinates.lng}`:null;
  const mapHref=map||coordsMap;
  const lead=a.media.find(m=>m.kind==='image' && safeLifestyleUrl(m.url));
  const itinerary=editionTrip(new URLSearchParams(location.search),destination);
  const showCommercialLinks=!(freeEvent&&!a.bookableOfferingId);
  const links=overdue||a.eventPast||sensitive||!showCommercialLinks?[]:Array.from(new Set(a.relatedCategories)).map(k=>editionLink(k,destination,locale,a.area,itinerary)).filter(Boolean).slice(0,2);
  const inCalendar=prefs.reminders.some(r=>r.itemKey===key);
  const followingOrganizer=Boolean(a.organizer&&prefs.followedOrganizers.includes(a.organizer));
  const categoryLabel=a.eventCategory?eventCategoryLabels[a.eventCategory][ru?0:1]:'';
  const returnToResults=(e:React.MouseEvent)=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    try{
      const ref=new URL(document.referrer);
      if(ref.origin===location.origin&&ref.pathname+ref.search===back&&history.length>1){e.preventDefault();history.back()}
    }catch{/* A direct visit has a real fallback link. */}
  };
  return <article data-lifestyle-article className="mx-auto max-w-4xl pt-3 sm:pt-6 pb-6 break-words">
    <div className="flex justify-between items-center flex-wrap gap-x-3 border-b border-line pb-2 text-sm">
      <a href={back} onClick={returnToResults} className="ed-link"><ArrowLeft size={16}/>{t('К результатам','Back to results')}</a>
      <div className="flex gap-4">
        <SaveStory lang={locale} saved={saved.includes(key)} toggle={()=>toggle(key,a)}/>
        <button className="ed-link" onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopied(true)}catch{setShowUrl(true)}}}>
          <Link2 size={17}/>{copied?t('Скопировано','Copied'):t('Скопировать ссылку','Copy link')}
        </button>
      </div>
    </div>
    {showUrl&&<input className="w-full border rounded-ctl p-2" aria-label={t('Ссылка','Link')} readOnly value={url} onFocus={e=>e.target.select()}/>}
    {a.locale!==locale&&<p className="mt-4 bg-mist rounded-card p-4">{t('Перевода пока нет. Статья доступна на английском.','This story is available in Russian. An English edition has not been published.')}</p>}
    {sensitive&&destination==='phuket'&&<a className="ed-link mt-3" href={safetyUrl(locale)}>{t('Экстренные номера и помощь на Пхукете','Phuket emergency numbers and help')} →</a>}
    <header className="pt-6 sm:pt-10">
      <a href={editionHref(destination,locale,section,itinerary)} className="ed-kicker">{sections[section][ru?0:1]}</a>
      <span className="ed-kicker"> · {formats[a.kind]?.[ru?0:1]}{categoryLabel?' · '+categoryLabel:''}{a.area?' · '+areaLabel(a.area,t):''}</span>
      <h1 lang={a.locale} className="mt-3 text-3xl sm:text-5xl font-extrabold tracking-tight text-balance leading-[1.1]">{a.title}</h1>
      <p lang={a.locale} className="max-w-[65ch] my-5 text-lg sm:text-xl text-body leading-relaxed">{a.summary}</p>
      <div className="flex gap-x-4 gap-y-1 flex-wrap text-sm text-muted">
        <strong className="text-brand">{publicByline(a.author)}</strong>
        {a.publishedAt&&<time dateTime={new Date(a.publishedAt).toISOString()}>{date(editionDay(destination,new Date(a.publishedAt)))}</time>}
        <span>{t('Проверено','Checked')} <time dateTime={a.checkedAt}>{date(a.checkedAt)}</time></span>
      </div>
      {a.disclosure&&<p className="border-l-2 border-ochre pl-3 mt-4 text-sm font-medium">{a.disclosure}</p>}
      {(overdue||a.eventPast||a.eventStatus==='cancelled'||a.eventStatus==='postponed')&&<p className="rounded-card bg-mist p-4 mt-4 text-ochre font-semibold">
        {a.eventStatus==='cancelled'
          ?t('Мероприятие отменено организатором.','This event has been cancelled by the organizer.')
          :a.eventStatus==='postponed'
            ?t('Дата мероприятия перенесена. Сверьтесь с официальным источником.','This event has been postponed. Check the official source.')
            :a.eventPast
              ?t('Событие завершилось','This event has ended')
              :t('Информация требует повторной проверки. Сверьтесь с первоисточниками.','This guide is due for review. Check the original sources before acting.')}</p>}
    </header>
    {lead&&<Asset media={lead} lang={locale} lead/>}
    <div className="max-w-[68ch] mx-auto mt-7 leading-relaxed">
      {(a.event||a.cost||a.venue||a.organizer||a.ageRange||freeEvent||needsReg||mapHref)&&<section className="rounded-card p-5 bg-brand-50 mb-6 space-y-2 text-body">
        {a.event&&<p className="font-semibold text-ink">{date(a.event.startsAt)}{a.event.endsAt!==a.event.startsAt?' – '+date(a.event.endsAt):''} · {destination==='phuket'?'UTC+7':'UTC+8'}</p>}
        {a.venue&&<p>{a.venue}{a.area?' · '+areaLabel(a.area,t):''}</p>}
        {a.organizer&&<p>{t('Организатор','Organizer')}: <strong className="text-ink">{a.organizer}</strong></p>}
        {(freeEvent||a.cost)&&<p className={freeEvent?'font-semibold text-confirmed':''}>{freeEvent?t('Вход свободный (бесплатно)','Free admission'):a.cost}</p>}
        {(a.ageRange||needsReg)&&<p className="text-sm text-muted">
          {[a.ageRange?`${t('Возраст','Age')}: ${a.ageRange}`:'',needsReg?t('Требуется предварительная регистрация','Advance registration required'):''].filter(Boolean).join(' · ')}
        </p>}
        {a.kind==='event'&&a.event&&!a.eventPast&&!overdue&&!sensitive&&<EventTripButton article={a} locale={locale}/>}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {mapHref&&<a className="ed-link" href={mapHref} target="_blank" rel="noopener noreferrer" onClick={()=>editionAction(destination,'map',a)}><MapPin size={17}/>{t('Открыть на карте','Open on map')}</a>}
          {a.event?.startsAt&&!a.eventPast&&<button type="button" className="ed-link" aria-pressed={inCalendar} onClick={()=>toggleReminder({itemKey:key,title:a.title,date:a.event!.startsAt.slice(0,10),href:lifestyleArticleUrl(a),kind:'event'})}>
            <Calendar size={17}/>{inCalendar?t('В моём календаре','In my calendar'):t('Добавить в мой план','Add to my plan')}
          </button>}
          {a.organizer&&<button type="button" className="ed-link" aria-pressed={followingOrganizer} onClick={()=>toggleFollowOrganizer(a.organizer!)}>
            <UserCheck size={17}/>{followingOrganizer?t('Вы подписаны на организатора','Following organizer'):t('Подписаться на организатора','Follow organizer')}
          </button>}
        </div>
      </section>}
      <div lang={a.locale} className="space-y-5 text-lg text-body">
        {a.body.split(/\n\s*\n/).map((p,i)=>p.startsWith('## ')?<h2 key={i} className="text-2xl text-ink font-bold mt-8">{p.slice(3)}</h2>:<p className="whitespace-pre-line" key={i}>{p}</p>)}
      </div>
      {a.media.filter(m=>m!==lead).map((m,i)=><div key={i}><Asset media={m} lang={locale}/></div>)}
      {a.correction&&<p className="mt-6 border-l-2 border-brand pl-3 text-body"><strong>{t('Уточнение','Correction')} · </strong>{a.correction}</p>}
      <h2 className="mt-9 text-xl font-bold">{t('Источники','Sources')}</h2>
      <ul>{a.sources.filter(s=>safeLifestyleUrl(s.url)).map((s,i)=><li key={i}><a href={s.url} className="ed-link underline underline-offset-4" target="_blank" rel="noopener noreferrer">{s.title}<ArrowUpRight size={16}/></a></li>)}</ul>
      {links.length>0&&<nav className="bg-mist rounded-card my-6 p-5" aria-label={t('Связанные разделы','Related marketplace categories')}>
        <h2 className="text-xl font-bold">{t('Спланируйте следующий шаг','Plan your next step')}</h2>
        <p className="mt-1 text-sm text-body">{t('Уточняйте цены и наличие в каталоге. При бронировании myUNO может получить комиссию.','Check prices and availability in the catalogue. myUNO may earn a commission on bookings.')}</p>
        <div className="flex flex-wrap gap-3 mt-4">{links.map(link=>link&&<a className="ed-link rounded-card bg-white border border-line px-4" key={link.href} href={link.href} onClick={()=>editionAction(destination,link.href.includes('become-partner')?'supply':'market',a)}>{link.label} →</a>)}</div>
      </nav>}
      <div className="flex flex-wrap gap-x-5 mt-5 border-t border-line py-2 text-sm">
        <a className="ed-link" href={buildAdminWhatsAppUrl(t('Уточнение к статье','Correction to')+' '+url)}>{t('Сообщить об изменении','Report a change')} ↗</a>
        <a className="ed-link" href={'https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(url)}>{t('Поделиться в LinkedIn','Share on LinkedIn')} ↗</a>
      </div>
    </div>
  </article>;
}
