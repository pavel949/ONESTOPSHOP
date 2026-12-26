import React, { useMemo, useState } from 'react';
import { ArrowRight, Calendar, MapPin, Ticket } from 'lucide-react';
import type { CatalogOffering } from '../types';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { areaLabel, areaKey } from '../domain/areaNames';
import {
  editionDay,
  readableDate,
  storyItem,
  withinPeriod, eventCategories,
  type Destination,
  type Language,
} from '../domain/edition';
import { lifestyleArticleUrl, safeLifestyleUrl } from '../domain/lifestyle';
import { publishedPrice } from '../domain/catalogPresentation';
import { pickText } from '../domain/localize';
import { usePublishedArticles } from './LifestyleSuggestions';

type AgendaPeriod = 'upcoming' | 'today' | 'tomorrow' | 'weekend' | 'date';

interface EventsAgendaShowcaseProps {
  destinationId: string;
  destinationName: string;
  today: string;
  catalogShows: CatalogOffering[];
  onOpenOffering: (off: CatalogOffering) => void;
  onOpenShows: () => void;
}

export function EventsAgendaShowcase({
  destinationId,
  destinationName,
  today,
  catalogShows,
  onOpenOffering,
  onOpenShows,
}: EventsAgendaShowcaseProps) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const editionDest: Destination = destinationId === 'bali' ? 'bali' : 'phuket';
  const editionLang: Language = lang === 'ru' ? 'ru' : 'en';
  const supportsEditorial = destinationId === 'phuket' || destinationId === 'bali';

  const [period, setPeriod] = useState<AgendaPeriod>('upcoming');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedArea, setSelectedArea] = useState('');

  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('');
  const [flags,setFlags]=useState<string[]>([]);
  const filters=new URLSearchParams({section:'events'});
  if(query.trim())filters.set('q',query.trim());
  if(category)filters.set('eventCategory',category);
  if(period==='date'&&selectedDate)filters.set('eventDate',selectedDate);
  else if(period!=='upcoming'&&period!=='date')filters.set('when',period);
  flags.forEach(flag=>filters.set(flag,'1'));
  const feed=usePublishedArticles(editionDest,200,filters.toString());
  const localDay = useMemo(() => editionDay(editionDest), [editionDest]);

  const editorialEvents = useMemo(() => {
    if (!supportsEditorial) return [];
    return feed.articles
      .filter((a) => !a.eventPast && (a.kind === 'event' || Boolean(a.event?.startsAt)))
      .sort((a, b) => (a.event?.startsAt || '').localeCompare(b.event?.startsAt || ''));
  }, [feed.articles, supportsEditorial]);

  const areaChoices = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of editorialEvents) {
      if (a.area?.trim()) {
        const key = areaKey(a.area);
        if (!map.has(key)) map.set(key, areaLabel(a.area, t));
      }
    }
    return [...map.entries()];
  }, [editorialEvents, t]);

  const activeWhen = period === 'date' ? selectedDate : period === 'upcoming' ? '' : period;

  const visibleEvents = useMemo(() => {
    return editorialEvents.filter((a) => {
      if (selectedArea && areaKey(a.area || '') !== selectedArea) return false;
      if (!activeWhen) return true;
      return withinPeriod(storyItem(a), period==='date'?'today':activeWhen, period==='date'?selectedDate:localDay, editionDest);
    });
  }, [editorialEvents, selectedArea, activeWhen, localDay, editionDest,period,selectedDate]);

  const highlightedShows = useMemo(() => catalogShows.slice(0, 3), [catalogShows]);

  const presets: Array<{ id: Exclude<AgendaPeriod, 'date'>; label: string }> = [
    { id: 'upcoming', label: t('Ближайшие', 'Upcoming') },
    { id: 'today', label: t('Сегодня', 'Today') },
    { id: 'tomorrow', label: t('Завтра', 'Tomorrow') },
    { id: 'weekend', label: t('В выходные', 'This weekend') },
  ];

  const handleDateChange = (value: string) => {
    setSelectedDate(value);
    setPeriod(value ? 'date' : 'upcoming');
  };

  return (
    <div className="space-y-6" data-events-agenda="">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" className="min-w-0 flex-auto border border-line rounded-ctl p-3" maxLength={100} aria-label={t('Поиск событий','Search events')} placeholder={t('Событие, площадка или район','Event, venue or area')} value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label={t('Категория','Category')} className="rounded-ctl border border-line p-3 max-w-full" value={category} onChange={e=>setCategory(e.target.value)}>
          <option value="">{t('Все категории','All categories')}</option>
          {Object.entries(eventCategories).map(([id,label])=><option key={id} value={id}>{label[lang==='ru'?0:1]}</option>)}
        </select>
        {[['family',t('С детьми','With kids')],['free',t('Бесплатно','Free')],['indoor',t('В помещении','Indoors')]].map(([key,label])=><button type="button" key={key} aria-pressed={flags.includes(key)} className="min-h-11 rounded-ctl border border-line px-3 aria-pressed:bg-brand aria-pressed:text-white" onClick={()=>setFlags(prev=>prev.includes(key)?prev.filter(v=>v!==key):[...prev,key])}>{label}</button>)}
        <button type="button" className="min-h-11 underline" onClick={()=>{setFlags([]);setCategory('');setQuery('');setSelectedArea('');handleDateChange('')}}>{t('Сбросить всё','Reset all')}</button>
        <a className="min-h-11 inline-flex items-center text-brand underline" href={'/lifestyle/'+editionDest+'/category/events?lang='+editionLang+'#submit-event'}>{t('Предложить событие','Submit an event')}</a>
      </div>
      <div className="rounded-card border border-line bg-field p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label={t('Выбор периода афиши', 'Choose event timeframe')}
            className="flex flex-wrap items-center gap-1.5"
          >
            {presets.map((preset) => {
              const active = period === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setPeriod(preset.id);
                    setSelectedDate('');
                  }}
                  className={`min-h-11 px-4 rounded-ctl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                    active
                      ? 'bg-brand text-white'
                      : 'bg-mist text-ink hover:bg-brand-50 hover:text-brand'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <label className="inline-flex min-h-11 items-center gap-2 rounded-ctl border border-line bg-mist px-3 text-sm text-ink focus-within:border-brand">
            <Calendar className="size-4 shrink-0 text-ocean" aria-hidden="true" />
            <span className="text-xs font-semibold text-muted whitespace-nowrap">
              {t('Дата', 'Pick date')}
            </span>
            <input
              type="date"
              min={today}
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              aria-label={t('Выбрать дату в афише', 'Choose agenda date')}
              className="bg-transparent text-sm font-semibold text-ink tabular-nums outline-none focus-visible:outline-none cursor-pointer"
            />
          </label>
        </div>

        {areaChoices.length >= 2 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line-soft">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
              <MapPin className="size-3.5 text-ocean" aria-hidden="true" />
              {t('Район:', 'Area:')}
            </span>
            <button
              type="button"
              aria-pressed={!selectedArea}
              onClick={() => setSelectedArea('')}
              className={`min-h-9 px-3 rounded-ctl text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-brand ${
                !selectedArea ? 'bg-brand-50 text-brand' : 'text-muted hover:text-ink hover:bg-mist'
              }`}
            >
              {t('Все районы', 'All areas')}
            </button>
            {areaChoices.map(([key, label]) => {
              const active = selectedArea === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedArea(active ? '' : key)}
                  className={`min-h-9 px-3 rounded-ctl text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-brand ${
                    active ? 'bg-brand-50 text-brand' : 'text-muted hover:text-ink hover:bg-mist'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {supportsEditorial && feed.state === 'loading' ? (
        <div role="status" className="rounded-card border border-line bg-field p-6 text-sm text-muted">
          {t('Загружаем афишу событий…', 'Loading events agenda…')}
        </div>
      ) : visibleEvents.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleEvents.map((article) => {
            const photo = article.media.find((m) => m.kind === 'image' && safeLifestyleUrl(m.url));
            const starts = article.event?.startsAt
              ? readableDate(article.event.startsAt, editionLang, editionDest, false)
              : '';
            const meta = [starts, article.area ? areaLabel(article.area, t) : '', article.venue]
              .filter(Boolean)
              .join(' · ');
            return (
              <a
                key={article.id}
                href={lifestyleArticleUrl(article)}
                className="group flex flex-col overflow-hidden rounded-card border border-line bg-field transition-colors hover:border-ocean focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                {photo?.url ? (
                  <img
                    src={photo.url}
                    alt={photo.alt || article.title}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover bg-wash"
                  />
                ) : (
                  <div className="aspect-[16/10] w-full bg-mist flex items-center justify-center text-ocean">
                    <Calendar className="size-8 opacity-60" aria-hidden="true" />
                  </div>
                )}
                <div className="flex flex-1 flex-col gap-2 p-4">
                  {meta && <p className="text-xs font-medium text-muted">{meta}</p>}
                  <h2 className="text-base font-semibold text-ink leading-snug group-hover:text-brand line-clamp-2">
                    {article.title}
                  </h2>
                  <p className="text-sm text-muted leading-relaxed line-clamp-2">
                    {article.summary}
                  </p>
                  <div className="mt-auto pt-3 border-t border-line-soft flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="text-ink tabular-nums">
                      {article.cost || t('Подробности в афише', 'Event details')}
                    </span>
                    <span className="inline-flex items-center gap-1 text-ocean whitespace-nowrap">
                      <span>{t('Открыть', 'View')}</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      ) : (
        <div className="rounded-card border border-line bg-field p-6 sm:p-8 text-center space-y-3">
          <p className="text-base font-semibold text-ink">
            {activeWhen
              ? t(
                  'На выбранную дату в афише пока нет отдельных событий.',
                  'No scheduled events are listed for the selected date yet.'
                )
              : t(
                  `В регионе «${destinationName}» пока нет опубликованных событий в афише.`,
                  `No upcoming events are published in ${destinationName} yet.`
                )}
          </p>
          <p className="text-sm text-muted max-w-xl mx-auto">
            {t(
              'Посмотрите ближайшие события на острове или выберите вечернюю программу в разделе «Шоу и билеты».',
              'Check upcoming island events or browse evening programmes in Shows & tickets.'
            )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {(activeWhen || selectedArea) && (
              <button
                type="button"
                onClick={() => {
                  setPeriod('upcoming');
                  setSelectedDate('');
                  setSelectedArea('');
                }}
                className="min-h-11 px-4 rounded-ctl bg-brand text-white text-sm font-semibold hover:bg-brand-hover cursor-pointer"
              >
                {t('Показать ближайшие события', 'Show upcoming events')}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenShows}
              className="min-h-11 px-4 rounded-ctl border border-line bg-field text-ink hover:border-ocean hover:text-ocean text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Ticket className="size-4" aria-hidden="true" />
              <span>{t('Шоу и билеты', 'Shows & tickets')}</span>
            </button>
            {supportsEditorial && (
              <a
                href={`/lifestyle/${editionDest}?lang=${editionLang}`}
                className="min-h-11 px-4 rounded-ctl text-ocean hover:underline text-sm font-semibold inline-flex items-center gap-1"
              >
                <span>{t('Открыть журнал Lifestyle', 'Open Lifestyle journal')}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}

      {highlightedShows.length > 0 && (
        <section className="space-y-3 pt-2" aria-label={t('Вечерние шоу и билеты', 'Evening shows and tickets')}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-panel text-ink">
                {t('Шоу и билеты по расписанию', 'Scheduled shows & tickets')}
              </h2>
              <p className="text-sm text-muted">
                {t(
                  'Регулярные шоу, концерты и вечерние программы с подтверждением мест.',
                  'Regular shows, concerts and evening programmes with seat confirmation.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenShows}
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:text-brand shrink-0 cursor-pointer"
            >
              <span>{t('Все шоу и билеты', 'All shows & tickets')}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {highlightedShows.map((off) => (
              <button
                key={off.id}
                type="button"
                onClick={() => onOpenOffering(off)}
                className="group text-left flex flex-col overflow-hidden rounded-card border border-line bg-field hover:border-ocean transition-colors cursor-pointer"
              >
                {off.image && (
                  <img
                    src={off.image}
                    alt={pickText(lang, off.title, off.titleRu)}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover bg-wash"
                  />
                )}
                <div className="flex flex-1 flex-col gap-1.5 p-4">
                  <span className="text-xs text-muted">{areaLabel(off.area, t)}</span>
                  <strong className="text-base font-semibold text-ink leading-snug line-clamp-2 group-hover:text-brand">
                    {pickText(lang, off.title, off.titleRu)}
                  </strong>
                  <div className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm tabular-nums">
                    <span className="font-bold text-brand">
                      {publishedPrice(off.priceAmount)
                        ? `${t('От ', 'From ')}${formatPrice(off.priceAmount)}`
                        : t('По запросу', 'On request')}
                    </span>
                    <span className="text-xs font-semibold text-ocean whitespace-nowrap">
                      {t('Выбрать дату', 'Choose date')} →
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
