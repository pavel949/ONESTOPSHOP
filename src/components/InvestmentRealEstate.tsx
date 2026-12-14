import {Facet} from './Facet';
import {Discover} from './Discover';
import { SearchAssistance } from './SearchAssistance';
import { inventoryCount } from '../domain/projectInventory';
import {findCards,homes} from '../data/bangGuide';
import {BangGuide, GuideContact} from './BangGuide';
import {PropertyMenu} from './Shelf';
import { saleProject } from '../domain/market';
import {
  adviseRank,
  EMPTY_BUY_CRITERIA,
  isBuyCriteriaEmpty,
  PRICE_BANDS,
  type BuyCriteria,
} from '../domain/buySearch';
import React, { useState, useMemo, useEffect } from 'react';
import MarketplacePageHeader from './MarketplacePageHeader';
import { motion, AnimatePresence } from 'motion/react';
import {
  Landmark,
  ShieldCheck,
  X,
  Plus,
  CheckCircle,
  MessageCircle,
  Mail,
  Edit3,
  AlertCircle,
  Hash,
  Building2,
  Hammer,
  Award,
  ArrowUpRight,
  Layers,
} from 'lucide-react';
import {
  PurchaseInquiryParams,
  CanonicalTaxonomiesRegistry,
  ConstructionStage,
  DeveloperProfile,
  EiaApprovalStatus,
  EnquiryType,
  PropertyComplex,
  PropertyUnit,
} from '../types';
import PropertyMedia from './PropertyMedia';
import { useCurrency } from '../currency';
import { matchesBilingualQuery, useLanguage } from '../i18n';
import { publishedSalePrice as getEffectiveSalePrice, matchesSaleSearch } from '../utils/federatedSearch';
import { handoverLabel } from '../utils/enumLabels';
import CurrencyConverterWidget, { InstantPriceConverter } from './CurrencyConverterWidget';
import AdminPropertyStudioModal, { StudioUnitDraft } from './AdminPropertyStudioModal';
import { buildDeveloperDirectory } from '../data/seedCatalog';
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
  getPropertyDisplayCode,
} from '../utils/contactRouting';

interface InvestmentRealEstateProps {
  complexes: PropertyComplex[];
  sourceProjects?: PropertyComplex[];
  destinationId: string;
  destinationName: string;
  /** Developers stored in Firestore (published ones); merged into the directory over the seed. */
  storedDevelopers?: DeveloperProfile[];
  onSectionChange?:(section:'all'|'new_builds'|'resale'|'developers')=>void;
  initialSection?: 'all' | 'new_builds' | 'resale' | 'developers';
  taxonomies?: CanonicalTaxonomiesRegistry;
  isAuthenticated: boolean;
  isAdmin: boolean;
  canPublish?: boolean;
  onRequireAuth: () => void;
  onOpenProjectProfile?: (projectId: string) => void;
  onSubmitComplexPurchase: (params: PurchaseInquiryParams) => Promise<void>;
  onCreateComplex: (params: {
    complex: Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'image' | 'rating'>;
    initialUnit?: Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>;
    units?: Array<Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>>;
    structure?: import('../services/propertyStructure').PropertyStructureInput;
  }) => Promise<void>;
  onUpdateComplex?: (params: {
    expectedUpdatedAt: PropertyComplex['updatedAt'] | null;
    propertyId: string;
    patch: Partial<
      Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'rating' | 'image'>
    >;
    units?: StudioUnitDraft[];
    structure?: import('../services/propertyStructure').PropertyStructureInput;
  }) => Promise<void>;
  onCreateEnquiry?: (params: {
    enquiryType: EnquiryType;
    subjectTitle: string;
    propertyId?: string;
    propertyCode?: string;
    unitName?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    message: string;
  }) => Promise<void>;
  userContext: { name: string; email: string; phone?: string };
  externalSearchQuery?: { unitId?:string; projectId?:string; query: string; timestamp: number; criteria?: BuyCriteria } | null;
}

export default function InvestmentRealEstate({
  complexes,
  sourceProjects = complexes,
  destinationId,
  destinationName,
  onSectionChange,
  initialSection = 'all',
  taxonomies,
  isAuthenticated,
  isAdmin,
  canPublish = false,
  onRequireAuth,
  onOpenProjectProfile,
  onSubmitComplexPurchase,
  onCreateComplex,
  onUpdateComplex,
  onCreateEnquiry,
  userContext,
  externalSearchQuery,
  storedDevelopers = [],
}: InvestmentRealEstateProps) {
  const { formatPrice, currency } = useCurrency();
  const { lang, t } = useLanguage();
  const [activeSection, changeSection] = useState<'all' | 'new_builds' | 'resale' | 'developers'>(
    initialSection
  );
  const [selectedDeveloperFilter, setSelectedDeveloperFilter] = useState<string>('All');
  const [selectedArea, setSelectedArea] = useState<string>('All');
  const [searchIdOrTitle, setSearchIdOrTitle] = useState('');
  const [criteria, setCriteria] = useState<BuyCriteria>(EMPTY_BUY_CRITERIA);
  const criteriaActive = !isBuyCriteriaEmpty(criteria);
  const [selectedComplex, setSelectedComplex] = useState<PropertyComplex | null>(null);
  const [selectedUnitIdx, setSelectedUnitIdx] = useState(0);

  useEffect(() => {
    changeSection(initialSection);
  }, [initialSection]);
  function setActiveSection(section:typeof activeSection){changeSection(section);onSectionChange?.(section)}

  useEffect(() => {
    const saved = window.history.state?.purchaseFilters;
    if (saved && window.history.state.destination===destinationId) {
      setSearchIdOrTitle(saved.query);
      setSelectedDeveloperFilter(saved.developer);
      setSelectedArea(saved.area);
      setCriteria(saved.criteria);
      history.replaceState({...history.state,purchaseFilters:undefined},'');
      return;
    }
    if (!externalSearchQuery) return;
    setSearchIdOrTitle(externalSearchQuery.query || '');
    setSelectedArea('All');
    setSelectedDeveloperFilter('All');
    setCriteria(externalSearchQuery.criteria || EMPTY_BUY_CRITERIA);
    setActiveSection('all');
    if(externalSearchQuery.unitId){
      const project=complexes.find(p=>p.id===externalSearchQuery.projectId)
      const idx=project?.unitSummaries?.findIndex(u=>u.unitId===externalSearchQuery.unitId && u.availableCount>0 && u.salePrice>0) ?? -1
      if(project && idx>=0){
        openPurchaseInquiry(project)
        setSelectedUnitIdx(idx)
        setCustomPrice(project.unitSummaries[idx].salePrice)
      }
    }
  }, [externalSearchQuery]);

  function viewProject(id:string){
    history.replaceState({...history.state,purchaseFilters:{query:searchIdOrTitle,developer:selectedDeveloperFilter,area:selectedArea,criteria}},'');
    onOpenProjectProfile?.(id);
  }
  const [customPrice, setCustomPrice] = useState(0);
  const [modalActionMode, setModalActionMode] = useState<'reserve' | 'question'>('reserve');
  const [inquiryNotes, setInquiryNotes] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [inquirySaving, setInquirySaving] = useState(false);
  const [inquirySuccess, setInquirySuccess] = useState<'reserve' | 'question' | null>(null);
  const [inquiryError, setInquiryError] = useState<string | null>(null);

  // Unified Property Studio modal (same data model for rentals & sales)
  const [studioOpen, setStudioOpen] = useState(false);
  const [editingComplex, setEditingComplex] = useState<PropertyComplex | null>(null);

  const saleComplexes = useMemo(() => complexes.filter(saleProject), [complexes]);

  const newBuildCount = useMemo(
    () => saleComplexes.filter((c) => c.dealModes.includes('buy_new')).length,
    [saleComplexes]
  );

  const resaleCount = useMemo(
    () =>
      saleComplexes.filter(
        (c) => c.dealModes.includes('buy_resale') || c.dealModes.includes('buy_assignment')
      ).length,
    [saleComplexes]
  );

  const developerDirectory = useMemo(
    () => buildDeveloperDirectory(complexes, destinationId, storedDevelopers).filter(e=>destinationId!=='phuket'||!homes.some(h=>h.project.developerId===e.profile.id)),
    [complexes, destinationId, storedDevelopers]
  );

  const areaOptions = useMemo(() => {
    const uniqueAreas = Array.from(new Set(saleComplexes.map((p) => p.area)));
    return ['All', ...uniqueAreas];
  }, [saleComplexes]);

  const effectiveSelectedArea = areaOptions.includes(selectedArea) ? selectedArea : 'All';

  const showDirectory = destinationId==='phuket' && ['all','new_builds'].includes(activeSection) &&
    !criteriaActive && selectedDeveloperFilter==='All' && effectiveSelectedArea==='All';
  const contact = React.useContext(GuideContact);
  const directoryRows = showDirectory ? findCards('homes',searchIdOrTitle) : [];
  const directoryCount = directoryRows.length;
  const companies = destinationId==='phuket' ? Array.from(new Map(homes.filter(h=>h.project.developerRole!=='operator').map(h=>[h.project.developerId,h.project])).values()) : [];
  const filteredProperties = useMemo(() => {
    const q = searchIdOrTitle.trim().toLowerCase();
    return saleComplexes.filter((p) => {
      // A buyer's search from the home screen spans new builds, assignments and resale at once.
      if (criteriaActive && !matchesSaleSearch(p, criteria)) return false;
      if (activeSection === 'new_builds' && !p.dealModes.includes('buy_new')) {
        return false;
      }
      if (
        activeSection === 'resale' &&
        !p.dealModes.includes('buy_resale') &&
        !p.dealModes.includes('buy_assignment')
      ) {
        return false;
      }
      if (
        selectedDeveloperFilter !== 'All' &&
        (p.developerOrBrand || '').toLowerCase() !== selectedDeveloperFilter.toLowerCase()
      ) {
        return false;
      }
      if (effectiveSelectedArea !== 'All' && p.area !== effectiveSelectedArea) return false;
      if (!q) return true;
      const code = getPropertyDisplayCode(p).toLowerCase();
      return matchesBilingualQuery([code, p.title, p.area, p.developerOrBrand].join(' '), q);
    });
  }, [
    saleComplexes,
    activeSection,
    selectedDeveloperFilter,
    effectiveSelectedArea,
    searchIdOrTitle,
    criteria,
    criteriaActive,
  ]);

  const linkedIds = new Set(directoryRows.map(h=>contact?.linkedProject?.(h.id)?.propertyId));
  // A linked project may publish a price only on its units. Keep those offers
  // and suppress only duplicate, unpriced directory entries.
  const pricedOffers = filteredProperties.filter((p) => getEffectiveSalePrice(p) > 0);
  const unpricedProjects = filteredProperties.filter((p) =>
    !linkedIds.has(p.id) && !getEffectiveSalePrice(p)
  );
  const projectCount = unpricedProjects.length + directoryCount;
  const displayedProperties = [...pricedOffers, ...unpricedProjects];
  const advised = useMemo(
    () => (criteria.advise ? adviseRank(filteredProperties.filter(p => getEffectiveSalePrice(p) > 0)) : []),
    [criteria.advise, filteredProperties]
  );
  const KIND_LABEL: Record<string, [string, string]> = {
    new_build: ['Новостройка', 'New build'],
    assignment: ['Переуступка', 'Assignment'],
    resale: ['Вторичное жильё', 'Secondary market'],
    villa: ['Вилла', 'Villa'],
    condo: ['Кондоминиум', 'Condo'],
  };
  const REASON_LABEL: Record<string, [string, string]> = {
    installment: ['есть рассрочка', 'payment plan'],
    handover: ['близится срок сдачи', 'handover soon'],
  };
  const criteriaChips = [
    ...criteria.areas, ...(criteria.developers||[]),
    ...criteria.kinds.map((k) => t(KIND_LABEL[k][0], KIND_LABEL[k][1])),
    ...criteria.homeTypes.map((k) => t(KIND_LABEL[k][0], KIND_LABEL[k][1])),
    ...criteria.priceBands.map((id) => {
      const b = PRICE_BANDS.find((x) => x.id === id)!;
      return Number.isFinite(b.maxUsd) ? `${formatPrice(b.minUsd)} – ${formatPrice(b.maxUsd)}` : `${formatPrice(b.minUsd)}+`;
    }),
    ...(criteria.installment ? [t('Рассрочка', 'Payment plan')] : []),
  ];

  const openPurchaseInquiry = (complex: PropertyComplex) => {
    const salePrice = getEffectiveSalePrice(complex);
    if (!salePrice) return;
    setSelectedComplex(complex);
    setSelectedUnitIdx(0);
    setCustomPrice(complex.unitSummaries?.[0]?.salePrice > 0 ? complex.unitSummaries[0].salePrice : salePrice);
    setModalActionMode('reserve');
    setInquiryNotes('');
    setQuestionText('');
    setInquirySuccess(null);
    setInquiryError(null);
  };

  const handleOpenStudio = (complexToEdit: PropertyComplex | null = null) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setEditingComplex(complexToEdit);
    setStudioOpen(true);
  };

  const selectedUnit = selectedComplex?.unitSummaries?.[selectedUnitIdx];
  const activeUnitName = selectedUnit?.name || `${selectedComplex?.title || 'Unit'} — Standard Plan`;
  const modes = selectedComplex?.dealModes ?? [];
  const activeDealMode: PurchaseInquiryParams['dealMode'] =
    modes.includes('buy_new') && activeSection !== 'resale' ? 'buy_new'
    : modes.includes('buy_assignment') && !modes.includes('buy_resale') ? 'buy_assignment'
    : 'buy_resale';

  const handleReserveInquiry = async () => {
    if (!selectedComplex) return;
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setInquiryError(null);
    setInquirySaving(true);
    try {
      const code = getPropertyDisplayCode(selectedComplex);
      await onSubmitComplexPurchase({
        complex: selectedComplex,
        unitName: `${activeUnitName} [${code}]`,
        salePrice: customPrice,
        dealMode: activeDealMode,
        notes: [
          `Property ID: ${code}`,
          inquiryNotes.trim(),
        ]
          .filter(Boolean)
          .join(' · '),
      });
      setInquirySuccess('reserve');
    } catch (err) {
      console.error('InvestmentRealEstate operation failed');
      setInquiryError(
        t(
          'Не удалось сохранить заявку. Проверьте подключение и повторите попытку.',
          'Could not save your reservation inquiry. Please try again.'
        )
      );
    } finally {
      setInquirySaving(false);
    }
  };

  const handleAskAdvisor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplex || !onCreateEnquiry) return;
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!questionText.trim()) {
      setInquiryError(t('Напишите, что вы хотите узнать.', 'Please write your question.'));
      return;
    }
    setInquiryError(null);
    setInquirySaving(true);
    try {
      const code = getPropertyDisplayCode(selectedComplex);
      await onCreateEnquiry({
        enquiryType: 'property_question',
        subjectTitle: `Property Question: ${selectedComplex.title}`,
        propertyId: selectedComplex.id,
        propertyCode: code,
        unitName: activeUnitName,
        clientName: userContext.name,
        clientEmail: userContext.email,
        clientPhone: userContext.phone || '',
        message: questionText.trim(),
      });
      setInquirySuccess('question');
      setQuestionText('');
    } catch (err) {
      console.error('InvestmentRealEstate operation failed');
      setInquiryError(
        t('Не удалось отправить вопрос. Попробуйте ещё раз.', 'Could not send your question. Please try again.')
      );
    } finally {
      setInquirySaving(false);
    }
  };

  const selectedCode = selectedComplex ? getPropertyDisplayCode(selectedComplex) : '';
  const directWhatsappUrl = selectedComplex
    ? buildAdminWhatsAppUrl(
        `Hello! Property enquiry for ${selectedComplex.title} (ID: ${selectedCode}, ${selectedComplex.area}). Unit: ${activeUnitName}, Budget: $${customPrice.toLocaleString()} USD. ${
          inquiryNotes || questionText || 'Please share quota, payment plan & availability.'
        }`
      )
    : '#';
  const directMailtoUrl = selectedComplex
    ? buildAdminMailtoUrl(
        `Property Enquiry [${selectedCode}] — ${selectedComplex.title}`,
        `Hello,\n\nI am interested in ${selectedComplex.title} (Property ID: ${selectedCode}) in ${selectedComplex.area}.\nUnit: ${activeUnitName}\nBudget: $${customPrice.toLocaleString()} USD\nNotes: ${
          inquiryNotes || questionText || 'Please send ownership structure & availability.'
        }\n\nClient: ${userContext.name} (${userContext.email})`
      )
    : '#';

  const ownershipLabel = (type: PropertyComplex['ownershipType']) => {
    if (type === 'freehold') return t('Право собственности (Freehold)', 'Freehold');
    if (type === 'leasehold') return t('Долгосрочная аренда (Leasehold)', 'Leasehold');
    if (type === 'mixed_quota') return t('Собственность и долгосрочная аренда', 'Freehold / Leasehold Quota');
    return t('Под управлением отеля', 'Hotel Managed');
  };

  const stageLabel = (stage?: ConstructionStage) => {
    switch (stage) {
      case 'presale':
        return t('Предварительные продажи', 'Pre-Launch');
      case 'foundation':
        return t('Котлован и фундамент', 'Foundation');
      case 'structure':
        return t('Возведение каркаса', 'Structure');
      case 'finishing':
        return t('Отделка и меблировка', 'Interior Fit-Out');
      case 'handover_ready':
        return t('Готов к сдаче', 'Handover Ready');
      default:
        return t('Строится', 'Under Construction');
    }
  };

  const eiaLabel = (eia?: EiaApprovalStatus) => {
    switch (eia) {
      case 'approved':
        return t('Оценка воздействия на окружающую среду (EIA) одобрена', 'EIA Approved');
      case 'pending':
        return t('Оценка воздействия на окружающую среду (EIA) на согласовании', 'EIA Pending');
      default:
        return t('Оценка воздействия на окружающую среду (EIA) не требуется', 'EIA Exempt');
    }
  };

  const tierLabel = (tier: DeveloperProfile['verifiedTier']) => {
    if (tier === 'tier_1_public') return t('Крупный застройщик', 'Tier-1 Developer');
    if (tier === 'hospitality_group') return t('Сеть пятизвёздочных отелей', '5★ Hospitality Group');
    return t('Проверенный застройщик', 'Verified Boutique Builder');
  };

  return (
    <div className="space-y-3">
      <MarketplacePageHeader
        eyebrow={destinationName}
        title={t('Покупка недвижимости','Homes for sale')}
      />

      {/* Structured Investments Section Switcher: New Builds / Resale / Developers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <PropertyMenu scope="investments" active={activeSection}
          counts={{...(destinationId==='phuket'?{}:{new_builds:newBuildCount}),resale:resaleCount,developers:developerDirectory.length+companies.length}}
          select={id=>{setActiveSection(id as typeof activeSection);setSelectedDeveloperFilter('All');setCriteria({...criteria,kinds:[]})}}/>

        {selectedDeveloperFilter !== 'All' && activeSection !== 'developers' && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FDF6E9] border border-[#C89B3C]/35 text-xs text-[#9A6B17]">
            <span>
              {t('Застройщик:', 'Developer:')} <strong>{selectedDeveloperFilter}</strong>
            </span>
            <button
              type="button"
              onClick={() => setSelectedDeveloperFilter('All')}
              className="underline hover:text-ink cursor-pointer"
            >
              {t('Все застройщики', 'All developers')}
            </button>
          </div>
        )}
      </div>

      {activeSection === 'developers' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {companies.map(p=>{
            const stored = storedDevelopers.find(d=>d.id===p.developerId);
            return <article data-offer-card="" key={p.developerId} className="rounded-2xl bg-white p-5 space-y-3 border">
            <a className="text-lg font-semibold underline text-teal-900" target="_blank" rel="noreferrer" href={p.developerWebsite}>{stored?.name || p.developerOrBrand}</a>
            <p className="text-sm">{t(stored?.trackRecordSummaryRu || p.developerDescription,stored?.trackRecordSummary || p.developerDescriptionEn)}</p>
            {homes.filter(r=>r.project.developerId===p.developerId).map(r=><button key={r.id} className="block min-h-11 text-teal-900 underline" onClick={()=>{
              setSelectedDeveloperFilter('All');setSelectedArea('All');setCriteria(EMPTY_BUY_CRITERIA);
              setSearchIdOrTitle(r.name);setActiveSection('new_builds')
            }}>{r.name} →</button>)}
          </article>})}
          {developerDirectory.map((entry) => {
            const dev = entry.profile;
            const summaryText =
              lang === 'ru' && dev.trackRecordSummaryRu
                ? dev.trackRecordSummaryRu
                : dev.trackRecordSummary;

            return (
              <article data-offer-card=""
                key={dev.id}
                className="bg-white border border-line rounded-2xl p-6 flex flex-col justify-between gap-5 shadow-[0_2px_12px_rgba(20,23,26,0.03)] hover:border-brand/35 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-ochre mb-1">
                        <span>{tierLabel(dev.verifiedTier)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-muted">
                          {t(`С ${dev.foundedYear} года`, `Est. ${dev.foundedYear}`)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-brand">{dev.specialtyArea}</span>
                      </div>
                      <h3 className="text-card text-ink">{dev.name}</h3>
                    </div>
                  </div>

                  <p className="text-xs text-[#424950] leading-relaxed">{summaryText}</p>

                  <div className="grid grid-cols-4 gap-2 bg-mist border border-line rounded-xl p-3 text-xs">
                    <div>
                      <span className="text-[11px] text-muted block">
                        {t('Сдано', 'Completed')}
                      </span>
                      <span className="font-mono font-bold text-ink">
                        {dev.completedProjectsCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted block">
                        {t('Строится', 'Active')}
                      </span>
                      <span className="font-mono font-bold text-brand">
                        {Math.max(dev.activeProjectsCount, entry.newBuildProjects.length)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted block">
                        {t('Квартир', 'Delivered')}
                      </span>
                      <span className="font-mono font-bold text-ink">
                        {dev.totalUnitsDelivered}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted block">
                        {t('Гарантия', 'Warranty')}
                      </span>
                      <span className="font-mono font-bold text-ink">
                        {dev.warrantyYears} {t('лет', 'yrs')}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-muted">
                    <span className="font-semibold text-ink">
                      {t('Форма владения', 'Ownership focus:')}
                    </span>{' '}
                    {dev.ownershipFocus}
                  </div>

                  {entry.projects.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-line">
                      <span className="text-[11px] font-semibold text-muted block">
                        {t('Проекты в каталоге', 'Live projects in catalog:')}
                      </span>
                      <div className="space-y-1.5">
                        {entry.projects.map((proj) => (
                          <div
                            key={proj.id}
                            className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-mist border border-ink/[0.07] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-ink truncate">
                                {proj.title}
                              </div>
                              <div className="text-[11px] text-muted flex items-center gap-1.5">
                                <span>{proj.area}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {proj.dealModes.includes('buy_new')
                                    ? t('Новостройка', 'New Build')
                                    : t('Вторичное жильё', 'Secondary market')}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {onOpenProjectProfile && (
                                <button
                                  type="button"
                                  onClick={() => viewProject(proj.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-line hover:border-brand text-[11px] font-medium text-ink cursor-pointer"
                                >
                                  {t('О проекте', 'Profile')}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!getEffectiveSalePrice(proj)}
                                onClick={() => openPurchaseInquiry(proj)}
                                className="px-2.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-[11px] font-semibold cursor-pointer"
                              >
                                {t('Оставить заявку', 'Enquire')}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-line">
                  <span className="text-xs text-muted">
                    {entry.minEntryPrice > 0
                      ? t(`Цены от ${formatPrice(entry.minEntryPrice)}`, `Entry from ${formatPrice(entry.minEntryPrice)}`)
                      : t('Застройщик', 'Verified destination developer')}
                  </span>
                  {entry.projects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDeveloperFilter(dev.name);
                        setActiveSection(
                          entry.newBuildProjects.length > 0 ? 'new_builds' : 'resale'
                        );
                      }}
                      className="px-3.5 py-2 bg-mist border border-line hover:border-brand text-brand rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>{t('Объекты застройщика', 'View Projects')}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Filters & Portfolio List (New Builds / Resale) */
        <div className="space-y-3">
          {criteriaActive && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-brand/[0.06] border border-brand/20 px-4 py-3">
              <span className="text-xs font-semibold text-brand">
                {criteria.advise ? t('Подборка для вас', 'Our recommendations') : t('Ваш поиск', 'Your search')}
              </span>
              {criteriaChips.map((chip) => (
                <span key={chip} className="px-2.5 py-1 rounded-full bg-white border border-ink/[0.1] text-xs text-ink">{chip}</span>
              ))}
              <button
                type="button"
                onClick={() => setCriteria(EMPTY_BUY_CRITERIA)}
                className="ml-auto text-xs font-semibold text-ochre hover:text-brand cursor-pointer"
              >
                {t('Убрать условия подбора', 'Clear matching criteria')}
              </button>
            </div>
          )}
          {criteria.advise && advised.length > 0 && (
            <div className="grid gap-3 md:grid-cols-3">
              {advised.slice(0, 3).map(({ item, reasons }) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openPurchaseInquiry(item)}
                  className="text-left rounded-2xl bg-white border border-brand/25 p-4 space-y-2 hover:border-brand cursor-pointer"
                >
                  <div className="text-sm font-semibold text-ink">{item.title}</div>
                  <div className="text-xs text-muted">{item.area} · {formatPrice(getEffectiveSalePrice(item))}</div>
                  <div className="flex flex-wrap gap-1">
                    {reasons.map((r) => (
                      <span key={r} className="px-2 py-0.5 rounded-full bg-[#E9C978]/30 text-[11px] font-semibold text-[#7A5A12]">{t(REASON_LABEL[r][0], REASON_LABEL[r][1])}</span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="search"
              aria-label={t('Поиск недвижимости', 'Search properties')}
              title={t('Поиск по номеру, названию, району или застройщику', 'Search by ID, name, area or developer')}
              value={searchIdOrTitle}
              onChange={(e) => setSearchIdOrTitle(e.target.value)}
              placeholder={t('Название или ID', 'Name or ID')}
              className="min-w-0 flex-1 px-3 bg-[#F7F8F6] border border-line rounded-xl text-base text-ink focus:border-brand min-h-12"
            />
          </div>
          <div className="flex flex-wrap gap-2 items-start">
            <Facet title={t('Район','Area')} items={areaOptions.slice(1).filter(Boolean).map(a=>[a,a])}
              values={criteria.areas} change={areas=>setCriteria({...criteria,areas,advise:false})}/>
            <Facet title={t('Тип жилья','Property type')} items={(['villa','condo'] as const).map(id=>[id,t(...KIND_LABEL[id])])}
              values={criteria.homeTypes} change={v=>setCriteria({...criteria,homeTypes:v as BuyCriteria['homeTypes'],advise:false})}/>
            <Facet title={t('Тип сделки','Sale type')} items={(['new_build','assignment','resale'] as const).map(id=>[id,t(...KIND_LABEL[id])])}
              values={criteria.kinds} change={v=>{setActiveSection('all');setCriteria({...criteria,kinds:v as BuyCriteria['kinds'],advise:false})}}/>
            <Facet title={t('Застройщик','Developer')} items={saleComplexes.flatMap(p=>{const name=p.developerOrBrand?.trim();return name?[[name,name] as [string,string]]:[]})}
              values={criteria.developers||[]} change={developers=>{setSelectedDeveloperFilter('All');setCriteria({...criteria,developers,advise:false})}}/>
            <Facet title={t('Бюджет','Budget')} items={PRICE_BANDS.map(b=>[b.id,Number.isFinite(b.maxUsd)?formatPrice(b.minUsd)+' – '+formatPrice(b.maxUsd):formatPrice(b.minUsd)+'+'])}
              values={criteria.priceBands} change={priceBands=>setCriteria({...criteria,priceBands,advise:false})}/>
          </div>
          <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums">
            <span className="font-semibold text-ink">
              {t('Объекты с ценой', 'Priced listings')} · {pricedOffers.length}
            </span>
            <span className="text-muted">
              {t('Комплексы', 'Projects')} · {projectCount}
            </span>
          </div>
          {displayedProperties.length === 0 ? directoryCount ? (
            <p role="status" className="rounded-xl bg-mist p-3 text-sm text-ink">
              {t('Объявлений о продаже не найдено. Посмотрите комплексы из справочника и уточните наличие квартир.',
                'No matching sale listings. Browse the project directory below and ask about available homes.')}
            </p>
          ) : (
            <div className="bg-white border border-line rounded-2xl p-3 sm:p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-ink">
                {t(
                  'Ничего не найдено. Попробуйте снять часть фильтров.',
                  'No properties match your current filters.'
                )}
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('all');
                  setSelectedArea('All');
                  setSelectedDeveloperFilter('All');
                  setSearchIdOrTitle('');
                  setCriteria(EMPTY_BUY_CRITERIA);
                }}
                className="px-4 py-2 bg-brand text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                {t('Сбросить фильтры', 'Reset Filters')}
              </button>

          <Discover initial="homes"/>
          <SearchAssistance destinationId={destinationId} key={JSON.stringify([destinationId,activeSection,isAuthenticated])}
                type="purchase_inquiry" topic={t('Подбор недвижимости для покупки','Home purchase')+' · '+destinationName}
                criteria={[activeSection === 'new_builds' ? t('Новостройки','New developments') :
                  activeSection === 'resale' ? t('Вторичное жильё','Secondary market') : '',
                  effectiveSelectedArea === 'All' ? '' : effectiveSelectedArea,
                  selectedDeveloperFilter === 'All' ? '' : selectedDeveloperFilter, searchIdOrTitle.trim(), ...criteriaChips]}
                authenticated={isAuthenticated} login={onRequireAuth} send={onCreateEnquiry}/>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {displayedProperties.map((p) => {
                const propCode = getPropertyDisplayCode(p);
                const salePrice = getEffectiveSalePrice(p);
                const supportsRental =
                  p.dealModes.includes('rent_short') || p.dealModes.includes('rent_long');
                const displayAreaSqm = p.areaSqm || p.unitSummaries[0]?.areaSqm;
                const devSpecs = p.newDevelopmentSpecs;

                return (
                  <article data-offer-card=""
                    key={p.id}
                    className="bg-white border border-line rounded-2xl overflow-visible flex flex-col sm:flex-row items-stretch hover:border-brand/35 shadow-[0_2px_12px_rgba(20,23,26,0.03)] hover:shadow-[0_12px_28px_rgba(20,23,26,0.08)] transition-all duration-200 group"
                  >
                    <div className="sm:w-48 aspect-[16/10] sm:aspect-auto shrink-0 overflow-hidden bg-wash rounded-t-2xl sm:rounded-l-2xl sm:rounded-tr-none">
                      <PropertyMedia
                        id={p.id}
                        imageSrc={p.galleryImages?.[0]}
                        title={p.title}
                        area={p.area}
                        destinationId={destinationId}
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="min-w-0 p-3 sm:p-4 flex-1 flex flex-col justify-between gap-3 break-words">
                      <div className="space-y-1.5">
                        <h3 className="text-card text-ink group-hover:text-brand transition-colors">
                          {p.title}
                        </h3>

                        <div className="grid grid-cols-12 gap-3 bg-mist p-3 rounded-xl border border-line text-xs items-center">
                          <div className="col-span-6">
                            <span className="text-muted text-[11px] block mb-0.5">
                              {salePrice ? t('Цена от', 'From') : t('Продажа', 'Sale')}
                            </span>
                            {salePrice ? <InstantPriceConverter
                              usdAmount={salePrice}
                              compact
                              tone="light"
                              priceClassName="font-mono font-bold text-ink tabular-nums"
                            /> : t('Уточнить наличие', 'Check availability')}
                          </div>
                          <div className="col-span-6">
                            <span className="text-muted text-[11px] block mb-0.5">
                              {devSpecs?.offPlanUnitsLeft != null
                                ? t('Осталось', 'Left')
                                : t('Объектов', 'Units')}
                            </span>
                            <span className="font-mono font-bold text-ink tabular-nums">
                              {devSpecs?.offPlanUnitsLeft ?? inventoryCount(p.unitSummaries.filter(u => u.salePrice > 0))}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span className="font-mono text-[11px] font-semibold text-ochre inline-flex items-center gap-0.5">
                            <Hash className="w-3 h-3" />
                            {propCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-brand font-semibold">{p.area}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ownershipLabel(p.ownershipType)}</span>
                          {supportsRental && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-confirmed font-medium">
                                {t('Также можно арендовать', 'Also available to rent')}
                              </span>
                            </>
                          )}
                          {p.approvalStatus !== 'approved' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-ochre capitalize">{p.approvalStatus}</span>
                            </>
                          )}
                        </div>

                        {(p.developerOrBrand || p.completionQuarter) && (
                          <div className="text-[11px] text-muted font-medium flex flex-wrap items-center gap-1.5">
                            {p.developerOrBrand && (
                              <button
                                type="button"
                                onClick={() => setActiveSection('developers')}
                                className="text-brand hover:underline font-semibold cursor-pointer"
                              >
                                {p.developerOrBrand}
                              </button>
                            )}
                            {!p.handoverConfirmed && p.completionQuarter && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{handoverLabel(p.completionQuarter, t)}</span>
                              </>
                            )}
                            {displayAreaSqm ? <><span aria-hidden="true">·</span>
                            <span>
                              {displayAreaSqm} {t('м²', 'm²')}
                            </span></> : null}
                          </div>
                        )}

                        <p className="text-xs text-muted leading-relaxed line-clamp-2">
                          {p.description}
                        </p>

                        {devSpecs && (
                          <div className="mt-2 p-3 rounded-xl bg-mist border border-line space-y-2 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-brand inline-flex items-center gap-1">
                                <Layers className="w-3 h-3" />
                                {p.handoverConfirmed ? t('Сдан','Completed') : [stageLabel(devSpecs.constructionStage),devSpecs.handoverQuarter].join(' · ')}
                              </span>
                              <span
                                className={`font-semibold ${
                                  devSpecs.eiaStatus === 'approved'
                                    ? 'text-confirmed'
                                    : 'text-ochre'
                                }`}
                              >
                                {eiaLabel(devSpecs.eiaStatus)}
                              </span>
                            </div>

                            {typeof devSpecs.foreignFreeholdQuotaPct === 'number' && (
                              <div className="space-y-1">
                                <div className="flex justify-between text-muted">
                                  <span>
                                    {t('Квота на покупку в собственность иностранцами', 'Foreign Freehold Quota')}
                                  </span>
                                  <span className="font-mono font-semibold text-ink">
                                    {devSpecs.foreignFreeholdQuotaPct}%
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-[#E6E1D8] overflow-hidden">
                                  <div
                                    className="h-full bg-brand rounded-full"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, devSpecs.foreignFreeholdQuotaPct))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
                              {devSpecs.paymentPlanSteps.length > 0 && (
                                <span className="font-mono text-ink">
                                  {t('Рассрочка:', 'Plan:')}{' '}
                                  {devSpecs.paymentPlanSteps.map((s) => `${s.pct}%`).join(' / ')}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isAdmin && onUpdateComplex && (
                          <button
                            type="button"
                            onClick={() => handleOpenStudio(p)}
                            className="px-3 py-2 bg-mist border border-line hover:border-brand text-ink hover:text-brand rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t('Изменить', 'Edit')}</span>
                          </button>
                        )}
                        {onOpenProjectProfile && (
                          <button
                            type="button"
                            data-offer-action="" onClick={() => viewProject(p.id)}
                            className="px-3 py-2 bg-white border border-ink/[0.14] hover:border-brand text-ink hover:text-brand rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                          >
                            {t('О проекте', 'Project Profile')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!salePrice}
                          onClick={() => openPurchaseInquiry(p)}
                          className="px-4 py-2 bg-brand hover:bg-brand-hover text-white rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{t('Условия и заявка', 'Details & enquiry')}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {directoryCount > 0 && (
            <BangGuide destinationId={destinationId} section="homes" query={searchIdOrTitle} />
          )}
        </div>
      )}

      {canPublish && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => handleOpenStudio(null)}
            className="min-h-11 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {isAdmin
                ? t('Добавить объект', 'Add Property')
                : t('Разместить объект', 'Apply to List Property')}
            </span>
          </button>
        </div>
      )}

      {/* Purchase enquiry */}
      <AnimatePresence>
        {selectedComplex && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white text-ink border border-line rounded-2xl max-w-4xl w-full overflow-y-auto grid grid-cols-1 md:grid-cols-12 max-h-[90dvh] shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-line col-span-full flex justify-between items-center bg-mist">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Landmark className="w-4 h-4 text-brand" />
                  <span className="font-display font-semibold text-sm text-ink">
                    {t('Покупка недвижимости', 'Purchase enquiry')} ·{' '}
                    {selectedComplex.title}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-ochre">
                    ID: {selectedCode}
                  </span>
                </div>
                <button
                  aria-label={t('Закрыть', 'Close')}
                  type="button"
                  onClick={() => setSelectedComplex(null)}
                  className="text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Floor plans, budget and payment schedule */}
              <div className="md:col-span-5 p-6 border-r border-line space-y-5 md:overflow-y-auto md:max-h-[78dvh] bg-white">
                {selectedComplex.unitSummaries.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted block">
                      {t('Планировка', 'Unit / Floorplan')}
                    </label>
                    <select
                      value={selectedUnitIdx}
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        setSelectedUnitIdx(idx);
                        const u = selectedComplex.unitSummaries[idx];
                        setCustomPrice(u?.salePrice > 0 ? u.salePrice : getEffectiveSalePrice(selectedComplex));
                      }}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-xs text-ink"
                    >
                      {selectedComplex.unitSummaries.map((u, idx) => (
                        <option key={`${u.name}_${idx}`} value={idx}>
                          {u.name} · {u.bedrooms}BR · {u.areaSqm} {t('м²', 'm²')}
                          {u.salePrice ? ` (${formatPrice(u.salePrice)})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-3">
                  <CurrencyConverterWidget
                    compact
                    showRateHint
                    tone="light"
                    usdReferenceAmount={customPrice}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">
                      {t('Бюджет покупки', 'Acquisition budget')}
                    </span>
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {formatPrice(customPrice)} {currency}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={t('Бюджет покупки', 'Acquisition budget')}
                    min={Math.max(1, Math.round((selectedUnit?.salePrice || getEffectiveSalePrice(selectedComplex)) * 0.75))}
                    max={Math.round((selectedUnit?.salePrice || getEffectiveSalePrice(selectedComplex)) * 1.4)}
                    step={1}
                    value={customPrice}
                    onChange={(e) => setCustomPrice(Number(e.target.value))}
                    className="w-full h-1.5 bg-wash cursor-pointer accent-brand"
                  />
                </div>

                {selectedComplex.newDevelopmentSpecs && (
                  <div className="bg-[#FDF6E9] border border-[#C89B3C]/30 p-3.5 rounded-xl space-y-2 text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#9A6B17]">
                      <span>{t('График платежей застройщику', 'Developer Payment Plan')}</span>
                      <span>
                        {stageLabel(selectedComplex.newDevelopmentSpecs.constructionStage)} ·{' '}
                        {selectedComplex.newDevelopmentSpecs.handoverQuarter}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {selectedComplex.newDevelopmentSpecs.paymentPlanSteps.map((step, i) => (
                        <div key={`${step.stage}_${i}`} className="flex justify-between text-[11px] text-[#424950]">
                          <span>
                            {step.stage} ({step.dueTiming})
                          </span>
                          <span className="font-mono font-semibold text-ink">{step.pct}%</span>
                        </div>
                      ))}
                    </div>
                    {(selectedComplex.newDevelopmentSpecs.sinkingFundThbPerSqm ||
                      selectedComplex.newDevelopmentSpecs.camFeeUsdPerSqmMonth) && (
                      <div className="pt-1.5 border-t border-[#C89B3C]/25 flex flex-wrap gap-3 text-[11px] text-muted">
                        {selectedComplex.newDevelopmentSpecs.sinkingFundThbPerSqm && (
                          <span>
                            Sinking Fund: ฿{selectedComplex.newDevelopmentSpecs.sinkingFundThbPerSqm}/m²
                          </span>
                        )}
                        {selectedComplex.newDevelopmentSpecs.camFeeUsdPerSqmMonth && (
                          <span>
                            CAM: ${selectedComplex.newDevelopmentSpecs.camFeeUsdPerSqmMonth}/m²/mo
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Contact the broker */}
              <div className="md:col-span-7 p-6 bg-mist flex flex-col justify-between md:overflow-y-auto md:max-h-[78dvh] gap-5">
                {/* Real Reservation Inquiry or Question Box */}
                <div className="bg-white border border-line rounded-2xl p-5 space-y-3.5 shadow-xs">
                  <div className="grid grid-cols-2 gap-1.5 bg-wash p-1 rounded-xl border border-line text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setModalActionMode('reserve');
                        setInquiryError(null);
                      }}
                      className={`py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                        modalActionMode === 'reserve'
                          ? 'bg-brand text-white shadow-xs'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {t('Заявка на покупку', 'Reserve / Buy')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalActionMode('question');
                        setInquiryError(null);
                      }}
                      className={`py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                        modalActionMode === 'question'
                          ? 'bg-brand text-white shadow-xs'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {t('Задать вопрос', 'Ask a Question')}
                    </button>
                  </div>

                  {inquiryError && (
                    <div className="p-2.5 rounded-xl bg-[#FDECEC] border border-[#C53030]/25 text-[#C53030] text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{inquiryError}</span>
                    </div>
                  )}

                  {inquirySuccess ? (
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-[#ECF7F2] border border-confirmed/25 text-confirmed text-xs flex items-center gap-2 font-medium">
                        <CheckCircle className="w-4 h-4 shrink-0" />
                        <span>
                          {inquirySuccess === 'reserve'
                            ? t(
                                `Заявка по объекту ${selectedCode} сохранена. Статус можно проверить в личном кабинете.`,
                                `Reservation inquiry for ${selectedCode} saved. Our advisor will reach out with title & quota details.`
                              )
                            : t(
                                `Вопрос по объекту ${selectedCode} отправлен. Ответ можно посмотреть в личном кабинете.`,
                                `Question for ${selectedCode} sent and tracked in your My Hub dashboard.`
                              )}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={directWhatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-2.5 px-3 bg-confirmed hover:bg-[#116847] text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                        </a>
                        <a
                          href={directMailtoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-2.5 px-3 bg-mist border border-ink/[0.14] hover:border-brand text-ink font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Mail className="w-3.5 h-3.5 text-brand" />
                          <span>{ADMIN_CONTACT_EMAIL}</span>
                        </a>
                      </div>
                    </div>
                  ) : modalActionMode === 'reserve' ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-confirmed">
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {t('Условия сделки', 'Submit Acquisition Reservation')}
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={500}
                        placeholder={t(
                          'Квота Freehold, условия рассрочки или удобная дата просмотра',
                          'Structure preference (e.g. Freehold quota check, viewing date, payment plan)...'
                        )}
                        value={inquiryNotes}
                        onChange={(e) => setInquiryNotes(e.target.value)}
                        className="w-full px-3 py-2.5 bg-mist border border-ink/[0.14] rounded-xl text-xs text-ink outline-none focus:border-brand"
                      />
                      <button
                        type="button"
                        onClick={() => void handleReserveInquiry()}
                        disabled={inquirySaving}
                        className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {inquirySaving
                          ? t('Сохраняем…', 'Saving inquiry...')
                          : isAuthenticated
                            ? t('Отправить заявку на покупку', 'Submit Reservation Inquiry')
                            : t('Войти через Google и отправить', 'Sign in with Google to Reserve')}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleAskAdvisor} className="space-y-3">
                      <textarea
                        rows={3}
                        required
                        maxLength={1500}
                        placeholder={t(
                          'Квота Freehold, налоги при покупке, график платежей или просмотр по видеосвязи',
                          'Ask about Freehold quota, closing taxes, payment schedule, or a live video tour...'
                        )}
                        value={questionText}
                        onChange={(e) => setQuestionText(e.target.value)}
                        className="w-full px-3 py-2.5 bg-mist border border-ink/[0.14] rounded-xl text-xs text-ink outline-none focus:border-brand"
                      />
                      <button
                        type="submit"
                        disabled={inquirySaving}
                        className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {inquirySaving
                          ? t('Отправляем…', 'Sending...')
                          : isAuthenticated
                            ? t('Отправить вопрос брокеру', 'Send Question to Advisor')
                            : t('Войти через Google', 'Sign in with Google')}
                      </button>
                    </form>
                  )}

                  {/* Always-available direct contact handoff */}
                  <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                    <span>{t('Связаться с брокером:', 'Direct advisor line:')}</span>
                    <div className="flex items-center gap-3">
                      <a
                        href={directWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-confirmed font-medium hover:underline inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>{ADMIN_WHATSAPP_DISPLAY}</span>
                      </a>
                      <a
                        href={directMailtoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand font-medium hover:underline inline-flex items-center gap-1"
                      >
                        <Mail className="w-3 h-3" />
                        <span>{ADMIN_CONTACT_EMAIL}</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end border-t border-line pt-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedComplex(null)}
                    className="px-4 py-2 bg-white border border-ink/[0.14] hover:bg-wash rounded-xl text-xs font-medium text-ink cursor-pointer"
                  >
                    {t('Закрыть', 'Close')}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* UNIFIED PROPERTY STUDIO MODAL (Rentals + Sales, Single Data Model) */}
      <AnimatePresence>
        {studioOpen && (
          <AdminPropertyStudioModal
            isOpen={studioOpen}
            onClose={() => {
              setStudioOpen(false);
              setEditingComplex(null);
            }}
            destinationId={destinationId}
            destinationName={destinationName}
            isAdmin={isAdmin}
            taxonomies={taxonomies}
            initialComplex={editingComplex ? sourceProjects.find(p => p.id === editingComplex.id) ?? editingComplex : null}
            onCreateComplex={async ({ complex, units, structure }) => {
              await onCreateComplex({
                complex,
                units,
                structure, initialUnit: units[0],
              });
            }}
            onUpdateComplex={onUpdateComplex}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
