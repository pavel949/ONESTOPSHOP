import {GuestRequests, guestCancelled} from './GuestRequest';
import { marketLabel } from '../domain/marketCopy';
import { RequestSignInNote, useRequestSignIn } from './RequestSignIn';
import {RequestReceipt} from './RequestFields'
import {BookingDate} from './RequestFields'
import {usePage} from './Storefront'
import {emergencyPhones,UrgentCalls,safetyCopy,emergencyMatches} from './Safety';
import {PhuketHelp} from './PhuketHelp';

import {destinationDay} from '../domain/destinationClock';
import { matchesSituation } from '../domain/arrivalSituations';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMarketSession } from '../hooks/useMarketSession';
import MarketplacePageHeader, { TeamHelperStrip } from './MarketplacePageHeader';
import { StorefrontQuery } from './StorefrontQuery';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle,
  Clock,
  Compass,
  HelpCircle,
  Mail,
  MessageCircle,
  Phone,
  Send,
  SlidersHorizontal,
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
  const [showAll,setShowAll]=useState(false);
  // Search, timing and topics survive opening a situation and pressing Back (this tab only).
  const [topics,setTopics]=useMarketSession<LifeSituationCategoryId[]>('situations:topics',[]);
  function setSelectedCategory(id:LifeSituationCategoryId|'all'){
    setShowAll(false);setTopics([]);selectCategory(id);
    onCategoryChange?.(id);
  }
  const [urgencyFilter, setUrgencyFilter] = useMarketSession<'all' | SituationUrgency>('situations:urgency','all');
  const [showFiltersDrawer, setShowFiltersDrawer] = useState(false);
  const [searchQuery, setSearchQuery] = useMarketSession('situations:q', initialQuery);
  const firstQuery=useRef(true);
  useEffect(()=>{
    // On arrival keep the guest's own query unless a search handed one over.
    if(firstQuery.current){firstQuery.current=false;if(!initialQuery)return}
    setSearchQuery(initialQuery);
  },[initialQuery]);

  useEffect(() => {
    if(initialCategory!=='all')setTopics([]);selectCategory(initialCategory || 'all');
  }, [initialCategory]);

  // Situation Request Modal
  const [activeSituation, setActiveSituation] = useState<LifeSituationItem | null>(null);
  const signIn = useRequestSignIn(!!activeSituation, isAuthenticated, onRequireAuth, 'situations', destinationId);
  const ready = React.useContext(GuestRequests) || isAuthenticated;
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
    if (!ready) {
      void signIn.signIn();
      return;
    }
    setSubmitting(true);
    try {

      await onCreateEnquiry({
        onCreated:id=>{if(signIn.isCurrent())setReceiptId(id)},
        enquiryType: 'life_situation',
        subjectTitle: '[' + marketLabel(t,'situations') + '] ' + t(activeSituation.titleRu, activeSituation.titleEn),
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
      if (!signIn.isCurrent() || guestCancelled(err)) return;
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
  const call = <a href={`tel:+${ADMIN_WHATSAPP_NUMBER}`} className="inline-flex items-center px-4 py-3 rounded-card text-xs font-semibold bg-brand text-white">
    {t('Позвонить нам','Call us')}
  </a>;

  return (
    <section className="space-y-4 text-ink" aria-label={marketLabel(t,'situations')}>
      <MarketplacePageHeader
        title={
          activeCategoryMeta
            ? t(activeCategoryMeta.labelRu, activeCategoryMeta.labelEn)
            : marketLabel(t,'situations')
        }
        destinationLabel={destinationName}
        backAction={
          selectedCategory !== 'all' || topics.length > 0
            ? {
                label: t('Все темы', 'All topics'),
                onClick: () => setSelectedCategory('all'),
              }
            : undefined
        }
        askTeam={{
          message: contactText,
        }}
      />

      {destinationId === 'phuket' && !emergencyContext && (
        <aside
          className="rounded-card bg-danger-50 border border-danger/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-sm text-danger"
          aria-label={t('Экстренные службы', 'Emergency services')}
        >
          <span className="font-semibold">
            {t('В экстренной ситуации', 'In an emergency')}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {emergencyPhones.map(([number, key]) =>
              key === 'ambulance' || key === 'police' ? (
                <a
                  key={number}
                  href={`tel:${number}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-ctl bg-white border border-danger/30 px-3.5 text-xs sm:text-sm font-semibold text-danger hover:bg-danger-50 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {safetyCopy(locale, key)} {number}
                  </span>
                </a>
              ) : null
            )}
            <button
              type="button"
              onClick={onOpenSos}
              className="min-h-11 px-2 text-xs sm:text-sm font-semibold text-danger underline cursor-pointer"
            >
              {t('Все номера SOS', 'All SOS numbers')}
            </button>
          </div>
        </aside>
      )}
      {destinationId === 'phuket' && emergencyContext && <PhuketHelp />}
      {destinationId !== 'phuket' && emergencyContext && (
        <p role="alert" className="rounded-card p-4 bg-danger-50 text-danger font-semibold">
          {t(
            'При опасности немедленно обратитесь в местные экстренные службы. Не ждите ответа команды.',
            'In immediate danger contact local emergency services now. Do not wait for our team.'
          )}
        </p>
      )}

      <StorefrontQuery
        value={searchQuery}
        setValue={setSearchQuery}
        label={t('Поиск по ситуациям', 'Find a situation')}
        fieldLabel={t('Что произошло?', 'What happened?')}
        leadingIcon={<HelpCircle className="w-4 h-4" strokeWidth={1.9} />}
        placeholder={t('Здоровье, поездки или документы', 'Health, travel or documents')}
      />

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label={t('Срок и тип задачи', 'Timing and request type')}
            className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] min-w-0 py-0.5"
          >
            {(
              [
                { id: 'urgent', ru: 'Срочно', en: 'Urgent', icon: Clock },
                { id: 'planned', ru: 'По плану', en: 'Planning', icon: Calendar },
                { id: 'relocation', ru: 'Переезд', en: 'Relocation', icon: Compass },
              ] as const
            )
              .filter((opt) => quickIds.includes(opt.id) || urgencyFilter === opt.id)
              .map((opt) => {
                const Icon = opt.icon;
                const active = urgencyFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    aria-pressed={active}
                    type="button"
                    onClick={() => setUrgencyFilter(active ? 'all' : opt.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 min-h-11 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-brand border-brand text-white'
                        : 'bg-white border-line text-ink hover:border-brand/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t(opt.ru, opt.en)}</span>
                  </button>
                );
              })}

            {(topics.length > 0 || selectedCategory !== 'all') && (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="shrink-0 min-h-11 px-3.5 rounded-full bg-ochre-50 border border-gold/35 text-xs font-semibold text-ochre cursor-pointer hover:bg-ochre-50 whitespace-nowrap"
              >
                {t('Все темы', 'All topics')} ×
              </button>
            )}
          </div>

          <button
            type="button"
            aria-expanded={showFiltersDrawer}
            onClick={() => setShowFiltersDrawer((v) => !v)}
            className="shrink-0 inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full border border-line bg-white hover:border-brand/50 text-xs sm:text-sm font-semibold text-ink cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            <span>{t('Фильтры', 'Filters')}</span>
          </button>
        </div>

        {showFiltersDrawer && (
          <div className="rounded-card border border-line bg-white p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted">
              {t(
                'При угрозе жизни сначала позвоните в экстренные службы выше.',
                'In immediate danger, call local emergency services above first.'
              )}
            </span>
            <div className="flex items-center gap-2">
              {filtered && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setUrgencyFilter('all');
                    setSelectedCategory('all');
                    setShowFiltersDrawer(false);
                  }}
                  className="min-h-10 px-3 rounded-ctl border border-line font-semibold text-brand hover:bg-mist cursor-pointer"
                >
                  {t('Сбросить', 'Reset filters')}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSos}
                className="min-h-10 px-3 rounded-ctl bg-danger/10 text-danger font-semibold hover:bg-danger/15 cursor-pointer"
              >
                {t('Срочная помощь SOS', 'Emergency SOS guide')}
              </button>
            </div>
          </div>
        )}
      </div>

      {(urgencyFilter==='relocation'||selectedCategory==='relocation_pmzh'||topics.includes('relocation_pmzh')) && (
          <button
            type="button"
            onClick={() => onNavigateMarketplace({ tab: 'relocation' })}
            className="px-4 py-2.5 bg-white border border-ink/[0.14] hover:border-brand text-ink hover:text-brand rounded-ctl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-brand" />
            <span>{t('План переезда и ИИ-помощник', 'Relocation Checklist & AI')}</span>
          </button>
      )}
      {urgentMatch&&<UrgentCalls query={searchQuery} locale={locale}/>}
      {/* Situations Cards Grid */}
      {destinationId==='phuket'&&((topics.includes('emergency_24_7')||selectedCategory==='emergency_24_7')||(!topics.length && selectedCategory==='all' && !searchQuery.trim() && urgencyFilter==='urgent')) && <aside className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-brand-50 p-4 text-ink">
        <div className="max-w-xl space-y-1">
          <h2 className="font-semibold">{t('Возникли вопросы на границе?', 'At the border?')}</h2>
          <p className="text-xs">{t('Если вас задержали на паспортном контроле в аэропорту Пхукета, позвоните нам, и мы постараемся помочь. Лучше связаться с нами ещё до вылета, чтобы заранее оценить риски. Решение о въезде принимает иммиграционная служба, поэтому въезд мы не гарантируем. Не отправляйте паспорт и его копии в чат.', 'If you are held at immigration at Phuket airport, call us and we will try to help. It is best to contact us before you fly so we can assess the risks in advance. Immigration decides on admission, so we cannot guarantee entry. Do not send your passport or copies in chat.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {call}
          <a className="p-3 rounded-ctl bg-white border border-brand/20 text-xs font-semibold" href={buildAdminWhatsAppUrl(t('Нужна помощь на паспортном контроле в аэропорту Пхукета.', 'I need help at immigration at Phuket airport.'))} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </aside>}
      {/* With a topic chosen the answers come first; the chip above returns to all topics. */}
      {filteredSituations.length > 0 && !topics.length && selectedCategory==='all' && <div className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">{t('Выберите тему','Choose a topic')}</h2>
        <div role="group" aria-label={t('Все темы','All topics')} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {renderCategories()}
        </div>
        {!filtered && <button type="button" aria-expanded={showAll} className="min-h-11 text-sm text-brand font-semibold underline cursor-pointer" onClick={()=>setShowAll(v=>!v)}>
          {showAll ? t('Назад к темам','Back to topics') : t('Все ситуации','See all situations')}
        </button>}
      </div>}

      {showing && <div className="flex items-center justify-between gap-2 text-sm">
        <span role="status">{t('Найдено', 'Results')} · {filteredSituations.length}</span>
        {filteredSituations.length>0&&(topics.length>0||selectedCategory!=='all'||urgencyFilter!=='all'||searchQuery.trim()) && <button type="button" className="min-h-11 text-brand underline" onClick={()=>{setSearchQuery('');setUrgencyFilter('all');setSelectedCategory('all')}}>{t('Сбросить поиск и фильтры','Clear search and filters')}</button>}
      </div>}

      {!showing ? null : filteredSituations.length === 0 ? (
        <div className="bg-white border border-dashed border-ink/[0.14] rounded-card p-4 sm:p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">
            {t(
              'По вашему запросу ничего не нашли. Измените фильтры или опишите задачу координатору.',
              'No matches. Clear the filters or describe what you need to our team.'
            )}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setUrgencyFilter('all');
                setSearchQuery('');
              }}
              className="min-h-11 px-4 py-2 bg-wash text-ink rounded-ctl text-xs font-medium cursor-pointer"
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
              className="min-h-11 px-4 py-2 bg-brand text-white rounded-card text-xs font-semibold cursor-pointer"
            >
              {t('Описать ситуацию', 'Describe your situation')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredSituations.slice().sort((a,b)=>Number(b.actionType==='sos')-Number(a.actionType==='sos')).map((sit) => {
            const catMeta = LIFE_SITUATIONS_CATEGORY_LOOKUP[sit.category];
            const CatIcon = catMeta.icon;
            const isEmergency = sit.actionType === 'sos';

            return (
              <article data-offer-card="" data-urgent={isEmergency}
                key={sit.id}
                className={`bg-white border rounded-card p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all shadow-[0_2px_12px_rgba(20,23,26,0.03)] ${
                  isEmergency
                    ? 'border-danger/30 hover:border-danger/60'
                    : 'border-line hover:border-brand/35'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        isEmergency ? 'text-danger' : 'text-ochre'
                      }`}
                    >
                      <CatIcon className="w-3.5 h-3.5" />
                      <span>{t(catMeta.labelRu, catMeta.labelEn)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-brand">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{t(sit.responseTimeRu, sit.responseTimeEn)}</span>
                    </span>
                  </div>

                  <h3 className="text-card text-ink">
                    {t(sit.titleRu, sit.titleEn)}
                  </h3>

                  <p className="text-xs text-muted leading-relaxed">
                    {t(sit.problemRu, sit.problemEn)}
                  </p>

                  <div className="bg-mist border border-ink/[0.07] rounded-card p-3.5 space-y-1.5">
                    <span className="text-xs font-semibold text-ink block">
                      {t('Что можно запросить', 'What you can request')}
                    </span>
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

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
                  <div className="text-xs">
                    <span className="text-xs text-muted block">
                      {t('Ориентир', 'Guide')}
                    </span>
                    <span className="font-mono font-bold text-ink">
                      {t(sit.priceGuideRu, sit.priceGuideEn)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {sit.linkedMarketplace && (
                      <button
                        type="button"
                        data-offer-action="" onClick={() => onNavigateMarketplace(sit.linkedMarketplace!)}
                        className="px-3.5 py-2 bg-mist border border-line hover:border-brand text-ink hover:text-brand rounded-ctl text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>
                          {t(sit.linkedMarketplace.labelRu, sit.linkedMarketplace.labelEn)}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {sit.id === 'sit_entry_help' && call}
                    {isEmergency ? (
                      <button
                        type="button"
                        data-offer-action="" onClick={onOpenSos}
                        className="px-4 py-2 bg-danger hover:bg-danger text-white rounded-ctl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{t('Открыть SOS', 'Open SOS')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openRequestModal(sit)}
                        className="min-h-11 px-4 py-2 bg-brand hover:bg-brand-hover text-white rounded-ctl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{t('Запросить помощь', 'Request Help')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Trust & Custom Situation CTA Strip */}
      <TeamHelperStrip
        title={t('Связаться с командой на Пхукете', 'Talk to our Phuket team')}
        description={t(
          'Для неэкстренных вопросов выберите WhatsApp, Telegram или звонок.',
          'For non-emergency support, choose WhatsApp, Telegram or a call.'
        )}
        message={contactText}
        secondaryAction={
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
            className="min-h-11 px-4 rounded-card bg-white border border-line hover:border-brand text-ink hover:text-brand font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('Оставить заявку', 'Send enquiry')}</span>
          </button>
        }
      />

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
              className="bg-white text-ink border border-line rounded-card max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl"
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
                      className="w-full py-2.5 px-3 bg-confirmed hover:bg-confirmed-hover text-white font-semibold rounded-ctl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <a className="min-h-11 flex items-center justify-center gap-2 rounded-ctl border border-line font-semibold text-brand" href={buildAdminTelegramUrl(contactText)} target="_blank" rel="noopener noreferrer"><Send size={16}/>Telegram</a>
                    {HAS_PUBLIC_CONTACT_EMAIL && <a
                      href={mailtoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-mist border border-ink/[0.14] text-ink font-semibold rounded-ctl text-xs inline-flex items-center justify-center gap-1.5"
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
                  <RequestSignInNote authenticated={ready} review={signIn.review}/>
                  {reqError && (
                    <div className="p-2.5 rounded-ctl bg-danger-50 border border-danger/35 text-danger flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span role="alert">{reqError}</span><a className="underline" href={whatsappUrl} rel="noreferrer" target="_blank">WhatsApp</a>
                    </div>
                  )}

                  <div className="bg-mist border border-line rounded-card p-3 text-xs text-body">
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
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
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
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono [color-scheme:light]"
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
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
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
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono focus:border-brand"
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
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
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
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                    />
                  </div>}

                  <button
                    type="submit"
                    disabled={submitting || signIn.busy}
                    className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-60"
                  >
                    {signIn.busy ? t('Входим…','Signing in…') : submitting
                      ? t('Отправляем…', 'Submitting...')
                      : ready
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

  function renderCategories() {
    return LIFE_SITUATIONS_CATEGORY_ORDER.map((cat) => {
      const Icon = cat.icon;
      const isActive = topics.includes(cat.id) || selectedCategory === cat.id;
      const count = matchingSituations.filter((s) => s.category === cat.id).length;
      if (!count) return null;
      const isSosCat = cat.id === 'emergency_24_7';
      return (
        <button
          key={cat.id}
          aria-pressed={isActive}
          type="button"
          onClick={() => {
            const current = selectedCategory === 'all' ? topics : [selectedCategory];
            const next = isActive ? current.filter((v) => v !== cat.id) : [...current, cat.id];
            setSelectedCategory(next.length === 1 ? next[0] : 'all');
            if (next.length > 1) setTopics(next);
          }}
          className={`px-4 py-3.5 min-h-[72px] rounded-card border text-left transition-colors cursor-pointer flex items-start gap-3 ${
            isActive
              ? isSosCat
                ? 'bg-danger border-danger text-white shadow-sm'
                : 'bg-brand border-brand text-white shadow-sm'
              : isSosCat
                ? 'bg-danger-50/70 border-danger/30 hover:border-danger/55 text-ink'
                : 'bg-white border-line hover:border-brand/45 text-ink'
          }`}
        >
          <span
            className={`mt-0.5 grid place-items-center w-9 h-9 rounded-card shrink-0 ${
              isActive
                ? 'bg-white/15 text-white'
                : isSosCat
                  ? 'bg-white text-danger'
                  : 'bg-mist text-brand'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 space-y-0.5">
            <span className="block text-sm font-semibold leading-snug break-words">
              {t(cat.labelRu, cat.labelEn)}
            </span>
            <span
              className={`block text-xs leading-relaxed line-clamp-2 ${
                isActive ? 'text-white/85' : 'text-muted'
              }`}
            >
              {t(cat.subtitleRu, cat.subtitleEn)}
            </span>
          </span>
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
