import {availableResales,matchesManagedResale} from '../domain/managedResales'
import {areaKey} from '../domain/areaNames'
import {RequestReceipt} from './RequestFields'
import {BuyerBrief} from './BuyerBrief'
import {CatalogState} from '../domain/catalogState';
import {MobileFilters,type QuickChip} from './MobileFilters'
import {MarketplaceSearch} from './StorefrontQuery'
import {LocalAssist} from './AskPhuketTeam'
import {OfferCard,ResultsBar} from './marketplace/Offer'
import {useMarketSession} from '../hooks/useMarketSession'
import {AccountShelf} from './AccountShelf'
import {resolveListingImage} from '../assets/media'
import {niches} from '../domain/marketHubs';
import {ProjectDirectory,useProjects} from './ProjectDirectory';
import {alsoOfferedForRent,saleSlice,eligibleSales,unitSaleMode} from '../domain/projectShowcase';
import {Facet} from './Facet';
import {Discover} from './Discover';
import { SearchAssistance } from './SearchAssistance';
import { inventoryCount } from '../domain/projectInventory';
import {findCards,homes} from '../data/bangGuide';
import {BangGuide, GuideContact} from './BangGuide';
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
  KeyRound,
  Headset,
  Wallet,
  BedDouble,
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
  const catalogState=React.useContext(CatalogState);
  const ready=catalogState==='ready';
  const [activeSection, changeSection] = useState<'all' | 'new_builds' | 'resale' | 'assignments' | 'directory' | 'developers'>(
    initialSection
  );
  const displaySection=activeSection==='assignments'?'new_builds':activeSection
  // Search and filters survive opening a project and pressing Back (guest-friendly, this tab only).
  const [selectedDeveloperFilter, setSelectedDeveloperFilter] = useMarketSession<string>('homes:developer','All');
  const [selectedArea, setSelectedArea] = useMarketSession<string>('homes:area','All');
  const [searchIdOrTitle, setSearchIdOrTitle] = useMarketSession<string>('homes:q','');
  const [criteria, setCriteria] = useMarketSession<BuyCriteria>('homes:criteria',EMPTY_BUY_CRITERIA);
  const [bedrooms, setBedrooms] = useMarketSession<number>('homes:bedrooms',0);
  const [savedOnly, setSavedOnly] = useMarketSession<boolean>('homes:saved',false);
  const [heroApplied, setHeroApplied] = useMarketSession<number>('homes:hero',0);
  const [privateOpen, setPrivateOpen] = useState(false);
  const shelf = React.useContext(AccountShelf);
  const savedHomes = shelf.items.homes;
  const toggleSaved = (id:string) => shelf.toggle('homes', id);
  const facetCount = [criteria.areas, criteria.homeTypes, criteria.kinds, criteria.developers || [], criteria.priceBands].filter((v) => v.length > 0).length;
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
      setBedrooms(Number(saved.bedrooms)||0);
      setSavedOnly(!!saved.savedOnly);
      history.replaceState({...history.state,purchaseFilters:undefined},'');
      return;
    }
    // A hero search is applied once; returning to the page keeps the guest's own refinements.
    if (!externalSearchQuery || externalSearchQuery.timestamp === heroApplied) return;
    setHeroApplied(externalSearchQuery.timestamp);
    setBedrooms(0);
    setSavedOnly(false);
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
    history.replaceState({...history.state,purchaseFilters:{query:searchIdOrTitle,developer:selectedDeveloperFilter,area:selectedArea,criteria,bedrooms,savedOnly}},'');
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
  const managed=useMemo(()=>showResales?availableResales(rows):[],[showResales,rows])
  const referenceProjects=catalogState==='error' && ['all','directory','developers'].includes(activeSection)
    ? rows.filter(r=>r.visible && !managed.some(u=>u.project===r.id) && (activeSection==='developers'?r.developerId:true)) : []
  const settings=useMemo(()=>new Map(rows.map(row=>[row.key,row.setting])),[rows])
  const eligibleProjects=useMemo(()=>saleComplexes.map(p=>eligibleSales(p,settings.get(p.id))),[saleComplexes,settings])
  const saleRows=useMemo<PropertyComplex[]>(()=>{
    const mode=activeSection==='new_builds'?'buy_new':activeSection==='resale'?'buy_resale':activeSection==='assignments'?'buy_assignment':null
    const selected=criteria.kinds.length===1?criteria.kinds[0]:null
    const channel=mode??(selected==='assignment'?'buy_assignment':selected==='new_build'?'buy_new':selected==='resale'?'buy_resale':null)
    return channel?saleComplexes.flatMap(p=>saleSlice(p,channel,settings.get(p.id))??[]):eligibleProjects
  },[saleComplexes,activeSection,settings,eligibleProjects,criteria.kinds])

  const areaOptions = useMemo(() => {
    const uniqueAreas = Array.from(new Set([...saleComplexes.map((p) => p.area),...managed.map(u=>u.home.area??"")]));
    return ['All', ...uniqueAreas];
  }, [saleComplexes,managed]);

  const effectiveSelectedArea = areaOptions.includes(selectedArea) ? selectedArea : 'All';

  const contact=React.useContext(GuideContact);
  const filteredProperties = useMemo(() => {
    const q = searchIdOrTitle.trim().toLowerCase();
    return saleRows.filter((p) => {
      // A buyer's search from the home screen spans new builds, assignments and resale at once.
      if (criteriaActive && !matchesSaleSearch(p, criteria)) return false;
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
    saleRows,
    activeSection,
    selectedDeveloperFilter,
    effectiveSelectedArea,
    searchIdOrTitle,
    criteria,
    criteriaActive,
  ]);

  const managedMatches=managed.filter(u=>{
    const developer=u.home.project?.developerOrBrand?.trim()||''
    if(selectedDeveloperFilter!=='All'&&developer.toLowerCase()!==selectedDeveloperFilter.toLowerCase())return false
    if(effectiveSelectedArea!=='All'&&areaKey(effectiveSelectedArea)!==areaKey(u.home.area??""))return false
    return matchesManagedResale(u,searchIdOrTitle,criteria)
  })
  const pricedOffers=ready?filteredProperties.filter(p=>getEffectiveSalePrice(p)>0):[]
  // Bedrooms and "saved only" refine what is shown; unknown bedroom counts never match a chosen size.
  const bedMatch=(n?:number)=>!bedrooms||(n!=null&&(bedrooms>=4?n>=4:n===bedrooms))
  const shownManaged=managedMatches.filter(u=>bedMatch(u.bedrooms)&&(!savedOnly||savedHomes.includes(u.id)))
  const displayedProperties=pricedOffers.filter(p=>(!bedrooms||(p.unitSummaries??[]).some(u=>u.salePrice>0&&bedMatch(u.bedrooms)))&&(!savedOnly||savedHomes.includes(p.id)))
  const listingCount=displayedProperties.length+shownManaged.length
  const projectCount=new Set([...displayedProperties.map(p=>p.id),...shownManaged.map(u=>rows.find(r=>r.id===u.project)?.key??u.project)]).size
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

  const tierLabel = (tier: DeveloperProfile['verifiedTier']) => {
    if (tier === 'tier_1_public') return t('Крупный застройщик', 'Tier-1 Developer');
    if (tier === 'hospitality_group') return t('Сеть пятизвёздочных отелей', '5★ Hospitality Group');
    return t('Проверенный застройщик', 'Verified Boutique Builder');
  };

  const sectionLabels: Record<'new_builds'|'resale'|'directory'|'developers', [string,string]> = {
    new_builds: ['Новостройки','New builds'],
    resale: ['Вторичное жильё','Resale'],
    directory: ['Комплексы','Projects'],
    developers: ['Застройщики','Developers'],
  };
  const resultsTitle = displaySection==='all'
    ? t('Дома и проекты','Homes and projects')
    : displaySection==='resale' ? t('Вторичное жильё','Resale homes') : t(...sectionLabels[displaySection]);
  // Quick choices replace the old category tiles above search. Pressing the active one returns to all homes.
  const quickChips: QuickChip[] = (['new_builds','resale','directory','developers'] as const).map(key => ({
    key,
    label: t(...sectionLabels[key]),
    icon: key==='new_builds'?<Building2 aria-hidden/>:key==='resale'?<KeyRound aria-hidden/>:key==='directory'?<Layers aria-hidden/>:<Landmark aria-hidden/>,
    pressed: displaySection===key,
    onToggle: () => {
      setActiveSection(displaySection===key?'all':key);
      setSelectedDeveloperFilter('All');
      setCriteria({...criteria,kinds:[]});
    },
  }));
  const directoryMode = displaySection==='developers'||displaySection==='new_builds'||displaySection==='directory';
  // Budget and bedrooms refine priced homes; leave a project/developer directory so they take effect.
  function refineHomes(){ if(directoryMode)setActiveSection('all') }
  const bandLabel = (id:string) => {
    const b = PRICE_BANDS.find(x=>x.id===id);
    if(!b)return '';
    return Number.isFinite(b.maxUsd) ? `${formatPrice(b.minUsd)} – ${formatPrice(b.maxUsd)}` : `${formatPrice(b.minUsd)}+`;
  };
  const budgetValue = criteria.priceBands.length===1 ? bandLabel(criteria.priceBands[0])
    : criteria.priceBands.length>1 ? t(`Диапазонов: ${criteria.priceBands.length}`,`${criteria.priceBands.length} ranges`) : '';
  const bedroomOptions:[number,string][] = [[0,t('Любое','Any')],[1,t('1 спальня','1 bedroom')],[2,t('2 спальни','2 bedrooms')],[3,t('3 спальни','3 bedrooms')],[4,t('4+ спальни','4+ bedrooms')]];
  const advancedCount = facetCount + (criteria.installment?1:0) + (selectedDeveloperFilter!=='All'?1:0) + (effectiveSelectedArea!=='All'?1:0) + (bedrooms?1:0) + (savedOnly?1:0);
  const activeCount = advancedCount + (displaySection!=='all'?1:0);
  function clearAll(){
    setActiveSection('all');
    setSelectedArea('All');
    setSelectedDeveloperFilter('All');
    setSearchIdOrTitle('');
    setCriteria(EMPTY_BUY_CRITERIA);
    setBedrooms(0);
    setSavedOnly(false);
  }
  const knownIds = new Set([...saleComplexes.map(p=>p.id),...managed.map(u=>u.id),...rows.map(r=>r.id)]);
  const savedCount = savedHomes.filter(id=>knownIds.has(id)).length;
  const saleKindLabel = (p: PropertyComplex) => {
    const modes = p.dealModes.filter(m=>m.startsWith('buy_'));
    return modes.map(m=>m==='buy_new'?t('Новостройка','New development'):m==='buy_resale'?t('Вторичное жильё','Resale'):t('Переуступка','Off-plan assignment')).join(' / ');
  };
  const tenure = (type: PropertyComplex['ownershipType']) =>
    type==='freehold'?'Freehold':type==='leasehold'?'Leasehold':type==='mixed_quota'?'Freehold / Leasehold':type==='hotel_managed'?t('Под управлением отеля','Hotel managed'):'';
  const bedroomText = (n?: number) => n==null ? '' : n===0 ? t('Студия','Studio') : n===1 ? t('1 спальня','1 bedroom') : t(`${n} спальни`,`${n} bedrooms`);
  const query = searchIdOrTitle.trim();
  const referenceCards = referenceProjects.filter(r=>!savedOnly||savedHomes.includes(r.id))
    .filter(r=>!query||matchesBilingualQuery([r.title,r.area,r.developer].join(' '),query.toLowerCase()));
  const showReference = (!showResales||(!criteriaActive&&!query&&effectiveSelectedArea==='All'&&selectedDeveloperFilter==='All'&&!bedrooms)) && referenceCards.length>0 && !!onOpenProjectProfile;

  const managedCards = shownManaged.map(u => {
    const facts = u.label
      ? [bedroomText(u.bedrooms), u.sqm&&u.sqm+t(' м²',' m²'), u.floor&&t('Этаж ','Floor ')+u.floor].filter(Boolean).join(' · ')
      : [t('Кондоминиум','Condominium'), t('Фото комплекса','Photo of the complex')].join(' · ');
    return <React.Fragment key={'m-'+u.id}><OfferCard image={u.images[0]} name={[u.home.name,u.label].filter(Boolean).join(' · ')}
      minor={[u.home.area, t('Вторичное жильё','Resale'), 'Leasehold'].filter(Boolean).join(' · ')}
      body={facts} price={'฿'+u.salePriceTHB.toLocaleString('en-US')} states={['on_request']}
      onOpen={()=>viewProject(u.project)} saved={savedHomes.includes(u.id)} onSave={()=>toggleSaved(u.id)}/></React.Fragment>;
  });
  const projectCards = displayedProperties.map(p => {
    const salePrice = getEffectiveSalePrice(p);
    const priced = (p.unitSummaries??[]).filter(u=>u.salePrice>0);
    const unit = priced.find(u=>u.salePrice===salePrice) ?? priced[0];
    const original=saleComplexes.find(row=>row.id===p.id)??p;
    const supportsRental=p.unitSummaries?.some(u=>alsoOfferedForRent(original,u));
    const devSpecs = p.newDevelopmentSpecs;
    const rendering = !!devSpecs && !p.handoverConfirmed && devSpecs.constructionStage!=='handover_ready';
    const facts = [
      unit ? bedroomText(unit.bedrooms) : '',
      (unit?.areaSqm || p.areaSqm) ? (unit?.areaSqm || p.areaSqm)+t(' м²',' m²') : '',
      unit?.floor ? t('Этаж ','Floor ')+unit.floor : '',
      !p.handoverConfirmed && p.completionQuarter ? handoverLabel(p.completionQuarter, t) : '',
      devSpecs?.paymentPlanSteps?.length ? t('Рассрочка','Payment plan') : '',
      supportsRental ? t('Есть варианты с арендой','Rental options offered') : '',
      rendering ? t('Визуализация проекта','Project rendering') : '',
    ].filter(Boolean).join(' · ');
    const card = <OfferCard
      image={resolveListingImage(p.galleryImages?.[0] ?? p.id, p.area, destinationId)}
      minor={[p.area, saleKindLabel(p), tenure(p.ownershipType)].filter(Boolean).join(' · ')}
      name={p.title} body={facts}
      price={salePrice ? (priced.length>1?t('от ','From '):'')+formatPrice(salePrice) : t('Смотреть проект','Explore project')}
      states={['on_request']}
      onOpen={()=>onOpenProjectProfile?viewProject(p.id):openPurchaseInquiry(p)}
      saved={savedHomes.includes(p.id)} onSave={()=>toggleSaved(p.id)}/>;
    return <div key={'p-'+p.id} className="min-w-0">
      {card}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!salePrice} onClick={() => openPurchaseInquiry(p)}
          className="min-h-11 px-3 rounded-xl border border-line text-sm font-semibold text-brand hover:border-brand inline-flex items-center gap-1.5">
          <MessageCircle aria-hidden className="w-4 h-4" />{t('Условия и заявка', 'Details & enquiry')}
        </button>
        {isAdmin && onUpdateComplex && <button type="button" onClick={() => handleOpenStudio(complexes.find(o=>o.id===p.id)??p)}
          className="min-h-11 px-3 rounded-xl border border-line text-sm text-ink hover:border-brand inline-flex items-center gap-1.5">
          <Edit3 aria-hidden className="w-4 h-4" />{t('Изменить', 'Edit')}
          {p.approvalStatus !== 'approved' && <span className="text-ochre">· {p.approvalStatus}</span>}
        </button>}
      </div>
    </div>;
  });
  const referenceGrid = referenceCards.map(r => <React.Fragment key={'r-'+r.id}><OfferCard image={r.image||undefined}
    minor={[r.area, activeSection==='developers'&&r.developer?r.title:r.developer].filter(Boolean).join(' · ')}
    name={activeSection==='developers'&&r.developer?r.developer:r.title}
    body={t('Цены ещё не подтверждены','Prices not yet verified')}
    price={t('Смотреть проект','Explore project')} states={['on_request']}
    onOpen={()=>viewProject(r.id)} saved={savedHomes.includes(r.id)} onSave={()=>toggleSaved(r.id)}/></React.Fragment>);
  const cards = [...managedCards, ...projectCards, ...(showReference&&displaySection==='all'?referenceGrid:[])];

  const privateSearch = onCreateEnquiry ? <>
    <aside className="mk-local" aria-label={t('Индивидуальный подбор','Private property search')}>
      <div>
        <strong>{t('Предпочитаете индивидуальный подбор?','Prefer a private search?')}</strong>
        <p>{t('Расскажите, какие районы и бюджет Вы рассматриваете. Наша команда поможет сравнить варианты.','Share the areas and budget you have in mind. Our property team can help you compare options.')}</p>
      </div>
      <button type="button" aria-expanded={privateOpen} aria-controls="homes-private-search" onClick={()=>setPrivateOpen(v=>!v)}>
        <Headset aria-hidden size={18}/>{t('Индивидуальный подбор','Private property search')}
      </button>
    </aside>
    {privateOpen && <div id="homes-private-search" className="-mt-4 mb-6">
      <BuyerBrief open signedIn={isAuthenticated} send={onCreateEnquiry} login={onRequireAuth}/>
    </div>}
  </> : <LocalAssist title={t('Предпочитаете индивидуальный подбор?','Prefer a private search?')}
    body={t('Расскажите, какие районы и бюджет Вы рассматриваете. Наша команда поможет сравнить варианты.','Share the areas and budget you have in mind. Our property team can help you compare options.')}
    subject={t('Покупка недвижимости','Homes for sale')} place={destinationName}/>;

  const emptyState = (() => {
    const hasActiveBuyFilters = (managed.length>0||saleRows.some(p=>getEffectiveSalePrice(p)>0)) &&
      (criteriaActive || Boolean(query) || effectiveSelectedArea !== 'All' || selectedDeveloperFilter !== 'All' || bedrooms>0 || savedOnly);
    const offPlanCount = rows.filter((r) => r.visible && r.offPlan).length;
    const directoryCount = rows.filter((r) => r.visible).length;
    return (
      <div className="bg-white border border-line rounded-2xl p-4 sm:p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-ink max-w-2xl mx-auto leading-relaxed">
          {savedOnly && !savedCount
            ? t('В избранном пока нет объектов. Нажмите на сердце на карточке, чтобы сохранить её.','No saved homes yet. Tap the heart on a card to save it.')
            : hasActiveBuyFilters
            ? t('Ничего не найдено. Попробуйте снять часть фильтров.','No properties match your current filters.')
            : t('В этом разделе пока нет предложений с опубликованной ценой. Оставьте параметры подбора.','No priced listings in this section yet. Tell us what you are looking for.')}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hasActiveBuyFilters && (
            <button type="button" onClick={clearAll}
              className="px-4 py-2.5 bg-brand text-white rounded-xl text-xs font-semibold cursor-pointer min-h-11">
              {t('Сбросить фильтры', 'Reset Filters')}
            </button>
          )}
          {!hasActiveBuyFilters && offPlanCount > 0 && (
            <button type="button" onClick={() => setActiveSection('new_builds')}
              className="px-4 py-2.5 bg-brand hover:bg-brand-hover text-white rounded-xl text-xs font-semibold cursor-pointer min-h-11">
              {t('Смотреть новостройки', 'View off-plan projects')} ({offPlanCount})
            </button>
          )}
          <button type="button" onClick={() => setActiveSection('directory')}
            className="px-4 py-2.5 rounded-xl border border-line bg-mist hover:border-brand text-brand text-xs font-semibold min-h-11 cursor-pointer">
            {t('Посмотреть все комплексы', 'Explore all projects')}{directoryCount > 0 ? ` (${directoryCount})` : ''}
          </button>
        </div>
        <SearchAssistance
          destinationId={destinationId}
          key={JSON.stringify([destinationId, activeSection])}
          type="purchase_inquiry"
          topic={t('Подбор недвижимости для покупки', 'Home purchase') + ' · ' + destinationName}
          criteria={[
            activeSection === 'resale' ? t('Вторичное жильё', 'Secondary market') : activeSection === 'assignments' ? t('Переуступки', 'Assignments') : '',
            effectiveSelectedArea === 'All' ? '' : effectiveSelectedArea,
            selectedDeveloperFilter === 'All' ? '' : selectedDeveloperFilter,
            query,
            bedrooms ? bedroomOptions.find(([n])=>n===bedrooms)?.[1] ?? '' : '',
            ...criteriaChips,
          ]}
          authenticated={isAuthenticated}
          login={onRequireAuth}
          send={onCreateEnquiry}
        />
      </div>
    );
  })();

  return (
    <div className="mk-shell">
      <MarketplacePageHeader
        title={t('Покупка недвижимости','Homes for sale')}
        place={destinationName}
        saved={{count: savedCount, onOpen: () => { setSavedOnly(v=>!v); if(directoryMode)setActiveSection('all'); }}}
        ask={t('Покупка недвижимости','Homes for sale')}
      />

      {/* Search first: where, budget, bedrooms. */}
      <MarketplaceSearch
        value={searchIdOrTitle}
        setValue={setSearchIdOrTitle}
        label={t('Где','Where')}
        placeholder={t('Район, проект или ID объекта','Area, project or property ID')}
        onSubmit={() => document.getElementById('homes-results')?.scrollIntoView({block:'nearest'})}
        fields={[
          {key:'budget', icon:<Wallet aria-hidden/>, label:t('Бюджет','Budget'), value:budgetValue, placeholder:t('Любая цена','Any price'),
            control:<select aria-label={t('Бюджет','Budget')} value={criteria.priceBands.length===1?criteria.priceBands[0]:''}
              onChange={e=>{const v=e.target.value;setCriteria({...criteria,priceBands:v?[v]:[],advise:false});refineHomes()}}>
              <option value="">{t('Любая цена','Any price')}</option>
              {PRICE_BANDS.map(b=><option key={b.id} value={b.id}>{bandLabel(b.id)}</option>)}
            </select>},
          {key:'bedrooms', icon:<BedDouble aria-hidden/>, label:t('Спальни','Bedrooms'), value:bedrooms?bedroomOptions.find(([n])=>n===bedrooms)?.[1]:'', placeholder:t('Любое','Any'),
            control:<select aria-label={t('Спальни','Bedrooms')} value={bedrooms}
              onChange={e=>{setBedrooms(Number(e.target.value));refineHomes()}}>
              {bedroomOptions.map(([n,label])=><option key={n} value={n}>{label}</option>)}
            </select>},
        ]}
      />

      <MobileFilters panelId="buy-facets" chips={quickChips} activeCount={activeCount} resultCount={directoryMode?rows.filter(r=>r.visible).length:listingCount} onClear={clearAll}>
        <div className="flex flex-wrap gap-2 items-start">
          <Facet title={t('Район','Area')} items={areaOptions.slice(1).filter(Boolean).map(a=>[a,a])}
            values={criteria.areas} change={areas=>setCriteria({...criteria,areas,advise:false})}/>
          <Facet title={t('Тип жилья','Property type')} items={(['villa','condo'] as const).map(id=>[id,t(...KIND_LABEL[id])])}
            values={criteria.homeTypes} change={v=>setCriteria({...criteria,homeTypes:v as BuyCriteria['homeTypes'],advise:false})}/>
          <Facet title={t('Тип сделки','Sale type')} items={(['new_build','assignment','resale'] as const).map(id=>[id,t(...KIND_LABEL[id])])}
            values={criteria.kinds} change={v=>{setActiveSection('all');setCriteria({...criteria,kinds:v as BuyCriteria['kinds'],advise:false})}}/>
          <Facet title={t('Застройщик','Developer')} items={Array.from(new Set([...saleComplexes.map(p=>p.developerOrBrand),...managed.map(u=>u.home.project?.developerOrBrand)].map(v=>v?.trim()||'').filter(Boolean))).map(v=>[v,v])}
            values={criteria.developers||[]} change={developers=>{setSelectedDeveloperFilter('All');setCriteria({...criteria,developers,advise:false})}}/>
          <Facet title={t('Бюджет','Budget')} items={PRICE_BANDS.map(b=>[b.id,bandLabel(b.id)])}
            values={criteria.priceBands} change={priceBands=>setCriteria({...criteria,priceBands,advise:false})}/>
        </div>
        <label className="flex items-center gap-3 min-h-11 text-sm">
          <input type="checkbox" className="size-5 accent-teal-800" checked={criteria.installment}
            onChange={e=>setCriteria({...criteria,installment:e.target.checked,advise:false})}/>
          {t('Только с рассрочкой от застройщика','Developer payment plan only')}
        </label>
        <label className="flex items-center gap-3 min-h-11 text-sm">
          <input type="checkbox" className="size-5 accent-teal-800" checked={savedOnly} onChange={e=>setSavedOnly(e.target.checked)}/>
          {t('Только избранное','Saved homes only')}{savedCount>0?` (${savedCount})`:''}
        </label>
        {selectedDeveloperFilter !== 'All' && (
          <p className="text-sm">
            {t('Застройщик:', 'Developer:')} <strong>{selectedDeveloperFilter}</strong>{' '}
            <button type="button" onClick={() => setSelectedDeveloperFilter('All')} className="min-h-11 underline text-brand">
              {t('Все застройщики', 'All developers')}
            </button>
          </p>
        )}
      </MobileFilters>

      {!ready && <p role="status" aria-busy={catalogState==='loading'} className="mt-3 flex flex-wrap items-center gap-x-2 text-xs text-muted">
        {showResales?t('Показываем предложения под нашим управлением. Остальные цены и наличие пока не проверены.','Showing managed listings. Other prices and availability are not yet verified.'):catalogState==='loading'?t('Загружаем предложения и комплексы…','Loading properties and projects…'):t('Цены и наличие объектов пока не удалось проверить.','Property prices and availability could not be verified.')}
        {catalogState==='error'&&retryCatalog&&<button type="button" className="min-h-11 font-semibold underline text-brand" onClick={retryCatalog}>{t('Повторить','Retry')}</button>}
      </p>}

      {ready && criteria.advise && advised.length > 0 && (
        <div className="mt-4 grid gap-3 md:grid-cols-3" aria-label={t('Подборка для вас', 'Our recommendations')}>
          {advised.slice(0, 3).map(({ item, reasons }) => (
            <button key={item.id} type="button" onClick={() => openPurchaseInquiry(item)}
              className="text-left rounded-2xl bg-white border border-brand/25 p-4 space-y-2 hover:border-brand cursor-pointer min-h-11">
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

      <ResultsBar id="homes-results" title={savedOnly?t('Избранное','Saved homes'):resultsTitle}
        aside={!directoryMode&&(ready||cards.length>0)?<span className="text-sm text-muted tabular-nums whitespace-nowrap" role="status">
          <span aria-hidden>{listingCount} {t('с ценой','priced')}</span>
          <span className="sr-only">{t('Объекты с ценой', 'Priced listings')} · {listingCount} · {t('Комплексы','Projects')} · {projectCount}</span>
        </span>:undefined}/>

      {directoryMode ? (
        !ready && displaySection!=='new_builds' ? <>
          {showReference && <div className="mk-grid">{referenceGrid}</div>}
          {privateSearch}
        </> :
        <ProjectDirectory key={displaySection} mode={displaySection}
          query={searchIdOrTitle} saved={savedHomes} onSave={toggleSaved} savedOnly={savedOnly}
          assignmentsOnly={activeSection==='assignments'}
          onAssignmentsChange={only=>setActiveSection(only?'assignments':'new_builds')}
          rows={rows} admin={isAdmin} developers={storedDevelopers} open={viewProject}
          brief={privateSearch}/>
      ) : (!ready && !showResales) ? <>
          {showReference ? <div className="mk-grid">{referenceGrid}</div> : null}
          {privateSearch}
        </> : cards.length === 0 ? <>{emptyState}{privateSearch}</> : <>
          <div className="mk-grid">{cards.slice(0,3)}</div>
          {privateSearch}
          {cards.length>3 && <div className="mk-grid">{cards.slice(3)}</div>}
        </>}

      {canPublish && (
        <div className="text-center mt-6">
          <button type="button" onClick={() => handleOpenStudio(null)}
            className="min-h-11 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>{isAdmin ? t('Добавить объект', 'Add Property') : t('Разместить объект', 'Apply to List Property')}</span>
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
