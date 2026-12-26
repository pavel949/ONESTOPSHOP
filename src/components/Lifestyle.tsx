import {editionTrip, withEditionTrip} from '../domain/editionTrip';
import React, {lazy, Suspense, useEffect, useRef, useState} from 'react';
import {onAuthStateChanged,signOut,type User} from 'firebase/auth';
import {Bookmark, ChevronDown, Menu, Search, X, ArrowLeft, ArrowUpRight, Globe2} from 'lucide-react';
import {auth} from '../firebase';
import {AuthModal} from './AuthDialog';
import {useLanguage} from '../i18n';
import {type LifestylePageId} from '../domain/lifestyle';
import {editionHref, editionFilters, routeState, editionLink, type Language} from '../domain/edition';
import {supplierHref} from '../domain/invite';
import {aboutHref} from '../domain/about';
import {buildAdminWhatsAppUrl} from '../utils/contactRouting';
import {Brand} from './Brand';
import {safetyUrl} from './Safety';
import LifestyleReader from './LifestyleReader';
import './lifestyle.css';

const IslandLibrary = lazy(()=>import('./IslandLibrary'));

export default function Lifestyle({page}:{page:LifestylePageId}) {
  const {lang}=useLanguage();
  const ru=lang==='ru';
  const t=(a:string,b:string)=>ru?a:b;
  const dest=page==='home'?'phuket':page;
  const {params,slug,topic,archive}=routeState(location.pathname,location.search);
  const trip=editionTrip(params,dest);
  const edition=editionHref(dest,lang,'',trip);
  const hash=location.hash;
  const [alternates,setAlternates]=useState<Partial<Record<Language,string>>>({});
  const [library,setLibrary]=useState(()=>dest==='phuket'&&!slug&&(
    params.has('read')||params.has('view')||hash==='#lifestyle-library'));
  const [showSearch,setShowSearch]=useState(false);
  const menu=useRef<HTMLDialogElement>(null);
  const searchField=useRef<HTMLInputElement>(null);
  const directGuide=useRef(library).current;
  const home='/?'+new URLSearchParams({lang,dest});
  const other=ru?'en':'ru';
  const switchUrl=new URL(location.href);
  switchUrl.searchParams.set('lang',other);
  if(slug&&alternates[other]) switchUrl.pathname='/lifestyle/'+dest+'/articles/'+alternates[other];
  const canSwitch=!slug||!!alternates[other];

  useEffect(()=>{
    if (page==='home') history.replaceState(history.state,'','/lifestyle/phuket'+location.search+location.hash);
    const onHash=()=>{if(!slug&&dest==='phuket'&&location.hash==='#lifestyle-library')setLibrary(true)};
    window.addEventListener('hashchange',onHash);
    return ()=>window.removeEventListener('hashchange',onHash);
  },[page,slug,dest]);
  useEffect(()=>{if(showSearch)searchField.current?.focus()},[showSearch]);
  const nav=['stays','experiences','services','property'].map(k=>editionLink(k,dest,lang,'',trip)!);
  const searchAction=editionHref(dest,lang,slug?'':topic,new URLSearchParams(),archive).split('?')[0];
  const searchName=t('Поиск по журналу','Search Lifestyle');
  return <div className="edition min-h-screen bg-white text-ink">
    <header className="border-b border-line bg-white">
      <div className="edition-width edition-mast flex gap-2 sm:gap-4 items-center">
        <a className="font-extrabold text-sm sm:text-xl tracking-tight inline-flex items-center min-h-11" href={home}><Brand/></a>
        <a className="hidden min-[365px]:inline-flex items-center font-semibold text-sm sm:text-lg tracking-tight mr-auto" href={edition}>Lifestyle</a>
        <nav className="hidden lg:flex items-center gap-6 xl:gap-8 text-sm font-medium" aria-label={t('Маркетплейсы','Marketplaces')}>
          {nav.map(n=><a href={n.href} key={n.href}>{n.label}</a>)}
        </nav>
        <div className="ml-auto flex items-center text-sm">
          <button className="ed-icon" aria-label={searchName} aria-controls="edition-search" aria-expanded={showSearch} onClick={()=>setShowSearch(!showSearch)}>
            {showSearch?<X size={21}/>:<Search size={21}/>}
          </button>
          {canSwitch?<a href={switchUrl.pathname+switchUrl.search+switchUrl.hash} hrefLang={other}
            className="ed-icon gap-1 font-semibold text-brand" aria-label={t('Читать на английском','Read in Russian')}>
            <Globe2 className="hidden sm:inline" size={16}/>{other.toUpperCase()}</a>:
            <span className="mx-2 font-medium text-muted">{lang.toUpperCase()}</span>}
          {dest==='phuket'&&<a className="ed-icon font-bold text-danger" href={safetyUrl(lang)}>SOS</a>}
          <button type="button" className="ed-icon" aria-label={t('Меню','Menu')} onClick={()=>menu.current?.showModal()}><Menu size={21}/></button>
        </div>
      </div>
      <form role="search" id="edition-search" hidden={!showSearch} action={searchAction}
        onKeyDown={e=>{if(e.key==='Escape')setShowSearch(false)}} className="edition-width pb-4">
        <div className="flex items-center gap-2">
          <input type="hidden" name="lang" value={lang}/>
          {Array.from(trip).map(([k,v])=><input type="hidden" key={k} name={k} value={v}/>)}
          {!slug&&Array.from(editionFilters(params)).filter(([k])=>k!=='q').map(([k,v])=><input type="hidden" key={k} name={k} value={v}/>)}
          <input ref={searchField} type="search" name="q" maxLength={100} aria-label={searchName} defaultValue={params.get('q')||''}
            placeholder={t('Район, тема или место','Area, subject or place')} className="min-w-0 flex-1 p-3 rounded-ctl border border-line bg-mist"/>
          <button className="px-5 min-h-12 rounded-ctl bg-brand text-white font-semibold">{t('Найти','Search')}</button>
        </div>
      </form>
      <dialog ref={menu} className="m-auto rounded-sheet p-6 backdrop:bg-black/40 bg-white text-ink w-[min(26rem,95vw)] max-h-[88dvh]" aria-label={t('Меню','Menu')}>
        <div className="flex items-center justify-between text-lg text-brand font-bold"><Brand/>
          <button type="button" className="ed-icon" onClick={()=>menu.current?.close()} aria-label={t('Закрыть','Close')}><X size={20}/></button>
        </div>
        <nav className="flex flex-col font-medium divide-y divide-line">
          {[{href:edition,label:t('Журнал','Journal')}, {href:edition+'&saved=1',label:t('Сохранено','Saved stories')},...nav,
            {href:home,label:t('На главную','Home')},
            {href:aboutHref('about',lang),label:t('О myUNO','About myUNO')},
            {href:buildAdminWhatsAppUrl('myUNO Lifestyle'),label:t('Помощь в WhatsApp','WhatsApp support')}]
            .map(item=><a key={item.href} className="py-3" href={item.href}>{item.label}</a>)}
        </nav>
      </dialog>
    </header>
    <main className="edition-width">
      {!directGuide && <LifestyleReader destination={dest} locale={lang} setAlternates={setAlternates}/>}
      {!slug&&topic!=='events'&&dest==='phuket'&&<>
        {directGuide?<div className="py-5 max-w-3xl mx-auto">
          <a href={edition} className="inline-flex gap-2 items-center min-h-11 font-semibold text-brand"><ArrowLeft size={17}/>Phuket Lifestyle</a>
          <h1 className="sr-only">{t('Путеводитель по Пхукету','Phuket guide')}</h1>
          <GuideLibrary lang={lang}/>
        </div>:<details open={library} onToggle={event=>setLibrary(event.currentTarget.open)}
          className="border-y border-line py-4 mt-10" id="guide-archive">
          <summary className="flex items-center gap-3 cursor-pointer min-h-11 font-semibold text-brand">
            <Bookmark size={18}/>{t('Архив путеводителя Пхукета','Phuket guide archive')}<ChevronDown className="ml-auto" size={18}/>
          </summary>
          {library&&<GuideLibrary lang={lang}/>}
        </details>}
      </>}
    </main>
    <footer className="bg-mist border-t border-line mt-10 sm:mt-16 text-sm">
      <div className="edition-width py-8 grid md:grid-cols-2 gap-7">
        <div><a className="font-extrabold text-xl tracking-tight" href={home}><Brand/></a>
          <p className="text-body text-base mt-3">{t('С поддержкой команды на месте.','Make life abroad feel local.')}</p>
          <a href={aboutHref('team',lang)} className="ed-link">{t('Наша команда','Meet the team')} <ArrowUpRight size={15}/></a>
        </div>
        <div>
          <h2 className="text-lg font-bold">{t('Поделиться новостью или предложением','Contribute to the edition')}</h2>
          <p className="mt-2 text-body">{t('Редакция проверяет материалы. Размещение на платформе не гарантирует публикацию.','Editors review submissions independently. A listing does not guarantee editorial coverage.')}</p>
          <div className="flex flex-wrap gap-x-5">
            <a className="ed-link" href={buildAdminWhatsAppUrl(t('Тема для myUNO Lifestyle','Story suggestion for myUNO Lifestyle'))}>{t('Предложить тему','Send a tip')}</a>
            <a className="ed-link" href={supplierHref(dest,lang,'stays')}>{t('Разместить жильё','List a home')}</a>
            <a className="ed-link" href={supplierHref(dest,lang,'managed')}>{t('Для управляющих компаний','List a portfolio')}</a>
            <a className="ed-link" href={supplierHref(dest,lang,'services')}>{t('Предложить услугу','List a service')}</a>
          </div>
        </div>
      </div>
    </footer>
  </div>;
}

function GuideLibrary({lang}:{lang:Language}) {
  const [authUser,setAuthUser]=useState<User|null>(null);
  const [uid,setUid]=useState<string|null>(null);
  const [authOpen,setAuthOpen]=useState(false);
  const t=(a:string,b:string)=>lang==='ru'?a:b;
  useEffect(()=>onAuthStateChanged(auth,user=>{
    setAuthUser(user);
    setUid(user?.emailVerified?user.uid:null);
  }),[]);
  const scroll=()=>requestAnimationFrame(()=>document.getElementById('lifestyle-library')?.scrollIntoView({block:'start'}));
  return <div className="pt-3">
    <nav className="flex flex-wrap gap-x-5" aria-label={t('Виды материалов','Guide formats')}>
      {['','photos','tools'].map((id,i)=><a key={id} className="ed-link" href={editionHref('phuket',lang)+(id?'&view='+id:'')+'#lifestyle-library'}>
        {t(['Все гиды','Фотоподборки','Чек-листы'][i],['All guides','Photo collections','Checklists'][i])}</a>)}
    </nav>
    <Suspense fallback={<p role="status">{t('Загружаем гиды…','Loading guides…')}</p>}>
      <IslandLibrary page uid={uid} editor={false} close={()=>{}} login={()=>setAuthOpen(true)}
        explore={(mode,area,vertical)=>{const qs=new URLSearchParams({dest:'phuket',lang,tab:mode==='rent'?'stays':'services'});if(area){qs.set('q',area);if(mode==='rent')qs.set('area',area);}if(vertical)qs.set('svc',vertical);location.assign(withEditionTrip('/?'+qs,mode==='rent'?editionTrip(new URLSearchParams(location.search),'phuket','stays'):new URLSearchParams()));}}
        onNavigate={scroll}/>
    </Suspense>
    <AuthModal
      open={authOpen}
      unverifiedUser={authUser&&!authUser.emailVerified?authUser:null}
      onClose={()=>setAuthOpen(false)}
      onVerified={u=>{setAuthUser(u);setUid(u.uid);}}
      onSignOut={async()=>{await signOut(auth);setAuthUser(null);setUid(null);}}
    />
  </div>;
}
