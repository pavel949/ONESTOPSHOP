import {useEffect,useState} from 'react';
import {onAuthStateChanged,signInWithPopup} from 'firebase/auth';
import {auth,googleProvider} from '../firebase';
import IslandLibrary from './IslandLibrary';
import {useLanguage} from '../i18n';
import {lifestyle,type LifestylePageId} from '../domain/lifestyle';
import {safetyUrl} from './Safety';
import LifestyleReader from './LifestyleReader';

const stripes = [
  ['weekend','Куда сходить','Things to do','Маршруты, места и идеи на выходные.','Itineraries, places and weekend ideas.'],
  ['food','Еда и местные места','Food & local spots','Что попробовать и как спланировать ужин.','What to try and how to plan a local meal.'],
  ['family','Семья и школы','Families & schools','Школы, садики и будни с детьми.','Schools, nurseries and everyday family life.'],
  ['civic','Городская среда','Urban life','Инфраструктура, развитие районов и решения.','Infrastructure, neighbourhood change and practical solutions.'],
  ['news','Новости и открытия','News & openings','Что изменилось и почему это важно.','What has changed and why it matters.'],
  ['owners','Собственникам','Property owners','Спрос, цена и доход от аренды.','Demand, pricing and rental income.'],
] as const;

export default function Lifestyle({page}:{page:LifestylePageId}) {
  const {lang,t}=useLanguage();
  const [uid,setUid]=useState<string|null>(null);
  const [authError,setAuthError]=useState(false);
  useEffect(()=>page==='phuket'?onAuthStateChanged(auth,user=>setUid(user?.emailVerified?user.uid:null)):undefined,[page]);
  const HeroTitle=/\/articles\//.test(location.pathname)?'p':'h1';
  const copy=lifestyle[page];
  const query=(path:string,search:Record<string,string>={})=>path+'?'+new URLSearchParams({lang,...search}).toString();
  const home = query('/', page==='home'?{}:{dest:page});
  const onTab=()=>window.scrollTo({top:0,behavior:'instant'});
  const root='/lifestyle/phuket';
  const guideFilter=(key:string)=>query(root,{section:key})+'#lifestyle-library';
  const sameQuery = new URLSearchParams(location.search);
  useEffect(()=>{
    if(page==='phuket' && (location.hash==='#lifestyle-library'||sameQuery.has('read')||sameQuery.has('section')||sameQuery.has('view'))){
      const library=document.getElementById('lifestyle-library')
      const archive=library?.closest('details')
      if(archive)archive.open=true
      library?.scrollIntoView({block:'start'})
    }
  },[page])
  function changeLanguage(next:'ru'|'en'){
    const params=new URLSearchParams(sameQuery);
    params.set('lang',next);
    return location.pathname+'?'+params.toString();
  }

  return <div className="min-h-screen bg-mist text-ink">
    <header className="bg-white border-b border-line">
      <nav className="mx-auto max-w-6xl px-4 sm:px-8 min-h-14 flex items-center justify-between flex-wrap gap-3" aria-label={t('Навигация Lifestyle','Lifestyle navigation')}>
        <a href={home} className="font-bold text-brand min-h-11 inline-flex items-center">OneStopShop</a>
        <div className="flex items-center gap-3">
          <a href={query('/lifestyle')} className="text-brand min-h-11 inline-flex items-center" aria-current={page==='home'?'page':undefined}>Lifestyle</a>
          <a href={changeLanguage(lang==='ru'?'en':'ru')} className="min-h-11 min-w-11 inline-flex items-center justify-center text-brand font-semibold" aria-label={t('Читать на английском','Read in Russian')}>{lang==='ru'?'EN':'RU'}</a>
        </div>
      </nav>
    </header>
    <main className="max-w-6xl mx-auto px-4 sm:px-8 pb-12">
      <section className="my-5 sm:my-10 rounded-3xl bg-teal-900 text-white px-5 py-7 sm:p-10 break-words">
        <p className="font-semibold text-sm tracking-widest uppercase text-teal-50">{copy.label}</p>
        <HeroTitle className="mt-3 font-display text-3xl sm:text-5xl leading-tight">{t(copy.ru,copy.en)}</HeroTitle>
        <p className="my-4 max-w-2xl text-base sm:text-lg text-teal-50">{t(copy.introRu,copy.introEn)}</p>
        <nav aria-label={t('Острова','Islands')} className="flex gap-2 flex-wrap">
          {(['phuket','bali'] as const).map(id=><a key={id} href={query(lifestyle[id].path)} aria-current={page===id?'page':undefined} className="px-4 min-h-11 inline-flex items-center rounded-full border border-white/60 aria-[current=page]:bg-white aria-[current=page]:text-brand">{lifestyle[id].label}</a>)}
        </nav>
      </section>
      {page==='home' && <div className="grid sm:grid-cols-2 gap-4">
        {(['phuket','bali'] as const).map(id=><article key={id} className="bg-white border border-line rounded-3xl p-5">
          <h2 className="text-xl font-semibold"><a href={query(lifestyle[id].path)}>{lifestyle[id].label} →</a></h2><p className="mt-2 text-muted">{t(lifestyle[id].introRu,lifestyle[id].introEn)}</p>
        </article>)}
      </div>}
      {page!=='home' && <LifestyleReader destination={page} locale={lang}/>}
      {page==='phuket' && <details className="mt-8"><summary className="cursor-pointer text-brand min-h-11">{t('Архив путеводителя Пхукета','Phuket guide archive')}</summary>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-5">
          {stripes.map(([key,ru,en,descRu,descEn])=><a href={guideFilter(key)} key={key} className="min-w-0 rounded-2xl border border-line bg-white p-3 sm:p-4 hover:border-brand focus-visible:outline-brand">
            <strong className="text-brand">{t(ru,en)} →</strong><span className="block text-sm mt-1 text-muted">{t(descRu,descEn)}</span>
          </a>)}
        </div>
        <nav aria-label={t('Виды материалов','Content formats')} className="mb-4 flex gap-2 flex-wrap text-brand">
          <a className="min-h-11 px-3 inline-flex items-center rounded-full bg-white border border-line" href={query(root)+'#lifestyle-library'}>{t('Все материалы','All stories')}</a>
          <a className="min-h-11 px-3 inline-flex items-center rounded-full bg-white border border-line" href={query(root,{view:'photos'})+'#lifestyle-library'}>{t('Фотоподборки','Photo collections')}</a>
          <a className="min-h-11 px-3 inline-flex items-center rounded-full bg-white border border-line" href={query(root,{view:'tools'})+'#lifestyle-library'}>{t('Чек-листы','Checklists')}</a>
          <a className="min-h-11 px-3 inline-flex items-center rounded-full bg-white border border-line" href={safetyUrl(lang)}>{t('Безопасность','Safety')}</a>
        </nav>
        {authError&&<p role="alert">{t('Не удалось войти. Статьи доступны без входа.','Sign-in was unavailable. You can still read the articles.')}</p>}
        <IslandLibrary page uid={uid} editor={false} close={()=>{}} login={()=>{setAuthError(false);void signInWithPopup(auth,googleProvider).catch(()=>setAuthError(true))}}
          explore={(mode,area,vertical)=>{const qs=new URLSearchParams({dest:'phuket',lang,tab:mode==='rent'?'stays':'services'});if(area){qs.set('q',area);if(mode==='rent')qs.set('area',area);}if(vertical)qs.set('svc',vertical);location.assign('/?'+qs);}}
          onNavigate={onTab}/>
      </details>}
    </main>
  </div>;
}