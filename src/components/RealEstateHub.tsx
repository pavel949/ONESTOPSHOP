import {ResortListing,StayDates} from './ResortListing'
import {Facet} from './Facet';
import {usePage} from './Storefront'
import {CatalogState} from '../domain/catalogState';
import {validPoint,mapRoute,publishedPrice,stayDisplayPrice} from '../domain/catalogPresentation';
import {shortStayMatch,hasPool} from '../domain/shortStaySearch';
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
import React, { useEffect, useMemo, useState } from 'react';

import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  MapPin,
  ShieldCheck,
  Plus,
  X,
  CheckCircle,
  KeyRound,
  Users,
  Heart,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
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
  Home,
  Palmtree,
  Landmark,
  AlertTriangle,
  ArrowUpDown,
  Compass,
  Search,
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
  ADMIN_CONTACT_EMAIL,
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
import AdminPropertyStudioModal, { StudioUnitDraft } from './AdminPropertyStudioModal';
import ProjectsDirectoryView from './ProjectsDirectoryView';
import ProjectProfilePage from './ProjectProfilePage';
import CanonicalCalendar from './CanonicalCalendar';
import { HybridCalendarTrustBadge } from './MarketplaceTrustAndPromos';
import {
  useLanguage,
  matchesBilingualQuery,
  translateAmenity,
  AppLang,
} from '../i18n';
import { handoverLabel, promoBadge } from '../utils/enumLabels';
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
    propertyId: string;
    patch: Partial<Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'rating' | 'image'>>;
    units?: StudioUnitDraft[];
    structure?: import('../services/propertyStructure').PropertyStructureInput;
  }) => Promise<void>;
  onBookStay?: (params: {
    stay: StayListing;
    durationMonths: number;
    checkInDate: string;
    notes?: string;
    totalAmountOverride?: number;
    promoCode?: string;
    discountAmount?: number;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
  }) => Promise<void>;
  onCreateEnquiry?: (params: {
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
  hubView?: 'listings' | 'projects';
  onChangeHubView?: (view: 'listings' | 'projects') => void;
  activeProjectId?: string | null;
  onSelectProjectId?: (projectId: string | null) => void;
  promotions?: PlatformPromotion[];
  commissionsRegistry?: CanonicalCommissionsRegistry;
  taxonomies?: CanonicalTaxonomiesRegistry;
  externalSearch?: HeroSearchPayload | null;
  onModeChange?:(mode:'all'|'rent_short'|'rent_long'|'buy')=>void;
  externalDealIntent?: 'all' | 'rent_short' | 'rent_long' | 'buy' | null;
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

export default function RealEstateHub({
  complexes,
  sourceProjects = complexes,
  stays,
  bookings = [],
  reviews = [],
  destinationId,
  destinationName,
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
  onSelectProjectId,
  promotions = [],
  commissionsRegistry,
  taxonomies,
  externalSearch,
  onModeChange,
  externalDealIntent,
  onOpenInvestments,
}: RealEstateHubProps) {
  const { lang, t } = useLanguage();
  const quickIds=usePage('stays').enabled;
  const catalogState=React.useContext(CatalogState);
  const { currency, formatPrice, ratesPerUsd } = useCurrency();

  const [internalHubView, setInternalHubView] = useState<'listings' | 'projects'>('listings');
  const [internalProjectId, setInternalProjectId] = useState<string | null>(null);

  const currentHubView = hubView ?? internalHubView;
  const setCurrentHubView = (next: 'listings' | 'projects') => {
    setInternalHubView(next);
    onChangeHubView?.(next);
  };

  const currentProjectId = activeProjectId !== undefined ? activeProjectId : internalProjectId;
  const setCurrentProjectId = (next: string | null) => {
    setInternalProjectId(next);
    onSelectProjectId?.(next);
  };

  const openProjectProfile = (projectId: string) => {
    setActiveComplex(null);
    setActiveStay(null);
    setCurrentHubView('projects');
    setCurrentProjectId(projectId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const destinationProjectsCount = useMemo(
    () => complexes.filter((c) => c.destinationId === destinationId).length,
    [complexes, destinationId]
  );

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

  // Airbnb top search & filters
  const [marketMode, setMarketMode] = useState<'all' | 'rent_short' | 'rent_long' | 'buy'>('all');
  const [areas,setAreas]=useState<string[]>([]);
  const [classes,setClasses]=useState<string[]>([]);
  useEffect(()=>{setAreas([]);setClasses([])},[destinationId]);
  const [searchArea, setSearchArea] = useState('');
  const [checkInDate, setCheckInDate] = useState(defaultCheckIn);
  const [checkOutDate, setCheckOutDate] = useState(defaultCheckOut);
  const [guestsCount, setGuestsCount] = useState(2);
  const [editingStay, setEditingStay] = useState(false);
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all');
  const [mapVisible,setMapVisible] = useState<boolean|null>(null);
  const [wide,setWide] = useState(false);
  useEffect(()=>{
    const screen=window.matchMedia('(min-width:1024px)');
    const resize=()=>setWide(screen.matches);
    resize();
    screen.addEventListener('change',resize);
    return ()=>screen.removeEventListener('change',resize);
  },[]);
  const [pin,setPin] = useState<string|null>(null);
  const [poolOnly,setPoolOnly] = useState(false);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [minBedrooms, setMinBedrooms] = useState(0);
  const [budgetInput, setBudgetInput] = useState('');
  const maxMonthlyBudget = Number(budgetInput) / (ratesPerUsd[currency] || 1);
  useEffect(() => setBudgetInput(''), [currency]);
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'freehold' | 'leasehold'>('all');
  const [instantBookOnly, setInstantBookOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');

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
    setAreas([]);setClasses([]);setSearchArea(externalSearch.query);
    setBudgetInput('');setOwnershipFilter('all');
    setCheckInDate(externalSearch.checkInDate);
    setCheckOutDate(externalSearch.checkOutDate);
    setDurationCount(diffDays(externalSearch.checkInDate, externalSearch.checkOutDate));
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
          minPricePerNight: Number.isFinite(c.minPricePerNight) && c.minPricePerNight>0?c.minPricePerNight:0,
          minPricePerMonth: Number.isFinite(c.minPricePerMonth) && c.minPricePerMonth>0?c.minPricePerMonth:0,
          minSalePrice: Number.isFinite(c.minSalePrice) && c.minSalePrice>0?c.minSalePrice:0,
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
      const match=shortStayMatch(item.complex,checkInDate,checkOutDate,guestsCount,minBedrooms,poolOnly,bookings);
      if(match)matches.set(item.id,match);
    }
    return matches;
  },[marketMode,unifiedItems,checkInDate,checkOutDate,guestsCount,minBedrooms,poolOnly,bookings]);
  const filteredItems = useMemo(() => {
    const list = unifiedItems.filter((item) => {
      if(areas.length&&!areas.includes(item.area))return false;
      if(classes.length&&!classes.includes(item.propertyClass))return false;
      if (searchArea.trim()) {
        const hay = `${item.propertyCode} ${item.id} ${item.title} ${item.area} ${item.developerOrBrand || ''} ${item.address || ''} ${item.propertyClass} ${item.ownershipType} ${item.description} ${item.amenities.join(' ')}`;
        if (!matchesBilingualQuery(hay, searchArea)) return false;
      }

      if (marketMode === 'all' && !item.dealModes.some(m=>m==='rent_short'||m==='rent_long')) return false;
      if (marketMode === 'rent_short') {
        if (!stayMatches.has(item.id)) return false;
      } else if (marketMode === 'rent_long') {
        if (!item.dealModes.includes('rent_long') || item.minPricePerMonth <= 0) return false;
      } else if (marketMode === 'buy') {
        // Ready homes only. Off-plan projects are sold from "Покупка недвижимости" (audit U2).
        const readyHome = item.dealModes.some((m) => m === 'buy_resale' || m === 'buy_assignment');
        if (!isForSale(item.dealModes) || !readyHome) return false;
      }

      if (categoryTab === 'villa') {
        if (item.propertyClass !== 'villa') return false;
      } else if (categoryTab === 'condo') {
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
      }else{
        if(poolOnly&&!hasPool(item.amenities))return false;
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
    poolOnly,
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

  const mapped = useMemo(()=>filteredItems.flatMap(item=>{
    if(item.kind!=='complex')return [];
    const point=item.complex.coordinates;
    return validPoint(point)
      ? [item.complex] : [];
  }),[filteredItems]);
  const split = (mapVisible ?? wide) && mapped.length>0;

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

  const openComplexPdp = async (complex: PropertyComplex) => {
    setActiveStay(null);
    const request=++unitRequest.current;
    setLoadedUnits([]);
    setUnitReadFailed(false);
    setActiveComplex(complex);
    setActiveHeroIdx(0);
    setSelectedUnitIdx(0);
    setActionSuccess(null);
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

    setLoadingUnits(true);
    try {
      const units = await fetchPropertyUnits(complex.id);
      if(request===unitRequest.current){
        const matchedId=stayMatches.get(complex.id)?.unitId;
        if(matchedId){
          const idx=units.filter(u=>u.availabilityStatus==='available'&&u.availableCount>0).findIndex(u=>u.id===matchedId);
          if(idx>=0)setSelectedUnitIdx(idx);
        }
        setLoadedUnits(units);
        setUnitReadFailed(!units.length&&!!complex.unitSummaries?.length);
      }
    } catch {
      if(request===unitRequest.current)setUnitReadFailed(true);
    } finally {
      if(request===unitRequest.current)setLoadingUnits(false);
    }
  };

  const openStayPdp = (stay: StayListing) => {
    setActiveComplex(null);
    setActiveStay(stay);
    setActiveHeroIdx(0);
    setActionSuccess(null);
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
    activeComplex && unitReadFailed?t('Не удалось проверить наличие.','Could not verify availability.'):t('Чтобы узнать цену, свяжитесь с менеджером.', 'No price listed. Ask the manager for a quote.');

  // Canonical Airbnb pricing & live availability quote (synced with platform calendar + bookings)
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
      selectedUnit.id==='default'?undefined:selectedUnit.id,selectedUnit,activeComplex.rateCard?.dateOverrides,inventory?.locked):null;
  const issueText=issue==='loading'?t('Проверяем варианты…','Checking units…'):
    issue==='read'?t('Не удалось проверить наличие. Откройте карточку заново.','Could not verify units. Reopen the listing.'):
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
      setActionError(missingQuote);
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
        const buyMode = activeComplex.dealModes.includes('buy_new') ? 'buy_new' : activeComplex.dealModes.includes('buy_assignment') && !activeComplex.dealModes.includes('buy_resale') ? 'buy_assignment' : 'buy_resale';
        await onSubmitComplexPurchase({
          complex: activeComplex,
          unitName: selectedUnit.name,
          salePrice: saleUsd,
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
          notes: `${actionNotes}${guestsCount ? ` (${guestsCount} guests)` : ''}`.trim(),
          ...(activePromo ? { promoId: activePromo.id } : {}),
          ...(promoDiscountAmount > 0 ? { promoDiscountAmount } : {}),
          ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.paymentReference,
          receiptNumber: payment.receiptNumber,
        });
        setActionSuccess(
          payment.invoiceStatus === 'unpaid'
            ? t(
                `Счёт № ${payment.receiptNumber} на $${netTotal} доступен в личном кабинете. Он ещё не оплачен.`,
                `Invoice ${payment.receiptNumber} ($${netTotal}) is in your account. Payment is still pending.`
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
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!onCreateEnquiry) return;
    setActionLoading(true);
    try {
      const code = getPropertyDisplayCode(activeComplex);
      await onCreateEnquiry({
        enquiryType: 'property_question',
        subjectTitle: `[${code}] ${activeComplex.title}`,
        propertyId: activeComplex.id,
        propertyCode: code,
        unitName: selectedUnit.name,
        targetOwnerId: activeComplex.ownerId,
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
        t(
          `Вопрос об объекте ${code} отправлен. Ответ можно посмотреть в личном кабинете. Также можно написать нам в WhatsApp по номеру ${ADMIN_WHATSAPP_DISPLAY}.`,
          `Your question about ${code} has been sent to our desk (${ADMIN_CONTACT_EMAIL}). Track replies in My Hub or message us directly on WhatsApp ${ADMIN_WHATSAPP_DISPLAY}.`
        )
      );
      setQuestionText('');
    } catch (err: unknown) {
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
        ? nightlyFinalTotal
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
      const computedMonthlyEquiv = isShort
        ? Math.max(1, Math.round(payment.netAmountUsd / Math.max(1, Math.ceil(durationCount / 30))))
        : activeStay.pricePerMonth;
      await onBookStay({
        stay: isShort ? { ...activeStay, pricePerMonth: computedMonthlyEquiv } : activeStay,
        durationMonths: isShort ? 1 : stayDurationMonths,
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
      setActionSuccess(
        payment.invoiceStatus === 'unpaid'
          ? t(
              `Бронирование оформлено. В личном кабинете доступен счёт № ${payment.receiptNumber}. Он ещё не оплачен.`,
              `Invoice ${payment.receiptNumber} is in your account. Payment is still pending.`
            )
          : t(
              `Бронь подтверждена. Номер квитанции — ${payment.receiptNumber}. Подробности смотрите в личном кабинете.`,
              `Residence reserved (Receipt ${payment.receiptNumber}). Coordinate arrival transfer or cleaning anytime in My Hub.`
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
    setPoolOnly(false);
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

  const hasActiveFilters = poolOnly || checkInDate!==defaultCheckIn || checkOutDate!==defaultCheckOut ||
    areas.length>0 || classes.length>0 || Boolean(searchArea.trim()) ||
    marketMode !== 'all' ||
    categoryTab !== 'all' ||
    guestsCount !== 2 ||
    sortBy !== 'recommended' ||
    minBedrooms > 0 ||
    maxMonthlyBudget > 0 ||
    ownershipFilter !== 'all' ||
    instantBookOnly;

  const activeFiltersCount = Number(areas.length>0)+Number(classes.length>0)+Number(categoryTab!=='all') + Number(poolOnly) +
    (minBedrooms > 0 ? 1 : 0) +
    (maxMonthlyBudget > 0 ? 1 : 0) +
    (ownershipFilter !== 'all' ? 1 : 0) +
    (instantBookOnly ? 1 : 0);

  const pdpTitle = activeComplex?.title || activeStay?.title || '';
  const pdpArea = activeComplex?.area || activeStay?.area || '';
  const pdpRating = activeComplex?.rating || activeStay?.rating || 0;
  const pdpGallery = activeComplex
    ? listingPhotos(activeComplex)
    : activeStay
      ? resolvePropertyGallery(activeStay.id, activeStay.area, activeStay.destinationId)
      : [];

  const resortId='layantara-villa-resort'
  const dates={from:checkInDate,until:checkOutDate,guests:guestsCount,bedrooms:minBedrooms}
  const compatible=(v:string)=>/bang[ -]?tao|layan|thep krasattri|банг[ -]?тао|лаян/i.test(v)
  const showResort=destinationId==='phuket'&&['all','rent_short'].includes(marketMode)&&['all','villa','hotel','resort'].includes(categoryTab)&&!instantBookOnly&&!maxMonthlyBudget&&minBedrooms<=3&&(!areas.length||areas.some(compatible))&&(!classes.length||classes.some(c=>/villa|hotel|resort|вилл|отель/i.test(c)))&&(!searchArea.trim()||compatible(searchArea)||'layantara villa resort лайантара лаянтара виллы'.includes(searchArea.trim().toLowerCase()))&&!filteredItems.some(x=>x.kind==='complex'&&x.complex.id===resortId)
  const resortCard=showResort?<ResortListing t={t} dates={dates} open={()=>openProjectProfile(resortId)}/>:null
  if(reference&&(!selectedFullProject||currentProjectId===resortId))return <StayDates.Provider value={dates}><div key={reference.item.id}><ResidenceLanding item={reference.item} back={()=>{setCurrentProjectId(null);setCurrentHubView('projects');window.scrollTo(0,0)}}/></div></StayDates.Provider>;
  if (selectedFullProject) {
    return (
      <section
        key={selectedFullProject.id}
        aria-label={t('О жилом комплексе', 'Residential Project Profile')}
        className="bg-white text-ink rounded-3xl p-5 md:p-7 border border-line shadow-[0_8px_30px_rgba(20,23,26,0.08)]"
      >
        <ProjectProfilePage
          project={selectedFullProject}
          bookings={bookings}
          destinationName={destinationName}
          isAuthenticated={isAuthenticated}
          isAdmin={isAdmin}
          profile={profile}
          isSaved={savedIds.includes(selectedFullProject.id)}
          onToggleSave={onToggleSave ? () => onToggleSave(selectedFullProject.id) : undefined}
          onBack={() => {
            setCurrentProjectId(null);
            setCurrentHubView('projects');
          }}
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
          )}
        </AnimatePresence>
      </section>
    );
  }

  return (
    <section
      className="space-y-2 sm:space-y-3 text-[#172321]"
      aria-label={t('Каталог недвижимости', 'Real Estate Marketplace')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{marketMode==='buy'?t('Покупка недвижимости','Homes for sale'):t('Аренда жилья','Stays')}
          <span className="block sm:inline sm:ml-3 text-sm font-normal text-[#596966]">{destinationName}</span>
        </h1>
        <button type="button" className="min-h-11 px-3 rounded-xl text-[#075E59] bg-[#EAF5F2] text-sm font-semibold"
          onClick={()=>{setCurrentProjectId(null);setCurrentHubView(currentHubView==='projects'?'listings':'projects')}}>
          {currentHubView==='projects'?t('Объявления','Listings'):t('Комплексы','Projects')}
        </button>
        {canPublish && (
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
            className="px-4 py-2 bg-white border border-ink/[0.14] hover:border-[#075E59] text-ink hover:text-[#075E59] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{t('Разместить объект', 'List Property')}</span>
          </button>
          )}
      </div>
      {currentHubView==='listings' && <div role="group" aria-label={t('Тип сделки','Transaction')}
        className="flex gap-1 rounded-xl bg-[#F3F6F5] p-1 text-xs sm:text-sm font-semibold lg:max-w-2xl">
        {(['all','rent_short','rent_long','buy'] as const).map((id,i)=>(
          <button type="button" key={id} aria-pressed={marketMode===id}
            onClick={()=>{setEditingStay(false);setMarketMode(id);onModeChange?.(id);setCategoryTab('all');setBudgetInput('');setOwnershipFilter('all');setInstantBookOnly(false)}}
            className="flex-1 min-h-10 rounded-lg text-[#596966] aria-pressed:bg-white aria-pressed:shadow-sm aria-pressed:text-[#075E59]">
            {t(['Все','Посуточно','Помесячно','Купить'][i],['All','Nightly','Monthly','Buy'][i])}
          </button>))}
      </div>}
      {currentHubView === 'projects' ? (
        <div className="bg-transparent">
          {resortCard}
          <ProjectsDirectoryView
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

      {/* Compact District & Filter Toolbar (Hero owns the primary search capsule) */}
      <div className="space-y-1 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-3 lg:space-y-0 lg:[&>*]:col-span-full">
      {showFiltersPanel && <div id="stay-categories">
      <div className="flex flex-wrap items-center gap-1 border-b border-line">
        {[
          { id: 'all' as CategoryTab, label: t('Все объекты', 'All Homes'), icon: Sparkles },
          {
            id: 'hotel' as CategoryTab, label: t('Отели','Hotels'), icon: Building2,
          },
          {
            id: 'resort' as CategoryTab, label: t('Курорты','Resorts'),
            icon: Building2,
          },
          { id: 'villa' as CategoryTab, label: t('Виллы', 'Private Villas'), icon: Palmtree },
          { id: 'condo' as CategoryTab, label: t('Кондоминиумы и апартаменты', 'Condos & Suites'), icon: Home },
          { id: 'buy_new' as CategoryTab, label: t('Новостройки', 'New Builds'), icon: KeyRound },
          { id: 'buy_resale' as CategoryTab, label: t('Вторичный рынок', 'Resale Homes'), icon: Landmark },
          {
            id: 'land_townhouse' as CategoryTab,
            label: t('Таунхаусы и участки', 'Townhouses & Land'),
            icon: MapPin,
          },
          ...(taxonomies?.propertyClasses || [])
            .filter(
              (c) =>
                !['hotel', 'resort', 'villa', 'condo', 'serviced_apartment', 'townhouse', 'land'].includes(
                  c.id
                )
            )
            .map((c) => ({
              id: c.id as CategoryTab,
              label: lang === 'ru' ? c.labelRu : c.labelEn,
              icon: Building2,
            })),
        ].map((cat) => {
          const Icon = cat.icon;
          const active = categoryTab === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if(cat.id==='buy_new' && onOpenInvestments){onOpenInvestments();return}
                if(cat.id==='buy_resale'){setMarketMode('buy');onModeChange?.('buy');setInstantBookOnly(false);setBudgetInput('')}
                setClasses([]);setCategoryTab(active?'all':cat.id)
              }}
              className={`min-h-11 px-2 flex items-center gap-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#075E59] text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <Icon
                className={`w-4 h-4 ${active ? 'text-[#075E59]' : 'text-[#8A929A]'}`}
                strokeWidth={1.6}
              />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div></div>}

        <div className="flex items-center gap-2 lg:!col-span-1">
          {/* Inline District / Keyword Filter */}
          <div className="flex-1 min-w-0 min-h-11 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F7F8F6] border border-line focus-within:border-[#075E59] transition-colors">
            <Search className="w-3.5 h-3.5 text-[#075E59] shrink-0" strokeWidth={1.75} />
            <input
              id="re-search-where"
              type="text"
              aria-label={t('Поиск по району или номеру объекта', 'Filter by district or property ID')}
              placeholder={t(
                'Район или код',
                'Area or ID'
              )}
              value={searchArea}
              onChange={(e) => setSearchArea(e.target.value)}
              className="min-w-0 w-full bg-transparent text-base sm:text-sm text-ink placeholder-[#8A929A] outline-none"
            />
            {searchArea && (
              <button
                type="button"
                onClick={() => setSearchArea('')}
                aria-label={t('Очистить поиск', 'Clear search')}
                className="text-[#8A929A] hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Expandable Filters Drawer Toggle */}
          <button
            type="button"
            onClick={() => setShowFiltersPanel((v) => !v)}
            aria-expanded={showFiltersPanel}
            aria-controls="stay-categories stay-more-filters"
            className={`min-h-11 px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              showFiltersPanel || activeFiltersCount > 0
                ? 'border-[#075E59] bg-[#075E59]/10 text-[#075E59]'
                : 'border-line bg-[#F7F8F6] text-ink hover:border-[#075E59]/40'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>
              {t('Фильтры', 'Filters')}
              {activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 text-xs font-semibold lg:!col-span-1">
          {/* Keep the active criteria visible even when the home search is unmounted. */}
          <button
            type="button"
            hidden={marketMode==='buy'} onClick={() => setEditingStay(open => !open)}
            aria-expanded={editingStay}
            aria-controls="stay-criteria"
            className="col-span-2 min-w-0 justify-center sm:flex-none min-h-11 inline-flex items-center gap-1.5 px-2 py-2 rounded-xl bg-[#F7F8F6] border border-line hover:border-[#075E59]/40 text-xs text-ink cursor-pointer transition-colors"
            title={t('Изменить даты и число гостей', 'Edit dates and guests')}
          >
            <Calendar className="w-3.5 h-3.5 text-[#075E59]" strokeWidth={1.75} />
            <span className="tabular-nums">
              {marketMode==='rent_short'?<>{checkInDate.slice(5).split('-').reverse().join('.')} → {checkOutDate.slice(5).split('-').reverse().join('.')}</>:t('Проверить даты','Check dates')}
            </span>
            <span className="text-muted">·</span>
            <span className="tabular-nums">
              {guestsCount} {t('гост.', guestsCount === 1 ? 'guest' : 'guests')}
            </span>
          </button>

          {(quickIds.includes('pool')||poolOnly)&&<button type="button" aria-pressed={poolOnly} onClick={()=>setPoolOnly(!poolOnly)}
            className="min-h-11 rounded-full px-3 border border-[#E2E8E5] aria-pressed:bg-[#075E59] aria-pressed:text-white">{t('Бассейн','Pool')}</button>}
          {(quickIds.includes('bedrooms')||minBedrooms>=2)&&<button type="button" aria-pressed={minBedrooms>=2} onClick={()=>setMinBedrooms(minBedrooms>=2?0:2)}
            className="min-h-11 rounded-full px-3 border border-[#E2E8E5] aria-pressed:bg-[#075E59] aria-pressed:text-white">{t('2+ спальни','2+ bedrooms')}</button>}
        </div>
        <div id="stay-criteria" hidden={!editingStay||marketMode==='buy'}>
          {marketMode!=='rent_short'&&<p className="px-2 pt-2 text-xs text-muted">{t('При выборе дат покажем посуточные варианты на весь срок.','Choosing dates shows nightly stays for the entire period.')}</p>}
          <div className="grid gap-2 p-2 text-xs sm:grid-cols-3">
            <label>
              {t('Заезд', 'Check-in')}
              <input className="block w-full min-w-0 rounded-lg border p-2" type="date" value={checkInDate}
                min={destinationDay(destinationId)}
                onChange={e => { if (e.target.value && e.target.validity.valid) {useNightlyDates();handleCheckInChange(e.target.value);} }} />
            </label>
            <label>
              {t('Выезд', 'Check-out')}
              <input className="block w-full min-w-0 rounded-lg border p-2" type="date" value={checkOutDate}
                min={addDaysIso(checkInDate, 1)} max={addDaysIso(checkInDate, 180)}
                onChange={e => {
                  const end = e.target.value;
                  if (!end || !e.target.validity.valid) return;
                  useNightlyDates();setCheckOutDate(end);
                  if (modalActionMode === 'rent_short') setDurationCount(diffDays(checkInDate, end));
                }} />
            </label>
            <label>
              {t('Гости', 'Guests')}
              <select className="block w-full rounded-lg border p-2" value={guestsCount}
                onChange={e => setGuestsCount(Number(e.target.value))}>
                {Array.from({ length: 16 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div id="stay-more-filters" className="contents">
        {(showFiltersPanel||areas.length>0||classes.length>0)&&<div className="flex flex-wrap items-start gap-2">
          <Facet title={t('Район','Area')} items={neighborhoodSuggestions.map(a=>[a,a])} values={areas} change={setAreas}/>
          <Facet title={t('Тип жилья','Property type')} items={unifiedItems.map(({propertyClass:c})=>[c,t(getClassLabel(c,'ru',taxonomies),getClassLabel(c,'en',taxonomies))])} values={classes} change={v=>{setCategoryTab('all');setClasses(v)}}/>
        </div>}
        {/* Expandable Filters Drawer */}
        <AnimatePresence>
          {showFiltersPanel && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-line"
            >
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs bg-[#F7F8F6]/70 rounded-b-xl">
                <div>
                  <span className="text-muted font-medium block mb-2">
                    {t('Минимум спален', 'Minimum Bedrooms')}
                  </span>
                  <div className="flex gap-1.5">
                    {[0, 1, 2, 3, 4].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setMinBedrooms(b)}
                        className={`px-3 py-1.5 rounded-lg border font-mono cursor-pointer transition-colors ${
                          minBedrooms === b
                            ? 'bg-[#075E59] text-white border-[#075E59] font-semibold'
                            : 'bg-white border-line text-ink hover:border-[#075E59]'
                        }`}
                      >
                        {b === 0 ? t('Все', 'Any') : `${b}+`}
                      </button>
                    ))}
                  </div>
                </div>

                {marketMode!=='buy' && <label className="block text-muted font-medium">
                  {marketMode==='rent_short'?t('Средняя цена за ночь до','Max average nightly cost'):t('Цена за месяц до','Max monthly price')} ({currency})
                  <input type="number" min="0" step="any" inputMode="decimal"
                    value={budgetInput} placeholder={t('Любой бюджет','Any budget')}
                    onChange={e=>setBudgetInput(e.target.valueAsNumber<0?'':e.target.value)}
                    className="block w-full min-h-11 mt-2 px-3 py-2 bg-white border border-line rounded-lg text-base text-ink" />
                </label>}

                {marketMode==='buy'&&<div>
                  <span className="text-muted font-medium block mb-2">
                    {t('Форма владения', 'Ownership Structure')}
                  </span>
                  <select
                    value={ownershipFilter}
                    onChange={(e) =>
                      setOwnershipFilter(e.target.value as 'all' | 'freehold' | 'leasehold')
                    }
                    className="w-full px-3 py-2 bg-white border border-line rounded-lg text-ink"
                  >
                    <option value="all">{t('Любая форма владения', 'Any ownership')}</option>
                    <option value="freehold">{t('Право собственности (Freehold)', 'Freehold')}</option>
                    <option value="leasehold">{t('Долгосрочная аренда (Leasehold)', 'Leasehold')}</option>
                  </select>
                </div>}

                <div className="flex items-end justify-between gap-3">
                  {marketMode!=='buy'&&<label className="flex items-center gap-2 cursor-pointer text-ink font-medium">
                    <input
                      type="checkbox"
                      checked={instantBookOnly}
                      onChange={(e) => setInstantBookOnly(e.target.checked)}
                      className="w-4 h-4 accent-[#075E59]"
                    />
                    <span>{t('Мгновенное бронирование', 'Instant Book only')}</span>
                  </label>}
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[#075E59] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {t('Сбросить фильтры', 'Clear filters')}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        </div>
      </div>

      {/* Results Toolbar: Count, Season Tag & Sort */}
      {onOpenInvestments && (marketMode === 'buy' || categoryTab === 'buy_new') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#075E59]/20 bg-[#075E59]/5 px-4 py-3 text-sm">
          <span className="text-ink">
            {t(
              'Здесь собраны предложения готового жилья. В разделе покупки можно сравнить новостройки, застройщиков и графики платежей.',
              'These homes are ready to move into. Explore new developments, developers and payment plans in the buying section.'
            )}
          </span>
          <button
            type="button"
            onClick={onOpenInvestments}
            className="rounded-lg bg-[#075E59] px-3 py-1.5 text-xs font-semibold text-white"
          >
            {t('Перейти к покупке недвижимости', 'Browse properties for sale')}
          </button>
        </div>
      )}

      {catalogState!=='ready'?<div className="rounded-xl border p-4" role="status">{catalogState==='loading'?t('Загружаем жильё…','Loading homes…'):t('Не удалось проверить цены и наличие. Повторите загрузку каталога.','Prices and availability could not be checked. Retry loading the catalogue.')}</div>:<>
      <div
        id="real-estate-results"
        className="flex flex-wrap items-center justify-between gap-1 text-xs text-[#596966] scroll-mt-24"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-ink font-semibold tabular-nums">
            {t('Найдено','Results')} · {filteredItems.length+Number(showResort)}
          </span>

          {hasActiveFilters && (
            <>
              <span>·</span>
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-[#075E59] font-semibold hover:underline cursor-pointer"
              >
                {t('Сбросить фильтры', 'Clear filters')}
              </button>
            </>
          )}
        </div>

          {mapped.length>0 && <button type="button" aria-label={split?t("Скрыть карту","Hide map"):t("На карте","Map")} aria-pressed={split} onClick={()=>setMapVisible(!split)}
            className="order-last ml-auto inline-flex gap-1 items-center min-h-11 text-[#075E59]"><MapPin size={16}/>{split?t('Скрыть карту','Hide map'):t('На карте','Map')}</button>}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-h-11 min-w-11 flex items-center justify-center gap-2">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#075E59]" strokeWidth={1.75} />
            <label htmlFor="re-sort-select" className="sr-only">
              {t('Сортировка', 'Sort by')}
            </label>
            <select
              id="re-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="max-sm:max-w-32 max-sm:min-h-11 bg-white border border-line rounded-lg px-2.5 py-1.5 text-xs text-ink font-medium cursor-pointer"
            >
              <option value="recommended">{t('Рекомендуем', 'Recommended')}</option>
              <option value="price_asc">{t('Сначала дешевле', 'Price: Low to High')}</option>
              <option value="price_desc">{t('Сначала дороже', 'Price: High to Low')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Unified Warm Resort Listing Grid */}
      {resortCard}
      {filteredItems.length === 0 && showResort?null:filteredItems.length === 0 ? (
        <div className="bg-mist border border-line rounded-[20px] p-5 sm:p-8 text-center space-y-3">
          <Building2 className="w-8 h-8 text-[#8A929A] mx-auto" strokeWidth={1.5} />
          <p className="text-sm font-semibold text-ink">
            {!unifiedItems.length?t(`${destinationName} — здесь пока нет опубликованных объектов. Вы можете оставить заявку на подбор жилья.`,`No homes published in ${destinationName} yet. You can request a home search.`):t(
              `${destinationName} — подходящих объектов нет. Попробуйте изменить даты или снять часть фильтров.`,
              `No homes match your current search in ${destinationName}.`
            )}
          </p>
          {!!unifiedItems.length&&<button
            type="button"
            onClick={resetAllFilters}
            className="px-4 py-2 bg-[#075E59] hover:bg-brand-hover text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
          >
            {t('Показать все объекты', 'Show All Listings')}
          </button>}

          <Discover initial="homes"/>
          <SearchAssistance destinationId={destinationId} key={JSON.stringify([profile?.userId, destinationId, marketMode])} type={marketMode==='buy'?'purchase_inquiry':'booking_inquiry'} topic={t('Подбор жилья','Home search')+' · '+destinationName}
            criteria={[marketMode==='buy'?t('Покупка','Buy'):marketMode==='rent_short'?t('Краткосрочная аренда','Short stay'):marketMode==='rent_long'?t('Долгосрочная аренда','Long stay'):'',searchArea.trim(),minBedrooms?t('Спален от','Min bedrooms')+' '+minBedrooms:'',marketMode==='buy'?'':checkInDate+' — '+checkOutDate,marketMode==='buy'?'':t('Гостей','Guests')+' · '+guestsCount]}
            authenticated={isAuthenticated} login={onRequireAuth} send={onCreateEnquiry}/>
        </div>
      ) : (
        <div className={split?'grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-5':''}>
          {split && <aside aria-label={t('Карта результатов','Results map')} className="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-24 min-w-0">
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
              onOpenProject={id=>{const project=mapped.find(p=>p.id===id);if(project)void openComplexPdp(project)}}/>
            <p className="text-xs text-[#596966] py-2">{t('С координатами','With coordinates')} · {mapped.length} / {filteredItems.length}</p>
          </aside>}
          <div className={'grid items-start grid-cols-1 sm:grid-cols-2 gap-4 min-w-0 '+(split?'lg:col-start-1 lg:row-start-1':'lg:grid-cols-3')}>
          {filteredItems.map((original) => {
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

            const showSalePrice =
              !match && item.minSalePrice > 0 &&
              (marketMode === 'buy' ||
                categoryTab === 'buy_new' ||
                categoryTab === 'buy_resale' ||
                (item.minPricePerNight === 0 && item.minPricePerMonth === 0));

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
                className="group min-w-0 data-[selected=true]:ring-2 data-[selected=true]:ring-[#075E59] cursor-pointer flex flex-col justify-between rounded-2xl bg-white border border-line shadow-[0_2px_12px_rgba(20,23,26,0.04)] hover:shadow-[0_12px_28px_rgba(20,23,26,0.09)] hover:border-ink/[0.15] overflow-visible transition-all duration-200"
              >
                <div>
                  {/* Carousel Media Container */}
                  <div className="w-full bg-wash relative overflow-hidden rounded-t-2xl [&:has(>img)]:aspect-video sm:[&:has(>img)]:aspect-[4/3] [&>div:first-child]:h-24 [&>div:first-child]:pt-10 [&>div:first-child]:flex-row [&:not(:has(>img))>.pointer-events-none]:hidden">
                    <PropertyMedia
                      id={item.id}
                      photos={currentPhoto ? [currentPhoto, ...item.gallery.filter(url => url !== currentPhoto)] : []}
                      title={item.title}
                      area={item.area}
                      destinationId={destinationId}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />

                    <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/45 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/45 to-transparent" />

                    {/* Top Left: Single Max Tag */}
                    {cornerTag && (
                      <span
                        className={`absolute top-3 left-3 px-2.5 py-1 rounded-full backdrop-blur-md text-[11px] font-semibold border ${
                          cardPromo
                            ? 'bg-[#C89B3C] text-[#172321] border-[#C89B3C]'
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
                          className="px-2.5 py-1 rounded-full bg-white/92 hover:bg-[#075E59] text-ink hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 border border-white/60 transition-colors cursor-pointer shadow-xs"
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
                                ? 'fill-rose-500 text-rose-500'
                                : 'text-ink hover:text-rose-500'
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
                        {item.area} · {t(getClassLabel(item.propertyClass,'ru',taxonomies),getClassLabel(item.propertyClass,'en',taxonomies))}
                      </span>
                      {item.rating > 0 && (<span className="inline-flex items-center gap-1 text-ink font-semibold tabular-nums shrink-0">
                        <Star className="w-3.5 h-3.5 fill-[#C89B3C] text-[#C89B3C]" />
                        {item.rating.toFixed(1)}
                      </span>)}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-card min-w-0 text-[#172321] group-hover:text-[#075E59] transition-colors">
                        <button type="button" className="text-left line-clamp-2 break-words">{item.title}</button>
                      </h3>
                    </div>

                    <div>
                      {match ? <div className="space-y-1">
                        <strong>{stayDisplayPrice(match,currency,usd=>formatPrice(usd,undefined,{exact:true}))}</strong>
                        <p className="text-xs text-muted">{t('За весь период','Entire stay')} · {match.nights} {t('ноч.','nights')}</p>
                      </div> : selling && !showSalePrice ? <span>{offerLabel}</span> : !showSalePrice && !(item.minPricePerMonth > 0 || (marketMode !== 'rent_long' && item.minPricePerNight > 0)) ? (
                        <span>{t('О комплексе', 'Project details')}</span>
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

                    <p className="text-sm text-[#596966] tabular-nums">
                      {[item.bedrooms>0 && t('Спален: ','Bedrooms: ')+item.bedrooms,
                        item.maxGuests>0 && t('Гостей: ','Guests: ')+item.maxGuests,
                        item.areaSqm>0 && item.areaSqm+t(' м²',' m²')].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-xs text-[#8A929A] truncate">
                      {item.highlights[0]
                        ? translateAmenity(item.highlights[0], lang)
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
                      <span className="text-[10px] font-mono text-[#8A929A] break-all">
                        {item.propertyCode}
                      </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.kind === 'complex' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openProjectProfile(item.complex.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#F7F8F6] border border-ink/[0.1] hover:border-[#075E59] text-[11px] font-medium text-muted hover:text-[#075E59] transition-colors cursor-pointer"
                      >
                        {t('О комплексе', 'Project details')}
                      </button>
                    )}
                    <button type="button" className="min-h-11 px-2 text-xs font-semibold text-[#075E59] group-hover:underline">
                      {item.kind==='complex'?t('Варианты жилья','View homes'):t('Подробнее','View details')}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
          </div>
        </div>
      )}
      </>}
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
                  <h2 className="text-panel md:text-[32px] md:leading-10 md:tracking-[-0.4px] text-ink">
                    {pdpTitle}
                  </h2>
                  <p className="text-xs text-muted mt-0.5 flex flex-wrap items-center gap-2">
                    {pdpRating > 0 && (<span className="inline-flex items-center gap-1 text-ink font-semibold">
                      <Star className="w-3.5 h-3.5 fill-[#C89B3C] text-[#C89B3C]" />
                      {pdpRating.toFixed(1)}
                    </span>)}
                    <span>·</span>
                    <span>
                      {pdpArea}, {destinationName}
                    </span>
                    {activeComplex && (
                      <>
                        <span>·</span>
                        <span className="font-mono font-semibold text-ochre">
                          ID: {getPropertyDisplayCode(activeComplex)}
                        </span>
                        {modalActionMode==='buy'&&<span>{getOwnershipLabel(activeComplex.ownershipType, t)}</span>}
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {activeComplex && (
                    <button
                      type="button"
                      onClick={() => openProjectProfile(activeComplex.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#075E59]/10 border border-[#075E59]/25 hover:bg-[#075E59] text-[#075E59] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>{t('Подробнее', 'Full property profile')}</span>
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
                        className="px-3 py-1.5 rounded-lg bg-white border border-ink/[0.14] hover:border-[#075E59] text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#075E59]" />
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
                    className="p-2 text-muted hover:text-ink rounded-lg hover:bg-wash cursor-pointer"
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
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {onGoToMyHub && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveComplex(null);
                          setActiveStay(null);
                          setActionSuccess(null);
                          onGoToMyHub();
                        }}
                        className="px-5 py-2.5 bg-[#075E59] hover:bg-brand-hover text-white font-semibold text-xs rounded-xl cursor-pointer"
                      >
                        {t('Перейти в личный кабинет', 'Open in My Hub')}
                      </button>
                    )}
                    <a
                      href={buildAdminWhatsAppUrl(
                        `Hello! Enquiry regarding ${activeComplex ? `[${getPropertyDisplayCode(activeComplex)}] ` : ''}${pdpTitle} (${checkInDate} · ${guestsCount} guests).`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 bg-[#ECF7F2] border border-confirmed/30 hover:bg-[#DCF0E7] text-confirmed font-semibold text-xs rounded-xl inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <a
                      href={buildAdminMailtoUrl(
                        `Enquiry: ${activeComplex ? `[${getPropertyDisplayCode(activeComplex)}] ` : ''}${pdpTitle}`,
                        `Hello,\n\nI submitted a request for ${pdpTitle} (Check-in: ${checkInDate}, Guests: ${guestsCount}).\n\nThank you!`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 bg-[#F7F8F6] border border-ink/[0.14] hover:border-[#075E59] text-ink font-medium text-xs rounded-xl inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#075E59]" />
                      <span>{ADMIN_CONTACT_EMAIL}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveComplex(null);
                        setActiveStay(null);
                        setActionSuccess(null);
                      }}
                      className="px-5 py-2.5 bg-white border border-ink/[0.14] hover:border-ink/30 text-ink font-medium text-xs rounded-xl cursor-pointer"
                    >
                      {t('Продолжить поиск', 'Continue Browsing')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 md:p-8 space-y-8">
                  {/* 5-Photo Bento Gallery Mosaic */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2 rounded-[20px] overflow-hidden">
                    <div className={'md:row-span-2 aspect-[4/3] md:aspect-auto md:h-[440px] bg-[#F7F8F6] relative '+(pdpGallery.length<2?'md:col-span-4':'md:col-span-2')}>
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
                      {pdpGallery.map((_,idx)=><button key={idx} type="button" aria-label={t('Фото ','Photo ')+(idx+1)}
                        aria-pressed={idx===activeHeroIdx} onClick={()=>setActiveHeroIdx(idx)}
                        className="min-w-11 min-h-11 rounded-xl bg-[#EAF5F2] aria-pressed:bg-[#075E59] aria-pressed:text-white">{idx+1}</button>)}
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
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 rounded-2xl p-4 bg-mist border border-line text-sm text-ink">
                        {Boolean(selectedUnit.bedrooms) && <span className="inline-flex items-center gap-1.5">
                          <BedDouble className="w-4 h-4 text-[#075E59]" />
                          {selectedUnit.bedrooms} {t('спальн.', 'Bedrooms')}
                        </span>}
                        {Boolean(selectedUnit.bathrooms) && <span className="inline-flex items-center gap-1.5">
                          <Bath className="w-4 h-4 text-[#075E59]" />
                          {selectedUnit.bathrooms} {t('ванн.', 'Bathrooms')}
                        </span>}
                        {Boolean(statedGuests) && <span className="inline-flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-[#075E59]" />
                          {t(`До ${maxAllowedGuests} гостей`, `Up to ${maxAllowedGuests} Guests`)}
                        </span>}
                        {Boolean(selectedUnit.areaSqm) && <span className="inline-flex items-center gap-1.5 font-mono">
                          <Maximize2 className="w-4 h-4 text-[#075E59]" />
                          {selectedUnit.areaSqm} {t('м²', 'm²')}
                        </span>}
                      </div>

                      {/* Warm Local Team Host Guarantee */}
                      <div className="bg-[#ECF7F2] border border-confirmed/25 rounded-2xl p-4 flex items-start gap-3.5">
                        <ShieldCheck className="w-5 h-5 text-confirmed shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold text-sm text-ink block">
                            {t(
                              'Помощь на месте',
                              'Hosted & managed by our on-island team'
                            )}
                          </span>
                          <p className="text-[#424950] mt-0.5 leading-relaxed">
                            {t(
                              'У команды на месте можно уточнить порядок заселения и регистрации по месту пребывания (TM30), а также задать вопросы о проживании.',
                              'Unlike unmanned OTA listings, our local team welcomes you at check-in, files your TM30 address registration, and provides 24/7 maintenance and emergency care.'
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-sm text-[#424950] leading-relaxed">
                        {activeComplex?.description || activeStay?.description}
                      </p>

                      {/* Multi-Unit / Suite Selector (when Complex) */}
                      {activeComplex && unitOptions.length > 0 && (
                        <div className="space-y-3 pt-2 border-t border-line">
                          <div className="flex items-center justify-between">
                            <h3 className="text-card text-ink">
                              {t('Выберите планировку', 'Choose Your Suite or Floor Plan')}
                            </h3>
                            {loadingUnits && (
                              <span className="text-muted">
                                {t('Проверяем наличие…', 'Refreshing availability...')}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {unitOptions.map((u, idx) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => setSelectedUnitIdx(idx)}
                                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                  selectedUnitIdx === idx
                                    ? 'border-[#075E59] bg-[#075E59]/[0.06] shadow-xs'
                                    : 'border-ink/[0.1] bg-[#F7F8F6] hover:border-[#075E59]/45'
                                }`}
                              >
                                <div className="font-semibold text-sm text-ink">{u.name}</div>
                                <div className="text-muted mt-1 font-mono tabular-nums">
                                  {u.bedrooms} {t('сп.', 'BR')} · {u.areaSqm} {t('м²', 'm²')} ·{' '}
                                  {u.availableCount} {t('своб.', 'avail.')}
                                </div>
                                <div className="text-[#075E59] mt-1.5 font-mono tabular-nums font-semibold">
                                  {u.pricePerNight > 0 &&
                                    `${formatPrice(u.pricePerNight)}${t('/н', '/nt')} `}
                                  {u.pricePerMonth > 0 &&
                                    `· ${formatPrice(u.pricePerMonth)}${t('/мес', '/mo')} `}
                                  {u.salePrice > 0 &&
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
                                className="text-[11px] font-semibold text-[#075E59] hover:underline inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Google Maps</span>
                              </a>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div className="p-3 rounded-xl bg-[#F7F8F6] border border-line space-y-1">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-muted block">
                                {t('Безопасность и территория', 'Territory & Security')}
                              </span>
                              <div className="text-ink font-medium">
                                {activeComplex.projectDetails.isGatedCommunity
                                  ? t('Закрытая охраняемая территория', 'Gated Community')
                                  : t('Свободный подъезд', 'Open Access')}
                                {activeComplex.projectDetails.security247 ? ' · 24/7 CCTV & Guard' : ''}
                              </div>
                              {activeComplex.projectDetails.visitorAccessPolicy && (
                                <p className="text-[11px] text-muted">
                                  {activeComplex.projectDetails.visitorAccessPolicy}
                                </p>
                              )}
                            </div>
                            <div className="p-3 rounded-xl bg-[#F7F8F6] border border-line space-y-1">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-muted block">
                                {t('Заезд, выезд и парковка', 'Check-in / Out & Parking')}
                              </span>
                              <div className="text-ink font-medium">
                                {activeComplex.projectDetails.checkInWindow || '15:00 – 22:00'} /{' '}
                                {activeComplex.projectDetails.checkOutTime || '11:00'}
                              </div>
                              {activeComplex.projectDetails.parkingType && (
                                <p className="text-[11px] text-muted">
                                  {activeComplex.projectDetails.parkingType}
                                </p>
                              )}
                            </div>
                          </div>
                          {activeComplex.projectDetails.visitorAmenities?.length > 0 && (
                            <div className="p-3 rounded-xl bg-[#F7F8F6] border border-line space-y-1.5">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-[#075E59] font-semibold block">
                                {t('Удобства для гостей', 'Accessible to Day Visitors')}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {activeComplex.projectDetails.visitorAmenities.map((va) => (
                                  <span
                                    key={va}
                                    className="px-2 py-0.5 rounded bg-white border border-ink/[0.1] text-[11px] text-ink"
                                  >
                                    {translateAmenity(va, lang)}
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
                              {t('Подробнее о квартире', 'Selected Unit Specifications')} · {selectedUnit.name}
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                              {selectedUnit.bedConfiguration && (
                                <div className="p-2.5 rounded-lg bg-[#F7F8F6] border border-line">
                                  <span className="text-muted block">{t('Кровати', 'Beds')}</span>
                                  <span className="text-ink font-medium">{selectedUnit.bedConfiguration}</span>
                                </div>
                              )}
                              {selectedUnit.wifiMbps && (
                                <div className="p-2.5 rounded-lg bg-[#F7F8F6] border border-line">
                                  <span className="text-muted block">Wi-Fi</span>
                                  <span className="text-ink font-mono font-medium">{selectedUnit.wifiMbps} Mbps</span>
                                </div>
                              )}
                              {selectedUnit.checkInMethod && (
                                <div className="p-2.5 rounded-lg bg-[#F7F8F6] border border-line">
                                  <span className="text-muted block">{t('Заселение', 'Check-in')}</span>
                                  <span className="text-ink font-medium capitalize">
                                    {selectedUnit.checkInMethod.replace('_', ' ')}
                                  </span>
                                </div>
                              )}
                            </div>
                            {selectedUnit.unitAmenities && selectedUnit.unitAmenities.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {selectedUnit.unitAmenities.map((ua) => (
                                  <span
                                    key={ua}
                                    className="px-2 py-1 rounded-md bg-[#C89B3C]/12 border border-ochre/30 text-[11px] text-ink"
                                  >
                                    {translateAmenity(ua, lang)}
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
                                <Icon className="w-4 h-4 text-[#075E59] shrink-0" />
                                <span>{translateAmenity(am, lang)}</span>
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
                                  className="p-3 rounded-xl bg-[#F7F8F6] border border-line space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-ink">{rev.authorName}</span>
                                    <span className="text-ochre font-mono font-semibold">
                                      {'★'.repeat(rev.rating)} ({rev.rating}/5)
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#424950] leading-relaxed">{rev.comment}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* RIGHT COLUMN: STICKY BOOKING / ASK A QUESTION CARD */}
                    <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 bg-white border border-ink/[0.1] rounded-2xl p-5 space-y-5 text-xs shadow-[0_8px_28px_rgba(20,23,26,0.06)]">
                      {/* Primary Intent Switch: Request Booking vs Ask a Question */}
                      {activeComplex && onCreateEnquiry && (
                        <div className="grid grid-cols-2 gap-1.5 p-1 bg-wash border border-line rounded-xl">
                          <button
                            type="button"
                            onClick={() => {
                              setWidgetIntent('book');
                              setActionError(null);
                            }}
                            className={`py-2 px-3 rounded-lg font-semibold transition-colors cursor-pointer ${
                              widgetIntent === 'book'
                                ? 'bg-[#075E59] text-white'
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
                            className={`py-2 px-3 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                              widgetIntent === 'question'
                                ? 'bg-[#075E59] text-white'
                                : 'text-muted hover:text-ink'
                            }`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>{t('Задать вопрос', 'Ask a Question')}</span>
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
                                `Номер объекта — ${getPropertyDisplayCode(activeComplex)}. Связаться с нами можно по почте ${ADMIN_CONTACT_EMAIL} или в WhatsApp по номеру ${ADMIN_WHATSAPP_DISPLAY}.`,
                                `ID ${getPropertyDisplayCode(activeComplex)} · Routed to ${ADMIN_CONTACT_EMAIL} and WhatsApp ${ADMIN_WHATSAPP_DISPLAY}.`
                              )}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[11px] text-muted block mb-1">
                                {t('Ваше имя', 'Your Name')}
                              </label>
                              <input
                                type="text"
                                required
                                value={questionName}
                                onChange={(e) => setQuestionName(e.target.value)}
                                placeholder={t('Иван Петров', 'Alex Morgan')}
                                className="w-full px-3 py-2 bg-white border border-ink/[0.14] rounded-lg text-ink outline-none focus:border-[#075E59]"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] text-muted block mb-1">
                                {t('Телефон или WhatsApp', 'Phone / WhatsApp')}
                              </label>
                              <input
                                type="text"
                                value={questionPhone}
                                onChange={(e) => setQuestionPhone(e.target.value)}
                                placeholder="+66 / +7 ..."
                                className="w-full px-3 py-2 bg-white border border-ink/[0.14] rounded-lg text-ink outline-none focus:border-[#075E59]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-[11px] text-muted block mb-1">Email</label>
                            <input
                              type="email"
                              required
                              value={questionEmail}
                              onChange={(e) => setQuestionEmail(e.target.value)}
                              placeholder="name@example.com"
                              className="w-full px-3 py-2 bg-white border border-ink/[0.14] rounded-lg text-ink outline-none focus:border-[#075E59]"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] text-muted block mb-1">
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
                              className="w-full px-3 py-2 bg-white border border-ink/[0.14] rounded-lg text-ink outline-none focus:border-[#075E59]"
                            />
                          </div>

                          {actionError && (
                            <div className="p-2.5 rounded-lg bg-[#FDECEC] border border-[#C53030]/35 text-[#C53030]">
                              {actionError}
                            </div>
                          )}

                          <button
                            type="submit"
                            disabled={actionLoading}
                            className="w-full py-3 bg-[#075E59] hover:bg-brand-hover text-white font-bold text-sm rounded-xl transition-colors cursor-pointer disabled:opacity-55"
                          >
                            {actionLoading
                              ? t('Отправляем…', 'Sending Question...')
                              : !isAuthenticated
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
                              className="py-2 px-3 rounded-lg bg-[#ECF7F2] border border-confirmed/30 hover:bg-[#DCF0E7] text-confirmed font-semibold text-center inline-flex items-center justify-center gap-1.5"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            <a
                              href={buildAdminMailtoUrl(
                                `Property Question [${getPropertyDisplayCode(activeComplex)}]: ${activeComplex.title}`,
                                `Property ID: ${getPropertyDisplayCode(activeComplex)}\nUnit: ${selectedUnit.name}\nDates: ${checkInDate} (${guestsCount} guests)\n\n${questionText}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="py-2 px-3 rounded-lg bg-white border border-ink/[0.14] hover:border-[#075E59] text-ink font-semibold text-center inline-flex items-center justify-center gap-1.5"
                            >
                              <Mail className="w-3.5 h-3.5 text-[#075E59]" />
                              <span>Email</span>
                            </a>
                          </div>
                        </form>
                      ) : (
                        <>
                      {/* Deal Mode Tabs inside Widget */}
                      {activeComplex ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activeComplex.dealModes.includes('rent_short') &&
                            (selectedUnit.pricePerNight > 0 || activeComplex.minPricePerNight > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalActionMode('rent_short');
                                  setActionError(null);
                                  setDurationCount(diffDays(checkInDate, checkOutDate));
                                }}
                                className={`flex-1 py-2 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                                  modalActionMode === 'rent_short'
                                    ? 'bg-[#075E59] text-white'
                                    : 'bg-wash text-muted hover:text-ink'
                                }`}
                              >
                                {t('Посуточно', 'Nightly')}
                              </button>
                            )}
                          {activeComplex.dealModes.includes('rent_long') &&
                            (selectedUnit.pricePerMonth > 0 || activeComplex.minPricePerMonth > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalActionMode('rent_long');
                                  setActionError(null);
                                  setDurationCount(3);
                                }}
                                className={`flex-1 py-2 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                                  modalActionMode === 'rent_long'
                                    ? 'bg-[#075E59] text-white'
                                    : 'bg-wash text-muted hover:text-ink'
                                }`}
                              >
                                {t('Помесячно', 'Monthly')}
                              </button>
                            )}
                          {isForSale(activeComplex.dealModes) && (
                            <button
                              type="button"
                              onClick={() => {
                                setModalActionMode('buy');
                                setActionError(null);
                              }}
                              className={`flex-1 py-2 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                                modalActionMode === 'buy'
                                  ? 'bg-[#075E59] text-white'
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
                            className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
                              modalActionMode === 'rent_short'
                                ? 'bg-[#075E59] text-white'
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
                            className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
                              modalActionMode === 'rent_long'
                                ? 'bg-[#075E59] text-white'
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

                      {!hasQuote && <p role="status" className="text-sm">{missingQuote}</p>}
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

                          {activeComplex?.rateCard?.instantBook && modalActionMode !== 'buy' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#075E59] shrink-0">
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
                              <div className="px-3 py-2 rounded-lg bg-[#C89B3C]/12 border border-ochre/30 text-[11px] text-[#8F6818] flex items-center justify-between gap-2">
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
                      {modalActionMode !== 'buy' ? (
                        <div className="border border-ink/[0.14] rounded-xl divide-y divide-[#14171A]/[0.1] bg-white">
                          <div className="grid grid-cols-2 divide-x divide-[#14171A]/[0.1]">
                            <div className="p-3">
                              <label className="text-[10px] uppercase tracking-wider text-muted block">
                                {t('Заезд', 'Check-in')}
                              </label>
                              <input
                                type="date"
                                aria-label={t('Заезд','Check-in')} min={destinationDay(destinationId)}
                                value={checkInDate}
                                onChange={(e) => { if (e.target.value && e.target.validity.valid) handleCheckInChange(e.target.value); }}
                                className="w-full bg-transparent text-ink font-mono mt-1 outline-none [color-scheme:light]"
                              />
                            </div>
                            <div className="p-3">
                              <label className="text-[10px] uppercase tracking-wider text-muted block">
                                {modalActionMode === 'rent_short'
                                  ? t('Количество ночей','Nights')
                                  : t('Месяцев', 'Months')}
                              </label>
                              <div className="flex items-center gap-1.5 mt-1">
                                <input
                                  type="number"
                                  min={1}
                                  aria-label={modalActionMode==='rent_short'?t('Количество ночей','Nights'):t('Месяцев','Months')}
                                  max={modalActionMode === 'rent_short' ? 180 : 12}
                                  value={
                                    activeStay && modalActionMode === 'rent_long'
                                      ? stayDurationMonths
                                      : durationCount
                                  }
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 1;
                                    if (!Number.isSafeInteger(val) || val < 1 || val > (modalActionMode === 'rent_short' ? 180 : 12)) return;
                                    if (activeStay && modalActionMode === 'rent_long') {
                                      setStayDurationMonths(val);
                                    } else {
                                      setDurationCount(val);
                                      if (modalActionMode === 'rent_short') {
                                        setCheckOutDate(addDaysIso(checkInDate, val));
                                      }
                                    }
                                  }}
                                  className="w-16 bg-[#F7F8F6] border border-ink/[0.14] rounded px-2 py-0.5 text-ink font-mono outline-none"
                                />
                              </div>
                              <p className="text-[11px] text-muted font-mono mt-1">
                                {t('Выезд', 'Check-out')} {modalActionMode === 'rent_short'
                                  ? addDaysIso(checkInDate, durationCount)
                                  : stayRange(checkInDate, activeStay ? stayDurationMonths : durationCount, 'months')?.end}
                              </p>
                            </div>
                          </div>

                          <div className="p-3 flex items-center justify-between">
                            <div>
                              <span className="text-[10px] uppercase tracking-wider text-muted block">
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
                                className="w-11 h-11 rounded-full border border-ink/[0.18] hover:border-[#075E59] text-ink cursor-pointer"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                aria-label={t('Увеличить число гостей','Add a guest')} disabled={guestsCount>=16}
                          onClick={() => setGuestsCount((g) => Math.min(16, g + 1))}
                                className="w-11 h-11 rounded-full border border-ink/[0.18] hover:border-[#075E59] text-ink cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        activeComplex && (
                          <div className="bg-white border border-ink/[0.1] p-4 rounded-xl space-y-2">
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

                      {/* Min Nights / Capacity Warnings */}
                      {belowMinNights && (
                        <div className="p-2.5 rounded-lg bg-[#FAF3E3] border border-[#C89B3C]/40 text-[#8F6818] flex items-center justify-between gap-2">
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
                            className="text-[#075E59] font-semibold underline shrink-0 cursor-pointer"
                          >
                            {modalActionMode === 'rent_long' ? t('Добавить месяц', 'Add a month') : t(`Выбрать ${minNightsRequired} ноч.`, `Set ${minNightsRequired}n`)}
                          </button>
                        </div>
                      )}

                      {aboveMaxNights && durationCount<=180 && <p role="alert" className="text-sm text-red-700">{t('Максимум ночей','Maximum nights')} · {canonicalQuote.maxNightsAllowed}</p>}
                      {modalActionMode === 'rent_short' && durationCount > 180 && (
                        <p role="alert" className="text-xs text-red-700">
                          {t('Выберите срок до 180 ночей или перейдите на помесячную аренду.', 'Choose up to 180 nights or a monthly rental.')}
                        </p>
                      )}
                      {exceedsGuests && (
                        <div className="p-2.5 rounded-lg bg-[#FAF3E3] border border-[#C89B3C]/40 text-[#8F6818]">
                          {t(
                            `Здесь могут остановиться до ${maxAllowedGuests} ${guestGenitive(maxAllowedGuests)}. Если мест не хватает, уточните, можно ли добавить кровать, или выберите другой вариант.`,
                            `This unit sleeps up to ${maxAllowedGuests} guests comfortably. Note extra bed needs below or pick a larger floor plan.`
                          )}
                        </div>
                      )}

                      {/* Availability Conflict & Advance Notice Warnings */}
                      {issue&&!hasUnavailableDates&&<p role="status" className="text-sm text-rose-800">{issueText}</p>}
                      {monthlyRange&&<p className="text-sm">{t('Выезд','Check-out')} · {monthlyRange.end}</p>}
                      {hasUnavailableDates && (
                        <div className="p-2.5 rounded-lg bg-[#FDECEC] border border-[#C53030]/35 text-[#C53030] flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-[#C53030] shrink-0 mt-0.5" />
                          <span>
                            {t(
                              `Эти даты уже заняты: ${canonicalQuote.unavailableDates.slice(0, 3).join(', ')}. Выберите свободные дни в календаре.`,
                              `Unavailable dates in range: ${canonicalQuote.unavailableDates.slice(0, 3).join(', ')}. Pick an open range in the calendar.`
                            )}
                          </span>
                        </div>
                      )}

                      {violatesAdvanceNotice && (
                        <div className="p-2.5 rounded-lg bg-[#FAF3E3] border border-[#C89B3C]/40 text-[#8F6818]">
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
                          className="w-full px-3.5 py-2.5 bg-white border border-ink/[0.14] rounded-xl text-ink placeholder-[#8A929A] outline-none focus:border-[#075E59]"
                        />
                      </div>

                      {activeComplex&&modalActionMode!=='buy'&&<ArrivalTerms nights={monthlyRange?.days??durationCount} property={activeComplex} date={checkInDate} unitId={selectedUnit.id} nightly={modalActionMode==='rent_short'}/>}
                      {/* Itemized Breakdown (synced with Canonical Calendar) */}
                      {hasQuote && modalActionMode === 'rent_short' && durationCount <= 180 && (
                        <div className="space-y-2 pt-2 border-t border-line text-[#424950]">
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
                            <div className="flex justify-between text-[#075E59] font-medium">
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
                            <div className="flex justify-between text-[#424950]">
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
                            <div className="flex justify-between text-[11px] text-muted">
                              <span>{t('Возвратный депозит при заезде', 'Refundable deposit (at check-in)')}</span>
                              <span className="font-mono tabular-nums">
                                {formatPrice(canonicalQuote.securityDeposit)}
                              </span>
                            </div>
                          )}
                          {activeComplex?.rateCard?.utilityBillingMode &&
                            activeComplex.rateCard.utilityBillingMode !== 'included' && (
                              <div className="text-[10px] text-muted">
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
                        guestsCount={guestsCount} date={checkInDate} notes={actionNotes}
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
                              ? nightlyFinalTotal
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
                        <div className="p-3 rounded-xl bg-[#FDECEC] border border-[#C53030]/35 text-[#C53030] flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-[#C53030] shrink-0 mt-0.5" />
                          <span>{actionError}</span>
                        </div>
                      )}

                      {/* Auth Hint for Signed-out Guests */}
                      {!isAuthenticated && (
                        <p className="text-[11px] text-ochre font-medium text-center">
                          {t(
                            'Войдите, чтобы сохранить заявку и следить за её статусом в личном кабинете.',
                            'Sign in with Google in 1 click to send your booking request & track it in My Hub.'
                          )}
                        </p>
                      )}

                      {/* Primary Reserve CTA */}
                      <button
                        type="button"
                        disabled={
                          !!issue || !hasQuote || exceedsGuests || actionLoading ||
                          Boolean(activeStay && bookingLoading === activeStay.id) ||
                          belowMinNights ||
                          aboveMaxNights ||
                          violatesAdvanceNotice ||
                          hasUnavailableDates
                        }
                        onClick={() =>
                          activeComplex
                            ? void handleConfirmComplexBooking()
                            : void handleConfirmSingleStayBooking()
                        }
                        className="w-full py-3 bg-[#075E59] hover:bg-brand-hover text-white font-bold text-sm rounded-xl transition-colors cursor-pointer disabled:opacity-55"
                      >
                        {actionLoading
                          ? t('Проверяем оплату и бронирование…', 'Verifying Payment & Booking...')
                          : !isAuthenticated
                            ? modalActionMode === 'buy'
                              ? t('Войти и записаться на просмотр', 'Sign In to Request Viewing')
                              : t('Войти и забронировать', 'Sign In to Reserve')
                            : modalActionMode === 'buy'
                              ? t('Запросить просмотр и расчёт', 'Schedule Private Viewing & Inquiry')
                              : checkoutPaymentMethod === 'manager_invoice'
                                ? t('Забронировать и получить счёт', 'Reserve & Issue Deferred Invoice')
                                : activeComplex &&
                                    getEffectiveCalendarOwnership(activeComplex) === 'partner_external'
                                  ? t(
                                      `Оплатить и отправить запрос (ответ до ${activeComplex.partnerConfirmationSlaHours ?? commissionsRegistry?.defaultPartnerSlaHours ?? 4} ч)`,
                                      `Pay · Request (${activeComplex.partnerConfirmationSlaHours ?? commissionsRegistry?.defaultPartnerSlaHours ?? 4}h SLA)`
                                    )
                                  : t('Оплатить и забронировать', 'Pay · Instant Reserve')}
                      </button>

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
          <AdminPropertyStudioModal
            isOpen={studioOpen}
            onClose={() => {
              setStudioOpen(false);
              setEditingComplex(null);
            }}
            destinationId={destinationId}
            destinationName={destinationName}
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
        )}
      </AnimatePresence>
    </section>
  );
}

function guestGenitive(count: number) {
  return count % 10 === 1 && count % 100 !== 11 ? 'гостя' : 'гостей';
}
