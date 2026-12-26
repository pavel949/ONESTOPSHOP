import GuestParty,{emptyParty,partyNote} from './GuestParty';
import { thb } from '../domain/thb';
import {areaLabel} from '../domain/areaNames';
import {GuestRequests, guestCancelled} from './GuestRequest';
import { responsive } from '../utils/responsiveImage';
import { StayHost } from './StayHost'
import {supportsProjectIntent,saleReference} from '../domain/projectIntent'
import {unitSaleMode} from '../domain/projectShowcase'
import {useProjects} from './ProjectDirectory'
import {RequestReceipt} from './RequestFields'
import {ResidenceCounts,useResidenceInventory} from './ResidenceCounts'
import {managedResales} from '../domain/managedResales'
import {ManagedResaleDetails} from './ManagedResaleCard'
import {ManagedHomes} from './ManagedHomes'
import {getEffectiveCalendarOwnership} from '../utils/platformRegistries'
import {StayFields,BookingAction} from './StayFields'
import {BuyerService} from './BrokerRequest'
import {LocalTranslation} from './LocalTranslation';
import {validPoint,landmarkDetails,mapRoute} from '../domain/catalogPresentation';
import RentalCheckout from './RentalCheckout';
import {destinationDay} from '../domain/destinationClock';
import {formatThb} from '../domain/seasonRules';
import {useResidence} from './ResidenceLanding';
import {PropertyCover} from './PropertyCover';
import {HotelMenu,HotelPlaces,HotelStrengths,hasHalls} from './HotelSections';
import {useHotelCard} from '../services/hotelCard';
import {isHotel,propertyFacts} from '../domain/hotelCard';
import {homesForSale} from '../domain/saleStock';
import {ProfileFields} from './BangGuide';
import { depositUsd, bookingNotice} from '../domain/residenceTerms';
import {ArrivalTerms} from './ArrivalTerms';
import {UnitBoard} from './UnitBoard';
import {rentalProblem} from '../domain/rentalGuard';
import {useRentalInventory} from './useRentalInventory';
import { minAllowedStayDays, stayRange } from '../domain/realEstate';
import { isForSale } from '../domain/buySearch';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  MapPin,
  Star,
  Heart,
  Edit3,
  Camera,
  Video,
  X,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  BedDouble,
  Bath,
  Maximize2,
  CheckCircle,
  Calendar,
  Layers,
  Eye,
  Compass,
  Play,
  Sparkles,
  KeyRound,
  AlertTriangle,
  MessageSquare,
  Mail,
  ExternalLink,
} from 'lucide-react';
import PlatformIcon from './PlatformIcon';
import { inferRuleIconKey, inferSurroundingMeta } from '../domain/platformIcons';
import {
  mediaScopeLabel,
  resolveComplexDisplayMode,
  summarizeComplexRules,
  summarizeComplexSurroundings,
} from '../domain/complexArchitecture';
import {
  PurchaseInquiryParams,
  BookingRecord,
  DistanceCategory,
  EnquiryType,
  PaymentMethodId,
  PlatformPromotion,
  PropertyComplex,
  PropertyUnit,
  PropertyUnitSummary,
  UnifiedUserProfile,
} from '../types';
import {
  PUBLIC_CONTACT_EMAIL,
  HAS_PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
  getPropertyDisplayCode,
} from '../utils/contactRouting';
import { calculateAirbnbStayQuote, diffDaysIso } from '../utils/pricingCalendar';
import { enrichProjectWithDefaults } from '../data/seedCatalog';
import { fetchPropertyUnits } from '../services/firestoreService';
import {
  resolveFloorplanImage,
  resolveListingImage,
  resolvePropertyGallery,
} from '../assets/media';
import PropertyMedia from './PropertyMedia';
import ProjectInteractiveMap from './ProjectInteractiveMap';
import CanonicalCalendar from './CanonicalCalendar';
import ProjectLegalPanel from './ProjectLegalPanel';
import BulkUnitsModal from './BulkUnitsModal';
import ProjectListingsPanel from './ProjectListingsPanel';
import type { PhysicalUnit } from '../types';
import { fetchPropertyStructure } from '../services/propertyStructure';
import { buildSeedStructure } from '../data/seedCatalog';
import type { DeveloperProfile, DocumentRecord, ProjectBuilding, ProjectPhase, ProjectUpdate } from '../types';
import CurrencyConverterWidget, { InstantPriceConverter } from './CurrencyConverterWidget';
import {
  CheckoutSettlementPanel,
  resolvePromoDiscountPct,
  verifyAndConfirmPayment,
} from './CheckoutSettlementPanel';
import { AppLang, translateAmenity, useLanguage } from '../i18n';
import ProjectStatusPanel from './ProjectStatusPanel';
import ContactActions from './ContactActions';
import { fetchDevelopers, fetchIsProjectOwner, fetchProjectDocuments, fetchProjectUpdates } from '../services/projectChain';
import { buildDeveloperDirectory } from '../data/seedCatalog';
import { useCurrency } from '../currency';
import { enumLabel } from '../utils/enumLabels';

interface ProjectProfilePageProps {
  purchaseContext?: boolean;
  initialStay?: {nightly?:boolean;unitId?:string;from:string;until:string;guests:number;update?:(from:string,until:string,guests:number)=>void};
  project: PropertyComplex;
  promotions?: PlatformPromotion[];
  bookings?: BookingRecord[];
  destinationName: string;
  isAuthenticated: boolean;
  isAdmin: boolean;
  profile: UnifiedUserProfile | null;
  isSaved: boolean;
  onToggleSave?: () => void;
  onBack: () => void;
  onEditProject?: (project: PropertyComplex) => void;
  onRequireAuth: () => void;
  onGoToMyHub?: () => void;
  onBookComplexUnit: (params: {
    unitId?:string;
    complex: PropertyComplex;
    unitName: string;
    durationCount: number;
    durationUnit: 'months' | 'days';
    unitRate: number;
    guestsCount?: number;
    totalAmountOverride?: number;
    quotedThb?: number;
    checkInDate: string;
    notes?: string;
    promoDiscountAmount?: number;
    promoCode?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
  }) => Promise<void>;
  onSubmitComplexPurchase: (params: PurchaseInquiryParams) => Promise<void>;
  onCreateEnquiry?: (params: {
    onCreated?:(id:string)=>void;
    enquiryType: EnquiryType;
    subjectTitle: string;
    propertyId?: string;
    propertyCode?: string;
    unitName?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    checkInDate?: string;
    guests?: number;
    message: string;
  }) => Promise<void>;
}

function getEmbedVideoUrl(url: string): { kind: 'iframe' | 'video'; src: string } {
  const trimmed = url.trim();
  const ytWatch = trimmed.match(/youtube\.com\/watch\?v=([a-zA-Z0-9_-]+)/);
  if (ytWatch) {
    return { kind: 'iframe', src: `https://www.youtube.com/embed/${ytWatch[1]}?rel=0` };
  }
  const ytShort = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
  if (ytShort) {
    return { kind: 'iframe', src: `https://www.youtube.com/embed/${ytShort[1]}?rel=0` };
  }
  if (trimmed.includes('youtube.com/embed/') || trimmed.includes('player.vimeo.com/')) {
    return { kind: 'iframe', src: trimmed };
  }
  const vimeo = trimmed.match(/vimeo\.com\/(\d+)/);
  if (vimeo) {
    return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeo[1]}` };
  }
  return { kind: 'video', src: trimmed };
}

function getCategoryMeta(cat: DistanceCategory, lang: AppLang) {
  return inferSurroundingMeta(cat, lang);
}

/** Nothing is shown until the owner has said how the home is furnished. */
function getFurnishingLabel(
  furnishing: PropertyUnit['furnishing'] | undefined,
  lang: AppLang
): string {
  if (furnishing === 'designer_package') {
    return lang === 'ru' ? 'Дизайнерская мебель' : 'Designer Furnished';
  }
  if (furnishing === 'unfurnished') {
    return lang === 'ru' ? 'Без мебели' : 'Unfurnished';
  }
  if (furnishing === 'fully_furnished') return lang === 'ru' ? 'С мебелью' : 'Fully Furnished';
  return '';
}

function addDaysIso(dateStr: string, days: number): string {
  const base = new Date(dateStr || Date.now());
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
  }
  base.setDate(base.getDate() + days);
  return base.toISOString().split('T')[0];
}

export default function ProjectProfilePage({
  initialStay,
  purchaseContext = false,
  project: rawProject,
  promotions,
  bookings = [],
  destinationName,
  isAuthenticated,
  isAdmin,
  profile,
  isSaved,
  onToggleSave,
  onBack,
  onEditProject,
  onRequireAuth,
  onGoToMyHub,
  onBookComplexUnit,
  onSubmitComplexPurchase,
  onCreateEnquiry,
}: ProjectProfilePageProps) {
  const { lang, t } = useLanguage();
  const { currency, formatPrice } = useCurrency();

  const demo = Boolean(import.meta.env?.DEV && import.meta.env.VITE_CATALOG_PREVIEW === 'true' && rawProject.ownerId === 'catalog_preview');
  const project = useMemo(() => demo ? enrichProjectWithDefaults(rawProject) : rawProject, [rawProject, demo]);
  const projectCode = useMemo(() => getPropertyDisplayCode(project), [project]);
  const hotel = isHotel(project);
  const hotelCard = useHotelCard(project.id, hotel);
  const canEdit = isAdmin || Boolean(profile?.userId && project.ownerId === profile.userId);

  // Media Hub state
  const [mediaTab, setMediaTab] = useState<'photos' | 'videos'>('photos');
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  // Location Map & Distance Matrix highlight
  const [activeLandmarkLabel, setActiveLandmarkLabel] = useState<string | null>(null);
  const [activeAnchor, setActiveAnchor] = useState<string>('residence-info');

  // Units catalog state
  const [fetchedUnits, setFetchedUnits] = useState<PropertyUnit[]>([]);
  const [loadingUnits, setLoadingUnits] = useState(true);
  const [unitError, setUnitError] = useState(false);
  const [reloadUnits, retryUnits] = useState(0);

  // Unit filters
  const [phases, setPhases] = useState<ProjectPhase[]>([]);
  const [buildings, setBuildings] = useState<ProjectBuilding[]>([]);
  const [structureRevision, refreshStructure] = useState(0);
  const [ownerSaleIds,setOwnerSaleIds] = useState<string[]>([]);
  const [structureId,setStructureId]=useState('');
  const [physicalUnits, setPhysicalUnits] = useState<PhysicalUnit[]>([]);
  const [updates, setUpdates] = useState<ProjectUpdate[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [isOwnerOfUnit, setIsOwnerOfUnit] = useState(false);
  const [storedDevelopers, setStoredDevelopers] = useState<DeveloperProfile[]>([]);
  const seesOwnersContent = isOwnerOfUnit || canEdit;
  useEffect(() => {
    let alive = true;
    const uid = profile?.userId;
    (uid ? fetchIsProjectOwner(project.id, uid) : Promise.resolve(false)).then((v) => alive && setIsOwnerOfUnit(v));
    return () => {
      alive = false;
    };
  }, [project.id, profile?.userId]);
  useEffect(() => {
    let alive = true;
    fetchProjectUpdates(project.id, seesOwnersContent)
      .then((list) => alive && setUpdates(list))
      .catch(() => alive && setUpdates([]));
    fetchProjectDocuments(project.id, seesOwnersContent)
      .then((list) => alive && setDocuments(list))
      .catch(() => alive && setDocuments([]));
    return () => {
      alive = false;
    };
  }, [project.id, seesOwnersContent]);
  useEffect(() => {
    let alive = true;
    fetchDevelopers(false, project.destinationId)
      .then((list) => alive && setStoredDevelopers(list))
      .catch(() => alive && setStoredDevelopers([]));
    return () => {
      alive = false;
    };
  }, [project.destinationId]);
  const developer = useMemo(() => {
    const dir = buildDeveloperDirectory([project], project.destinationId, storedDevelopers);
    return dir.find((e) => e.projects.some((p) => p.id === project.id))?.profile ?? null;
  }, [project, storedDevelopers]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  useEffect(() => {
    let alive = true;
    // Preview catalog (nothing seeded in Firestore yet): show the seed structure so the page is complete.
    const previewStructure = () => {
      if (!demo) return null;
      const seed = buildSeedStructure('catalog_preview');
      return {
        phases: seed.phases.filter((x) => x.propertyId === project.id).sort((a, b) => a.order - b.order),
        buildings: seed.buildings.filter((x) => x.propertyId === project.id),
        units: seed.units.filter((x) => x.propertyId === project.id),
      };
    };
    const apply = (st: { phases: ProjectPhase[]; buildings: ProjectBuilding[]; units: PhysicalUnit[] }) => {
      if (!alive) return;
      setPhases(st.phases);
      setBuildings(st.buildings);
      setPhysicalUnits(st.units);
    };
    setStructureId('');
    fetchPropertyStructure(project.id)
      .then((st) => {
        const empty = st.phases.length + st.buildings.length + st.units.length === 0;
        apply(empty ? previewStructure() ?? st : st);
        if(alive)setStructureId(project.id);
      })
      .catch(() => {
        const fallback = previewStructure();
        if (fallback) apply(fallback);
      });
    return () => {
      alive = false;
    };
  }, [project.id, structureRevision, demo]);
  const [unitBedFilter, setUnitBedFilter] = useState<'all' | 0 | 1 | 2 | 3>('all');
  const [unitFloorTier, setUnitFloorTier] = useState<'all' | 'low' | 'mid' | 'high'>('all');
  const [unitSort, setUnitSort] = useState<'price_asc' | 'area_desc' | 'floor_desc'>('price_asc');
  const [unitTermView, setUnitTermView] = useState<'rent_long' | 'rent_short' | 'buy'>(() =>
    purchaseContext ? 'buy' : initialStay?.nightly&&project.dealModes?.includes('rent_short')?'rent_short':
    project.dealModes?.includes('rent_long')
      ? 'rent_long'
      : project.dealModes?.includes('rent_short')
        ? 'rent_short'
        : 'buy'
  );

  // Selected unit for Booking + Inspection Drawer
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(initialStay?.unitId??null);
  const [inspectingUnit, setInspectingUnit] = useState<PropertyUnit | null>(null);
  const [inspectTab, setInspectTab] = useState<'photos' | 'floorplan'>('photos');
  const [inspectPhotoIdx, setInspectPhotoIdx] = useState(0);

  // Booking Panel inputs
  const [checkInDate, setCheckInDate] = useState(
    () => initialStay?.from || destinationDay(project.destinationId,new Date(Date.now()+7*86400000))
  );
  const [durationMonths, setDurationMonths] = useState(3);
  const [durationNights, setDurationNights] = useState(initialStay?Math.max(1,diffDaysIso(initialStay.from,initialStay.until)):7);
  const [guestsCount, setGuestsCount] = useState(initialStay?.guests||2);
  const [party, setParty] = useState(emptyParty);
  const [includeTransfer, setIncludeTransfer] = useState(false);
  const [bookingNotes, setBookingNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('card');
  const [promoCode, setPromoCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receiptId,setReceiptId]=useState('')
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [panelMode, setPanelMode] = useState<'book' | 'question'>('book');
  const [questionPhone, setQuestionPhone] = useState(profile?.phone || '');
  const [questionMessage, setQuestionMessage] = useState('');

  const listingsPanel=(
      <ProjectListingsPanel
        project={project}
        phases={phases}
        buildings={buildings}
        physicalUnits={physicalUnits}
        structureReady={structureId===project.id}
        onApproved={() => refreshStructure(n => n+1)}
        onSaleIds={setOwnerSaleIds}
        phaseFilter={phaseFilter}
        buildingFilter={buildingFilter}
        uid={profile?.userId}
        isOperator={canEdit}
        isAuthenticated={isAuthenticated}
        onRequireAuth={onRequireAuth}
      />
  )
  const reference=useResidence(project.id,project.destinationId)?.item;
  const {sales:managedSales}=useResidenceInventory(reference?.id??project.id);
  const resales=managedResales.filter(u=>managedSales.some(s=>s.id===u.id&&s.project===u.project));
  const gallery = useMemo(() => {
    if (demo) return resolvePropertyGallery(project.id, project.area, project.destinationId, project.galleryImages);
    const shared = reference?.images ?? [];
    const custom = [...(project.galleryImages || []), project.image].filter(Boolean);
    // Regexes, not path literals: these paths may be relative (stored) or on the media origin (built).
    const sources = /\/bang\/common\//.test(shared[0] ?? '')
      ? [...shared, ...custom.filter(src => !/\/bang\/homes\//.test(src))]
      : [...custom, ...shared];
    return [...new Set(sources.map(src => resolveListingImage(src, project.area, project.destinationId)))];
  }, [project, demo,reference]);

  // Fetch live units from Firestore subcollection
  useEffect(() => {
    let mounted = true;
    setLoadingUnits(true);
    setUnitError(false);
    setFetchedUnits([]);
    setInspectingUnit(null);
    setUnitTermView(purchaseContext ? 'buy' : initialStay?.nightly&&project.dealModes?.includes('rent_short')?'rent_short':
      project.dealModes?.includes('rent_long') ? 'rent_long' :
      project.dealModes?.includes('rent_short') ? 'rent_short' : 'buy');
    setSelectedUnitId(initialStay?.unitId??null);
    setReceiptId('');setSubmitSuccess(null);
    setSubmitError(null);
    setActiveLandmarkLabel(null);
    setMediaTab('photos');
    setActiveVideoIdx(0);

    fetchPropertyUnits(project.id)
      .then((list) => {
        if (mounted) setFetchedUnits(list);
      })
      .catch(() => {
        if (mounted) setUnitError(true);
      })
      .finally(() => {
        if (mounted) setLoadingUnits(false);
      });

    return () => {
      mounted = false;
    };
  }, [project.id, reloadUnits, purchaseContext]);

  // Keyboard shortcuts for Lightbox
  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % gallery.length));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + gallery.length) % gallery.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, gallery.length]);

  // Unified enriched units list (merges live Firestore subcollection with enriched project defaults)
  const units = useMemo<PropertyUnit[]>(() => {
    if (loadingUnits || unitError) return [];
    const summaryById = new Map<string, PropertyUnitSummary>(
      (project.unitSummaries || []).map((s) => [s.unitId, s])
    );

    if (fetchedUnits.length > 0) {
      return fetchedUnits.map((u, idx) => {
        const s = summaryById.get(u.id);
        return {
          ...u,
          unitCode: u.unitCode || s?.unitCode,
          building: u.building || s?.building,
          floor: u.floor ?? s?.floor,
          furnishing: u.furnishing || s?.furnishing,
          availableFrom: u.availableFrom || s?.availableFrom,
          minLeaseMonths: u.minLeaseMonths ?? s?.minLeaseMonths ?? 1,
          photos: u.photos && u.photos.length > 0 ? u.photos : s?.photos,
          floorplanImage: u.floorplanImage || s?.floorplanImage,
        };
      });
    }

    return (project.unitSummaries || []).map((s, idx) => ({
      id: s.unitId,
      propertyId: project.id,
      ownerId: project.ownerId,
      unitCode: s.unitCode,
      building: s.building,
      floor: s.floor,
      orientation: s.viewType,
      furnishing: s.furnishing,
      availableFrom: s.availableFrom,
      minLeaseMonths: s.minLeaseMonths ?? 1,
      name: s.name,
      bedrooms: s.bedrooms,
      bathrooms: s.bathrooms ?? 0,
      areaSqm: s.areaSqm,
      viewType: s.viewType || '',
      pricePerNight: s.pricePerNight,
      pricePerMonth: s.pricePerMonth,
      salePrice: s.salePrice,
      availableCount: s.availableCount,
      availabilityStatus: 'available',
      photos: s.photos,
      floorplanImage: s.floorplanImage,
      videoUrl: s.videoUrl,
    }));
  }, [fetchedUnits, project, loadingUnits, unitError]);

  const placement=useProjects(project.destinationId,[project]).find(r=>r.key===project.id)?.setting;
  const referenceUnit=saleReference(project,units,placement);
  const matchingUnits = useMemo(() => {
    const list = units.filter((u) => {
      if (!supportsProjectIntent(project,u,unitTermView,placement)) return false;
      if (unitFloorTier !== 'all' && u.floor == null) return false;
      if (phaseFilter !== 'all' && u.phaseId !== phaseFilter) return false;
      if (buildingFilter !== 'all' && u.buildingId !== buildingFilter) return false;
      if (unitBedFilter !== 'all') {
        if (unitBedFilter === 3 ? u.bedrooms < 3 : u.bedrooms !== unitBedFilter) return false;
      }
      const floor = u.floor ?? 1;
      if (unitFloorTier === 'low' && floor > 3) return false;
      if (unitFloorTier === 'mid' && (floor < 4 || floor > 5)) return false;
      if (unitFloorTier === 'high' && floor < 6) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (unitSort === 'area_desc') return b.areaSqm - a.areaSqm;
      if (unitSort === 'floor_desc') return (b.floor ?? 1) - (a.floor ?? 1);
      const priceOf = (x: PropertyUnit) =>
        unitTermView === 'buy'
          ? x.salePrice || Number.MAX_SAFE_INTEGER
          : unitTermView === 'rent_short'
            ? x.pricePerNight || x.pricePerMonth / 30 || Number.MAX_SAFE_INTEGER
            : x.pricePerMonth || x.pricePerNight * 30 || Number.MAX_SAFE_INTEGER;
      return priceOf(a) - priceOf(b);
    });
  }, [units, project, placement, phaseFilter, buildingFilter, unitBedFilter, unitFloorTier, unitSort, unitTermView]);

  // One number of homes for sale for the header, the status panel, the tab and each layout.
  const forSale = useMemo(()=>homesForSale(project,physicalUnits,ownerSaleIds),[project,physicalUnits,ownerSaleIds]);
  const homesLeft = useCallback((u: PropertyUnit, mode: string)=>u.availabilityStatus!=='available' ? 0
    : mode==='buy' ? forSale.byLayout.get(u.id) ?? u.availableCount : u.availableCount,[forSale]);
  const filteredUnits = useMemo(()=>matchingUnits.filter(u=>homesLeft(u,unitTermView)>0),[matchingUnits,homesLeft,unitTermView]);

  const selectedUnit = useMemo(() => {
    if (selectedUnitId) {
      const found = filteredUnits.find((u) => u.id === selectedUnitId);
      if (found) return found;
    }
    return filteredUnits[0] || null;
  }, [selectedUnitId, units, filteredUnits]);

  // An empty purchase result stays in purchase mode. Only explicit user input changes intent.
  const effectiveBookingMode=unitTermView;
  const showContactEmail = effectiveBookingMode === 'buy' || HAS_PUBLIC_CONTACT_EMAIL;

  const rentalRange = effectiveBookingMode === 'buy' ? null : effectiveBookingMode === 'rent_long'
    ? stayRange(checkInDate, durationMonths, 'months') : stayRange(checkInDate, durationNights, 'days');
  const legalMinimum = Math.max(minAllowedStayDays(project.legal),selectedUnit?.minRentStayDays??1);

  // Live pricing breakdown for Instant Booking Panel
  const bookingCalculation = useMemo(() => {
    if (!selectedUnit) return { totalUsd: 0, perUnitUsd: 0, discountUsd: 0, cleaningFee: 0 };
    if (effectiveBookingMode === 'buy') {
      const sale = selectedUnit.salePrice || 0;
      return { totalUsd: sale, perUnitUsd: sale, discountUsd: 0, cleaningFee: 0 };
    }
    if (effectiveBookingMode === 'rent_long') {
      const monthly = selectedUnit.pricePerMonth || 0;
      return {
        totalUsd: monthly * durationMonths,
        perUnitUsd: monthly,
        subtotalUsd: monthly * durationMonths,
        discountUsd: 0,
        promoDiscountUsd: 0,
        extraGuestFeeTotal: 0,
        cleaningFee: 0,
        securityDeposit: depositUsd(project.rateCard, selectedUnit.id),
        unavailableDates: [] as string[],
        belowMinNights: !rentalRange || rentalRange.days < legalMinimum,
        minNightsRequired: legalMinimum,
        violatesAdvanceNotice: bookingNotice(project.rateCard,checkInDate,selectedUnit.id,project.destinationId).closed,
        advanceNoticeDays: 0,
      };
    }
    const q = calculateAirbnbStayQuote({
      checkInDate,
      nights: durationNights,
      guestsCount,
      baseNightlyRate: selectedUnit.pricePerNight || 0,
      rateCard: project.rateCard,
      destinationId: project.destinationId,
      unitId: selectedUnit.id,
      propertyId: project.id,
      unitName: selectedUnit.name,
      bookings,
      unitInventoryCount: selectedUnit.availableCount ?? 1,
    });
    return {
      totalUsd: q.totalUsd,
      totalThb:q.totalThb,
      perUnitUsd: q.avgNightlyUsd,
      subtotalUsd: q.subtotalUsd,
      discountUsd: q.losDiscountUsd,
      promoDiscountUsd: q.promoDiscountUsd,
      extraGuestFeeTotal: q.extraGuestFeeTotal,
      cleaningFee: q.cleaningFee,
      securityDeposit: q.securityDeposit,
      unavailableDates: q.unavailableDates,
      maxNightsAllowed: Math.min(180,q.maxNightsAllowed),
      belowMinNights: q.belowMinNights || !rentalRange || rentalRange.days < legalMinimum,
      minNightsRequired: Math.max(legalMinimum, q.minNightsRequired),
      violatesAdvanceNotice: q.violatesAdvanceNotice,
      advanceNoticeDays: q.advanceNoticeDays,
    };
  }, [selectedUnit, effectiveBookingMode, durationMonths, durationNights, project, checkInDate, guestsCount, bookings]);

  const inventory=useRentalInventory(selectedUnit&&effectiveBookingMode!=='buy'?project.id:undefined,selectedUnit?.id,selectedUnit?.availableCount);
  const blockedRental=effectiveBookingMode!=='buy'&&selectedUnit&&(!inventory?.locked||rentalProblem(checkInDate,
    effectiveBookingMode==='rent_long'?durationMonths:durationNights,effectiveBookingMode==='rent_long'?'months':'days',
    selectedUnit.id,selectedUnit,project.rateCard,inventory.locked));
  const guestLimit = selectedUnit?.maxGuests ?? project.maxGuests;
  const transferNote = includeTransfer ? t('Нужна помощь с трансфером и регистрацией TM30','Airport pickup and TM30 assistance requested') : '';
  const rentalWarning = effectiveBookingMode==='buy' ? '' :
    selectedUnitId&&selectedUnitId===initialStay?.unitId&&unitTermView==='rent_short'&&selectedUnit?.id!==selectedUnitId ?
      t('Выбранный вариант отсутствует. Выберите доступное жильё из списка.','Your selection is unavailable. Choose another unit from the list.') :
    !rentalRange ? t('Проверьте даты','Check dates') :
    guestLimit!=null && guestsCount>guestLimit ? t('Максимальное число гостей','Maximum guests')+' · '+guestLimit :
    effectiveBookingMode==='rent_short'&&durationNights>(bookingCalculation.maxNightsAllowed??180) ? t('Максимум ночей','Maximum nights')+' · '+(bookingCalculation.maxNightsAllowed??180) :
    bookingCalculation.violatesAdvanceNotice ? t('Приём заявок на эту дату завершён. Выберите более поздний заезд.','Booking closed. Choose a later arrival.') :
    inventory?.error ? t('Не удалось проверить наличие. Откройте карточку заново.','Availability check failed. Reopen the listing.') :
    !inventory?.locked ? t('Проверяем наличие…','Checking availability…') :
    blockedRental&&!bookingCalculation.belowMinNights&&!bookingCalculation.unavailableDates?.length ? t('Этот вариант недоступен. Измените даты или выберите другое жильё.','Unavailable. Change dates or choose another unit.') : '';
  const invalidRental=effectiveBookingMode!=='buy'&&Boolean(rentalWarning||blockedRental||bookingCalculation.belowMinNights||bookingCalculation.unavailableDates?.length||!(bookingCalculation.totalUsd>0));
  const handleSubmitUnitBooking = async () => {
    if (!selectedUnit) return;
    setSubmitError(null);
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if(rentalWarning){setSubmitError(rentalWarning);return;}
    if(blockedRental||!(bookingCalculation.totalUsd>0)){
      setSubmitError(t('Не удалось подтвердить наличие или цену. Проверьте даты и выбранное жильё.','Cannot confirm price or availability. Check dates and unit.'));
      return;
    }
    if (effectiveBookingMode === 'rent_short' && bookingCalculation.unavailableDates.length > 0) {
      setSubmitError(
        t(
          `Выбранные даты заняты или закрыты (${bookingCalculation.unavailableDates.slice(0, 3).join(', ')}). Выберите свободные даты в календаре.`,
          `Selected dates overlap booked or blocked dates (${bookingCalculation.unavailableDates.slice(0, 3).join(', ')}). Pick open dates in the calendar.`
        )
      );
      return;
    }
    if (effectiveBookingMode !== 'buy' && bookingCalculation.belowMinNights) {
      setSubmitError(
        t(
          `Минимальный срок бронирования — ${bookingCalculation.minNightsRequired} ноч.`,
          `Minimum stay for this unit is ${bookingCalculation.minNightsRequired} nights.`
        )
      );
      return;
    }
    if (effectiveBookingMode !== 'buy' && bookingCalculation.violatesAdvanceNotice) {
      setSubmitError(
        t(
          !bookingCalculation.advanceNoticeDays ? 'Приём заявок на выбранную дату завершён.' : `До заезда должно оставаться не менее ${bookingCalculation.advanceNoticeDays} дн.`,
          !bookingCalculation.advanceNoticeDays ? 'Booking is closed for this date.' : `Requires at least ${bookingCalculation.advanceNoticeDays} day(s) advance notice.`
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      const unitLabel = `${selectedUnit.unitCode ? `[${selectedUnit.unitCode}] ` : ''}${selectedUnit.name}`;
      const extraNotes = [
        bookingNotes.trim(),
        `${guestsCount} ${lang === 'ru' ? 'гост.' : 'guests'}`,
        partyNote(party, guestsCount, t),
        transferNote,
      ]
        .filter(Boolean)
        .join(' · ');

      if (effectiveBookingMode === 'buy') {
        const buyMode=unitSaleMode(project,selectedUnit.id,placement);
        if(!buyMode){
          setSubmitError(t('Тип сделки требует уточнения. Обратитесь к консультанту.','Please confirm the sale type with the advisor.'));
          return;
        }
        await onSubmitComplexPurchase({
          complex: project,
          unitName: unitLabel,
          salePrice: bookingCalculation.totalUsd,
          dealMode: buyMode,
          notes: bookingNotes.trim(),
          unitId: selectedUnit?.id,
          phaseId: selectedUnit?.phaseId,
          buildingId: selectedUnit?.buildingId,
          source: fetchedUnits.length ? 'project_page' : 'project_summary',
        });
        setSubmitSuccess(
          t(
            `Заявка на просмотр квартиры ${unitLabel} отправлена. Дождитесь подтверждения времени просмотра.`,
            `Acquisition & viewing inquiry for ${unitLabel} submitted! Our on-island advisor will follow up shortly.`
          )
        );
      } else if (effectiveBookingMode === 'rent_short') {
        const promoPct = resolvePromoDiscountPct(promoCode, promotions);
        const payment = await verifyAndConfirmPayment({
          grossAmountUsd: bookingCalculation.totalUsd,
          paymentMethod,
          itemTitle: `${project.title} — ${unitLabel}`,
          promoCode,
          promoDiscountPct: promoPct,
          customerEmail: profile?.email,
          referenceType: 'booking_short_stay',
        });
        const effPerNight = Math.max(1, Math.round(payment.netAmountUsd / durationNights));
        await onBookComplexUnit({
          guestsCount,
          unitId:selectedUnit.id,
          complex: project,
          unitName: unitLabel,
          durationCount: durationNights,
          durationUnit: 'days',
          unitRate: effPerNight,
          totalAmountOverride: bookingCalculation.totalUsd,
          quotedThb: bookingCalculation.totalThb,
          checkInDate,
          notes: extraNotes,
          ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
          ...(payment.discountUsd > 0 ? { promoDiscountAmount: payment.discountUsd } : {}),
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.paymentReference,
          receiptNumber: payment.receiptNumber,
        });
        setSubmitSuccess(
          payment.invoiceStatus === 'unpaid'
            ? t(
                `${unitLabel}, ${durationNights} ноч., заезд ${checkInDate}. Счёт и реквизиты ждут вас в кабинете, в разделе «Мои бронирования».`,
                `Unit ${unitLabel} reserved for ${durationNights} nights (check-in ${checkInDate}). Invoice ${payment.receiptNumber} ready to pay in My Hub.`
              )
            : t(
                `Бронь оформлена: ${unitLabel}, ${durationNights} ноч. Номер квитанции — ${payment.receiptNumber}. Подробности смотрите в личном кабинете.`,
                `Unit ${unitLabel} reserved for ${durationNights} nights (Receipt ${payment.receiptNumber}). Manage check-in in My Hub.`
              )
        );
      } else {
        const promoPct = resolvePromoDiscountPct(promoCode, promotions);
        const payment = await verifyAndConfirmPayment({
          grossAmountUsd: bookingCalculation.totalUsd,
          paymentMethod,
          itemTitle: `${project.title} — ${unitLabel}`,
          promoCode,
          promoDiscountPct: promoPct,
          customerEmail: profile?.email,
          referenceType: 'booking_long_lease',
        });
        await onBookComplexUnit({
          guestsCount,
          unitId:selectedUnit.id,
          complex: project,
          unitName: unitLabel,
          durationCount: durationMonths,
          durationUnit: 'months',
          unitRate: bookingCalculation.perUnitUsd,
          ...(payment.discountUsd > 0 ? { totalAmountOverride: bookingCalculation.totalUsd } : {}),
          checkInDate,
          notes: extraNotes,
          ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
          ...(payment.discountUsd > 0 ? { promoDiscountAmount: payment.discountUsd } : {}),
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.paymentReference,
          receiptNumber: payment.receiptNumber,
        });
        setSubmitSuccess(
          payment.invoiceStatus === 'unpaid'
            ? t(
                `Квартира ${unitLabel}. Срок аренды — ${durationMonths} мес. Счёт № ${payment.receiptNumber} в личном кабинете ещё не оплачен.`,
                `Unit ${unitLabel} reserved for ${durationMonths} months! Settle invoice ${payment.receiptNumber} anytime in My Hub.`
              )
            : t(
                `Бронирование квартиры ${unitLabel} на ${durationMonths} мес. оформлено. Номер квитанции — ${payment.receiptNumber}. Подробности смотрите в личном кабинете.`,
                `Unit ${unitLabel} reserved for ${durationMonths} months (Receipt ${payment.receiptNumber})! Access lease agreement, arrival pickup & TM30 in My Hub.`
              )
        );
      }
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : t('Не удалось отправить заявку. Попробуйте ещё раз.', 'Booking request failed. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const canAsk = React.useContext(GuestRequests) || isAuthenticated;
  const handleSubmitProjectQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!questionMessage.trim()) {
      setSubmitError(t('Напишите, что вы хотите узнать.', 'Please enter your question.'));
      return;
    }
    if (!canAsk) {
      onRequireAuth();
      return;
    }
    if (!onCreateEnquiry) return;
    setSubmitting(true);
    try {
      const unitLabel = selectedUnit
        ? `${selectedUnit.unitCode ? `[${selectedUnit.unitCode}] ` : ''}${selectedUnit.name}`
        : undefined;
      await onCreateEnquiry({
        onCreated:setReceiptId,
        enquiryType: effectiveBookingMode==='buy' ? 'purchase_inquiry' : 'property_question',
        subjectTitle: `[${projectCode}] ${project.title}`,
        propertyId: project.id,
        propertyCode: projectCode,
        unitName: unitLabel,
        clientPhone: questionPhone.trim() || profile?.phone || '',
        ...(rentalRange?.end?{checkOutDate:rentalRange.end}:{}),
        checkInDate,
        guests: guestsCount,
        message: questionMessage.trim(),
      });
      setSubmitSuccess(
        !isAuthenticated ? t('Вопрос отправлен. Ответим по указанному контакту.','Question sent. We will reply to the contact you gave.') : t(
          `Вопрос о проекте ${projectCode} отправлен. Ответ можно посмотреть в личном кабинете. Также можно написать нам в WhatsApp по номеру ${ADMIN_WHATSAPP_DISPLAY}.`,
          `Your question regarding ${projectCode} has been sent to myUNO. Track replies in My Hub or connect on WhatsApp ${ADMIN_WHATSAPP_DISPLAY}.`
        )
      );
      setQuestionMessage('');
    } catch (err: unknown) {
      if (guestCancelled(err)) return;
      setSubmitError(
        err instanceof Error
          ? err.message
          : t('Не удалось отправить вопрос.', 'Could not submit your question.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const videos = project.videoTours || [];
  const activeVideo = videos[activeVideoIdx] || videos[0] || null;
  const activeVideoEmbed = activeVideo ? getEmbedVideoUrl(activeVideo.url) : null;

  const specs = project.projectSpecs;
  const facts = [
    [t('Срок сдачи', 'Handover'), specs?.yearBuilt || project.completionQuarter],
    [project.propertyClass === 'villa' ? t('Всего вилл','Villas') : t('Всего квартир','Units'), specs?.totalUnits],
    [t('Корпусов', 'Buildings'), specs?.buildings],
    [t('Этажей', 'Floors'), specs?.floors],
    [t('Проживание с питомцами', 'Pet policy'), specs?.petPolicy],
    [t('Парковка', 'Parking'), specs?.parkingRatio],
    [t('Трансфер', 'Shuttle'), specs?.shuttleService],
    [t('Охрана', 'Security'), specs?.securityLevel],
  ].filter(([,value]) => Boolean(value));

  const unitModes = (['rent_short','rent_long','buy'] as const).map(mode=>({
    mode,
    label:mode==='buy'?t('Купить','Buy'):mode==='rent_short'?t('Посуточно','Nightly'):t('Помесячно','Monthly'),
    count:units.filter(u=>supportsProjectIntent(project,u,mode,placement)).reduce((sum,u)=>sum+homesLeft(u,mode),0)
  })).filter(item=>item.count>0).map(item=>item.mode==='buy'?{...item,count:forSale.total}:item);
  const surroundingsSummary = useMemo(
    () => summarizeComplexSurroundings(project.distances, 3),
    [project.distances]
  );
  const coreRulesSummary = useMemo(
    () => summarizeComplexRules(project, lang, 3),
    [project, lang]
  );
  const totalAvailableUnits = useMemo(
    () => unitModes.reduce((sum, item) => sum + item.count, 0),
    [unitModes]
  );
  const displayMode = useMemo(
    () =>
      resolveComplexDisplayMode(project, {
        effectiveBookingMode,
        availableUnitsCount: totalAvailableUnits,
      }),
    [project, effectiveBookingMode, totalAvailableUnits]
  );
  const hasLocationSection = validPoint(project.coordinates);
  const roomCount = project.projectSpecs?.totalUnits || project.unitSummaries?.reduce((n, u) => n + (u.availableCount || 0), 0);
  // One film file opens from the header. Several videos, or a video hosted elsewhere, keep their own section.
  const hotelVideos = videos.length > 1 || (videos.length === 1 && activeVideoEmbed?.kind === 'iframe');
  const jumpToSection = (id: string) => {
    setActiveAnchor(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const enquiry=buildAdminWhatsAppUrl(t('Подскажите, какие варианты есть в комплексе ','Please share options at ')+project.title+' ['+projectCode+']');
  const hasOptions=unitModes.length>0;
  const resetOptions=()=>{
    setPhaseFilter('all');
    setBuildingFilter('all');
    setUnitBedFilter('all');
    setUnitFloorTier('all');
  };

  // Rooms come right after the hotel's header; a residence tells about the building first.
  const optionsSection = (
      <section
        id="project-available-units"
        className="space-y-5 pt-6 border-t border-line"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-section text-ink">
              {hotel ? t('Номера', 'Rooms') : t('Варианты аренды и покупки', 'Rental and purchase options')}
            </h2>
            <p className="text-xs text-muted mt-1">
              {hotel ? t('Выберите даты и категорию, чтобы увидеть цену и условия.', 'Choose dates and a category to see the price and terms.') : t(
                'Сравните этажи, планировки и виды из окна. Выберите квартиру, чтобы узнать условия аренды или покупки.',
                'Compare floor plans and views, then select a unit to check terms.'
              )}
            </p>
          </div>

          {(phases.length > 1 || buildings.length > 1) && (
            <div className="flex flex-wrap gap-2 md:order-last md:basis-full">
              {phases.length > 1 &&
                [{ id: 'all', name: t('Все очереди строительства', 'All phases') }, ...phases].map((p) => (
                  <button
                    key={`ph-${p.id}`}
                    type="button"
                    onClick={() => setPhaseFilter(p.id)}
                    className={`px-3 py-1.5 rounded-ctl text-xs font-semibold cursor-pointer border ${
                      phaseFilter === p.id ? 'bg-ink text-white border-ink' : 'bg-white text-ink border-ink/[0.15]'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              {buildings.length > 1 &&
                [{ id: 'all', name: t('Все корпуса', 'All buildings') }, ...buildings].map((b) => (
                  <button
                    key={`bd-${b.id}`}
                    type="button"
                    onClick={() => setBuildingFilter(b.id)}
                    className={`px-3 py-1.5 rounded-ctl text-xs font-semibold cursor-pointer border ${
                      buildingFilter === b.id ? 'bg-ink text-white border-ink' : 'bg-white text-ink border-ink/[0.15]'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
            </div>
          )}

          {/* Rate Term Switch */}
          <div className="inline-flex flex-wrap bg-white border border-ink/[0.1] p-1 rounded-card">
            {project.dealModes?.includes('rent_long') && (
              <button
                type="button"
                onClick={() => setUnitTermView('rent_long')}
                className={`px-3 py-1.5 rounded-ctl text-xs font-semibold cursor-pointer transition-colors ${
                  unitTermView === 'rent_long'
                    ? 'bg-brand text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t('Помесячно', 'Monthly Rent')}
              </button>
            )}
            {project.dealModes?.includes('rent_short') && (
              <button
                type="button"
                onClick={() => setUnitTermView('rent_short')}
                className={`px-3 py-1.5 rounded-ctl text-xs font-semibold cursor-pointer transition-colors ${
                  unitTermView === 'rent_short'
                    ? 'bg-brand text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t('Посуточно', 'Short Stay')}
              </button>
            )}
            {isForSale(project.dealModes) && (
              <button
                type="button"
                onClick={() => setUnitTermView('buy')}
                className={`px-3 py-1.5 rounded-ctl text-xs font-semibold cursor-pointer transition-colors ${
                  unitTermView === 'buy'
                    ? 'bg-brand text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t('Покупка', 'Purchase')}
              </button>
            )}
          </div>
        </div>

        {/* Unit Filter Controls */}
        <div className="bg-white border border-line rounded-card p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Bedrooms */}
            <div className="inline-flex bg-mist border border-line rounded-ctl p-0.5">
              {(
                [
                  { id: 'all', label: t('Любое число спален', 'All BR') },
                  { id: 0, label: t('Студия', 'Studio') },
                  { id: 1, label: '1BR' },
                  { id: 2, label: '2BR' },
                  { id: 3, label: '3BR+' },
                ] as const
              ).map((opt) => (
                <button
                  key={String(opt.id)}
                  type="button"
                  onClick={() => setUnitBedFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-ctl text-xs font-medium cursor-pointer ${
                    unitBedFilter === opt.id
                      ? 'bg-wash text-brand font-semibold'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Floor Tier */}
            <select
              value={unitFloorTier}
              onChange={(e) =>
                setUnitFloorTier(e.target.value as 'all' | 'low' | 'mid' | 'high')
              }
              className="px-2.5 py-1.5 bg-mist border border-line rounded-ctl text-xs text-ink"
            >
              <option value="all">{t('Любой этаж', 'Any floor')}</option>
              <option value="low">{t('С 1-го по 3-й этаж', 'Low (Fl 1–3)')}</option>
              <option value="mid">{t('4-й или 5-й этаж', 'Mid (Fl 4–5)')}</option>
              <option value="high">{t('С 6-го этажа', 'High (Fl 6+)')}</option>
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            {loadingUnits && (
              <span className="text-xs text-muted">
                {t('Проверяем наличие…', 'Refreshing inventory...')}
              </span>
            )}
            <select
              value={unitSort}
              onChange={(e) =>
                setUnitSort(e.target.value as 'price_asc' | 'area_desc' | 'floor_desc')
              }
              className="px-2.5 py-1.5 bg-mist border border-line rounded-ctl text-xs text-ink"
            >
              <option value="price_asc">{t('Сначала дешевле', 'Price: Low to High')}</option>
              <option value="area_desc">{t('Сначала с большей площадью', 'Largest Area (m²)')}</option>
              <option value="floor_desc">{t('Сначала верхние этажи', 'Highest Floor')}</option>
            </select>
          </div>
        </div>

        {unitTermView==='buy' && fetchedUnits.length>0 && !loadingUnits && !unitError &&
          <UnitBoard units={matchingUnits} buildings={buildings} selected={selectedUnit?.id}
            choose={id=>{
              setSelectedUnitId(id);
              setReceiptId('');setSubmitSuccess(null);
              setSubmitError(null);
              document.getElementById('choice-'+id)?.scrollIntoView({block:'center'});
            }}/>}
        {/* 2-Column Layout: Left Units List + Right Sticky Instant Booking Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Unit Cards */}
          <div className="lg:col-span-7 space-y-3.5">
            {unitError ? (
              <div role="alert" className="p-4">
                {t('Не удалось проверить наличие квартир.', 'Could not check availability.')}
                <button type="button" className="ml-2 underline" onClick={() => retryUnits(n => n + 1)}>
                  {t('Повторить', 'Retry')}
                </button>
              </div>
            ) : loadingUnits ? null : filteredUnits.length === 0 ? (
              <div className="bg-white border border-dashed border-ink/[0.1] rounded-card p-8 text-center space-y-2">
                <p className="text-sm text-ink">
                  {t(
                    'По этим условиям вариантов в каталоге нет.',
                    'No units match your current unit filters.'
                  )}
                </p>
                {unitModes.some(item=>item.mode===unitTermView)&&<button type="button" className="px-3 min-h-11 text-brand underline" onClick={resetOptions}>{t('Сбросить фильтры и показать варианты','Reset filters and see options')}</button>}
                <a className="block min-h-11 text-brand underline" href={enquiry}>{t('Запросить подбор в WhatsApp','Request options on WhatsApp')}</a>
              </div>
            ) : (
              filteredUnits.map((unit) => {
                const isSelected = selectedUnit?.id === unit.id;
                const unitThumb = unit.photos?.[0]
                  ? resolveListingImage(unit.photos[0], project.area, project.destinationId)
                  : gallery[0];

                const primaryPriceUsd =
                  unitTermView === 'buy' && unit.salePrice > 0
                    ? unit.salePrice
                    : unitTermView === 'rent_short' && unit.pricePerNight > 0
                      ? unit.pricePerNight
                      : unit.pricePerMonth > 0
                        ? unit.pricePerMonth
                        : unit.pricePerNight || unit.salePrice;

                const primarySuffix =
                  unitTermView === 'buy' && unit.salePrice > 0
                    ? ''
                    : unitTermView === 'rent_short' && unit.pricePerNight > 0
                      ? t('/ ночь', '/ night')
                      : unit.pricePerMonth > 0
                        ? t('/ мес', '/ mo')
                        : '';

                return (
                  <div
                    key={unit.id}
                    id={'choice-'+unit.id}
                    onClick={() => {
                      setSelectedUnitId(unit.id);
                      setReceiptId('');setSubmitSuccess(null);
                      setSubmitError(null);
                    }}
                    className={`rounded-card border p-4 transition-all cursor-pointer flex flex-col sm:flex-row gap-4 ${
                      isSelected
                        ? 'border-brand bg-brand/[0.04] shadow-lg shadow-brand/10'
                        : 'border-line bg-white hover:border-ink/[0.22]'
                    }`}
                  >
                    {/* Unit Thumbnail */}
                    <div className="sm:w-44 aspect-[4/3] sm:aspect-auto sm:h-36 rounded-card overflow-hidden bg-mist relative shrink-0">
                      <img
                        {...responsive(unitThumb, '(min-width: 640px) 176px, 100vw')}
                        loading="lazy"
                        alt={unit.name}
                        className="w-full h-full object-cover"
                      />
                      {unit.unitCode && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-mist/90 border border-ink/[0.14] text-xs font-mono font-bold text-brand">
                          {unit.unitCode}
                        </span>
                      )}
                    </div>

                    {/* Unit Metadata & Actions */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                          <span className="font-mono">
                            {unit.building ? `${unit.building} · ` : ''}
                            {t(`Этаж ${unit.floor ?? '—'}`, `Floor ${unit.floor ?? '—'}`)} ·{' '}
                            {unit.viewType}
                          </span>
                          <span className="text-confirmed font-medium">
                            {unit.availableFrom || t('Дату уточните у специалиста', 'Date on request')} (
                            {homesLeft(unit, unitTermView)} {t('шт.', 'avail.')})
                          </span>
                        </div>

                        <h3 className="text-card text-ink">
                          {unit.name}
                        </h3>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-body tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <BedDouble className="w-3.5 h-3.5 text-brand" />
                            {unit.bedrooms === 0
                              ? t('Студия', 'Studio')
                              : `${unit.bedrooms} ${t('сп.', 'BR')}`}
                          </span>
                          {unit.bathrooms>0 && <span className="inline-flex items-center gap-1">
                            <Bath className="w-3.5 h-3.5 text-brand" />
                            {unit.bathrooms} {t('с/у', 'BA')}
                          </span>}
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Maximize2 className="w-3.5 h-3.5 text-brand" />
                            {unit.areaSqm} {t('м²', 'm²')}
                          </span>
                          {unit.furnishing && <span className="text-muted">
                            · {getFurnishingLabel(unit.furnishing, lang)}
                          </span>}
                        </div>
                        {(unit.bedConfiguration || unit.wifiMbps || unit.checkInMethod || (unit.unitAmenities && unit.unitAmenities.length > 0)) && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                            {unit.bedConfiguration && (
                              <span className="px-2 py-0.5 rounded bg-mist border border-line text-body">
                                {unit.bedConfiguration}
                              </span>
                            )}
                            {unit.wifiMbps && (
                              <span className="px-2 py-0.5 rounded bg-mist border border-line font-mono text-confirmed">
                                Wi-Fi {unit.wifiMbps} {t('Мбит/с', 'Mbps')}
                              </span>
                            )}
                            {unit.checkInMethod && (
                              <span className="px-2 py-0.5 rounded bg-mist border border-line text-muted">
                                {enumLabel(unit.checkInMethod, t)}
                              </span>
                            )}
                            {(unit.unitAmenities || []).slice(0, 3).map((ua) => (
                              <span
                                key={ua}
                                className="px-2 py-0.5 rounded bg-brand/10 border border-brand/20 text-ink"
                              >
                                {t(translateAmenity(ua, 'ru'), ua)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-ink/[0.06]">
                        <div>
                          <InstantPriceConverter
                            usdAmount={primaryPriceUsd}
                            suffix={primarySuffix}
                            secondaryUsdAmount={
                              unitTermView === 'rent_long' && unit.pricePerNight > 0
                                ? unit.pricePerNight
                                : unitTermView === 'rent_short' && unit.pricePerMonth > 0
                                  ? unit.pricePerMonth
                                  : undefined
                            }
                            secondarySuffix={
                              unitTermView === 'rent_long'
                                ? t(' / ночь', ' / night')
                                : t(' / мес', ' / mo')
                            }
                            compact
                            priceClassName="font-display font-bold text-lg text-ink font-mono tabular-nums"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectingUnit(unit);
                              setInspectTab('floorplan');
                              setInspectPhotoIdx(0);
                            }}
                            className="px-3 py-1.5 rounded-ctl border border-ink/[0.14] hover:border-brand text-xs font-medium text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-brand" />
                            <span>{t('Фото и планировка', 'Photos & Plan')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedUnitId(unit.id);
                              setReceiptId('');setSubmitSuccess(null);
                              setSubmitError(null);
                            }}
                            className={`px-3.5 py-1.5 rounded-ctl text-xs font-semibold transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-brand text-white'
                                : 'bg-wash hover:bg-brand text-ink hover:text-white'
                            }`}
                          >
                            {isSelected
                              ? t('Выбран', 'Selected')
                              : t('Выбрать', 'Select Unit')}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* RIGHT: STICKY INSTANT BOOKING PANEL */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 bg-field border border-line rounded-card p-5 sm:p-6 space-y-5 shadow-raised text-xs">
            {submitSuccess ? (
              <div className="py-8 text-center space-y-4">
                <CheckCircle className="w-11 h-11 text-confirmed mx-auto" />
                <h3 className="text-card text-ink">
                  {effectiveBookingMode === 'buy'
                    ? t('Заявка на просмотр принята', 'Acquisition Inquiry Sent')
                    : t('Заявка на бронирование принята', 'Unit Reservation Confirmed')}
                </h3>
                <p className="text-xs text-muted leading-relaxed">{submitSuccess}</p>
                <RequestReceipt id={receiptId}/>
                <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                  {onGoToMyHub && (
                    <button
                      type="button"
                      onClick={onGoToMyHub}
                      className="px-4 py-2 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer"
                    >
                      {t('Открыть личный кабинет', 'Open in My Hub')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSubmitSuccess(null)}
                    className="px-4 py-2 bg-mist border border-line text-ink rounded-ctl cursor-pointer"
                  >
                    {t('Забронировать ещё одну', 'Book Another Unit')}
                  </button>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-2 border-t border-line">
                  <a
                    href={buildAdminWhatsAppUrl(
                      [t('По заявке','Regarding request'),receiptId,projectCode,project.title,selectedUnit?.name,...(rentalRange?[checkInDate,rentalRange.end,t('Гостей','Guests')+' '+guestsCount]:[])].filter(Boolean).join(' · ')
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-ctl bg-confirmed/15 border border-confirmed/35 text-confirmed font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                  </a>
                  {showContactEmail && <a
                    href={buildAdminMailtoUrl(
                      `[${projectCode}] ${project.title}`,
                      `Hello myUNO,\n\nFollowing up on [${projectCode}] ${project.title} (${selectedUnit?.name || ''}).`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-ctl bg-mist border border-line text-ink inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-brand" />
                    <span>{PUBLIC_CONTACT_EMAIL}</span>
                  </a>}
                </div>
              </div>
            ) : selectedUnit ? (
              <>
                {onCreateEnquiry && (
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-mist border border-line rounded-card">
                    <button
                      type="button"
                      onClick={() => {
                        setPanelMode('book');
                        setSubmitError(null);
                      }}
                      className={`py-2 rounded-ctl font-semibold cursor-pointer transition-colors ${
                        panelMode === 'book'
                          ? 'bg-brand text-white'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {t('Бронирование', 'Reserve Unit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPanelMode('question');
                        setSubmitError(null);
                      }}
                      className={`py-2 rounded-ctl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        panelMode === 'question'
                          ? 'bg-brand text-white'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{t('Задать вопрос', 'Ask a question')}</span>
                    </button>
                  </div>
                )}

                <div className="space-y-1.5 pb-3 border-b border-line">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-brand">
                      {projectCode} ·{' '}
                      {hotel ? t('Выбранный номер', 'Selected room') : selectedUnit.unitCode
                        ? t(`Квартира ${selectedUnit.unitCode}`, `Unit ${selectedUnit.unitCode}`)
                        : t('Выбранная квартира', 'Selected Unit')}
                    </span>
                    {project.rateCard?.instantBook && effectiveBookingMode !== 'buy' && (
                      <span className="inline-flex items-center gap-1 text-xs text-confirmed font-medium">
                        <PlatformIcon iconKey="instant_book" category="mode" size="xs" />
                        {t('Мгновенное бронирование', 'Instant Book')}
                      </span>
                    )}
                  </div>
                  <h3 className="text-card text-ink">
                    {selectedUnit.name}
                  </h3>
                  {effectiveBookingMode !== 'buy' && <StayHost compact/>}
                  <p className="text-xs text-muted">
                    {selectedUnit.building} ·{' '}
                    {t(`Этаж ${selectedUnit.floor ?? '—'}`, `Floor ${selectedUnit.floor ?? '—'}`)} ·{' '}
                    {selectedUnit.areaSqm} {t('м²', 'm²')} · {selectedUnit.viewType}
                  </p>
                  <div className="pt-2">
                    <p className="mb-1.5 text-xs text-muted">
                      {t('Напишите нам без входа в аккаунт', 'Faster — message us, no sign-in needed:')}
                    </p>
                    <ContactActions
                      publicEmailOnly={effectiveBookingMode !== 'buy'}
                      compact
                      topic={{
                        projectCode,
                        projectTitle: project.title,
                        unitName: selectedUnit.unitCode ? `${selectedUnit.unitCode} · ${selectedUnit.name}` : selectedUnit.name,
                      }}
                    />
                  </div>
                </div>

                {panelMode === 'question' ? (
                  <form onSubmit={handleSubmitProjectQuestion} className="space-y-3">
                    <div>
                      <label className="text-xs text-muted block mb-1">
                        {t('Телефон или WhatsApp', 'Your WhatsApp / Phone')}
                      </label>
                      <input
                        type="text"
                        value={questionPhone}
                        onChange={(e) => setQuestionPhone(e.target.value)}
                        placeholder="+66 / +7 ..."
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted block mb-1">
                        {t('Вопрос о квартире или условиях', 'Question about this unit or terms')} *
                      </label>
                      <textarea
                        required
                        rows={4}
                        value={questionMessage}
                        onChange={(e) => setQuestionMessage(e.target.value)}
                        placeholder={t(
                          `Интересует ${selectedUnit.name} в комплексе ${project.title}. Можно ли заехать ${checkInDate}?`,
                          `Hi, is ${selectedUnit.name} at ${project.title} available from ${checkInDate}?`
                        )}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink focus:border-brand"
                      />
                    </div>
                    {submitError && (
                      <div className="p-2.5 rounded-ctl bg-danger/10 border border-danger/30 text-danger">
                        {submitError}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 bg-brand hover:bg-brand-hover text-white font-bold rounded-ctl cursor-pointer disabled:opacity-50"
                    >
                      {submitting
                        ? t('Отправляем…', 'Sending...')
                        : !canAsk
                          ? t('Войти через Google и задать вопрос', 'Sign In to Ask Question')
                          : t('Отправить вопрос координатору', 'Send Question')}
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={buildAdminWhatsAppUrl(
                          `Question about [${projectCode}] ${project.title} (${selectedUnit.name}): ${questionMessage}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 rounded-ctl bg-confirmed/15 border border-confirmed/35 text-confirmed font-semibold text-center inline-flex items-center justify-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                      {showContactEmail && <a
                        href={buildAdminMailtoUrl(
                          `Question [${projectCode}] ${project.title}`,
                          `Unit: ${selectedUnit.name}\n\n${questionMessage}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 rounded-ctl bg-mist border border-line text-ink font-semibold text-center inline-flex items-center justify-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5 text-brand" />
                        <span>Email</span>
                      </a>}
                    </div>
                  </form>
                ) : (
                  <>

                {/* Deal Mode Switch for Selected Unit */}
                <div className="flex gap-1.5">
                  {supportsProjectIntent(project,selectedUnit,'rent_long',placement) && (
                    <button
                      type="button"
                      onClick={() => setUnitTermView('rent_long')}
                      className={`flex-1 py-2 rounded-ctl font-semibold cursor-pointer transition-colors ${
                        effectiveBookingMode === 'rent_long'
                          ? 'bg-brand text-white'
                          : 'bg-mist text-muted hover:text-ink'
                      }`}
                    >
                      {t('Помесячно', 'Monthly')}
                    </button>
                  )}
                  {supportsProjectIntent(project,selectedUnit,'rent_short',placement) && (
                    <button
                      type="button"
                      onClick={() => setUnitTermView('rent_short')}
                      className={`flex-1 py-2 rounded-ctl font-semibold cursor-pointer transition-colors ${
                        effectiveBookingMode === 'rent_short'
                          ? 'bg-brand text-white'
                          : 'bg-mist text-muted hover:text-ink'
                      }`}
                    >
                      {t('Посуточно', 'Nightly')}
                    </button>
                  )}
                  {supportsProjectIntent(project,selectedUnit,'buy',placement) && (
                    <button
                      type="button"
                      onClick={() => setUnitTermView('buy')}
                      className={`flex-1 py-2 rounded-ctl font-semibold cursor-pointer transition-colors ${
                        effectiveBookingMode === 'buy'
                          ? 'bg-brand text-white'
                          : 'bg-mist text-muted hover:text-ink'
                      }`}
                    >
                      {t('Купить', 'Buy')}
                    </button>
                  )}
                </div>

                {/* Live Total & 4-Currency Breakdown */}
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="font-display font-bold text-2xl font-mono text-ink tabular-nums">
                        {formatPrice(bookingCalculation.perUnitUsd)}
                      </span>
                      <span className="text-muted ml-1.5">
                        {effectiveBookingMode === 'buy'
                          ? currency
                          : effectiveBookingMode === 'rent_short'
                            ? t('/ ночь', '/ night')
                            : t('/ месяц', '/ month')}
                      </span>
                    </div>
                  </div>
                  <CurrencyConverterWidget
                    compact
                    showRateHint
                    tone="light"
                    usdReferenceAmount={bookingCalculation.totalUsd}
                  />
                </div>

                {/* Booking Parameters */}
                {effectiveBookingMode==='rent_short'?(
                  <StayFields t={t} min={destinationDay(project.destinationId)} from={checkInDate} until={addDaysIso(checkInDate,durationNights)} guests={guestsCount} maxNights={180} taken={inventory?.locked&&(night=>inventory.locked!.has(night))}
                   onArrival={v=>{const n=diffDaysIso(v,addDaysIso(checkInDate,durationNights));setCheckInDate(v);if(n>0&&n<=180)setDurationNights(n)}} onDeparture={v=>setDurationNights(diffDaysIso(checkInDate,v))} onGuests={v=>setGuestsCount(Number(v))}/>
                ):effectiveBookingMode !== 'buy' && (
                  <div className="border border-ink/[0.1] rounded-card divide-y divide-ink/[0.08] bg-mist">
                    <div className="grid grid-cols-2 divide-x divide-ink/[0.08]">
                      <div className="p-3">
                        <label className="text-xs uppercase tracking-wider text-muted block">
                          {t('Заезд', 'Check-in')}
                        </label>
                        <div className="flex items-center gap-1.5 mt-1">
                          <Calendar className="w-3.5 h-3.5 text-brand shrink-0" />
                          <input
                            type="date" aria-label={t('Заезд','Check-in')} min={destinationDay(project.destinationId)}
                            value={checkInDate}
                            onChange={(e) => {if(e.target.value&&e.target.validity.valid)setCheckInDate(e.target.value)}}
                            className="w-full min-w-0 bg-transparent text-ink font-mono [color-scheme:light]"
                          />
                        </div>
                      </div>
                      <div className="p-3">
                        <label className="text-xs uppercase tracking-wider text-muted block">
                          {t('Срок аренды в месяцах', 'Lease Months')}
                        </label>
                        <div className="flex items-center gap-2 mt-1">
                          <input
                            type="number"
                            min={1}
                            aria-label={t('Месяцев','Months')}
                            max={12}
                            value={
                              durationMonths
                            }
                            onChange={(e) => {
                              const val = Number(e.target.value) || 1;
                              if(!Number.isSafeInteger(val)||val<1||val>(12))return;
                              setDurationMonths(val);
                            }}
                            className="w-16 bg-white border border-ink/[0.1] rounded px-2 py-0.5 text-ink font-mono"
                          />

                        </div>
                      </div>
                    </div>

                    <div className="p-3 flex items-center justify-between">
                      <div>
                        <span className="text-xs uppercase tracking-wider text-muted block">
                          {t('Гости', 'Occupants / Guests')}
                        </span>
                        <span className="text-ink font-medium">
                          {guestsCount} {t('чел.', guestsCount === 1 ? 'guest' : 'guests')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={t('Уменьшить число гостей','Remove a guest')} disabled={guestsCount<=1}
                          onClick={() => setGuestsCount((g) => Math.max(1, g - 1))}
                          className="w-11 h-11 rounded-ctl border border-ink/[0.15] text-ink flex items-center justify-center cursor-pointer"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          aria-label={t('Увеличить число гостей','Add a guest')} disabled={guestsCount>=16}
                          onClick={() => setGuestsCount((g) => Math.min(16, g + 1))}
                          className="w-11 h-11 rounded-ctl border border-ink/[0.15] text-ink flex items-center justify-center cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {effectiveBookingMode !== 'buy' && <GuestParty value={party} guests={guestsCount} change={setParty}/>}

                {/* Canonical Platform Availability Calendar for Selected Unit */}
                {effectiveBookingMode === 'rent_short' && (
                  <CanonicalCalendar
                    mode="guest" lockedNights={inventory?.locked}
                    propertyId={project.id}
                    baseNightlyRate={selectedUnit.pricePerNight || 0}
                    rateCard={project.rateCard}
                    bookings={bookings}
                    unitId={selectedUnit.id}
                    unitName={selectedUnit.name}
                    unitInventoryCount={selectedUnit.availableCount ?? 1}
                    selectedCheckIn={checkInDate}
                    selectedCheckOut={addDaysIso(checkInDate, durationNights)}
                    onSelectGuestRange={(startIso, endIso) => {
                      setCheckInDate(startIso);
                      setDurationNights(Math.max(1,diffDaysIso(startIso,endIso)));
                      setSubmitError(null);
                    }}
                  />
                )}

                {/* Cost Breakdown */}
                <div className="bg-mist border border-ink/[0.06] rounded-card p-3.5 space-y-2">
                  {effectiveBookingMode === 'rent_short' ? (
                    <>
                      <div className="flex justify-between text-body font-mono tabular-nums">
                        <span>
                          {formatPrice(bookingCalculation.perUnitUsd)} × {durationNights}{' '}
                          {t('ноч.', 'nights')}
                        </span>
                        <span>
                          {formatPrice(bookingCalculation.subtotalUsd,undefined,{exact:true})}
                        </span>
                      </div>
                      {bookingCalculation.discountUsd > 0 && (
                        <div className="flex justify-between text-confirmed font-mono tabular-nums">
                          <span>{t('Скидка за длительное проживание', 'Length-of-stay discount')}</span>
                          <span>-{formatPrice(bookingCalculation.discountUsd)}</span>
                        </div>
                      )}
                      {bookingCalculation.promoDiscountUsd > 0 && (
                        <div className="flex justify-between text-info font-mono tabular-nums">
                          <span>{t('Скидка по акции', 'Promo discount')}</span>
                          <span>-{formatPrice(bookingCalculation.promoDiscountUsd)}</span>
                        </div>
                      )}
                      {bookingCalculation.extraGuestFeeTotal > 0 && (
                        <div className="flex justify-between text-body font-mono tabular-nums">
                          <span>{t('Дополнительные гости', 'Extra guests fee')}</span>
                          <span>+{formatPrice(bookingCalculation.extraGuestFeeTotal)}</span>
                        </div>
                      )}
                      {bookingCalculation.cleaningFee > 0 && (
                        <div className="flex justify-between text-muted font-mono tabular-nums">
                          <span>{t('Уборка после выезда', 'Cleaning fee')}</span>
                          <span>{formatPrice(bookingCalculation.cleaningFee)}</span>
                        </div>
                      )}
                      {bookingCalculation.securityDeposit > 0 && (
                        <div className="flex justify-between text-xs text-muted font-mono tabular-nums">
                          <span>{t('Депозит при заезде', 'Refundable deposit')}</span>
                          <span>{formatPrice(bookingCalculation.securityDeposit)}</span>
                        </div>
                      )}
                    </>
                  ) : effectiveBookingMode === 'rent_long' ? (
                    <div className="flex justify-between text-body font-mono tabular-nums">
                      <span>
                        {formatPrice(bookingCalculation.perUnitUsd)} × {durationMonths}{' '}
                        {t('мес.', 'mo')}
                      </span>
                      <span>{currency==='THB'&&bookingCalculation.totalThb!=null?formatThb(bookingCalculation.totalThb):formatPrice(bookingCalculation.totalUsd,undefined,{exact:true})}</span>
                    </div>
                  ) : (
                    <div className="flex justify-between text-body font-mono tabular-nums">
                      <span>{t('Стоимость объекта', 'Acquisition Price')}</span>
                      <span>{currency==='THB'&&bookingCalculation.totalThb!=null?formatThb(bookingCalculation.totalThb):formatPrice(bookingCalculation.totalUsd,undefined,{exact:true})}</span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-line flex justify-between items-baseline">
                    <span className="font-semibold text-ink">
                      {t('Итого', 'Estimated Total')}
                    </span>
                    <span className="font-display font-bold text-base font-mono text-brand tabular-nums">
                      {currency==='THB'&&bookingCalculation.totalThb!=null?formatThb(bookingCalculation.totalThb):formatPrice(bookingCalculation.totalUsd,undefined,{exact:true})}
                    </span>
                  </div>
                </div>

                {effectiveBookingMode !== 'buy' && (
                  <p aria-live="polite" className="text-xs">
                    {rentalRange && <span>{rentalRange.start} → {rentalRange.end} · {t('Ночей', 'Nights')} {rentalRange.days}</span>}
                    {bookingCalculation.belowMinNights && <strong className="block text-danger">
                      {rentalRange ? t('Минимум ночей', 'Minimum nights') + ' ' + bookingCalculation.minNightsRequired : t('Проверьте даты', 'Check dates')}
                    </strong>}
                  </p>
                )}
                {effectiveBookingMode === 'rent_short' && bookingCalculation.unavailableDates.length > 0 && (
                  <div className="p-2.5 rounded-ctl bg-danger/10 border border-danger/35 text-danger flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-danger" />
                    <span>
                      {t(
                        `Даты заняты: ${bookingCalculation.unavailableDates.slice(0, 3).join(', ')}. Выберите свободный период.`,
                        `Dates unavailable: ${bookingCalculation.unavailableDates.slice(0, 3).join(', ')}. Select open dates.`
                      )}
                    </span>
                  </div>
                )}

                {rentalWarning&&<p role="status" className="text-sm text-danger">{rentalWarning}</p>}
                {/* Arrival Add-on & Notes */}
                <div className="space-y-2.5">
                  <label className="flex items-center gap-2 text-body cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeTransfer}
                      onChange={(e) => setIncludeTransfer(e.target.checked)}
                      className="w-4 h-4 accent-brand"
                    />
                    <span>
                      {t(
                        'Нужна помощь со встречей в аэропорту и регистрацией по месту пребывания (TM30)',
                        'Coordinate airport pickup & TM30 registration with our local crew'
                      )}
                    </span>
                  </label>
                  <textarea
                    rows={2}
                    value={bookingNotes}
                    onChange={(e) => setBookingNotes(e.target.value)}
                    placeholder={t(
                      'Пожелания по этажу, времени прилёта или просмотру',
                      'Arrival time, lease preferences, or private viewing notes...'
                    )}
                    className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink placeholder-subtle/60 focus:border-brand"
                  />
                </div>

                {effectiveBookingMode!=='buy'&&selectedUnit&&<ArrivalTerms nights={rentalRange?.days??durationNights} property={project} date={checkInDate} unitId={selectedUnit.id} nightly={effectiveBookingMode==='rent_short'}/>}
                <RentalCheckout source={effectiveBookingMode==='buy'?undefined:'properties'} item={project}
                  buyerId={profile?.userId} signedIn={isAuthenticated} onSignIn={onRequireAuth}
                  busy={submitting} unitId={selectedUnit.id} guestsCount={guestsCount}
                  date={checkInDate} notes={[bookingNotes.trim(),partyNote(party, guestsCount, t),transferNote].filter(Boolean).join(' · ')}
                  durationUnit={effectiveBookingMode==='rent_short'?'days':'months'}
                  quantity={effectiveBookingMode==='rent_short'?durationNights:durationMonths}
                  amountUsd={bookingCalculation.totalUsd} invalid={invalidRental}>
                {effectiveBookingMode !== 'buy' && (
                  <CheckoutSettlementPanel
                    tone="light"
                    grossAmountUsd={bookingCalculation.totalUsd}
                    paymentMethod={paymentMethod}
                    onChangePaymentMethod={setPaymentMethod}
                    promoCode={promoCode}
                    onPromoChange={(code) => setPromoCode(code)}
                    promotions={promotions}
                  />
                )}

                {submitError && (
                  <div className="p-2.5 rounded-ctl bg-danger/10 border border-danger/30 text-danger flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <BookingAction t={t} signedIn={isAuthenticated} busy={submitting} disabled={invalidRental}
                  mode={effectiveBookingMode==='buy'?'viewing':paymentMethod!=='card'?'invoice':getEffectiveCalendarOwnership(project)==='partner_external'?'partner':'pay'} hours={project.partnerConfirmationSlaHours}
                  onClick={handleSubmitUnitBooking}/>

                <p className="text-xs text-muted text-center">
                  {t(
                    'Статус бронирования можно проверить в личном кабинете.',
                    'Check booking status in your account.'
                  )}
                </p>
                </RentalCheckout>
                  </>
                )}
              </>
            ) : null}
          </div>
        </div>
      </section>
  );

  return (
    <div className="space-y-10 pb-24 md:pb-0">
      {/* Phone: contact stays one tap away while scrolling; no sign-in needed. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-field/95 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-raised backdrop-blur md:hidden">
        <ContactActions bar publicEmailOnly={effectiveBookingMode !== 'buy'} compact topic={{ projectCode, projectTitle: project.title }} />
      </div>
      {/* Top Navigation Breadcrumb & Project Header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={()=>{if(effectiveBookingMode==='rent_short')initialStay?.update?.(checkInDate,addDaysIso(checkInDate,durationNights),guestsCount);onBack()}}
            className="inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-brand transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>
              {t(
                `${destinationName} · Все жилые комплексы`,
                `All Residential Projects in ${destinationName}`
              )}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {canEdit && onEditProject && (
              <button
                type="button"
                onClick={() => onEditProject(project)}
                className="px-3 py-1.5 rounded-ctl border border-line hover:border-brand text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-brand" />
                <span>{t('Редактировать проект', 'Edit Project')}</span>
              </button>
            )}
            {onToggleSave && (
              <button
                type="button"
                onClick={onToggleSave}
                className="px-3 py-1.5 rounded-ctl border border-line hover:border-ink/30 text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    isSaved ? 'fill-danger text-danger' : 'text-muted'
                  }`}
                />
                <span>{isSaved ? t('В избранном', 'Saved') : t('Сохранить', 'Save')}</span>
              </button>
            )}
          </div>
        </div>

        {hotel ? <PropertyCover
          name={project.title}
          place={[project.address || areaLabel(project.area,t), destinationName].join(' · ')}
          facts={[
            ...(roomCount ? [t('Номеров','Rooms')+': '+roomCount] : []),
            ...(project.rating > 0 ? [t('Оценка','Rating')+': '+project.rating.toFixed(1)] : []),
            ...surroundingsSummary.featured.slice(0,1).map(d => d.label+': '+landmarkDetails(d,lang==='ru')),
          ]}
          text=""
          media={{poster: gallery[0] ? {src: gallery[0]} : undefined, film: videos.length===1&&activeVideoEmbed&&activeVideoEmbed.kind!=='iframe' ? activeVideoEmbed.src : undefined}}
          images={gallery}
          onOpenImage={setLightboxIdx}
        /> : <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-3 border-b border-line">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
              <span className="text-brand font-semibold">
                {project.developerOrBrand || t('Жилой комплекс', 'Verified Project')}
              </span>
              <span className="font-mono">ID: {projectCode}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                <span>{project.address || `${areaLabel(project.area,t)}, ${destinationName}`}</span>
              </span>
              {displayMode === 'marketplace' && <span className="inline-flex items-center gap-1 font-medium text-confirmed">
                <PlatformIcon
                  iconKey="instant_book"
                  category="mode"
                  size="xs"
                />
                <span>
                  {t('Доступно бронирование онлайн', 'Online booking available')}
                </span>
              </span>}
            </div>

            <h1 className="text-page text-ink">
              {project.title}
            </h1>

            <ResidenceCounts id={project.id} homes={structureId===project.id?forSale.total:undefined}/>
            {resales.map(u=><a key={u.id} href="#managed-sale" onClick={e=>{
              if(effectiveBookingMode==='buy')return;
              e.preventDefault();
              setUnitTermView('buy');
              requestAnimationFrame(()=>document.getElementById('managed-sale')?.scrollIntoView({behavior:'smooth',block:'start'}));
            }} className={effectiveBookingMode==='buy'
              ? 'inline-flex min-h-11 items-center text-xs sm:text-sm text-brand font-semibold underline'
              : 'inline-flex flex-wrap min-h-11 items-center gap-1.5 rounded-ctl border border-brand/25 bg-brand-50 px-3 py-1.5 text-xs sm:text-sm text-brand font-semibold hover:border-brand transition-colors'}>
              {t('Купить','Buy')} {u.label || t('квартиру','apartment')} · Leasehold · {thb(u.salePriceTHB)} →
            </a>)}
            {effectiveBookingMode !== 'buy' && project.dealModes?.includes(effectiveBookingMode) && <StayHost compact/>}
            <div className="flex flex-wrap items-center gap-4 text-xs text-body">
              {project.rating > 0 && (<span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                <Star className="w-4 h-4 fill-gold text-brand" aria-hidden="true" />
                {project.rating.toFixed(2)}
              </span>)}
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-brand">
                <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {loadingUnits?t('Загружаем варианты…','Loading options…'):hasOptions?t('Наличие на даты уточняйте отдельно','Check availability for your dates'):t('Наличие по запросу','Availability on request')}
              </span>
              {project.managedByTeam && (
                <span className="inline-flex items-center gap-1.5 text-confirmed">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {t('Команда на месте поможет с вопросами о проживании и регистрации TM30', 'Local team · TM30 & care')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href={hasOptions?'#project-available-units':enquiry}
              className="min-h-11 px-5 py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-card inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{hasOptions?t('Сравнить варианты','Compare options'):t('Уточнить в WhatsApp','Ask on WhatsApp')}</span>
            </a>
          </div>
        </div>}
      </div>

      {hotel ? <>
        <HotelMenu items={([
          ['project-available-units', t('Номера','Rooms'), true],
          ['hotel-places', t('Отель','Hotel'), hotelCard.places.some(p=>p.kind!=='hall')],
          ['hotel-events', t('Мероприятия','Events'), hasHalls(hotelCard)],
          ['residence-location', t('Где это','Location'), hasLocationSection],
          ['residence-rules', t('Условия','Terms'), true],
        ] as [string,string,boolean][]).filter(i=>i[2]).map(([id,label])=>[id,label] as [string,string])}/>
        <HotelStrengths card={hotelCard} facts={propertyFacts(project.id, project.amenities)}/>
        {optionsSection}
        <HotelPlaces card={hotelCard} hotel={project.title} id={project.id} destinationId={project.destinationId}/>
      </> : <nav
        className="sticky top-[60px] sm:top-16 lg:top-[68px] z-20 -mx-1 px-2 bg-cream/95 backdrop-blur-sm border-b border-line-soft flex items-center justify-between gap-2 overflow-x-auto [scrollbar-width:none]"
        aria-label={t('Разделы комплекса','Residence sections')}
      >
        <div className="flex items-center gap-1 shrink-0">
          {[
            ['residence-info', t('О комплексе', 'Overview'), true],
            ['project-available-units', t('Варианты', 'Units'), true],
            ['residence-location', t('Локация и рядом', 'Location'), hasLocationSection || surroundingsSummary.totalCount > 0],
            ['residence-rules', t('Правила', 'Rules'), true],
          ]
            .filter((item): item is [string, string, boolean] => Boolean(item[2]))
            .map(([id, label]) => (
              <button
                type="button"
                key={id}
                onClick={() => jumpToSection(id)}
                className={`min-h-11 px-3 text-xs sm:text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  activeAnchor === id
                    ? 'border-ocean text-ocean font-semibold'
                    : 'border-transparent text-muted hover:text-ink font-medium'
                }`}
              >
                {label}
              </button>
            ))}
        </div>

        {unitModes.length > 0 && (
          <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l border-line">
            {unitModes.map(({ mode, label, count }) => (
              <button
                key={mode}
                type="button"
                className={`min-h-11 px-2.5 rounded-ctl text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer font-mono tabular-nums ${
                  unitTermView === mode
                    ? 'bg-ocean-50 text-ocean-ink font-semibold'
                    : 'text-muted hover:text-ink hover:bg-mist'
                }`}
                onClick={() => {
                  setUnitTermView(mode);
                  resetOptions();
                  jumpToSection('project-available-units');
                }}
              >
                {label} · {count}
              </button>
            ))}
          </div>
        )}
      </nav>}
      {resales.length>0&&(purchaseContext||effectiveBookingMode==='buy')&&<section id="managed-sale" className="space-y-4 scroll-mt-36">
        {resales.map(u=><ManagedResaleDetails key={u.id} unit={u}/>)}
      </section>}
      {/* SECTION 1: HERO MEDIA HUB (Photos + Video Walkthroughs) */}
      {(hotel ? hotelVideos : gallery.length > 0 || videos.length > 0) && <section className="space-y-3" aria-label={t('Фото и видео проекта', 'Project Media Hub')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-white border border-ink/[0.1] p-1 rounded-card">
            {!hotel && <button
              type="button"
              onClick={() => setMediaTab('photos')}
              className={`px-3.5 py-1.5 rounded-ctl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                mediaTab === 'photos'
                  ? 'bg-brand text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>
                {t(`Фотогалерея (${gallery.length})`, `Photo Gallery (${gallery.length})`)}
              </span>
            </button>}
            {videos.length > 0 && (
              <button
                type="button"
                onClick={() => setMediaTab('videos')}
                className={`px-3.5 py-1.5 rounded-ctl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  mediaTab === 'videos'
                    ? 'bg-brand text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>
                  {t(`Видеообзоры (${videos.length})`, `Video Walkthroughs (${videos.length})`)}
                </span>
              </button>
            )}
          </div>

          {!hotel && mediaTab === 'photos' && gallery.length > 0 && (
            <button
              type="button"
              onClick={() => setLightboxIdx(0)}
              className="text-xs text-muted hover:text-brand inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>{t('Смотреть все фото', 'View full gallery')}</span>
            </button>
          )}
        </div>

        {!hotel && (mediaTab === 'photos' || !videos.length) && gallery.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 rounded-card overflow-hidden">
            <button
              type="button"
              onClick={() => setLightboxIdx(0)}
              className="md:col-span-2 md:row-span-2 aspect-[4/3] md:aspect-auto md:h-[420px] bg-mist relative overflow-hidden group cursor-pointer"
            >
              <PropertyMedia
                id={project.id}
                imageSrc={gallery[0]}
                title={project.title}
                area={areaLabel(project.area,t)}
                destinationId={project.destinationId}
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
              />
              <span className="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-ctl bg-black/70 text-white text-xs font-medium">
                {mediaScopeLabel('complex', lang)}
              </span>
            </button>
            {gallery.slice(1, 5).map((imgSrc, idx) => (
              <button
                key={`${imgSrc}_${idx}`}
                type="button"
                onClick={() => setLightboxIdx(idx + 1)}
                className="hidden md:block h-[205px] bg-mist relative overflow-hidden group cursor-pointer"
              >
                <PropertyMedia
                  id={project.id}
                  imageSrc={imgSrc}
                  title={`${project.title} ${idx + 2}`}
                  area={areaLabel(project.area,t)}
                  destinationId={project.destinationId}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </button>
            ))}
          </div>
        ) : (
          /* Video Walkthrough Stage + Playlist */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-white border border-ink/[0.1] rounded-card p-4">
            <div className="lg:col-span-8 space-y-2.5">
              <div className="aspect-video w-full rounded-card overflow-hidden bg-mist border border-line">
                {activeVideoEmbed?.kind === 'iframe' ? (
                  <iframe
                    src={activeVideoEmbed.src}
                    title={activeVideo?.title || project.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : activeVideoEmbed ? (
                  <video src={activeVideoEmbed.src} controls preload="none" className="w-full h-full object-cover" />
                ) : null}
              </div>
              {activeVideo && (
                <div className="flex items-center justify-between gap-2 text-xs px-1">
                  <span className="font-semibold text-ink">{activeVideo.title}</span>
                  <span className="font-mono text-muted">{activeVideo.duration}</span>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 space-y-2.5">
              <h3 className="text-eyebrow text-muted">
                {t('Видео о комплексе', 'Project Video Chapters')}
              </h3>
              <div className="space-y-2">
                {videos.map((v, idx) => {
                  const isCurrent = idx === activeVideoIdx;
                  const thumb = v.thumbnail
                    ? resolveListingImage(v.thumbnail, project.area, project.destinationId)
                    : gallery[idx % gallery.length];
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActiveVideoIdx(idx)}
                      className={`w-full p-2.5 rounded-ctl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-brand bg-brand/10'
                          : 'border-line bg-mist hover:border-ink/25'
                      }`}
                    >
                      <div className="w-20 h-14 rounded-ctl overflow-hidden bg-white relative shrink-0">
                        <img {...responsive(thumb, '80px')} loading="lazy" alt={v.title} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <Play className="w-4 h-4 text-brand fill-gold" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-mono uppercase tracking-wider text-brand">
                          {v.type === 'drone'
                            ? t('Аэросъёмка', 'Drone View')
                            : v.type === 'neighborhood'
                              ? t('Обзор района', 'Neighborhood')
                              : t('Прогулка по комплексу', 'Walkthrough')}{' '}
                          · {v.duration}
                        </div>
                        <div className="text-xs font-medium text-ink line-clamp-2 mt-0.5">
                          {v.title}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>}

      <ProjectStatusPanel projectCode={projectCode} project={project} phases={phases} units={physicalUnits} ownerSaleIds={ownerSaleIds} saleCount={forSale.total} updates={updates} documents={documents} seesOwnersContent={seesOwnersContent} developer={developer} />

      {/* TOP-OF-PAGE LOCATION & RULES QUICK-PEEK (surfaces key context before long scroll) */}
      {!hotel && (surroundingsSummary.featured.length > 0 || coreRulesSummary.length > 0) && (
        <section
          aria-label={t('Быстрый обзор локации и правил', 'Quick location and rules summary')}
          className="bg-mist border border-line rounded-card p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-5"
        >
          {surroundingsSummary.featured.length > 0 && (
            <div className="space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-eyebrow text-brand inline-flex items-center gap-1.5">
                  <PlatformIcon iconKey="location" category="surrounding" size="xs" />
                  <span>{t('Район и ключевые расстояния', 'Area & Key Surroundings')}</span>
                </h2>
                {hasLocationSection && (
                  <button
                    type="button"
                    onClick={() => jumpToSection('residence-location')}
                    className="text-xs font-semibold text-brand hover:underline whitespace-nowrap cursor-pointer"
                  >
                    {t(`Карта и все места (${surroundingsSummary.totalCount}) →`, `Map & all (${surroundingsSummary.totalCount}) →`)}
                  </button>
                )}
              </div>
              <ul className="space-y-2 text-xs text-ink">
                {surroundingsSummary.featured.map((dist) => (
                  <li key={dist.label} className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <PlatformIcon iconKey={dist.category} category="surrounding" size="sm" useTone />
                      <span className="truncate font-medium">{dist.label}</span>
                    </span>
                    <span className="font-mono text-muted tabular-nums shrink-0">
                      {landmarkDetails(dist, lang === 'ru')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {coreRulesSummary.length > 0 && (
            <div className="space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-eyebrow text-brand inline-flex items-center gap-1.5">
                  <PlatformIcon iconKey="rule_default" category="rule" size="xs" />
                  <span>{t('Основные правила проживания', 'Key House & Stay Rules')}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => jumpToSection('residence-rules')}
                  className="text-xs font-semibold text-brand hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t('Все правила →', 'All rules →')}
                </button>
              </div>
              <ul className="space-y-2 text-xs text-ink">
                {coreRulesSummary.map((rule) => (
                  <li key={rule.text} className="flex items-start gap-2">
                    <PlatformIcon iconKey={rule.iconKey} category="rule" size="sm" useTone className="mt-0.5" />
                    <span className="leading-snug">{rule.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: PROJECT SPECIFICATIONS & EDITORIAL OVERVIEW */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className={facts.length ? "lg:col-span-7 space-y-5" : "lg:col-span-12 space-y-5"}>
          <div>
            <h2 className="text-panel text-ink">
              <span id="residence-info" className="scroll-mt-32"/>{hotel ? t('Об отеле', 'About the hotel') : t('О комплексе и проживании', 'About This Project & Living Standards')}
            </h2>
            <p className="text-sm text-body leading-relaxed mt-2">
              {project.description}<LocalTranslation text={project.description}/>
            </p>
          </div>

          {reference&&<ManagedHomes project={reference.id}/>}
          {reference&&<ProfileFields item={reference} offers={listingsPanel}/>}
          <section id="residence-rules" className="scroll-mt-32 rounded-card border border-line p-4 space-y-2.5">
            <h3 className="text-lg font-semibold inline-flex items-center gap-2">
              <PlatformIcon iconKey="rule_default" category="rule" size="md" useTone />
              <span>{t('Общие правила проживания','Property rules')}</span>
            </h3>
            {project.houseRules?.length ? (
              <ul className="space-y-2 text-sm text-ink">
                {project.houseRules.map((r, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <PlatformIcon iconKey={inferRuleIconKey(r)} category="rule" size="sm" useTone className="mt-0.5" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t('Правила пока не опубликованы. Уточните их до бронирования.','Ask for house rules before booking.')}</p>
            )}
            <p className="text-sm text-muted">{t('Выберите жильё и дату заезда, чтобы проверить условия аренды.','Choose a unit and arrival date for rental terms.')}</p>
          </section>
          {project.highlights && project.highlights.length > 0 && (
            <div className="bg-white border border-line rounded-card p-5 space-y-2.5">
              <h3 className="text-eyebrow text-brand">
                {t('Преимущества', 'Project Highlights')}
              </h3>
              <ul className="space-y-2 text-xs text-ink">
                {project.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                    <span>{t(translateAmenity(h, 'ru'), h)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Architectural Specs Grid */}
        {facts.length > 0 && (
          <div className="lg:col-span-5 bg-white border border-line rounded-card p-5 space-y-4">
            <h3 className="text-card text-ink">{t('Характеристики комплекса', 'Project specifications')}</h3>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              {facts.map(([label,value]) => (
                <div key={label} className="bg-mist border border-ink/[0.06] rounded-card p-3">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="font-medium mt-1 text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>

      {/* SECTION 3: INTERACTIVE LOCATION MAP & DISTANCE MATRIX CARDS */}
      {validPoint(project.coordinates) && <section className="space-y-4 pt-6 border-t border-line">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-panel text-ink">
              {t('Что рядом', 'Location & Nearby Distances')}
            </h2>
            <span id="residence-location" className="scroll-mt-32"/>
            {!!project.distances?.length && <p className="text-xs text-muted mt-1">
              {t(
                'Нажмите на место с координатами, чтобы увидеть его на карте.',
                'Select a place with coordinates to locate it on the map.'
              )}
            </p>}
          </div>
          {activeLandmarkLabel && (
            <button
              type="button"
              onClick={() => setActiveLandmarkLabel(null)}
              className="text-xs text-brand hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{t('Вернуться к комплексу', 'Recenter on project')}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={project.distances?.length ? "lg:col-span-7" : "lg:col-span-12"}>
            <ProjectInteractiveMap
              mode="single"
              destinationId={project.destinationId}
              project={project}
              activeLandmarkLabel={activeLandmarkLabel}
              onSelectLandmark={setActiveLandmarkLabel}
              heightClassName="h-[440px]"
            />
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {(project.distances || []).map((dist) => {
              const meta = getCategoryMeta(dist.category, lang);
              const isSelected = activeLandmarkLabel === dist.label;
              return (
                <button
                  key={dist.label}
                  disabled={!validPoint(dist)}
                  type="button"
                  onClick={() =>
                    setActiveLandmarkLabel(isSelected ? null : dist.label)
                  }
                  className={`w-full p-3.5 rounded-ctl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-brand bg-brand/10'
                      : 'border-line bg-white hover:border-ink/25'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-ctl bg-mist border border-line flex items-center justify-center shrink-0">
                      <PlatformIcon iconKey={meta.iconKey} category="surrounding" size="sm" className={meta.color} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-mono uppercase tracking-wider text-muted block">
                        {meta.label}
                      </span>
                      <span className="text-xs font-semibold text-ink block truncate">
                        {dist.label}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-bold text-xs text-ink tabular-nums block">
                      {landmarkDetails(dist,lang==='ru')}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>}

      {/* SECTION 4: PROJECT-LEVEL ACCESS, GUEST VS VISITOR AMENITIES & FACILITIES */}
      {(project.projectDetails || (project.facilityGroups && project.facilityGroups.length > 0)) && (
        <section className="space-y-4 pt-6 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-panel text-ink">
              {t('Инфраструктура, охрана и доступ для гостей', 'Project-Level Facilities, Security & Visitor Access')}
            </h2>
            {mapRoute(project) && (
              <a
                href={mapRoute(project)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-ctl bg-white border border-line hover:border-brand text-xs text-brand inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t('Открыть в Google Картах', 'Open on Google Maps')}</span>
              </a>
            )}
          </div>

          {project.projectDetails && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="bg-white border border-line rounded-card p-5 space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-brand block">
                  {t('Территория и режим доступа', 'Gated Access & Security')}
                </span>
                <div className="text-ink font-semibold">
                  {project.projectDetails.isGatedCommunity
                    ? t('Закрытая охраняемая территория', 'Gated Community')
                    : t('Свободный подъезд', 'Open Access')}
                  {project.projectDetails.security247 ? t(' · охрана и камеры', ' · guards and CCTV') : ''}
                </div>
                {project.projectDetails.visitorAccessPolicy && (
                  <p className="text-muted leading-relaxed">
                    {project.projectDetails.visitorAccessPolicy}
                  </p>
                )}
                <div className="text-xs text-body pt-1 font-mono">
                  {t('Заезд:', 'Check-in:')} {project.projectDetails.checkInWindow || t('уточните время', 'ask for times')} ·{' '}
                  {t('Выезд:', 'Out:')} {project.projectDetails.checkOutTime || t('уточните время', 'ask for times')}
                </div>
              </div>

              <div className="bg-white border border-line rounded-card p-5 space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-confirmed block">
                  {t('Для жильцов и гостей', 'For Guests & Residents')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(project.projectDetails.guestAmenities || []).map((am) => (
                    <span
                      key={am}
                      className="px-2 py-1 rounded-ctl bg-mist border border-line text-xs text-body"
                    >
                      {t(translateAmenity(am, 'ru'), am)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-line rounded-card p-5 space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-info block">
                  {t('Открыто для посетителей', 'Accessible to Day Visitors')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(project.projectDetails.visitorAmenities || []).map((va) => (
                    <span
                      key={va}
                      className="px-2 py-1 rounded-ctl bg-mist border border-info/20 text-xs text-info"
                    >
                      {t(translateAmenity(va, 'ru'), va)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {project.facilityGroups && project.facilityGroups.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {project.facilityGroups.map((group) => (
                <div
                  key={group.category}
                  className="bg-white border border-line rounded-card p-5 space-y-3"
                >
                  <h3 className="text-eyebrow text-brand">
                    {enumLabel(group.category, t)}
                  </h3>
                  <ul className="space-y-2 text-xs text-body">
                    {group.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle className="w-3.5 h-3.5 text-confirmed shrink-0 mt-0.5" />
                        <span>{t(translateAmenity(item, 'ru'), item)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {!reference?.development&&<>
        {(project.dealModes.includes('buy_new')||project.newDevelopmentSpecs)&&<BuyerService title={project.title} propertyId={project.id}/>}
        {listingsPanel}
      </>}

      {canEdit && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="px-4 py-2 rounded-ctl text-sm border border-ink/[0.15] bg-white cursor-pointer"
          >
            {t('Добавить несколько квартир', 'Create units in bulk')}
          </button>
        </div>
      )}
      {bulkOpen && (
        <BulkUnitsModal
          project={project}
          phases={phases}
          buildings={buildings}
          ownerId={profile?.userId || project.ownerId}
          onClose={() => setBulkOpen(false)}
        />
      )}
      <ProjectLegalPanel
        project={project}
        phases={phases}
        buildings={buildings}
        referencePrice={referenceUnit?.salePrice}
        referenceSqm={referenceUnit?.areaSqm}
      />

      {!hotel && optionsSection}

      {/* FULL-SCREEN PHOTO LIGHTBOX */}
      <AnimatePresence>
        {lightboxIdx !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIdx(null)}
            className="fixed inset-0 bg-black/95 z-50 flex flex-col items-center justify-center p-4"
          >
            <div
              className="w-full max-w-5xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="font-medium text-white">
                  {project.title} · {mediaScopeLabel('complex', lang)} · {lightboxIdx + 1} / {gallery.length}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  className="p-2 rounded-ctl bg-ink/[0.08] hover:bg-ink/[0.15] text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="relative aspect-[16/10] w-full bg-mist rounded-card overflow-hidden border border-ink/[0.1]">
                <img
                  src={gallery[lightboxIdx]}
                  alt={`${project.title} photo ${lightboxIdx + 1}`}
                  className="w-full h-full object-contain"
                />
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((lightboxIdx - 1 + gallery.length) % gallery.length)
                  }
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIdx((lightboxIdx + 1) % gallery.length)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* UNIT INSPECTION DRAWER / MODAL (Photos + Architectural Floorplan) */}
      <AnimatePresence>
        {inspectingUnit && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectingUnit(null)}
            className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-line rounded-card max-w-3xl w-full overflow-hidden shadow-2xl my-6"
            >
              <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-mono text-brand block">
                    {inspectingUnit.unitCode} · {inspectingUnit.building} ·{' '}
                    {t(`Этаж ${inspectingUnit.floor ?? '—'}`, `Floor ${inspectingUnit.floor ?? '—'}`)}
                  </span>
                  <h3 className="text-card text-ink">
                    {inspectingUnit.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingUnit(null)}
                  className="p-2 rounded-ctl text-muted hover:text-ink hover:bg-ink/[0.06] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Photos / Floorplan Tab Switch */}
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex bg-mist border border-ink/[0.1] p-1 rounded-card">
                    <button
                      type="button"
                      onClick={() => setInspectTab('floorplan')}
                      className={`px-3.5 py-1.5 rounded-ctl text-xs font-semibold cursor-pointer ${
                        inspectTab === 'floorplan'
                          ? 'bg-brand text-white'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {t('Планировка', 'Architectural Floorplan')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectTab('photos')}
                      className={`px-3.5 py-1.5 rounded-ctl text-xs font-semibold cursor-pointer ${
                        inspectTab === 'photos'
                          ? 'bg-brand text-white'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {t('Фотографии', 'Unit Photos')}
                    </button>
                  </div>

                  <span className="text-xs font-mono text-muted tabular-nums">
                    {inspectingUnit.bedrooms === 0
                      ? t('Студия', 'Studio')
                      : `${inspectingUnit.bedrooms}BR`}{' '}
                    {inspectingUnit.bathrooms>0 && '· '+inspectingUnit.bathrooms+t(' с/у',' BA')} · {inspectingUnit.areaSqm} {t('м²', 'm²')}
                  </span>
                </div>

                {inspectTab === 'floorplan' ? (
                  <div className="rounded-card overflow-hidden bg-mist border border-ink/[0.1] p-3">
                    <img
                      src={resolveFloorplanImage(
                        inspectingUnit.floorplanImage,
                        inspectingUnit.bedrooms
                      )}
                      alt={`${inspectingUnit.name} floorplan`}
                      className="w-full max-h-[420px] object-contain mx-auto rounded-ctl"
                    />
                  </div>
                ) : (
                  (() => {
                    const hasDedicatedUnitPhotos = Boolean(inspectingUnit.photos && inspectingUnit.photos.length > 0);
                    const uPhotos =
                      hasDedicatedUnitPhotos
                        ? inspectingUnit.photos!.map((p) =>
                            resolveListingImage(p, project.area, project.destinationId)
                          )
                        : gallery.slice(0, 3);
                    return (
                      <div className="space-y-3">
                        <div className="relative aspect-[16/10] w-full rounded-card overflow-hidden bg-mist border border-ink/[0.1]">
                          <img
                            src={uPhotos[inspectPhotoIdx % uPhotos.length]}
                            alt={inspectingUnit.name}
                            className="w-full h-full object-cover"
                          />
                          <span className="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-ctl bg-black/75 text-white text-xs font-medium">
                            {hasDedicatedUnitPhotos
                              ? mediaScopeLabel('unit', lang)
                              : `${mediaScopeLabel('complex', lang)} (${t('общая галерея', 'representative')})`}
                          </span>
                        </div>
                        {uPhotos.length > 1 && (
                          <div className="flex gap-2 overflow-x-auto">
                            {uPhotos.map((src, idx) => (
                              <button
                                key={`${src}_${idx}`}
                                type="button"
                                onClick={() => setInspectPhotoIdx(idx)}
                                className={`w-20 h-14 rounded-ctl overflow-hidden border shrink-0 cursor-pointer ${
                                  idx === inspectPhotoIdx % uPhotos.length
                                    ? 'border-brand'
                                    : 'border-ink/[0.1] opacity-65 hover:opacity-100'
                                }`}
                              >
                                <img src={src} alt="" className="w-full h-full object-cover" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()
                )}

                {/* Specs + Direct Book CTA */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-line">
                  <div className="space-y-1">
                    <div className="text-xs text-muted">
                      {[
                        getFurnishingLabel(inspectingUnit.furnishing, lang),
                        inspectingUnit.viewType,
                        inspectingUnit.pricePerMonth > 0 && t(
                          `Мин. аренда от ${inspectingUnit.minLeaseMonths ?? 1} мес.`,
                          `Min lease ${inspectingUnit.minLeaseMonths ?? 1} mo`
                        ),
                      ].filter(Boolean).join(' · ')}
                    </div>
                    <InstantPriceConverter
                      usdAmount={
                        inspectingUnit.pricePerMonth ||
                        inspectingUnit.pricePerNight ||
                        inspectingUnit.salePrice
                      }
                      suffix={
                        inspectingUnit.pricePerMonth > 0
                          ? t('/ мес', '/ mo')
                          : inspectingUnit.pricePerNight > 0
                            ? t('/ ночь', '/ night')
                            : ''
                      }
                      priceClassName="font-display font-bold text-lg text-ink font-mono tabular-nums"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUnitId(inspectingUnit.id);
                      setInspectingUnit(null);
                      setReceiptId('');setSubmitSuccess(null);
                    }}
                    className="px-5 py-2.5 bg-brand hover:bg-brand-hover text-white font-bold text-xs rounded-ctl cursor-pointer shrink-0"
                  >
                    {t('Выбрать эту квартиру', 'Select This Unit to Book')}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
