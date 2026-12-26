import { useGuides } from '../services/guidesLive';
import {editionTrip, withEditionTrip} from '../domain/editionTrip';
import React, {useState, useEffect, useRef, lazy, Suspense} from 'react';
import {Archive, ArrowRight, Bookmark, SlidersHorizontal, MapPin} from 'lucide-react';
import {lifestyleGuides} from '../domain/lifestyleGuides';
import {editionDay, editionFilters, editionHref, eventHref, eventCategories, eventStartKey, formats, guideItem, isArticle, matchItem,
  readableDate, routeState, sectionIds, sections, storyItem, withinPeriod, type Item, type Section} from '../domain/edition';
import {editionAction, sensitiveArticle, rememberStory, restoreStory, savedItems, savedKey} from '../domain/editionActions';
import {safeLifestyleUrl, type LifestyleArticle} from '../domain/lifestyle';
import {EventSubmission} from './LifestyleEventIntake';
import EditionSearchResults from './EditionSearchResults';
import {areaChoices, phuketDistricts} from '../domain/areaNames';
import LifestyleArticlePage, {type EditionProps, SaveStory} from './LifestyleArticlePage';
import {LifestylePublishedIssues} from './LifestyleIssueDesk';

const EventMap=lazy(()=>import('./LifestyleEventMap'));
type Books={saved:string[];toggle:(key:string,article?:LifestyleArticle)=>void};

export default function LifestyleReader(props:EditionProps) {
  const {destination,locale}=props;
  const {params,slug,topic,archive}=routeState(location.pathname,location.search);
  const [saved,setSaved]=useState(()=>savedItems(destination));
  const [error,setError]=useState(false);
  const toggle:Books['toggle']=(key,a)=>{
    const remove=saved.includes(key);
    const next=remove?saved.filter(v=>v!==key):[key,...saved].slice(0,100);
    try {localStorage.setItem(savedKey(destination),JSON.stringify(next))}
    catch {setError(true);return}
    setError(false);
    setSaved(next);
    if(!remove)editionAction(destination,'save',a);
  };
  const back=editionHref(destination,locale,topic,params,archive||params.get('from')==='archive');
  return <>
    {error&&<p role="alert">{locale==='ru'?'Браузер не разрешил сохранение.':'Your browser blocked saving on this device.'}</p>}
    {slug?<LifestyleArticlePage {...props} slug={slug} back={back} saved={saved} toggle={toggle}/>:
      <Feed {...props} saved={saved} toggle={toggle}/>}
  </>;
}

const shortTopics:Record<Section,[string,string]>={
  today:['Выходные','Weekend'], food:['Еда','Food'], things:['Досуг','Activities'],
  areas:['Районы','Areas'], living:['Жизнь','Living'],
};
function responsiveLabel(full:string,short:string){
  return <><span className="ed-wide-label">{full}</span><span className="ed-small-label">{short}</span></>;
}

function Feed({destination,locale,saved,toggle}:EditionProps&Books) {
  const {params,topic,archive}=routeState(location.pathname,location.search);
  const filters=editionFilters(params);
  const events=topic==='events'&&!archive;
  const bookmarks=filters.has('saved');
  const list=archive||!!topic||!!filters.size;
  const day=editionDay(destination);
  const [stories,setStories]=useState<Item[]>([]);
  const {rows:guideRows}=useGuides();
  const [next,setNext]=useState<string|null>(null);
  const [request,setRequest]=useState({cursor:''});
  const [status,setStatus]=useState<'loading'|'failed'|'ready'>('loading');
  const [showMap,setShowMap]=useState(false);
  const [showFilters,setShowFilters]=useState(false);
  const restored=useRef(false);
  const topicRail=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const rail=topicRail.current;
    const active=rail?.querySelector<HTMLAnchorElement>('a[aria-current]');
    if(rail && active && active.offsetLeft+active.offsetWidth>rail.clientWidth)
      rail.scrollLeft=active.offsetLeft-(rail.clientWidth-active.offsetWidth)/2;
  },[topic]);
  const ru=locale==='ru', idx=ru?0:1;
  const t=(a:string,b:string)=>ru?a:b;
  const trip=editionTrip(params,destination);
  const home=editionHref(destination,locale,'',trip);
  const all=t('Все материалы','All stories');
  const name=destination==='phuket'?t('Пхукет','Phuket'):t('Бали','Bali');
  const archived=t('Архив','Archive');
  const savedTitle=t('Сохранено','Saved');
  const query=filters.get('q');
  const label=(s:string)=>s==='events'?t('Афиша событий','Events calendar'):sectionIds.includes(s as Section)?sections[s as Section][idx]:s;
  useEffect(()=>{
    editionAction(destination,'edition');
  },[destination]);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    setStatus('loading');
    const search=new URLSearchParams({lang:locale,limit:'50'});
    if(archive)search.set('archive','1');
    if(request.cursor)search.set('cursor',request.cursor);
    if(topic)search.set('section',topic);
    filters.forEach((v,k)=>{if(k!=='saved')search.set(k,v)});
    void (async()=>{
      const res=await fetch('/api/lifestyle/'+destination+'/articles?'+search,{signal});
      if(!res.ok)throw Error();
      const data=await res.json();
      if(!Array.isArray(data.articles))throw Error();
      const page:Item[]=data.articles.filter((a:unknown)=>isArticle(a,destination,locale)).map(storyItem);
      if(signal.aborted)return;
      setStories(previous=>Array.from(new Map([...(request.cursor?previous:[]),...page].map(s=>[s.key,s])).values()));
      setNext(typeof data.nextCursor==='string'&&data.nextCursor!==request.cursor?data.nextCursor:null);
      setStatus('ready');
    })().catch(()=>{if(!signal.aborted)setStatus('failed')});
    return ()=>controller.abort();
  },[destination,locale,archive,request,topic,filters.toString()]);
  useEffect(()=>{
    if(status==='loading'||restored.current)return;
    const previous=history.state?.editionReturn;
    if(status==='ready'&&next&&previous?.pages>Math.ceil(stories.length/50)&&stories.length>0){
      setRequest({cursor:next});return;
    }
    const frame=requestAnimationFrame(()=>{restoreStory();restored.current=true});
    return ()=>cancelAnimationFrame(frame);
  },[status,next,stories]);
  const guides=destination==='phuket'&&!archive&&!events?lifestyleGuides(locale,guideRows).map(guideItem):[];
  const items=[...stories,...guides];
  const visible=items.filter(item=>(!bookmarks||saved.includes(item.key))&&matchItem(item,topic,filters,day,destination));
  if(events)visible.sort((a,b)=>eventStartKey(a.article!)-eventStartKey(b.article!)||a.key.localeCompare(b.key));
  if(bookmarks)visible.sort((a,b)=>saved.indexOf(a.key)-saved.indexOf(b.key));
  const lead=visible.find(i=>i.image&&i.article&&!i.article.eventPast) || visible.find(i=>i.image) || visible[0];
  const checkedToday=lead?.article?.checkedAt===day;
  const title=events?name+' · '+label('events'):query?(ru?'«'+query+'»':'“'+query+'”'):archive?archived:bookmarks?savedTitle:topic?label(topic):
    checkedToday?name+t(' сегодня',' Today'):name;
  const compactDate=new Intl.DateTimeFormat(ru?'ru-RU':'en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  const card=(i:Item,variant='tile')=>{
    const a=i.article;
    const url=new URL(i.href,location.origin);
    if(a){
      filters.forEach((v,k)=>url.searchParams.set(k,v));
      if(topic)url.searchParams.set('topic',topic);
      if(archive)url.searchParams.set('from','archive');
    }
    const lead=variant==='cover';
    const format=formats[a?.kind||'guide']?.[idx];
    const stamp=a?.event?.startsAt || (a?.publishedAt && Number.isFinite(new Date(a.publishedAt).getTime()) ? editionDay(destination,new Date(a.publishedAt)) : '');
    const date=readableDate(stamp,locale,destination);
    // Compare years at the destination, even when an event crosses midnight in UTC.
    const localDay=date ? editionDay(destination,new Date(stamp)) : '';
    const shortDate=!a?.event && localDay && localDay.slice(0,4)===day.slice(0,4)
      ? compactDate.format(new Date(localDay)).replace(/\.$/,'') : date;
    return <article key={i.key} data-edition-item={i.key} data-story-id={a?.id} data-guide-id={i.guideId}
      className={'ed-story ed-'+variant+(i.image?'':' ed-text')}>
      <a href={withEditionTrip(url.pathname+url.search+url.hash,trip)} onClick={()=>rememberStory(i.key,Math.ceil(stories.length/50))}>
        {i.image&&<span className="ed-photo"><img alt={i.alt||''} src={i.image} loading={lead?'eager':'lazy'} fetchPriority={lead?'high':'auto'}/></span>}
        <div className="ed-info">
          <div className="ed-kicker">
            {responsiveLabel(label(i.section),shortTopics[i.section][idx])}
            {a?.eventPast ? ' · '+t('Завершено','Ended') : date
              ? <> · <time dateTime={stamp} aria-label={date}>{responsiveLabel(date,shortDate)}</time></>
              : format && ' · '+format}
          </div>
          <h2>{i.title}</h2>
          {variant!=='brief'&&<p>{i.summary}</p>}
          {events&&a&&<div className="mt-2 flex flex-wrap gap-2 text-sm text-muted">
            {a.venue&&<span>{a.venue}</span>}{i.area&&<span>{i.area}</span>}
            {a.cost&&<span>{a.cost}</span>}
            {(a.tags||[]).filter(tag=>Object.hasOwn(eventCategories,tag)).map(tag=>
              <span key={tag}>{eventCategories[tag as keyof typeof eventCategories][idx]}</span>)}
            {withinPeriod(i,'family',day,destination)&&<span>{t('С детьми','With kids')}</span>}
            {withinPeriod(i,'free',day,destination)&&<span>{t('Бесплатно','Free')}</span>}
          </div>}
          {a?.disclosure&&<small className="block mt-2">{a.disclosure}</small>}
        </div>
      </a>
      {(lead||events)&&a?.mapUrl&&safeLifestyleUrl(a.mapUrl)&&!a.eventPast&&!sensitiveArticle(a)&&<a href={a.mapUrl}
        className="ed-map" target="_blank" rel="noopener noreferrer" onClick={()=>editionAction(destination,'map',a)}>
        <MapPin size={17}/>{t('Карта','Map')}</a>}
      <SaveStory saved={saved.includes(i.key)} toggle={()=>toggle(i.key,a)} lang={locale} compact/>
    </article>;
  };
  const remaining=visible.filter(i=>i!==lead);
  const briefs:Item[]=[];
  const unique=(i:Item)=>i.image!==lead?.image&&!briefs.some(b=>b.image===i.image);
  const pick=(i?:Item)=>{if(i&&!briefs.includes(i)&&briefs.length<3)briefs.push(i)};
  remaining.filter(i=>i.article).slice(0,3).forEach(i=>pick(i));
  if(!stories.length)pick(remaining.find(i=>i.guideId==='surin'));
  for(const s of ['food','areas','living','things']){
    if(!briefs.some(i=>i.section===s))pick(remaining.find(i=>i.section===s&&unique(i)));
  }
  const rest=remaining.filter(i=>!briefs.includes(i));
  const highlights=(choices:Item[])=>choices.sort((a,b)=>Number(!unique(a))-Number(!unique(b)));
  const groups:[string,Item[],string][]=[
    [t('Свежие материалы','Latest stories'),rest.filter(i=>i.article),editionHref(destination,locale,'',trip,true)],
    [t('Планы на день','Plan a day out'),rest.filter(i=>i.guideId&&['today','food','things'].includes(i.section)),home+'#guide-archive'],
    [label('areas'),highlights(rest.filter(i=>i.guideId&&i.section==='areas')),editionHref(destination,locale,'areas',trip)],
    [label('living'),highlights(rest.filter(i=>i.guideId&&i.section==='living')),editionHref(destination,locale,'living',trip)],
  ];
  const option=(k:string,title:string,values:string[],display=(s:string)=>s)=>{
    const current=filters.get(k)||'';
    const choices=Array.from(new Set([...values,current].filter(Boolean)));
    return choices.length>0&&<label className="flex flex-col gap-1 min-w-0 flex-1 text-sm font-medium">{title}
      <select name={k} className="rounded-ctl bg-white border border-line p-2 min-h-11" defaultValue={current}>
        <option value="">{t('Все','All')}</option>{choices.map(v=><option key={v} value={v}>{display(v)}</option>)}
      </select>
    </label>;
  };
  const timings:Record<string,string>={today:t('Сегодня','Today'),tomorrow:t('Завтра','Tomorrow'),weekend:t('В выходные','This weekend'),
    free:t('Бесплатно','Free'),family:t('С детьми','With kids'),indoor:t('В помещении','Indoors'),accessible:t('Безбарьерный доступ','Accessible'),reservation:t('По записи','Reservation required')};
  const audienceNames:Record<string,string>={family:t('Семьи','Families'),owner:t('Собственники','Owners'),resident:t('Жители','Residents'),visitor:t('Гости','Visitors')};
  const areas=areaChoices([...items.map(i=>i.area),...(events&&destination==='phuket'?phuketDistricts:[])],t);
  const quick=Object.keys(timings).filter(k=>items.some(i=>withinPeriod(i,k,day,destination)));
  const eventLink=(changes:Record<string,string>)=>{
    const next=new URLSearchParams(params);
    for(const [key,value] of Object.entries(changes)){if(value)next.set(key,value);else next.delete(key);}
    return eventHref(destination,locale,next);
  };
  const results=archive||topic||filters.size;
  const navTitle=t('Рубрики','Sections');
  const archiveHref=editionHref(destination,locale,'',trip,true);
  return <>
    <div className="ed-head flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h1>{title}</h1>
        <p className="text-muted text-sm mt-1">{results?name+' · Lifestyle':readableDate(day,locale,destination,true)}</p>
      </div>
      <div className="flex items-center gap-2 sm:gap-5 text-sm">
        <a href={home+'&saved=1'} className="ed-icon gap-2" aria-label={savedTitle}><Bookmark size={19}/><span className="hidden sm:block">{savedTitle}</span></a>
        <a href={archiveHref} className="ed-icon gap-2" aria-label={archived}><Archive size={19}/><span className="hidden sm:block">{archived}</span></a>
      </div>
    </div>
    <nav aria-label={navTitle} className="ed-topics">
      <div ref={topicRail}>
        <a href={eventHref(destination,locale,trip)} aria-current={events?'page':undefined}>{t('Афиша','Events')}</a>
        <a href={home} aria-label={all} aria-current={!list?'page':undefined}>{responsiveLabel(all,t('Все','All'))}</a>
        {sectionIds.map(s=><a key={s} href={editionHref(destination,locale,s,trip)} aria-label={label(s)}
          data-edition-topic={s} aria-current={s===topic?'page':undefined}>{responsiveLabel(label(s),shortTopics[s][idx])}</a>)}
      </div>
      {!events&&<button className="ed-icon" aria-label={t('Фильтры','Filters')} aria-expanded={showFilters}
        onClick={()=>setShowFilters(!showFilters)}><SlidersHorizontal size={19}/></button>}
    </nav>
    {events&&<section className="rounded-card border border-line p-4 mt-4 space-y-3" aria-label={t('Фильтры афиши','Event filters')}>
      <nav className="flex flex-wrap gap-2" aria-label={t('Когда','When')}>
        {['','today','tomorrow','weekend'].map(period=><a key={period} href={eventLink({when:period,eventDate:''})}
          aria-current={!filters.has('eventDate')&&(filters.get('when')||'')===period?'page':undefined}
          className={'min-h-11 inline-flex items-center rounded-ctl px-3 border border-line font-semibold text-sm '+(!filters.has('eventDate')&&(filters.get('when')||'')===period?'bg-brand text-white':'bg-white text-ink')}>
          {period?timings[period]:t('Предстоящие','Upcoming')}</a>)}
      </nav>
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
        <input type="hidden" name="lang" value={locale}/>
        {Array.from(trip).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}
        {['q','when','family','free','indoor'].filter(k=>filters.has(k)).map(k=><input key={k} type="hidden" name={k} value={filters.get(k)!}/>)}
        <label className="flex flex-col gap-1 text-sm font-medium">{t('Дата','Date')}
          <input type="date" name="eventDate" min={day} defaultValue={filters.get('eventDate')||''}
            className="rounded-ctl bg-white border border-line p-2 min-h-11"/>
        </label>
        {option('area',t('Район','Area'),areas.map(([id])=>id),v=>areas.find(([id])=>id===v)?.[1]||v)}
        {option('eventCategory',t('Категория','Category'),Object.keys(eventCategories),v=>eventCategories[v as keyof typeof eventCategories]?.[idx]||v)}
        <button className="min-h-11 rounded-ctl bg-brand text-white font-semibold">{t('Применить','Apply')}</button>
      </form>
      <nav className="flex flex-wrap gap-2" aria-label={t('Особенности','Features')}>
        {['family','free','indoor'].map(flag=><a key={flag} href={eventLink({[flag]:filters.has(flag)?'':'1'})}
          aria-current={filters.has(flag)?'true':undefined}
          className={'min-h-11 inline-flex items-center rounded-ctl px-3 border border-line text-sm font-semibold '+(filters.has(flag)?'bg-brand text-white':'bg-white text-ink')}>
          {timings[flag]}</a>)}
        <a className="ed-link min-h-11" href={eventHref(destination,locale,trip)}>{t('Сбросить','Reset')}</a>
      </nav>
    </section>}
    {showFilters&&!events&&<form className="mt-4 rounded-card bg-mist p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
      <input type="hidden" name="lang" value={locale}/>
      {Array.from(trip).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}
      {['q','saved'].map(k=>filters.has(k)&&<input key={k} type="hidden" name={k} value={filters.get(k)!}/>)}
      {option('area',t('Район','Area'),areas.map(([id])=>id),v=>areas.find(([id])=>id===v)?.[1]||v)}
      {option('kind',t('Формат','Format'),items.map(i=>i.article?.kind||'guide'),v=>formats[v]?.[idx]||v)}
      {option('when',t('Планы','Plans'),quick,v=>timings[v]||v)}
      {option('audience',t('Для кого','Audience'),items.flatMap(i=>i.article?.audience||[]),v=>audienceNames[v]||v)}
      <button className="min-h-11 rounded-ctl bg-brand text-white font-semibold">{t('Применить','Apply')}</button>
    </form>}
    {list&&<div className="flex flex-wrap gap-x-4 items-center my-3 text-sm text-body">
      {status==='ready'&&!query&&<span>{t('Показано','Showing')} · {visible.length}</span>}
      {!events&&Array.from(filters.entries()).filter(([k])=>!['q','saved'].includes(k)).map(([k,v])=>{
        const subset=new URLSearchParams(params);subset.delete(k);
        return <a key={k} href={editionHref(destination,locale,topic,subset,archive)} className="ed-link">
          {k==='kind'?formats[v]?.[idx]||v:k==='when'?timings[v]:k==='audience'?audienceNames[v]||v:k==='eventCategory'?eventCategories[v as keyof typeof eventCategories]?.[idx]||v:['family','free','indoor'].includes(k)?timings[k]:v} ×</a>
      })}
      <a href={home} className="ed-link ml-auto">{t('К выпуску','Back to edition')} →</a>
    </div>}
    {events&&<div className="flex gap-3 my-3">
      <button className="ed-link min-h-11" aria-pressed={showMap} onClick={()=>setShowMap(!showMap)}><MapPin size={17}/>{showMap?t('Скрыть карту','Hide map'):t('События на карте','Events on map')}</button>
    </div>}
    {events&&showMap&&<Suspense fallback={<p role="status">{t('Загружаем карту…','Loading map…')}</p>}><EventMap items={visible} destination={destination} locale={locale}/></Suspense>}
    {query&&<EditionSearchResults items={visible} destination={destination} locale={locale} q={query}/>}
    {list?<div className="ed-grid">{visible.map(i=>card(i))}</div>:lead&&
      <div className="ed-splash">
        <div className="ed-lead">
          {card(lead,'cover')}
          <nav className="ed-quick" aria-label={t('Подобрать по планам','Choose a plan')}>
            {<a href={eventHref(destination,locale,new URLSearchParams({...Object.fromEntries(trip),when:'today'}))}>{t('Афиша сегодня','Events today')}</a>}
            {quick.filter(k=>k!=='today').slice(0,3).map(k=><a key={k} href={home+'&when='+k}>{timings[k]}</a>)}
            {destination==='phuket'&&<a href={editionHref(destination,locale,'areas',trip)}>{t('Выбрать район','Choose an area')} <ArrowRight size={15}/></a>}
          </nav>
        </div>
        {briefs.length>0&&<aside>
          <h2 className="font-bold text-xl tracking-tight">{t('Ещё в выпуске','More to explore')}</h2>
          {briefs.map(i=>card(i,'brief'))}
        </aside>}
      </div>}
    {status==='failed'?<div role="status" className="flex justify-between items-center gap-3 mt-5 bg-mist px-4 py-1.5 rounded-card text-sm text-body">
      <span>{t('Не удалось загрузить свежие публикации.','Latest stories could not be loaded.')}</span>
      <button className="ed-link" onClick={()=>setRequest({...request})}>{t('Повторить','Retry')}</button>
    </div>:status==='loading'?<p className="py-4 text-muted" role="status">{t('Загружаем публикации…','Loading stories…')}</p>:
      !visible.length&&<p className="py-10 text-body" role="status">
        {events?t('На выбранную дату и по этим фильтрам подтверждённых событий пока нет. Измените фильтры или дату.','No verified events match these dates and filters yet. Try another date or selection.'):bookmarks?t('Здесь появятся материалы, сохранённые на этом устройстве на русском языке.','Save English stories on this device to read them here.'):
          next?t('В этой части выпуска совпадений нет.','No matches on this page.'):t('Материалов по этому запросу пока нет.','No stories match this selection yet.')}
      </p>}
    {!list&&groups.map(([title,items,link])=>items.length>0&&<section key={title} className="ed-section">
      <div className="flex justify-between items-center gap-3 mb-4">
        <h2 className="text-2xl sm:text-3xl tracking-tight font-bold">{title}</h2>
        {items.length>3&&<a className="ed-link text-sm" href={link}>{t('Все','View all')} <ArrowRight size={16}/></a>}
      </div>
      <div className="ed-grid">{items.slice(0,3).map(i=>card(i))}</div>
    </section>)}
    {list&&status==='ready'&&next&&<button className="ed-link mt-5" onClick={()=>setRequest({cursor:next})}>{t('Показать ещё','Load more')}</button>}
    {events&&<div id="submit-event"><EventSubmission destination={destination} locale={locale}/></div>}
    {!list&&status==='ready'&&<LifestylePublishedIssues destination={destination} locale={locale}/>}
  </>;
}
