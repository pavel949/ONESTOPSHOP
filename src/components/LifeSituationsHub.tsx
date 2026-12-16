import { RequestSignInNote, useRequestSignIn } from './RequestSignIn';
import {RequestReceipt} from './RequestFields'
import {BookingDate} from './RequestFields'
import {usePage} from './Storefront'
import {emergencyPhones,UrgentCalls,safetyCopy,emergencyMatches} from './Safety';
import {PhuketHelp} from './PhuketHelp';

import {destinationDay} from '../domain/destinationClock';
import { matchesSituation } from '../domain/arrivalSituations';
import React, { useEffect, useMemo, useState } from 'react';
import MarketplacePageHeader from './MarketplacePageHeader';
import {MarketplaceSearch} from './StorefrontQuery';
import {MobileFilters,type QuickChip} from './MobileFilters';
import {LocalAssist} from './AskPhuketTeam';
import {AvailabilityLabel,ResultsBar} from './marketplace/Offer';
import {EmergencyStrip} from './marketplace/EmergencyStrip';
import {useMarketSession,clearMarketSession} from '../hooks/useMarketSession';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle,
  Clock,
  Clock3,
  Luggage,
  Compass,
  Mail,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  BookingRecord,
  EnquiryType,
  LifeSituationCategoryId,
  SituationUrgency,
  UnifiedUserProfile,
} from '../types';
import { useLanguage } from '../i18n';
import {
  ADMIN_CONTACT_EMAIL,
  HAS_PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_NUMBER,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminTelegramUrl,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';
import type { ServicesFilterKey } from './ServicesMarketplace';

export {
  LIFE_SITUATION_CATEGORIES,
  LIFE_SITUATIONS_CATALOG,
} from '../data/lifeSituations';
export type { LifeSituationCategoryMeta } from '../data/lifeSituations';
import { LIFE_SITUATION_CATEGORIES, LIFE_SITUATIONS_CATALOG, type LifeSituationItem, type LifeSituationCategoryMeta } from '../data/lifeSituations';

interface LifeSituationsHubProps {
  destinationId?: string;
  destinationName: string;
  onCategoryChange?:(id:LifeSituationCategoryId|'all')=>void;
  initialQuery?:string;
  initialCategory?: LifeSituationCategoryId | 'all';
  isAuthenticated: boolean;
  profile: UnifiedUserProfile | null;
  userBookings?: BookingRecord[];
  onRequireAuth: () => void;
  onOpenSos: () => void;
  onNavigateMarketplace: (target: {
    tab: 'stays' | 'experiences' | 'services' | 'investments' | 'relocation';
    serviceFilter?: ServicesFilterKey;
    experienceVerticalId?: string;
    staysDealIntent?: 'rent_short' | 'rent_long';
  }) => void;
  onCreateEnquiry: (params: {
    onCreated?:(id:string)=>void;
    enquiryType: EnquiryType;
    subjectTitle: string;
    situationCategory?: LifeSituationCategoryId;
    urgency?: SituationUrgency;
    relatedBookingId?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    checkInDate?: string;
    message: string;
  }) => Promise<void>;
}

export default function LifeSituationsHub({
  destinationId,
  destinationName,
  onCategoryChange,
  initialQuery='',
  initialCategory = 'all',
  isAuthenticated,
  profile,
  userBookings: bookings = [],
  onRequireAuth,
  onOpenSos,
  onNavigateMarketplace,
  onCreateEnquiry,
}: LifeSituationsHubProps) {
  const { lang, t, locale } = useLanguage();
  const quickIds=usePage('situations').enabled;
  const userBookings = bookings.filter(b => isAuthenticated && !!profile?.userId && b.userId === profile.userId && b.status !== 'cancelled'
    && b.status !== 'completed' && b.verticalKey !== 'experience_charter'
    && (!destinationId || b.destinationId === destinationId));
  const [selectedCategory, selectCategory] = useState<LifeSituationCategoryId | 'all'>(
    initialCategory
  );
  // Query, timing and topics survive opening a situation and pressing Back (guest, this tab only).
  const [showAll,setShowAll]=useMarketSession('help:all',false);
  const [topics,setTopics]=useMarketSession<LifeSituationCategoryId[]>('help:topics',[]);
  function setSelectedCategory(id:LifeSituationCategoryId|'all'){
    setShowAll(false);setTopics([]);selectCategory(id);
    onCategoryChange?.(id);
  }
  const [urgencyFilter, setUrgencyFilter] = useMarketSession<'all' | SituationUrgency>('help:urgency','all');
  const [searchQuery, setSearchQuery] = useMarketSession('help:q',initialQuery);
  // A query handed over by global search wins; an empty one must not wipe the restored query on Back.
  // Compares with the last value seen (not a first-run flag) so StrictMode's double effect run is harmless.
  const handedQuery=React.useRef<string|null>(null);
  useEffect(()=>{
    if(handedQuery.current===initialQuery)return;
    const first=handedQuery.current===null;
    handedQuery.current=initialQuery;
    if(first&&!initialQuery)return;
    setSearchQuery(initialQuery);
  },[initialQuery]);

  useEffect(() => {
    if(initialCategory!=='all')setTopics([]);selectCategory(initialCategory || 'all');
  }, [initialCategory]);

  // Situation Request Modal
  const [activeSituation, setActiveSituation] = useState<LifeSituationItem | null>(null);
  const signIn = useRequestSignIn(!!activeSituation, isAuthenticated, onRequireAuth, 'situations', destinationId);
  const requestProfile = signIn.acceptsProfile(profile?.userId) ? profile : null;
  const [reqName, setReqName] = useState(requestProfile?.name || '');
  const [reqEmail, setReqEmail] = useState(requestProfile?.email || '');
  const [reqPhone, setReqPhone] = useState(requestProfile?.phone || '');
  const today=destinationDay(destinationId);
  const [reqDate, setReqDate] = useState(today);
  const [reqDetails, setReqDetails] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receiptId,setReceiptId]=useState('')
  const [sentSuccess, setSentSuccess] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  useEffect(() => {
    if (requestProfile) {
      setReqName((prev) => prev || requestProfile.name || '');
      setReqEmail((prev) => prev || requestProfile.email || '');
      setReqPhone((prev) => prev || requestProfile.phone || '');
    }
  }, [requestProfile]);

  const previousOwner = React.useRef(signIn.generation);
  React.useLayoutEffect(() => {
    if (previousOwner.current !== signIn.generation) {
      setActiveSituation(null);setReqDetails('');setSelectedBookingId('');setReceiptId('');
      setReqName(requestProfile?.name || '');
      setReqPhone(requestProfile?.phone || '');
      setReqEmail(requestProfile?.email || '');
      setSubmitting(false);setSentSuccess(false);setReqError(null);
    }
    previousOwner.current = signIn.generation;
  }, [requestProfile, signIn.generation]);
  const matchingSituations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return LIFE_SITUATIONS_CATALOG.filter((item) => {

      if (urgencyFilter !== 'all' && item.urgency !== urgencyFilter) return false;
      if (!q) return true;
      const haystack = [
        t(item.titleRu,item.titleEn),
        t(LIFE_SITUATIONS_CATEGORY_LOOKUP[item.category].labelRu,LIFE_SITUATIONS_CATEGORY_LOOKUP[item.category].labelEn),
        item.titleRu,
        item.titleEn,
        item.problemRu,
        item.problemEn,
        LIFE_SITUATIONS_CATEGORY_LOOKUP[item.category].labelRu,
        LIFE_SITUATIONS_CATEGORY_LOOKUP[item.category].labelEn,
        ...item.deliverablesRu,
        ...item.deliverablesEn,
      ]
        .join(' ')
        .toLowerCase();
      return matchesSituation(haystack, q);
    });
  }, [urgencyFilter, searchQuery,t]);
  const filteredSituations=matchingSituations.filter(item=>topics.length?topics.includes(item.category):selectedCategory==='all'||item.category===selectedCategory);

  const filtered = topics.length > 0 || selectedCategory !== 'all' || urgencyFilter !== 'all' || !!searchQuery.trim();
  const showing = filtered || showAll;
  useEffect(() => { if (filtered) setShowAll(false); }, [filtered]);

  const openRequestModal = (item: LifeSituationItem) => {
    setReceiptId('');
    setActiveSituation(item);
    setReqDate(today);
    setReqDetails('');
    setSelectedBookingId('');
    setReqError(null);
    setSentSuccess(false);
  };

  const handleSubmitSituationRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSituation || submitting) return;
    setReqError(null);
    if (!reqDetails.trim() && !activeSituation.id.startsWith('sit_entry_')) {
      setReqError(
        t(
          'Расскажите в 1–2 предложениях, с чем нужна помощь.',
          'Please briefly describe your situation.'
        )
      );
      return;
    }
    if (!isAuthenticated) {
      void signIn.signIn();
      return;
    }
    setSubmitting(true);
    try {

      await onCreateEnquiry({
        onCreated:id=>{if(signIn.isCurrent())setReceiptId(id)},
        enquiryType: 'life_situation',
        subjectTitle: '[' + t('Помощь и безопасность','Help & Safety') + '] ' + t(activeSituation.titleRu, activeSituation.titleEn),
        situationCategory: activeSituation.category,
        urgency: activeSituation.urgency,
        ...(userBookings.some(b=>b.id===selectedBookingId) ? { relatedBookingId: selectedBookingId } : {}),
        clientName: reqName.trim() || requestProfile?.name || 'Guest',
        clientEmail: reqEmail.trim() || requestProfile?.email || '',
        clientPhone: reqPhone.trim() || requestProfile?.phone || '',
        ...(reqDate ? {checkInDate: reqDate} : {}),
        message: activeSituation.id.startsWith('sit_entry_') ? t(activeSituation.titleRu, activeSituation.titleEn) : reqDetails.trim(),
      });
      if (signIn.isCurrent()) setSentSuccess(true);
    } catch (err) {
      if (!signIn.isCurrent()) return;
      console.error('LifeSituationsHub operation failed');
      setReqError(
        t(
          'Не удалось сохранить заявку. Попробуйте ещё раз или напишите нам в WhatsApp.',
          'Could not save enquiry. Please message us directly via WhatsApp below.'
        )
      );
    } finally {
      if (signIn.isCurrent()) setSubmitting(false);
    }
  };

  const emergencyContext = topics.includes('emergency_24_7') || selectedCategory==='emergency_24_7' ||
    urgencyFilter==='urgent' || !!searchQuery.trim() && filteredSituations.some(item=>item.actionType==='sos');
  const urgentMatch=destinationId==='phuket'&&emergencyMatches(searchQuery).length>0
  const customCategory=topics.length===1?topics[0]:selectedCategory==='all'?'arrival_everyday':selectedCategory
  const customUrgency=emergencyContext||urgentMatch?'urgent':urgencyFilter==='all'?'planned':urgencyFilter
  const activeCategoryMeta = LIFE_SITUATION_CATEGORIES.find((c) => c.id === selectedCategory);

  // Never include enquiry details or client contact information in third-party URLs.
  const contactText = t(`Нужна помощь. Место — ${destinationName}.`, `I need help in ${destinationName}.`);
  const whatsappUrl = buildAdminWhatsAppUrl(contactText);
  const mailtoUrl = buildAdminMailtoUrl(t('Помощь','Help'),contactText);
  const call = <a href={`tel:+${ADMIN_WHATSAPP_NUMBER}`} className="inline-flex items-center px-4 py-3 rounded-xl text-xs font-semibold bg-teal-900 text-white">
    {t('Позвонить нам','Call us')}
  </a>;

  const clearAll=()=>{
    clearMarketSession('help');
    setSearchQuery('');setUrgencyFilter('all');setSelectedCategory('all');
  };
  const timing=[
    { id: 'urgent', ru: 'Срочно', en: 'Urgent', icon: <Clock3 aria-hidden/> },
    { id: 'planned', ru: 'Планирование', en: 'Planning', icon: <CalendarDays aria-hidden/> },
    { id: 'relocation', ru: 'Переезд', en: 'Relocation', icon: <Luggage aria-hidden/> },
  ] as const;
  const chips:QuickChip[]=timing.filter(opt=>quickIds.includes(opt.id)||urgencyFilter===opt.id).map(opt=>({
    key:opt.id,label:t(opt.ru,opt.en),icon:opt.icon,pressed:urgencyFilter===opt.id,
    onToggle:()=>setUrgencyFilter(urgencyFilter===opt.id?'all':opt.id),
  }));
  const chosenTopics:LifeSituationCategoryId[]=topics.length?topics:selectedCategory==='all'?[]:[selectedCategory];
  const activeCount=(urgencyFilter!=='all'?1:0)+chosenTopics.length;
  function toggleTopic(id:LifeSituationCategoryId){
    const next=chosenTopics.includes(id)?chosenTopics.filter(v=>v!==id):[...chosenTopics,id];
    setSelectedCategory(next.length===1?next[0]:'all');
    if(next.length>1)setTopics(next);
  }
  const sosSituations=filteredSituations.filter(item=>item.actionType==='sos');
  const requestSituations=filteredSituations.filter(item=>item.actionType!=='sos');
  const assist=<LocalAssist
    title={t(`Поговорите с нашей командой · ${destinationName}`,`Talk to our ${destinationName} team`)}
    body={t('Для вопросов без угрозы жизни выберите WhatsApp, Telegram или звонок.','For non-emergency support, choose WhatsApp, Telegram or a call.')}
    subject={t('Помощь и безопасность','Help & Safety')} place={destinationName}
    action={t('Связаться с командой','Contact our team')}/>;

  return (
    <section className="mk-shell text-ink" aria-label={t('Помощь и безопасность', 'Help & Safety')} data-market="situations">
      <MarketplacePageHeader
        place={destinationName}
        title={t('Помощь и безопасность','Help & Safety')}
        description={t(
          'Выберите тему или опишите, что произошло. При угрозе жизни сначала звоните в экстренные службы.',
          'Choose a topic or describe what happened. In immediate danger, call emergency services first.'
        )}
        ask={t('Помощь и безопасность','Help & Safety')}
        actions={destinationId!=='phuket'&&<button
            type="button"
            onClick={onOpenSos}
            className="px-4 min-h-11 bg-danger hover:bg-[#A62424] text-white! rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>{t('Срочная помощь', 'Urgent help')}</span>
          </button>}
      />
      {/* Deliberate exception: emergency numbers stay above search, dial directly, no sign-in. */}
      {destinationId==='phuket'&&<EmergencyStrip onAll={onOpenSos}
        numbers={emergencyPhones.filter(([,key])=>key==='ambulance'||key==='police').map(([number,key])=>({number,label:safetyCopy(locale,key)}))}/>}
      {destinationId!=='phuket' && emergencyContext && <p role="alert" className="rounded-xl p-4 mb-3 bg-red-50 text-red-900 font-semibold">
        {t('При опасности немедленно обратитесь в местные экстренные службы. Не ждите ответа команды.', 'In immediate danger contact local emergency services now. Do not wait for our team.')}
      </p>}

      <MarketplaceSearch help value={searchQuery} setValue={setSearchQuery}
        label={t('Что произошло?','What happened?')}
        placeholder={t('Здоровье, поездки или документы','Health, travel or documents')}
        onSubmit={()=>document.getElementById('help-results')?.scrollIntoView({block:'start'})}/>
      <MobileFilters chips={chips} activeCount={activeCount} resultCount={filteredSituations.length} onClear={clearAll}>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold mb-1">{t('Срок и тип задачи','Timing and request type')}</legend>
          <div className="flex flex-wrap gap-2">
            {([{ id: 'all', ru: 'Все', en: 'All' },...timing] as const).map(opt=>
              <label key={opt.id} className="inline-flex items-center gap-2 min-h-11 px-3 rounded-xl border border-line text-sm cursor-pointer has-checked:border-brand has-checked:bg-mist">
                <input type="radio" name="help-timing" className="accent-brand" checked={urgencyFilter===opt.id}
                  onChange={()=>setUrgencyFilter(opt.id)}/>
                {t(opt.ru,opt.en)}
              </label>)}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold mb-1">{t('Темы','Topics')}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {LIFE_SITUATIONS_CATEGORY_ORDER.map(cat=>
              <label key={cat.id} className="flex items-center gap-2 min-h-11 px-3 rounded-xl border border-line text-sm cursor-pointer has-checked:border-brand has-checked:bg-mist">
                <input type="checkbox" className="accent-brand" checked={chosenTopics.includes(cat.id)} onChange={()=>toggleTopic(cat.id)}/>
                {t(cat.labelRu,cat.labelEn)}
              </label>)}
          </div>
        </fieldset>
      </MobileFilters>

      {/* Emergency tasks stay apart from commercial requests. */}
      {destinationId==='phuket'&&emergencyContext&&<div className="mt-4"><PhuketHelp/></div>}
      {urgentMatch&&<div className="mt-4"><UrgentCalls query={searchQuery} locale={locale}/></div>}
      {destinationId==='phuket'&&((topics.includes('emergency_24_7')||selectedCategory==='emergency_24_7')||(!topics.length && selectedCategory==='all' && !searchQuery.trim() && urgencyFilter==='urgent')) && <aside className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-teal-50 p-4 text-teal-950">
        <div className="max-w-xl space-y-1">
          <h2 className="font-semibold">{t('Возникли вопросы на границе?', 'At the border?')}</h2>
          <p className="text-xs">{t('Если вас задержали на паспортном контроле в аэропорту Пхукета, позвоните нам, и мы постараемся помочь. Лучше связаться с нами ещё до вылета, чтобы заранее оценить риски. Решение о въезде принимает иммиграционная служба, поэтому въезд мы не гарантируем. Не отправляйте паспорт и его копии в чат.', 'If you are held at immigration at Phuket airport, call us and we will try to help. It is best to contact us before you fly so we can assess the risks in advance. Immigration decides on admission, so we cannot guarantee entry. Do not send your passport or copies in chat.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {call}
          <a className="p-3 rounded-xl bg-white border border-teal-900/20 text-xs font-semibold" href={buildAdminWhatsAppUrl(t('Нужна помощь на паспортном контроле в аэропорту Пхукета.', 'I need help at immigration at Phuket airport.'))} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </aside>}
      {(urgencyFilter==='relocation'||selectedCategory==='relocation_pmzh'||topics.includes('relocation_pmzh')) && (
          <button
            type="button"
            onClick={() => onNavigateMarketplace({ tab: 'relocation' })}
            className="mt-4 px-4 min-h-11 bg-white border border-ink/[0.14] hover:border-brand text-ink hover:text-brand rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4 text-brand" />
            <span>{t('План переезда и ИИ-помощник', 'Relocation Checklist & AI')}</span>
          </button>
      )}

      {filteredSituations.length > 0 && <div>
        <ResultsBar title={t('Выберите тему','Choose a topic')}
          aside={(topics.length>0||selectedCategory!=='all')&&<button type="button" onClick={()=>setSelectedCategory('all')}
            className="min-h-11 px-2 text-sm font-semibold text-brand underline underline-offset-3">{t('Все темы', 'All topics')}</button>}/>
        <div role="group" aria-label={t('Все темы','All topics')} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {renderCategories()}
        </div>
        {!filtered && <button type="button" aria-expanded={showAll} className="mt-2 min-h-11 text-brand font-semibold underline underline-offset-3" onClick={()=>setShowAll(v=>!v)}>
          {showAll ? t('Назад к темам','Back to topics') : t('Все ситуации','See all situations')}
        </button>}
      </div>}
      {!showing && assist}

      {showing && <ResultsBar id="help-results"
        title={<span role="status">{activeCategoryMeta?t(activeCategoryMeta.labelRu,activeCategoryMeta.labelEn):t('Ситуации','Situations')} · {filteredSituations.length}</span>}
        aside={filteredSituations.length>0&&filtered&&<button type="button" className="min-h-11 px-2 text-sm text-brand underline underline-offset-3" onClick={clearAll}>{t('Сбросить поиск и фильтры','Clear search and filters')}</button>}/>}

      {!showing ? null : filteredSituations.length === 0 ? (<>
        <div className="bg-white border border-dashed border-ink/[0.14] rounded-2xl p-4 sm:p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">
            {t(
              'По вашему запросу ничего не нашли. Измените фильтры или опишите задачу координатору.',
              'No matches. Clear the filters or describe what you need to our team.'
            )}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={clearAll}
              className="min-h-11 px-4 py-2 bg-wash text-ink rounded-xl text-sm font-medium cursor-pointer"
            >
              {t('Сбросить фильтры', 'Reset filters')}
            </button>
            <button
              type="button"
              onClick={() =>
                openRequestModal({
                  id: 'sit_custom',
                  category: customCategory,
                  urgency: customUrgency,
                  titleRu: 'Другой вопрос',
                  titleEn: 'Other question',
                  problemRu: 'Расскажите, что нужно организовать и где.',
                  problemEn: 'Custom on-site coordination request.',
                  deliverablesRu: ['Личный координатор на русском языке', 'План решения'],
                  deliverablesEn: ['Dedicated bilingual coordinator', 'Action plan'],
                  responseTimeRu: 'Уточним после обращения',
                  responseTimeEn: 'To be agreed',
                  priceGuideRu: 'Стоимость по запросу',
                  priceGuideEn: 'Custom quote',
                  actionType: 'enquiry',
                })
              }
              className="min-h-11 px-4 py-2 bg-brand text-white rounded-xl text-sm font-semibold cursor-pointer"
            >
              {t('Описать ситуацию', 'Describe your situation')}
            </button>
          </div>
        </div>
        {assist}
      </>) : (<>
        {sosSituations.length>0&&<section aria-label={t('Экстренная помощь','Emergency help')} className="mb-6">
          <h3 className="text-sm font-semibold text-danger mb-2">{t('Экстренная помощь · без заявки и входа','Emergency help · no request or sign-in needed')}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{sosSituations.map(renderSituation)}</div>
        </section>}
        {requestSituations.length>0&&<div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">{requestSituations.slice(0,2).map(renderSituation)}</div>}
        {assist}
        {requestSituations.length>2&&<div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">{requestSituations.slice(2).map(renderSituation)}</div>}

        {/* Custom request goes to the CRM like any other situation. */}
        <div className="mt-6 bg-wash border border-line rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <div className="w-10 h-10 rounded-xl bg-white border border-line flex items-center justify-center shrink-0 text-brand">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-card text-ink">
                {t(
                  `Не нашли подходящую услугу?`,
                  `Need help with a unique situation in ${destinationName}?`
                )}
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                {t(
                  'Опишите задачу координатору. Например, вам нужно найти лекарство, перевести документы, проверить сделку или организовать праздник.',
                  'Describe the task to our coordinator, from finding a medicine and translating documents to checking a deal or arranging a celebration.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              openRequestModal({
                id: 'sit_custom_desk',
                category: customCategory,
                urgency: customUrgency,
                titleRu: 'Другой вопрос',
                titleEn: 'Other question',
                problemRu: 'Расскажите, с чем нужна помощь.',
                problemEn: 'Tell us what you need arranged on the ground.',
                deliverablesRu: ['Личный русскоязычный координатор', 'Смета до начала работы'],
                deliverablesEn: ['Bilingual coordinator', 'Clear upfront quote'],
                responseTimeRu: 'Уточним после обращения',
                responseTimeEn: 'To be agreed',
                priceGuideRu: 'Стоимость по запросу',
                priceGuideEn: 'Custom quote',
                actionType: 'enquiry',
              })
            }
            className="shrink-0 px-4 min-h-11 bg-brand hover:bg-brand-hover text-white rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t('Оставить заявку', 'Send enquiry')}</span>
          </button>
        </div>
      </>)}
      {/* Modal: Request Help for Life Situation */}
      <AnimatePresence>
        {activeSituation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              role="dialog" aria-modal="true" aria-label={t(activeSituation.titleRu,activeSituation.titleEn)}
              onKeyDown={e=>{if(e.key==='Escape'&&!submitting)setActiveSituation(null)}}
              className="bg-white text-ink border border-line rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl"
            >
              <div className="px-6 py-4 bg-mist border-b border-line flex items-center justify-between gap-3">
                <span className="font-display font-semibold text-sm text-ink line-clamp-1">
                  {t(activeSituation.titleRu, activeSituation.titleEn)}
                </span>
                <button
                  type="button"
                  autoFocus aria-label={t('Закрыть','Close')} disabled={submitting}
                  onClick={() => setActiveSituation(null)}
                  className="text-muted hover:text-ink cursor-pointer shrink-0 min-h-11 min-w-11 grid place-items-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {sentSuccess ? (
                <div className="p-6 text-center space-y-4">
                  <CheckCircle className="w-9 h-9 text-confirmed mx-auto" />
                  <div className="space-y-1">
                    <p className="font-display font-semibold text-base text-ink">
                      {t('Заявка отправлена', 'Request Received')}
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      {t(
                        'Если вопрос срочный, свяжитесь с нами напрямую.',
                        'Your request was saved. For urgent questions contact us directly.'
                      )}
                    </p>
                  </div>
                  <RequestReceipt destinationId={destinationId} id={receiptId}/>
                  <div className="flex flex-col gap-2">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-confirmed hover:bg-[#116846] text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <a className="min-h-11 flex items-center justify-center gap-2 rounded-xl border border-line font-semibold text-brand" href={buildAdminTelegramUrl(contactText)} target="_blank" rel="noopener noreferrer"><Send size={16}/>Telegram</a>
                    {HAS_PUBLIC_CONTACT_EMAIL && <a
                      href={mailtoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-mist border border-ink/[0.14] text-ink font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-brand" />
                      <span>{ADMIN_CONTACT_EMAIL}</span>
                    </a>}
                    <button
                      type="button"
                      onClick={() => setActiveSituation(null)}
                      className="w-full py-2 text-xs text-muted hover:text-ink cursor-pointer"
                    >
                      {t('Закрыть', 'Close')}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitSituationRequest} className="p-6 space-y-3.5 text-xs">
                  <RequestSignInNote authenticated={isAuthenticated} review={signIn.review}/>
                  {reqError && (
                    <div className="p-2.5 rounded-lg bg-[#FDECEC] border border-danger/35 text-danger flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span role="alert">{reqError}</span><a className="underline" href={whatsappUrl} rel="noreferrer" target="_blank">WhatsApp</a>
                    </div>
                  )}

                  <div className="bg-mist border border-line rounded-xl p-3 text-xs text-body">
                    {t(activeSituation.problemRu, activeSituation.problemEn)}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="situationName" className="text-muted block mb-1">
                        {t('Ваше имя', 'Your name')}
                      </label>
                      <input
                        type="text"
                        required={isAuthenticated}
                        id="situationName" value={reqName}
                        onChange={(e) => setReqName(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label htmlFor="situationDate" className="text-muted block mb-1">
                        {t('Когда нужна помощь', 'Target date')}
                      </label>
                      <BookingDate
                        type="date" min={today}
                        id="situationDate" value={reqDate}
                        onChange={(e) => setReqDate(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink font-mono [color-scheme:light]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="situationEmail" className="text-muted block mb-1">{t('Электронная почта', 'Email')}</label>
                      <input
                        type="email"
                        required={isAuthenticated}
                        id="situationEmail" value={reqEmail}
                        onChange={(e) => setReqEmail(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label htmlFor="situationPhone" className="text-muted block mb-1">
                        {t('Телефон или WhatsApp', 'Phone / WhatsApp')}
                      </label>
                      <input
                        type="text"
                        placeholder="+66 ..."
                        id="situationPhone" value={reqPhone}
                        onChange={(e) => setReqPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink font-mono outline-none focus:border-brand"
                      />
                    </div>
                  </div>

                  {!activeSituation.id.startsWith('sit_entry_') && userBookings.length > 0 && (
                    <div>
                      <label className="text-muted block mb-1">
                        {t('Бронирование жилья (необязательно)', 'Link to an active stay booking (optional)')}
                      </label>
                      <select
                        value={selectedBookingId}
                        onChange={(e) => setSelectedBookingId(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink outline-none focus:border-brand"
                      >
                        <option value="">{t('Без бронирования', 'Standalone request')}</option>
                        {userBookings.map((bk) => (
                          <option key={bk.id} value={bk.id}>
                            {bk.stayTitle} ({bk.checkInDate})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {activeSituation.id.startsWith('sit_entry_') ?
                    <p>{t('Для связи достаточно ваших контактов. Не указывайте паспортные данные и историю поездок.', 'Only your contact details are needed. Do not share passport details or travel history.')}</p>
                    : <div>
                    <label htmlFor="situationDetails" className="text-muted block mb-1">
                      {t('С чем нужна помощь? *', 'Details of your situation *')}
                    </label>
                    <textarea
                      required
                      rows={3} maxLength={1000}
                      id="situationDetails" value={reqDetails}
                      onChange={(e) => setReqDetails(e.target.value)}
                      placeholder={t(
                        'Укажите район, задачу и срочность. Не указывайте паспортные данные и сведения из медицинских документов.',
                        'Give the area, what you need and how urgent it is. Omit passport numbers and medical records.'
                      )}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink outline-none focus:border-brand"
                    />
                  </div>}

                  <button
                    type="submit"
                    disabled={submitting || signIn.busy}
                    className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {signIn.busy ? t('Входим…','Signing in…') : submitting
                      ? t('Отправляем…', 'Submitting...')
                      : isAuthenticated
                        ? t('Отправить заявку', 'Send Request to Coordinator')
                        : t('Войти и продолжить', 'Sign in to continue')}
                  </button>
                  <div className="pt-1 text-center">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 text-confirmed font-semibold hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>
                        {t(
                          `Написать координатору в WhatsApp (${ADMIN_WHATSAPP_DISPLAY})`,
                          `Message coordinator on WhatsApp (${ADMIN_WHATSAPP_DISPLAY})`
                        )}
                      </span>
                    </a>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );

  function renderSituation(sit:LifeSituationItem) {
    const catMeta = LIFE_SITUATIONS_CATEGORY_LOOKUP[sit.category];
    const CatIcon = catMeta.icon;
    const isEmergency = sit.actionType === 'sos';
    return (
      <article data-offer-card="" data-urgent={isEmergency}
        key={sit.id}
        className={`bg-white border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
          isEmergency
            ? 'border-danger/30 hover:border-danger/60'
            : 'border-line hover:border-brand/35'
        }`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`inline-flex items-center gap-1.5 font-semibold ${isEmergency ? 'text-danger' : 'text-ochre'}`}>
              <CatIcon className="w-3.5 h-3.5" />
              <span>{t(catMeta.labelRu, catMeta.labelEn)}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-brand">
              <Clock className="w-3.5 h-3.5" />
              <span>{t(sit.responseTimeRu, sit.responseTimeEn)}</span>
            </span>
          </div>
          <h3 className="text-card text-ink">{t(sit.titleRu, sit.titleEn)}</h3>
          <p className="text-sm text-muted leading-relaxed">{t(sit.problemRu, sit.problemEn)}</p>
          <div className="bg-mist border border-ink/[0.07] rounded-xl p-3.5 space-y-1.5">
            <span className="text-xs font-semibold text-ink block">{t('Что можно запросить', 'What you can request')}</span>
            <ul className="space-y-1.5 text-xs text-body">
              {(lang === 'ru' ? sit.deliverablesRu : sit.deliverablesEn).map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckCircle className="w-3.5 h-3.5 text-confirmed shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-line">
          {/* Situations are coordinated on request; the guide price is a reference, never a quote. */}
          {!isEmergency&&<div className="flex flex-wrap gap-1.5"><AvailabilityLabel state="on_request"/><AvailabilityLabel state="indicative"/></div>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <span className="text-xs text-muted block">{t('Ориентир', 'Guide')}</span>
              <span className="font-mono font-bold text-ink">{t(sit.priceGuideRu, sit.priceGuideEn)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {sit.linkedMarketplace && (
                <button
                  type="button"
                  data-offer-action="" onClick={() => onNavigateMarketplace(sit.linkedMarketplace!)}
                  className="min-h-11 px-3.5 bg-mist border border-line hover:border-brand text-ink hover:text-brand rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>{t(sit.linkedMarketplace.labelRu, sit.linkedMarketplace.labelEn)}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {sit.id === 'sit_entry_help' && call}
              {isEmergency ? (
                <button
                  type="button"
                  data-offer-action="" onClick={onOpenSos}
                  className="min-h-11 px-4 bg-danger hover:bg-[#A62424] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{t('Открыть SOS', 'Open SOS')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openRequestModal(sit)}
                  className="min-h-11 px-4 bg-brand hover:bg-brand-hover text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t('Запросить помощь', 'Request Help')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }

  /** "Choose a topic": icon, title and one line, from the category data. */
  function renderCategories() {
    return LIFE_SITUATIONS_CATEGORY_ORDER.map((cat) => {
      const Icon = cat.icon;
      const isActive = chosenTopics.includes(cat.id);
      const count = matchingSituations.filter((s) => s.category === cat.id).length;
      if (!count) return null;
      const isSosCat = cat.id === 'emergency_24_7';
      return (
        <button
          key={cat.id}
          aria-pressed={isActive}
          type="button"
          onClick={() => toggleTopic(cat.id)}
          className={`grid grid-cols-[32px_1fr] sm:grid-cols-1 items-center sm:items-start gap-x-2 gap-y-1 sm:gap-y-2 p-3.5 sm:p-5 min-h-14 rounded-2xl border text-left transition-colors cursor-pointer ${
            isActive
              ? isSosCat ? 'bg-danger border-danger text-white' : 'bg-brand border-brand text-white'
              : isSosCat ? 'bg-[#FDECEC]/60 border-danger/25 hover:border-danger/55 text-ink' : 'bg-white border-line hover:border-brand text-ink'
          }`}
        >
          <Icon className={`row-span-2 sm:row-span-1 h-6 w-6 ${isActive ? '' : isSosCat ? 'text-danger' : 'text-brand'}`} />
          <strong className="text-base sm:text-lg font-semibold leading-snug tracking-tight">{t(cat.labelRu,cat.labelEn)}</strong>
          <span className={`text-[13px] sm:text-sm leading-normal line-clamp-2 ${isActive ? 'text-white/90' : 'text-muted'}`}>{t(cat.subtitleRu,cat.subtitleEn)}</span>
        </button>
      );
    });
  }
}
const LIFE_SITUATIONS_CATEGORY_ORDER = [...LIFE_SITUATION_CATEGORIES].sort(
  (a,b) => Number(b.id === 'emergency_24_7') - Number(a.id === 'emergency_24_7')
);
const LIFE_SITUATIONS_CATEGORY_LOOKUP = Object.fromEntries(
  LIFE_SITUATION_CATEGORIES.map((c) => [c.id, c])
) as Record<LifeSituationCategoryId, LifeSituationCategoryMeta>;
