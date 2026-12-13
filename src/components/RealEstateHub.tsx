import {SearchAssistance} from './SearchAssistance';
import ProjectInteractiveMap from './ProjectInteractiveMap';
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
    totalAmountOverride?: number;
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

function getOwnershipLabel(own: OwnershipType, lang: AppLang): string {
  const map: Record<OwnershipType, { ru: string; en: string }> = {
    freehold: { ru: 'Право собственности (Freehold)', en: 'Foreign Freehold' },
    leasehold: { ru: 'Долгосрочная аренда (Leasehold)', en: 'Registered Leasehold' },
    mixed_quota: { ru: 'Freehold и Leasehold', en: 'Freehold & Leasehold' },
    hotel_managed: { ru: 'Под управлением отеля', en: 'Hotel-Managed Suite' },
  };
  return map[own][lang];
}

type CategoryTab =
  | 'all'
  | 'hotel_resort'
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

function getSeasonFromDate(
  dateStr: string,
  lang: AppLang
): {
  key: 'peak' | 'high' | 'green';
  label: string;
  shortLabel: string;
} {
  const parsed = new Date(dateStr || Date.now());
  const month = Number.isNaN(parsed.getTime()) ? new Date().getMonth() + 1 : parsed.getMonth() + 1;
  if (month === 12 || month === 1 || month === 2) {
    return {
      key: 'peak',
      label: lang === 'ru' ? 'Пиковый сезон (дек–фев)' : 'Peak Season (Dec–Feb)',
      shortLabel: lang === 'ru' ? 'Пик' : 'Peak',
    };
  }
  if (month === 3 || month === 4 || month === 11) {
    return {
      key: 'high',
      label: lang === 'ru' ? 'Высокий сезон (мар–апр, ноя)' : 'High Season (Mar–Apr, Nov)',
      shortLabel: lang === 'ru' ? 'Высокий' : 'High',
    };
  }
  return {
    key: 'green',
    label: lang === 'ru' ? 'Низкий сезон (май–октябрь)' : 'Green Season (May–Oct)',
    shortLabel: lang === 'ru' ? 'Низкий' : 'Green',
  };
}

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
  const { currency, formatPrice } = useCurrency();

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

  const selectedFullProject = useMemo(
    () =>
      currentProjectId
        ? complexes.find((c) => c.id === currentProjectId) || null
        : null,
    [complexes, currentProjectId]
  );

  const defaultCheckIn = useMemo(
    () => new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    []
  );
  const defaultCheckOut = useMemo(
    () => new Date(Date.now() + 12 * 86400000).toISOString().split('T')[0],
    []
  );

  // Airbnb top search & filters
  const [marketMode, setMarketMode] = useState<'all' | 'rent_short' | 'rent_long' | 'buy'>('all');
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
  const [maxMonthlyBudget, setMaxMonthlyBudget] = useState<number>(0);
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
  }, [externalDealIntent]);

  useEffect(() => {
    if (!externalSearch) return;
    setSearchArea(externalSearch.query);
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
          minPricePerNight: c.minPricePerNight,
          minPricePerMonth: c.minPricePerMonth,
          minSalePrice: c.minSalePrice,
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
    return Array.from(counts.keys()).slice(0, 5);
  }, [unifiedItems]);

  const activeSeason = getSeasonFromDate(checkInDate, lang);

  const filteredItems = useMemo(() => {
    const list = unifiedItems.filter((item) => {
      if (searchArea.trim()) {
        const hay = `${item.propertyCode} ${item.id} ${item.title} ${item.area} ${item.developerOrBrand || ''} ${item.address || ''} ${item.propertyClass} ${item.ownershipType} ${item.description} ${item.amenities.join(' ')}`;
        if (!matchesBilingualQuery(hay, searchArea)) return false;
      }

      if (marketMode === 'rent_short') {
        if (!item.dealModes.includes('rent_short') || item.minPricePerNight <= 0) return false;
      } else if (marketMode === 'rent_long') {
        if (!item.dealModes.includes('rent_long') || item.minPricePerMonth <= 0) return false;
      } else if (marketMode === 'buy') {
        // Ready homes only. Off-plan projects are sold from "Покупка недвижимости" (audit U2).
        const readyHome = item.dealModes.some((m) => m === 'buy_resale' || m === 'buy_assignment');
        if (!isForSale(item.dealModes) || !readyHome) return false;
      }

      if (categoryTab === 'hotel_resort') {
        if (item.propertyClass !== 'hotel' && item.propertyClass !== 'resort') return false;
      } else if (categoryTab === 'villa') {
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

      if (poolOnly && !item.amenities.some(a=>/бассейн|\bpool\b/i.test(a) && !/без бассейна|no pool/i.test(a))) return false;
      if (marketMode!=='buy' && guestsCount > 1 && (item.maxGuests > 0 || guestsCount > 2) && item.maxGuests < guestsCount) return false;
      if (minBedrooms > 0 && item.bedrooms < minBedrooms) return false;
      if (maxMonthlyBudget > 0 && marketMode !== 'buy') {
        // A monthly budget must match an actual monthly price.
        if (!(item.minPricePerMonth > 0 && item.minPricePerMonth <= maxMonthlyBudget)) return false;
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
      if (instantBookOnly && !item.instantBook) return false;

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
    poolOnly,
    searchArea,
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
    return point && Number.isFinite(point.lat) && Number.isFinite(point.lng)
      && Math.abs(point.lat)<=90 && Math.abs(point.lng)<=180 && (point.lat!==0 || point.lng!==0)
      ? [item.complex] : [];
  }),[filteredItems]);
  const split = (mapVisible ?? wide) && mapped.length>0;

  const handleCheckInChange = (nextIn: string) => {
    setCheckInDate(nextIn);
    const currentNights = diffDays(nextIn, checkOutDate);
    if (checkOutDate <= nextIn) {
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

    const deal = initialDeal(marketMode, complex);
    setModalActionMode(deal);
    // Let the guest explicitly accept a longer stay via the minimum-night prompt.
    setDurationCount(deal === 'rent_long' ? 3 : diffDays(checkInDate, checkOutDate));

    setLoadingUnits(true);
    try {
      const units = await fetchPropertyUnits(complex.id);
      if(request===unitRequest.current){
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
    ? canonicalQuote.minNightsRequired : minAllowedStayDays(activeComplex?.legal);
  const belowMinNights =
    (modalActionMode === 'rent_short' && canonicalQuote.belowMinNights) ||
    (modalActionMode === 'rent_long' && Boolean(activeComplex) && (!monthlyRange || monthlyRange.days < minNightsRequired));
  const aboveMaxNights =
    modalActionMode === 'rent_short' && canonicalQuote.aboveMaxNights;
  const violatesAdvanceNotice =
    modalActionMode === 'rent_short' && canonicalQuote.violatesAdvanceNotice;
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
  const maxAllowedGuests = statedGuests ?? Math.max(2,(selectedUnit.id==='default' ? activeComplex?.bedrooms || 2 : selectedUnit.bedrooms || 1)*2);
  const exceedsGuests = modalActionMode !== 'buy' && guestsCount > maxAllowedGuests;

  const handleConfirmComplexBooking = async () => {
    if (!activeComplex) return;
    if(issue){setActionError(issueText);return}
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
          `До заезда должно оставаться не менее ${canonicalQuote.advanceNoticeDays} дн.`,
          `This host requires at least ${canonicalQuote.advanceNoticeDays} day(s) advance notice.`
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
          complex: activeComplex,
          unitName: selectedUnit.name,
          unitId:selectedUnit.id==='default'?undefined:selectedUnit.id,
          durationCount,
          durationUnit: isShort ? 'days' : 'months',
          unitRate: effectiveRatePerUnit,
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
    setSearchArea('');
    setCheckInDate(defaultCheckIn);
    setCheckOutDate(defaultCheckOut);
    setGuestsCount(2);
    setMinBedrooms(0);
    setMaxMonthlyBudget(0);
    setOwnershipFilter('all');
    setInstantBookOnly(false);
    setSortBy('recommended');
  };

  const hasActiveFilters = poolOnly ||
    Boolean(searchArea.trim()) ||
    marketMode !== 'all' ||
    categoryTab !== 'all' ||
    guestsCount !== 2 ||
    sortBy !== 'recommended' ||
    minBedrooms > 0 ||
    maxMonthlyBudget > 0 ||
    ownershipFilter !== 'all' ||
    instantBookOnly;

  const activeFiltersCount = Number(poolOnly) +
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

  if (selectedFullProject) {
    return (
      <section
        aria-label={t('О жилом комплексе', 'Residential Project Profile')}
        className="bg-white text-[#14171A] rounded-3xl p-5 md:p-7 border border-[#14171A]/[0.08] shadow-[0_8px_30px_rgba(20,23,26,0.08)]"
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
      </section>
    );
  }

  return (
    <section
      className="space-y-3 text-[#172321]"
      aria-label={t('Каталог недвижимости', 'Real Estate Marketplace')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t('Недвижимость','Real estate')}
          <span className="block sm:inline sm:ml-3 text-sm font-normal text-[#596966]">{destinationName}</span>
        </h1>
        <button type="button" className="min-h-11 px-3 rounded-xl text-[#075E59] bg-[#EAF5F2] text-sm font-semibold"
          onClick={()=>{setCurrentProjectId(null);setCurrentHubView(currentHubView==='projects'?'listings':'projects')}}>
          {currentHubView==='projects'?t('Объявления','Listings'):t('Комплексы и карта','Projects & map')}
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
            className="px-4 py-2 bg-white border border-[#14171A]/[0.14] hover:border-[#075E59] text-[#14171A] hover:text-[#075E59] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{t('Разместить объект', 'List Property')}</span>
          </button>
          )}
      </div>
      {currentHubView==='listings' && <div role="group" aria-label={t('Тип сделки','Transaction')}
        className="flex gap-1 rounded-xl bg-[#F3F6F5] p-1 text-xs sm:text-sm font-semibold">
        {(['all','rent_short','rent_long','buy'] as const).map((id,i)=>(
          <button type="button" key={id} aria-pressed={marketMode===id}
            onClick={()=>{setMarketMode(id);onModeChange?.(id);setCategoryTab('all');setMaxMonthlyBudget(0)}}
            className="flex-1 min-h-11 rounded-lg text-[#596966] aria-pressed:bg-white aria-pressed:shadow-sm aria-pressed:text-[#075E59]">
            {t(['Все','Посуточно','Помесячно','Купить'][i],['All','Nightly','Monthly','Buy'][i])}
          </button>))}
      </div>}
      {currentHubView === 'projects' ? (
        <div className="bg-transparent">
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
      <div className="space-y-1">
      {showFiltersPanel && <div id="stay-categories">
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#14171A]/[0.08]">
        {[
          { id: 'all' as CategoryTab, label: t('Все объекты', 'All Homes'), icon: Sparkles },
          {
            id: 'hotel_resort' as CategoryTab,
            label: t('Отели и курорты', 'Hotels & Resorts'),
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
                if(cat.id==='buy_resale'){setMarketMode('buy');onModeChange?.('buy')}
                setCategoryTab(cat.id)
              }}
              className={`px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#075E59] text-[#14171A]'
                  : 'border-transparent text-[#5E666E] hover:text-[#14171A]'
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

        <div className="flex flex-wrap items-center gap-2">
          {/* Inline District / Keyword Filter */}
          <div className="flex-1 min-w-[220px] flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F7F8F6] border border-[#14171A]/[0.08] focus-within:border-[#075E59] transition-colors">
            <Search className="w-3.5 h-3.5 text-[#075E59] shrink-0" strokeWidth={1.75} />
            <input
              id="re-search-where"
              type="text"
              aria-label={t('Поиск по району или номеру объекта', 'Filter by district or property ID')}
              placeholder={t(
                'Район, название или номер объекта',
                'Filter by district, villa, pool or ID (Bangtao, OSA-PKT)...'
              )}
              value={searchArea}
              onChange={(e) => setSearchArea(e.target.value)}
              className="w-full bg-transparent text-xs text-[#14171A] placeholder-[#8A929A] outline-none"
            />
            {searchArea && (
              <button
                type="button"
                onClick={() => setSearchArea('')}
                aria-label={t('Очистить поиск', 'Clear search')}
                className="text-[#8A929A] hover:text-[#14171A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Keep the active criteria visible even when the home search is unmounted. */}
          <button
            type="button"
            onClick={() => setEditingStay(open => !open)}
            aria-expanded={editingStay}
            aria-controls="stay-criteria"
            className="min-h-11 inline-flex items-center gap-1.5 px-2 py-2 rounded-xl bg-[#F7F8F6] border border-[#14171A]/[0.08] hover:border-[#075E59]/40 text-xs text-[#14171A] cursor-pointer transition-colors"
            title={t('Изменить даты и число гостей', 'Edit dates and guests')}
          >
            <Calendar className="w-3.5 h-3.5 text-[#075E59]" strokeWidth={1.75} />
            <span className="font-mono tabular-nums">
              {checkInDate.slice(5).split('-').reverse().join('.')} → {checkOutDate.slice(5).split('-').reverse().join('.')}
            </span>
            <span className="text-[#5E666E]">·</span>
            <span className="tabular-nums">
              {guestsCount} {t('гост.', guestsCount === 1 ? 'guest' : 'guests')}
            </span>
          </button>

          {/* Expandable Filters Drawer Toggle */}
          <button
            type="button"
            onClick={() => setShowFiltersPanel((v) => !v)}
            aria-expanded={showFiltersPanel}
            aria-controls="stay-categories stay-more-filters"
            className={`min-h-11 px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              showFiltersPanel || activeFiltersCount > 0
                ? 'border-[#075E59] bg-[#075E59]/10 text-[#075E59]'
                : 'border-[#14171A]/[0.12] bg-[#F7F8F6] text-[#14171A] hover:border-[#075E59]/40'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>
              {t('Фильтры', 'Filters')}
              {activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold">
          <button type="button" aria-pressed={poolOnly} onClick={()=>setPoolOnly(!poolOnly)}
            className="min-h-11 rounded-full px-3 border border-[#E2E8E5] aria-pressed:bg-[#075E59] aria-pressed:text-white">{t('Бассейн','Pool')}</button>
          <button type="button" aria-pressed={minBedrooms>=2} onClick={()=>setMinBedrooms(minBedrooms>=2?0:2)}
            className="min-h-11 rounded-full px-3 border border-[#E2E8E5] aria-pressed:bg-[#075E59] aria-pressed:text-white">{t('2+ спальни','2+ beds')}</button>
          {mapped.length>0 && <button type="button" aria-pressed={split} onClick={()=>setMapVisible(!split)}
            className="ml-auto inline-flex gap-1 items-center min-h-11 text-[#075E59]"><MapPin size={16}/>{split?t('Скрыть карту','Hide map'):t('На карте','Map')}</button>}
        </div>
        <div id="stay-criteria" hidden={!editingStay}>
          <div className="grid gap-3 p-3 text-xs sm:grid-cols-3">
            <label>
              {t('Заезд', 'Check-in')}
              <input className="block w-full min-w-0 rounded-lg border p-2" type="date" value={checkInDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={e => { if (e.target.value && e.target.validity.valid) handleCheckInChange(e.target.value); }} />
            </label>
            <label>
              {t('Выезд', 'Check-out')}
              <input className="block w-full min-w-0 rounded-lg border p-2" type="date" value={checkOutDate}
                min={addDaysIso(checkInDate, 1)} max={addDaysIso(checkInDate, 180)}
                onChange={e => {
                  const end = e.target.value;
                  if (!end || !e.target.validity.valid) return;
                  setCheckOutDate(end);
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
        {/* Neighborhood quick-chips */}
        {showFiltersPanel && neighborhoodSuggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5E666E]">
            <span className="mr-1">{t('Популярные районы', 'Popular districts:')}</span>
            {neighborhoodSuggestions.map((areaName) => {
              const isSelected = searchArea.toLowerCase() === areaName.toLowerCase();
              return (
                <button
                  key={areaName}
                  type="button"
                  onClick={() => setSearchArea(isSelected ? '' : areaName)}
                  className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#075E59] bg-[#075E59]/10 text-[#075E59] font-semibold'
                      : 'border-[#14171A]/[0.1] bg-[#F7F8F6] hover:border-[#14171A]/25 text-[#14171A]'
                  }`}
                >
                  {areaName}
                </button>
              );
            })}
          </div>
        )}

        {/* Expandable Filters Drawer */}
        <AnimatePresence>
          {showFiltersPanel && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-[#14171A]/[0.08]"
            >
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs bg-[#F7F8F6]/70 rounded-b-xl">
                <div>
                  <span className="text-[#5E666E] font-medium block mb-2">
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
                            : 'bg-white border-[#14171A]/[0.12] text-[#14171A] hover:border-[#075E59]'
                        }`}
                      >
                        {b === 0 ? t('Все', 'Any') : `${b}+`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[#5E666E] font-medium block mb-2">
                    {t(`Бюджет в месяц (${currency})`, `Max Monthly Rate (${currency})`)}
                  </span>
                  <select
                    value={maxMonthlyBudget}
                    onChange={(e) => setMaxMonthlyBudget(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-[#14171A]/[0.12] rounded-lg text-[#14171A]"
                  >
                    <option value={0}>{t('Любой бюджет', 'Any monthly rate')}</option>
                    <option value={2500}>
                      {t(`До ${formatPrice(2500)} / мес`, `Up to ${formatPrice(2500)} / mo`)}
                    </option>
                    <option value={4500}>
                      {t(`До ${formatPrice(4500)} / мес`, `Up to ${formatPrice(4500)} / mo`)}
                    </option>
                    <option value={8000}>
                      {t(`До ${formatPrice(8000)} / мес`, `Up to ${formatPrice(8000)} / mo`)}
                    </option>
                    <option value={15000}>
                      {t(`До ${formatPrice(15000)} / мес`, `Up to ${formatPrice(15000)} / mo`)}
                    </option>
                  </select>
                </div>

                <div>
                  <span className="text-[#5E666E] font-medium block mb-2">
                    {t('Форма владения', 'Ownership Structure')}
                  </span>
                  <select
                    value={ownershipFilter}
                    onChange={(e) =>
                      setOwnershipFilter(e.target.value as 'all' | 'freehold' | 'leasehold')
                    }
                    className="w-full px-3 py-2 bg-white border border-[#14171A]/[0.12] rounded-lg text-[#14171A]"
                  >
                    <option value="all">{t('Любая форма владения', 'Any ownership')}</option>
                    <option value="freehold">{t('Право собственности (Freehold)', 'Foreign Freehold')}</option>
                    <option value="leasehold">{t('Аренда от 30 лет (Leasehold)', 'Registered Leasehold')}</option>
                  </select>
                </div>

                <div className="flex items-end justify-between gap-3">
                  <label className="flex items-center gap-2 cursor-pointer text-[#14171A] font-medium">
                    <input
                      type="checkbox"
                      checked={instantBookOnly}
                      onChange={(e) => setInstantBookOnly(e.target.checked)}
                      className="w-4 h-4 accent-[#075E59]"
                    />
                    <span>{t('Мгновенное бронирование', 'Instant Book only')}</span>
                  </label>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[#075E59] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {t('Сбросить всё', 'Reset all')}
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
          <span className="text-[#14171A]">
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

      <div
        id="real-estate-results"
        className="flex flex-wrap items-center justify-between gap-1 text-xs text-[#596966] scroll-mt-24"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[#14171A] font-semibold tabular-nums">
            {t(
              `Найдено: ${filteredItems.length}`,
              `Showing ${filteredItems.length} of ${unifiedItems.length} properties`
            )}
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

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#075E59]" strokeWidth={1.75} />
            <label htmlFor="re-sort-select" className="sr-only">
              {t('Сортировка', 'Sort by')}
            </label>
            <select
              id="re-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-white border border-[#14171A]/[0.12] rounded-lg px-2.5 py-1.5 text-xs text-[#14171A] font-medium cursor-pointer"
            >
              <option value="recommended">{t('Сначала рекомендуемые', 'Recommended')}</option>
              <option value="price_asc">{t('Сначала дешевле', 'Price: Low to High')}</option>
              <option value="price_desc">{t('Сначала дороже', 'Price: High to Low')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Unified Warm Resort Listing Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-dashed border-[#14171A]/[0.16] rounded-2xl p-12 text-center space-y-3">
          <Building2 className="w-8 h-8 text-[#8A929A] mx-auto" strokeWidth={1.5} />
          <p className="text-sm font-semibold text-[#14171A]">
            {t(
              `${destinationName} — подходящих объектов нет. Попробуйте изменить даты или снять часть фильтров.`,
              `No homes match your current search in ${destinationName}.`
            )}
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-4 py-2 bg-[#075E59] hover:bg-[#0B3A3A] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
          >
            {t('Показать все объекты', 'Show All Listings')}
          </button>
          <SearchAssistance destinationId={destinationId} key={JSON.stringify([profile?.userId, destinationId, marketMode])} type={marketMode==='buy'?'purchase_inquiry':'booking_inquiry'} topic={t('Подбор жилья','Home search')+' · '+destinationName}
            criteria={[marketMode==='buy'?t('Покупка','Buy'):marketMode==='rent_short'?t('Краткосрочная аренда','Short stay'):marketMode==='rent_long'?t('Долгосрочная аренда','Long stay'):'',searchArea.trim(),minBedrooms?t('Спален от','Min bedrooms')+' '+minBedrooms:'',marketMode==='buy'?'':checkInDate+' — '+checkOutDate,marketMode==='buy'?'':t('Гостей','Guests')+' · '+guestsCount]}
            authenticated={isAuthenticated} login={onRequireAuth} send={onCreateEnquiry}/>
        </div>
      ) : (
        <div className={split?'grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-5':''}>
          {split && <aside aria-label={t('Карта результатов','Results map')} className="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-24 min-w-0">
            <ProjectInteractiveMap mode="directory" destinationId={destinationId} projects={mapped}
              markerLabel={p=>{
                if(marketMode==='buy' || categoryTab==='buy_new' || categoryTab==='buy_resale' || (!p.minPricePerMonth && !p.minPricePerNight))
                  return p.minSalePrice>0?formatPrice(p.minSalePrice):p.title;
                if(marketMode!=='rent_long' && p.minPricePerNight>0 && !p.rateCard)return formatPrice(p.minPricePerNight)+t('/ночь','/night');
                if((marketMode==='rent_long'||!p.minPricePerNight) && p.minPricePerMonth>0)return formatPrice(p.minPricePerMonth)+t('/мес','/mo');
                return p.title;
              }}
              selectedProjectId={pin} onSelectProject={setPin}
              heightClassName="h-[350px] lg:h-[min(640px,68vh)]"
              onOpenProject={id=>{const project=mapped.find(p=>p.id===id);if(project)void openComplexPdp(project)}}/>
            <p className="text-xs text-[#596966] py-2">{t('С координатами','With coordinates')} · {mapped.length} / {filteredItems.length}</p>
          </aside>}
          <div className={'grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0 '+(split?'lg:col-start-1 lg:row-start-1':'lg:grid-cols-3')}>
          {filteredItems.map((item) => {
            const slideIdx = slideByCard[item.id] ?? 0;
            const currentPhoto = item.gallery[slideIdx % Math.max(1,item.gallery.length)];
            const isSaved = savedIds.includes(item.id);
            const canEdit =
              item.kind === 'complex' &&
              (isAdmin || Boolean(profile?.userId && item.ownerId === profile.userId));

            // Seasonal nightly calculation for card display
            const cardSeasonalNightly =
              item.kind === 'complex' && item.complex.rateCard
                ? activeSeason.key === 'peak'
                  ? item.complex.rateCard.peakNightlyRate || item.minPricePerNight
                  : activeSeason.key === 'high'
                    ? item.complex.rateCard.highNightlyRate || item.minPricePerNight
                    : item.complex.rateCard.greenNightlyRate || item.minPricePerNight
                : item.minPricePerNight;

            const showSalePrice =
              item.minSalePrice > 0 &&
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
              : marketMode!=='rent_long' && item.minPricePerNight>0 ? t('Посуточно','Nightly')
              : item.minPricePerMonth>0 ? t('Помесячно','Monthly') : t('О комплексе','Project details');
            const cornerTag = cardPromo
              ? promoBadge(cardPromo, t)
              : offerLabel;

            return (
              <article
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
                className="group cursor-pointer flex flex-col justify-between rounded-2xl bg-white border border-[#14171A]/[0.08] shadow-[0_2px_12px_rgba(20,23,26,0.04)] hover:shadow-[0_12px_28px_rgba(20,23,26,0.09)] hover:border-[#14171A]/[0.15] overflow-visible transition-all duration-200"
              >
                <div>
                  {/* Carousel Media Container */}
                  <div className="aspect-[4/3] w-full bg-[#F2EFE9] relative overflow-hidden rounded-t-2xl">
                    <PropertyMedia
                      id={item.id}
                      photos={currentPhoto?[currentPhoto]:[]}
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
                            : 'bg-white/92 text-[#14171A] border-white/60 shadow-xs'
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
                          className="px-2.5 py-1 rounded-full bg-white/92 hover:bg-[#075E59] text-[#14171A] hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 border border-white/60 transition-colors cursor-pointer shadow-xs"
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
                                : 'text-[#14171A] hover:text-rose-500'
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
                          className="opacity-0 group-hover:opacity-100 transition-opacity absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 text-[#14171A] flex items-center justify-center hover:bg-white shadow-sm cursor-pointer"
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
                          className="opacity-0 group-hover:opacity-100 transition-opacity absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 text-[#14171A] flex items-center justify-center hover:bg-white shadow-sm cursor-pointer"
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
                      <span className="text-[#5E666E] font-medium truncate">
                        {item.area} · {getClassLabel(item.propertyClass, lang, taxonomies)}
                      </span>
                      {item.rating > 0 && (<span className="inline-flex items-center gap-1 text-[#14171A] font-semibold tabular-nums shrink-0">
                        <Star className="w-3.5 h-3.5 fill-[#C89B3C] text-[#C89B3C]" />
                        {item.rating.toFixed(1)}
                      </span>)}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-card text-[#172321] group-hover:text-[#075E59] transition-colors">
                        <button type="button" className="text-left line-clamp-2">{item.title}</button>
                      </h3>
                      <span className="text-[10px] font-mono text-[#8A929A] shrink-0">
                        {item.propertyCode}
                      </span>
                    </div>

                    <p className="text-sm text-[#596966] tabular-nums">
                      {[item.bedrooms>0 && t('Спален: ','Bedrooms: ')+item.bedrooms,
                        item.maxGuests>0 && t('Гостей: ','Guests: ')+item.maxGuests,
                        item.areaSqm>0 && item.areaSqm+t(' м²',' m²')].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-xs text-[#8A929A] truncate">
                      {item.highlights[0]
                        ? translateAmenity(item.highlights[0], lang)
                        : getOwnershipLabel(item.ownershipType, lang)}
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

                {/* Price Footer with Instant Currency Converter */}
                <div className="px-4 pb-4 pt-3 border-t border-[#14171A]/[0.06] flex flex-wrap items-end justify-between gap-2">
                  <div>
                    {selling && !showSalePrice ? <span>{offerLabel}</span> : !showSalePrice && !(item.minPricePerMonth > 0 || (marketMode !== 'rent_long' && item.minPricePerNight > 0)) ? (
                      <span>{t('О комплексе', 'Project details')}</span>
                    ) : showSalePrice ? (
                      <div className="space-y-0.5">
                        <InstantPriceConverter
                          usdAmount={item.minSalePrice}
                          compact
                          priceClassName="font-display font-bold text-base text-[#14171A] font-mono tabular-nums"
                        />
                      </div>
                    ) : marketMode !== 'rent_long' && cardSeasonalNightly > 0 ? (
                      <InstantPriceConverter
                        usdAmount={cardSeasonalNightly}
                        suffix={t('/ ночь', '/ night')}
                        secondaryUsdAmount={item.minPricePerMonth > 0 ? item.minPricePerMonth : undefined}
                        secondarySuffix={t(' / мес', ' / mo')}
                        compact
                        priceClassName="font-display font-bold text-base text-[#14171A] font-mono tabular-nums"
                      />
                    ) : (
                      <InstantPriceConverter
                        usdAmount={item.minPricePerMonth}
                        suffix={t('/ мес', '/ month')}
                        compact
                        priceClassName="font-display font-bold text-base text-[#14171A] font-mono tabular-nums"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.kind === 'complex' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openProjectProfile(item.complex.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#F7F8F6] border border-[#14171A]/[0.1] hover:border-[#075E59] text-[11px] font-medium text-[#5E666E] hover:text-[#075E59] transition-colors cursor-pointer"
                      >
                        {t('Проект и карта', 'Project Page')}
                      </button>
                    )}
                    <span className="text-xs font-semibold text-[#075E59] group-hover:underline">
                      {t('Выбрать', 'Book')}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
          </div>
        </div>
      )}
        </>
      )}

      {/* WARM RESORT LIGHT PRODUCT DETAIL MODAL (Complex or Single Stay) */}
      <AnimatePresence>
        {(activeComplex || activeStay) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#14171A]/55 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.98, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.98, y: 12 }}
              className="bg-white border border-[#14171A]/[0.12] rounded-3xl max-w-5xl w-full overflow-hidden my-4 shadow-[0_24px_64px_rgba(20,23,26,0.22)] text-[#14171A]"
            >
              {/* Modal Top Bar */}
              <div className="px-6 py-4 bg-[#F7F8F6] border-b border-[#14171A]/[0.08] flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-panel text-[#14171A]">
                    {pdpTitle}
                  </h2>
                  <p className="text-xs text-[#5E666E] mt-0.5 flex flex-wrap items-center gap-2">
                    {pdpRating > 0 && (<span className="inline-flex items-center gap-1 text-[#14171A] font-semibold">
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
                        <span className="font-mono font-semibold text-[#A57A22]">
                          ID: {getPropertyDisplayCode(activeComplex)}
                        </span>
                        <span>·</span>
                        <span>{getOwnershipLabel(activeComplex.ownershipType, lang)}</span>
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
                      <span>{t('О проекте', 'Full Project Profile')}</span>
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
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#14171A]/[0.14] hover:border-[#075E59] text-xs font-semibold text-[#14171A] inline-flex items-center gap-1.5 cursor-pointer"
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
                    aria-label={t('Закрыть карточку', 'Close property details')}
                    className="p-2 text-[#5E666E] hover:text-[#14171A] rounded-lg hover:bg-[#F2EFE9] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {actionSuccess ? (
                <div className="p-10 sm:p-14 text-center space-y-4">
                  <CheckCircle className="w-12 h-12 text-[#157F56] mx-auto" />
                  <h4 className="text-subhead text-[#14171A]">
                    {activeComplex && widgetIntent==='question' ? t('Вопрос отправлен','Question sent') : modalActionMode === 'buy'
                      ? t('Заявка на просмотр отправлена', 'Acquisition Inquiry Confirmed')
                      : t('Заявка на бронирование принята', 'Booking request submitted')}
                  </h4>
                  <p className="text-sm text-[#5E666E] max-w-md mx-auto leading-relaxed">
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
                        className="px-5 py-2.5 bg-[#075E59] hover:bg-[#0B3A3A] text-white font-semibold text-xs rounded-xl cursor-pointer"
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
                      className="px-4 py-2.5 bg-[#ECF7F2] border border-[#157F56]/30 hover:bg-[#DCF0E7] text-[#157F56] font-semibold text-xs rounded-xl inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <a
                      href={buildAdminMailtoUrl(
                        `Enquiry: ${activeComplex ? `[${getPropertyDisplayCode(activeComplex)}] ` : ''}${pdpTitle}`,
                        `Hello Pavel,\n\nI submitted a request for ${pdpTitle} (Check-in: ${checkInDate}, Guests: ${guestsCount}).\n\nThank you!`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 bg-[#F7F8F6] border border-[#14171A]/[0.14] hover:border-[#075E59] text-[#14171A] font-medium text-xs rounded-xl inline-flex items-center gap-1.5"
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
                      className="px-5 py-2.5 bg-white border border-[#14171A]/[0.14] hover:border-[#14171A]/30 text-[#14171A] font-medium text-xs rounded-xl cursor-pointer"
                    >
                      {t('Продолжить поиск', 'Continue Browsing')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-6 space-y-8">
                  {/* 5-Photo Bento Gallery Mosaic */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 rounded-2xl overflow-hidden">
                    <div className={'md:row-span-2 aspect-[4/3] md:aspect-auto md:h-[340px] bg-[#F7F8F6] relative '+(pdpGallery.length<2?'md:col-span-4':'md:col-span-2')}>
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
                        key={`${imgSrc}_${idx}`}
                        type="button"
                        onClick={() => setActiveHeroIdx(idx)}
                        className={'hidden md:block overflow-hidden relative group cursor-pointer '+(pdpGallery.length===2?'md:col-span-2 md:row-span-2 h-[340px]':pdpGallery.length===3?'md:col-span-2 h-[165px]':'h-[165px]')}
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
                    <div className="lg:col-span-7 space-y-6 text-xs">
                      {/* Quick Specs Row */}
                      <div className="flex flex-wrap items-center gap-5 pb-5 border-b border-[#14171A]/[0.08] text-sm text-[#14171A]">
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
                      <div className="bg-[#ECF7F2] border border-[#157F56]/25 rounded-2xl p-4 flex items-start gap-3.5">
                        <ShieldCheck className="w-5 h-5 text-[#157F56] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold text-sm text-[#14171A] block">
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
                        <div className="space-y-3 pt-2 border-t border-[#14171A]/[0.08]">
                          <div className="flex items-center justify-between">
                            <h3 className="text-card text-[#14171A]">
                              {t('Выберите планировку', 'Choose Your Suite or Floor Plan')}
                            </h3>
                            {loadingUnits && (
                              <span className="text-[#5E666E]">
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
                                    : 'border-[#14171A]/[0.1] bg-[#F7F8F6] hover:border-[#075E59]/45'
                                }`}
                              >
                                <div className="font-semibold text-sm text-[#14171A]">{u.name}</div>
                                <div className="text-[#5E666E] mt-1 font-mono tabular-nums">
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

                      {/* Seasonal Rate Schedule Strip */}
                      {nightlyUsd > 0 && activeComplex?.rateCard && (
                        <div className="space-y-2.5 pt-2 border-t border-[#14171A]/[0.08]">
                          <h3 className="text-card text-[#14171A]">
                            {t(
                              'Сезонные цены и скидки за длительное проживание',
                              'Seasonal Nightly Rates & Stay Discounts'
                            )}
                          </h3>
                          <div className="grid grid-cols-3 gap-2.5">
                            <div className="bg-[#F7F8F6] border border-[#14171A]/[0.08] rounded-xl p-3">
                              <span className="text-[11px] text-[#5E666E] block">
                                {t('Пиковый сезон (декабрь–февраль)', 'Peak (Dec–Feb)')}
                              </span>
                              <span className="font-mono font-semibold text-sm text-[#A57A22] tabular-nums">
                                {formatPrice(
                                  activeComplex.rateCard.peakNightlyRate || effectiveNightlyRate
                                )}
                                {t('/н', '/nt')}
                              </span>
                            </div>
                            <div className="bg-[#F7F8F6] border border-[#14171A]/[0.08] rounded-xl p-3">
                              <span className="text-[11px] text-[#5E666E] block">
                                {t('Высокий сезон (март, апрель и ноябрь)', 'High (Mar–Apr, Nov)')}
                              </span>
                              <span className="font-mono font-semibold text-sm text-[#14171A] tabular-nums">
                                {formatPrice(
                                  activeComplex.rateCard.highNightlyRate || effectiveNightlyRate
                                )}
                                {t('/н', '/nt')}
                              </span>
                            </div>
                            <div className="bg-[#F7F8F6] border border-[#14171A]/[0.08] rounded-xl p-3">
                              <span className="text-[11px] text-[#5E666E] block">
                                {t('Низкий сезон (май–октябрь)', 'Green (May–Oct)')}
                              </span>
                              <span className="font-mono font-semibold text-sm text-[#157F56] tabular-nums">
                                {formatPrice(
                                  activeComplex.rateCard.greenNightlyRate || effectiveNightlyRate
                                )}
                                {t('/н', '/nt')}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Canonical Platform Calendar (Live Availability & Nightly Rates) */}
                      {nightlyUsd > 0 && activeComplex && modalActionMode === 'rent_short' && (
                        <div className="pt-2 border-t border-[#14171A]/[0.08]">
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
                        <div className="space-y-3 pt-2 border-t border-[#14171A]/[0.08]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-card text-[#14171A]">
                              {t('Территория, охрана и доступ для гостей', 'Project-Level Access, Security & Visitor Policy')}
                            </h3>
                            {activeComplex.googleMapsUri && (
                              <a
                                href={activeComplex.googleMapsUri}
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
                            <div className="p-3 rounded-xl bg-[#F7F8F6] border border-[#14171A]/[0.08] space-y-1">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-[#5E666E] block">
                                {t('Безопасность и территория', 'Territory & Security')}
                              </span>
                              <div className="text-[#14171A] font-medium">
                                {activeComplex.projectDetails.isGatedCommunity
                                  ? t('Закрытая охраняемая территория', 'Gated Community')
                                  : t('Свободный подъезд', 'Open Access')}
                                {activeComplex.projectDetails.security247 ? ' · 24/7 CCTV & Guard' : ''}
                              </div>
                              {activeComplex.projectDetails.visitorAccessPolicy && (
                                <p className="text-[11px] text-[#5E666E]">
                                  {activeComplex.projectDetails.visitorAccessPolicy}
                                </p>
                              )}
                            </div>
                            <div className="p-3 rounded-xl bg-[#F7F8F6] border border-[#14171A]/[0.08] space-y-1">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-[#5E666E] block">
                                {t('Заезд, выезд и парковка', 'Check-in / Out & Parking')}
                              </span>
                              <div className="text-[#14171A] font-medium">
                                {activeComplex.projectDetails.checkInWindow || '15:00 – 22:00'} /{' '}
                                {activeComplex.projectDetails.checkOutTime || '11:00'}
                              </div>
                              {activeComplex.projectDetails.parkingType && (
                                <p className="text-[11px] text-[#5E666E]">
                                  {activeComplex.projectDetails.parkingType}
                                </p>
                              )}
                            </div>
                          </div>
                          {activeComplex.projectDetails.visitorAmenities?.length > 0 && (
                            <div className="p-3 rounded-xl bg-[#F7F8F6] border border-[#14171A]/[0.08] space-y-1.5">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-[#075E59] font-semibold block">
                                {t('Удобства для гостей', 'Accessible to Day Visitors')}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {activeComplex.projectDetails.visitorAmenities.map((va) => (
                                  <span
                                    key={va}
                                    className="px-2 py-0.5 rounded bg-white border border-[#14171A]/[0.1] text-[11px] text-[#14171A]"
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
                          <div className="space-y-2.5 pt-2 border-t border-[#14171A]/[0.08]">
                            <h3 className="text-card text-[#14171A]">
                              {t('Подробнее о квартире', 'Selected Unit Specifications')} · {selectedUnit.name}
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                              {selectedUnit.bedConfiguration && (
                                <div className="p-2.5 rounded-lg bg-[#F7F8F6] border border-[#14171A]/[0.08]">
                                  <span className="text-[#5E666E] block">{t('Кровати', 'Beds')}</span>
                                  <span className="text-[#14171A] font-medium">{selectedUnit.bedConfiguration}</span>
                                </div>
                              )}
                              {selectedUnit.wifiMbps && (
                                <div className="p-2.5 rounded-lg bg-[#F7F8F6] border border-[#14171A]/[0.08]">
                                  <span className="text-[#5E666E] block">Wi-Fi</span>
                                  <span className="text-[#14171A] font-mono font-medium">{selectedUnit.wifiMbps} Mbps</span>
                                </div>
                              )}
                              {selectedUnit.checkInMethod && (
                                <div className="p-2.5 rounded-lg bg-[#F7F8F6] border border-[#14171A]/[0.08]">
                                  <span className="text-[#5E666E] block">{t('Заселение', 'Check-in')}</span>
                                  <span className="text-[#14171A] font-medium capitalize">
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
                                    className="px-2 py-1 rounded-md bg-[#C89B3C]/12 border border-[#A57A22]/30 text-[11px] text-[#14171A]"
                                  >
                                    {translateAmenity(ua, lang)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                      {/* Amenities 2-Column Grid */}
                      <div className="space-y-3 pt-2 border-t border-[#14171A]/[0.08]">
                        <h3 className="text-card text-[#14171A]">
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
                              <div key={am} className="flex items-center gap-2.5 text-[#14171A]">
                                <Icon className="w-4 h-4 text-[#075E59] shrink-0" />
                                <span>{translateAmenity(am, lang)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* House Rules & Cancellation */}
                      <div className="space-y-2 pt-2 border-t border-[#14171A]/[0.08]">
                        <h3 className="text-card text-[#14171A]">
                          {t('Правила проживания', 'House Rules & Flexibility')}
                        </h3>
                        <ul className="space-y-1.5 text-[#5E666E]">
                          {(
                            activeComplex?.houseRules || [
                              t(
                                'Уточните у координатора, можно ли заехать после 15:00.',
                                'Check-in after 15:00 with on-island team greeting'
                              ),
                              t('Уточните, нужно ли выехать до 11:00.', 'Check-out before 11:00'),
                              t(
                                'Перед заездом узнайте, кто подаёт уведомление о вашем проживании (TM30).',
                                'TM30 local registration handled automatically'
                              ),
                            ]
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
                          <div className="space-y-2.5 pt-2 border-t border-[#14171A]/[0.08]">
                            <h3 className="text-card text-[#14171A]">
                              {t(
                                `Отзывы гостей (${propReviews.length})`,
                                `Verified Guest Reviews (${propReviews.length})`
                              )}
                            </h3>
                            <div className="space-y-2">
                              {propReviews.slice(0, 4).map((rev) => (
                                <div
                                  key={rev.id}
                                  className="p-3 rounded-xl bg-[#F7F8F6] border border-[#14171A]/[0.08] space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-[#14171A]">{rev.authorName}</span>
                                    <span className="text-[#A57A22] font-mono font-semibold">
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
                    <div className="lg:col-span-5 lg:sticky lg:top-6 bg-white border border-[#14171A]/[0.1] rounded-2xl p-5 space-y-5 text-xs shadow-[0_8px_28px_rgba(20,23,26,0.06)]">
                      {/* Primary Intent Switch: Request Booking vs Ask a Question */}
                      {activeComplex && onCreateEnquiry && (
                        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2EFE9] border border-[#14171A]/[0.08] rounded-xl">
                          <button
                            type="button"
                            onClick={() => {
                              setWidgetIntent('book');
                              setActionError(null);
                            }}
                            className={`py-2 px-3 rounded-lg font-semibold transition-colors cursor-pointer ${
                              widgetIntent === 'book'
                                ? 'bg-[#075E59] text-white'
                                : 'text-[#5E666E] hover:text-[#14171A]'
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
                                : 'text-[#5E666E] hover:text-[#14171A]'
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
                            <h3 className="text-card text-[#14171A]">
                              {t('Вопрос об объекте', 'Ask About This Property')}
                            </h3>
                            <p className="text-[#5E666E] mt-0.5">
                              {t(
                                `Номер объекта — ${getPropertyDisplayCode(activeComplex)}. Связаться с нами можно по почте ${ADMIN_CONTACT_EMAIL} или в WhatsApp по номеру ${ADMIN_WHATSAPP_DISPLAY}.`,
                                `ID ${getPropertyDisplayCode(activeComplex)} · Routed to ${ADMIN_CONTACT_EMAIL} and WhatsApp ${ADMIN_WHATSAPP_DISPLAY}.`
                              )}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[11px] text-[#5E666E] block mb-1">
                                {t('Ваше имя', 'Your Name')}
                              </label>
                              <input
                                type="text"
                                required
                                value={questionName}
                                onChange={(e) => setQuestionName(e.target.value)}
                                placeholder={t('Иван Петров', 'Alex Morgan')}
                                className="w-full px-3 py-2 bg-white border border-[#14171A]/[0.14] rounded-lg text-[#14171A] outline-none focus:border-[#075E59]"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] text-[#5E666E] block mb-1">
                                {t('Телефон или WhatsApp', 'Phone / WhatsApp')}
                              </label>
                              <input
                                type="text"
                                value={questionPhone}
                                onChange={(e) => setQuestionPhone(e.target.value)}
                                placeholder="+66 / +7 ..."
                                className="w-full px-3 py-2 bg-white border border-[#14171A]/[0.14] rounded-lg text-[#14171A] outline-none focus:border-[#075E59]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-[11px] text-[#5E666E] block mb-1">Email</label>
                            <input
                              type="email"
                              required
                              value={questionEmail}
                              onChange={(e) => setQuestionEmail(e.target.value)}
                              placeholder="name@example.com"
                              className="w-full px-3 py-2 bg-white border border-[#14171A]/[0.14] rounded-lg text-[#14171A] outline-none focus:border-[#075E59]"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] text-[#5E666E] block mb-1">
                              {t('Спросите об условиях аренды, скидках, проживании с питомцами или просмотре', 'Your Question (dates, discounts, pets, viewing)')} *
                            </label>
                            <textarea
                              required
                              rows={4}
                              value={questionText}
                              onChange={(e) => setQuestionText(e.target.value)}
                              placeholder={t(
                                `Можно ли снять ${selectedUnit.name} с ${checkInDate}?`,
                                `Hi Pavel, I would like to ask about ${selectedUnit.name} starting ${checkInDate}...`
                              )}
                              className="w-full px-3 py-2 bg-white border border-[#14171A]/[0.14] rounded-lg text-[#14171A] outline-none focus:border-[#075E59]"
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
                            className="w-full py-3 bg-[#075E59] hover:bg-[#0B3A3A] text-white font-bold text-sm rounded-xl transition-colors cursor-pointer disabled:opacity-55"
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
                              className="py-2 px-3 rounded-lg bg-[#ECF7F2] border border-[#157F56]/30 hover:bg-[#DCF0E7] text-[#157F56] font-semibold text-center inline-flex items-center justify-center gap-1.5"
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
                              className="py-2 px-3 rounded-lg bg-white border border-[#14171A]/[0.14] hover:border-[#075E59] text-[#14171A] font-semibold text-center inline-flex items-center justify-center gap-1.5"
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
                                    : 'bg-[#F2EFE9] text-[#5E666E] hover:text-[#14171A]'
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
                                    : 'bg-[#F2EFE9] text-[#5E666E] hover:text-[#14171A]'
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
                                  : 'bg-[#F2EFE9] text-[#5E666E] hover:text-[#14171A]'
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
                                : 'bg-[#F2EFE9] text-[#5E666E] hover:text-[#14171A]'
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
                                : 'bg-[#F2EFE9] text-[#5E666E] hover:text-[#14171A]'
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
                              <span className="font-display font-bold text-2xl text-[#14171A] font-mono tabular-nums">
                                {formatPrice(
                                  saleUsd
                                )}
                              </span>
                              <span className="text-[#5E666E] ml-1.5 font-mono">{currency}</span>
                            </div>
                          ) : modalActionMode === 'rent_long' ? (
                            <div>
                              <span className="font-display font-bold text-2xl text-[#14171A] font-mono tabular-nums">
                                {formatPrice(
                                  monthlyUsd
                                )}
                              </span>
                              <span className="text-[#5E666E] ml-1">
                                {t('/ месяц', '/ month')}
                              </span>
                            </div>
                          ) : (
                            <div>
                              <span className="font-display font-bold text-2xl text-[#14171A] font-mono tabular-nums">
                                {formatPrice(
                                  activeComplex
                                    ? effectiveNightlyRate
                                    : nightlyUsd
                                )}
                              </span>
                              <span className="text-[#5E666E] ml-1">
                                {t('/ ночь', '/ night')}
                              </span>
                            </div>
                          )}

                          {activeComplex?.rateCard?.instantBook && modalActionMode !== 'buy' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#075E59] shrink-0">
                              <Zap className="w-3.5 h-3.5 text-[#A57A22]" />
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
                              <div className="px-3 py-2 rounded-lg bg-[#C89B3C]/12 border border-[#A57A22]/30 text-[11px] text-[#8F6818] flex items-center justify-between gap-2">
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
                        <div className="border border-[#14171A]/[0.14] rounded-xl divide-y divide-[#14171A]/[0.1] bg-white">
                          <div className="grid grid-cols-2 divide-x divide-[#14171A]/[0.1]">
                            <div className="p-3">
                              <label className="text-[10px] uppercase tracking-wider text-[#5E666E] block">
                                {t('Заезд', 'Check-in')}
                              </label>
                              <input
                                type="date"
                                value={checkInDate}
                                onChange={(e) => { if (e.target.value && e.target.validity.valid) handleCheckInChange(e.target.value); }}
                                className="w-full bg-transparent text-[#14171A] font-mono mt-1 outline-none [color-scheme:light]"
                              />
                            </div>
                            <div className="p-3">
                              <label className="text-[10px] uppercase tracking-wider text-[#5E666E] block">
                                {modalActionMode === 'rent_short'
                                  ? t('Дата выезда и число ночей', 'Check-out / Nights')
                                  : t('Месяцев', 'Months')}
                              </label>
                              <div className="flex items-center gap-1.5 mt-1">
                                <input
                                  type="number"
                                  min={1}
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
                                  className="w-16 bg-[#F7F8F6] border border-[#14171A]/[0.14] rounded px-2 py-0.5 text-[#14171A] font-mono outline-none"
                                />
                              </div>
                              <p className="text-[11px] text-[#5E666E] font-mono mt-1">
                                {t('Выезд', 'Check-out')} {modalActionMode === 'rent_short'
                                  ? addDaysIso(checkInDate, durationCount)
                                  : stayRange(checkInDate, activeStay ? stayDurationMonths : durationCount, 'months')?.end}
                              </p>
                            </div>
                          </div>

                          <div className="p-3 flex items-center justify-between">
                            <div>
                              <span className="text-[10px] uppercase tracking-wider text-[#5E666E] block">
                                {t('Гости', 'Guests')}
                              </span>
                              <span className="text-[#14171A] font-medium tabular-nums">
                                {guestsCount}{' '}
                                {t('чел.', guestsCount === 1 ? 'guest' : 'guests')}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setGuestsCount((g) => Math.max(1, g - 1))}
                                className="w-6 h-6 rounded-full border border-[#14171A]/[0.18] hover:border-[#075E59] text-[#14171A] cursor-pointer"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={() => setGuestsCount((g) => Math.min(16, g + 1))}
                                className="w-6 h-6 rounded-full border border-[#14171A]/[0.18] hover:border-[#075E59] text-[#14171A] cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        activeComplex && (
                          <div className="bg-white border border-[#14171A]/[0.1] p-4 rounded-xl space-y-2">
                            <div className="flex items-center justify-between text-[#14171A]">
                              <span className="text-[#5E666E]">
                                {t('Форма владения', 'Ownership')}
                              </span>
                              <span className="font-medium">
                                {getOwnershipLabel(activeComplex.ownershipType, lang)}
                              </span>
                            </div>
                            {activeComplex.completionQuarter && (
                              <div className="flex items-center justify-between text-[#14171A]">
                                <span className="text-[#5E666E]">{t('Срок сдачи', 'Handover')}</span>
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
                            `До заезда должно оставаться не менее ${canonicalQuote.advanceNoticeDays} дн.`,
                            `Host requires at least ${canonicalQuote.advanceNoticeDays} day(s) advance notice.`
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
                          className="w-full px-3.5 py-2.5 bg-white border border-[#14171A]/[0.14] rounded-xl text-[#14171A] placeholder-[#8A929A] outline-none focus:border-[#075E59]"
                        />
                      </div>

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
                      {/* Itemized Breakdown (synced with Canonical Calendar) */}
                      {hasQuote && modalActionMode === 'rent_short' && durationCount <= 180 && (
                        <div className="space-y-2 pt-2 border-t border-[#14171A]/[0.08] text-[#424950]">
                          <div className="flex justify-between">
                            <span>
                              {formatPrice(effectiveNightlyRate)} × {durationCount}{' '}
                              {t('ноч.', 'nights')} ({activeSeason.shortLabel})
                            </span>
                            <span className="font-mono tabular-nums text-[#14171A]">
                              {formatPrice(nightlySubtotal)}
                            </span>
                          </div>
                          {appliedDiscountPct > 0 && (
                            <div className="flex justify-between text-[#157F56] font-medium">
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
                              <span className="font-mono tabular-nums text-[#14171A]">{formatPrice(cleaningFee)}</span>
                            </div>
                          )}
                          {canonicalQuote.securityDeposit > 0 && (
                            <div className="flex justify-between text-[11px] text-[#5E666E]">
                              <span>{t('Возвратный депозит при заезде', 'Refundable deposit (at check-in)')}</span>
                              <span className="font-mono tabular-nums">
                                {formatPrice(canonicalQuote.securityDeposit)}
                              </span>
                            </div>
                          )}
                          {activeComplex?.rateCard?.utilityBillingMode &&
                            activeComplex.rateCard.utilityBillingMode !== 'included' && (
                              <div className="text-[10px] text-[#5E666E]">
                                {activeComplex.rateCard.utilityBillingMode === 'metered_electricity'
                                  ? t('Электричество оплачивается по счётчику при выезде.', 'Electricity billed by meter at check-out.')
                                  : t('Электричество и вода оплачиваются по счётчикам.', 'Electricity & water billed by meter.')}
                              </div>
                            )}
                          <div className="flex justify-between pt-2 border-t border-[#14171A]/[0.08] font-bold text-sm text-[#14171A]">
                            <span>{t('Итого', 'Total (Payment Protected)')}</span>
                            <span className="font-mono tabular-nums">
                              {formatPrice(nightlyFinalTotal)} {currency}
                            </span>
                          </div>
                        </div>
                      )}

                      {hasQuote && modalActionMode === 'rent_long' && (
                        <div className="flex justify-between pt-2 border-t border-[#14171A]/[0.08] font-bold text-sm text-[#14171A]">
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
                        <p className="text-[11px] text-[#A57A22] font-medium text-center">
                          {t(
                            'Войдите через Google, чтобы сохранить заявку и следить за её статусом в личном кабинете.',
                            'Sign in with Google in 1 click to send your booking request & track it in My Hub.'
                          )}
                        </p>
                      )}

                      {/* Primary Reserve CTA */}
                      <button
                        type="button"
                        disabled={
                          !!issue || !hasQuote || actionLoading ||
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
                        className="w-full py-3 bg-[#075E59] hover:bg-[#0B3A3A] text-white font-bold text-sm rounded-xl transition-colors cursor-pointer disabled:opacity-55"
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
    </section>
  );
}

function guestGenitive(count: number) {
  return count % 10 === 1 && count % 100 !== 11 ? 'гостя' : 'гостей';
}
