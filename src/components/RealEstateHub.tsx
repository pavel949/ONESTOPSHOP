import PaymentInstructions from './PaymentInstructions';
import {usePaymentRails} from '../services/paymentRails';
import {showInstructionsInline} from '../domain/pendingQuotes';
import {GuestRequests, guestCancelled} from './GuestRequest';
import { marketLabel } from '../domain/marketCopy';
import type { BookingCheckoutReceipt } from '../types';
import { StayHost } from './StayHost'
import MarketplacePageHeader, { TeamHelperStrip } from './MarketplacePageHeader'
import { StayMatcher } from './StayMatcher'
import { StorefrontQuery } from './StorefrontQuery'
import {saleFloor} from '../domain/directoryPresentation';
import {unitSaleMode as selectedSaleMode} from '../domain/projectShowcase';
import {RequestReceipt} from './RequestFields'
import {HousingFilterPanel} from './HousingFilterPanel'
import {useStock} from './StockStore'
import {stayTotal,stayPrice,pricedFirst} from '../domain/managedStock'
import {matchesStayType} from '../domain/residenceOffers'
import {ResidenceCounts} from './ResidenceCounts'
import {ApartmentPage,ManagedHomeCard,managedMatches} from './ManagedHomes'
import {configuredHomes} from '../domain/configuredHomes'
import {areaLabel,canonicalArea,homeInDistricts,inDistricts,decodeDistricts,rentalDistricts} from '../domain/areaNames';
import { useUrlFilters, oneOf, intIn } from '../hooks/useUrlFilters';
import {resortId,resortMatch} from '../domain/resortSearch';
import {homes as referenceHomes} from '../data/bangGuide';
import {RentalFilters} from './RentalFilters';
import {useProjects} from './ProjectDirectory';
import {StayFields,BookingAction} from './StayFields'
import {ResortListing,StayDates} from './ResortListing'
import {CatalogState} from '../domain/catalogState';
import {validPoint,mapRoute,publishedPrice,stayDisplayPrice} from '../domain/catalogPresentation';
import {shortStayMatch} from '../domain/shortStaySearch';
import {STAY_AMENITIES,hasAmenity,hasAmenities,readAmenities} from '../domain/stayAmenities';
import {Facet} from './Facet';
import GuestParty,{emptyParty,partyNote} from './GuestParty';
import {destinationDay} from '../domain/destinationClock';
import {formatThb} from '../domain/seasonRules';
import ResidenceLanding,{useResidence} from './ResidenceLanding';
import {ArrivalTerms} from './ArrivalTerms';
import {Discover} from './Discover';
import {SearchAssistance} from './SearchAssistance';
import RentalResultsMap from './RentalResultsMap';
import {useRentalInventory} from './useRentalInventory';
import {rentalProblem} from '../domain/rentalGuard';
import RentalCheckout from './RentalCheckout';
import { listedUsd } from '../domain/checkoutPrice';
import { minAllowedStayDays, stayRange } from '../domain/realEstate';
import { isForSale } from '../domain/buySearch';
import {bookingActionCopy, bookingModeCopy, bookingModeFor, inventoryCopy, propertyClassCopy, staySearchParams} from '../domain/stayPresentation';
import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';

import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  MapPin,
  ShieldCheck,
  Plus,
  X,
  CheckCircle,
  Users,
  Heart,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Wifi,
  Waves,
  Car,
  Utensils,
  BedDouble,
  Bath,
  Maximize2,
  Edit3,
  Star,
  Zap,
  Calendar,
  AlertTriangle,
  ArrowUpDown,
  Compass,
  MessageSquare,
  Mail,
  ExternalLink,
} from 'lucide-react';
import {
  PurchaseInquiryParams,
  BookingRecord,
  CanonicalCommissionsRegistry,
  CanonicalTaxonomiesRegistry,
  PaymentMethodId,
  PlatformPromotion,
  PropertyComplex,
  PropertyUnit,
  PropertyClass,
  DealMode,
  OwnershipType,
  ReviewRecord,
  StayListing,
  UnifiedUserProfile,
  EnquiryType,
} from '../types';
import {
  PUBLIC_CONTACT_EMAIL,
  HAS_PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
  getPropertyDisplayCode,
} from '../utils/contactRouting';
import { calculateAirbnbStayQuote } from '../utils/pricingCalendar';
import {
  getBestPromoForTarget,
  getEffectiveCalendarOwnership,
} from '../utils/platformRegistries';
import { fetchPropertyUnits } from '../services/firestoreService';
import { resolvePropertyGallery } from '../assets/media';
import PropertyMedia from './PropertyMedia';
import type { StudioUnitDraft } from './AdminPropertyStudioModal';
const AdminPropertyStudioModal = lazy(() => import('./AdminPropertyStudioModal'));
import ProjectsDirectoryView from './ProjectsDirectoryView';
const ProjectProfilePage = lazy(() => import('./ProjectProfilePage'));
import CanonicalCalendar from './CanonicalCalendar';
import { HybridCalendarTrustBadge } from './MarketplaceTrustAndPromos';
import {
  useLanguage,
  matchesBilingualQuery,
  translateAmenity,
  AppLang,
} from '../i18n';
import { enumLabel, handoverLabel, promoBadge } from '../utils/enumLabels';
import { useCurrency } from '../currency';
import CurrencyConverterWidget, { InstantPriceConverter } from './CurrencyConverterWidget';
import {
  CheckoutSettlementPanel,
  resolvePromoDiscountPct,
  verifyAndConfirmPayment,
} from './CheckoutSettlementPanel';
import type { HeroSearchPayload } from './FirstScreenConcierge';

interface RealEstateHubProps {
  complexes: PropertyComplex[];
  sourceProjects?: PropertyComplex[];
  stays: StayListing[];
  bookings?: BookingRecord[];
  reviews?: ReviewRecord[];
  destinationId: string;
  destinationName: string;
  propertyDistricts?: string[];
  isAuthenticated: boolean;
  isAdmin: boolean;
  /** Admins and approved partners may add listings from the catalogue. */
  canPublish?: boolean;
  profile: UnifiedUserProfile | null;
  savedIds?: string[];
  onToggleSave?: (propertyId: string) => void;
  onRequireAuth: () => void;
  onGoToMyHub?: () => void;
  onBookComplexUnit: (params: {
    complex: PropertyComplex;
    unitName: string;
    unitId?:string;
    durationCount: number;
    durationUnit: 'months' | 'days';
    unitRate: number;
    guestsCount?: number;
    totalAmountOverride?: number;
    quotedThb?: number;
    checkInDate: string;
    notes?: string;
    promoId?: string;
    promoDiscountAmount?: number;
    promoCode?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
  }) => Promise<void>;
  onSubmitComplexPurchase: (params: PurchaseInquiryParams) => Promise<void>;
  onCreateComplex: (params: {
    complex: Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'image' | 'rating'>;
    initialUnit?: Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>;
    units?: Array<Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>>;
    structure?: import('../services/propertyStructure').PropertyStructureInput;
  }) => Promise<void>;
  onUpdateComplex?: (params: {
    expectedUpdatedAt: PropertyComplex['updatedAt'] | null;
    appendUnitsOnly?: boolean;
    propertyId: string;
    patch: Partial<Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'rating' | 'image'>>;
    units?: StudioUnitDraft[];
    structure?: import('../services/propertyStructure').PropertyStructureInput;
  }) => Promise<void>;
  onBookStay?: (params: {
    stay: StayListing;
    durationMonths: number;
    durationUnit?: 'days' | 'months';
    checkInDate: string;
    notes?: string;
    totalAmountOverride?: number;
    promoCode?: string;
    discountAmount?: number;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
  }) => Promise<BookingCheckoutReceipt | void>;
  onCreateEnquiry?: (params: {
    onCreated?:(id:string)=>void;
    enquiryType: EnquiryType;
    subjectTitle: string;
    propertyId?: string;
    propertyCode?: string;
    unitName?: string;
    targetOwnerId?: string;
    partnerId?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    checkInDate?: string;
    checkOutDate?: string;
    guests?: number;
    message: string;
  }) => Promise<void>;
  bookingLoading: string | null;
  onOpenQuiz: () => void;
  hubView?: 'listings' | 'projects' | 'featured';
  onChangeHubView?: (view: 'listings' | 'projects' | 'featured') => void;
  purchaseContext?: boolean;
  onBuyerBack?: () => void;
  activeProjectId?: string | null;
  onSelectProjectId?: (projectId: string | null) => void;
  promotions?: PlatformPromotion[];
  commissionsRegistry?: CanonicalCommissionsRegistry;
  taxonomies?: CanonicalTaxonomiesRegistry;
  externalSearch?: HeroSearchPayload | null;
  onModeChange?:(mode:'all'|'rent_short'|'rent_long'|'buy')=>void;
  externalDealIntent?: 'all' | 'rent_short' | 'rent_long' | 'buy' | null;
  onRetryCatalog?: () => void;
  /** Off-plan projects and developers live in "Покупка недвижимости": this opens that tab. */
  onOpenInvestments?: () => void;
}

function getClassLabel(
  cls: PropertyClass,
  lang: AppLang,
  taxonomies?: CanonicalTaxonomiesRegistry
): string {
  const custom = taxonomies?.propertyClasses?.find((c) => c.id === cls);
  if (custom) {
    return lang === 'ru' ? custom.labelRu : custom.labelEn;
  }
  const map: Record<string, { ru: string; en: string }> = {
    hotel: { ru: 'Отель', en: 'Hotel' },
    resort: { ru: 'Курорт', en: 'Resort' },
    condo: { ru: 'Кондоминиум', en: 'Condo' },
    villa: { ru: 'Вилла', en: 'Villa' },
    serviced_apartment: { ru: 'Апарт-отель', en: 'Serviced Suite' },
    townhouse: { ru: 'Таунхаус', en: 'Townhouse' },
    land: { ru: 'Участок', en: 'Land Plot' },
  };
  return map[cls]?.[lang] || cls;
}

function getOwnershipLabel(own: OwnershipType, t: (ru:string,en:string)=>string): string {
  const map: Record<OwnershipType, { ru: string; en: string }> = {
    freehold: { ru: 'Право собственности (Freehold)', en: 'Freehold' },
    leasehold: { ru: 'Долгосрочная аренда (Leasehold)', en: 'Leasehold' },
    mixed_quota: { ru: 'Freehold и Leasehold', en: 'Freehold & Leasehold' },
    hotel_managed: { ru: 'Под управлением отеля', en: 'Hotel-managed' },
  };
  return t(map[own].ru,map[own].en);
}

type CategoryTab =
  | 'all'
  | 'villa'
  | 'condo'
  | 'buy_new'
  | 'buy_resale'
  | 'land_townhouse'
  | (string & {});

const CATEGORY_TABS = ['all', 'villa', 'condo', 'buy_new', 'buy_resale', 'land_townhouse'] as const;
type SortOption = 'recommended' | 'price_asc' | 'price_desc';

type UnifiedCardItem =
  | {
      kind: 'complex';
      id: string;
      propertyCode: string;
      title: string;
      area: string;
      developerOrBrand?: string;
      address?: string;
      propertyClass: PropertyClass;
      dealModes: DealMode[];
      ownershipType: OwnershipType;
      completionQuarter?: string;
      minPricePerNight: number;
      minPricePerMonth: number;
      minSalePrice: number;
      rating: number;
      bedrooms: number;
      bathrooms: number;
      maxGuests: number;
      areaSqm: number;
      amenities: string[];
      highlights: string[];
      gallery: string[];
      instantBook: boolean;
      managedByTeam: boolean;
      description: string;
      ownerId: string;
      complex: PropertyComplex;
    }
  | {
      kind: 'stay';
      id: string;
      propertyCode: string;
      title: string;
      area: string;
      developerOrBrand?: string;
      address?: string;
      propertyClass: PropertyClass;
      dealModes: DealMode[];
      ownershipType: OwnershipType;
      minPricePerNight: number;
      minPricePerMonth: number;
      minSalePrice: number;
      rating: number;
      bedrooms: number;
      bathrooms: number;
      maxGuests: number;
      areaSqm: number;
      amenities: string[];
      highlights: string[];
      gallery: string[];
      instantBook: boolean;
      managedByTeam: boolean;
      description: string;
      ownerId: string;
      stay: StayListing;
    };

function addDaysIso(dateStr: string, days: number): string {
  const base = new Date(dateStr || Date.now());
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
  }
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().split('T')[0];
}

function initialDeal(
  mode: 'all' | 'rent_short' | 'rent_long' | 'buy',
  property: Pick<PropertyComplex, 'dealModes' | 'minPricePerNight'>
): 'rent_short' | 'rent_long' | 'buy' {
  if (mode === 'buy' && isForSale(property.dealModes)) return 'buy';
  const monthly = property.dealModes.includes('rent_long');
  if (mode === 'rent_long' && monthly) return 'rent_long';
  if (property.dealModes.includes('rent_short') && property.minPricePerNight > 0) return 'rent_short';
  return monthly ? 'rent_long' : 'buy';
}

function diffDays(startIso: string, endIso: string): number {
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 5;
  const raw = Math.round((e.getTime() - s.getTime()) / 86400000);
  // Preserve the actual guest range. Over-limit requests are blocked at checkout.
  return Math.max(1, raw);
}

const resortHome=referenceHomes.find(home=>home.id===resortId)!;

export default function RealEstateHub({
  complexes,
  sourceProjects = complexes,
  stays,
  bookings = [],
  reviews = [],
  destinationId,
  destinationName,
  propertyDistricts = [],
  isAuthenticated,
  isAdmin,
  canPublish = false,
  profile,
  savedIds = [],
  onToggleSave,
  onRequireAuth,
  onGoToMyHub,
  onBookComplexUnit,
  onSubmitComplexPurchase,
  onCreateComplex,
  onUpdateComplex,
  onBookStay,
  onCreateEnquiry,
  bookingLoading,
  hubView,
  onChangeHubView,
  activeProjectId,
  purchaseContext = false,
  onBuyerBack,
  onSelectProjectId,
  promotions = [],
  commissionsRegistry,
  taxonomies,
  externalSearch,
  onModeChange,
  externalDealIntent,
  onRetryCatalog,
  onOpenInvestments,
}: RealEstateHubProps) {
  const { lang, t } = useLanguage();
  const catalogState=React.useContext(CatalogState);
  const { currency, formatPrice, ratesPerUsd } = useCurrency();

  const [internalHubView, setInternalHubView] = useState<'listings' | 'projects' | 'featured'>('listings');
  const [internalProjectId, setInternalProjectId] = useState<string | null>(null);

  const currentHubView = hubView ?? internalHubView;
  const setCurrentHubView = (next: 'listings' | 'projects' | 'featured') => {
    setInternalHubView(next);
    onChangeHubView?.(next);
  };

  const currentProjectId = activeProjectId !== undefined ? activeProjectId : internalProjectId;
  const setCurrentProjectId = (next: string | null) => {
    setInternalProjectId(next);
    onSelectProjectId?.(next);
  };

  function backToCatalogue(){
    if(history.state?.fromCatalogue){history.back();return}
    if(purchaseContext && onBuyerBack){onBuyerBack();return}
    setCurrentProjectId(null);
    setCurrentHubView('projects');
    window.scrollTo(0,0);
  }
  const [profileChoice,setProfileChoice]=useState<{id:string;unitId:string}|null>(null)
  const openProjectProfile = (projectId: string) => {
    setProfileChoice(activeComplex?.id===projectId&&selectedUnit&&modalActionMode==='rent_short'?{id:projectId,unitId:selectedUnit.id}:null)
    setActiveComplex(null);
    setActiveStay(null);
    setCurrentHubView('projects');
    setCurrentProjectId(projectId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };


  const directory=useProjects(destinationId,complexes);
  const reference=useResidence(currentProjectId,destinationId);
  const projectKey=reference?.linked??currentProjectId;
  const selectedFullProject = useMemo(
    () =>
      currentProjectId
        ? complexes.find((c) => c.id === projectKey && c.destinationId===destinationId) || null
        : null,
    [complexes, currentProjectId,projectKey,destinationId]
  );

  const defaultCheckIn = useMemo(
    () => destinationDay(destinationId,new Date(Date.now()+7*86400000)),
    [destinationId]
  );
  const defaultCheckOut = useMemo(
    () => destinationDay(destinationId,new Date(Date.now()+12*86400000)),
    [destinationId]
  );

  const monthCheckOut = useMemo(() => addDaysIso(defaultCheckIn, 30), [defaultCheckIn]);

  const rails = usePaymentRails();
  // Airbnb top search & filters
  const [marketMode, setMarketMode] = useState<'all' | 'rent_short' | 'rent_long' | 'buy'>('all');
  const [verifiedResort,setVerifiedResort]=useState('');
  const [areas,setAreas]=useState<string[]>([]);
  const [classes,setClasses]=useState<string[]>([]);
  useEffect(()=>{setAreas([]);setClasses([])},[destinationId]);
  const [searchArea, setSearchArea] = useState('');
  const [checkInDate, setCheckInDate] = useState(defaultCheckIn);
  const [checkOutDate, setCheckOutDate] = useState(defaultCheckOut);
  const [guestsCount, setGuestsCount] = useState(2);
  // Untouched dates follow the section: a monthly home opens with a month, not with five nights.
  useEffect(()=>{
    if(checkInDate!==defaultCheckIn)return;
    if(marketMode==='rent_long'&&checkOutDate===defaultCheckOut)setCheckOutDate(monthCheckOut);
    else if(marketMode!=='rent_long'&&checkOutDate===monthCheckOut)setCheckOutDate(defaultCheckOut);
  },[marketMode,checkInDate,checkOutDate,defaultCheckIn,defaultCheckOut,monthCheckOut]);
  const [apt,setApt]=useState<string|null>(null)
  // Mount the enquiry form only after URL filters have hydrated the stay.
  useEffect(()=>setApt(new URLSearchParams(location.search).get('apt')),[])
  const stock=useStock()
  const managed=configuredHomes(stock)
  const activeApt=destinationId==='phuket'?managed.find(u=>u.id===apt):undefined
  const latestTrip=React.useRef({from:checkInDate,until:checkOutDate,guests:guestsCount})
  latestTrip.current={from:checkInDate,until:checkOutDate,guests:guestsCount}
  useEffect(()=>{
    const restore=()=>{
      setApt(new URLSearchParams(location.search).get('apt'))
      if(history.state?.aptScroll!=null){
        const trip=latestTrip.current
        requestAnimationFrame(()=>{
          setCheckInDate(trip.from);setCheckOutDate(trip.until);setGuestsCount(trip.guests)
          setDurationCount(diffDays(trip.from,trip.until))
          window.scrollTo(0,history.state?.aptScroll??0)
        })
      }
    }
    window.addEventListener('popstate',restore)
    window.addEventListener('apartmentchange',restore)
    return ()=>{window.removeEventListener('popstate',restore);window.removeEventListener('apartmentchange',restore)}
  },[])
  const [editingStay, setEditingStay] = useState(false);
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all');
  const [mapVisible,setMapVisible] = useState<boolean|null>(null);
  const [allHomes,setAllHomes] = useState(false);
  const [wide,setWide] = useState(false);
  useEffect(()=>{
    const screen=window.matchMedia('(min-width:1024px)');
    const resize=()=>setWide(screen.matches);
    resize();
    screen.addEventListener('change',resize);
    return ()=>screen.removeEventListener('change',resize);
  },[]);
  const [pin,setPin] = useState<string|null>(null);
  const [wanted,setWanted] = useState<string[]>([]);
  const [party,setParty] = useState(emptyParty);
  const [savedOnly,setSavedOnly] = useState(false);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [minBedrooms, setMinBedrooms] = useState(0);
  const [budgetInput, setBudgetInput] = useState('');
  const [minBudgetInput, setMinBudgetInput] = useState('');
  const minBudget = Number(minBudgetInput) / (ratesPerUsd[currency] || 1);
  const maxMonthlyBudget = Number(budgetInput) / (ratesPerUsd[currency] || 1);
  // Prices typed in one currency mean nothing in another. The first render keeps those from the link.
  const priceCurrency = React.useRef(currency);
  useEffect(() => {
    if (priceCurrency.current === currency) return;
    priceCurrency.current = currency;
    setBudgetInput('');
    setMinBudgetInput('');
  }, [currency]);
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'freehold' | 'leasehold'>('all');
  const [instantBookOnly, setInstantBookOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');
  useUrlFilters(
    {
      term:marketMode==='rent_short'?'nights':marketMode==='rent_long'?'months':'',arrival:checkInDate,departure:checkOutDate,stayGuests:apt?String(guestsCount):'',q: searchArea.trim(), type: categoryTab, beds: String(minBedrooms), own: ownershipFilter,
      stayAreas:areas.length?JSON.stringify(areas):'',stayTypes:classes.join(','),stayAmenities:wanted.join(','),priceFrom:minBudgetInput,priceTo:budgetInput, instant: instantBookOnly ? '1' : '', sort: sortBy, guests: String(guestsCount),
    },
    { q: '', type: 'all', beds: '0', own: 'all', instant: '', sort: 'recommended', guests: '2' },
    (get, initial) => {
      const start=get('arrival'),end=get('departure')
      if(start&&end&&/^\d{4}-\d{2}-\d{2}$/.test(start)&&/^\d{4}-\d{2}-\d{2}$/.test(end)&&start>=destinationDay(destinationId)&&diffDays(start,end)>0&&diffDays(start,end)<=180){
        setCheckInDate(start);setCheckOutDate(end);setDurationCount(diffDays(start,end))
      }
      // A shared link keeps the term, so its dates still price every card.
      const term=({nights:'rent_short',months:'rent_long'} as const)[get('term')||''];
      if(term)setMarketMode(term);
      if (get('q') !== null || !initial) setSearchArea((get('q') || '').slice(0, 80));
      setCategoryTab(oneOf(get('type'), CATEGORY_TABS, 'all'));
      setMinBedrooms(intIn(get('beds'), 0, 10, 0));
      setOwnershipFilter(oneOf(get('own'), ['all', 'freehold', 'leasehold'] as const, 'all'));
      setAreas(decodeDistricts(get('stayAreas')))
      setClasses([...new Set((get('stayTypes')||'').split(',').filter(c=>/^[a-z0-9_-]{1,48}$/.test(c)))])
      // Older links carry only pool=1.
      setWanted(get('stayAmenities')?readAmenities(get('stayAmenities')):get('pool')==='1'?['pool']:[]);
      if(initial){const price=(k:string)=>/^\d{1,9}$/.test(get(k)||'')?get(k)!:'';if(get('priceFrom'))setMinBudgetInput(price('priceFrom'));if(get('priceTo'))setBudgetInput(price('priceTo'))}
      setInstantBookOnly(get('instant') === '1');
      setSortBy(oneOf(get('sort'), ['recommended', 'price_asc', 'price_desc'] as const, 'recommended'));
      const party=(get('apt')?get('stayGuests'):null)??get('guests');
      if (party !== null || !initial) setGuestsCount(intIn(party, 1, 30, 2));
    }
  );

  // Carousel index per card
  const [slideByCard, setSlideByCard] = useState<Record<string, number>>({});

  // Detail modal state (Airbnb PDP)
  const [activeComplex, setActiveComplex] = useState<PropertyComplex | null>(null);
  const [activeStay, setActiveStay] = useState<StayListing | null>(null);
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const unitRequest=React.useRef(0);
  const [unitReadFailed,setUnitReadFailed]=useState(false);
  const [loadedUnits, setLoadedUnits] = useState<PropertyUnit[]>([]);
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [selectedUnitIdx, setSelectedUnitIdx] = useState(0);
  const [modalActionMode, setModalActionMode] = useState<'rent_short' | 'rent_long' | 'buy'>(
    'rent_short'
  );
  const [durationCount, setDurationCount] = useState(5);
  const [stayDurationMonths, setStayDurationMonths] = useState(3);
  const [actionNotes, setActionNotes] = useState('');
  const [checkoutPaymentMethod, setCheckoutPaymentMethod] = useState<PaymentMethodId>('card');
  const [checkoutPromoCode, setCheckoutPromoCode] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [receiptId,setReceiptId]=useState('')
  const [paySession,setPaySession]=useState('')
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [widgetIntent, setWidgetIntent] = useState<'book' | 'question'>('book');
  const [questionName, setQuestionName] = useState('');
  const [questionEmail, setQuestionEmail] = useState('');
  const [questionPhone, setQuestionPhone] = useState('');
  const [questionText, setQuestionText] = useState('');

  // Admin Property & Rate Studio modal state (Create + Edit)
  const [studioOpen, setStudioOpen] = useState(false);
  const [editingComplex, setEditingComplex] = useState<PropertyComplex | null>(null);

  useEffect(() => {
    if (!externalDealIntent) return;
    setMarketMode(externalDealIntent);
    setBudgetInput('');setOwnershipFilter('all');
  }, [externalDealIntent]);

  useEffect(() => {
    if (!externalSearch) return;
    setAreas(externalSearch.rental?.areas??[]);setClasses(externalSearch.rental?.classes??[]);setMinBedrooms(externalSearch.rental?.bedrooms??0);setCategoryTab('all');setSearchArea(externalSearch.query);
    const cap=externalSearch.rentalMode==='rent_long' ? externalSearch.monthlyUsd : undefined;
    setBudgetInput(cap && cap>0 && Number.isFinite(cap) ? String(Math.ceil(cap * (ratesPerUsd[currency] || 1))) : '');
    setOwnershipFilter('all');
    if(externalSearch.checkInDate>=destinationDay(destinationId)&&externalSearch.checkOutDate>externalSearch.checkInDate){
    setCheckInDate(externalSearch.checkInDate);
    setCheckOutDate(externalSearch.checkOutDate);
    setDurationCount(diffDays(externalSearch.checkInDate, externalSearch.checkOutDate));
    }
    setGuestsCount(externalSearch.guests);
    setMarketMode(externalSearch.marketMode === 'rent' ? (externalSearch.rentalMode ?? 'rent_short') : externalSearch.marketMode);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        document
          .getElementById('real-estate-results')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }, [externalSearch]);

  function listingPhotos(c: PropertyComplex){
    return Array.from(new Set([...(c.galleryImages??[]),c.image].filter(url=>typeof url==='string' && /^(https:\/\/|\/(?!\/)|data:image\/)/i.test(url))));
  }
  const unifiedItems = useMemo<UnifiedCardItem[]>(() => {
    // Unified single real estate data model: every rental & sale listing lives in `properties` (PropertyComplex) with a unique Property ID
    return complexes
      .filter((c) => c.destinationId === destinationId)
      .map((c) => {
        const defaultBeds = c.bedrooms ?? c.unitSummaries?.[0]?.bedrooms ?? 0;
        const defaultSqm = c.areaSqm ?? c.unitSummaries?.[0]?.areaSqm ?? 0;
        return {
          kind: 'complex',
          id: c.id,
          propertyCode: getPropertyDisplayCode(c),
          title: c.title,
          area: c.area,
          developerOrBrand: c.developerOrBrand,
          address: c.address,
          propertyClass: c.propertyClass,
          dealModes: c.dealModes,
          ownershipType: c.ownershipType,
          completionQuarter: c.completionQuarter,
          minPricePerNight: c.dealModes.includes('rent_short')&&Number.isFinite(c.minPricePerNight) && c.minPricePerNight>0?c.minPricePerNight:0,
          minPricePerMonth: c.dealModes.includes('rent_long')&&Number.isFinite(c.minPricePerMonth) && c.minPricePerMonth>0?c.minPricePerMonth:0,
          minSalePrice: isForSale(c.dealModes)&&Number.isFinite(c.minSalePrice) && c.minSalePrice>0?c.minSalePrice:0,
          rating: c.rating || 0,
          bedrooms: defaultBeds,
          bathrooms: c.bathrooms ?? 0,
          maxGuests: c.maxGuests ?? 0,
          areaSqm: defaultSqm,
          amenities: c.amenities || [],
          highlights:
            c.highlights && c.highlights.length > 0
              ? c.highlights
              : (c.amenities || []).slice(0, 2),
          gallery: listingPhotos(c),
          instantBook: c.rateCard?.instantBook ?? false,
          managedByTeam: c.managedByTeam,
          description: c.description,
          ownerId: c.ownerId,
          complex: c,
        };
      });
  }, [complexes, destinationId]);

  const neighborhoodSuggestions = useMemo(() => {
    const counts = new Map<string, number>();
    unifiedItems.forEach((item) => {
      if (item.area) counts.set(item.area, (counts.get(item.area) || 0) + 1);
    });
    return Array.from(counts.keys());
  }, [unifiedItems]);



  const stayMatches=useMemo(()=>{
    const matches=new Map<string,NonNullable<ReturnType<typeof shortStayMatch>>>();
    if(marketMode==='rent_short')for(const item of unifiedItems){
      if(item.kind!=='complex')continue;
      const match=shortStayMatch(item.complex,checkInDate,checkOutDate,guestsCount,minBedrooms,wanted,bookings);
      if(match)matches.set(item.id,match);
    }
    return matches;
  },[marketMode,unifiedItems,checkInDate,checkOutDate,guestsCount,minBedrooms,wanted,bookings]);
  const amenityTags=(item:UnifiedCardItem)=>[...item.amenities,...(item.kind==='complex'?[...(item.complex.projectDetails?.guestAmenities??[]),
    ...(item.complex.unitSummaries??[]).flatMap(u=>[...(u.unitAmenities??[]),u.viewType??''])]:[])];
  // Offer only amenities that some home really has, plus those already chosen.
  const amenityChoices=STAY_AMENITIES.filter(a=>wanted.includes(a.id)||unifiedItems.some(item=>hasAmenity(amenityTags(item),a.id)))
    .map(a=>[a.id,t(a.ru,a.en)] as [string,string]);
  const filteredItems = useMemo(() => {
    const list = unifiedItems.filter((item) => {
      if(!inDistricts(item.area,areas))return false;
      if(classes.length&&!matchesStayType(classes,item.propertyClass,item.id))return false;
      if (searchArea.trim()) {
        const hay = `${item.propertyCode} ${item.id} ${item.title} ${item.area} ${item.developerOrBrand || ''} ${item.address || ''} ${item.propertyClass} ${item.ownershipType} ${item.description} ${item.amenities.join(' ')}`;
        if (!matchesBilingualQuery(hay, searchArea)) return false;
      }

      if (marketMode === 'all' && !item.dealModes.some(m=>m==='rent_short'||m==='rent_long')) return false;
      if (marketMode === 'rent_short') {
        const requestOnlyFallback = item.kind === 'complex' && !item.instantBook &&
          item.dealModes.includes('rent_short') &&
          (item.complex.unitSummaries?.some(u => u.availableCount > 0) ?? true);
        if (!stayMatches.has(item.id) && !requestOnlyFallback) return false;
      } else if (marketMode === 'rent_long') {
        if (!item.dealModes.includes('rent_long') || item.minPricePerMonth <= 0) return false;
      } else if (marketMode === 'buy') {
        // Ready homes only. Off-plan projects are sold from "Покупка недвижимости" (audit U2).
        const readyHome = item.dealModes.includes('buy_resale');
        if (!isForSale(item.dealModes) || !readyHome) return false;
      }

      if (categoryTab === 'villa') {
        if (item.propertyClass !== 'villa') return false;
      } else if (categoryTab === 'condo' || categoryTab === 'serviced_apartment') {
        if (item.propertyClass !== 'condo' && item.propertyClass !== 'serviced_apartment') {
          return false;
        }
      } else if (categoryTab === 'buy_new') {
        if (!item.dealModes.includes('buy_new')) return false;
      } else if (categoryTab === 'buy_resale') {
        if (!item.dealModes.includes('buy_resale')) return false;
      } else if (categoryTab === 'land_townhouse') {
        if (item.propertyClass !== 'land' && item.propertyClass !== 'townhouse') return false;
      } else if (categoryTab !== 'all') {
        if (item.propertyClass !== categoryTab) return false;
      }

      if(marketMode==='rent_short'){
        const match=stayMatches.get(item.id)!;
        if(maxMonthlyBudget>0&&match.totalUsd>maxMonthlyBudget*match.nights)return false;
        if(minBudget>0&&match.totalUsd<minBudget*match.nights)return false;
      }else{
        if(!hasAmenities(amenityTags(item),wanted))return false;
        if(minBudget>0&&marketMode!=='buy'&&!(item.minPricePerMonth>=minBudget))return false;
        if(marketMode!=='buy'&&guestsCount>1&&(item.maxGuests>0||guestsCount>2)&&item.maxGuests<guestsCount)return false;
        if(minBedrooms>0&&item.bedrooms<minBedrooms)return false;
        if(maxMonthlyBudget>0&&marketMode!=='buy'&&!(item.minPricePerMonth>0&&item.minPricePerMonth<=maxMonthlyBudget))return false;
      }
      if (ownershipFilter === 'freehold') {
        if (item.ownershipType !== 'freehold' && item.ownershipType !== 'mixed_quota') {
          return false;
        }
      } else if (ownershipFilter === 'leasehold') {
        if (item.ownershipType !== 'leasehold' && item.ownershipType !== 'mixed_quota') {
          return false;
        }
      }
      if (marketMode!=='buy' && instantBookOnly && !item.instantBook) return false;

      return true;
    });

    if (sortBy === 'recommended') {
      return [...list].sort((a, b) => {
        const promoA = getBestPromoForTarget(promotions, a.id, destinationId);
        const promoB = getBestPromoForTarget(promotions, b.id, destinationId);
        const weightA =
          (promoA ? 1000 + promoA.priority : 0) +
          (a.kind === 'complex' ? a.complex.featuredPriority || 0 : 0);
        const weightB =
          (promoB ? 1000 + promoB.priority : 0) +
          (b.kind === 'complex' ? b.complex.featuredPriority || 0 : 0);
        return weightB - weightA;
      });
    }

    const getComparablePrice = (item: UnifiedCardItem) => {
      if (marketMode === 'rent_short') return stayMatches.get(item.id)?.totalUsd??0;
      if (marketMode === 'rent_long') return item.minPricePerMonth;
      if (marketMode === 'buy' || categoryTab === 'buy_new' || categoryTab === 'buy_resale') {
        return item.minSalePrice;
      }
      if (item.minPricePerNight > 0) return item.minPricePerNight;
      return item.minPricePerMonth / 30;
    };

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc' || sortBy === 'price_desc') {
        const left = getComparablePrice(a);
        const right = getComparablePrice(b);
        const validLeft = Number.isFinite(left) && left > 0;
        const validRight = Number.isFinite(right) && right > 0;
        if (!validLeft || !validRight) return Number(validRight) - Number(validLeft);
        return sortBy === 'price_asc' ? left - right : right - left;
      }
      return 0;
    });
  }, [
    unifiedItems,
    stayMatches,
    wanted,minBudget,
    searchArea,areas,classes,
    marketMode,
    categoryTab,
    guestsCount,
    minBedrooms,
    maxMonthlyBudget,
    ownershipFilter,
    instantBookOnly,
    sortBy,
    promotions,
    destinationId,
  ]);

  const mappedComplexes = useMemo(()=>filteredItems.flatMap(item=>{
    if(item.kind!=='complex')return [];
    const point=item.complex.coordinates;
    return validPoint(point)
      ? [item.complex] : [];
  }),[filteredItems]);

  function useNightlyDates() {
    if(marketMode==='rent_short')return;
    setMarketMode('rent_short');
    onModeChange?.('rent_short');
    setBudgetInput('');
    setOwnershipFilter('all');
  }
  const handleCheckInChange = (nextIn: string) => {
    setCheckInDate(nextIn);
    const currentNights = diffDays(nextIn, checkOutDate);
    if (checkOutDate <= nextIn || currentNights>180) {
      const autoOut = addDaysIso(nextIn, 5);
      setCheckOutDate(autoOut);
      if (modalActionMode === 'rent_short') setDurationCount(5);
    } else if (modalActionMode === 'rent_short') {
      setDurationCount(currentNights);
    }
  };

  const listingLink=React.useRef(new URLSearchParams(location.search).get('stayId'));
  const [shareFallback,setShareFallback]=useState('');
  const openComplexPdp = async (complex: PropertyComplex) => {
    const nextSearch = staySearchParams(location.search, checkInDate, checkOutDate, guestsCount);
    history.replaceState(history.state, '', `${location.pathname}?${nextSearch}`);
    setShareFallback('');
    setActiveStay(null);
    const request=++unitRequest.current;
    setLoadedUnits([]);
    setUnitReadFailed(false);
    setActiveComplex(complex);
    setActiveHeroIdx(0);
    setSelectedUnitIdx(0);
    setReceiptId('');setActionSuccess(null);
    setActionError(null);
    setActionNotes('');
    setWidgetIntent('book');
    setQuestionName(profile?.name || '');
    setQuestionEmail(profile?.email || '');
    setQuestionPhone(profile?.phone || '');
    setQuestionText('');

    const deal = stayMatches.has(complex.id)?'rent_short':initialDeal(marketMode, complex);
    setModalActionMode(deal);
    // Let the guest explicitly accept a longer stay via the minimum-night prompt.
    setDurationCount(deal === 'rent_long' ? 3 : diffDays(checkInDate, checkOutDate));

    await refreshUnits(complex,request,deal);
  };
  const refreshUnits=async(complex:PropertyComplex,request:number,deal:typeof modalActionMode,keep?:string)=>{
    setLoadingUnits(true);
    setActionError(null);
    try {
      const units = await fetchPropertyUnits(complex.id);
      if(request===unitRequest.current){
        const matchedId=keep||stayMatches.get(complex.id)?.unitId;
        const available=units.filter(u=>u.propertyId===complex.id&&u.availabilityStatus==='available'&&u.availableCount>0);
        const idx=available.findIndex(u=>u.id===matchedId&&supports(u,deal));
        const alternatives=available.filter(u=>supports(u,deal)).sort((a,b)=>unitPrice(a,deal)-unitPrice(b,deal))
        setSelectedUnitIdx(idx>=0?idx:Math.max(0,available.indexOf(alternatives[0])));
        if(matchedId&&idx<0)setActionError(t('Выбранный вариант больше не доступен. Проверьте другие варианты и цену.','The selected unit is no longer available. Check alternatives and prices.'));
        setLoadedUnits(units);
        setUnitReadFailed(!units.length&&!!complex.unitSummaries?.length);
      }
    } catch {
      if(request===unitRequest.current)setUnitReadFailed(true);
    } finally {
      if(request===unitRequest.current)setLoadingUnits(false);
    }
  };

  useEffect(()=>{
    if(!listingLink.current||catalogState!=='ready'||currentHubView!=='listings')return;
    const target=complexes.find(c=>c.id===listingLink.current&&c.destinationId===destinationId&&c.dealModes.some(m=>m==='rent_short'||m==='rent_long'));
    if(target){listingLink.current=null;void openComplexPdp(target)}
  },[complexes,catalogState,currentHubView,destinationId])
  // An open stay gets its own history entry, so the phone's Back closes it and lands on the same
  // place in the list instead of leaving the marketplace.
  const pdpKey=activeComplex?.id??activeStay?.id??null
  const pdpEntry=React.useRef(false)
  useEffect(()=>{
    if(!pdpKey){
      if(pdpEntry.current&&history.state?.pdp){
        // Closed from the sheet itself: leave the list's address in place of the stay's.
        const next=new URL(location.href);next.searchParams.delete('stayId')
        history.replaceState({...history.state,pdp:undefined,returnY:window.scrollY},'',next)
      }
      pdpEntry.current=false
      return
    }
    const url=new URL(location.href)
    if(activeComplex?.id===pdpKey)url.searchParams.set('stayId',pdpKey);else url.searchParams.delete('stayId')
    if(!pdpEntry.current&&!history.state?.pdp){
      history.replaceState({...history.state,returnY:window.scrollY},'')
      history.pushState({...history.state,pdp:pdpKey,returnY:undefined},'',url)
    }else history.replaceState({...history.state,pdp:pdpKey},'',url)
    pdpEntry.current=true
    const onPop=()=>{if(!history.state?.pdp){pdpEntry.current=false;setActiveComplex(null);setActiveStay(null)}}
    window.addEventListener('popstate',onPop)
    return ()=>window.removeEventListener('popstate',onPop)
  },[pdpKey])
  type Rates=Pick<PropertyUnit,'pricePerNight'|'pricePerMonth'|'salePrice'>
  function unitPrice(u:Rates,mode:typeof modalActionMode){
    return mode==='buy'?u.salePrice:mode==='rent_long'?u.pricePerMonth:u.pricePerNight
  }
  function supports(u:Rates,mode:typeof modalActionMode){return unitPrice(u,mode)>0}
  const openStayPdp = (stay: StayListing) => {
    const nextSearch = staySearchParams(location.search, checkInDate, checkOutDate, guestsCount);
    history.replaceState(history.state, '', `${location.pathname}?${nextSearch}`);
    setActiveComplex(null);
    setActiveStay(stay);
    setActiveHeroIdx(0);
    setReceiptId('');setActionSuccess(null);
    setActionError(null);
    setActionNotes('');
    setStayDurationMonths(3);
    const searchNights = diffDays(checkInDate, checkOutDate);
    setModalActionMode(marketMode === 'rent_long' && stay.pricePerMonth > 0 ? 'rent_long' : stay.pricePerNight > 0 ? 'rent_short' : 'rent_long');
    setDurationCount(searchNights);
  };

  const unitOptions = activeComplex
    ? loadedUnits.length > 0
      ? loadedUnits.filter(u=>u.propertyId===activeComplex.id && u.availabilityStatus==='available' && u.availableCount>0)
      : (activeComplex.unitSummaries??[]).filter(u=>u.availableCount>0).map((u) => ({
          ...u, id: u.unitId,
          propertyId: activeComplex.id,
          ownerId: activeComplex.ownerId,
          name: u.name,
          bedrooms: u.bedrooms,
          bathrooms: u.bathrooms??0,
          areaSqm: u.areaSqm,
          viewType: u.viewType || '',
          pricePerNight: u.pricePerNight,
          pricePerMonth: u.pricePerMonth,
          salePrice: u.salePrice,
          availableCount: u.availableCount,
          availabilityStatus: 'available' as const,
        }))
    : [];

  function switchOffer(mode:typeof modalActionMode){
    if(unitOptions.length&&!supports(unitOptions[selectedUnitIdx]||unitOptions[0],mode)){
      const next=unitOptions.findIndex(u=>supports(u,mode))
      if(next<0)return
      setSelectedUnitIdx(next)
      setActionError(t('Для выбранной сделки доступен другой вариант. Проверьте характеристики.','A different unit is offered. Check its details.'))
    }else setActionError(null)
    setModalActionMode(mode)
  }
  const selectedUnit = unitOptions[selectedUnitIdx] || {
    id: 'default',
    name: activeComplex?.title || (lang === 'ru' ? 'Основной вариант' : 'Primary Residence'),
    bedrooms: activeComplex?.bedrooms ?? 0,
    bathrooms: activeComplex?.bathrooms ?? 0,
    areaSqm: activeComplex?.areaSqm ?? 0,
    viewType: '',
    pricePerNight: activeComplex?.minPricePerNight || 0,
    pricePerMonth: activeComplex?.minPricePerMonth || 0,
    salePrice: activeComplex?.minSalePrice || 0,
    availableCount: 1,
  };

  // The default unit already carries the project's minimums. Never substitute
  // another unit's minimum when the selected unit has an unavailable rate.
  const saleUsd = listedUsd(selectedUnit.salePrice);
  const monthlyUsd = listedUsd(activeComplex ? selectedUnit.pricePerMonth : activeStay?.pricePerMonth);
  const nightlyUsd = listedUsd(activeComplex ? selectedUnit.pricePerNight : activeStay?.pricePerNight);
  const noUnits = !!activeComplex && loadedUnits.length>0 && !unitOptions.length;
  const hasQuote = !loadingUnits && !noUnits && !(activeComplex && unitReadFailed) && (modalActionMode === 'buy' ? saleUsd : modalActionMode === 'rent_long' ? monthlyUsd : nightlyUsd) > 0;
  const missingQuote = loadingUnits?t('Проверяем наличие…','Checking availability…'):
    noUnits?t('Свободных вариантов сейчас нет.','No available units.'):
    activeComplex && unitReadFailed?t('Не удалось проверить наличие.','Could not verify availability.'):t('Чтобы узнать цену, свяжитесь со специалистом.', 'No price listed. Ask the manager for a quote.');

  // Canonical Airbnb pricing & live availability quote (synced with platform calendar + bookings)
  /** A room is priced for the chosen dates, not at its ordinary rate. */
  const optionPrice = (u: { id: string; name: string; pricePerNight: number; availableCount?: number }) => {
    const q = calculateAirbnbStayQuote({ checkInDate, nights: durationCount, guestsCount, baseNightlyRate: listedUsd(u.pricePerNight),
      rateCard: activeComplex?.rateCard, unitId: u.id, unitName: u.name, unitInventoryCount: u.availableCount, bookings, propertyId: activeComplex?.id });
    const show = (usd: number, thb?: number) => currency === 'THB' && thb != null ? formatThb(thb) : formatPrice(usd);
    return <>{show(q.totalUsd, q.totalThb)} <span className="font-normal text-muted">{t('за', 'for')} {durationCount} {t('ноч.', durationCount === 1 ? 'night' : 'nights')}</span></>;
  };
  const canonicalQuote = useMemo(() => {
    return calculateAirbnbStayQuote({
      checkInDate,
      nights: modalActionMode === 'rent_short' ? durationCount : 30,
      guestsCount,
      baseNightlyRate: nightlyUsd,
      rateCard: activeComplex?.rateCard,
      destinationId:activeComplex?.destinationId??activeStay?.destinationId,
      unitId: selectedUnit.id !== 'default' ? selectedUnit.id : undefined,
      propertyId: activeComplex?.id || activeStay?.id,
      unitName: selectedUnit.name,
      bookings,
      unitInventoryCount: selectedUnit.availableCount ?? 1,
    });
  }, [activeComplex, activeStay, selectedUnit, nightlyUsd, checkInDate, durationCount, guestsCount, modalActionMode, bookings]);

  const effectiveNightlyRate = canonicalQuote.avgNightlyUsd;
  const monthlyRange = modalActionMode === 'rent_long' && activeComplex
    ? stayRange(checkInDate, durationCount, 'months') : null;
  const minNightsRequired = modalActionMode === 'rent_short'
    ? Math.max(canonicalQuote.minNightsRequired,activeComplex?minAllowedStayDays(activeComplex.legal):1,
        'minRentStayDays' in selectedUnit?Number(selectedUnit.minRentStayDays)||1:1) : minAllowedStayDays(activeComplex?.legal);
  const belowMinNights =
    (modalActionMode === 'rent_short' && durationCount<minNightsRequired) ||
    (modalActionMode === 'rent_long' && Boolean(activeComplex) && (!monthlyRange || monthlyRange.days < minNightsRequired));
  const aboveMaxNights =
    modalActionMode === 'rent_short' && (canonicalQuote.aboveMaxNights||durationCount>180);
  const violatesAdvanceNotice =
    (modalActionMode === 'rent_short'||(modalActionMode==='rent_long'&&!!activeComplex)) && canonicalQuote.violatesAdvanceNotice;
  const inventory=useRentalInventory(!loadingUnits&&modalActionMode!=='buy'?activeComplex?.id:undefined,selectedUnit.id==='default'?selectedUnit.name:selectedUnit.id,selectedUnit.availableCount);
  const issue=activeComplex&&modalActionMode!=='buy' ?
    loadingUnits||!inventory?'loading':unitReadFailed||inventory.error?'read':rentalProblem(checkInDate,durationCount,modalActionMode==='rent_long'?'months':'days',
      selectedUnit.id==='default'?undefined:selectedUnit.id,selectedUnit,activeComplex.rateCard,inventory?.locked):null;
  const issueText=issue==='loading'?t('Проверяем варианты…','Checking units…'):
    issue==='read'?t('Не удалось проверить наличие. Даты сохранены.','Availability check failed. Your dates are saved.'):
    issue==='minimum'?t('Выберите более долгий срок аренды.','Increase duration to the minimum lease.'):
    issue==='interval'?t('Проверьте срок аренды.','Choose a valid duration.'):
    issue==='early'?t('Выберите более позднюю дату заезда.','Select a later arrival.'):
    t('Этот вариант недоступен. Измените даты или выберите другое жильё.','Unavailable. Change dates or choose another unit.');
  const hasUnavailableDates =
    modalActionMode === 'rent_short' && canonicalQuote.unavailableDates.length > 0;

  const cleaningFee = modalActionMode === 'rent_short' ? canonicalQuote.cleaningFee : 0;
  const nightlySubtotal = canonicalQuote.subtotalUsd;
  const appliedDiscountPct = canonicalQuote.losDiscountPct;
  const discountDollars = canonicalQuote.losDiscountUsd;
  const nightlyFinalTotal = canonicalQuote.totalUsd;

  const statedGuests =
    ('maxGuests' in selectedUnit && typeof selectedUnit.maxGuests === 'number'
      ? selectedUnit.maxGuests
      : undefined) ??
    activeComplex?.maxGuests;
  const maxAllowedGuests = statedGuests ?? 16;
  const exceedsGuests = modalActionMode !== 'buy' && guestsCount > maxAllowedGuests;

  const handleConfirmComplexBooking = async () => {
    if (!activeComplex) return;
    if(issue){setActionError(issueText);return}
    if(exceedsGuests){setActionError(t('Максимальное число гостей','Maximum guests')+' · '+maxAllowedGuests);return}
    setActionError(null);
    if (!hasQuote) {
      if (onCreateEnquiry) await handleSubmitAvailabilityRequest();
      else setActionError(missingQuote);
      return;
    }
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (hasUnavailableDates) {
      setActionError(
        t(
          `Часть дат уже занята (${canonicalQuote.unavailableDates.slice(0, 3).join(', ')}). Выберите свободные дни в календаре.`,
          `Selected dates overlap booked or blocked dates (${canonicalQuote.unavailableDates.slice(0, 3).join(', ')}). Please pick available dates in the calendar.`
        )
      );
      return;
    }
    if (belowMinNights) {
      setActionError(
        t(
          `Минимальный срок проживания — ${minNightsRequired} ноч.`,
          `Minimum stay for this property is ${minNightsRequired} nights.`
        )
      );
      return;
    }
    if (aboveMaxNights) {
      setActionError(
        t(
          `Максимальный срок посуточной аренды — ${canonicalQuote.maxNightsAllowed} ноч.`,
          `Maximum short-stay length is ${canonicalQuote.maxNightsAllowed} nights.`
        )
      );
      return;
    }
    if (violatesAdvanceNotice) {
      setActionError(
        t(
          !canonicalQuote.advanceNoticeDays ? 'Приём заявок на выбранную дату завершён.' : `До заезда должно оставаться не менее ${canonicalQuote.advanceNoticeDays} дн.`,
          !canonicalQuote.advanceNoticeDays ? 'Booking is closed for this date.' : `This host requires at least ${canonicalQuote.advanceNoticeDays} day(s) advance notice.`
        )
      );
      return;
    }

    setActionLoading(true);
    try {
      if (modalActionMode === 'buy') {
        const unitId = selectedUnit.id === 'default' ? undefined : selectedUnit.id;
        const buyMode = selectedSaleMode(activeComplex,unitId,directory.find(item=>item.key===activeComplex.id)?.setting);
        if(!buyMode){
          setActionError(t('Уточните тип сделки по выбранному объекту у консультанта.','Ask the advisor to verify the sale type for this unit.'));
          return;
        }
        await onSubmitComplexPurchase({
          complex: activeComplex,
          unitName: selectedUnit.name,
          salePrice: saleUsd,
          unitId,
          source: loadedUnits.length ? 'project_page' : 'project_summary',
          phaseId: loadedUnits.find(u=>u.id===unitId)?.phaseId,
          buildingId: loadedUnits.find(u=>u.id===unitId)?.buildingId,
          dealMode: buyMode,
          notes: actionNotes,
        });
        setActionSuccess(
          t(
            'Заявка на просмотр отправлена. Следить за её статусом можно в личном кабинете.',
            'Your private viewing and acquisition inquiry has been sent to our on-island advisor. Track it anytime in My Hub.'
          )
        );
      } else {
        const isShort = modalActionMode === 'rent_short';
        const activePromo = getBestPromoForTarget(promotions, activeComplex.id, destinationId);
        const grossAmount = isShort
          ? nightlyFinalTotal
          : monthlyUsd * durationCount;
        const autoPromoPct = activePromo?.discountPct || 0;
        const manualPromoPct = resolvePromoDiscountPct(checkoutPromoCode, promotions);
        const bestDiscountPct = Math.max(autoPromoPct, manualPromoPct);
        const effectivePromoCode =
          manualPromoPct >= autoPromoPct && checkoutPromoCode.trim()
            ? checkoutPromoCode.trim().toUpperCase()
            : activePromo?.promoCode;

        const payment = await verifyAndConfirmPayment({
          grossAmountUsd: grossAmount,
          paymentMethod: checkoutPaymentMethod,
          itemTitle: `${activeComplex.title} — ${selectedUnit.name}`,
          promoCode: effectivePromoCode,
          promoDiscountPct: bestDiscountPct,
          customerEmail: profile?.email,
          referenceType: isShort ? 'booking_short_stay' : 'booking_long_lease',
        });

        const promoDiscountAmount = payment.discountUsd || 0;
        const netTotal = payment.netAmountUsd;
        const effectiveRatePerUnit = isShort
          ? Math.max(1, Math.round(netTotal / durationCount))
          : monthlyUsd;
        const calOwnership = getEffectiveCalendarOwnership(activeComplex);
        const slaHours =
          activeComplex.partnerConfirmationSlaHours ??
          commissionsRegistry?.defaultPartnerSlaHours ??
          4;

        const unpaid = payment.invoiceStatus === 'unpaid';
        if (unpaid) showInstructionsInline(payment.paymentReference);
        await onBookComplexUnit({
          guestsCount,
          complex: activeComplex,
          unitName: selectedUnit.name,
          unitId:selectedUnit.id==='default'?undefined:selectedUnit.id,
          durationCount,
          durationUnit: isShort ? 'days' : 'months',
          unitRate: effectiveRatePerUnit,
          quotedThb:isShort?canonicalQuote.totalThb:undefined,
          ...(isShort || promoDiscountAmount > 0 ? { totalAmountOverride: grossAmount } : {}),
          checkInDate,
          notes: [actionNotes.trim(), partyNote(party, guestsCount, t)].filter(Boolean).join(' · '),
          ...(activePromo ? { promoId: activePromo.id } : {}),
          ...(promoDiscountAmount > 0 ? { promoDiscountAmount } : {}),
          ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.paymentReference,
          receiptNumber: payment.receiptNumber,
        });
        setPaySession(unpaid ? payment.paymentReference : '');
        setActionSuccess(
          unpaid
            ? t(
                'Даты держим для вас. Подтвердим бронь, когда получим оплату. Счёт останется в разделе «Мои бронирования».',
                'Your dates are held. We confirm the booking once the payment arrives. The invoice stays under My bookings.'
              )
            : calOwnership === 'platform_owned'
              ? t(
                  `Бронь подтверждена. Номер квитанции — ${payment.receiptNumber}. Подробности смотрите в личном кабинете.`,
                  `Instant booking confirmed! Receipt ${payment.receiptNumber}, check-in details, and TM30 tracking are ready in My Hub.`
                )
              : t(
                  `Оплата получена. Номер квитанции — ${payment.receiptNumber}. Владелец должен подтвердить даты в течение ${slaHours} ч. Если подтверждение не придёт, свяжитесь с нами.`,
                  `Payment received (${payment.receiptNumber}). The owner has ${slaHours}h to confirm the dates. Contact us if you do not receive confirmation.`
                )
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : t('Не удалось отправить заявку. Проверьте соединение и попробуйте снова.', 'Could not submit request. Please check your connection and try again.');
      setActionError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const canAsk = React.useContext(GuestRequests) || isAuthenticated;
  const handleSubmitAvailabilityRequest = async () => {
    if (!activeComplex || !onCreateEnquiry) return;
    setActionError(null);
    if (!canAsk) {
      onRequireAuth();
      return;
    }
    setActionLoading(true);
    try {
      const code = getPropertyDisplayCode(activeComplex);
      await onCreateEnquiry({
        onCreated: setReceiptId,
        enquiryType: 'booking_inquiry',
        subjectTitle: `[${code}] ${activeComplex.title}`,
        propertyId: activeComplex.id,
        propertyCode: code,
        unitName: selectedUnit.name,
        partnerId: activeComplex.partnerId,
        clientName: profile?.name || 'Guest',
        clientEmail: profile?.email || '',
        clientPhone: profile?.phone || '',
        checkInDate,
        checkOutDate,
        guests: guestsCount,
        message: t(
          'Пожалуйста, подтвердите доступность и условия выбранного варианта проживания.',
          'Please confirm availability and terms for this accommodation option.'
        ) + (actionNotes.trim() ? ` ${actionNotes.trim()}` : ''),
      });
      setActionSuccess(t(
        'Запрос отправлен. Команда myUNO проверит даты и условия и свяжется с вами.',
        'Request sent. The myUNO team will verify dates and terms and get back to you.'
      ));
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : t('Не удалось отправить запрос. Попробуйте снова.', 'Could not send the request. Please try again.'));
    } finally {
      setActionLoading(false);
    }
  };
  const handleSubmitPropertyQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeComplex) return;
    setActionError(null);
    if (questionText.trim().length<2) {
      setActionError(
        t('Напишите, что вы хотите узнать об объекте.', 'Please enter your question about this property.')
      );
      return;
    }
    if (!canAsk) {
      onRequireAuth();
      return;
    }
    if (!onCreateEnquiry) return;
    setActionLoading(true);
    try {
      const code = getPropertyDisplayCode(activeComplex);
      await onCreateEnquiry({
        onCreated:setReceiptId,
        enquiryType: modalActionMode==='buy' ? 'purchase_inquiry' : 'property_question',
        subjectTitle: `[${code}] ${activeComplex.title}`,
        propertyId: activeComplex.id,
        propertyCode: code,
        unitName: selectedUnit.name,
        // myUNO handles the guest thread. The supplier remains linked for fulfilment.
        partnerId: activeComplex.partnerId,
        clientName: questionName.trim() || profile?.name || 'Guest',
        clientEmail: questionEmail.trim() || profile?.email || '',
        clientPhone: questionPhone.trim() || profile?.phone || '',
        checkInDate,
        checkOutDate,
        guests: guestsCount,
        message: questionText.trim(),
      });
      setActionSuccess(
        !isAuthenticated ? t('Вопрос отправлен. Ответим по указанному контакту.','Question sent. We will reply to the contact you gave.') : t(
          `Вопрос об объекте ${code} отправлен. Ответ можно посмотреть в личном кабинете. Также можно написать нам в WhatsApp по номеру ${ADMIN_WHATSAPP_DISPLAY}.`,
          `Your question about ${code} has been sent to myUNO. Track replies in My Hub or message us directly on WhatsApp ${ADMIN_WHATSAPP_DISPLAY}.`
        )
      );
      setQuestionText('');
    } catch (err: unknown) {
      if (guestCancelled(err)) return;
      setActionError(
        err instanceof Error
          ? err.message
          : t('Не удалось отправить вопрос. Попробуйте снова.', 'Could not send question. Please try again.')
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmSingleStayBooking = async () => {
    if (!activeStay || !onBookStay) return;
    setActionError(null);
    if (!hasQuote) {
      setActionError(missingQuote);
      return;
    }
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setActionLoading(true);
    try {
      const isShort = modalActionMode === 'rent_short';
      const grossAmount = isShort
        ? Math.round(nightlyUsd * durationCount)
        : monthlyUsd * stayDurationMonths;
      const manualPromoPct = resolvePromoDiscountPct(checkoutPromoCode, promotions);
      const payment = await verifyAndConfirmPayment({
        grossAmountUsd: grossAmount,
        paymentMethod: checkoutPaymentMethod,
        itemTitle: activeStay.title,
        promoCode: checkoutPromoCode,
        promoDiscountPct: manualPromoPct,
        customerEmail: profile?.email,
        referenceType: isShort ? 'booking_short_stay' : 'booking_long_lease',
      });
      const receipt = await onBookStay({
        stay: activeStay,
        durationMonths: isShort ? durationCount : stayDurationMonths,
        durationUnit: isShort ? 'days' : 'months',
        checkInDate,
        totalAmountOverride: grossAmount,
        ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
        ...(payment.discountUsd > 0 ? { discountAmount: payment.discountUsd } : {}),
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        receiptNumber: payment.receiptNumber,
        notes: isShort
          ? `Short stay (${durationCount} nights, check-out ${addDaysIso(checkInDate, durationCount)}, ${guestsCount} guests, total $${payment.netAmountUsd}). ${actionNotes}`.trim()
          : `${actionNotes}${guestsCount ? ` (${guestsCount} guests)` : ''}`.trim(),
      });
      const receiptNumber = receipt ? receipt.receiptNumber ?? receipt.id : payment.receiptNumber;
      setActionSuccess(
        (receipt ? receipt.status : payment.invoiceStatus) === 'unpaid'
          ? t(
              `Бронирование оформлено. В личном кабинете доступен счёт № ${receiptNumber}. Он ещё не оплачен.`,
              `Invoice ${receiptNumber} is in your account. Payment is still pending.`
            )
          : t(
              `Бронь оформлена. Номер квитанции — ${receiptNumber}. Подробности смотрите в личном кабинете.`,
              `Reservation saved (Receipt ${receiptNumber}). See the current status in My Hub.`
            )
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : t('Не удалось оформить бронь. Попробуйте снова.', 'Booking failed. Please try again.');
      setActionError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const resetAllFilters = () => {
    setWanted([]);
    setMinBudgetInput('');
    setSavedOnly(false);
    setMarketMode('all');
    onModeChange?.('all');
    setCategoryTab('all');
    setAreas([]);setClasses([]);setSearchArea('');
    setCheckInDate(defaultCheckIn);
    setCheckOutDate(defaultCheckOut);
    setGuestsCount(2);
    setMinBedrooms(0);
    setBudgetInput('');
    setOwnershipFilter('all');
    setInstantBookOnly(false);
    setSortBy('recommended');
  };

  const hasActiveFilters = wanted.length>0 || minBudget>0 || savedOnly || checkInDate!==defaultCheckIn || checkOutDate!==(marketMode==='rent_long'?monthCheckOut:defaultCheckOut) ||
    areas.length>0 || classes.length>0 || Boolean(searchArea.trim()) ||
    marketMode !== 'all' ||
    categoryTab !== 'all' ||
    guestsCount !== 2 ||
    sortBy !== 'recommended' ||
    minBedrooms > 0 ||
    maxMonthlyBudget > 0 ||
    ownershipFilter !== 'all' ||
    instantBookOnly;

  const activeFiltersCount = areas.length+classes.length+wanted.length+Number(categoryTab!=='all') + Number(minBudget>0) +
    Number(marketMode !== 'all') +
    (minBedrooms > 0 ? 1 : 0) +
    (maxMonthlyBudget > 0 ? 1 : 0) +
    (ownershipFilter !== 'all' ? 1 : 0) +
    (instantBookOnly ? 1 : 0);

  const pdpTitle = activeComplex?.title || activeStay?.title || '';
  const showContactEmail = modalActionMode === 'buy' || HAS_PUBLIC_CONTACT_EMAIL;
  const pdpArea = activeComplex?.area || activeStay?.area || '';
  const pdpRating = activeComplex?.rating || activeStay?.rating || 0;
  const pdpGallery = activeComplex
    ? listingPhotos(activeComplex)
    : activeStay
      ? resolvePropertyGallery(activeStay.id, activeStay.area, activeStay.destinationId)
      : [];

  const dates={from:checkInDate,until:checkOutDate,guests:guestsCount,bedrooms:minBedrooms,update:(from:string,until:string,guests:number)=>{
    if(!from||until<=from||diffDays(from,until)>180||guests<1||guests>30||!Number.isInteger(guests))return
    setCheckInDate(from);setCheckOutDate(until);setDurationCount(diffDays(from,until));setGuestsCount(guests)
  }}
  const featuredRentals=directory.filter(c=>c.visible&&c.rent&&matchesStayType(classes,c.p?.propertyClass??c.h?.project?.propertyClass??'condo',c.h?.id??c.id))
  const propertyTypeChoices=(<div role="group" aria-label={t('Тип жилья','Property type')} className="flex items-center gap-2 max-sm:[&>button]:shrink-0">
        {([['all',t('Все типы','All types')],['condo',t('Кондо','Condos')],['villa',t('Виллы','Villas')],['resort',t('Резорты','Resorts')],['hotel',t('Отели','Hotels')]] as const).map(([id,label])=>{
          const active=id==='all'?!classes.length:id==='condo'?classes.some(c=>c==='condo'||c==='serviced_apartment'):classes.includes(id)
          return <button key={id} type="button" aria-pressed={active}
            className={`min-h-11 px-3.5 text-xs sm:text-sm rounded-full font-medium border border-line bg-white text-ink hover:border-brand/50 hover:bg-brand-50/50 transition-colors cursor-pointer whitespace-nowrap aria-pressed:bg-brand aria-pressed:border-brand aria-pressed:text-white aria-pressed:font-semibold aria-pressed:shadow-xs ${id==='all'?'sm:order-first':''}`}
            onClick={()=>{setCategoryTab('all');setClasses(id==='all'?[]:active?classes.filter(c=>id==='condo'?(c!=='condo'&&c!=='serviced_apartment'):c!==id):[...classes,id])}}>
            {label}
          </button>
        })}
      </div>)
  // A manual transfer is confirmed by a person, so nothing is instant until cards are connected.
  const hasInstantBookListings=useMemo(()=>rails.card&&unifiedItems.some(item=>item.instantBook),[rails.card,unifiedItems]);
  const showResort=destinationId==='phuket'&&(!savedOnly||savedIds.includes(resortId))&&['all','rent_short'].includes(marketMode)&&['all','villa','hotel','resort'].includes(categoryTab)&&!instantBookOnly&&!maxMonthlyBudget&&!minBudget&&hasAmenities([...(resortHome.project?.amenities||[]),...(resortHome.project?.amenitiesEn||[])],wanted)&&ownershipFilter==='all'&&minBedrooms<=3&&homeInDistricts(resortHome,areas)&&matchesStayType(classes,'villa',resortId)&&(!searchArea.trim()||resortMatch(canonicalArea(searchArea))>0)&&!filteredItems.some(x=>x.kind==='complex'&&(x.complex.id===resortId||x.complex.id===directory.find(c=>c.h?.id===resortId)?.p?.id))
  const resortKey=JSON.stringify([dates.from,dates.until,minBedrooms,guestsCount]);
  const stayDay=destinationDay('phuket')
  // The budget means a night in the short-stay section and a month elsewhere. A home without a price of that kind cannot answer it.
  const withinBudget=(id:string)=>{
    if(!maxMonthlyBudget&&!minBudget)return true
    const nightly=marketMode==='rent_short'
    const price=stayPrice(stock,id,stayDay,dates)
    const thb=nightly?(price.kind==='total'?price.satang/100/diffDays(dates.from,dates.until):price.kind==='night'?price.satang/100:0):(stock[id]?.monthly??0)/100
    const usd=thb/ratesPerUsd.THB
    return usd>0&&(!minBudget||usd>=minBudget)&&(!maxMonthlyBudget||usd<=maxMonthlyBudget)
  }
  const requestHomes=(destinationId==='phuket'&&['all','rent_short','rent_long'].includes(marketMode)&&['all','condo','serviced_apartment'].includes(categoryTab)&&!instantBookOnly&&ownershipFilter==='all'&&matchesStayType(classes,'condo','')
    ? pricedFirst(managedMatches(searchArea,areas,minBedrooms,guestsCount,managed),stock,stayDay,dates).filter(u=>stayTotal(stock,u.id,dates.from,dates.until)!==-1&&withinBudget(u.id)).filter(({item})=>
        hasAmenities([...(item.project.amenities||[]),...(item.project.amenitiesEn||[])],wanted)) : [])
    .filter(u=>!savedOnly || savedIds.includes(u.project) || savedIds.includes(u.id))
  const visibleItems = useMemo(
    () => (savedOnly ? filteredItems.filter((item) => savedIds.includes(item.id)) : filteredItems),
    [filteredItems, savedOnly, savedIds]
  );
  // Homes let through our own team sit beside live listings: one list, and one map with each residence once.
  const homeProjects=[...new Map(requestHomes.map(u=>[u.project,u.item])).entries()].flatMap(([id,item])=>
    item.lat&&item.lng&&!mappedComplexes.some(p=>p.id===id)
      ? [{...item.project,id,title:item.name,area:item.area??'Bangtao',destinationId,galleryImages:item.images,coordinates:{lat:item.lat,lng:item.lng}} as unknown as PropertyComplex] : []);
  const mapped=[...mappedComplexes,...homeProjects];
  const split = (mapVisible ?? wide) && mapped.length>0;
  const shownHomes=allHomes?requestHomes:requestHomes.slice(0,8);
  const countResort=showResort && (verifiedResort===resortKey)
  const totalResults=visibleItems.length+requestHomes.length+Number(countResort)
  const resortCard=showResort?<ResortListing compactCard saved={savedIds.includes(resortId)} onToggleSave={onToggleSave?()=>onToggleSave(resortId):undefined} t={t} dates={dates} verify={setVerifiedResort} selectionKey={resortKey} open={()=>openProjectProfile(resortId)}/>:null
  if(activeApt){
    const closeApartment=()=>{
      if(history.state?.fromApartmentList){history.back();return}
      const url=new URL(location.href)
      url.searchParams.delete('apt')
      history.replaceState(history.state,'',url)
      setApt(null)
      window.scrollTo(0,0)
    }
    return <StayDates.Provider value={dates}><div key={activeApt.id}><ApartmentPage chosen={activeApt} back={closeApartment}
      openProject={()=>{
       if(currentProjectId===activeApt.project){closeApartment();return}
       const url=new URL(location.href)
       url.searchParams.delete('apt')
       history.pushState({...history.state,fromCatalogue:true},'',url)
       setApt(null)
       openProjectProfile(activeApt.project)
      }}/></div></StayDates.Provider>
  }
  const backLabel = purchaseContext ? t('К покупке недвижимости','Back to homes for sale') : t('К аренде жилья','Back to rentals');
  if (currentProjectId && catalogState !== 'ready' && !reference) return <section role="status" className="p-5">
    <button type="button" className="text-brand min-h-11" onClick={backToCatalogue}>← {backLabel}</button>
    <p>{catalogState==='loading'?t('Проверяем предложения…','Checking listings…'):t('Не удалось проверить предложения.','Listings could not be verified.')}</p>
    {catalogState === 'error' && onRetryCatalog && <button type="button" className="text-brand min-h-11 underline" onClick={onRetryCatalog}>
      {t('Повторить','Retry')}
    </button>}
  </section>;
  if(reference&&(!selectedFullProject||(purchaseContext&&catalogState!=='ready')||(reference.item.id===resortId&&(!purchaseContext||!saleFloor(selectedFullProject,directory.find(r=>r.key===selectedFullProject.id)?.setting)))))return <StayDates.Provider value={dates}><div key={reference.item.id}><ResidenceLanding purchaseContext={purchaseContext} item={reference.item} back={backToCatalogue}/></div></StayDates.Provider>;
  if (currentProjectId && !selectedFullProject) return <section role="status" className="rounded-card border border-line p-5 space-y-3">
    <button type="button" className="text-brand font-semibold min-h-11" onClick={backToCatalogue}>← {backLabel}</button>
    <p>{t('Проект недоступен. Посмотрите другие предложения в каталоге.','This project is unavailable. Browse other listings in the catalogue.')}</p>
  </section>;
  if (selectedFullProject) {
    return (
      <section
        key={selectedFullProject.id}
        aria-label={t('О жилом комплексе', 'Residential Project Profile')}
        className="bg-white text-ink rounded-sheet p-5 md:p-7 border border-line shadow-[0_8px_30px_rgba(20,23,26,0.08)]"
      >
        <Suspense fallback={<div role="status" className="py-12 text-center text-sm text-muted">{t('Загружаем проект…', 'Loading project…')}</div>}>
        <ProjectProfilePage purchaseContext={purchaseContext} initialStay={purchaseContext?undefined:{...dates,nightly:marketMode==='rent_short'||profileChoice?.id===selectedFullProject.id,
          unitId:profileChoice?.id===selectedFullProject.id?profileChoice.unitId:stayMatches.get(selectedFullProject.id)?.unitId}}
          project={selectedFullProject}
          promotions={promotions}
          bookings={bookings}
          destinationName={destinationName}
          isAuthenticated={isAuthenticated}
          isAdmin={isAdmin}
          profile={profile}
          isSaved={savedIds.includes(selectedFullProject.id)}
          onToggleSave={onToggleSave ? () => onToggleSave(selectedFullProject.id) : undefined}
          onBack={backToCatalogue}
          onEditProject={(proj) => {
            setEditingComplex(proj);
            setStudioOpen(true);
          }}
          onRequireAuth={onRequireAuth}
          onGoToMyHub={onGoToMyHub}
          onBookComplexUnit={onBookComplexUnit}
          onSubmitComplexPurchase={onSubmitComplexPurchase}
          onCreateEnquiry={onCreateEnquiry}
        />
        </Suspense>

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
              propertyDistricts={propertyDistricts}
              existingProjects={sourceProjects}
              onChooseExisting={setEditingComplex}
              isAdmin={isAdmin}
              initialComplex={editingComplex ? sourceProjects.find(p => p.id === editingComplex.id) ?? editingComplex : null}
              bookings={bookings}
              taxonomies={taxonomies}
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
      </section>
    );
  }

  return (
    <section
      className="pt-0 space-y-1.5 sm:space-y-3 text-ink"
      aria-label={t('Каталог недвижимости', 'Real Estate Marketplace')}
    >
      <MarketplacePageHeader
        title={marketMode==='rent_long'?t('Аренда на месяц и дольше','Homes by the month'):marketLabel(t,'stays')}
        destinationLabel={destinationName}
        saved={{
          active: savedOnly,
          count: savedIds.length,
          onToggle: () => setSavedOnly((v) => !v),
        }}
        askTeam={{
          message: t(
            'Здравствуйте. Подскажите, пожалуйста, по аренде жилья на Пхукете.',
            'Hello! I would like help finding a stay in Phuket.'
          ),
        }}
        actions={
          canPublish ? (
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  onRequireAuth();
                } else {
                  setEditingComplex(null);
                  setStudioOpen(true);
                }
              }}
              className="min-h-11 px-3.5 bg-white border border-line hover:border-brand/50 text-ink hover:text-brand rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">{t('Разместить объект', 'List Property')}</span>
            </button>
          ) : undefined
        }
      />

      {currentHubView!=='listings'&&propertyTypeChoices}
      {currentHubView==='featured'&&destinationId==='phuket'?(
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">{t('Лучшие комплексы для аренды','Best rental projects')}</h2>
            <button
              type="button"
              onClick={()=>{setCurrentProjectId(null);setCurrentHubView('listings')}}
              className="min-h-11 px-3.5 rounded-full border border-line text-sm font-medium text-brand hover:border-brand"
            >
              ← {t('Всё жильё','All stays')}
            </button>
          </div>
          {!featuredRentals.length&&<div role="status" className="p-4 rounded-card bg-mist">
            {t('Нет комплексов выбранного типа.','No residences of this type.')}
            {!!classes.length&&<button type="button" className="block min-h-11 text-brand underline" onClick={()=>setClasses([])}>{t('Все типы жилья','All property types')}</button>}
          </div>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featuredRentals.map(c=>
              <button type="button" data-offer-card="" key={c.id} onClick={()=>openProjectProfile(c.id)} className="overflow-hidden text-left flex flex-col rounded-ctl border border-line bg-white">
                <img alt="" className="w-full aspect-[4/3] object-cover" src={c.image}/>
                <span className="block p-4"><span className="block text-sm text-muted">{areaLabel(c.area,t)}</span><strong>{c.title}</strong><ResidenceCounts id={c.id}/></span>
                <span className="mt-auto p-4 pt-0 text-brand font-semibold">{t('Посмотреть комплекс','View property')} →</span>
              </button>)}
          </div>
        </section>
      ):currentHubView === 'projects' ? (
        <div className="space-y-4 bg-transparent">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav className="inline-flex gap-0.5 rounded-full bg-mist border border-line/80 p-0.5 text-xs sm:text-sm" aria-label={t('Вид каталога','Browse stays')}>
              {(['listings','projects'] as const).map(v=><button key={v} type="button"
                aria-pressed={v==='listings'?currentHubView==='listings':currentHubView!=='listings'}
                className="min-h-10 px-4 rounded-full font-semibold text-muted hover:text-ink transition-colors cursor-pointer aria-pressed:bg-brand aria-pressed:text-white"
                onClick={()=>{setCurrentProjectId(null);setCurrentHubView(v)}}>
                {v==='projects'?t('Комплексы','Complexes'):t('Всё жильё','All stays')}
              </button>)}
            </nav>
            {destinationId==='phuket'&&<button className="min-h-11 text-brand font-semibold cursor-pointer" onClick={()=>setCurrentHubView('featured')}>{t('Лучшие комплексы для аренды','Best rental projects')} →</button>}
          </div>
          <ProjectsDirectoryView classes={classes} clearClasses={()=>setClasses([])}
            complexes={complexes}
            destinationId={destinationId}
            destinationName={destinationName}
            savedIds={savedIds}
            onToggleSave={onToggleSave}
            onOpenProject={openProjectProfile}
            isAdmin={isAdmin}
            profile={profile}
            onEditProject={(proj) => {
              setEditingComplex(proj);
              setStudioOpen(true);
            }}
          />
        </div>
      ) : (
        <>

      {/* Unified Task Search Capsule */}
      <div className="space-y-2.5">
        <StorefrontQuery
          value={searchArea}
          setValue={setSearchArea}
          label={t('Поиск по району, названию или номеру объекта', 'Search by area, beach, or residence')}
          fieldLabel={t('Где', 'Where')}
          placeholder={t('Район, пляж или комплекс', 'Area, beach or residence')}
          inputProps={{
            id: 're-search-where',
            list: 'stay-project-search',
            'data-stay-search': '',
          } as React.InputHTMLAttributes<HTMLInputElement>}
          fields={
            marketMode !== 'buy' ? (
              <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-1 w-full md:w-auto">
                <button
                  type="button"
                  onClick={() => setEditingStay((open) => !open)}
                  aria-expanded={editingStay}
                  aria-controls="stay-criteria"
                  className="flex-1 md:flex-none min-h-11 px-3 py-1.5 rounded-ctl hover:bg-mist/80 inline-flex items-center gap-2 text-left transition-colors cursor-pointer"
                  title={t('Изменить даты проживания', 'Edit stay dates')}
                >
                  <Calendar className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
                  <span className="min-w-0">
                    <span className="hidden md:block text-xs font-semibold text-muted leading-tight">
                      {t('Даты', 'Dates')}
                    </span>
                    <span className="block text-xs sm:text-sm font-medium text-ink tabular-nums truncate">
                      {marketMode === 'rent_short'
                        ? `${checkInDate.slice(5).split('-').reverse().join('.')} – ${checkOutDate.slice(5).split('-').reverse().join('.')}`
                        : t('Выбрать даты', 'Add dates')}
                    </span>
                  </span>
                </button>
                <label className="flex-1 md:flex-none min-h-11 px-3 py-1.5 rounded-ctl hover:bg-mist/80 inline-flex items-center gap-2 cursor-pointer">
                  <Users className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
                  <span className="min-w-0">
                    <span className="hidden md:block text-xs font-semibold text-muted leading-tight">
                      {t('Гости', 'Guests')}
                    </span>
                    <select
                      aria-label={t('Гости', 'Guests')}
                      value={guestsCount}
                      onChange={(e) => setGuestsCount(Number(e.target.value))}
                      className="bg-transparent text-xs sm:text-sm font-medium text-ink tabular-nums cursor-pointer"
                    >
                      {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n} {t(n === 1 ? 'гость' : n < 5 ? 'гостя' : 'гостей', n === 1 ? 'guest' : 'guests')}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
              </div>
            ) : undefined
          }
          onSubmit={() => {
            document.getElementById('real-estate-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />
        <datalist id="stay-project-search">
          {[...new Set(requestHomes.map(u=>u.item.name))].map(name=><option key={name} value={name}>{t('Комплекс','Residence')}</option>)}
          {requestHomes.filter(u=>u.label).map(u=><option key={u.id} value={u.id}>{u.item.name} · {u.label}</option>)}
        </datalist>

        <div id="stay-criteria" className="rounded-card border border-line bg-white p-3.5 shadow-sm [&_select]:text-base [&_input]:text-base" hidden={!editingStay||marketMode==='buy'}>
          {marketMode!=='rent_short'&&<p className="px-1 pb-2 text-xs text-muted">{t('При выборе дат покажем посуточные варианты на весь срок.','Choosing dates shows nightly stays for the entire period.')}</p>}
          <StayFields t={t} min={destinationDay(destinationId)} from={checkInDate} until={checkOutDate} guests={guestsCount} maxNights={180}
            onArrival={v=>{useNightlyDates();handleCheckInChange(v)}}
            onDeparture={v=>{useNightlyDates();setCheckOutDate(v);if(modalActionMode==='rent_short')setDurationCount(diffDays(checkInDate,v))}}
            onGuests={v=>setGuestsCount(Number(v))}/>
          <button type="button" className="mt-3 w-full sm:w-auto sm:px-6 min-h-11 bg-brand text-white rounded-ctl font-semibold cursor-pointer" onClick={()=>{
            setEditingStay(false)
            requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('[aria-controls="stay-criteria"]')?.focus())
          }}>{t('Готово','Done')}</button>
        </div>

        {/* Single Quick Filter Strip + Pinned Filters Drawer Trigger */}
        <div className="sticky top-[60px] sm:top-16 lg:top-[68px] z-20 -mx-4 px-4 sm:mx-0 sm:px-0 py-2.5 bg-cream/95 backdrop-blur-md border-b border-line-soft flex items-center gap-2">
          <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] py-0.5">
            {propertyTypeChoices}
            <button
              type="button"
              aria-pressed={wanted.includes('pool')}
              onClick={() => setWanted(wanted.includes('pool')?wanted.filter(w=>w!=='pool'):[...wanted,'pool'])}
              className="shrink-0 min-h-11 px-3.5 rounded-full border border-line bg-field text-xs sm:text-sm font-medium text-ink hover:border-ocean transition-colors cursor-pointer whitespace-nowrap aria-pressed:bg-ocean-50 aria-pressed:border-ocean aria-pressed:text-ocean-ink aria-pressed:font-semibold"
            >
              {t('Бассейн', 'Pool')}
            </button>
            <button
              type="button"
              aria-pressed={marketMode === 'rent_long'}
              onClick={() => {
                const next = marketMode === 'rent_long' ? 'all' : 'rent_long';
                setEditingStay(false);
                setMarketMode(next);
                onModeChange?.(next);
                setBudgetInput('');
              }}
              className="shrink-0 min-h-11 px-3.5 rounded-full border border-line bg-field text-xs sm:text-sm font-medium text-ink hover:border-ocean transition-colors cursor-pointer whitespace-nowrap aria-pressed:bg-ocean-50 aria-pressed:border-ocean aria-pressed:text-ocean-ink aria-pressed:font-semibold"
            >
              {t('Помесячно', 'Monthly')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersPanel((v) => !v)}
            aria-expanded={showFiltersPanel}
            aria-controls="stay-more-filters"
            className={`shrink-0 min-h-11 px-3.5 rounded-full border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              showFiltersPanel || activeFiltersCount > 0
                ? 'border-ocean bg-ocean-50 text-ocean-ink'
                : 'border-line bg-field text-ink hover:border-ocean'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>
              {t('Фильтры', 'Filters')}
              {activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
            </span>
          </button>
        </div>

        {(areas.length > 0 || classes.length > 0 || wanted.length > 0 || minBedrooms > 0 || savedOnly || marketMode === 'rent_short' || maxMonthlyBudget > 0 || minBudget > 0) && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label={t('Активные фильтры', 'Active filters')}>
            {areas.map((area) => (
              <button
                key={area}
                type="button"
                aria-label={t('Убрать ', 'Remove ') + areaLabel(area, t)}
                onClick={() => setAreas((prev) => prev.filter((a) => a !== area))}
                className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-full bg-brand-50 border border-brand/30 text-xs font-medium text-brand hover:bg-brand-50/70 cursor-pointer"
              >
                <span>{areaLabel(area, t)}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            ))}
            {[...classes.map((id) => ({ key: 'c' + id, label: t(getClassLabel(id, 'ru', taxonomies), getClassLabel(id, 'en', taxonomies)), drop: () => setClasses((prev) => prev.filter((c) => c !== id)) })),
              ...STAY_AMENITIES.filter((a) => wanted.includes(a.id)).map((a) => ({ key: 'a' + a.id, label: t(a.ru, a.en), drop: () => setWanted((prev) => prev.filter((w) => w !== a.id)) })),
              ...(minBudget > 0 ? [{ key: 'from', label: `${t('От', 'From')} ${minBudgetInput} ${currency}`, drop: () => setMinBudgetInput('') }] : []),
            ].map((chip) => (
              <button key={chip.key} type="button" aria-label={t('Убрать ', 'Remove ') + chip.label} onClick={chip.drop}
                className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-full bg-brand-50 border border-brand/30 text-xs font-medium text-brand hover:bg-brand-50/70 cursor-pointer">
                <span>{chip.label}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            ))}
            {minBedrooms > 0 && (
              <button
                type="button"
                aria-label={t(`Убрать ${minBedrooms}+ спален`, `Remove ${minBedrooms}+ bedrooms`)}
                onClick={() => setMinBedrooms(0)}
                className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-full bg-brand-50 border border-brand/30 text-xs font-medium text-brand hover:bg-brand-50/70 cursor-pointer"
              >
                <span>{minBedrooms}+ {t('сп.', 'beds')}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {marketMode === 'rent_short' && (
              <button
                type="button"
                onClick={() => { setMarketMode('all'); onModeChange?.('all'); }}
                className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-full bg-brand-50 border border-brand/30 text-xs font-medium text-brand hover:bg-brand-50/70 cursor-pointer"
              >
                <span>{t('Посуточно', 'Nightly')}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {savedOnly && (
              <button
                type="button"
                onClick={() => setSavedOnly(false)}
                className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-full bg-brand-50 border border-brand/30 text-xs font-medium text-brand hover:bg-brand-50/70 cursor-pointer"
              >
                <span>{t('Только избранное', 'Saved')}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {maxMonthlyBudget > 0 && (
              <button
                type="button"
                onClick={() => setBudgetInput('')}
                className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-full bg-brand-50 border border-brand/30 text-xs font-medium text-brand hover:bg-brand-50/70 cursor-pointer"
              >
                <span>{t('До', 'Max')} {budgetInput} {currency}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <HousingFilterPanel open={showFiltersPanel} close={()=>setShowFiltersPanel(false)} id="stay-more-filters"
         reset={resetAllFilters}
         total={totalResults||(catalogState==='ready'?0:undefined)}>
        <div hidden={!showFiltersPanel} className="rounded-card border border-line bg-mist/60 p-4 space-y-4 [&_select]:text-base">
          {currentHubView==='listings' && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-muted">{t('Срок аренды', 'Rental period')}</span>
              <div role="group" aria-label={t('Срок аренды','Rental period')}
                className="flex gap-0.5 rounded-card bg-white border border-line/80 p-0.5 text-xs sm:text-sm font-semibold max-w-md">
                {(['all','rent_short','rent_long'] as const).map((id,i)=>(
                  <button type="button" key={id} aria-pressed={marketMode===id}
                    onClick={()=>{setEditingStay(false);setMarketMode(id);onModeChange?.(id);setCategoryTab('all');setBudgetInput('');setOwnershipFilter('all');setInstantBookOnly(false)}}
                    className="flex-1 min-h-11 rounded-ctl text-muted hover:text-ink transition-colors cursor-pointer aria-pressed:bg-brand aria-pressed:text-white">
                    {t(['Все','Посуточно','Помесячно'][i],['All','Nightly','Monthly'][i])}
                  </button>))}
              </div>
            </div>
          )}

          <RentalFilters areas={rentalDistricts(destinationId,neighborhoodSuggestions)}
            extra={unifiedItems.map(({propertyClass:c})=>[c,t(getClassLabel(c,'ru',taxonomies),getClassLabel(c,'en',taxonomies))])}
            value={{areas,classes,bedrooms:minBedrooms}}
            change={v=>{setAreas(v.areas);setCategoryTab('all');setClasses(v.classes);setMinBedrooms(v.bedrooms)}}>
            {marketMode!=='buy'&&<Facet title={t('Удобства','Amenities')} items={amenityChoices} values={wanted} change={setWanted}/>}
          </RentalFilters>

          <div className="pt-2 border-t border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {marketMode!=='buy' && <label className="block text-muted font-medium">
              {marketMode==='rent_short'?t('Средняя цена за ночь от','Min average nightly cost'):t('Цена за месяц от','Min monthly price')} ({currency})
              <input type="number" min="0" step="any" inputMode="decimal"
                value={minBudgetInput} placeholder={t('Без минимума','No minimum')}
                onChange={e=>setMinBudgetInput(e.target.valueAsNumber<0?'':e.target.value)}
                className="block w-full min-h-11 mt-1.5 px-3 py-2 bg-white border border-line rounded-ctl text-base text-ink" />
            </label>}
            {marketMode!=='buy' && <label className="block text-muted font-medium">
              {marketMode==='rent_short'?t('Средняя цена за ночь до','Max average nightly cost'):t('Цена за месяц до','Max monthly price')} ({currency})
              <input type="number" min="0" step="any" inputMode="decimal"
                value={budgetInput} placeholder={t('Любой бюджет','Any budget')}
                onChange={e=>setBudgetInput(e.target.valueAsNumber<0?'':e.target.value)}
                className="block w-full min-h-11 mt-1.5 px-3 py-2 bg-white border border-line rounded-ctl text-base text-ink" />
            </label>}

            {marketMode==='buy'&&<div>
              <span className="text-muted font-medium block mb-1.5">
                {t('Форма владения', 'Ownership Structure')}
              </span>
              <select
                value={ownershipFilter}
                onChange={(e) =>
                  setOwnershipFilter(e.target.value as 'all' | 'freehold' | 'leasehold')
                }
                className="w-full min-h-11 px-3 py-2 bg-white border border-line rounded-ctl text-ink"
              >
                <option value="all">{t('Любая форма владения', 'Any ownership')}</option>
                <option value="freehold">{t('Полная собственность (фрихолд)', 'Freehold')}</option>
                <option value="leasehold">{t('Долгосрочная аренда (лизхолд)', 'Leasehold')}</option>
              </select>
            </div>}

            <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-2">
              <div className="flex flex-wrap items-center gap-4">
                {marketMode!=='buy'&&((hasInstantBookListings||instantBookOnly)?<label className="min-h-11 inline-flex items-center gap-2 cursor-pointer text-ink font-medium">
                  <input
                    type="checkbox"
                    checked={instantBookOnly}
                    onChange={(e) => setInstantBookOnly(e.target.checked)}
                    className="w-4 h-4 accent-brand"
                  />
                  <span>{t('Мгновенное бронирование', 'Instant Book only')}</span>
                </label>:<p className="text-muted leading-snug">{t('Жильё в каталоге бронируется по запросу — команда на Пхукете проверяет точные даты и условия.', 'Homes in this catalog are booked on request after our Phuket team verifies dates and terms.')}</p>)}
              </div>
              <button
                type="button"
                onClick={resetAllFilters}
                className="min-h-11 text-brand font-semibold hover:underline cursor-pointer whitespace-nowrap"
              >
                {t('Сбросить фильтры', 'Clear filters')}
              </button>
            </div>
          </div>
        </div>
        </HousingFilterPanel>
      </div>

      {/* Unified Results Toolbar: View Toggle, Honest Availability Status, Map & Sort */}
      <div
        id="real-estate-results"
        className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted scroll-mt-24"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <nav className="inline-flex gap-0.5 rounded-full bg-mist border border-line/80 p-0.5" aria-label={t('Вид каталога','Browse stays')}>
            {(['listings','projects'] as const).map(v=><button key={v} type="button"
              aria-pressed={v==='listings'?currentHubView==='listings':currentHubView!=='listings'}
              className="min-h-10 px-3.5 rounded-full text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer aria-pressed:bg-brand aria-pressed:text-white aria-pressed:shadow-xs"
              onClick={()=>{setCurrentProjectId(null);setCurrentHubView(v)}}>
              {v==='projects'?t('Комплексы','Complexes'):t('Всё жильё','All stays')}
            </button>)}
          </nav>

          <span role="status" aria-live="polite" className="text-xs sm:text-sm text-muted tabular-nums">
            {catalogState === 'loading'
              ? t('Проверяем даты…', 'Checking availability…')
              : totalResults > 0
                ? <strong className="font-semibold text-ink">{t('Найдено','Results')} · {totalResults}</strong>
                : hasActiveFilters ? t('Ничего не найдено', 'Nothing found') : t('Наличие по запросу', 'Availability on request')}
          </span>

          {catalogState === 'error' && onRetryCatalog && (
            <button
              type="button"
              onClick={onRetryCatalog}
              className="min-h-9 px-2.5 rounded-full border border-line bg-white text-xs font-medium text-brand hover:border-brand cursor-pointer"
            >
              {t('Обновить каталог', 'Retry')}
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-9 text-brand font-semibold hover:underline cursor-pointer"
            >
              {t('Сбросить', 'Clear')}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {mapped.length>0 && (
            <button
              type="button"
              aria-label={split?t("Скрыть карту","Hide map"):t("На карте","Map")}
              aria-pressed={split}
              onClick={()=>setMapVisible(!split)}
              className={`inline-flex gap-1.5 items-center min-h-11 px-3.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
                split
                  ? 'border-navy-surface bg-navy-surface text-white'
                  : 'border-line bg-field text-ink hover:border-ocean hover:text-ocean'
              }`}
            >
              <MapPin size={15}/>
              <span>{split?t('Скрыть карту','Hide map'):t('На карте','Map')}</span>
            </button>
          )}
          <div className="relative min-h-11 flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-ocean shrink-0" strokeWidth={1.75} />
            <label htmlFor="re-sort-select" className="sr-only">
              {t('Сортировка', 'Sort by')}
            </label>
            <select
              id="re-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="max-sm:max-w-36 min-h-11 bg-field border border-line rounded-full px-3 py-1.5 text-xs text-ink font-medium cursor-pointer"
            >
              <option value="recommended">{t('Рекомендуем', 'Recommended')}</option>
              <option value="price_asc">{t('Сначала дешевле', 'Price: Low to High')}</option>
              <option value="price_desc">{t('Сначала дороже', 'Price: High to Low')}</option>
            </select>
          </div>
        </div>
      </div>


      {visibleItems.length === 0 && !showResort && !requestHomes.length ? (
        <div className="bg-mist border border-line rounded-[20px] p-5 sm:p-8 text-center space-y-3">
          <Building2 className="w-8 h-8 text-subtle mx-auto" strokeWidth={1.5} />
          <p className="text-sm font-semibold text-ink">
            {savedOnly
              ? t('В избранном пока нет сохранённого жилья.', 'No saved stays yet.')
              : !unifiedItems.length&&!hasActiveFilters
                ? t(`${destinationName} — здесь пока нет опубликованных объектов. Вы можете оставить заявку на подбор жилья.`,`No homes published in ${destinationName} yet. You can request a home search.`)
                : t(`${destinationName} — подходящих объектов нет. Попробуйте изменить даты или снять часть фильтров.`, `No homes match your current search in ${destinationName}.`)}
          </p>
          {hasActiveFilters&&<button
            type="button"
            onClick={resetAllFilters}
            className="px-4 py-2 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-ctl cursor-pointer transition-colors"
          >
            {t('Показать все объекты', 'Show All Listings')}
          </button>}

          {marketMode!=='buy'&&<button type="button" className="min-h-11 px-4 font-semibold text-brand underline" onClick={()=>{
            setEditingStay(true)
            requestAnimationFrame(()=>{const area=document.getElementById('stay-criteria');area?.scrollIntoView({block:'center'});area?.querySelector('input')?.focus({preventScroll:true})})
          }}>{t('Изменить даты и число гостей','Change dates and guests')}</button>}
          <SearchAssistance destinationId={destinationId} key={JSON.stringify([destinationId, marketMode])} type={marketMode==='buy'?'purchase_inquiry':'booking_inquiry'} topic={t('Подбор жилья','Home search')+' · '+destinationName}
            criteria={[marketMode==='buy'?t('Покупка','Buy'):marketMode==='rent_short'?t('Краткосрочная аренда','Short stay'):marketMode==='rent_long'?t('Долгосрочная аренда','Long stay'):'',searchArea.trim(),minBedrooms?t('Спален от','Min bedrooms')+' '+minBedrooms:'']}
            {...(marketMode==='buy'?{}:{initialDate:checkInDate,departureDate:checkOutDate,initialGuests:guestsCount})}
            authenticated={isAuthenticated} login={onRequireAuth} send={onCreateEnquiry}/>
          <Discover initial="homes"/>
        </div>
      ) : (
        <div className={split?'grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start gap-5':''}>
          {split && <aside aria-label={t('Карта результатов','Results map')} className="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-28 min-w-0">
            <RentalResultsMap mode="directory" destinationId={destinationId} projects={mapped}
              markerLabel={p=>{
                const quote=stayMatches.get(p.id);
                if(quote)return (stayDisplayPrice(quote,currency,usd=>formatPrice(usd,undefined,{exact:true})))+t(' за период',' total');
                if(marketMode==='buy' || categoryTab==='buy_new' || categoryTab==='buy_resale' || (!p.minPricePerMonth && !p.minPricePerNight))
                  return publishedPrice(p.minSalePrice)?formatPrice(p.minSalePrice):p.title;
                if(marketMode!=='rent_long' && publishedPrice(p.minPricePerNight))return formatPrice(p.minPricePerNight)+t('/ночь','/night');
                if((marketMode==='rent_long'||!p.minPricePerNight) && publishedPrice(p.minPricePerMonth))return formatPrice(p.minPricePerMonth)+t('/мес','/mo');
                return p.title;
              }}
              selectedProjectId={pin} onSelectProject={setPin}
              heightClassName="h-[min(440px,60vh)] lg:h-[min(720px,72vh)]"
              onOpenProject={id=>{const project=mappedComplexes.find(p=>p.id===id);if(project)void openComplexPdp(project);else openProjectProfile(id)}}/>
            <p className="font-mono text-xs text-muted tabular-nums py-2">{t('С координатами','With coordinates')} · {mapped.length} / {filteredItems.length+new Set(requestHomes.map(u=>u.project)).size}</p>
          </aside>}
          <div className={'grid items-stretch grid-cols-1 sm:grid-cols-2 gap-4 min-w-0 '+(split?'lg:col-start-1 lg:row-start-1':'lg:grid-cols-3')}>
          {resortCard}
          {visibleItems.map((original) => {
            const selection=stayMatches.get(original.id);
            const item=selection?{...original,bedrooms:selection.bedrooms,areaSqm:selection.areaSqm,maxGuests:selection.maxGuests}:original;
            const slideIdx = slideByCard[item.id] ?? 0;
            const currentPhoto = item.gallery[slideIdx % Math.max(1,item.gallery.length)];
            const isSaved = savedIds.includes(item.id);
            const canEdit =
              item.kind === 'complex' &&
              (isAdmin || Boolean(profile?.userId && item.ownerId === profile.userId));

            const match=stayMatches.get(item.id);
            const cardSeasonalNightly=item.minPricePerNight;
            const previewMode=marketMode==='buy'?'buy':marketMode==='rent_long'||!cardSeasonalNightly?'rent_long':'rent_short'
            const preview=item.kind==='complex'?item.complex.unitSummaries
              ?.filter(u=>u.availableCount>0&&supports(u,previewMode))
              .sort((a,b)=>unitPrice(a,previewMode)-unitPrice(b,previewMode))[0]:undefined
            const facts=match??{bedrooms:preview?.bedrooms??item.bedrooms,areaSqm:preview?.areaSqm??item.areaSqm,maxGuests:preview?.maxGuests??item.maxGuests};

            const showSalePrice =
              !match && item.minSalePrice > 0 &&
              (marketMode === 'buy' ||
                categoryTab === 'buy_new' ||
                categoryTab === 'buy_resale');

            const cardPromo = getBestPromoForTarget(promotions, item.id, destinationId);
            const cardCalOwnership =
              item.kind === 'complex'
                ? getEffectiveCalendarOwnership(item.complex)
                : 'platform_owned';
            const cardSlaHours =
              item.kind === 'complex'
                ? item.complex.partnerConfirmationSlaHours ??
                  commissionsRegistry?.defaultPartnerSlaHours ??
                  4
                : 4;

            const selling = marketMode==='buy' || categoryTab==='buy_new' || categoryTab==='buy_resale';
            const bookingMode = bookingModeFor(item.instantBook, Boolean(match));
            const bookingModeLabel = bookingModeCopy(bookingMode);
            const bookingActionLabel = bookingActionCopy(bookingMode);
            const classLabel = propertyClassCopy(item.propertyClass);
            const inventoryLabel = inventoryCopy(item.propertyClass, Boolean(preview?.kind === 'room_category'));
            const offerLabel = showSalePrice ? t('Продажа','Sale')
              : selling ? t('Цена по запросу','Price on request')
              : marketMode!=='rent_long' && (match || item.minPricePerNight>0) ? t('Посуточно','Nightly')
              : item.minPricePerMonth>0 ? t('Помесячно','Monthly') : t('О комплексе','Project details');
            const cornerTag = cardPromo
              ? promoBadge(cardPromo, t)
              : offerLabel;

            return (
              <article data-offer-card="" data-selected={split && pin===item.id}
                key={item.id}
                onMouseEnter={()=>{if(split)setPin(item.id)}}
                onFocus={()=>{if(split)setPin(item.id)}}
                onClick={() => {
                  if (item.kind === 'complex') {
                    void openComplexPdp(item.complex);
                  } else {
                    openStayPdp(item.stay);
                  }
                }}
                className="group h-full min-w-0 data-[selected=true]:ring-2 data-[selected=true]:ring-ocean data-[selected=true]:border-ocean cursor-pointer flex flex-col justify-between rounded-card bg-field border border-line shadow-card hover:shadow-raised hover:border-ocean/50 overflow-visible transition-all duration-200"
              >
                <div>
                  {/* Carousel Media Container */}
                  <div className="w-full bg-wash relative overflow-hidden rounded-t-2xl [&:has(>img)]:aspect-video sm:[&:has(>img)]:aspect-[4/3] [&>div:first-child]:h-24 [&>div:first-child]:pt-10 [&>div:first-child]:flex-row [&:not(:has(>img))>.pointer-events-none]:hidden">
                    <PropertyMedia
                      id={item.id}
                      photos={currentPhoto ? [currentPhoto, ...item.gallery.filter(url => url !== currentPhoto)] : []}
                      title={item.title}
                      area={areaLabel(item.area,t)}
                      destinationId={destinationId}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />

                    <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/45 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/45 to-transparent" />

                    {/* Top Left: Single Max Tag */}
                    {cornerTag && (
                      <span
                        className={`absolute top-3 left-3 px-2.5 py-1 rounded-full backdrop-blur-md text-xs font-semibold border ${
                          cardPromo
                            ? 'bg-gold text-ink border-gold'
                            : 'bg-white/92 text-ink border-white/60 shadow-xs'
                        }`}
                      >
                        {cornerTag}
                      </span>
                    )}

                    {/* Top Right: Wishlist Heart + Optional Admin Edit */}
                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      {canEdit && item.kind === 'complex' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingComplex(item.complex);
                            setStudioOpen(true);
                          }}
                          title={t('Редактировать объект и тарифы', 'Edit listing & seasonal rates')}
                          className="px-2.5 py-1 rounded-full bg-white/92 hover:bg-brand text-ink hover:text-white text-xs font-semibold inline-flex items-center gap-1 border border-white/60 transition-colors cursor-pointer shadow-xs"
                        >
                          <Edit3 className="w-3 h-3" strokeWidth={1.75} />
                          <span>{t('Изменить', 'Edit')}</span>
                        </button>
                      )}

                      {onToggleSave && (
                        <button
                          type="button"
                          aria-label={
                            isSaved
                              ? t('Убрать из избранного', 'Remove from saved homes')
                              : t('Добавить в избранное', 'Save home')
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleSave(item.id);
                          }}
                          className="w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center transition-transform active:scale-95 cursor-pointer shadow-xs"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isSaved
                                ? 'fill-danger text-danger'
                                : 'text-ink hover:text-danger'
                            }`}
                            strokeWidth={1.75}
                          />
                        </button>
                      )}
                    </div>

                    {/* Carousel Arrows on Hover */}
                    {item.gallery.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label={t('Предыдущее фото', 'Previous photo')}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSlideByCard((prev) => ({
                              ...prev,
                              [item.id]:
                                ((prev[item.id] ?? 0) - 1 + item.gallery.length) %
                                item.gallery.length,
                            }));
                          }}
                          className="sm:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute left-2.5 top-1/2 -translate-y-1/2 size-10 rounded-full bg-white/90 text-ink flex items-center justify-center hover:bg-white shadow-sm cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={t('Следующее фото', 'Next photo')}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSlideByCard((prev) => ({
                              ...prev,
                              [item.id]: ((prev[item.id] ?? 0) + 1) % item.gallery.length,
                            }));
                          }}
                          className="sm:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute right-2.5 top-1/2 -translate-y-1/2 size-10 rounded-full bg-white/90 text-ink flex items-center justify-center hover:bg-white shadow-sm cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>

                        {/* Carousel Dots */}
                        <div className="absolute bottom-2.5 inset-x-0 flex justify-center gap-1.5">
                          {item.gallery.slice(0, 5).map((_, dIdx) => (
                            <span
                              key={dIdx}
                              className={`w-1.5 h-1.5 rounded-full transition-all ${
                                dIdx === slideIdx % item.gallery.length
                                  ? 'bg-white scale-110'
                                  : 'bg-white/55'
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Crisp Editorial Card Copy */}
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted font-medium truncate">
                        {areaLabel(item.area,t)} · {t(classLabel.ru,classLabel.en)}
                      </span>
                      {item.rating > 0 && (<span className="inline-flex items-center gap-1 text-ink font-semibold tabular-nums shrink-0">
                        <Star className="w-3.5 h-3.5 fill-gold text-gold" />
                        {item.rating.toFixed(1)}
                      </span>)}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-card min-w-0 text-ink group-hover:text-brand transition-colors">
                        <button type="button" className="text-left line-clamp-2 break-words">{item.title}</button>
                      </h3>
                    </div>

                    {!selling && <div className="flex flex-wrap gap-1.5 pt-0.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-mist border border-line px-2 py-1 text-xs font-semibold text-ink">
                        {bookingMode === 'instant' && <Zap className="w-3 h-3 text-ochre" />}
                        {t(bookingModeLabel.ru,bookingModeLabel.en)}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-mist border border-line px-2 py-1 text-xs text-muted">
                        {t(inventoryLabel.ru,inventoryLabel.en)}
                      </span>
                    </div>}

                    <div>
                      {item.kind==='complex'&&<ResidenceCounts id={item.id}/>}
                      {match ? <div className="space-y-1">
                        <strong>{stayDisplayPrice(match,currency,usd=>formatPrice(usd,undefined,{exact:true}))}</strong>
                        <p className="text-xs text-muted">{t('За весь период','Entire stay')} · {match.nights} {t('ноч.','nights')} · {t('Гостей','Guests')} {guestsCount}</p>
                      </div> : selling && !showSalePrice ? <span>{offerLabel}</span> : !showSalePrice && !(item.minPricePerMonth > 0 || (marketMode !== 'rent_long' && item.minPricePerNight > 0)) ? (
                        <span>{t('Цена по запросу','Price on request')}</span>
                      ) : showSalePrice ? (
                        <div className="space-y-0.5">
                          <InstantPriceConverter
                            usdAmount={item.minSalePrice}
                            compact
                            priceClassName="font-display font-bold text-base text-ink font-mono tabular-nums"
                          />
                        </div>
                      ) : marketMode !== 'rent_long' && cardSeasonalNightly > 0 ? (
                        <InstantPriceConverter
                          usdAmount={cardSeasonalNightly}
                          prefix={t('от ','from ')}
                          suffix={t('/ ночь', '/ night')}
                          secondaryUsdAmount={item.minPricePerMonth > 0 ? item.minPricePerMonth : undefined}
                          secondarySuffix={t(' / мес', ' / mo')}
                          compact
                          priceClassName="font-display font-bold text-base text-ink font-mono tabular-nums"
                        />
                      ) : (
                        <InstantPriceConverter
                          usdAmount={item.minPricePerMonth}
                          suffix={t('/ мес', '/ month')}
                          compact
                          priceClassName="font-display font-bold text-base text-ink font-mono tabular-nums"
                        />
                      )}
                    </div>

                    <p className="text-sm text-muted tabular-nums">
                      {[facts.bedrooms>0 && t('Спален: ','Bedrooms: ')+facts.bedrooms,
                        facts.maxGuests>0 && t('Гостей: ','Guests: ')+facts.maxGuests,
                        facts.areaSqm>0 && facts.areaSqm+t(' м²',' m²')].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-xs text-subtle truncate">
                      {!selling ? <>
                        <StayHost compact/>
                      </> : item.highlights[0]
                        ? t(translateAmenity(item.highlights[0], 'ru'), item.highlights[0])
                        : getOwnershipLabel(item.ownershipType, t)}
                    </p>

                    {!selling && !showSalePrice && (item.minPricePerNight>0 || item.minPricePerMonth>0) && (
                      <div className="pt-1">
                        <HybridCalendarTrustBadge
                          calendarOwnership={cardCalOwnership}
                          slaHours={cardSlaHours}
                          compact
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-4 pb-4 pt-3 border-t border-ink/[0.06] flex flex-wrap items-end justify-between gap-2">
                  <div className="flex w-full items-center justify-between gap-2">
                    {item.kind === 'complex' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openProjectProfile(item.complex.id);
                        }}
                        className="px-2.5 py-1 rounded-ctl bg-mist border border-ink/[0.1] hover:border-brand text-xs font-medium text-muted hover:text-brand transition-colors cursor-pointer"
                      >
                        {t('О комплексе', 'Project details')}
                      </button>
                    )}
                    <button type="button" className="min-h-11 px-2 text-xs font-semibold text-brand group-hover:underline">
                      {!selling ? t(bookingActionLabel.ru,bookingActionLabel.en) : item.kind==='complex'?t('Варианты жилья','View homes'):t('Смотреть →','Explore →')}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
          <StayDates.Provider value={dates}>
            {shownHomes.map((unit) => (
              <ManagedHomeCard key={unit.id} unit={unit} saved={savedIds.includes(unit.project) || savedIds.includes(unit.id)} onToggleSave={onToggleSave} />
            ))}
          </StayDates.Provider>
          {shownHomes.length<requestHomes.length&&<button type="button" onClick={()=>setAllHomes(true)}
            className="col-span-full min-h-12 rounded-ctl border border-line bg-field text-sm font-semibold text-ink hover:border-ocean hover:text-ocean cursor-pointer">
            {t('Показать ещё','Show more')} · {requestHomes.length-shownHomes.length}
          </button>}
          </div>
        </div>
      )}
      {destinationId==='phuket'&&marketMode!=='buy'?<StayDates.Provider value={dates}><StayMatcher openResort={()=>openProjectProfile(resortId)}/></StayDates.Provider>:<TeamHelperStrip
        title={t('Хотите помощь с выбором жилья?', 'Want help choosing a home?')}
        description={t(
          'Подскажите даты и пожелания — команда на Пхукете проверит наличие и условия напрямую в комплексе.',
          'Tell us your dates and what matters to you. Our Phuket team can check with the property.'
        )}
        message={t(
          'Здравствуйте. Помогите, пожалуйста, подобрать жильё на Пхукете.',
          'Hello! Could you help me choose a place to stay in Phuket?'
        )}
      />}
        </>
      )}

      {/* WARM RESORT LIGHT PRODUCT DETAIL MODAL (Complex or Single Stay) */}
      <AnimatePresence>
        {(activeComplex || activeStay) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 z-50 overflow-y-auto"
          >
            <motion.div
              role="dialog" aria-label={pdpTitle}
              onKeyDown={e=>{if(e.key==='Escape'&&!e.defaultPrevented){setActiveComplex(null);setActiveStay(null)}}}
              initial={{ scale: 0.98, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.98, y: 12 }}
              className="bg-white border border-line rounded-[20px] max-w-[1360px] w-full overflow-clip my-4 shadow-lg text-ink"
            >
              {/* Modal Top Bar */}
              <div className="px-4 md:px-8 pt-6 bg-white flex flex-wrap items-center justify-between gap-3 [&>div]:min-w-0 [&>div]:flex-wrap">
                <div>
                  <h2 className="text-section text-ink">
                    {pdpTitle}
                  </h2>
                  {activeComplex&&<button type="button" className="text-sm min-h-11 underline text-brand" onClick={async()=>{
                    const link=location.href
                    try{await navigator.clipboard.writeText(link);setShareFallback('ok')}catch{setShareFallback(link)}
                  }}>{shareFallback==='ok'?t('Ссылка скопирована','Link copied'):t('Скопировать ссылку','Copy link')}</button>}
                  {shareFallback&&shareFallback!=='ok'&&<input aria-label={t('Ссылка','Link')} className="max-w-full" value={shareFallback} readOnly onFocus={e=>e.target.select()}/>}
                  <p className="text-xs text-muted mt-0.5 flex flex-wrap items-center gap-2">
                    {pdpRating > 0 && (<span className="inline-flex items-center gap-1 text-ink font-semibold">
                      <Star className="w-3.5 h-3.5 fill-gold text-gold" />
                      {pdpRating.toFixed(1)}
                    </span>)}
                    <span>
                      {areaLabel(pdpArea,t)}, {destinationName}
                    </span>
                    {activeComplex && (
                      <>
                        <span>·</span>
                        <span className="font-mono font-semibold text-ochre">
                          ID: {getPropertyDisplayCode(activeComplex)}
                        </span>
                        {modalActionMode==='buy'&&<span>{getOwnershipLabel(activeComplex.ownershipType, t)}</span>}
                        {modalActionMode!=='buy' && (() => {
                          const mode = bookingModeFor(activeComplex.rateCard?.instantBook === true, Boolean(stayMatches.get(activeComplex.id)));
                          const label = bookingModeCopy(mode);
                          return <span className="inline-flex items-center gap-1 rounded-full bg-mist border border-line px-2 py-0.5 font-sans text-xs text-ink">{mode==='instant'&&<Zap className="w-3 h-3 text-ochre" />}{t(label.ru,label.en)}</span>;
                        })()}
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {activeComplex && (
                    <button
                      type="button"
                      onClick={() => openProjectProfile(activeComplex.id)}
                      className="px-3 py-1.5 rounded-ctl bg-brand/10 border border-brand/25 hover:bg-brand text-brand hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>{t('О комплексе', 'Project details')}</span>
                    </button>
                  )}

                  {activeComplex &&
                    (isAdmin ||
                      Boolean(profile?.userId && activeComplex.ownerId === profile.userId)) && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = activeComplex;
                          setActiveComplex(null);
                          setEditingComplex(target);
                          setStudioOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-ctl bg-white border border-ink/[0.14] hover:border-brand text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-brand" />
                        <span>{t('Редактировать тарифы', 'Edit Rates & Details')}</span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => {
                      setActiveComplex(null);
                      setActiveStay(null);
                    }}
                    autoFocus aria-label={t('Закрыть карточку', 'Close property details')}
                    className="p-2 text-muted hover:text-ink rounded-ctl hover:bg-wash cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {actionSuccess ? (
                <div className="p-10 sm:p-14 text-center space-y-4">
                  <CheckCircle className="w-12 h-12 text-confirmed mx-auto" />
                  <h4 className="text-subhead text-ink">
                    {activeComplex && widgetIntent==='question' ? t('Вопрос отправлен','Question sent') : modalActionMode === 'buy'
                      ? t('Заявка на просмотр отправлена', 'Acquisition Inquiry Confirmed')
                      : t('Заявка на бронирование принята', 'Booking request submitted')}
                  </h4>
                  <p className="text-sm text-muted max-w-md mx-auto leading-relaxed">
                    {actionSuccess}
                  </p>
                <RequestReceipt id={receiptId}/>
                  {paySession&&widgetIntent==='book'&&modalActionMode!=='buy'&&<div className="mx-auto max-w-md text-left"><PaymentInstructions sessionId={paySession} title={pdpTitle}/></div>}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {onGoToMyHub && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveComplex(null);
                          setActiveStay(null);
                          setReceiptId('');setActionSuccess(null);
                          onGoToMyHub();
                        }}
                        className="px-5 py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-ctl cursor-pointer"
                      >
                        {t('Перейти в личный кабинет', 'Open in My Hub')}
                      </button>
                    )}
                    <a
                      href={buildAdminWhatsAppUrl(
                        [t('По заявке','Regarding request'),receiptId,activeComplex&&getPropertyDisplayCode(activeComplex),pdpTitle,selectedUnit?.name,checkInDate,checkOutDate,t('Гостей','Guests')+' '+guestsCount].filter(Boolean).join(' · ')
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 bg-confirmed-50 border border-confirmed/30 hover:bg-confirmed-50 text-confirmed font-semibold text-xs rounded-card inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    {showContactEmail && <a
                      href={buildAdminMailtoUrl(
                        `Enquiry: ${activeComplex ? `[${getPropertyDisplayCode(activeComplex)}] ` : ''}${pdpTitle}`,
                        `Hello,\n\nI submitted a request for ${pdpTitle} (Check-in: ${checkInDate}, Guests: ${guestsCount}).\n\nThank you!`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 bg-mist border border-ink/[0.14] hover:border-brand text-ink font-medium text-xs rounded-card inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-brand" />
                      <span>{PUBLIC_CONTACT_EMAIL}</span>
                    </a>}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveComplex(null);
                        setActiveStay(null);
                        setReceiptId('');setActionSuccess(null);
                      }}
                      className="px-5 py-2.5 bg-white border border-ink/[0.14] hover:border-ink/30 text-ink font-medium text-xs rounded-ctl cursor-pointer"
                    >
                      {t('Продолжить поиск', 'Continue Browsing')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 md:p-8 space-y-8">
                  {/* 5-Photo Bento Gallery Mosaic */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2 rounded-[20px] overflow-hidden">
                    <div className={'md:row-span-2 aspect-[4/3] md:aspect-auto md:h-[440px] bg-mist relative '+(pdpGallery.length<2?'md:col-span-4':'md:col-span-2')}>
                      <PropertyMedia
                        id={activeComplex?.id || activeStay?.id || 'prop'}
                        photos={pdpGallery.slice(activeHeroIdx,activeHeroIdx+1)}
                        title={pdpTitle}
                        area={pdpArea}
                        destinationId={destinationId}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {pdpGallery.length>1 && <div className="flex gap-2 overflow-x-auto md:col-span-4 md:row-start-3">
                      {pdpGallery.map((src,idx)=><button key={idx} type="button" aria-label={t('Фото ','Photo ')+(idx+1)}
                        aria-pressed={idx===activeHeroIdx} onClick={()=>setActiveHeroIdx(idx)}
                        className="h-14 w-20 shrink-0 overflow-hidden rounded-ctl border-2 border-transparent aria-pressed:border-brand"><img src={src} alt="" loading="lazy" className="size-full object-cover"/></button>)}
                    </div>}
                    {pdpGallery.map((imgSrc, idx) => idx!==activeHeroIdx && idx<(activeHeroIdx<5?5:4) && (
                      <button
                        key={`${imgSrc}_${idx}`} aria-label={t('Открыть фото ','View photo ')+(idx+1)}
                        type="button"
                        onClick={() => setActiveHeroIdx(idx)}
                        className={'hidden md:block overflow-hidden relative group cursor-pointer '+(pdpGallery.length===2?'md:col-span-2 md:row-span-2 h-[440px]':pdpGallery.length===3 || (pdpGallery.length===4 && idx===pdpGallery.findIndex((_,i)=>i!==activeHeroIdx))?'md:col-span-2 h-[216px]':'h-[216px]')}
                      >
                        <PropertyMedia
                          id={activeComplex?.id || activeStay?.id || 'prop'}
                          photos={[imgSrc]}
                          title={`${pdpTitle} ${idx + 1}`}
                          area={pdpArea}
                          destinationId={destinationId}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </button>
                    ))}
                  </div>

                  {/* Main 2-Column Content: Left Details + Right Sticky Booking Widget */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* LEFT COLUMN */}
                    <div className="lg:col-span-7 xl:col-span-8 space-y-6 text-sm">
                      {/* Quick Specs Row */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 rounded-card p-4 bg-mist border border-line text-sm text-ink">
                        {Boolean(selectedUnit.bedrooms) && <span className="inline-flex items-center gap-1.5">
                          <BedDouble className="w-4 h-4 text-brand" />
                          {selectedUnit.bedrooms} {t('спальн.', 'Bedrooms')}
                        </span>}
                        {Boolean(selectedUnit.bathrooms) && <span className="inline-flex items-center gap-1.5">
                          <Bath className="w-4 h-4 text-brand" />
                          {selectedUnit.bathrooms} {t('ванн.', 'Bathrooms')}
                        </span>}
                        {Boolean(statedGuests) && <span className="inline-flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-brand" />
                          {t(`До ${maxAllowedGuests} гостей`, `Up to ${maxAllowedGuests} Guests`)}
                        </span>}
                        {Boolean(selectedUnit.areaSqm) && <span className="inline-flex items-center gap-1.5 font-mono">
                          <Maximize2 className="w-4 h-4 text-brand" />
                          {selectedUnit.areaSqm} {t('м²', 'm²')}
                        </span>}
                      </div>

                      {modalActionMode !== 'buy' && <StayHost property={pdpTitle}/>}

                      {/* Description */}
                      <p className="text-sm text-body leading-relaxed">
                        {activeComplex?.description || activeStay?.description}
                      </p>

                      {/* Multi-Unit / Suite Selector (when Complex) */}
                      {activeComplex && unitOptions.some(u=>supports(u,modalActionMode)) && (
                        <div className="space-y-3 pt-2 border-t border-line">
                          <div className="flex items-center justify-between">
                            <h3 className="text-card text-ink">
                              {modalActionMode==='buy'?t('Выберите объект для покупки','Choose a home to buy'):t('Выберите вариант проживания', 'Choose your accommodation')}
                            </h3>
                            {loadingUnits && (
                              <span className="text-muted">
                                {t('Проверяем наличие…', 'Refreshing availability...')}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {unitOptions.map((u, idx) => supports(u,modalActionMode)&&(
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => setSelectedUnitIdx(idx)}
                                className={`p-3.5 rounded-ctl border text-left transition-colors cursor-pointer ${
                                  selectedUnitIdx === idx
                                    ? 'border-brand bg-brand/[0.06] shadow-xs'
                                    : 'border-ink/[0.1] bg-mist hover:border-brand/45'
                                }`}
                              >
                                <div className="font-semibold text-sm text-ink">{u.name}</div>
                                <div className="text-muted mt-1 font-mono tabular-nums">
                                  {u.bedrooms > 0 ? `${t('Спален: ','Bedrooms: ')}${u.bedrooms}` : t('Студия','Studio')} · {u.areaSqm} {t('м²', 'm²')} ·{' '}
                                  {t('Вариантов','Homes')}: {u.availableCount}
                                </div>
                                <div className="text-brand mt-1.5 font-mono tabular-nums font-semibold">
                                  {modalActionMode==='rent_short' && u.pricePerNight > 0 && optionPrice(u)}
                                  {modalActionMode==='rent_long' && u.pricePerMonth > 0 &&
                                    `${formatPrice(u.pricePerMonth)}${t('/ мес', '/ month')} `}
                                  {modalActionMode==='buy' && u.salePrice > 0 &&
                                    `· ${t('Купить', 'Buy')} ${formatPrice(u.salePrice)}`}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {hasQuote && activeComplex && modalActionMode==='rent_short' && durationCount<=180 && (
                        <details className="pt-3 border-t border-line text-sm">
                          <summary className="text-brand font-semibold cursor-pointer py-2">
                            {t('Стоимость каждой ночи до скидок и сборов','Nightly rates before discounts and fees')}
                          </summary>
                          <ul className="divide-y divide-line max-h-60 overflow-auto">
                            {canonicalQuote.nightlyBreakdown.map(night=>(
                              <li key={night.iso} className="flex justify-between gap-2 py-2 tabular-nums">
                                <time dateTime={night.iso}>{night.iso.split('-').reverse().join('.')}</time>
                                <strong>{night.priceThb!=null&&currency==='THB'?formatThb(night.priceThb):formatPrice(night.priceUsd,undefined,{exact:true})}</strong>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}

                      {/* Canonical Platform Calendar (Live Availability & Nightly Rates) */}
                      {nightlyUsd > 0 && activeComplex && modalActionMode === 'rent_short' && (
                        <div className="pt-2 border-t border-line">
                          <CanonicalCalendar
                            mode="guest" lockedNights={inventory?.locked}
                            tone="light"
                            propertyId={activeComplex.id}
                            baseNightlyRate={nightlyUsd}
                            rateCard={activeComplex.rateCard}
                            bookings={bookings}
                            unitId={selectedUnit.id !== 'default' ? selectedUnit.id : undefined}
                            unitName={selectedUnit.name}
                            unitInventoryCount={selectedUnit.availableCount ?? 1}
                            selectedCheckIn={checkInDate}
                            selectedCheckOut={addDaysIso(checkInDate, durationCount)}
                            onSelectGuestRange={(startIso, endIso) => {
                              const n = diffDays(startIso, endIso);
                              setCheckInDate(startIso);
                              setCheckOutDate(endIso);
                              if (modalActionMode === 'rent_short') {
                                setDurationCount(n);
                              }
                              setActionError(null);
                            }}
                          />
                        </div>
                      )}

                      {/* Project-Level vs Unit-Level Details */}
                      {activeComplex?.projectDetails && (
                        <div className="space-y-3 pt-2 border-t border-line">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-card text-ink">
                              {t('Территория, охрана и доступ для гостей', 'Project-Level Access, Security & Visitor Policy')}
                            </h3>
                            {mapRoute(activeComplex) && (
                              <a
                                href={mapRoute(activeComplex)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Google Maps</span>
                              </a>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div className="p-3 rounded-card bg-mist border border-line space-y-1">
                              <span className="text-xs font-mono uppercase tracking-wider text-muted block">
                                {t('Безопасность и территория', 'Territory & Security')}
                              </span>
                              <div className="text-ink font-medium">
                                {activeComplex.projectDetails.isGatedCommunity
                                  ? t('Закрытая охраняемая территория', 'Gated Community')
                                  : t('Свободный подъезд', 'Open Access')}
                                {activeComplex.projectDetails.security247 ? t(' · охрана и камеры', ' · guards and CCTV') : ''}
                              </div>
                              {activeComplex.projectDetails.visitorAccessPolicy && (
                                <p className="text-xs text-muted">
                                  {activeComplex.projectDetails.visitorAccessPolicy}
                                </p>
                              )}
                            </div>
                            <div className="p-3 rounded-card bg-mist border border-line space-y-1">
                              <span className="text-xs font-mono uppercase tracking-wider text-muted block">
                                {t('Заезд, выезд и парковка', 'Check-in / Out & Parking')}
                              </span>
                              <div className="text-ink font-medium">
                                {t('Заезд', 'Check-in')} {activeComplex.projectDetails.checkInWindow || t('время уточним', 'time to be confirmed')}
                                <br />{t('Выезд', 'Check-out')} {activeComplex.projectDetails.checkOutTime || t('время уточним', 'time to be confirmed')}
                              </div>
                              {activeComplex.projectDetails.parkingType && (
                                <p className="text-xs text-muted">
                                  {activeComplex.projectDetails.parkingType}
                                </p>
                              )}
                            </div>
                          </div>
                          {activeComplex.projectDetails.visitorAmenities?.length > 0 && (
                            <div className="p-3 rounded-card bg-mist border border-line space-y-1.5">
                              <span className="text-xs font-mono uppercase tracking-wider text-brand font-semibold block">
                                {t('Удобства для гостей', 'Accessible to Day Visitors')}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {activeComplex.projectDetails.visitorAmenities.map((va) => (
                                  <span
                                    key={va}
                                    className="px-2 py-0.5 rounded bg-white border border-ink/[0.1] text-xs text-ink"
                                  >
                                    {t(translateAmenity(va, 'ru'), va)}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Unit-Level Specifications */}
                      {'bedConfiguration' in selectedUnit &&
                        (selectedUnit.bedConfiguration ||
                          selectedUnit.checkInMethod ||
                          selectedUnit.wifiMbps ||
                          (selectedUnit.unitAmenities && selectedUnit.unitAmenities.length > 0)) && (
                          <div className="space-y-2.5 pt-2 border-t border-line">
                            <h3 className="text-card text-ink">
                              {t('О выбранном варианте', 'About this option')} · {selectedUnit.name}
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                              {selectedUnit.bedConfiguration && (
                                <div className="p-2.5 rounded-ctl bg-mist border border-line">
                                  <span className="text-muted block">{t('Кровати', 'Beds')}</span>
                                  <span className="text-ink font-medium">{selectedUnit.bedConfiguration}</span>
                                </div>
                              )}
                              {selectedUnit.wifiMbps && (
                                <div className="p-2.5 rounded-ctl bg-mist border border-line">
                                  <span className="text-muted block">Wi-Fi</span>
                                  <span className="text-ink font-mono font-medium">{selectedUnit.wifiMbps} {t('Мбит/с', 'Mbps')}</span>
                                </div>
                              )}
                              {selectedUnit.checkInMethod && (
                                <div className="p-2.5 rounded-ctl bg-mist border border-line">
                                  <span className="text-muted block">{t('Заселение', 'Check-in')}</span>
                                  <span className="text-ink font-medium">
                                    {enumLabel(selectedUnit.checkInMethod, t)}
                                  </span>
                                </div>
                              )}
                            </div>
                            {selectedUnit.unitAmenities && selectedUnit.unitAmenities.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {selectedUnit.unitAmenities.map((ua) => (
                                  <span
                                    key={ua}
                                    className="px-2 py-1 rounded-ctl bg-gold/12 border border-ochre/30 text-xs text-ink"
                                  >
                                    {t(translateAmenity(ua, 'ru'), ua)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                      {/* Amenities 2-Column Grid */}
                      <div className="space-y-3 pt-2 border-t border-line">
                        <h3 className="text-card text-ink">
                          {t('Удобства для гостей', 'What This Place Offers (Guests)')}
                        </h3>
                        <div className="grid grid-cols-2 gap-3">
                          {(activeComplex?.projectDetails?.guestAmenities?.length
                            ? activeComplex.projectDetails.guestAmenities
                            : activeComplex?.amenities || activeStay?.amenities || []
                          ).map((am) => {
                            const lower = am.toLowerCase();
                            const Icon =
                              lower.includes('pool') || lower.includes('beach')
                                ? Waves
                                : lower.includes('wifi') || lower.includes('fiber')
                                  ? Wifi
                                  : lower.includes('kitchen') || lower.includes('chef')
                                    ? Utensils
                                    : lower.includes('shuttle') || lower.includes('car')
                                      ? Car
                                      : ShieldCheck;
                            return (
                              <div key={am} className="flex items-center gap-2.5 text-ink">
                                <Icon className="w-4 h-4 text-brand shrink-0" />
                                <span>{t(translateAmenity(am, 'ru'), am)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* House Rules & Cancellation */}
                      <div className="space-y-2 pt-2 border-t border-line">
                        <h3 className="text-card text-ink">
                          {t('Правила проживания', 'House Rules & Flexibility')}
                        </h3>
                        <ul className="space-y-1.5 text-muted">
                          {(
                            activeComplex?.houseRules?.length ? activeComplex.houseRules : [t('Правила пока не опубликованы. Уточните их перед бронированием.', 'Please confirm house rules before booking.')]
                          ).map((rule) => (
                            <li key={rule}>· {rule}</li>
                          ))}
                        </ul>
                      </div>

                      {/* Verified Guest Reviews */}
                      {(() => {
                        const targetPropId = activeComplex?.id || activeStay?.id;
                        const propReviews = targetPropId
                          ? reviews.filter((r) => r.targetType === 'property' && r.targetId === targetPropId)
                          : [];
                        if (propReviews.length === 0) return null;
                        return (
                          <div className="space-y-2.5 pt-2 border-t border-line">
                            <h3 className="text-card text-ink">
                              {t(
                                `Отзывы гостей (${propReviews.length})`,
                                `Verified Guest Reviews (${propReviews.length})`
                              )}
                            </h3>
                            <div className="space-y-2">
                              {propReviews.slice(0, 4).map((rev) => (
                                <div
                                  key={rev.id}
                                  className="p-3 rounded-card bg-mist border border-line space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-ink">{rev.authorName}</span>
                                    <span className="text-ochre font-mono font-semibold">
                                      {'★'.repeat(rev.rating)} ({rev.rating}/5)
                                    </span>
                                  </div>
                                  <p className="text-xs text-body leading-relaxed">{rev.comment}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                      {/* Phones: the price stays in view until the booking form itself is reached. */}
                      {modalActionMode!=='buy'&&<div className="lg:hidden sticky bottom-0 z-10 -mx-5 px-5 py-3 bg-white border-t border-line flex items-center justify-between gap-3">
                        <span className="min-w-0 text-sm">
                          {(issue&&issue!=='loading')||hasUnavailableDates?t('На эти даты занято','Not available for these dates'):hasQuote&&modalActionMode==='rent_short'?<><strong className="text-base">{currency==='THB'&&canonicalQuote.totalThb!=null?formatThb(canonicalQuote.totalThb):formatPrice(nightlyFinalTotal,undefined,{exact:true})}</strong><span className="block text-xs text-muted">{t('Ночей','Nights')} · {durationCount}</span></>
                            :hasQuote?<strong className="text-base">{formatPrice(monthlyUsd)}{t(' / мес',' / mo')}</strong>:t('Выберите даты','Choose dates')}
                        </span>
                        <button type="button" className="min-h-12 px-5 rounded-ctl bg-brand text-white font-semibold cursor-pointer" onClick={()=>document.getElementById('stay-booking')?.scrollIntoView({behavior:'smooth',block:'start'})}>{t('К бронированию','Book')}</button>
                      </div>}
                    </div>

                    {/* RIGHT COLUMN: STICKY BOOKING / ASK A QUESTION CARD */}
                    <div id="stay-booking" className="scroll-mt-4 lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 bg-white border border-ink/[0.1] rounded-card p-5 space-y-5 text-xs shadow-[0_8px_28px_rgba(20,23,26,0.06)]">
                      {/* Primary Intent Switch: Request Booking vs Ask a Question */}
                      {activeComplex && onCreateEnquiry && (
                        <div className="grid grid-cols-2 gap-1.5 p-1 bg-wash border border-line rounded-card">
                          <button
                            type="button"
                            onClick={() => {
                              setWidgetIntent('book');
                              setActionError(null);
                            }}
                            className={`py-2 px-3 rounded-ctl font-semibold transition-colors cursor-pointer ${
                              widgetIntent === 'book'
                                ? 'bg-brand text-white'
                                : 'text-muted hover:text-ink'
                            }`}
                          >
                            {t('Запрос на бронирование', 'Request Booking')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setWidgetIntent('question');
                              setActionError(null);
                            }}
                            className={`py-2 px-3 rounded-ctl font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                              widgetIntent === 'question'
                                ? 'bg-brand text-white'
                                : 'text-muted hover:text-ink'
                            }`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>{t('Задать вопрос', 'Ask a question')}</span>
                          </button>
                        </div>
                      )}

                      {widgetIntent === 'question' && activeComplex ? (
                        <form onSubmit={handleSubmitPropertyQuestion} className="space-y-3.5">
                          <div>
                            <h3 className="text-card text-ink">
                              {t('Вопрос об объекте', 'Ask About This Property')}
                            </h3>
                            <p className="text-muted mt-0.5">
                              {t(
                                `Номер объекта — ${getPropertyDisplayCode(activeComplex)}. Связаться с myUNO можно в WhatsApp по номеру ${ADMIN_WHATSAPP_DISPLAY}.`,
                                `ID ${getPropertyDisplayCode(activeComplex)} · Contact myUNO on WhatsApp ${ADMIN_WHATSAPP_DISPLAY}.`
                              )}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-xs text-muted block mb-1">
                                {t('Ваше имя', 'Your Name')}
                              </label>
                              <input
                                type="text"
                                required
                                value={questionName}
                                onChange={(e) => setQuestionName(e.target.value)}
                                placeholder={t('Иван Петров', 'Alex Morgan')}
                                className="w-full px-3 py-2 bg-white border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted block mb-1">
                                {t('Телефон или WhatsApp', 'Phone / WhatsApp')}
                              </label>
                              <input
                                type="text"
                                value={questionPhone}
                                onChange={(e) => setQuestionPhone(e.target.value)}
                                placeholder="+66 / +7 ..."
                                className="w-full px-3 py-2 bg-white border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-xs text-muted block mb-1">Email</label>
                            <input
                              type="email"
                              required
                              value={questionEmail}
                              onChange={(e) => setQuestionEmail(e.target.value)}
                              placeholder="name@example.com"
                              className="w-full px-3 py-2 bg-white border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                            />
                          </div>

                          <div>
                            <label className="text-xs text-muted block mb-1">
                              {t('Спросите об условиях аренды, скидках, проживании с питомцами или просмотре', 'Your Question (dates, discounts, pets, viewing)')} *
                            </label>
                            <textarea
                              required
                              rows={4}
                              value={questionText}
                              onChange={(e) => setQuestionText(e.target.value)}
                              placeholder={t(
                                `Можно ли снять ${selectedUnit.name} с ${checkInDate}?`,
                                `Hello, I would like to ask about ${selectedUnit.name} starting ${checkInDate}...`
                              )}
                              className="w-full px-3 py-2 bg-white border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                            />
                          </div>

                          {actionError && (
                            <div className="p-2.5 rounded-ctl bg-danger-50 border border-danger/35 text-danger">
                              {actionError}
                            </div>
                          )}

                          <button
                            type="submit"
                            disabled={actionLoading}
                            className="w-full py-3 bg-brand hover:bg-brand-hover text-white font-bold text-sm rounded-ctl transition-colors cursor-pointer disabled:opacity-55"
                          >
                            {actionLoading
                              ? t('Отправляем…', 'Sending Question...')
                              : !canAsk
                                ? t('Войти через Google и отправить', 'Sign In & Send Question')
                                : t('Отправить вопрос координатору', 'Send Question to Host Desk')}
                          </button>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <a
                              href={buildAdminWhatsAppUrl(
                                `Question about [${getPropertyDisplayCode(activeComplex)}] ${activeComplex.title} (${selectedUnit.name}): ${questionText || `Check-in ${checkInDate}, ${guestsCount} guests`}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="py-2 px-3 rounded-ctl bg-confirmed-50 border border-confirmed/30 hover:bg-confirmed-50 text-confirmed font-semibold text-center inline-flex items-center justify-center gap-1.5"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            {showContactEmail && <a
                              href={buildAdminMailtoUrl(
                                `Property Question [${getPropertyDisplayCode(activeComplex)}]: ${activeComplex.title}`,
                                `Property ID: ${getPropertyDisplayCode(activeComplex)}\nUnit: ${selectedUnit.name}\nDates: ${checkInDate} (${guestsCount} guests)\n\n${questionText}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="py-2 px-3 rounded-ctl bg-white border border-ink/[0.14] hover:border-brand text-ink font-semibold text-center inline-flex items-center justify-center gap-1.5"
                            >
                              <Mail className="w-3.5 h-3.5 text-brand" />
                              <span>Email</span>
                            </a>}
                          </div>
                        </form>
                      ) : (
                        <>
                      {/* Deal Mode Tabs inside Widget */}
                      {activeComplex ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activeComplex.dealModes.includes('rent_short') &&
                            (unitOptions.length?unitOptions.some(u=>supports(u,'rent_short')):activeComplex.minPricePerNight>0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  switchOffer('rent_short');
                                  setDurationCount(diffDays(checkInDate, checkOutDate));
                                }}
                                className={`flex-1 py-2 px-2.5 rounded-ctl font-semibold transition-colors cursor-pointer ${
                                  modalActionMode === 'rent_short'
                                    ? 'bg-brand text-white'
                                    : 'bg-wash text-muted hover:text-ink'
                                }`}
                              >
                                {t('Посуточно', 'Nightly')}
                              </button>
                            )}
                          {activeComplex.dealModes.includes('rent_long') &&
                            (unitOptions.length?unitOptions.some(u=>supports(u,'rent_long')):activeComplex.minPricePerMonth>0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  switchOffer('rent_long');
                                  setDurationCount(3);
                                }}
                                className={`flex-1 py-2 px-2.5 rounded-ctl font-semibold transition-colors cursor-pointer ${
                                  modalActionMode === 'rent_long'
                                    ? 'bg-brand text-white'
                                    : 'bg-wash text-muted hover:text-ink'
                                }`}
                              >
                                {t('Помесячно', 'Monthly')}
                              </button>
                            )}
                          {isForSale(activeComplex.dealModes) && (!unitOptions.length||unitOptions.some(u=>supports(u,'buy'))) && (
                            <button
                              type="button"
                              onClick={() => {
                                switchOffer('buy');
                              }}
                              className={`flex-1 py-2 px-2.5 rounded-ctl font-semibold transition-colors cursor-pointer ${
                                modalActionMode === 'buy'
                                  ? 'bg-brand text-white'
                                  : 'bg-wash text-muted hover:text-ink'
                              }`}
                            >
                              {t('Купить', 'Buy Property')}
                            </button>
                          )}
                        </div>
                      ) : activeStay ? (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setModalActionMode('rent_short');
                              setActionError(null);
                            }}
                            className={`flex-1 py-2 rounded-ctl font-semibold cursor-pointer ${
                              modalActionMode === 'rent_short'
                                ? 'bg-brand text-white'
                                : 'bg-wash text-muted hover:text-ink'
                            }`}
                          >
                            {t(
                              `Посуточно (${formatPrice(activeStay.pricePerNight)}/н)`,
                              `Nightly (${formatPrice(activeStay.pricePerNight)}/nt)`
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModalActionMode('rent_long');
                              setActionError(null);
                            }}
                            className={`flex-1 py-2 rounded-ctl font-semibold cursor-pointer ${
                              modalActionMode === 'rent_long'
                                ? 'bg-brand text-white'
                                : 'bg-wash text-muted hover:text-ink'
                            }`}
                          >
                            {t(
                              `Помесячно (${formatPrice(activeStay.pricePerMonth)})`,
                              `Monthly (${formatPrice(activeStay.pricePerMonth)}/mo)`
                            )}
                          </button>
                        </div>
                      ) : null}

                      {activeComplex&&issue==='read'&&<div className="flex flex-wrap gap-2">
                        <button className="home-tool" type="button" onClick={()=>void refreshUnits(activeComplex,++unitRequest.current,modalActionMode,selectedUnit.id==='default'?undefined:selectedUnit.id)}>{t('Повторить проверку','Retry availability')}</button>
                        <button className="home-tool" type="button" onClick={()=>setWidgetIntent('question')}>{t('Уточнить у специалиста','Ask the team')}</button>
                      </div>}
                      {!hasQuote && <p role="status"  className="text-sm">{missingQuote}</p>}
                      {hasQuote && (
                      /* Widget Headline Price + Instant 4-Currency Converter */
                      <div className="space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          {modalActionMode === 'buy' && activeComplex ? (
                            <div>
                              <span className="font-display font-bold text-2xl text-ink font-mono tabular-nums">
                                {formatPrice(
                                  saleUsd
                                )}
                              </span>
                              <span className="text-muted ml-1.5 font-mono">{currency}</span>
                            </div>
                          ) : modalActionMode === 'rent_long' ? (
                            <div>
                              <span className="font-display font-bold text-2xl text-ink font-mono tabular-nums">
                                {formatPrice(
                                  monthlyUsd
                                )}
                              </span>
                              <span className="text-muted ml-1">
                                {t('/ месяц', '/ month')}
                              </span>
                            </div>
                          ) : (
                            <div>
                              <span className="font-display font-bold text-2xl text-ink font-mono tabular-nums">
                                {formatPrice(
                                  activeComplex
                                    ? effectiveNightlyRate
                                    : nightlyUsd
                                )}
                              </span>
                              <span className="text-muted ml-1">
                                {t('/ ночь', '/ night')}
                              </span>
                            </div>
                          )}

                          {activeComplex?.rateCard?.instantBook && rails.card && modalActionMode !== 'buy' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand shrink-0">
                              <Zap className="w-3.5 h-3.5 text-ochre" />
                              {t('Мгновенное бронирование', 'Instant Book')}
                            </span>
                          )}
                        </div>

                        <CurrencyConverterWidget
                          compact
                          showRateHint
                          usdReferenceAmount={
                            modalActionMode === 'buy' && activeComplex
                              ? saleUsd
                              : modalActionMode === 'rent_long'
                                ? monthlyUsd *
                                  (activeStay ? stayDurationMonths : durationCount)
                                : nightlyFinalTotal
                          }
                        />
                      </div>

                      )}
                      {activeComplex && modalActionMode !== 'buy' && (
                        <>
                          <HybridCalendarTrustBadge
                            calendarOwnership={getEffectiveCalendarOwnership(activeComplex)}
                            slaHours={
                              activeComplex.partnerConfirmationSlaHours ??
                              commissionsRegistry?.defaultPartnerSlaHours ??
                              4
                            }
                            commissionsRegistry={commissionsRegistry}
                          />
                          {(() => {
                            const modalPromo = getBestPromoForTarget(
                              promotions,
                              activeComplex.id,
                              destinationId
                            );
                            if (!modalPromo) return null;
                            return (
                              <div className="px-3 py-2 rounded-ctl bg-gold/12 border border-ochre/30 text-xs text-ochre flex items-center justify-between gap-2">
                                <span className="font-semibold truncate">
                                  {promoBadge(modalPromo, t)}: {(lang === "ru" && modalPromo.titleRu) || modalPromo.title}
                                </span>
                                {modalPromo.discountPct ? (
                                  <span className="font-mono font-bold shrink-0">
                                    -{modalPromo.discountPct}%
                                  </span>
                                ) : null}
                              </div>
                            );
                          })()}
                        </>
                      )}

                      {/* Inputs */}
                      {modalActionMode === 'rent_short' ? (
                        <StayFields t={t} min={destinationDay(destinationId)} from={checkInDate} until={addDaysIso(checkInDate,durationCount)} guests={guestsCount} maxNights={180}
                          onArrival={handleCheckInChange} onDeparture={v=>{setCheckOutDate(v);setDurationCount(diffDays(checkInDate,v))}} onGuests={v=>setGuestsCount(Number(v))}/>
                      ) : modalActionMode !== 'buy' ? (
                        <div className="border border-ink/[0.14] rounded-card divide-y divide-ink/[0.1] bg-white">
                          <div className="grid grid-cols-2 divide-x divide-ink/[0.1]">
                            <div className="p-3">
                              <label className="text-xs uppercase tracking-wider text-muted block">
                                {t('Заезд', 'Check-in')}
                              </label>
                              <input
                                type="date"
                                aria-label={t('Заезд','Check-in')} min={destinationDay(destinationId)}
                                value={checkInDate}
                                onChange={(e) => { if (e.target.value && e.target.validity.valid) handleCheckInChange(e.target.value); }}
                                className="w-full bg-transparent text-ink font-mono mt-1 [color-scheme:light]"
                              />
                            </div>
                            <div className="p-3">
                              <label className="text-xs uppercase tracking-wider text-muted block">
                                {t('Месяцев', 'Months')}
                              </label>
                              <div className="flex items-center gap-1.5 mt-1">
                                <input
                                  type="number"
                                  min={1}
                                  aria-label={t('Месяцев','Months')}
                                  max={12}
                                  value={
                                    activeStay && modalActionMode === 'rent_long'
                                      ? stayDurationMonths
                                      : durationCount
                                  }
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 1;
                                    if (!Number.isSafeInteger(val) || val < 1 || val > (12)) return;
                                    if (activeStay && modalActionMode === 'rent_long') {
                                      setStayDurationMonths(val);
                                    } else {
                                      setDurationCount(val);
                                    }
                                  }}
                                  className="w-16 bg-mist border border-ink/[0.14] rounded px-2 py-0.5 text-ink font-mono"
                                />
                              </div>
                              <p className="text-xs text-muted font-mono mt-1">
                                {t('Выезд', 'Check-out')} {stayRange(checkInDate, activeStay ? stayDurationMonths : durationCount, 'months')?.end}
                              </p>
                            </div>
                          </div>

                          <div className="p-3 flex items-center justify-between">
                            <div>
                              <span className="text-xs uppercase tracking-wider text-muted block">
                                {t('Гости', 'Guests')}
                              </span>
                              <span className="text-ink font-medium tabular-nums">
                                {guestsCount}{' '}
                                {t('чел.', guestsCount === 1 ? 'guest' : 'guests')}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={t('Уменьшить число гостей','Remove a guest')} disabled={guestsCount<=1}
                          onClick={() => setGuestsCount((g) => Math.max(1, g - 1))}
                                className="w-11 h-11 rounded-full border border-ink/[0.18] hover:border-brand text-ink cursor-pointer"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                aria-label={t('Увеличить число гостей','Add a guest')} disabled={guestsCount>=16}
                          onClick={() => setGuestsCount((g) => Math.min(16, g + 1))}
                                className="w-11 h-11 rounded-full border border-ink/[0.18] hover:border-brand text-ink cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        activeComplex && (
                          <div className="bg-white border border-ink/[0.1] p-4 rounded-card space-y-2">
                            <div className="flex items-center justify-between text-ink">
                              <span className="text-muted">
                                {t('Форма владения', 'Ownership')}
                              </span>
                              <span className="font-medium">
                                {getOwnershipLabel(activeComplex.ownershipType, t)}
                              </span>
                            </div>
                            {activeComplex.completionQuarter && (
                              <div className="flex items-center justify-between text-ink">
                                <span className="text-muted">{t('Срок сдачи', 'Handover')}</span>
                                <span className="font-mono">{handoverLabel(activeComplex.completionQuarter, t)}</span>
                              </div>
                            )}
                          </div>
                        )
                      )}

                      {modalActionMode !== 'buy' && <GuestParty value={party} guests={guestsCount} change={setParty}/>}

                      {/* Min Nights / Capacity Warnings */}
                      {belowMinNights && (
                        <div className="p-2.5 rounded-ctl bg-ochre-50 border border-gold/40 text-ochre flex items-center justify-between gap-2">
                          <span>
                            {t(
                              `Минимальный срок проживания — ${minNightsRequired} ноч.`,
                              `Minimum stay is ${minNightsRequired} nights.`
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (modalActionMode === 'rent_long') {
                                setDurationCount(durationCount + 1);
                                setActionError(null);
                                return;
                              }
                              setDurationCount(minNightsRequired);
                              setCheckOutDate(addDaysIso(checkInDate, minNightsRequired));
                              setActionError(null);
                            }}
                            className="text-brand font-semibold underline shrink-0 cursor-pointer"
                          >
                            {modalActionMode === 'rent_long' ? t('Добавить месяц', 'Add a month') : t(`Выбрать ${minNightsRequired} ноч.`, `Set ${minNightsRequired}n`)}
                          </button>
                        </div>
                      )}

                      {aboveMaxNights && durationCount<=180 && <p role="alert" className="text-sm text-danger">{t('Максимум ночей','Maximum nights')} · {canonicalQuote.maxNightsAllowed}</p>}
                      {modalActionMode === 'rent_short' && durationCount > 180 && (
                        <p role="alert" className="text-xs text-danger">
                          {t('Выберите срок до 180 ночей или перейдите на помесячную аренду.', 'Choose up to 180 nights or a monthly rental.')}
                        </p>
                      )}
                      {exceedsGuests && (
                        <div className="p-2.5 rounded-ctl bg-ochre-50 border border-gold/40 text-ochre">
                          {t(
                            `Здесь могут остановиться до ${maxAllowedGuests} ${guestGenitive(maxAllowedGuests)}. Если мест не хватает, уточните, можно ли добавить кровать, или выберите другой вариант.`,
                            `This unit sleeps up to ${maxAllowedGuests} guests comfortably. Note extra bed needs below or pick a larger floor plan.`
                          )}
                        </div>
                      )}

                      {/* Availability Conflict & Advance Notice Warnings */}
                      {issue&&!hasUnavailableDates&&<p role="status" className="text-sm text-danger">{issueText}</p>}
                      {monthlyRange&&<p className="text-sm">{t('Выезд','Check-out')} · {monthlyRange.end}</p>}
                      {hasUnavailableDates && (
                        <div className="p-2.5 rounded-ctl bg-danger-50 border border-danger/35 text-danger flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                          <span>
                            {t(
                              `Эти даты уже заняты: ${canonicalQuote.unavailableDates.slice(0, 3).join(', ')}. Выберите свободные дни в календаре.`,
                              `Unavailable dates in range: ${canonicalQuote.unavailableDates.slice(0, 3).join(', ')}. Pick an open range in the calendar.`
                            )}
                          </span>
                        </div>
                      )}

                      {violatesAdvanceNotice && (
                        <div className="p-2.5 rounded-ctl bg-ochre-50 border border-gold/40 text-ochre">
                          {t(
                            !canonicalQuote.advanceNoticeDays ? 'Приём заявок на выбранную дату завершён.' : `До заезда должно оставаться не менее ${canonicalQuote.advanceNoticeDays} дн.`,
                            !canonicalQuote.advanceNoticeDays ? 'Booking is closed for this date.' : `Host requires at least ${canonicalQuote.advanceNoticeDays} day(s) advance notice.`
                          )}
                        </div>
                      )}

                      {/* Arrival / Inquiry Note */}
                      <div>
                        <input
                          type="text"
                          maxLength={350}
                          placeholder={
                            modalActionMode === 'buy'
                              ? t(
                                  'Удобная дата просмотра или вопросы по договору',
                                  'Preferred viewing date or legal questions...'
                                )
                              : t(
                                  'Время прилёта, трансфер, детская кроватка, другие пожелания',
                                  'Flight arrival time, crib request, or airport pickup...'
                                )
                          }
                          value={actionNotes}
                          onChange={(e) => setActionNotes(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-white border border-ink/[0.14] rounded-ctl text-ink placeholder-subtle focus:border-brand"
                        />
                      </div>

                      {activeComplex&&modalActionMode!=='buy'&&<ArrivalTerms nights={monthlyRange?.days??durationCount} property={activeComplex} date={checkInDate} unitId={selectedUnit.id} nightly={modalActionMode==='rent_short'}/>}
                      {/* Itemized Breakdown (synced with Canonical Calendar) */}
                      {hasQuote && modalActionMode === 'rent_short' && durationCount <= 180 && (
                        <div className="space-y-2 pt-2 border-t border-line text-body">
                          <div className="flex justify-between">
                            <span>
                              {formatPrice(effectiveNightlyRate)} × {durationCount}{' '}
                              {t('ноч. в среднем', 'nights on average')}
                            </span>
                            <span className="font-mono tabular-nums text-ink">
                              {formatPrice(nightlySubtotal,undefined,{exact:true})}
                            </span>
                          </div>
                          {appliedDiscountPct > 0 && (
                            <div className="flex justify-between text-confirmed font-medium">
                              <span>
                                {canonicalQuote.losDiscountType === 'quarterly'
                                  ? t('Скидка от 90 ночей', 'Quarterly stay discount')
                                  : canonicalQuote.losDiscountType === 'monthly'
                                    ? t('Скидка от 28 ночей', 'Monthly stay discount')
                                    : t('Скидка от 7 ночей', 'Weekly stay discount')}{' '}
                                ({appliedDiscountPct}%)
                              </span>
                              <span className="font-mono tabular-nums">
                                -{formatPrice(discountDollars)}
                              </span>
                            </div>
                          )}
                          {canonicalQuote.promoDiscountUsd > 0 && (
                            <div className="flex justify-between text-brand font-medium">
                              <span>
                                {canonicalQuote.promoDiscountType === 'early_bird'
                                  ? t('Скидка за раннее бронирование', 'Early-Bird discount')
                                  : t('Скидка за бронирование перед заездом', 'Last-Minute discount')}{' '}
                                ({canonicalQuote.promoDiscountPct}%)
                              </span>
                              <span className="font-mono tabular-nums">
                                -{formatPrice(canonicalQuote.promoDiscountUsd)}
                              </span>
                            </div>
                          )}
                          {canonicalQuote.extraGuestFeeTotal > 0 && (
                            <div className="flex justify-between text-body">
                              <span>
                                {t(
                                  `Дополнительные гости (+${canonicalQuote.extraGuestsCount})`,
                                  `Extra guests (+${canonicalQuote.extraGuestsCount})`
                                )}
                              </span>
                              <span className="font-mono tabular-nums">
                                +{formatPrice(canonicalQuote.extraGuestFeeTotal)}
                              </span>
                            </div>
                          )}
                          {cleaningFee > 0 && (
                            <div className="flex justify-between">
                              <span>{t('Уборка после выезда', 'Turnover cleaning')}</span>
                              <span className="font-mono tabular-nums text-ink">{formatPrice(cleaningFee)}</span>
                            </div>
                          )}
                          {canonicalQuote.securityDeposit > 0 && (
                            <div className="flex justify-between text-xs text-muted">
                              <span>{t('Возвратный залог при заезде, не входит в итог', 'Refundable deposit at check-in, not in the total')}</span>
                              <span className="font-mono tabular-nums">
                                {formatPrice(canonicalQuote.securityDeposit)}
                              </span>
                            </div>
                          )}
                          {activeComplex?.rateCard?.utilityBillingMode &&
                            activeComplex.rateCard.utilityBillingMode !== 'included' && (
                              <div className="text-xs text-muted">
                                {activeComplex.rateCard.utilityBillingMode === 'metered_electricity'
                                  ? t('Электричество оплачивается по счётчику при выезде.', 'Electricity billed by meter at check-out.')
                                  : t('Электричество и вода оплачиваются по счётчикам.', 'Electricity & water billed by meter.')}
                              </div>
                            )}
                          <div className="flex justify-between pt-2 border-t border-line font-bold text-sm text-ink">
                            <span>{t('Итого', 'Total')}</span>
                            <span className="font-mono tabular-nums">
                              {currency==='THB'&&canonicalQuote.totalThb!=null?formatThb(canonicalQuote.totalThb):formatPrice(nightlyFinalTotal,undefined,{exact:true})} {currency}
                            </span>
                          </div>
                        </div>
                      )}

                      {hasQuote && modalActionMode === 'rent_long' && (
                        <div className="flex justify-between pt-2 border-t border-line font-bold text-sm text-ink">
                          <span>
                            {t(
                              `Итого за ${activeStay ? stayDurationMonths : durationCount} мес.`,
                              `${activeStay ? stayDurationMonths : durationCount}-month lease total`
                            )}
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatPrice(
                              monthlyUsd *
                                (activeStay ? stayDurationMonths : durationCount)
                            )}{' '}
                            {currency}
                          </span>
                        </div>
                      )}

                      <RentalCheckout
                        source={modalActionMode === 'buy' ? undefined : activeComplex ? 'properties' : 'stays'}
                        item={activeComplex ?? activeStay}
                        buyerId={profile?.userId} signedIn={isAuthenticated} onSignIn={onRequireAuth}
                        busy={actionLoading || Boolean(activeStay && bookingLoading === activeStay.id)}
                        unitId={activeComplex && selectedUnit.id !== 'default' ? selectedUnit.id : undefined}
                        guestsCount={guestsCount} date={checkInDate} notes={[actionNotes.trim(), partyNote(party, guestsCount, t)].filter(Boolean).join(' · ')}
                        durationUnit={modalActionMode === 'rent_short' ? 'days' : 'months'}
                        quantity={modalActionMode === 'rent_short' || activeComplex ? durationCount : stayDurationMonths}
                        amountUsd={modalActionMode === 'rent_short'
                          ? activeComplex ? nightlyFinalTotal : Math.round(nightlyUsd * durationCount)
                          : Math.round(monthlyUsd * (activeStay ? stayDurationMonths : durationCount))}
                        invalid={!!issue || !hasQuote || belowMinNights || aboveMaxNights || violatesAdvanceNotice ||
                          hasUnavailableDates || (exceedsGuests && (activeComplex?.maxGuests != null ||
                            ('maxGuests' in selectedUnit && selectedUnit.maxGuests != null))) || (modalActionMode === 'rent_short'
                            ? durationCount > 180 : (activeStay ? stayDurationMonths : durationCount) > 12)}
                      >
                      {/* Phase 2 Online Checkout & Promo Code */}
                      {hasQuote && modalActionMode !== 'buy' && (
                        <CheckoutSettlementPanel
                          tone="light"
                          grossAmountUsd={
                            modalActionMode === 'rent_short'
                              ? (activeComplex ? nightlyFinalTotal : Math.round(nightlyUsd * durationCount))
                              : monthlyUsd *
                                (activeStay ? stayDurationMonths : durationCount)
                          }
                          paymentMethod={checkoutPaymentMethod}
                          onChangePaymentMethod={setCheckoutPaymentMethod}
                          promoCode={checkoutPromoCode}
                          onPromoChange={(code) => setCheckoutPromoCode(code)}
                          promotions={promotions}
                        />
                      )}

                      {/* Inline Error Alert */}
                      {actionError && (
                        <div className="p-3 rounded-card bg-danger-50 border border-danger/35 text-danger flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                          <span>{actionError}</span>
                        </div>
                      )}

                      {/* Auth Hint for Signed-out Guests */}
                      {!isAuthenticated && (
                        <p className="text-xs text-ochre font-medium text-center">
                          {t(
                            'Войдите, чтобы сохранить заявку и следить за её статусом в личном кабинете.',
                            'Sign in with Google in 1 click to send your booking request & track it in My Hub.'
                          )}
                        </p>
                      )}

                      {/* Primary Reserve CTA */}
                      <BookingAction t={t} signedIn={isAuthenticated} busy={actionLoading||Boolean(activeStay&&bookingLoading===activeStay.id)}
                          disabled={!!issue||(!hasQuote && !(activeComplex && modalActionMode!=='buy' && onCreateEnquiry))||exceedsGuests||belowMinNights||aboveMaxNights||violatesAdvanceNotice||hasUnavailableDates}
                          mode={modalActionMode==='buy'?'viewing':activeComplex&&!hasQuote?'request':checkoutPaymentMethod!=='card'?'invoice':activeComplex&&getEffectiveCalendarOwnership(activeComplex)==='partner_external'?'partner':'pay'}
                          hours={activeComplex?.partnerConfirmationSlaHours??commissionsRegistry?.defaultPartnerSlaHours}
                          onClick={()=>activeComplex?void handleConfirmComplexBooking():void handleConfirmSingleStayBooking()}/>

                      </RentalCheckout>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin / Owner 4-Step Property & Seasonal Rate Studio */}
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
            propertyDistricts={propertyDistricts}
            existingProjects={sourceProjects}
            onChooseExisting={setEditingComplex}
            isAdmin={isAdmin}
            initialComplex={editingComplex ? sourceProjects.find(p => p.id === editingComplex.id) ?? editingComplex : null}
            bookings={bookings}
            taxonomies={taxonomies}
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
    </section>
  );
}

function guestGenitive(count: number) {
  return count % 10 === 1 && count % 100 !== 11 ? 'гостя' : 'гостей';
}
