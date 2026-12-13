import { saleProject } from '../domain/market';
import {
  adviseRank,
  EMPTY_BUY_CRITERIA,
  isBuyCriteriaEmpty,
  PRICE_BANDS,
  type BuyCriteria,
} from '../domain/buySearch';
import React, { useState, useMemo, useEffect } from 'react';
import { authHeaders } from '../services/ledgerClient';
import MarketplacePageHeader from './MarketplacePageHeader';
import { motion, AnimatePresence } from 'motion/react';
import {
  Landmark,
  Percent,
  ShieldCheck,
  Cpu,
  X,
  Calculator,
  FileText,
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
  destinationId: string;
  destinationName: string;
  /** Developers stored in Firestore (published ones); merged into the directory over the seed. */
  storedDevelopers?: DeveloperProfile[];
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
  externalSearchQuery?: { query: string; timestamp: number; criteria?: BuyCriteria } | null;
}

function getEffectiveAdr(c: PropertyComplex): number {
  if (Number.isFinite(c.adr) && c.adr >= 0) return c.adr;
  if (c.minPricePerNight > 0) return c.minPricePerNight;
  if (c.minPricePerMonth > 0) return Math.max(85, Math.round(c.minPricePerMonth / 22));
  return Math.max(140, Math.round(getEffectiveSalePrice(c) / 1800));
}

export default function InvestmentRealEstate({
  complexes,
  destinationId,
  destinationName,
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
  const [activeSection, setActiveSection] = useState<'all' | 'new_builds' | 'resale' | 'developers'>(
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
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!externalSearchQuery) return;
    setSearchIdOrTitle(externalSearchQuery.query || '');
    setSelectedArea('All');
    setSelectedDeveloperFilter('All');
    setCriteria(externalSearchQuery.criteria || EMPTY_BUY_CRITERIA);
    setActiveSection('all');
  }, [externalSearchQuery]);

  const [customPrice, setCustomPrice] = useState<number>(350000);
  const [occupancyProj, setOccupancyProj] = useState<number>(80);
  const [adrProj, setAdrProj] = useState<number>(180);
  const [modalActionMode, setModalActionMode] = useState<'reserve' | 'question'>('reserve');
  const [inquiryNotes, setInquiryNotes] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [inquirySaving, setInquirySaving] = useState(false);
  const [inquirySuccess, setInquirySuccess] = useState<'reserve' | 'question' | null>(null);
  const [inquiryError, setInquiryError] = useState<string | null>(null);

  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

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
        (c) => c.dealModes.includes('buy_resale') || !c.dealModes.includes('buy_new')
      ).length,
    [saleComplexes]
  );

  const developerDirectory = useMemo(
    () => buildDeveloperDirectory(complexes, destinationId, storedDevelopers),
    [complexes, destinationId, storedDevelopers]
  );

  const areaOptions = useMemo(() => {
    const uniqueAreas = Array.from(new Set(saleComplexes.map((p) => p.area)));
    return ['All', ...uniqueAreas];
  }, [saleComplexes]);

  const effectiveSelectedArea = areaOptions.includes(selectedArea) ? selectedArea : 'All';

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
        p.dealModes.includes('buy_new')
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

  const advised = useMemo(
    () => (criteria.advise ? adviseRank(filteredProperties.filter(p => getEffectiveSalePrice(p) > 0)) : []),
    [criteria.advise, filteredProperties]
  );
  const KIND_LABEL: Record<string, [string, string]> = {
    new_build: ['Новостройка', 'New build'],
    assignment: ['Переуступка', 'Assignment'],
    resale: ['Вторичка', 'Resale'],
    villa: ['Вилла', 'Villa'],
    condo: ['Кондо', 'Condo'],
  };
  const REASON_LABEL: Record<string, [string, string]> = {
    yield: ['доходность от 7%', 'yield 7%+'],
    installment: ['есть рассрочка', 'payment plan'],
    handover: ['скоро сдача', 'handover soon'],
  };
  const criteriaChips = [
    ...criteria.areas,
    ...criteria.kinds.map((k) => t(KIND_LABEL[k][0], KIND_LABEL[k][1])),
    ...criteria.homeTypes.map((k) => t(KIND_LABEL[k][0], KIND_LABEL[k][1])),
    ...criteria.priceBands.map((id) => {
      const b = PRICE_BANDS.find((x) => x.id === id)!;
      return Number.isFinite(b.maxUsd) ? `${formatPrice(b.minUsd)} – ${formatPrice(b.maxUsd)}` : `${formatPrice(b.minUsd)}+`;
    }),
    ...(criteria.installment ? [t('Рассрочка', 'Payment plan')] : []),
  ];

  const handleOpenSimulator = (complex: PropertyComplex) => {
    const salePrice = getEffectiveSalePrice(complex);
    if (!salePrice) return;
    const adr = getEffectiveAdr(complex);
    setSelectedComplex(complex);
    setSelectedUnitIdx(0);
    setCustomPrice(salePrice);
    setOccupancyProj(complex.occupancyRate ?? 80);
    setAdrProj(adr);
    setModalActionMode('reserve');
    setInquiryNotes('');
    setQuestionText('');
    setInquirySuccess(null);
    setInquiryError(null);
    setAiReport(null);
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

  const simulatedGrossRevenue = Math.round(adrProj * 365 * (occupancyProj / 100));
  const estimatedManagementDeductions = Math.round(simulatedGrossRevenue * 0.15);
  const simulatedMaintenanceCost = Math.round(customPrice * 0.012);
  const simulatedNetRevenue = simulatedGrossRevenue - estimatedManagementDeductions - simulatedMaintenanceCost;
  const simulatedNetYield = parseFloat(((simulatedNetRevenue / Math.max(1, customPrice)) * 100).toFixed(2));

  const handleRunGeminiAnalyst = async () => {
    if (!selectedComplex) return;
    setAiLoading(true);
    setAiReport(null);
    try {
      const res = await fetch('/api/gemini/investment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({
          propertyTitle: `${selectedComplex.title} (${getPropertyDisplayCode(selectedComplex)})`,
          propertyArea: selectedComplex.area,
          destinationName,
          purchasePrice: getEffectiveSalePrice(selectedComplex),
          projectedYield: selectedComplex.projectedYield ?? 0,
          occupancyRate: occupancyProj,
          maintenanceCost: simulatedMaintenanceCost,
          customBudget: customPrice,
          occupancyProjection: occupancyProj,
          adrProjection: adrProj,
          lang,
        }),
      });
      if (res.status === 401 || res.status === 429) {
        setAiReport(
          res.status === 401
            ? t('Войдите в аккаунт, чтобы построить отчёт.', 'Sign in to build the report.')
            : t('Лимит отчётов на этот час исчерпан. Попробуйте позже.', 'Report limit reached for this hour. Try again later.')
        );
        return;
      }
      if (!res.ok) throw new Error('Report failed');
      const data = await res.json();
      setAiReport(data.text);
    } catch (err) {
      console.error('InvestmentRealEstate operation failed');
      setAiReport(
        t(
          'Не удалось сформировать отчёт. Попробуйте ещё раз.',
          'Failed to build investment report. Please try again.'
        )
      );
    } finally {
      setAiLoading(false);
    }
  };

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
          `Target yield: ${simulatedNetYield}% (${occupancyProj}% occ @ $${adrProj}/nt)`,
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
      setInquiryError(t('Напишите ваш вопрос.', 'Please write your question.'));
      return;
    }
    setInquiryError(null);
    setInquirySaving(true);
    try {
      const code = getPropertyDisplayCode(selectedComplex);
      await onCreateEnquiry({
        enquiryType: 'property_question',
        subjectTitle: `Investment Question: ${selectedComplex.title}`,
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
        `Hello! Investment enquiry for ${selectedComplex.title} (ID: ${selectedCode}, ${selectedComplex.area}). Unit: ${activeUnitName}, Budget: $${customPrice.toLocaleString()} USD. ${
          inquiryNotes || questionText || 'Please share quota, payment plan & availability.'
        }`
      )
    : '#';
  const directMailtoUrl = selectedComplex
    ? buildAdminMailtoUrl(
        `Investment Enquiry [${selectedCode}] — ${selectedComplex.title}`,
        `Hello,\n\nI am interested in ${selectedComplex.title} (Property ID: ${selectedCode}) in ${selectedComplex.area}.\nUnit: ${activeUnitName}\nModeled Budget: $${customPrice.toLocaleString()} USD\nNotes: ${
          inquiryNotes || questionText || 'Please send ownership structure & availability.'
        }\n\nClient: ${userContext.name} (${userContext.email})`
      )
    : '#';

  const ownershipLabel = (type: PropertyComplex['ownershipType']) => {
    if (type === 'freehold') return t('Freehold (полная собственность)', 'Freehold');
    if (type === 'leasehold') return t('Leasehold (долгосрочная аренда)', 'Leasehold');
    if (type === 'mixed_quota') return t('Freehold / Leasehold квота', 'Freehold / Leasehold Quota');
    return t('Отельное управление', 'Hotel Managed');
  };

  const stageLabel = (stage?: ConstructionStage) => {
    switch (stage) {
      case 'presale':
        return t('Пресейл (Pre-launch)', 'Pre-Launch');
      case 'foundation':
        return t('Котлован и фундамент', 'Foundation');
      case 'structure':
        return t('Каркас и этажи', 'Structure');
      case 'finishing':
        return t('Отделка и меблировка', 'Interior Fit-Out');
      case 'handover_ready':
        return t('Сдан (Ready)', 'Handover Ready');
      default:
        return t('В строительстве', 'Under Construction');
    }
  };

  const eiaLabel = (eia?: EiaApprovalStatus) => {
    switch (eia) {
      case 'approved':
        return t('EIA одобрен', 'EIA Approved');
      case 'pending':
        return t('Ожидание EIA', 'EIA Pending');
      default:
        return t('EIA не требуется', 'EIA Exempt');
    }
  };

  const tierLabel = (tier: DeveloperProfile['verifiedTier']) => {
    if (tier === 'tier_1_public') return t('Крупный застройщик', 'Tier-1 Developer');
    if (tier === 'hospitality_group') return t('Отельная группа 5★', '5★ Hospitality Group');
    return t('Проверенный застройщик', 'Verified Boutique Builder');
  };

  return (
    <div className="space-y-8">
      <MarketplacePageHeader
        eyebrow={<>{destinationName} · {t('Новостройки, готовое жильё и застройщики', 'New Builds, Resale & Vetted Developers')}</>}
        title={<>{t('Инвестиции и покупка недвижимости', 'Real Estate Sales & Yield Investments')}</>}
        description={<>{t(
              `Новостройки, готовое жильё и проверенные застройщики в локации ${destinationName}. Здесь можно рассчитать доходность и проверить разрешение EIA и квоту Freehold.`,
              `Unified portfolio of developer off-plan releases, title-ready resale properties, and vetted builders in ${destinationName}. Model net rental yields, verify EIA approvals, and inspect Freehold quotas.`
            )}</>}
        actions={<>
          {canPublish && (
          <button
            type="button"
            onClick={() => handleOpenStudio(null)}
            className="px-4 py-2.5 bg-white border border-[#14171A]/[0.14] hover:border-[#0F4C4C] text-[#14171A] hover:text-[#0F4C4C] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {isAdmin
                ? t('Добавить объект', 'Add Property')
                : t('Разместить объект', 'Apply to List Property')}
            </span>
          </button>
          )}</>}
      />

      {/* Structured Investments Section Switcher: New Builds / Resale / Developers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-[#F2EFE9] p-1.5 rounded-2xl border border-[#14171A]/[0.08]">
          <button type="button" onClick={() => { setActiveSection('all'); setSelectedDeveloperFilter('All'); }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${activeSection === 'all' ? 'bg-[#0F4C4C] text-white' : 'text-[#5E666E]'}`}>
            {t('Все объекты', 'All properties')}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSection('new_builds');
              setSelectedDeveloperFilter('All');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'new_builds'
                ? 'bg-[#0F4C4C] text-white shadow-xs'
                : 'text-[#5E666E] hover:text-[#14171A]'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            <span>{t('Новостройки', 'New Builds')}</span>
            <span className="font-mono text-[11px] opacity-80">{newBuildCount}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection('resale');
              setSelectedDeveloperFilter('All');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'resale'
                ? 'bg-[#0F4C4C] text-white shadow-xs'
                : 'text-[#5E666E] hover:text-[#14171A]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>{t('Вторичное жильё', 'Resale Homes')}</span>
            <span className="font-mono text-[11px] opacity-80">{resaleCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('developers')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'developers'
                ? 'bg-[#0F4C4C] text-white shadow-xs'
                : 'text-[#5E666E] hover:text-[#14171A]'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>{t('Застройщики', 'Developers')}</span>
            <span className="font-mono text-[11px] opacity-80">{developerDirectory.length}</span>
          </button>
        </div>

        {selectedDeveloperFilter !== 'All' && activeSection !== 'developers' && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FDF6E9] border border-[#C89B3C]/35 text-xs text-[#9A6B17]">
            <span>
              {t('Застройщик:', 'Developer:')} <strong>{selectedDeveloperFilter}</strong>
            </span>
            <button
              type="button"
              onClick={() => setSelectedDeveloperFilter('All')}
              className="underline hover:text-[#14171A] cursor-pointer"
            >
              {t('Сбросить', 'Clear')}
            </button>
          </div>
        )}
      </div>

      {activeSection === 'developers' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {developerDirectory.map((entry) => {
            const dev = entry.profile;
            const summaryText =
              lang === 'ru' && dev.trackRecordSummaryRu
                ? dev.trackRecordSummaryRu
                : dev.trackRecordSummary;

            return (
              <article
                key={dev.id}
                className="bg-white border border-[#14171A]/[0.08] rounded-2xl p-6 flex flex-col justify-between gap-5 shadow-[0_2px_12px_rgba(20,23,26,0.03)] hover:border-[#0F4C4C]/35 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#A57A22] mb-1">
                        <span>{tierLabel(dev.verifiedTier)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#5E666E]">
                          {t(`С ${dev.foundedYear} года`, `Est. ${dev.foundedYear}`)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#0F4C4C]">{dev.specialtyArea}</span>
                      </div>
                      <h3 className="text-card text-[#14171A]">{dev.name}</h3>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[11px] text-[#5E666E] block">
                        {t('Средняя доходность', 'Avg Yield')}
                      </span>
                      <span className="font-mono font-bold text-base text-[#157F56]">
                        +{entry.avgYield}%
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#424950] leading-relaxed">{summaryText}</p>

                  <div className="grid grid-cols-4 gap-2 bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-3 text-xs">
                    <div>
                      <span className="text-[11px] text-[#5E666E] block">
                        {t('Сдано', 'Completed')}
                      </span>
                      <span className="font-mono font-bold text-[#14171A]">
                        {dev.completedProjectsCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#5E666E] block">
                        {t('В стройке', 'Active')}
                      </span>
                      <span className="font-mono font-bold text-[#0F4C4C]">
                        {Math.max(dev.activeProjectsCount, entry.newBuildProjects.length)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#5E666E] block">
                        {t('Квартир', 'Delivered')}
                      </span>
                      <span className="font-mono font-bold text-[#14171A]">
                        {dev.totalUnitsDelivered}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#5E666E] block">
                        {t('Гарантия', 'Warranty')}
                      </span>
                      <span className="font-mono font-bold text-[#14171A]">
                        {dev.warrantyYears} {t('л.', 'yrs')}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-[#5E666E]">
                    <span className="font-semibold text-[#14171A]">
                      {t('Формат права:', 'Ownership focus:')}
                    </span>{' '}
                    {dev.ownershipFocus}
                  </div>

                  {entry.projects.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[#14171A]/[0.08]">
                      <span className="text-[11px] font-semibold text-[#5E666E] block">
                        {t('Актуальные проекты в каталоге:', 'Live projects in catalog:')}
                      </span>
                      <div className="space-y-1.5">
                        {entry.projects.map((proj) => (
                          <div
                            key={proj.id}
                            className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#FAF8F4] border border-[#14171A]/[0.07] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#14171A] truncate">
                                {proj.title}
                              </div>
                              <div className="text-[11px] text-[#5E666E] flex items-center gap-1.5">
                                <span>{proj.area}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {proj.dealModes.includes('buy_new')
                                    ? t('Новостройка', 'New Build')
                                    : t('Вторичное', 'Resale')}
                                </span>
                                {proj.minSalePrice > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono font-semibold text-[#14171A]">
                                      {formatPrice(proj.minSalePrice)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {onOpenProjectProfile && (
                                <button
                                  type="button"
                                  onClick={() => onOpenProjectProfile(proj.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#14171A]/[0.12] hover:border-[#0F4C4C] text-[11px] font-medium text-[#14171A] cursor-pointer"
                                >
                                  {t('Профиль', 'Profile')}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!getEffectiveSalePrice(proj)}
                                onClick={() => handleOpenSimulator(proj)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                ROI
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#14171A]/[0.08]">
                  <span className="text-xs text-[#5E666E]">
                    {entry.minEntryPrice > 0
                      ? t(`Вход от ${formatPrice(entry.minEntryPrice)}`, `Entry from ${formatPrice(entry.minEntryPrice)}`)
                      : t('Проверенный застройщик', 'Verified destination developer')}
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
                      className="px-3.5 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] hover:border-[#0F4C4C] text-[#0F4C4C] rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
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
      ) : !saleComplexes.length ? null : (
        /* Filters & Portfolio List (New Builds / Resale) */
        <div className="space-y-6">
          {criteriaActive && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#0F4C4C]/[0.06] border border-[#0F4C4C]/20 px-4 py-3">
              <span className="text-xs font-semibold text-[#0F4C4C]">
                {criteria.advise ? t('Подборка от команды', 'Our recommendations') : t('Ваш поиск', 'Your search')}
              </span>
              {criteriaChips.map((chip) => (
                <span key={chip} className="px-2.5 py-1 rounded-full bg-white border border-[#14171A]/[0.1] text-xs text-[#14171A]">{chip}</span>
              ))}
              <button
                type="button"
                onClick={() => setCriteria(EMPTY_BUY_CRITERIA)}
                className="ml-auto text-xs font-semibold text-[#A57A22] hover:text-[#0F4C4C] cursor-pointer"
              >
                {t('Сбросить поиск', 'Clear search')}
              </button>
            </div>
          )}
          {criteria.advise && advised.length > 0 && (
            <div className="grid gap-3 md:grid-cols-3">
              {advised.slice(0, 3).map(({ item, reasons }) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenSimulator(item)}
                  className="text-left rounded-2xl bg-white border border-[#0F4C4C]/25 p-4 space-y-2 hover:border-[#0F4C4C] cursor-pointer"
                >
                  <div className="text-sm font-semibold text-[#14171A]">{item.title}</div>
                  <div className="text-xs text-[#5E666E]">{item.area} · {formatPrice(getEffectiveSalePrice(item))}</div>
                  <div className="flex flex-wrap gap-1">
                    {reasons.map((r) => (
                      <span key={r} className="px-2 py-0.5 rounded-full bg-[#E9C978]/30 text-[11px] font-semibold text-[#7A5A12]">{t(REASON_LABEL[r][0], REASON_LABEL[r][1])}</span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-3 bg-white border border-[#14171A]/[0.08] p-3.5 rounded-2xl shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
            <div className="flex flex-wrap items-center gap-3 pl-1">
              <span className="text-xs font-medium text-[#5E666E] tabular-nums">
                {activeSection === 'all' ? t(`Объектов: ${filteredProperties.length}`, `Properties: ${filteredProperties.length}`)
                  : activeSection === 'new_builds'
                  ? t(
                      `Новостроек в каталоге: ${filteredProperties.length}`,
                      `${filteredProperties.length} off-plan ${filteredProperties.length === 1 ? 'project' : 'projects'}`
                    )
                  : t(
                      `Вторичных объектов: ${filteredProperties.length}`,
                      `${filteredProperties.length} resale ${filteredProperties.length === 1 ? 'property' : 'properties'}`
                    )}
              </span>
              <input
                type="text"
                aria-label={t('Поиск недвижимости', 'Search properties')}
                value={searchIdOrTitle}
                onChange={(e) => setSearchIdOrTitle(e.target.value)}
                placeholder={t(
                  'Номер, название или застройщик',
                  'Search by Property ID, name, developer...'
                )}
                className="px-3 py-1.5 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-xs text-[#14171A] placeholder-[#8A929A] focus:outline-none focus:border-[#0F4C4C] min-h-11 min-w-[220px]"
              />
            </div>
            <select className="md:hidden min-h-11 rounded-xl border px-3 text-sm w-full"
              aria-label={t('Район', 'District')} value={effectiveSelectedArea}
              onChange={event => setSelectedArea(event.target.value)}>
              {areaOptions.map(area => (
                <option key={area} value={area}>{area === 'All' ? t('Все районы', 'All districts') : area}</option>
              ))}
            </select>
            <div className="hidden md:flex flex-wrap gap-1 bg-[#F2EFE9] p-1 rounded-xl border border-[#14171A]/[0.08]">
              {areaOptions.map((area) => (
                <button
                  key={area}
                  aria-pressed={effectiveSelectedArea === area}
                  type="button"
                  onClick={() => setSelectedArea(area)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    effectiveSelectedArea === area
                      ? 'bg-[#0F4C4C] text-white font-semibold shadow-xs'
                      : 'text-[#5E666E] hover:text-[#14171A]'
                  }`}
                >
                  {area === 'All' ? t('Все районы', 'All') : area}
                </button>
              ))}
            </div>
          </div>

          {filteredProperties.length === 0 ? (
            <div className="bg-white border border-[#14171A]/[0.08] rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-[#14171A]">
                {t(
                  'По этим фильтрам ничего не нашлось. Попробуйте их ослабить.',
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
                className="px-4 py-2 bg-[#0F4C4C] text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                {t('Сбросить фильтры', 'Reset Filters')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredProperties.map((p) => {
                const propCode = getPropertyDisplayCode(p);
                const salePrice = getEffectiveSalePrice(p);
                const yieldPct = p.projectedYield;
                const supportsRental =
                  p.dealModes.includes('rent_short') || p.dealModes.includes('rent_long');
                const displayAreaSqm = p.areaSqm || p.unitSummaries[0]?.areaSqm || 65;
                const devSpecs = p.newDevelopmentSpecs;

                return (
                  <article
                    key={p.id}
                    className="bg-white border border-[#14171A]/[0.08] rounded-2xl overflow-visible flex flex-col sm:flex-row items-stretch hover:border-[#0F4C4C]/35 shadow-[0_2px_12px_rgba(20,23,26,0.03)] hover:shadow-[0_12px_28px_rgba(20,23,26,0.08)] transition-all duration-200 group"
                  >
                    <div className="sm:w-48 aspect-[4/3] sm:aspect-auto shrink-0 overflow-hidden bg-[#F2EFE9] rounded-t-2xl sm:rounded-l-2xl sm:rounded-tr-none">
                      <PropertyMedia
                        id={p.id}
                        imageSrc={p.galleryImages?.[0]}
                        title={p.title}
                        area={p.area}
                        destinationId={destinationId}
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E666E]">
                          <span className="font-mono text-[11px] font-semibold text-[#A57A22] inline-flex items-center gap-0.5">
                            <Hash className="w-3 h-3" />
                            {propCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#0F4C4C] font-semibold">{p.area}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ownershipLabel(p.ownershipType)}</span>
                          {supportsRental && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#157F56] font-medium">
                                {t('Аренда и продажа', 'Rent & Sale')}
                              </span>
                            </>
                          )}
                          {p.approvalStatus !== 'approved' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#A57A22] capitalize">{p.approvalStatus}</span>
                            </>
                          )}
                        </div>

                        <h3 className="text-card text-[#14171A] group-hover:text-[#0F4C4C] transition-colors">
                          {p.title}
                        </h3>

                        {(p.developerOrBrand || p.completionQuarter) && (
                          <div className="text-[11px] text-[#5E666E] font-medium flex flex-wrap items-center gap-1.5">
                            {p.developerOrBrand && (
                              <button
                                type="button"
                                onClick={() => setActiveSection('developers')}
                                className="text-[#0F4C4C] hover:underline font-semibold cursor-pointer"
                              >
                                {p.developerOrBrand}
                              </button>
                            )}
                            {p.completionQuarter && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{handoverLabel(p.completionQuarter, t)}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>
                              {displayAreaSqm} {t('м²', 'm²')}
                            </span>
                          </div>
                        )}

                        <p className="text-xs text-[#5E666E] leading-relaxed line-clamp-2">
                          {p.description}
                        </p>

                        {devSpecs && (
                          <div className="mt-2 p-3 rounded-xl bg-[#FAF8F4] border border-[#14171A]/[0.08] space-y-2 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#0F4C4C] inline-flex items-center gap-1">
                                <Layers className="w-3 h-3" />
                                {stageLabel(devSpecs.constructionStage)} · {devSpecs.handoverQuarter}
                              </span>
                              <span
                                className={`font-semibold ${
                                  devSpecs.eiaStatus === 'approved'
                                    ? 'text-[#157F56]'
                                    : 'text-[#A57A22]'
                                }`}
                              >
                                {eiaLabel(devSpecs.eiaStatus)}
                              </span>
                            </div>

                            {typeof devSpecs.foreignFreeholdQuotaPct === 'number' && (
                              <div className="space-y-1">
                                <div className="flex justify-between text-[#5E666E]">
                                  <span>
                                    {t('Квота Freehold для иностранцев', 'Foreign Freehold Quota')}
                                  </span>
                                  <span className="font-mono font-semibold text-[#14171A]">
                                    {devSpecs.foreignFreeholdQuotaPct}%
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-[#E6E1D8] overflow-hidden">
                                  <div
                                    className="h-full bg-[#0F4C4C] rounded-full"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, devSpecs.foreignFreeholdQuotaPct))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[#5E666E]">
                              {devSpecs.paymentPlanSteps.length > 0 && (
                                <span className="font-mono text-[#14171A]">
                                  {t('Рассрочка:', 'Plan:')}{' '}
                                  {devSpecs.paymentPlanSteps.map((s) => `${s.pct}%`).join(' / ')}
                                </span>
                              )}
                              {typeof devSpecs.expectedAppreciationPct === 'number' && (
                                <span className="text-[#157F56] font-semibold">
                                  +{devSpecs.expectedAppreciationPct}% {t('прогноз роста цены', 'forecast upside')}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-12 gap-3 bg-[#FAF8F4] p-3 rounded-xl border border-[#14171A]/[0.08] text-xs items-center">
                        <div className="col-span-6">
                          <span className="text-[#5E666E] text-[11px] block mb-0.5">
                            {t('Стоимость от', 'Price from')}
                          </span>
                          {salePrice ? <InstantPriceConverter
                            usdAmount={salePrice}
                            compact
                            tone="light"
                            priceClassName="font-mono font-bold text-[#14171A] tabular-nums"
                          /> : t('Цена не указана', 'Price unavailable')}
                        </div>
                        <div className="col-span-3">
                          <span className="text-[#5E666E] text-[11px] block mb-0.5">
                            {t('Доходность', 'Yield')}
                          </span>
                          <span className="font-mono font-bold text-[#A57A22] tabular-nums">
                            {yieldPct ? `${yieldPct}%` : "—"}
                          </span>
                        </div>
                        <div className="col-span-3">
                          <span className="text-[#5E666E] text-[11px] block mb-0.5">
                            {devSpecs?.offPlanUnitsLeft
                              ? t('Осталось', 'Left')
                              : t('Квартир', 'Units')}
                          </span>
                          <span className="font-mono font-bold text-[#14171A] tabular-nums">
                            {devSpecs?.offPlanUnitsLeft ?? Math.max(1, p.unitSummaries.length)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isAdmin && onUpdateComplex && (
                          <button
                            type="button"
                            onClick={() => handleOpenStudio(p)}
                            className="px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] hover:border-[#0F4C4C] text-[#14171A] hover:text-[#0F4C4C] rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t('Ред.', 'Edit')}</span>
                          </button>
                        )}
                        {onOpenProjectProfile && (
                          <button
                            type="button"
                            onClick={() => onOpenProjectProfile(p.id)}
                            className="px-3 py-2 bg-white border border-[#14171A]/[0.14] hover:border-[#0F4C4C] text-[#14171A] hover:text-[#0F4C4C] rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                          >
                            {t('Профиль', 'Project Profile')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!salePrice}
                          onClick={() => handleOpenSimulator(p)}
                          className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          <span>{t('Калькулятор и запрос', 'Model & Reserve')}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Real-Time Scenario Planner & Reservation / Question */}
      <AnimatePresence>
        {selectedComplex && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-[#14171A]/55 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white text-[#14171A] border border-[#14171A]/[0.12] rounded-2xl max-w-4xl w-full overflow-hidden grid grid-cols-1 md:grid-cols-12 max-h-[90vh] shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-[#14171A]/[0.08] col-span-full flex justify-between items-center bg-[#FAF8F4]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Landmark className="w-4 h-4 text-[#0F4C4C]" />
                  <span className="font-display font-semibold text-sm text-[#14171A]">
                    {t('Расчёт доходности и покупка', 'ROI Scenario & Reservation')} ·{' '}
                    {selectedComplex.title}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#A57A22]">
                    ID: {selectedCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedComplex(null)}
                  className="text-[#5E666E] hover:text-[#14171A] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* LEFT COLUMN: Controls & Cashflow Table */}
              <div className="md:col-span-5 p-6 border-r border-[#14171A]/[0.08] space-y-5 overflow-y-auto max-h-[78vh] bg-white">
                {selectedComplex.unitSummaries.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#5E666E] block">
                      {t('Планировка', 'Unit / Floorplan')}
                    </label>
                    <select
                      value={selectedUnitIdx}
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        setSelectedUnitIdx(idx);
                        const u = selectedComplex.unitSummaries[idx];
                        if (u?.salePrice && u.salePrice > 0) setCustomPrice(u.salePrice);
                        if (u?.pricePerNight && u.pricePerNight > 0) setAdrProj(u.pricePerNight);
                      }}
                      className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-xs text-[#14171A]"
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
                  <div>
                    <h4 className="text-subhead text-[#14171A]">
                      {t('Параметры расчёта', 'Scenario Assumptions')}
                    </h4>
                    <p className="text-xs text-[#5E666E] mt-0.5">
                      {t(
                        'Укажите бюджет, загрузку и среднюю цену за сутки — расчёт обновится сразу.',
                        'Adjust capital allocation, seasonal occupancy, and average daily rate.'
                      )}
                    </p>
                  </div>
                  <CurrencyConverterWidget
                    compact
                    showRateHint
                    tone="light"
                    usdReferenceAmount={customPrice}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#5E666E]">
                      {t('Бюджет покупки', 'Acquisition budget')}
                    </span>
                    <span className="font-mono font-semibold text-[#14171A] tabular-nums">
                      {formatPrice(customPrice)} {currency}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.max(50000, Math.round(getEffectiveSalePrice(selectedComplex) * 0.75))}
                    max={Math.round(getEffectiveSalePrice(selectedComplex) * 1.4)}
                    step={5000}
                    value={customPrice}
                    onChange={(e) => setCustomPrice(Number(e.target.value))}
                    className="w-full h-1.5 bg-[#F2EFE9] cursor-pointer accent-[#0F4C4C]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#5E666E]">{t('Загрузка в год', 'Occupancy rate')}</span>
                    <span className="font-mono font-semibold text-[#0F4C4C] tabular-nums">
                      {occupancyProj}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={t("Загрузка в год", "Occupancy rate")}
                    min={0}
                    max={100}
                    step={1}
                    value={occupancyProj}
                    onChange={(e) => setOccupancyProj(Number(e.target.value))}
                    className="w-full h-1.5 bg-[#F2EFE9] cursor-pointer accent-[#0F4C4C]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#5E666E]">
                      {t('Средняя цена за сутки (ADR)', 'Average daily rate (ADR)')}
                    </span>
                    <span className="font-mono font-semibold text-[#14171A] tabular-nums">
                      {formatPrice(adrProj)} / {t('ночь', 'night')}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={t("Средняя цена за сутки", "Average daily rate")}
                    min={0}
                    max={Math.max(1200, adrProj)}
                    step={1}
                    value={adrProj}
                    onChange={(e) => setAdrProj(Number(e.target.value))}
                    className="w-full h-1.5 bg-[#F2EFE9] cursor-pointer accent-[#0F4C4C]"
                  />
                </div>

                <div className="bg-[#FAF8F4] p-4 rounded-xl border border-[#14171A]/[0.08] space-y-2.5 text-xs">
                  <h5 className="font-semibold text-[#5E666E]">
                    {t('Годовая модель денежного потока', 'Annual cashflow model')} ({currency})
                  </h5>
                  <div className="flex justify-between">
                    <span className="text-[#5E666E]">
                      {t('Валовый доход от аренды', 'Gross rental revenue')}
                    </span>
                    <span className="text-[#14171A] font-mono font-medium tabular-nums">
                      {formatPrice(simulatedGrossRevenue)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#5E666E]">
                    <span>{t('Управление (15%)', 'Management fee (15%)')}</span>
                    <span className="font-mono tabular-nums">
                      -{formatPrice(estimatedManagementDeductions)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#5E666E]">
                    <span>{t('Резерв обслуживания', 'Maintenance reserve')}</span>
                    <span className="font-mono tabular-nums">
                      -{formatPrice(simulatedMaintenanceCost)}
                    </span>
                  </div>
                  <div className="h-px bg-[#14171A]/[0.08]" />
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#14171A]">
                      {t('Чистый доход в год', 'Estimated net')}
                    </span>
                    <span className="text-[#157F56] font-mono tabular-nums">
                      {formatPrice(simulatedNetRevenue)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center bg-[#ECF7F2] p-2.5 rounded-lg border border-[#157F56]/25">
                    <span className="font-semibold flex items-center gap-1.5 text-[#157F56]">
                      <Percent className="w-3.5 h-3.5" />
                      <span>{t('Чистая доходность', 'Net cash yield')}</span>
                    </span>
                    <span className="font-mono font-bold text-sm text-[#157F56] tabular-nums">
                      {simulatedNetYield}%
                    </span>
                  </div>
                </div>

                {selectedComplex.newDevelopmentSpecs && (
                  <div className="bg-[#FDF6E9] border border-[#C89B3C]/30 p-3.5 rounded-xl space-y-2 text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#9A6B17]">
                      <span>{t('График оплаты от застройщика', 'Developer Payment Plan')}</span>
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
                          <span className="font-mono font-semibold text-[#14171A]">{step.pct}%</span>
                        </div>
                      ))}
                    </div>
                    {(selectedComplex.newDevelopmentSpecs.sinkingFundThbPerSqm ||
                      selectedComplex.newDevelopmentSpecs.camFeeUsdPerSqmMonth) && (
                      <div className="pt-1.5 border-t border-[#C89B3C]/25 flex flex-wrap gap-3 text-[11px] text-[#5E666E]">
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

                <button
                  type="button"
                  onClick={handleRunGeminiAnalyst}
                  disabled={aiLoading}
                  className="w-full py-2.5 px-4 bg-[#FAF8F4] hover:bg-[#F2EFE9] border border-[#14171A]/[0.14] text-[#14171A] rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Cpu className={`w-4 h-4 text-[#0F4C4C] ${aiLoading ? 'animate-spin' : ''}`} />
                  <span>
                    {aiLoading
                      ? t('Готовим отчёт…', 'Compiling due diligence...')
                      : t('Получить AI-разбор объекта', 'Generate AI Due-Diligence Memo')}
                  </span>
                </button>
              </div>

              {/* RIGHT COLUMN: Memo & Real Reservation / Question */}
              <div className="md:col-span-7 p-6 bg-[#FAF8F4] flex flex-col justify-between overflow-y-auto max-h-[78vh] gap-5">
                {aiLoading ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-3 text-center">
                    <Cpu className="w-8 h-8 text-[#0F4C4C] animate-spin" />
                    <h5 className="font-display font-semibold text-[#14171A] text-sm">
                      {t('Готовим разбор…', 'Drafting scenario due diligence...')}
                    </h5>
                  </div>
                ) : aiReport ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#0F4C4C]">
                      <FileText className="w-4 h-4" />
                      <span>{t('Разбор объекта', 'Turnkey Due-Diligence Report')}</span>
                    </div>
                    <div className="bg-white border border-[#14171A]/[0.08] p-4 rounded-xl max-h-[30vh] overflow-y-auto text-sm leading-relaxed text-[#424950]">
                      <div className="whitespace-pre-wrap">{aiReport}</div>
                    </div>
                  </div>
                ) : (
                  <div className="p-5 border border-dashed border-[#14171A]/[0.14] rounded-xl bg-white text-center space-y-2">
                    <Cpu className="w-7 h-7 text-[#8A929A] mx-auto" />
                    <span className="font-display font-semibold text-sm text-[#14171A] block">
                      {t('Расчёт готов', 'Investment Scenario Ready')}
                    </span>
                    <p className="text-xs text-[#5E666E] leading-relaxed">
                      {t(
                        'Оставьте заявку на просмотр или покупку — или задайте вопрос брокеру.',
                        'Submit a formal reservation inquiry or ask our property advisor a question below.'
                      )}
                    </p>
                  </div>
                )}

                {/* Real Reservation Inquiry or Question Box */}
                <div className="bg-white border border-[#14171A]/[0.08] rounded-2xl p-5 space-y-3.5 shadow-xs">
                  <div className="grid grid-cols-2 gap-1.5 bg-[#F2EFE9] p-1 rounded-xl border border-[#14171A]/[0.08] text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setModalActionMode('reserve');
                        setInquiryError(null);
                      }}
                      className={`py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                        modalActionMode === 'reserve'
                          ? 'bg-[#0F4C4C] text-white shadow-xs'
                          : 'text-[#5E666E] hover:text-[#14171A]'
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
                          ? 'bg-[#0F4C4C] text-white shadow-xs'
                          : 'text-[#5E666E] hover:text-[#14171A]'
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
                      <div className="p-3 rounded-xl bg-[#ECF7F2] border border-[#157F56]/25 text-[#157F56] text-xs flex items-center gap-2 font-medium">
                        <CheckCircle className="w-4 h-4 shrink-0" />
                        <span>
                          {inquirySuccess === 'reserve'
                            ? t(
                                `Заявка по объекту ${selectedCode} сохранена. Брокер ответит и расскажет про квоту в личном кабинете.`,
                                `Reservation inquiry for ${selectedCode} saved. Our advisor will reach out with title & quota details.`
                              )
                            : t(
                                `Вопрос по объекту ${selectedCode} отправлен. Ответ появится в личном кабинете.`,
                                `Question for ${selectedCode} sent and tracked in your My Hub dashboard.`
                              )}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={directWhatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-2.5 px-3 bg-[#157F56] hover:bg-[#116847] text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                        </a>
                        <a
                          href={directMailtoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-2.5 px-3 bg-[#FAF8F4] border border-[#14171A]/[0.14] hover:border-[#0F4C4C] text-[#14171A] font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Mail className="w-3.5 h-3.5 text-[#0F4C4C]" />
                          <span>{ADMIN_CONTACT_EMAIL}</span>
                        </a>
                      </div>
                    </div>
                  ) : modalActionMode === 'reserve' ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#157F56]">
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {t('Условия сделки', 'Submit Acquisition Reservation')}
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={500}
                        placeholder={t(
                          'Квота Freehold, график рассрочки, удобная дата просмотра',
                          'Structure preference (e.g. Freehold quota check, viewing date, payment plan)...'
                        )}
                        value={inquiryNotes}
                        onChange={(e) => setInquiryNotes(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-xs text-[#14171A] outline-none focus:border-[#0F4C4C]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleReserveInquiry()}
                        disabled={inquirySaving}
                        className="w-full py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-60"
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
                          'Квота Freehold, налоги при сделке, гарантия доходности, онлайн-показ',
                          'Ask about Freehold quota, closing taxes, rental pool terms, or a live video tour...'
                        )}
                        value={questionText}
                        onChange={(e) => setQuestionText(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-xs text-[#14171A] outline-none focus:border-[#0F4C4C]"
                      />
                      <button
                        type="submit"
                        disabled={inquirySaving}
                        className="w-full py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-60"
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
                  <div className="pt-2 border-t border-[#14171A]/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E666E]">
                    <span>{t('Связаться с брокером:', 'Direct advisor line:')}</span>
                    <div className="flex items-center gap-3">
                      <a
                        href={directWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#157F56] font-medium hover:underline inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>{ADMIN_WHATSAPP_DISPLAY}</span>
                      </a>
                      <a
                        href={directMailtoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#0F4C4C] font-medium hover:underline inline-flex items-center gap-1"
                      >
                        <Mail className="w-3 h-3" />
                        <span>{ADMIN_CONTACT_EMAIL}</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end border-t border-[#14171A]/[0.08] pt-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedComplex(null)}
                    className="px-4 py-2 bg-white border border-[#14171A]/[0.14] hover:bg-[#F2EFE9] rounded-xl text-xs font-medium text-[#14171A] cursor-pointer"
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
            initialComplex={editingComplex}
            onCreateComplex={async ({ complex, units, structure }) => {
              await onCreateComplex({
                complex,
                units,
                structure, initialUnit: units[0],
              });
            }}
            onUpdateComplex={
              onUpdateComplex
                ? async ({ propertyId, patch, units, structure }) => {
                    await onUpdateComplex({ propertyId, patch, units, structure });
                  }
                : undefined
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}
