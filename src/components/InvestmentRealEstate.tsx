import {ManagedResaleCard} from './ManagedResaleCard'
import {availableResales,matchesManagedResale} from '../domain/managedResales'
import {areaChoices,areaKey} from '../domain/areaNames'
import {RequestReceipt} from './RequestFields'
import {BuyerBrief} from './BuyerBrief'
import {CatalogState} from '../domain/catalogState';
import {HousingFilterPanel} from './HousingFilterPanel'
import {niches} from '../domain/marketHubs';
import {ProjectDirectory,useProjects} from './ProjectDirectory';
import {alsoOfferedForRent,saleSlice,eligibleSales,unitSaleMode} from '../domain/projectShowcase';
import {Facet} from './Facet';
import {GuideContact} from './BangGuide';
import { AccountShelf } from './AccountShelf';
import { StorefrontQuery } from './StorefrontQuery';
import { saleProject } from '../domain/market';
import {
  adviseRank,
  EMPTY_BUY_CRITERIA,
  isBuyCriteriaEmpty,
  PRICE_BANDS,
  type BuyCriteria,
} from '../domain/buySearch';
import React, { lazy, Suspense, useState, useMemo, useEffect } from 'react';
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
  Building2,
  HardHat,
  Layers,
  KeyRound,
  Wallet,
  BedDouble,
  SlidersHorizontal,
  Heart,
  ArrowRight,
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
import type { StudioUnitDraft } from './AdminPropertyStudioModal';
const AdminPropertyStudioModal = lazy(() => import('./AdminPropertyStudioModal'));
import { buildDeveloperDirectory } from '../data/seedCatalog';
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
  getPropertyDisplayCode,
} from '../utils/contactRouting';

interface InvestmentRealEstateProps {
  retryCatalog?:()=>void;
  complexes: PropertyComplex[];
  sourceProjects?: PropertyComplex[];
  destinationId: string;
  destinationName: string;
  /** Developers stored in Firestore (published ones); merged into the directory over the seed. */
  storedDevelopers?: DeveloperProfile[];
  onSectionChange?:(section:'all'|'new_builds'|'resale'|'assignments'|'directory'|'developers')=>void;
  initialSection?: 'all' | 'new_builds' | 'resale' | 'assignments' | 'directory' | 'developers';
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
    buyerBrief?: import('../domain/buyerBrief').PurchaseBrief;
    onCreated?:(id:string)=>void;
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
  retryCatalog,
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
  const shelf = React.useContext(AccountShelf);
  const savedHomeIds = shelf.items.homes;
  const catalogState=React.useContext(CatalogState);
  const ready=catalogState==='ready';
  const [activeSection, changeSection] = useState<'all' | 'new_builds' | 'resale' | 'assignments' | 'directory' | 'developers'>(
    initialSection
  );
  const displaySection=activeSection==='assignments'?'new_builds':activeSection
  const [selectedDeveloperFilter, setSelectedDeveloperFilter] = useState<string>('All');
  const [selectedArea, setSelectedArea] = useState<string>('All');
  const [searchIdOrTitle, setSearchIdOrTitle] = useState('');
  const [criteria, setCriteria] = useState<BuyCriteria>(EMPTY_BUY_CRITERIA);
  const [minBedrooms, setMinBedrooms] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [buySort, setBuySort] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');
  const [facetsOpen, setFacetsOpen] = useState(false);
  const facetCount = [criteria.areas, criteria.homeTypes, criteria.kinds, criteria.developers || [], criteria.priceBands].filter((v) => v.length > 0).length + (minBedrooms ? 1 : 0) + (savedOnly ? 1 : 0);
  const criteriaActive = !isBuyCriteriaEmpty(criteria) || Boolean(minBedrooms) || savedOnly;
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
      const project=eligibleProjects.find(p=>p.id===externalSearchQuery.projectId)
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
  const [receiptId,setReceiptId]=useState('')
  const [inquirySuccess, setInquirySuccess] = useState<'reserve' | 'question' | null>(null);
  const [inquiryError, setInquiryError] = useState<string | null>(null);

  // Unified Property Studio modal (same data model for rentals & sales)
  const [studioOpen, setStudioOpen] = useState(false);
  const [editingComplex, setEditingComplex] = useState<PropertyComplex | null>(null);

  const rows=useProjects(destinationId,complexes)
  const saleComplexes=useMemo(()=>{
    const directory=new Map<string,import('../domain/projectShowcase').ProjectRow>(rows.map(r=>[r.key,r] as const))
    return complexes.filter(saleProject).flatMap(p=>{
      const row=directory.get(p.id)
      if(row&&!row.visible)return []
      if(!p.dealModes.includes('buy_assignment')||row?.offPlan)return [p]
      // When a building has been handed over keep only explicitly classified
      // non-assignment stock. Never relabel the remaining contracts as resales.
      return saleSlice(p,'buy_resale',row?.setting)??[]
    })
  },[complexes,rows])
  const showResales=destinationId==='phuket'&&(activeSection==='all'||activeSection==='resale')
  const allManaged=useMemo(()=>destinationId==='phuket'?availableResales(rows):[],[destinationId,rows])
  const managed=showResales?allManaged:[]
  const referenceProjects=catalogState!=='ready' && ['all','directory','developers'].includes(activeSection)
    ? rows.filter(r=>r.visible && !managed.some(u=>u.project===r.id) && (activeSection==='developers'?r.developerId:true)) : []
  const settings=useMemo(()=>new Map(rows.map(row=>[row.key,row.setting])),[rows])
  const eligibleProjects=useMemo(()=>saleComplexes.map(p=>eligibleSales(p,settings.get(p.id))),[saleComplexes,settings])
  const saleRows=useMemo<PropertyComplex[]>(()=>{
    const mode=activeSection==='new_builds'?'buy_new':activeSection==='resale'?'buy_resale':activeSection==='assignments'?'buy_assignment':null
    const selected=criteria.kinds.length===1?criteria.kinds[0]:null
    const channel=mode??(selected==='assignment'?'buy_assignment':selected==='new_build'?'buy_new':selected==='resale'?'buy_resale':null)
    return channel?saleComplexes.flatMap(p=>saleSlice(p,channel,settings.get(p.id))??[]):eligibleProjects
  },[saleComplexes,activeSection,settings,eligibleProjects,criteria.kinds])

  const areaFacetChoices = useMemo(
    () => areaChoices([...saleComplexes.map((p) => p.area), ...managed.map((u) => u.home.area ?? '')]),
    [saleComplexes, managed]
  );
  const areaOptions = useMemo(() => ['All', ...areaFacetChoices.map(([id]) => id)], [areaFacetChoices]);

  const effectiveSelectedArea =
    selectedArea !== 'All' && areaOptions.some((a) => a !== 'All' && areaKey(a) === areaKey(selectedArea))
      ? selectedArea
      : 'All';

  const contact=React.useContext(GuideContact);
  const minBedCount = minBedrooms ? Number(minBedrooms) : 0;
  const filteredProperties = useMemo(() => {
    const q = searchIdOrTitle.trim().toLowerCase();
    return saleRows.filter((p) => {
      if (savedOnly && !savedHomeIds.includes(p.id)) return false;
      if (minBedCount > 0) {
        const hasMatch = p.unitSummaries?.length
          ? p.unitSummaries.some((u) => u.bedrooms >= minBedCount)
          : (p.bedrooms || 1) >= minBedCount;
        if (!hasMatch) return false;
      }
      // A buyer's search from the home screen spans new builds, assignments and resale at once.
      if (!isBuyCriteriaEmpty(criteria) && !matchesSaleSearch(p, criteria)) return false;
      if (
        selectedDeveloperFilter !== 'All' &&
        (p.developerOrBrand || '').toLowerCase() !== selectedDeveloperFilter.toLowerCase()
      ) {
        return false;
      }
      if (effectiveSelectedArea !== 'All' && areaKey(p.area) !== areaKey(effectiveSelectedArea)) return false;
      if (!q) return true;
      const code = getPropertyDisplayCode(p).toLowerCase();
      return matchesBilingualQuery([code, p.title, p.area, p.developerOrBrand].join(' '), q);
    });
  }, [
    saleRows,
    activeSection,
    selectedDeveloperFilter,
    effectiveSelectedArea,
    searchIdOrTitle,
    criteria,
    savedOnly,
    savedHomeIds,
    minBedCount,
  ]);

  const managedMatches=managed.filter(u=>{
    if(savedOnly&&!savedHomeIds.includes(u.id))return false
    if(minBedCount>0&&(!u.bedrooms||u.bedrooms<minBedCount))return false
    const developer=u.home.project?.developerOrBrand?.trim()||''
    if(selectedDeveloperFilter!=='All'&&developer.toLowerCase()!==selectedDeveloperFilter.toLowerCase())return false
    if(effectiveSelectedArea!=='All'&&areaKey(effectiveSelectedArea)!==areaKey(u.home.area??""))return false
    return matchesManagedResale(u,searchIdOrTitle,criteria)
  })
  const pricedOffers=ready?filteredProperties.filter(p=>getEffectiveSalePrice(p)>0):[]
  const sortedManaged = useMemo(() => {
    const list = [...managedMatches];
    if (buySort === 'price_asc') list.sort((a, b) => a.salePriceTHB - b.salePriceTHB);
    else if (buySort === 'price_desc') list.sort((a, b) => b.salePriceTHB - a.salePriceTHB);
    return list;
  }, [managedMatches, buySort]);
  const sortedProperties = useMemo(() => {
    const list = [...pricedOffers];
    if (buySort === 'price_asc') list.sort((a, b) => getEffectiveSalePrice(a) - getEffectiveSalePrice(b));
    else if (buySort === 'price_desc') list.sort((a, b) => getEffectiveSalePrice(b) - getEffectiveSalePrice(a));
    return list;
  }, [pricedOffers, buySort]);
  const previewProjects = useMemo(() => {
    if (ready || activeSection !== 'all' || !referenceProjects.length) return [];
    if (criteria.kinds.length > 0 && !criteria.kinds.includes('new_build') && !criteria.kinds.includes('assignment')) return [];
    if (criteria.homeTypes.length > 0 && !criteria.homeTypes.includes('condo')) return [];
    if (criteria.priceBands.length > 0 || minBedCount > 0) return [];
    const q = searchIdOrTitle.trim().toLowerCase();
    return referenceProjects
      .filter((r) => {
        if (savedOnly && !savedHomeIds.includes(r.id)) return false;
        if (effectiveSelectedArea !== 'All' && areaKey(r.area) !== areaKey(effectiveSelectedArea)) return false;
        if (!q) return true;
        return matchesBilingualQuery([r.title, r.area, r.developer, r.beach].join(' '), q);
      })
      .sort((a, b) => Number(b.offPlan) - Number(a.offPlan));
  }, [ready, activeSection, referenceProjects, criteria, minBedCount, searchIdOrTitle, savedOnly, savedHomeIds, effectiveSelectedArea]);
  const listingCount=sortedManaged.length+sortedProperties.length
  const displayedProperties=sortedProperties
  const advised = useMemo(
    () => (criteria.advise ? adviseRank(filteredProperties.filter(p => getEffectiveSalePrice(p) > 0)) : []),
    [criteria.advise, filteredProperties]
  );
  const KIND_LABEL: Record<string, [string, string]> = {
    new_build: ['Новостройка', 'New build'],
    assignment: ['Переуступка в новостройке', 'Off-plan assignment'],
    resale: ['Вторичное жильё', 'Secondary market'],
    villa: ['Вилла', 'Villa'],
    condo: ['Кондоминиум', 'Condo'],
  };
  const REASON_LABEL: Record<string, [string, string]> = {
    installment: ['есть рассрочка', 'payment plan'],
    handover: ['близится срок сдачи', 'handover soon'],
  };
  const criteriaChips: { key: string; label: string; remove: () => void }[] = [
    ...criteria.areas.map((a) => ({
      key: `area:${a}`,
      label: areaFacetChoices.find(([id]) => areaKey(id) === areaKey(a))?.[1] || a,
      remove: () => setCriteria({ ...criteria, areas: criteria.areas.filter((x) => x !== a) }),
    })),
    ...(criteria.developers || []).map((d) => ({
      key: `dev:${d}`,
      label: d,
      remove: () => setCriteria({ ...criteria, developers: (criteria.developers || []).filter((x) => x !== d) }),
    })),
    ...criteria.kinds.map((k) => ({
      key: `kind:${k}`,
      label: t(KIND_LABEL[k][0], KIND_LABEL[k][1]),
      remove: () => setCriteria({ ...criteria, kinds: criteria.kinds.filter((x) => x !== k) }),
    })),
    ...criteria.homeTypes.map((k) => ({
      key: `home:${k}`,
      label: t(KIND_LABEL[k][0], KIND_LABEL[k][1]),
      remove: () => setCriteria({ ...criteria, homeTypes: criteria.homeTypes.filter((x) => x !== k) }),
    })),
    ...criteria.priceBands.map((id) => {
      const b = PRICE_BANDS.find((x) => x.id === id)!;
      const label = Number.isFinite(b.maxUsd)
        ? `${formatPrice(b.minUsd)} – ${formatPrice(b.maxUsd)}`
        : `${formatPrice(b.minUsd)}+`;
      return {
        key: `band:${id}`,
        label,
        remove: () => setCriteria({ ...criteria, priceBands: criteria.priceBands.filter((x) => x !== id) }),
      };
    }),
    ...(criteria.installment
      ? [{ key: 'installment', label: t('Рассрочка', 'Payment plan'), remove: () => setCriteria({ ...criteria, installment: false }) }]
      : []),
  ];
  const resetAllBuyFilters = () => {
    setSelectedArea('All');
    setSelectedDeveloperFilter('All');
    setSearchIdOrTitle('');
    setMinBedrooms('');
    setSavedOnly(false);
    setBuySort('featured');
    setCriteria(EMPTY_BUY_CRITERIA);
  };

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
  const liveProject=eligibleProjects.find(p=>p.id===selectedComplex?.id)
  const liveUnit=liveProject?.unitSummaries?.find(u=>u.unitId===selectedUnit?.unitId)
  const activeDealMode=liveProject&&unitSaleMode(liveProject,selectedUnit?.unitId,settings.get(liveProject.id))

  const handleReserveInquiry = async () => {
    if (!selectedComplex) return;
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!activeDealMode || !liveProject || (selectedUnit
      ? !liveUnit || liveUnit.salePrice!==selectedUnit.salePrice || !selectedComplex.dealModes.includes(activeDealMode)
      : liveProject.unitSummaries?.length || liveProject.minSalePrice!==selectedComplex.minSalePrice)) {
      setInquiryError(t('Условия продажи изменились или требуют уточнения. Обновите выбор или задайте вопрос.', 'Sale terms changed or need verification. Refresh your selection or ask a question.'))
      return
    }
    setInquiryError(null);
    setInquirySaving(true);
    try {
      const code = getPropertyDisplayCode(selectedComplex);
      await onSubmitComplexPurchase({
        complex: selectedComplex,
        unitName: `${activeUnitName} [${code}]`,
        salePrice: selectedUnit?.salePrice ?? customPrice,
        unitId: selectedUnit?.unitId,
        source: 'project_summary',
        dealMode: activeDealMode,
        notes: [
          `Property ID: ${code}`,
          selectedUnit ? `Unit ID: ${selectedUnit.unitId}` : "",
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
        onCreated:setReceiptId,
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
    return type==='hotel_managed'?t('Под управлением отеля', 'Hotel Managed'):t('Уточнить форму владения','Confirm tenure');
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

  const collection=niches.find(n=>n[0]==='investments'&&n[5]===displaySection);
  const tierLabel = (tier: DeveloperProfile['verifiedTier']) => {
    if (tier === 'tier_1_public') return t('Крупный застройщик', 'Tier-1 Developer');
    if (tier === 'hospitality_group') return t('Сеть пятизвёздочных отелей', '5★ Hospitality Group');
    return t('Проверенный застройщик', 'Verified Boutique Builder');
  };

  const sectionCounts = {
    all: allManaged.length + eligibleProjects.length + (ready ? 0 : referenceProjects.length),
    new_builds: rows.filter((r) => r.visible && r.offPlan).length,
    resale:
      allManaged.length +
      saleComplexes.filter((p) => Boolean(saleSlice(p, 'buy_resale', settings.get(p.id)))).length,
    directory: rows.filter((r) => r.visible).length,
  };

  const sectionTabs: Array<{
    id: 'new_builds' | 'resale' | 'directory' | 'developers' | 'all';
    ru: string;
    en: string;
    icon: typeof Building2;
    count?: number;
  }> = [
    { id: 'new_builds', ru: 'Новостройки', en: 'New builds', icon: Building2, count: sectionCounts.new_builds },
    { id: 'resale', ru: 'Вторичное жильё', en: 'Resale', icon: KeyRound, count: sectionCounts.resale },
    { id: 'directory', ru: 'Комплексы', en: 'Projects', icon: Layers, count: sectionCounts.directory },
    { id: 'developers', ru: 'Застройщики', en: 'Developers', icon: HardHat },
  ];

  const isShowcaseView = displaySection === 'all' || displaySection === 'resale';

  return (
    <div className="space-y-4">
      <MarketplacePageHeader
        title={collection ? t(collection[2], collection[3]) : t('Покупка недвижимости', 'Homes for sale')}
        destinationLabel={destinationName}
        backAction={
          activeSection !== 'all'
            ? {
                label: t('Все объекты', 'All properties'),
                onClick: () => setActiveSection('all'),
              }
            : undefined
        }
        saved={{
          active: savedOnly,
          count: savedHomeIds.length,
          label: t('Только избранное', 'Saved'),
          onToggle: () => {
            setSavedOnly((v) => !v);
            if (!isShowcaseView) setActiveSection('all');
          },
        }}
        askTeam={{
          message: t(
            'Здравствуйте! Подскажите, пожалуйста, по покупке недвижимости на Пхукете.',
            'Hello! I would like help buying property in Phuket.'
          ),
        }}
      />

      {isShowcaseView && (
        <StorefrontQuery
          value={searchIdOrTitle}
          setValue={setSearchIdOrTitle}
          label={t('Поиск недвижимости', 'Search properties')}
          fieldLabel={t('Где', 'Where')}
          placeholder={t('Район, комплекс или ID объекта', 'Area, project or property ID')}
          fields={
            <>
              <label className="flex-1 min-w-[130px] flex items-center gap-2 px-3 py-1.5 rounded-xl hover:bg-mist/80 text-left cursor-pointer">
                <Wallet className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="hidden md:block text-[11px] font-semibold text-muted leading-tight">
                    {t('Бюджет', 'Budget')}
                  </span>
                  <select
                    aria-label={t('Бюджет', 'Budget')}
                    value={criteria.priceBands[0] || ''}
                    onChange={(e) =>
                      setCriteria({
                        ...criteria,
                        priceBands: e.target.value ? [e.target.value] : [],
                        advise: false,
                      })
                    }
                    className="w-full min-w-0 bg-transparent text-xs sm:text-sm font-medium text-ink outline-none cursor-pointer"
                  >
                    <option value="">{t('Любая цена', 'Any price')}</option>
                    {PRICE_BANDS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {Number.isFinite(b.maxUsd)
                          ? `${formatPrice(b.minUsd)} – ${formatPrice(b.maxUsd)}`
                          : `${formatPrice(b.minUsd)}+`}
                      </option>
                    ))}
                  </select>
                </span>
              </label>

              <label className="flex-1 min-w-[120px] flex items-center gap-2 px-3 py-1.5 rounded-xl hover:bg-mist/80 text-left cursor-pointer">
                <BedDouble className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="hidden md:block text-[11px] font-semibold text-muted leading-tight">
                    {t('Спальни', 'Bedrooms')}
                  </span>
                  <select
                    aria-label={t('Спальни', 'Bedrooms')}
                    value={minBedrooms}
                    onChange={(e) => setMinBedrooms(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-xs sm:text-sm font-medium text-ink outline-none cursor-pointer"
                  >
                    <option value="">{t('Любое', 'Any')}</option>
                    <option value="1">{t('1+ спальня', '1+ bed')}</option>
                    <option value="2">{t('2+ спальни', '2+ beds')}</option>
                    <option value="3">{t('3+ спальни', '3+ beds')}</option>
                  </select>
                </span>
              </label>
            </>
          }
        />
      )}

      {/* Compact Section Pills + Filters */}
      <div className="flex items-center justify-between gap-2">
        <nav
          aria-label={t('Категории недвижимости', 'Property categories')}
          className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] min-w-0 py-0.5"
        >
          {sectionTabs.map((tab) => {
            const Icon = tab.icon;
            const active = displaySection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  const next = active ? 'all' : tab.id;
                  setActiveSection(next);
                  setSelectedDeveloperFilter('All');
                  setCriteria({ ...criteria, kinds: [] });
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-brand border-brand text-white'
                    : 'bg-white border-line text-ink hover:border-brand/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t(tab.ru, tab.en)}</span>
                {tab.count != null && tab.count > 0 && (
                  <span className={`text-xs tabular-nums ${active ? 'text-white/80' : 'text-muted'}`}>
                    · {tab.count}
                  </span>
                )}
              </button>
            );
          })}
          {activeSection !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setActiveSection('all');
                setSelectedDeveloperFilter('All');
                setCriteria({ ...criteria, kinds: [] });
              }}
              className="shrink-0 inline-flex items-center min-h-11 px-3.5 rounded-full border border-line bg-mist text-xs font-semibold text-ink hover:border-brand cursor-pointer whitespace-nowrap"
            >
              {t('Все объекты', 'All properties')}
            </button>
          )}
        </nav>

        {isShowcaseView && (
          <button
            type="button"
            aria-expanded={facetsOpen}
            aria-controls="buy-facets"
            onClick={() => setFacetsOpen((v) => !v)}
            className="shrink-0 inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full border border-line bg-white hover:border-brand/50 text-xs sm:text-sm font-semibold text-ink cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            <span>{t('Фильтры', 'Filters')}</span>
            {facetCount > 0 && (
              <span className="inline-grid place-items-center min-w-5 h-5 px-1 rounded-full bg-brand text-white text-[11px] font-bold">
                {facetCount}
              </span>
            )}
          </button>
        )}
      </div>

      {selectedDeveloperFilter !== 'All' && activeSection !== 'developers' && (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FDF6E9] border border-gold/35 text-xs text-[#9A6B17]">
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

      {!ready && (catalogState === 'loading' || isAdmin) && (
        <p role="status" aria-busy={catalogState === 'loading'} className="rounded-xl bg-mist px-4 py-3 text-sm">
          {catalogState === 'loading'
            ? t('Загружаем предложения и комплексы…', 'Loading properties and projects…')
            : t(
                'Показываем проверенные объекты портфеля; часть каталога застройщиков не загрузилась.',
                'Showing managed portfolio listings; live developer API is offline.'
              )}
          {catalogState === 'error' && retryCatalog && (
            <button className="ml-2 min-h-11 font-semibold underline text-brand cursor-pointer" onClick={retryCatalog}>
              {t('Повторить', 'Retry')}
            </button>
          )}
        </p>
      )}

      {(!ready && !showResales && displaySection !== 'new_builds' && displaySection !== 'directory' && displaySection !== 'developers') ? null : displaySection === 'developers' || displaySection === 'new_builds' || displaySection === 'directory' ? (
        <ProjectDirectory
          key={displaySection}
          mode={displaySection}
          assignmentsOnly={activeSection === 'assignments'}
          onAssignmentsChange={(only) => setActiveSection(only ? 'assignments' : 'new_builds')}
          rows={rows}
          admin={isAdmin}
          developers={storedDevelopers}
          open={viewProject}
          brief={onCreateEnquiry && <BuyerBrief signedIn={isAuthenticated} send={onCreateEnquiry} login={onRequireAuth} />}
        />
      ) : (
        /* Filters & Portfolio Grid (All / Resale) */
        <div className="space-y-4">
          {criteriaActive && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-brand/[0.06] border border-brand/20 px-4 py-3">
              <span className="text-xs font-semibold text-brand">
                {criteria.advise ? t('Подборка для вас', 'Our recommendations') : t('Ваш поиск', 'Your search')}
              </span>
              {savedOnly && (
                <button
                  type="button"
                  onClick={() => setSavedOnly(false)}
                  className="min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-ink/[0.12] text-xs font-medium text-ink hover:border-brand cursor-pointer"
                >
                  <span>{t('Только избранное', 'Saved')}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {minBedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setMinBedrooms('')}
                  className="min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-ink/[0.12] text-xs font-medium text-ink hover:border-brand cursor-pointer"
                >
                  <span>{minBedCount}+ {t('сп.', 'beds')}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {criteriaChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.remove}
                  aria-label={`${t('Убрать', 'Remove')} ${chip.label}`}
                  className="min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-ink/[0.12] text-xs font-medium text-ink hover:border-brand hover:text-brand transition-colors cursor-pointer"
                >
                  <span>{chip.label}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
              <button
                type="button"
                onClick={resetAllBuyFilters}
                className="ml-auto min-h-8 text-xs font-semibold text-ochre hover:text-brand cursor-pointer"
              >
                {t('Сбросить фильтры', 'Clear matching criteria')}
              </button>
            </div>
          )}

          {ready && criteria.advise && advised.length > 0 && (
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
                      <span key={r} className="px-2 py-0.5 rounded-full bg-[#E9C978]/30 text-xs font-semibold text-[#7A5A12]">{t(REASON_LABEL[r][0], REASON_LABEL[r][1])}</span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}

          <HousingFilterPanel
            id="buy-facets"
            open={facetsOpen}
            close={() => setFacetsOpen(false)}
            total={listingCount + previewProjects.length}
            reset={resetAllBuyFilters}
          >
            <div className="flex flex-wrap gap-2 items-start">
              <Facet title={t('Район','Area')} items={areaFacetChoices}
                values={criteria.areas} change={areas=>setCriteria({...criteria,areas,advise:false})}/>
              <Facet title={t('Тип жилья','Property type')} items={(['villa','condo'] as const).map(id=>[id,t(...KIND_LABEL[id])])}
                values={criteria.homeTypes} change={v=>setCriteria({...criteria,homeTypes:v as BuyCriteria['homeTypes'],advise:false})}/>
              <Facet title={t('Тип сделки','Sale type')} items={(['new_build','assignment','resale'] as const).map(id=>[id,t(...KIND_LABEL[id])])}
                values={criteria.kinds} change={v=>{setActiveSection('all');setCriteria({...criteria,kinds:v as BuyCriteria['kinds'],advise:false})}}/>
              <Facet title={t('Застройщик','Developer')} items={Array.from(new Set([...saleComplexes.map(p=>p.developerOrBrand),...managed.map(u=>u.home.project?.developerOrBrand)].map(v=>v?.trim()||'').filter(Boolean))).map(v=>[v,v])}
                values={criteria.developers||[]} change={developers=>{setSelectedDeveloperFilter('All');setCriteria({...criteria,developers,advise:false})}}/>
              <Facet title={t('Бюджет','Budget')} items={PRICE_BANDS.map(b=>[b.id,Number.isFinite(b.maxUsd)?formatPrice(b.minUsd)+' – '+formatPrice(b.maxUsd):formatPrice(b.minUsd)+'+'])}
                values={criteria.priceBands} change={priceBands=>setCriteria({...criteria,priceBands,advise:false})}/>
            </div>
          </HousingFilterPanel>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink">
              {activeSection === 'resale'
                ? t('Вторичное жильё и перепродажа', 'Resale apartments')
                : t('Объекты и комплексы', 'Homes and projects')}
              {listingCount > 0 && (
                <span className="ml-2 text-sm font-normal text-muted tabular-nums">
                  · {listingCount + previewProjects.length}
                </span>
              )}
            </h2>
            <select
              aria-label={t('Сортировка объектов', 'Sort properties')}
              value={buySort}
              onChange={(e) => setBuySort(e.target.value as typeof buySort)}
              className="min-h-10 rounded-full border border-line bg-white px-3.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="featured">{t('Рекомендуемые', 'Recommended')}</option>
              <option value="price_asc">{t('Сначала дешевле', 'Price: low to high')}</option>
              <option value="price_desc">{t('Сначала дороже', 'Price: high to low')}</option>
            </select>
          </div>
          {!ready && listingCount === 0 && !managed.length && previewProjects.length === 0 ? null : listingCount === 0 && previewProjects.length === 0 ? (() => {
            const hasActiveBuyFilters = (managed.length>0||saleRows.some(p=>getEffectiveSalePrice(p)>0)) &&
              (criteriaActive || Boolean(searchIdOrTitle.trim()) || effectiveSelectedArea !== 'All' || selectedDeveloperFilter !== 'All');
            const offPlanCount = rows.filter((r) => r.visible && r.offPlan).length;
            const directoryCount = rows.filter((r) => r.visible).length;
            return (
              <div className="bg-white border border-line rounded-2xl p-4 sm:p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-ink max-w-2xl mx-auto leading-relaxed">
                  {hasActiveBuyFilters
                    ? t(
                        'Ничего не найдено. Попробуйте снять часть фильтров.',
                        'No properties match your current filters.'
                      )
                    : t('В этом разделе пока нет предложений с опубликованной ценой. Оставьте параметры подбора.',
                          'No priced listings in this section yet. Tell us what you are looking for.')}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {hasActiveBuyFilters && (
                    <button
                      type="button"
                      onClick={resetAllBuyFilters}
                      className="px-4 py-2.5 bg-brand text-white rounded-xl text-xs font-semibold cursor-pointer min-h-11"
                    >
                      {t('Сбросить фильтры', 'Reset Filters')}
                    </button>
                  )}
                  {!hasActiveBuyFilters && offPlanCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('new_builds')}
                      className="px-4 py-2.5 bg-brand hover:bg-brand-hover text-white rounded-xl text-xs font-semibold cursor-pointer min-h-11"
                    >
                      {t('Смотреть новостройки', 'View off-plan projects')} ({offPlanCount})
                    </button>
                  )}
                  <button
                    type="button"
                    className="px-4 py-2.5 rounded-xl border border-line bg-mist hover:border-brand text-brand text-xs font-semibold min-h-11 cursor-pointer"
                    onClick={() => setActiveSection('directory')}
                  >
                    {t('Посмотреть все комплексы', 'Explore all projects')}
                    {directoryCount > 0 ? ` (${directoryCount})` : ''}
                  </button>
                </div>

                {onCreateEnquiry && <BuyerBrief signedIn={isAuthenticated} send={onCreateEnquiry} login={onRequireAuth} />}
              </div>
            );
          })() : (() => {
            const row1Managed = sortedManaged.slice(0, 3);
            const slotsLeftForLive = Math.max(0, 3 - row1Managed.length);
            const row1Live = displayedProperties.slice(0, slotsLeftForLive);
            const slotsLeftForPreview = Math.max(0, slotsLeftForLive - row1Live.length);
            const row1Preview = previewProjects.slice(0, slotsLeftForPreview);
            const overflowManaged = sortedManaged.slice(3);
            const overflowLive = displayedProperties.slice(row1Live.length);
            const overflowPreview = previewProjects.slice(row1Preview.length);

            const renderLiveCard = (p: PropertyComplex) => {
              const propCode = getPropertyDisplayCode(p);
              const salePrice = getEffectiveSalePrice(p);
              const displayAreaSqm = p.unitSummaries?.find((u) => u.salePrice === salePrice)?.areaSqm || p.areaSqm;
              const devSpecs = p.newDevelopmentSpecs;
              const saved = savedHomeIds.includes(p.id);
              const specLine = [
                devSpecs?.offPlanUnitsLeft != null
                  ? `${devSpecs.offPlanUnitsLeft} ${t('осталось', 'left')}`
                  : null,
                displayAreaSqm ? `${displayAreaSqm} ${t('м²', 'm²')}` : null,
                p.developerOrBrand || null,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <article
                  data-offer-card=""
                  key={p.id}
                  className="group relative bg-white border border-line rounded-2xl overflow-hidden flex flex-col hover:border-brand/50 shadow-[0_2px_10px_rgba(20,23,26,0.03)] hover:shadow-[0_10px_24px_rgba(20,23,26,0.07)] transition-all duration-200 w-full min-w-0"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-mist">
                    <button
                      type="button"
                      onClick={() => (onOpenProjectProfile ? viewProject(p.id) : openPurchaseInquiry(p))}
                      aria-label={p.title}
                      className="block w-full h-full cursor-pointer text-left"
                    >
                      <PropertyMedia
                        id={p.id}
                        imageSrc={p.galleryImages?.[0]}
                        title={p.title}
                        area={p.area}
                        destinationId={destinationId}
                        className="w-full h-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"
                      />
                    </button>
                    <button
                      type="button"
                      aria-pressed={saved}
                      aria-label={(saved ? t('Убрать из избранного', 'Remove from saved') : t('В избранное', 'Save')) + ' · ' + p.title}
                      onClick={() => shelf.toggle('homes', p.id)}
                      className="absolute top-2.5 right-2.5 grid min-h-11 min-w-11 place-items-center rounded-full bg-white/95 text-teal-900 shadow-xs hover:bg-white cursor-pointer transition-colors"
                    >
                      <Heart size={19} fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2.5 p-4 min-w-0">
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-muted">
                        {p.area} · {ownershipLabel(p.ownershipType)} · <span className="font-mono text-ochre">{propCode}</span>
                      </div>
                      <h3 className="text-base font-semibold leading-snug text-ink group-hover:text-brand transition-colors">
                        {p.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-muted line-clamp-2">
                        {specLine || p.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-line/60 flex items-center justify-between gap-2">
                      <div>
                        {salePrice ? (
                          <InstantPriceConverter
                            usdAmount={salePrice}
                            compact
                            tone="light"
                            priceClassName="text-base font-bold text-ink tabular-nums"
                          />
                        ) : (
                          <span className="text-xs font-medium text-muted">{t('По запросу', 'On request')}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {isAdmin && onUpdateComplex && (
                          <button
                            type="button"
                            onClick={() => handleOpenStudio(complexes.find((original) => original.id === p.id) ?? p)}
                            className="min-h-9 px-2.5 rounded-lg border border-line bg-mist text-xs font-medium text-ink hover:border-brand cursor-pointer inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>{t('Изм.', 'Edit')}</span>
                          </button>
                        )}
                        {onOpenProjectProfile && (
                          <button
                            type="button"
                            data-offer-action=""
                            onClick={() => viewProject(p.id)}
                            className="min-h-9 px-2.5 rounded-lg border border-line bg-white text-xs font-semibold text-ink hover:border-brand hover:text-brand cursor-pointer"
                          >
                            {t('О проекте', 'Project')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!salePrice}
                          onClick={() => openPurchaseInquiry(p)}
                          className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline cursor-pointer disabled:opacity-50"
                        >
                          <span>{t('Заявка', 'Enquire')}</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            };

            const renderPreviewCard = (r: (typeof previewProjects)[number]) => {
              const saved = savedHomeIds.includes(r.id);
              const detailLine = [r.beach, r.developer, t('Рендер проекта', 'Project rendering')].filter(Boolean).join(' · ');
              return (
                <article
                  key={r.id}
                  className="group relative bg-white border border-line rounded-2xl overflow-hidden flex flex-col hover:border-brand/50 shadow-[0_2px_10px_rgba(20,23,26,0.03)] hover:shadow-[0_10px_24px_rgba(20,23,26,0.07)] transition-all duration-200 w-full min-w-0"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-mist">
                    <button
                      type="button"
                      onClick={() => viewProject(r.id)}
                      aria-label={r.title}
                      className="block w-full h-full cursor-pointer text-left"
                    >
                      {r.image ? (
                        <img
                          loading="lazy"
                          alt=""
                          src={r.image}
                          className="object-cover w-full h-full motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full bg-wash" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-pressed={saved}
                      aria-label={(saved ? t('Убрать из избранного', 'Remove from saved') : t('В избранное', 'Save')) + ' · ' + r.title}
                      onClick={() => shelf.toggle('homes', r.id)}
                      className="absolute top-2.5 right-2.5 grid min-h-11 min-w-11 place-items-center rounded-full bg-white/95 text-teal-900 shadow-xs hover:bg-white cursor-pointer transition-colors"
                    >
                      <Heart size={19} fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => viewProject(r.id)}
                    className="flex flex-1 flex-col gap-1.5 p-4 w-full text-left cursor-pointer"
                  >
                    <span className="text-xs font-medium text-muted">
                      {r.area} · {r.offPlan ? t('Новостройка', 'New development') : t('Комплекс', 'Project')}
                    </span>
                    <strong className="text-base leading-snug font-semibold text-ink group-hover:text-brand transition-colors">
                      {r.title}
                    </strong>
                    <span className="text-xs sm:text-sm leading-5 text-muted">
                      {detailLine}
                    </span>
                    <span className="mt-auto pt-2 flex items-center justify-between gap-2 text-sm font-semibold text-brand">
                      <span>{t('Подробнее о проекте', 'Explore project')}</span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </span>
                  </button>
                </article>
              );
            };

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {row1Managed.map((u) => (
                    <ManagedResaleCard
                      key={u.id}
                      unit={u}
                      open={viewProject}
                      saved={savedHomeIds.includes(u.id)}
                      onToggleSave={(id) => shelf.toggle('homes', id)}
                    />
                  ))}
                  {row1Live.map(renderLiveCard)}
                  {row1Preview.map(renderPreviewCard)}
                </div>

                {onCreateEnquiry && (
                  <BuyerBrief signedIn={isAuthenticated} send={onCreateEnquiry} login={onRequireAuth} />
                )}

                {(overflowManaged.length > 0 || overflowLive.length > 0 || overflowPreview.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {overflowManaged.map((u) => (
                      <ManagedResaleCard
                        key={u.id}
                        unit={u}
                        open={viewProject}
                        saved={savedHomeIds.includes(u.id)}
                        onToggleSave={(id) => shelf.toggle('homes', id)}
                      />
                    ))}
                    {overflowLive.map(renderLiveCard)}
                    {overflowPreview.map(renderPreviewCard)}
                  </div>
                )}
              </div>
            );
          })()}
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
                  <span className="font-mono text-xs font-semibold text-ochre">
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
                {activeDealMode && <p className="text-sm font-semibold text-brand">{activeDealMode==='buy_assignment'?t('Переуступка','Assignment'):activeDealMode==='buy_new'?t('От застройщика','Developer sale'):t('Вторичное жильё','Secondary market')}</p>}
                {selectedComplex.unitSummaries.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted block">
                      {t('Планировка', 'Unit / Floorplan')}
                    </label>
                    <select
                      disabled={inquirySaving || !!inquirySuccess}
                      aria-label={t('Планировка','Unit / Floorplan')}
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

                <p className="text-sm">{ownershipLabel(selectedComplex.ownershipType)}
                  {selectedUnit&&liveProject&&alsoOfferedForRent(liveProject,selectedUnit)&&
                    <span className="block text-brand">{t('Этот вариант также сдаётся. Даты и стоимость аренды уточняются отдельно.','This home is also offered for rent. Check dates and rental rates separately.')}</span>}
                </p>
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
                      {selectedUnit?t('Цена выбранного объекта','Selected unit price'):t('Бюджет покупки', 'Acquisition budget')}
                    </span>
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {formatPrice(customPrice)} {currency}
                    </span>
                  </div>
                  {!selectedUnit && <input
                    type="range"
                    aria-label={selectedUnit?t('Цена выбранного объекта','Selected unit price'):t('Бюджет покупки', 'Acquisition budget')}
                    min={Math.max(1, Math.round((selectedUnit?.salePrice || getEffectiveSalePrice(selectedComplex)) * 0.75))}
                    max={Math.round((selectedUnit?.salePrice || getEffectiveSalePrice(selectedComplex)) * 1.4)}
                    step={1}
                    value={customPrice}
                    onChange={(e) => setCustomPrice(Number(e.target.value))}
                    className="w-full h-1.5 bg-wash cursor-pointer accent-brand"
                  />}
                </div>

                {selectedComplex.newDevelopmentSpecs && (
                  <div className="bg-[#FDF6E9] border border-gold/30 p-3.5 rounded-xl space-y-2 text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#9A6B17]">
                      <span>{t('График платежей застройщику', 'Developer Payment Plan')}</span>
                      <span>
                        {stageLabel(selectedComplex.newDevelopmentSpecs.constructionStage)} ·{' '}
                        {selectedComplex.newDevelopmentSpecs.handoverQuarter}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {selectedComplex.newDevelopmentSpecs.paymentPlanSteps.map((step, i) => (
                        <div key={`${step.stage}_${i}`} className="flex justify-between text-xs text-body">
                          <span>
                            {step.stage} ({step.dueTiming})
                          </span>
                          <span className="font-mono font-semibold text-ink">{step.pct}%</span>
                        </div>
                      ))}
                    </div>
                    {(selectedComplex.newDevelopmentSpecs.sinkingFundThbPerSqm ||
                      selectedComplex.newDevelopmentSpecs.camFeeUsdPerSqmMonth) && (
                      <div className="pt-1.5 border-t border-gold/25 flex flex-wrap gap-3 text-xs text-muted">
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
                      {t('Задать вопрос', 'Ask a question')}
                    </button>
                  </div>

                  {inquiryError && (
                    <div className="p-2.5 rounded-xl bg-[#FDECEC] border border-danger/25 text-danger text-xs flex items-center gap-2">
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
                                `Purchase enquiry for ${selectedCode} saved. Our advisor will reach out with title & quota details.`
                              )
                            : t(
                                `Вопрос по объекту ${selectedCode} отправлен. Ответ можно посмотреть в личном кабинете.`,
                                `Question for ${selectedCode} sent and tracked in your My Hub dashboard.`
                              )}
                        </span>
                      </div>
                      {inquirySuccess==='reserve'&&<a className="block min-h-11 font-semibold text-brand underline" href={'/?tab=crm-profile&section=purchase&dest='+encodeURIComponent(selectedComplex.destinationId)}>{t('Моя покупка','My purchase')} →</a>}
                      {inquirySuccess==='question'&&<RequestReceipt id={receiptId} title={selectedCode}/>}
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
                          {t('Условия сделки', 'Viewing and purchase terms')}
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
                  <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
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
          <Suspense fallback={null}>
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
          </Suspense>
        )}
      </AnimatePresence>
    </div>
  );
}
