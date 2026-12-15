import {ManagedHomes,managed} from './ManagedHomes'
import {LayantaraHero} from './LayantaraHero'
import {DevelopmentSummary,DevelopmentContact} from './Development'
import React, { useState } from 'react';
import { useLanguage } from '../i18n';
import { directions, homes } from '../data/bangGuide';
import type { BangCard } from '../data/bangTypes';
import { ProfileFields, GuideRequest } from './BangGuide';
import { GuideContact } from './GuideContact';

export function useResidence(id: string | null | undefined, region: string) {
  const context = React.useContext(GuideContact);
  if (!id || region !== 'phuket') return;
  const item = homes.find(
    (h) => h.id === id || context?.linkedProject?.(h.id)?.propertyId === id,
  );
  if (!item) return;
  const link = context?.linkedProject?.(item.id);
  return { item, linked: link?.propertyId };
}

export default function ResidenceLanding({
  item,
  back,
}: {
  item: BangCard;
  back: () => void;
}) {
  const { lang, locale, t } = useLanguage();
  const openDevelopments = React.useContext(GuideContact)?.openDevelopments;
  const [returning, setReturning] = React.useState(false);
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setReturning(Boolean(window.history.state?.fromCatalogue)));
    return () => cancelAnimationFrame(frame);
  }, [item.id]);
  const catalog = !returning && item.development && openDevelopments;
  const [selection,setSelection]=useState("")
  const [slide, show] = useState(0);
  const [intent, choose] = useState<'rent' | 'buy'>(item.development?'buy':'rent');
  const [zoom, expand] = useState(false);
  const resort=item.id==='layantara-villa-resort'
  const image = item.images[slide];
  const move = (n: number) =>
    show((slide + n + item.images.length) % item.images.length);
  return (
    <article className="space-y-6 pb-24 min-w-0">
      <button type="button" onClick={catalog || back} className="text-teal-800 min-h-11">
        ← {returning ? t('К результатам поиска','Back to results') : catalog ? t('Новостройки','New developments') : t('Все комплексы', 'All residences')}
      </button>
      {resort?<LayantaraHero gallery={()=>{show(0);expand(true)}}/>:<>
      <header>
        <p className="text-sm text-teal-800 mb-2">
          {t('Пхукет', 'Phuket')} ·{' '}
          {item.area === 'Bangtao'
            ? t('Банг-Тао / Лаян', 'Bang Tao / Layan')
            : item.area}
        </p>
        <h1 className="font-semibold text-2xl md:text-4xl tracking-tight">
          {item.name}
        </h1>
        {item.development&&<p className="mt-2 text-sm font-medium text-brand">{t('Новостройка','New development')} · {item.development.tenures.join(' / ')} · {t('Планируемая передача ключей','Target handover')} {item.development.handoverQuarter.replace(/(\d+)-Q(\d)/,lang==='ru'?'$2 кв. $1':'Q$2 $1')}</p>}
      </header>
      {item.development && <DevelopmentSummary item={item}/>}
      <section className="grid gap-2 grid-cols-2 lg:grid-cols-4 rounded-2xl overflow-hidden">
        {item.images.slice(0, 5).map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={() => {
              show(i);
              expand(true);
            }}
            className={'relative ' + (i === 0 ? 'col-span-2 row-span-2' : item.development&&i!==4&&i!==1?'hidden lg:block':'')}
          >
            <img
              className="w-full h-full aspect-[3/2] object-cover"
              loading={i ? 'lazy' : 'eager'}
              src={src}
              alt={item.name + ' · ' + (i + 1)}
            />
            {i === 4 && (
              <span className="absolute inset-0 bg-black/45 text-white flex justify-center items-center font-medium">
                {t('Все фото', 'All photos')} · {item.images.length}
              </span>
            )}
          </button>
        ))}
      </section>
      </>}
      {item.development&&<nav className="flex gap-2 flex-wrap" aria-label={item.name}>
        {Object.entries({plans:t('Планировки','Floor plans'),prices:t('Цены','Prices'),broker:t('Сравнить предложения','Compare offers'),terms:t('Условия покупки','Purchase terms'),location:t('Построить маршрут','Directions'),media:t('Видео и 360°','Videos & 360°'),...(item.sourceDefaults?.construction?{progress:t('Ход строительства','Construction progress')}:{}),documents:t('Документы застройщика','Developer documents'),consult:t('Запросить просмотр','Request viewing')}).map(([id,label])=>
         <button key={id} type="button" className={'min-h-11 px-4 rounded-xl text-sm font-semibold '+(id==='consult'?'bg-brand text-white':'bg-mist text-brand')} onClick={()=>{
          const section=document.getElementById(id)
          if(section instanceof HTMLDetailsElement)section.open=true
          section?.scrollIntoView({block:'start'})
         }}>{label}</button>)}
      </nav>}
      {zoom && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => expand(false)}
          className="m-auto rounded-xl overflow-hidden bg-black text-white max-w-[96vw]"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') move(-1);
            if (e.key === 'ArrowRight') move(1);
          }}
        >
          <img
            className="max-h-[75vh] max-w-full object-contain"
            src={image}
            alt={item.name}
          />
          <div className="flex justify-between items-center p-2">
            <button
              type="button"
              aria-label={t('Назад', 'Previous')}
              className="size-12"
              onClick={() => move(-1)}
            >
              ←
            </button>
            {slide + 1} / {item.images.length}
            <button
              type="button"
              aria-label={t('Далее', 'Next')}
              className="size-12"
              onClick={() => move(1)}
            >
              →
            </button>
            <button type="button" className="p-3" onClick={() => expand(false)}>
              {t('Закрыть', 'Close')}
            </button>
          </div>
        </dialog>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)] items-start">
        <div className="space-y-5 min-w-0">
          <h2 className="text-xl font-semibold">
            {t('О комплексе', 'Overview')}
          </h2>
          <p>{t(item.description,item.en)}</p>
          <div className="flex flex-wrap gap-2">
            {(lang === 'ru' ? item.tags : item.tagsEn.map(x=>t(x,x))).map((tag) => (
              <span
                className="text-sm rounded-full px-3 py-2 bg-teal-50 text-teal-900"
                key={tag}
              >
                {tag}
              </span>
            ))}
          </div>
          <a
            id="location" style={{scrollMarginTop:144}}
            href={directions(item)}
            target="_blank"
            rel="noreferrer"
            className="block scroll-mt-36 rounded-xl p-4 border hover:border-teal-700"
          >
            {item.address}
            <span className="block mt-2 text-teal-800">
              {t('Построить маршрут', 'Directions')} ↗
            </span>
          </a>
          {resort && <div className="grid grid-cols-5 gap-1.5">{item.images.slice(0,5).map((src,i)=>
            <button type="button" key={src} className="rounded-lg overflow-hidden" onClick={()=>{show(i);expand(true)}}>
              <img src={src} alt={item.name+' · '+(i+1)} loading="lazy" className="w-full aspect-square object-cover"/>
            </button>)}</div>}
          <ManagedHomes project={item.id}/>
          <ProfileFields item={item} onChoice={setSelection} />
          {!item.development&&!resort&&<><h2 className="text-lg font-semibold">
            {t('Правила проживания', 'House rules')}
          </h2>
          <p>
            {t(
              'Правила комплекса пока не опубликованы. До бронирования уточните минимальный срок аренды, условия заселения, размещение с животными, парковку и доступ к бассейну.',
              'Rules have not yet been published. Ask about minimum stays, check-in, pets, parking and pool access before booking.',
            )}
          </p></>}
        </div>
        <aside id="consult" className="rounded-2xl p-4 border space-y-3 lg:sticky lg:top-32 scroll-mt-36">
          {resort?<><h2 className="font-semibold text-xl">{t('Связаться с курортом','Contact the resort')}</h2><p>{t('Укажите предпочтения по кроватям и возраст детей. Если нужно несколько вилл рядом, мы проверим их расположение.','Tell us your bedding preferences and children’s ages. If you need several villas together, we’ll check their locations.')}</p></>:item.development?<DevelopmentContact item={item} selection={selection}/>:<>
          <h2 className="font-semibold text-xl">
            {t('Предложения в комплексе', 'Listings')}
          </h2>
          <div className="grid grid-cols-2 bg-stone-100 rounded-xl p-1">
            {(['rent', 'buy'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className="rounded-lg min-h-11 aria-pressed:bg-teal-800 aria-pressed:text-white"
                aria-pressed={k === intent}
                onClick={() => choose(k)}
              >
                {k === 'rent' ? t('Аренда', 'Rent') : t('Покупка', 'Buy')}
              </button>
            ))}
          </div>
          <p className="text-sm">
            {intent === 'rent' && managed.some(u=>u.project===item.id)
              ? t('Выберите квартиру в разделе апартаментов или отправьте общий запрос.', 'Choose an apartment or send a general enquiry.')
              : intent === 'rent'
              ? t(
                  'Пока нет опубликованных вариантов аренды. Укажите даты и число гостей.',
                  'No rentals listed yet. Send your dates and guest count.',
                )
              : t(
                  'Пока нет опубликованных предложений продажи. Укажите бюджет и число спален.',
                  'No sale listings yet. Send your budget and bedroom count.',
                )}
          </p>
          </>}
          <GuideRequest selection={selection} item={item} intent={intent} />
        </aside>
      </div>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">
          {t('Другие комплексы на Пхукете', 'More residences in Phuket')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {homes
            .filter((h) => h.id !== item.id)
            .slice(0, 3)
            .map((h) => (
              <a
                href={
                  '?lang=' + locale + '&tab=stays&view=projects&project=' + h.id
                }
                key={h.id}
              >
                <img
                  alt=""
                  loading="lazy"
                  src={h.images[0]}
                  className="aspect-[2/1] w-full rounded-xl object-cover mb-2"
                />
                {h.name}
              </a>
            ))}
        </div>
      </section>
    </article>
  );
}
