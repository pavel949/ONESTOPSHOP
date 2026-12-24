import { useGuides } from '../services/guidesLive';
import {editionTrip, withEditionTrip} from '../domain/editionTrip';
import React, {useState, useEffect, useRef} from 'react';
import {Archive, ArrowRight, Bookmark, SlidersHorizontal, MapPin} from 'lucide-react';
import {lifestyleGuides} from '../domain/lifestyleGuides';
import {editionDay, editionFilters, editionHref, formats, guideItem, isArticle, matchItem,
  readableDate, routeState, sectionIds, sections, storyItem, withinPeriod, type Item, type Section} from '../domain/edition';
import {editionAction, sensitiveArticle, rememberStory, restoreStory, savedItems, savedKey} from '../domain/editionActions';
import {safeLifestyleUrl, type LifestyleArticle} from '../domain/lifestyle';
import EditionSearchResults from './EditionSearchResults';
import {areaChoices} from '../domain/areaNames';
import LifestyleArticlePage, {type EditionProps, SaveStory} from './LifestyleArticlePage';
import {LifestylePublishedIssues} from './LifestyleIssueDesk';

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
  const bookmarks=filters.has('saved');
  const list=archive||!!topic||!!filters.size;
  const day=editionDay(destination);
  const [stories,setStories]=useState<Item[]>([]);
  const {rows:guideRows}=useGuides();
  const [next,setNext]=useState<string|null>(null);
  const [request,setRequest]=useState({cursor:''});
  const [status,setStatus]=useState<'loading'|'failed'|'ready'>('loading');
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
  const label=(s:string)=>sectionIds.includes(s as Section)?sections[s as Section][idx]:s;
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
  },[destination,locale,archive,request,query]);
  useEffect(()=>{
    if(status==='loading'||restored.current)return;
    const previous=history.state?.editionReturn;
    if(status==='ready'&&next&&previous?.pages>Math.ceil(stories.length/50)&&stories.length>0){
      setRequest({cursor:next});return;
    }
    const frame=requestAnimationFrame(()=>{restoreStory();restored.current=true});
    return ()=>cancelAnimationFrame(frame);
  },[status,next,stories]);
  const guides=destination==='phuket'&&!archive?lifestyleGuides(locale,guideRows).map(guideItem):[];
  const items=[...stories,...guides];
  const visible=items.filter(item=>(!bookmarks||saved.includes(item.key))&&matchItem(item,topic,filters,day,destination));
  if(bookmarks)visible.sort((a,b)=>saved.indexOf(a.key)-saved.indexOf(b.key));
  const lead=visible.find(i=>i.image&&i.article&&!i.article.eventPast) || visible.find(i=>i.image) || visible[0];
  const checkedToday=lead?.article?.checkedAt===day;
  const title=query?(ru?'«'+query+'»':'“'+query+'”'):archive?archived:bookmarks?savedTitle:topic?label(topic):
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
          {a?.disclosure&&<small className="block mt-2">{a.disclosure}</small>}
        </div>
      </a>
      {lead&&a?.mapUrl&&safeLifestyleUrl(a.mapUrl)&&!a.eventPast&&!sensitiveArticle(a)&&<a href={a.mapUrl}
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
  const areas=areaChoices(items.map(i=>i.area),t);
  const quick=Object.keys(timings).filter(k=>items.some(i=>withinPeriod(i,k,day,destination)));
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
        <a href={home} aria-label={all} aria-current={!list?'page':undefined}>{responsiveLabel(all,t('Все','All'))}</a>
        {sectionIds.map(s=><a key={s} href={editionHref(destination,locale,s,trip)} aria-label={label(s)}
          data-edition-topic={s} aria-current={s===topic?'page':undefined}>{responsiveLabel(label(s),shortTopics[s][idx])}</a>)}
      </div>
      <button className="ed-icon" aria-label={t('Фильтры','Filters')} aria-expanded={showFilters}
        onClick={()=>setShowFilters(!showFilters)}><SlidersHorizontal size={19}/></button>
    </nav>
    {showFilters&&<form className="mt-4 rounded-card bg-mist p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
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
      {Array.from(filters.entries()).filter(([k])=>!['q','saved'].includes(k)).map(([k,v])=>{
        const subset=new URLSearchParams(params);subset.delete(k);
        return <a key={k} href={editionHref(destination,locale,topic,subset,archive)} className="ed-link">
          {k==='kind'?formats[v]?.[idx]||v:k==='when'?timings[v]:k==='audience'?audienceNames[v]||v:v} ×</a>
      })}
      <a href={home} className="ed-link ml-auto">{t('К выпуску','Back to edition')} →</a>
    </div>}
    {query&&<EditionSearchResults items={visible} destination={destination} locale={locale} q={query}/>}
    {list?<div className="ed-grid">{visible.map(i=>card(i))}</div>:lead&&
      <div className="ed-splash">
        <div className="ed-lead">
          {card(lead,'cover')}
          <nav className="ed-quick" aria-label={t('Подобрать по планам','Choose a plan')}>
            {quick.slice(0,4).map(k=><a key={k} href={home+'&when='+k}>{timings[k]}</a>)}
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
        {bookmarks?t('Здесь появятся материалы, сохранённые на этом устройстве на русском языке.','Save English stories on this device to read them here.'):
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
    {!list&&status==='ready'&&<LifestylePublishedIssues destination={destination} locale={locale}/>}
  </>;
}
