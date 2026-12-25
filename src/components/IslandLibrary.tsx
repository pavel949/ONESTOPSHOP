import { responsive } from '../utils/responsiveImage';
import {lifestyleFilter,lifestyleRank,lifestyleTopic} from '../domain/lifestyle';
import {EmergencySource, emergencyPhones, safetyCopy} from './Safety';
import {LocalTranslation} from './LocalTranslation';
import {openCenter} from '../domain/resolution';
import {guideDestination,guideLinkLabel} from '../domain/guides';
import React, { useEffect, useState, useRef } from 'react';
import {
  arrayRemove,
  arrayUnion,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import {useLanguage} from '../i18n';
import {indexEntry,FieldGuide,type ReaderActions,type IndexEntry} from './FieldGuide';
import { beaches } from '../data/islandGuides';
import {
  areas,
  kinds,
  topics,
  selectGuides,
  airportDistance,
  safeLink,
  keyFor,
  phuketDay,
  type Guide,
} from '../domain/guides';
import { serviceHref, shownServices } from '../data/phuketServices';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { useGuides } from '../services/guidesLive';
import { chapters } from '../domain/situations';
import { GuideText } from './GuideText';
import { BangGuide } from './BangGuide';
import { GuideEditor } from './GuideEditor';
const format = (ms: number) =>
  new Date(ms).toLocaleString('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  });
const current = () => new URL(location.href).searchParams.get('read');
const button =
  'rounded-full border border-line bg-white text-brand font-medium px-4 py-2 min-h-11 hover:border-brand';
const photo = (s: string) => safeLink(s) || /^\/guides\/[a-z]+\.webp$/.test(s);
export default function IslandLibrary({
  uid,
  editor,
  login,
  close, panels, explore, situation, page = false, onNavigate,
}: ReaderActions & {
  uid: string | null;
  editor: boolean;
  login: () => void;
  close: () => void;
  page?: boolean;
  onNavigate?: () => void;
}) {
  const {lang,t}=useLanguage()
  const i=lang==='ru'?0:1
  const initial=lifestyleFilter(new URL(location.href));
  const [category,choose]=useState('')
  const [includeRussian,setIncludeRussian]=useState(false)
  const previousCard=useRef<string>('')
  const pendingFocus=useRef(false)
  const heading=useRef<HTMLHeadingElement>(null);
  const names:Record<string,string>={'Все темы':'Topic','Все районы':'Area','Все форматы':'Format','Сортировка':'Sort by','По обновлению':'Last updated','По дате выхода':'Published','По названию':'Title','Подписки':'Following'}
  function label(value:string){
    if(!i)return value
    for(const [keys,values] of [
      [areas,'All Phuket|Bang Tao / Layan|Kamala|Surin|Nai Yang|Thep Krasattri|Patong|Karon|Kata|Kata Noi|Mai Khao|Nai Thon|Nai Harn|Rawai|Chalong|Phuket Town|Cape Panwa|Kathu|Wichit|Koh Kaew'],
      [topics,'Areas|Emergency help|Healthcare|Relocation|Schools|Buying a home|Renting|Owners|Business|Events|Transport|Leisure|Documents|Legislation|Yachts|Restaurants|Delivery'],
      [kinds,'Article|Video|Collection|Development plans|Area guide|Playbook|News|Rule change|Directory']
    ] as const)if(keys.includes(value))return values.split('|')[keys.indexOf(value)]||value
    return names[value]||value
  }
  const modal = useRef<HTMLDialogElement>(null);
  const {rows,offline} = useGuides();
  const [id, pick] = useState(current() ?? '');
  const [text, search] = useState(page?initial.q:''),
    [topic, filter] = useState(page&&!['news','civic'].includes(initial.group)?lifestyleTopic(initial.group):''),
    [area, locate] = useState(''),
    [kind, show] = useState(page&&initial.group==='news'?'Новость':page&&initial.group==='civic'?'Планы развития':''),
    [sort, order] = useState('По обновлению');
  const [following, follow] = useState<string[]>([]);
  const [status, say] = useState(''),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!uid) {
      follow([]);
      return;
    }
    return onSnapshot(
      doc(db, 'guideReaders', uid, 'destinations', 'phuket'),
      (s) => follow(s.data()?.following ?? []),
      () => say(t('Не удалось получить подписки.','Could not load subscriptions.')),
    );
  }, [uid]);
  useEffect(() => {
    if(editor||page)return
    const trigger=document.activeElement
    const d=modal.current
    d?.showModal()
    return ()=>{d?.close();if(trigger instanceof HTMLElement)trigger.focus({preventScroll:true})}
  }, [editor,page]);
  useEffect(()=>{
    if(!page)return;
    const onPop=()=>{
      const next=current()??'';
      if(next===id)return;
      pendingFocus.current=true;
      pick(next);
    };
    window.addEventListener('popstate',onPop);
    return ()=>window.removeEventListener('popstate',onPop);
  },[page,id]);
  useEffect(()=>{
    if(editor||(!pendingFocus.current&&(!page||!id)))return;
    pendingFocus.current=false;
    const frame=requestAnimationFrame(()=>{
      const container:HTMLElement|null=page?heading.current?.closest('section')??null:modal.current
      if(!container||container.closest('details:not([open])'))return
      const target=(!id||id==='all')&&previousCard.current
        ? container.querySelector<HTMLButtonElement>('[data-guide-card="'+CSS.escape(previousCard.current)+'"]')
        : null
      const focus=target??(page?heading.current:container.querySelector<HTMLElement>('header button'))
      focus?.focus({preventScroll:true})
      if(target)target.scrollIntoView({block:'nearest'})
      else if(page)container.scrollIntoView({block:'start'})
    })
    return ()=>cancelAnimationFrame(frame)
  },[editor,page,id])
  function open(next: string) {
    if(next)previousCard.current=next
    pendingFocus.current=true
    const u = new URL(location.href);
    if(next||!page)u.searchParams.set('read',next||'all');else u.searchParams.delete('read');
    if(page){
      if(text)u.searchParams.set('q',text);else u.searchParams.delete('q');
      u.hash='lifestyle-library';
      if(u.href!==location.href)history.pushState(history.state,'',u);
      if(next)onNavigate?.();
    }else history.replaceState(history.state,'',u);
    say('');
    pick(next);
    modal.current?.scrollTo(0, 0);
  }
  async function toggle(key: string) {
    if (!uid) return login();
    const remove = following.includes(key);
    wait(true);
    say(t('Сохраняем…','Saving…'));
    try {
      await setDoc(
        doc(db, 'guideReaders', uid, 'destinations', 'phuket'),
        {
          following: remove ? arrayRemove(key) : arrayUnion(key),
          updated: serverTimestamp(),
        },
        { merge: true },
      );
      say(
        remove
          ? t('Подписка отменена','Unfollowed')
          : t('Новые материалы появятся в разделе «Подписки».','New articles will appear in Following.'),
      );
    } catch {
      say(
        t('Не удалось сохранить подписку. Проверьте соединение и повторите попытку.','Could not save your subscription. Check your connection and try again.'),
      );
    } finally {
      wait(false);
    }
  }
  if (editor) return <GuideEditor rows={rows} />;
  const entries=rows.map(g=>indexEntry(g,i))
  const selected=entries.find(g=>g.id===id)
  const panel=panels && Object.hasOwn(panels,id)?panels[id]:null
  const searchable=entries.map(g=>({...g,body:[g.body,label(g.topic),label(g.kind),label(g.area)].join(' ')}))
  const inLanguage=!i||includeRussian ? searchable : searchable.filter(g=>g.local)
  const scoped=inLanguage.filter(g=>(!category||g.article?.category===category)&&(!page||initial.view!=='photos'||photo(g.image))&&(!page||initial.view!=='tools'||(g.article?.checklist.length??0)>0));
  const found=selectGuides(scoped,text,topic,area,kind,sort,following) as IndexEntry[];
  if(page&&text.trim()&&sort==='По обновлению')found.sort((a,b)=>lifestyleRank(b.title,text)-lifestyleRank(a.title,text));
  const sub = (key: string) => (
    <button type="button"
      className={button}
      key={key}
      disabled={busy}
      aria-pressed={following.includes(key)}
      onClick={() => toggle(key)}
    >
      {following.includes(key) ? t('Отписаться','Unfollow') : t('Подписаться','Follow')} · {label(key)}
    </button>
  );
  const content = (<div className="p-4 md:p-7 space-y-4 text-sm break-words">
        {offline && (
          <p>{t('Показываем доступные материалы. Обновления пока не получены.','Showing saved guides. Updates are pending.')}</p>
        )}
        {status && <p role="status">{status}</p>}
        {panel ?? (selected ? (
          <>
            {selected.article ? <div key={id}>
              <FieldGuide article={selected.article} image={selected.image} i={i} go={(mode,query,vertical)=>{close();explore?.(mode,query,vertical)}}/>
            </div>:<Article g={rows.find(g=>g.id===selected.id)!} i={selected.local?i:0} name={selected.local?label:value=>value} />}
            <div className="flex gap-2 flex-wrap">
              {keyFor(selected).map(sub)}
            </div>
            <p>
              {t('Подписки доступны после входа. Новые материалы появятся в вашей ленте на сайте.','Sign in to follow topics and see new articles here.')}
            </p>
            <Related g={selected} />
          </>
        ) : id && id !== 'all' ? (
          <p>
            {t('Материал пока недоступен. Проверьте соединение или откройте список гидов.','Guide unavailable. Check your connection or browse all guides.')}
          </p>
        ) : (
          <>
            <h3 className="text-2xl font-semibold">{t('Что вы хотите узнать?','Free Phuket guides')}</h3>
            {!page&&<button type="button" className="text-left rounded-ctl bg-brand-50 p-4 w-full text-brand" onClick={()=>{close();openCenter()}}><b>{t('Решение спорных ситуаций →','Resolution centre →')}</b><span className="block">{t('Депозит, ДТП, отмена или качество услуг. Как действовать и куда обратиться.','Get help with deposits, accidents, cancellations and service issues.')}</span></button>}
            <div className="flex flex-wrap gap-2">
              {[['areas','Районы','Areas'],['move','Переезд','Moving'],['living','Быт','Daily life']].map(([key,ru,en])=>{
                const active=key==='areas'?kind==='Район':category===key
                return <button type="button" key={key} className={button+' aria-pressed:bg-brand aria-pressed:text-white'} aria-pressed={active}
                  onClick={()=>{show(!active&&key==='areas'?'Район':'');choose(!active&&key!=='areas'?key:'');filter('');locate('');order('По обновлению')}}>{t(ru,en)}</button>
              })}
              <a className="p-3 underline" href="/phuket/guides">
                {t('Все статьи','All articles · RU')}
              </a>
            </div>
            {i===1&&searchable.some(g=>!g.local)&&<label className="flex items-center gap-2 min-h-11 cursor-pointer">
              <input type="checkbox" checked={includeRussian} onChange={e=>setIncludeRussian(e.target.checked)} className="size-5 accent-brand"/>
              {t('Показывать также материалы на русском','Include Russian-language guides')}
            </label>}
            <input
              className="w-full min-h-12 border border-line rounded-ctl p-3 text-base bg-white"
              aria-label={t('Поиск по гидам','Search guides')}
              placeholder={t('Например, школа или Бангтао','Try school or Bang Tao')}
              value={text}
              onChange={(e) => search(e.target.value)}
            />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {(
                [
                  ['Все темы', topics, topic, filter],
                  ['Все районы', areas, area, locate],
                  ['Все форматы', kinds, kind, show],
                  [
                    'Сортировка',
                    [
                      'По обновлению',
                      'По дате выхода',
                      'По названию',
                      'Подписки',
                    ],
                    sort,
                    order,
                  ],
                ] as const
              ).map(([caption, options, value, change]) => (
                <label className="min-w-0" key={caption}>
                  {label(caption)}
                  <select
                    className="block border border-line bg-white rounded-ctl p-2 w-full min-h-11 text-base"
                    value={value}
                    onChange={(e) => {if(change===show)choose('');change(e.target.value)}}
                  >
                    {caption !== 'Сортировка' && <option value="">{t('Все','All')}</option>}
                    {options.map((o) => (
                      <option key={o} value={o}>{label(o)}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="flex gap-2 flex-wrap">
              {topic && sub(topic)}
              {area && sub(area)}
              <button type="button" className={button} onClick={() => order('Подписки')}>
                {t('Подписки ·','Following ·')} {following.length}
              </button>
              <button type="button"
                className="underline p-2"
                onClick={() => {
                  say('');
                  filter('');
                  search('');
                  locate('');
                  choose('');show('');setIncludeRussian(false);
                  order('По обновлению');
                }}
              >
                {t('Сбросить','Reset')}
              </button>
            </div>
            {sort === 'Подписки' && (
              <div className="flex gap-2 flex-wrap">
                {following.filter((k) => k !== topic && k !== area).map(sub)}
                {!following.length && (
                  <p>
                    {t('Выберите тему или район и нажмите «Подписаться». Новые статьи будут появляться здесь.','Follow a topic or area to see new articles here.')}
                  </p>
                )}
              </div>
            )}
            {!found.length && (
              <p>
                {t('По вашему запросу пока нет материалов. Попробуйте убрать один из фильтров или','No guides found. Remove a filter or')}{' '}
                <a
                  className="underline"
                  href={buildAdminWhatsAppUrl(t('Хочу задать вопрос о Пхукете','I have a question about Phuket.'))}
                >
                  {t('напишите нам','contact us')}
                </a>
                .
              </p>
            )}
            <p role="status" className="font-semibold text-base">{t('Материалы ·','Results ·')} {found.length}</p>
            <div className="grid sm:grid-cols-2 gap-4">
              {found.map((g) => (
                <button type="button"
                  key={g.id}
                  data-guide-card={g.id}
                  onClick={() => open(g.id)}
                  className="text-left bg-white rounded-ctl overflow-hidden border border-line hover:border-brand flex flex-col"
                >
                  {photo(g.image) && (
                    <img
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      alt=""
                      className="aspect-[16/9] object-cover w-full"
                      {...responsive(g.image, '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')}
                    />
                  )}
                  <span className="p-4 space-y-2 block">
                    <span className="text-brand">
                      {g.kind === 'Район'
                        ? t('Районы Пхукета','Phuket areas')
                        : label(g.topic) + ' · ' + label(g.kind)}{g.local?'':' · RU'}
                    </span>
                    <strong className="block text-lg leading-snug">
                      {g.article&&!i&&g.kind==='Район'?g.area:g.title}
                    </strong>
                    <span className="line-clamp-2 text-muted leading-relaxed">{g.summary}</span>
                    <span className="block text-muted">
                      {g.article?.checklist.length?t('Чек-лист','Checklist')+' · '+g.article.checklist.length+' →':g.updated?t('Обновлено','Updated')+' '+format(g.updated):t('Открыть гид','Open guide')+' →'}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {situation&&<div className="flex flex-wrap gap-2">{chapters.map(({id:key,ru,en})=><button type="button" key={key} className={button} onClick={()=>{close();situation(key)}}>{t(ru,en)} →</button>)}</div>}
          </>
        ))}
      </div>);
  if(page)return <section id="lifestyle-library" className="min-w-0 scroll-mt-8 bg-white rounded-card border border-line">
    <div className="px-4 pt-5 md:px-7">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold focus-visible:outline-brand">{t('Практические гиды по Пхукету','Practical Phuket guides')}</h2>
      {!!id&&id!=='all'&&<button type="button" className={button+' mt-3'} onClick={()=>open('')}>{t('← Все материалы','← All guides')}</button>}
    </div>{content}
  </section>;
  return (
    <dialog
      ref={modal}
      aria-label={t('Всё о Пхукете','Explore Phuket')}
      onCancel={close}
      className="m-auto p-0 guide-library bg-mist text-ink w-full max-w-5xl h-[94dvh] rounded-card backdrop:bg-black/50 overflow-y-auto"
    >
      <header className="sticky top-0 z-10 bg-white border-b flex items-center justify-between gap-2 px-4 py-2">
        {id && id !== 'all' ? (
          <button type="button" className={button} onClick={() => open('')}>
            {t('← Все гиды','← All guides')}
          </button>
        ) : (
          <h2 className="font-semibold">{t('Всё о Пхукете','Explore Phuket')}</h2>
        )}
        <button type="button" className="min-h-11 underline" onClick={close}>
          {t('Закрыть','Close')}
        </button>
      </header>
      {content}
    </dialog>
  );
}
function Article({ g, i, name }: { g: Guide; i: 0 | 1; name: (value: string) => string; key?: string }) {
  const {locale,t}=useLanguage();
  const text=i&&g.en?g.en:g;
  const beach = beaches[g.id];
  return (
    <article lang={i?'en':'ru'} className="max-w-3xl mx-auto space-y-4">
      <p>
        {name(g.topic)} · {name(g.area)} · {name(g.kind)}
      </p>
      <h2 className="text-3xl font-semibold">{text.title}</h2>
      {g.updated>0&&<p>
        {t('Опубликовано','Published')} {format(g.published)} · {t('Обновлено','Updated')} {format(g.updated)} · {t('время Пхукета','Phuket time')}
      </p>}
      {!!g.review && g.review <= phuketDay(Date.now()) && (
        <p className="bg-ochre-50 p-3">
          {t('Материал требует обновления. Уточните условия перед тем, как принять решение.','This guide is due for a review. Check the details before you decide.')}
        </p>
      )}
      {g.topic === 'Экстренная помощь' && (
        <aside className="space-y-2 rounded-card border border-danger/30 p-3">
          <p className="font-semibold text-danger">{safetyCopy(locale,'urgent')}</p>
          <div className="flex gap-2 flex-wrap">
            {emergencyPhones.map(([number,key])=><a key={number} className={button} href={'tel:'+number}>
              {safetyCopy(locale,key)} · {number}
            </a>)}
          </div>
          <EmergencySource locale={locale}/>
        </aside>
      )}
      {photo(g.image) && (
        <img
          className="w-full rounded-card max-h-72 object-cover"
          alt={text.title}
          referrerPolicy="no-referrer"
          src={g.image}
        />
      )}
      {beach && (
        <div>
          {g.image === '/guides/' + g.id + '.webp' && (
            <p className="text-xs">
              {t('Фото','Photo')} ·{' '}
              <a
                className="underline"
                href={'https://commons.wikimedia.org/wiki/File:' + beach[3]}
              >
                {beach[4]}
              </a>{' '}
              ·{' '}
              {beach[5] ? (
                <a
                  className="underline"
                  href={
                    'https://creativecommons.org/licenses/' + beach[5] + '/'
                  }
                >
                  CC {beach[5].toUpperCase()}
                </a>
              ) : (
                t('Общественное достояние','Public domain')
              )}{' '}
              · {t('WebP, кадрирование','WebP crop')}
            </p>
          )}
          <p className="mt-3">
            {t('По прямой от аэропорта, км:','Straight-line distance from the airport, km:')} {airportDistance(beach[0], beach[1])}.{' '}
            <a
              className="underline"
              target="_blank"
              rel="noopener noreferrer"
              href={
                'https://www.google.com/maps/dir/?api=1&origin=8.1132,98.3169&destination=' +
                beach[0] +
                ',' +
                beach[1]
              }
            >
              {t('Построить маршрут от аэропорта','Directions from the airport')}
            </a>
          </p>
        </div>
      )}
      <LocalTranslation text={text.body}/>
      <GuideText key={g.id+i} id={g.id} body={text.body} lang={i?'en':'ru'}/>
      <a
        className="underline block"
        href={'/phuket/guides/' + encodeURIComponent(g.id)}
      >
        {t('Открыть отдельную страницу','Open as a separate page')}
      </a>
      {safeLink(g.source) && (
        <a
          className="underline block"
          href={g.source}
          target="_blank"
          rel="noopener noreferrer"
        >
          {i?'Source':guideLinkLabel(g.id)} · {new URL(g.source).hostname}
        </a>
      )}
      {safeLink(g.video) && (
        <a
          className="underline block"
          href={g.video}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('Посмотреть видео','Watch the video')} · {new URL(g.video).hostname}
        </a>
      )}
      <a
        className="block p-4 bg-brand text-white rounded-card text-center"
        href={buildAdminWhatsAppUrl(
          t('Помогите разобраться. Мой вопрос по материалу','I have a question about the guide') + ' «' + text.title + '»',
        )}
      >
        {t('Задать вопрос команде в WhatsApp','Ask the team on WhatsApp')}
      </a>
    </article>
  );
}
function Related({ g }: { g: Guide }) {
  const {t}=useLanguage();
  const target = guideDestination(g.topic);
  const services = shownServices().filter((s) =>
    g.services.split(',').includes(s.leaf),
  );
  const district =
    beaches[g.id]?.[2] ??
    (
      {
        'Бангтао / Лаян': 'Bangtao',
        Найянг: 'Nai Yang',
        Тепкрасаттри: 'Thep Krasattri',
      } as Record<string, string>
    )[g.area];
  return (
    <>
      {target && <a className="block py-3 text-brand underline" href={target[0]}>{t('Перейти в каталог','Open the catalogue')} →</a>}
      {services.length > 0 && (
        <section>
          <h3 className="font-bold text-lg">{t('Услуги по теме','Services for this')}</h3>
          {services.map((s) => (
            <div key={s.id} className="border rounded-card p-4 my-2 bg-white">
              <b>{t(s.ru, s.en)}</b>
              <p>{t(s.detailRu, s.detailEn)}</p>
              <a
                className="underline inline-block py-2"
                href={serviceHref(s.path)}
              >
                {t('Открыть в каталоге','Open in the catalogue')} →
              </a>
            </div>
          ))}
        </section>
      )}
      {(district ||
        (['Аренда', 'Покупка жилья'].includes(g.topic) &&
          g.area === areas[0])) && (
        <BangGuide
          section="homes"
          destinationId="phuket"
          district={district ?? 'all'}
        />
      )}
    </>
  );
}
