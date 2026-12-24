import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight, BookOpen, House, Search, Wrench } from 'lucide-react';
import type { BookingRecord, RelocationTask, UnifiedUserProfile } from '../types';
import { useCurrency } from '../currency';
import { serviceHref, serviceUnits, shownServices, type PhuketService } from '../data/phuketServices';
import { guideBlocks, plainText } from '../domain/guideText';
import type { Guide } from '../domain/guides';
import { customerHref } from '../domain/invite';
import { guideHref, lifeHref, planSlug } from '../domain/lifeRoute';
import { marketLabel } from '../domain/marketCopy';
import { monthly } from '../domain/marketHubs';
import { pathText } from '../domain/marketTree';
import { chapters, matchesWords, planSituation, situationText, visibleSituations, type ChapterId, type HomesLink, type Situation } from '../domain/situations';
import type { SosTopicId } from '../domain/sosTopics';
import { useMarketSession } from '../hooks/useMarketSession';
import { useLanguage } from '../i18n';
import type { Locale } from '../locales';
import { useGuides } from '../services/guidesLive';
import { useSituations } from '../services/situationsLive';
import { track } from '../utils/analytics';
import { InlineText, useGuideTicks } from './GuideText';
import { IslandLifeComparisons } from './IslandLifeComparisons';
import { LifeRequest, type LifeEnquiry } from './LifeRequest';
import { UrgentCalls, emergencyMatches } from './Safety';

export interface IslandLifeProps {
  destinationId: string;
  destinationName: string;
  /** The open situation; empty on the list. */
  situationId?: string;
  chapter?: ChapterId;
  initialQuery?: string;
  onOpen: (id?: string) => void;
  onChapter: (chapter?: ChapterId) => void;
  onOpenHomes: (kind: HomesLink) => void;
  onOpenSos: (topic?: SosTopicId) => void;
  onOpenPlan: () => void;
  tasks: RelocationTask[];
  onAddSteps: (situation: Situation, steps: string[]) => Promise<void>;
  isAuthenticated: boolean;
  profile: UnifiedUserProfile | null;
  userBookings?: BookingRecord[];
  onRequireAuth: () => void;
  onCreateEnquiry: (enquiry: LifeEnquiry) => Promise<void>;
}
const card = 'rounded-card border border-line bg-white';
const link = 'inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:underline';
/** The guide's steps, whichever way its text was written. */
export const guideSteps = (body: string) => guideBlocks(body).flatMap((b) => (b.type === 'steps' ? b.items : []));

export default function IslandLife(props: IslandLifeProps) {
  const { destinationId: dest, situationId, isAuthenticated, profile } = props;
  const { t, locale, lang } = useLanguage();
  const saved = useSituations();
  const { rows: guides } = useGuides();
  const rows = useMemo(() => visibleSituations(saved.rows, dest), [saved.rows, dest]);
  const services = dest === 'phuket' ? shownServices() : [];
  const [asking, ask] = useState(false);
  const situation = rows.find((r) => r.id === situationId);
  useEffect(() => ask(false), [situationId]);
  const bookings = (props.userBookings ?? []).filter((b) => isAuthenticated && !!profile?.userId && b.userId === profile.userId
    && b.status !== 'cancelled' && b.status !== 'completed' && b.verticalKey !== 'experience_charter' && b.destinationId === dest);
  const guidesOf = (s: Situation) => s.guides.map((id) => guides.find((g) => g.id === id)).filter((g): g is Guide => !!g);
  const servicesOf = (s: Situation) => s.services.map((id) => services.find((v) => v.leaf === id)).filter((v): v is PhuketService => !!v);
  const guideTitle = (g: Guide) => (lang === 'ru' ? g.title : g.en ? t(g.title, g.en.title) : g.title);
  const go = (id?: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (id === planSlug) props.onOpenPlan();
    else props.onOpen(id);
  };
  const shared = { ...props, t, locale, lang, guidesOf, servicesOf, guideTitle, go };

  if (asking)
    return <LifeRequest situation={situation} services={situation ? servicesOf(situation) : []} destinationId={dest} destinationName={props.destinationName}
      isAuthenticated={isAuthenticated} profile={profile} bookings={bookings} onRequireAuth={props.onRequireAuth} onCreateEnquiry={props.onCreateEnquiry} close={() => ask(false)} />;
  if (situation) return <Page key={situation.id} {...shared} situation={situation} ask={() => ask(true)} />;
  if (situationId && saved.ready)
    return (
      <section className="space-y-3" aria-label={marketLabel(t, 'situations')}>
        <h1 className="text-page text-ink">{t('Такой ситуации больше нет', 'This situation is no longer here')}</h1>
        <a href={lifeHref(dest, locale)} onClick={go()} className={link}>← {t('Все ситуации', 'All situations')}</a>
      </section>
    );
  return <List {...shared} rows={rows} guides={dest === 'phuket' ? guides : []} services={services} ask={() => ask(true)} />;
}

type Shared = IslandLifeProps & {
  t: (ru: string, en: string) => string;
  locale: Locale;
  lang: 'ru' | 'en';
  guidesOf: (s: Situation) => Guide[];
  servicesOf: (s: Situation) => PhuketService[];
  guideTitle: (g: Guide) => string;
  go: (id?: string) => (e: MouseEvent) => void;
  ask: () => void;
  key?: string;
};

function List({ rows, guides, services, ...p }: Shared & { rows: Situation[]; guides: Guide[]; services: PhuketService[] }) {
  const { t, locale, destinationId: dest, chapter } = p;
  const [query, setQuery] = useMarketSession('situations:q', p.initialQuery ?? '');
  const handed = useRef('');
  useEffect(() => {
    // Keep the guest's own query unless a search hands one over or takes it back.
    const next = p.initialQuery ?? '';
    if (next !== handed.current) setQuery(next);
    handed.current = next;
  }, [p.initialQuery]);
  const typed = query.trim();
  const found = {
    situations: typed ? rows.filter((r) => matchesWords(situationText(r) + ' ' + t(r.ru, r.en), typed)) : [],
    guides: typed ? guides.filter((g) => matchesWords([g.title, g.en?.title, g.topic, g.area].join(' '), typed)).slice(0, 8) : [],
    services: typed ? services.filter((s) => matchesWords([s.ru, s.en, t(s.ru, s.en), pathText(s.path)].join(' '), typed)).slice(0, 6) : [],
  };
  const total = found.situations.length + found.guides.length + found.services.length;
  const urgent = typed ? emergencyMatches(typed).length > 0 : false;
  useEffect(() => {
    if (typed.length < 3) return;
    const wait = setTimeout(() => track('search_submit', { tab: 'situations', results: total, destination: dest }), 1500);
    return () => clearTimeout(wait);
  }, [typed, total, dest]);
  const planned = p.isAuthenticated ? p.tasks.filter((x) => x.status !== 'completed').length : 0;
  const plan = <a href={lifeHref(dest, locale, planSlug)} onClick={p.go(planSlug)} className={link}>{t('Мой план', 'My plan')}{planned ? ' · ' + planned : ''}</a>;
  const parts = (s: Situation) => {
    const [g, v] = [p.guidesOf(s).length, p.servicesOf(s).length];
    const count = (n: number, few: string[], ru: string, en: string) =>
      !n ? '' : p.lang === 'ru' ? n + ' ' + few[{ one: 0, few: 1 }[new Intl.PluralRules('ru').select(n) as 'one' | 'few'] ?? 2] : t(ru, en) + ': ' + n;
    return [count(g, ['гид', 'гида', 'гидов'], 'Гиды', 'Guides'), count(v, ['услуга', 'услуги', 'услуг'], 'Услуги', 'Services'), s.homes ? t('жильё', 'Homes') : ''].filter(Boolean).join(' · ')
      || t('Ответит команда', 'Our team will answer');
  };
  const cards = (list: Situation[]) => (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((s) => (
        <li key={s.id}>
          <a href={lifeHref(dest, locale, s.id)} onClick={p.go(s.id)} data-situation={s.id} className={card + ' flex h-full min-h-24 flex-col justify-between gap-2 p-4 hover:border-ocean'}>
            <strong className="text-card text-ink">{t(s.ru, s.en)}</strong>
            <span className="text-sm text-muted">{parts(s)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
  const intoView = useCallback((el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest', inline: 'center' }), []);
  const chip = (on: boolean) => 'min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold ' + (on ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-ocean');

  return (
    <section className="space-y-6 text-ink" aria-label={marketLabel(t, 'situations')}>
      <header className="space-y-4">
        <div className="space-y-2">
          <h1 className="text-page text-ink">{t('Жизнь на острове', 'Island life')}</h1>
          <p className="max-w-prose text-muted">{dest === 'phuket'
            ? t('Выберите, что происходит. Покажем гид с шагами, исполнителей с ценами и подходящее жильё.', 'Choose what is going on. We show a guide with steps, providers with prices and suitable homes.')
            : t('Выберите, что происходит, и опишите задачу. Ответит команда.', 'Choose what is going on and tell us what you need. Our team will answer.')}</p>
        </div>
        <label className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-white px-4 focus-within:border-ocean focus-within:ring-2 focus-within:ring-ocean">
          <Search className="size-5 shrink-0 text-ocean" aria-hidden="true" />
          <input type="search" enterKeyHint="search" maxLength={100} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('Поиск по ситуациям', 'Find a situation')}
            placeholder={t('Например: залог, виза, школа', 'For example: deposit, visa, school')} className="min-h-12 w-full min-w-0 bg-transparent text-base outline-none focus-visible:outline-none!" />
        </label>
        {!typed && (
          <div role="group" aria-label={t('Темы', 'Topics')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            <button type="button" aria-pressed={!chapter} className={chip(!chapter)} onClick={() => p.onChapter()}>{t('Все', 'All')}</button>
            {chapters.filter((c) => rows.some((r) => r.chapter === c.id)).map((c) => (
              <button key={c.id} type="button" aria-pressed={chapter === c.id} ref={chapter === c.id ? intoView : undefined} className={chip(chapter === c.id)} onClick={() => p.onChapter(chapter === c.id ? undefined : c.id)}>{t(c.ru, c.en)}</button>
            ))}
          </div>
        )}
      </header>

      {urgent && (
        <aside className="space-y-3 rounded-card border border-danger/40 bg-danger-50 p-4">
          <h2 className="text-subhead text-danger">{t('Если опасно прямо сейчас, звоните', 'If you are in danger now, call')}</h2>
          {dest === 'bali'
            ? <p>{t('Обратитесь в местные экстренные службы. Не ждите ответа команды.', 'Contact local emergency services. Do not wait for our reply.')}</p>
            : <UrgentCalls query={typed} locale={locale} />}
          <button type="button" className="min-h-11 font-semibold text-danger underline" onClick={() => p.onOpenSos()}>{t('Открыть SOS: первые шаги', 'Open SOS: first steps')}</button>
        </aside>
      )}

      {typed ? (
        <div className="space-y-6" aria-live="polite">
          {found.situations.length > 0 && <Group title={t('Ситуации', 'Situations')}>{cards(found.situations)}</Group>}
          {found.guides.length > 0 && <Group title={t('Гиды', 'Guides')}><GuideLinks {...p} rows={found.guides} /></Group>}
          {found.services.length > 0 && <Group title={t('Услуги', 'Services')}><ServiceLinks {...p} rows={found.services} /></Group>}
          {!total && (
            <p>{t('По этому запросу ничего не нашли. Попробуйте другое слово или опишите ситуацию команде.', 'Nothing matches. Try another word or describe the situation to our team.')}{' '}
              <button type="button" className="font-semibold text-ocean underline" onClick={() => setQuery('')}>{t('Показать все ситуации', 'Show all situations')}</button>
            </p>
          )}
        </div>
      ) : (
        chapters.filter((c) => !chapter || c.id === chapter).map((c) => {
          const list = rows.filter((r) => r.chapter === c.id);
          return list.length > 0 && <Group key={c.id} title={t(c.ru, c.en)}>{cards(list)}</Group>;
        })
      )}

      <aside className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-mist p-4 sm:p-6">
        <div>
          <h2 className="text-subhead">{t('Нет Вашей ситуации?', 'Cannot find yours?')}</h2>
          <p className="text-muted">{t('Опишите её своими словами, команда на Пхукете ответит в чате.', 'Describe it in your own words. Our team in Phuket will answer in the chat.')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className="min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white hover:bg-brand-hover" onClick={p.ask}>{t('Описать ситуацию', 'Describe the situation')}</button>
          {plan}
        </div>
      </aside>
    </section>
  );
}

function Page({ situation: s, ...p }: Shared & { situation: Situation }) {
  const { t, locale, lang, destinationId: dest } = p;
  const guides = p.guidesOf(s);
  const services = p.servicesOf(s);
  // A reader without Russian gets steps only from guides that have an English edition.
  const text = (g: Guide) => (lang === 'ru' ? g.body : g.en?.body ?? '');
  const source = guides.find((g) => guideSteps(text(g)).length > 0);
  const steps = source ? guideSteps(text(source)) : [];
  const intro = guides.map(text).map((body) => guideBlocks(body)[0]).find((b) => b?.type === 'text');
  const lead = t(s.leadRu ?? '', s.leadEn ?? '')
    || (intro?.type === 'text' ? plainText(intro.text) : '')
    || (guides.length ? t('Откройте гид или спросите команду.', 'These guides are in Russian so far. Our team can answer you in English.')
      : services.length ? t('Гида пока нет. Ниже исполнители из каталога, а команда ответит на вопросы.', 'There is no guide yet. Below are providers from the catalogue, and our team will answer questions.')
        : t('Гида пока нет. Опишите задачу, и команда ответит.', 'There is no guide yet. Tell us what you need and our team will answer.'));
  const [ticks, tick] = useGuideTicks(source?.id ?? s.id, steps.length);
  const inPlan = p.isAuthenticated && p.tasks.some((x) => planSituation(x) === s.id);
  const [status, say] = useState('');
  async function add() {
    if (!p.isAuthenticated) return p.onRequireAuth();
    say(t('Сохраняем…', 'Saving…'));
    try {
      await p.onAddSteps(s, steps.map(plainText));
      say('');
    } catch {
      say(t('Не удалось сохранить. Попробуйте ещё раз.', 'Could not save. Try again.'));
    }
  }
  const homes: Record<HomesLink, [string, string]> = {
    rent: [t('Квартиры и виллы в аренду', 'Condos and villas to rent'), customerHref(dest, locale, 'stays')],
    rent_long: [t('Жильё с арендой от месяца', 'Homes to rent by the month'), customerHref(dest, locale, monthly)],
    buy: [t('Квартиры и виллы на продажу', 'Condos and villas for sale'), customerHref(dest, locale, 'investments')],
  };
  const home = s.homes && homes[s.homes];
  return (
    <article className="space-y-6 text-ink" data-situation-page={s.id}>
      <header className="space-y-2">
        <a href={lifeHref(dest, locale)} onClick={p.go()} className={link}>← {t('Все ситуации', 'All situations')}</a>
        <h1 className="max-w-[24ch] text-page text-ink">{t(s.ru, s.en)}</h1>
        <p className="max-w-prose text-muted">{lead}</p>
        {s.sos && <a className={link + ' text-danger'} href={`/${dest}/sos?topic=${s.sos}&lang=${locale}`} onClick={(e) => { e.preventDefault(); p.onOpenSos(s.sos); }}>{t('Срочно? Открыть SOS', 'Urgent? Open SOS')}</a>}
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {(steps.length > 0 || guides.length > 0) && (
          <div className="min-w-0 space-y-6">
            {steps.length > 0 && (
              <Group title={t('Что сделать', 'What to do')}>
                <div className={card + ' divide-y divide-line px-4'}>
                  {steps.map((step, n) => (
                    <label key={n} className="flex min-h-12 cursor-pointer items-start gap-3 py-3">
                      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-ocean" checked={ticks.includes(n)} onChange={() => tick(n)} />
                      <span><InlineText text={step} /></span>
                    </label>
                  ))}
                </div>
                {inPlan
                  ? <a href={lifeHref(dest, locale, planSlug)} onClick={p.go(planSlug)} className={link}>{t('Уже в плане. Открыть мой план', 'In your plan. Open my plan')} <ArrowRight className="size-4" aria-hidden="true" /></a>
                  : <button type="button" className="min-h-11 rounded-ctl border border-brand bg-white px-4 font-semibold text-brand hover:bg-brand-50" onClick={add}>{t('Добавить шаги в мой план', 'Add these steps to my plan')}</button>}
                {status && <p role="status" className="text-sm">{status}</p>}
              </Group>
            )}
            {guides.length > 0 && <Group title={t('Гиды', 'Guides')}><GuideLinks {...p} rows={guides} /></Group>}
          </div>
        )}
        <div className="min-w-0 space-y-6">
          {services.length > 0 && <Group title={t('Кто поможет', 'Who can help')}><ServiceLinks {...p} rows={services} /></Group>}
          {home && (
            <a href={home[1]} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); p.onOpenHomes(s.homes!); }} className="flex min-h-16 items-center gap-3 rounded-card bg-brand-50 p-4 hover:underline">
              <House className="size-5 shrink-0 text-ocean" aria-hidden="true" />
              <span className="grow"><strong className="block">{home[0]}</strong><span className="text-sm text-muted">{t('Откроется каталог с этим фильтром', 'Opens the catalogue with this filter')}</span></span>
              <ArrowRight className="size-4 shrink-0 text-ocean" aria-hidden="true" />
            </a>
          )}
          <aside className="space-y-3 rounded-card bg-navy-surface p-5 text-navy-ink">
            <h2 className="text-subhead text-navy-ink">{t('Спросить команду об этом', 'Ask our team about this')}</h2>
            <p className="text-navy-muted">{t('Ситуация уже будет указана в заявке. Ответ придёт в «Мои заявки».', 'The request will already name this situation. The reply arrives in My requests.')}</p>
            <button type="button" className="min-h-11 rounded-ctl bg-white px-4 font-semibold text-ink hover:bg-mist" onClick={p.ask}>{t('Написать команде', 'Message our team')}</button>
          </aside>
        </div>
      </div>
      {s.id === 'area' && dest === 'phuket' && <IslandLifeComparisons />}
    </article>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode; key?: string }) => (
  <section className="space-y-3" aria-label={title}><h2 className="text-section text-ink">{title}</h2>{children}</section>
);
function GuideLinks({ rows, t, lang, locale, guideTitle }: Shared & { rows: Guide[] }) {
  return (
    <ul className={card + ' divide-y divide-line'}>
      {rows.map((g) => (
        <li key={g.id}>
          <a href={guideHref(g.id, locale)} className="flex min-h-14 items-center gap-3 p-4 hover:text-ocean">
            <BookOpen className="size-5 shrink-0 text-ocean" aria-hidden="true" />
            <span className="grow" lang={lang === 'en' && !g.en ? 'ru' : undefined}>{guideTitle(g)}</span>
            {lang === 'en' && !g.en && <span className="shrink-0 text-xs text-muted">{t('На русском', 'In Russian')}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}
function ServiceLinks({ rows, t, locale }: Shared & { rows: PhuketService[] }) {
  const { formatPrice, ratesPerUsd } = useCurrency();
  return (
    <ul className={card + ' divide-y divide-line'}>
      {rows.map((s) => {
        const unit = serviceUnits[s.leaf];
        return (
          <li key={s.leaf}>
            <a href={serviceHref(s.path) + '&lang=' + locale} className="flex min-h-16 items-center gap-3 p-4 hover:text-ocean">
              <Wrench className="size-5 shrink-0 text-ocean" aria-hidden="true" />
              <span className="min-w-0 grow">
                <strong className="block">{t(s.ru, s.en)}</strong>
                <span className="text-sm text-muted">{s.price
                  ? <>{t('от ', 'from ')}{ratesPerUsd.THB > 0 ? formatPrice(s.price / ratesPerUsd.THB) : s.price + ' ฿'}{unit && ' ' + t(...unit)}</>
                  : t('Цена по запросу', 'Price on request')}</span>
              </span>
              <span className="shrink-0 text-sm font-semibold text-ocean">{t('В каталог', 'Catalogue')} →</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
