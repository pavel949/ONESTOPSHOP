import { buildWhatsAppUrl } from '../utils/contactRouting';
import {DeveloperInventoryReview} from './DeveloperInventoryReview'
import {SourceEditor} from './DeveloperSources'
import {fields as sourceFields,publicLink,type DeveloperSources} from '../domain/developerSources'
import {getThbPerUsd,validThb} from '../domain/seasonRules';
import RateLibrary from './RateLibrary';
import GuestMessageSettingsEditor from './GuestMessageSettingsEditor';
import {ArrivalEditor,StayPolicyEditor} from './ArrivalTerms';
import HostRatePreview from './HostRatePreview';
import IcalImport from './IcalImport';
import {RentalIntake} from './RentalIntake';
import { auth } from '../firebase';
import { studioLocation, removeCalendarUnit, propertyDraftKey, nextStudioCode, invalidStudioUnit, isListingPhoto, propertyDistrictChoices, propertyDistrict, displayPropertyDistrict, eligiblePropertyParent, duplicatePropertyIdentity } from '../domain/propertyStudio';
import { isForSale } from '../domain/buySearch';
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  X,
  CheckCircle,
  Plus,
  Trash2,
  Building2,
  Layers,
  DollarSign,
  Image as ImageIcon,
  ArrowRight,
  ArrowLeft,
  Shield,
  Copy,
  Home,
  Hotel,
  Key,
  Star,
  Video,
  ChevronDown,
  ChevronUp,
  Check,
  Sparkles,
  Scale,
} from 'lucide-react';
import {
  BookingRecord,
  CalendarDateOverride,
  CalendarOwnership,
  CanonicalTaxonomiesRegistry,
  ConstructionStage,
  DealMode,
  DistanceCategory,
  DeveloperProfile,
  EiaApprovalStatus,
  LegalProfile,
  ListingScope,
  NewDevelopmentSpecs,
  OwnershipType,
  PaymentMilestoneStep,
  ProjectAccessDetails,
  ProjectDistanceItem,
  ProjectVideoTour,
  PropertyClass,
  PropertyComplex,
  PropertyRateCard,
  PropertyUnit,
  UnitCheckInMethod,
  UnitKitchenType,
} from '../types';
import { FLOORPLAN_PRESETS, resolveListingImage } from '../assets/media';
import { fetchPropertyUnits } from '../services/firestoreService';
import { fetchDevelopers } from '../services/projectChain';
import { checkProjectReadiness } from '../domain/projectReadiness';
import { fetchPropertyStructure, type BuildingDraft, type PhaseDraft } from '../services/propertyStructure';
import { minAllowedStayDays } from '../domain/realEstate';
import { ProjectRulesStep } from './studio/ProjectRulesStep';
import {
  generateUniquePropertyCode,
  getPropertyDisplayCode,
} from '../utils/contactRouting';
import { useLanguage } from '../i18n';
import PhotoUploadButton from './PhotoUploadButton';
import GoogleMapsLocationPicker, { ImportedGooglePlaceDetails } from './GoogleMapsLocationPicker';
import CanonicalCalendar from './CanonicalCalendar';

export interface StudioUnitDraft {
  id?: string;
  unitCode?: string;
  building?: string;
  floor?: number;
  availableFrom?: string;
  furnishing?: 'fully_furnished' | 'designer_package' | 'unfurnished';
  minLeaseMonths?: number;
  floorplanImage?: string;
  photos?: string[];
  videoUrl?: string;
  name: string;
  bedrooms: number;
  bathrooms: number;
  maxGuests?: number;
  bedConfiguration?: string;
  areaSqm: number;
  indoorSqm?: number;
  outdoorSqm?: number;
  viewType: string;
  checkInMethod?: UnitCheckInMethod;
  wifiMbps?: number;
  kitchenType?: UnitKitchenType;
  unitAmenities?: string[];
  safetyFeatures?: string[];
  unitHouseRules?: string[];
  pricePerNight: number;
  pricePerMonth: number;
  salePrice: number;
  availableCount: number;
}


interface AdminPropertyStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  destinationId: string;
  destinationName: string;
  propertyDistricts?: string[];
  existingProjects?: PropertyComplex[];
  onChooseExisting?: (project: PropertyComplex) => void;
  isAdmin: boolean;
  initialComplex: PropertyComplex | null;
  bookings?: BookingRecord[];
  taxonomies?: CanonicalTaxonomiesRegistry;
  onCreateComplex: (params: {
    complex: Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'image' | 'rating'>;
    units: StudioUnitDraft[];
    structure: { phases: PhaseDraft[]; buildings: BuildingDraft[] };
  }) => Promise<void>;
  onUpdateComplex?: (params: {
    expectedUpdatedAt: PropertyComplex['updatedAt'] | null;
    appendUnitsOnly?: boolean;
    propertyId: string;
    patch: Partial<Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'rating' | 'image'>>;
    units: StudioUnitDraft[];
    structure?: { phases: PhaseDraft[]; buildings: BuildingDraft[] };
  }) => Promise<void>;
}

const GUEST_PROJECT_AMENITIES = [
  'Lagoon Swimming Pool',
  'Rooftop Infinity Pool',
  'Fitness Center & Gym',
  'Spa & Sauna / Ice Bath',
  'Coworking Lounge',
  'Kids Club & Playground',
  'Private Beach Club Access',
  'Tennis / Padel Court',
  '24/7 Reception & Concierge',
  'Complimentary Beach Shuttle',
  'Covered Resident Parking',
  'EV Charging Station',
  'On-site Laundry Service',
  'Daily Housekeeping Available',
  'TM30 Visa Registration Support',
  'Backup Power Generator',
];

const VISITOR_PROJECT_AMENITIES = [
  'Lobby Lounge & Reception',
  'On-site Restaurant & Bar',
  'Specialty Coffee Shop',
  'Visitor Parking Area',
  'Beach Club Restaurant',
  'Co-working Day Pass',
  'Spa & Wellness (Walk-in)',
  'Garden Promenade',
];

const UNIT_AMENITY_OPTIONS = [
  'Private Pool',
  'Fiber 500+ Mbps Wi-Fi',
  'Washer / Dryer',
  'Bathtub / Rain Shower',
  'Espresso Machine',
  'Dedicated Work Desk',
  'Dishwasher',
  'Smart TV (Netflix/YouTube)',
  'Sea / Garden Balcony',
  'Blackout Curtains',
  'Air Purifier',
  'Outdoor BBQ & Dining',
  'Private Garden',
  'Jacuzzi / Plunge Pool',
];

const UNIT_SAFETY_OPTIONS = [
  'Smoke Alarm',
  'Fire Extinguisher',
  'First Aid Kit',
  'Digital In-Room Safe',
  'Smart Lock / Keycard',
  'Gate & Corridor CCTV',
  'Child Pool Fence',
];

const DEFAULT_HOUSE_RULES: string[] = [];

type StudioStep = 'scope_location' | 'project_details' | 'rules' | 'units' | 'rates_calendar' | 'media';

function createDefaultUnit(idx: number): StudioUnitDraft {
  return {
    unitCode: 'U-' + (idx + 1),
    name: '', bedrooms: 1, bathrooms: 1, maxGuests: 2, areaSqm: 0,
    viewType: '—', unitAmenities: [], safetyFeatures: [], unitHouseRules: [], photos: [],
    pricePerNight: 0, pricePerMonth: 0, salePrice: 0, availableCount: 1,
  };

}

export default function AdminPropertyStudioModal({
  isOpen,
  onClose,
  destinationId,
  destinationName,
  propertyDistricts = [],
  existingProjects = [],
  onChooseExisting,
  isAdmin,
  initialComplex,
  bookings = [],
  taxonomies,
  onCreateComplex,
  onUpdateComplex,
}: AdminPropertyStudioModalProps) {
  const { lang, t } = useLanguage();
  const isEditMode = Boolean(initialComplex);
  const [parentChoice, setParentChoice] = useState('');
  const [appendParentId, setAppendParentId] = useState('');
  const appendMode = Boolean(initialComplex && appendParentId===initialComplex.id);
  const availableParents = existingProjects.filter(p=>eligiblePropertyParent(p,destinationId) && p.listingScope!=='single_unit_in_project');
  const districtChoices = propertyDistrictChoices(destinationId, propertyDistricts);
  const [step, setStep] = useState<StudioStep>('scope_location');
  const [saving, setSaving] = useState(false);
  const submitLock = React.useRef(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [structureReady, setStructureReady] = useState(false);
  const [unitsFailed, setUnitsFailed] = useState(false);
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [expandedUnitIdx, setExpandedUnitIdx] = useState<number>(0);

  // TAB 1: Scope, Identity & Google Maps Location
  const [listingScope, setListingScope] = useState<ListingScope>('portfolio_in_project');
  const [propertyCode, setPropertyCode] = useState(() => generateUniquePropertyCode(destinationId));
  const [title, setTitle] = useState('');
  const [propertyClass, setPropertyClass] = useState<PropertyClass>('condo');
  const [area, setArea] = useState('Bangtao');
  const [ownershipType, setOwnershipType] = useState<OwnershipType>('mixed_quota');
  const [developerOrBrand, setDeveloperOrBrand] = useState('');
  const [sources,setSources]=useState<DeveloperSources>({})
  const [developerId, setDeveloperId] = useState('');
  const [developerList, setDeveloperList] = useState<DeveloperProfile[]>([]);
  const [completionQuarter, setCompletionQuarter] = useState('');
  const [dealModes, setDealModes] = useState<DealMode[]>(['rent_short', 'rent_long']);
  const [constructionStage, setConstructionStage] = useState<ConstructionStage>('structure');
  const [eiaStatus, setEiaStatus] = useState<EiaApprovalStatus>('pending');
  const [foreignFreeholdQuotaPct, setForeignFreeholdQuotaPct] = useState<number>(0);
  const [downPaymentPct, setDownPaymentPct] = useState<number>(30);
  const [sinkingFundThbPerSqm, setSinkingFundThbPerSqm] = useState<number>(600);
  const [camFeeUsdPerSqmMonth, setCamFeeUsdPerSqmMonth] = useState<number>(2.1);
  const [offPlanUnitsLeft, setOffPlanUnitsLeft] = useState<number | ''>('');
  const [showUnitReady, setShowUnitReady] = useState<boolean>(false);
  const [paymentPlanSteps, setPaymentPlanSteps] = useState<PaymentMilestoneStep[]>([
    { stage: 'Reservation Deposit', pct: 5, dueTiming: 'On booking' },
    { stage: 'SPA Signing', pct: 25, dueTiming: 'Within 30 days' },
    { stage: 'Construction Milestone', pct: 30, dueTiming: 'During build' },
    { stage: 'Handover & Title Transfer', pct: 40, dueTiming: 'At completion' },
  ]);
  const [description, setDescription] = useState('');
  const [highlightsInput, setHighlightsInput] = useState(
    '5 min to Beach · Managed by our local team'
  );
  const [address, setAddress] = useState('');
  const [coordLat, setCoordLat] = useState<number>(NaN);
  const [coordLng, setCoordLng] = useState<number>(NaN);
  const [googlePlaceId, setGooglePlaceId] = useState<string | undefined>(undefined);
  const [googleMapsUri, setGoogleMapsUri] = useState<string | undefined>(undefined);

  // TAB 2: Project / Complex Level Details, Guest vs Visitor Access & Distances
  const [isGatedCommunity, setIsGatedCommunity] = useState(true);
  const [security247, setSecurity247] = useState(true);
  const [conciergeDesk, setConciergeDesk] = useState(true);
  const [shuttleToggle, setShuttleToggle] = useState(true);
  const [visitorAccessPolicy, setVisitorAccessPolicy] = useState(
    'ID registration at security gate · Day visitors welcome 08:00–22:00'
  );
  const [parkingType, setParkingType] = useState('Covered private & visitor parking');
  const [checkInWindow, setCheckInWindow] = useState('15:00 – 22:00');
  const [checkOutTime, setCheckOutTime] = useState('11:00');
  const [totalUnitsSpec, setTotalUnitsSpec] = useState<number>(60);
  const [floorsSpec, setFloorsSpec] = useState<number>(5);
  const [buildingsSpec, setBuildingsSpec] = useState<number>(2);
  const [petPolicySpec, setPetPolicySpec] = useState('On request');
  const [shuttleSpec, setShuttleSpec] = useState('Complimentary beach & mall shuttle');
  const [guestAmenities, setGuestAmenities] = useState<string[]>([
    'Lagoon Swimming Pool',
    'Fitness Center & Gym',
    '24/7 Reception & Concierge',
    'Covered Resident Parking',
    'TM30 Visa Registration Support',
  ]);
  const [visitorAmenities, setVisitorAmenities] = useState<string[]>([
    'Lobby Lounge & Reception',
    'On-site Restaurant & Bar',
    'Visitor Parking Area',
  ]);
  const [customGuestAmenity, setCustomGuestAmenity] = useState('');
  const [customVisitorAmenity, setCustomVisitorAmenity] = useState('');
  const [houseRulesText, setHouseRulesText] = useState(DEFAULT_HOUSE_RULES.join('\n'));
  const [distances, setDistances] = useState<ProjectDistanceItem[]>([]);

  // TAB 3: Units & Unit-Level Details (Airbnb Parity)
  const [units, setUnits] = useState<StudioUnitDraft[]>([createDefaultUnit(0)]);
  const [legal, setLegal] = useState<LegalProfile>({ rentalLicense: 'residential_only' });
  const [phases, setPhases] = useState<PhaseDraft[]>([]);
  const [buildings, setBuildings] = useState<BuildingDraft[]>([]);
  const [unitPhotoDrafts, setUnitPhotoDrafts] = useState<Record<number, string>>({});

  // TAB 4: Rates, Discounts & Canonical Calendar
  const [baseNightlyRate, setBaseNightlyRate] = useState(220);
  const [weekendNightlyRate, setWeekendNightlyRate] = useState(255);
  const [peakNightlyRate, setPeakNightlyRate] = useState(310);
  const [highNightlyRate, setHighNightlyRate] = useState(240);
  const [greenNightlyRate, setGreenNightlyRate] = useState(175);
  const [weeklyDiscountPct, setWeeklyDiscountPct] = useState(10);
  const [monthlyDiscountPct, setMonthlyDiscountPct] = useState(22);
  const [quarterlyDiscountPct, setQuarterlyDiscountPct] = useState(30);
  const [earlyBirdDiscountPct, setEarlyBirdDiscountPct] = useState(8);
  const [earlyBirdDaysAhead, setEarlyBirdDaysAhead] = useState(30);
  const [lastMinuteDiscountPct, setLastMinuteDiscountPct] = useState(10);
  const [lastMinuteWithinDays, setLastMinuteWithinDays] = useState(7);
  const [cleaningFee, setCleaningFee] = useState(65);
  const [securityDeposit, setSecurityDeposit] = useState(500);
  const [includedGuests, setIncludedGuests] = useState(2);
  const [extraGuestFeePerNight, setExtraGuestFeePerNight] = useState(25);
  const [utilityBillingMode, setUtilityBillingMode] = useState<
    'included' | 'metered_electricity' | 'metered_all'
  >('included');
  const [minNights, setMinNights] = useState(2);
  const [maxNights, setMaxNights] = useState(180);
  const [advanceNoticeDays, setAdvanceNoticeDays] = useState(1);
  const [prepBufferDays, setPrepBufferDays] = useState(0);
  const [cancellationPolicy, setCancellationPolicy] = useState<
    'flexible' | 'moderate' | 'strict' | 'non_refundable'
  >('moderate');
  const [instantBook, setInstantBook] = useState(true);
  const [calendarOwnership, setCalendarOwnership] = useState<CalendarOwnership>('platform_owned');
  const [partnerConfirmationSlaHours, setPartnerConfirmationSlaHours] = useState<number>(4);
  const [commissionOverridePct, setCommissionOverridePct] = useState<string>('');
  const [featuredPriority, setFeaturedPriority] = useState<number>(0);
  const [guestMessages,setGuestMessages]=useState<PropertyRateCard['guestMessages']>();
  const [bahtRates,setBahtRates]=useState<NonNullable<PropertyRateCard['bahtRates']>>([]);
  const [bookingPolicies,setBookingPolicies]=useState<NonNullable<PropertyRateCard['bookingPolicies']>>([]);
  const [bookingWindows,setWindows]=useState<CalendarDateOverride[]>([]);
  const [dateOverrides, setDateOverrides] = useState<CalendarDateOverride[]>([]);
  const [calendarScopeUnitId, setCalendarScopeUnitId] = useState<string>('all');
  const [occupancyRate, setOccupancyRate] = useState(82);

  // TAB 5: Media Manager
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [bulkUrlsText, setBulkUrlsText] = useState('');
  const [videoTours, setVideoTours] = useState<ProjectVideoTour[]>([]);
  const [newVideoTitle, setNewVideoTitle] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newVideoType, setNewVideoType] = useState<'walkthrough' | 'drone' | 'neighborhood'>('walkthrough');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchDevelopers(isAdmin, destinationId)
      .then((list) => { if (!cancelled) setDeveloperList(list); })
      .catch(() => { if (!cancelled) setDeveloperList([]); });
    return () => { cancelled = true; };
  }, [isOpen, isAdmin, destinationId]);

  const readiness = useMemo(
    () =>
      checkProjectReadiness({
        title,
        developerId: developerId || undefined,
        priceFromUsd: units.map((u) => u.salePrice).filter((n) => n > 0).sort((a, b) => a - b)[0] ?? 0,
        photoCount: galleryImages.length,
        completionQuarter,
        phases,
        buildings,
        units: units.map((u, i) => ({ id: u.id || `u${i}`, priceUsd: u.salePrice })),
      }),
    [title, developerId, units, galleryImages, completionQuarter, phases, buildings]
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setStructureReady(!initialComplex);
    setSources(initialComplex?.newDevelopmentSpecs?.sources||{})
    setUnitsFailed(false);
    setLoadingUnits(false);
    setUnits([]);
    setUnitPhotoDrafts({});
    setCustomPhotoUrl('');
    setBulkUrlsText('');
    setNewVideoTitle('');
    setNewVideoUrl('');
    setCustomGuestAmenity('');
    setCustomVisitorAmenity('');
    setStep('scope_location');
    setSavedMessage(null);
    setFormError(null);
    setExpandedUnitIdx(0);
    setCalendarScopeUnitId('all');



    if (initialComplex) {
      const inferredScope: ListingScope =
        initialComplex.listingScope ||
        (initialComplex.propertyClass === 'hotel' ? 'hotel' : initialComplex.propertyClass === 'resort'
          ? 'full_resort'
          : initialComplex.propertyClass === 'villa' && (initialComplex.unitSummaries?.length || 1) <= 1
            ? 'standalone'
            : (initialComplex.unitSummaries?.length || 1) > 1
              ? 'portfolio_in_project'
              : 'single_unit_in_project');

      setListingScope(inferredScope);
      setLegal(initialComplex.legal ?? { rentalLicense: 'unknown' });
      setPhases([]);
      setBuildings([]);
      fetchPropertyStructure(initialComplex.id)
        .then((st) => {
          if (cancelled) return;
          setStructureReady(true);
          setPhases(st.phases.map(({ propertyId: _p, ownerId: _o, ...rest }) => rest));
          setBuildings(st.buildings.map(({ propertyId: _p, ownerId: _o, ...rest }) => rest));
        })
        .catch(() => {
          if (!cancelled) setFormError(t('Не удалось загрузить корпуса и очереди строительства. Откройте объект заново.', 'Structure unavailable. Reopen the listing.'));
        });
      setPropertyCode(getPropertyDisplayCode(initialComplex));
      setTitle(initialComplex.title);
      setPropertyClass(initialComplex.propertyClass);
      setArea(initialComplex.area);
      setOwnershipType(initialComplex.ownershipType);
      setDeveloperOrBrand(initialComplex.developerOrBrand || '');
      setDeveloperId(initialComplex.newDevelopmentSpecs?.developerId || initialComplex.developerId || '');
      setCompletionQuarter(initialComplex.completionQuarter || initialComplex.newDevelopmentSpecs?.handoverQuarter || '');
      setDealModes(initialComplex.dealModes.length ? initialComplex.dealModes : ['rent_long']);
      const nd = initialComplex.newDevelopmentSpecs;
      setConstructionStage(nd?.constructionStage || 'structure');
      setEiaStatus(nd?.eiaStatus || 'pending');
      setForeignFreeholdQuotaPct(nd?.foreignFreeholdQuotaPct ?? 0);
      setDownPaymentPct(nd?.downPaymentPct ?? 30);
      setSinkingFundThbPerSqm(nd?.sinkingFundThbPerSqm ?? 600);
      setCamFeeUsdPerSqmMonth(nd?.camFeeUsdPerSqmMonth ?? 2.1);
      setOffPlanUnitsLeft(nd?.offPlanUnitsLeft ?? '');
      setShowUnitReady(nd?.showUnitReady ?? false);
      setPaymentPlanSteps(
        nd?.paymentPlanSteps?.length
          ? nd.paymentPlanSteps
          : [
              { stage: 'Reservation Deposit', pct: 5, dueTiming: 'On booking' },
              { stage: 'SPA Signing', pct: 25, dueTiming: 'Within 30 days' },
              { stage: 'Construction Milestone', pct: 30, dueTiming: 'During build' },
              { stage: 'Handover & Title Transfer', pct: 40, dueTiming: 'At completion' },
            ]
      );
      setDescription(initialComplex.description);
      setHighlightsInput(
        (initialComplex.highlights || []).join(' · ') ||
          'Vetted Residence · Managed by our island team'
      );
      setAddress(initialComplex.address || '');
      setCoordLat(initialComplex.coordinates?.lat ?? NaN);
      setCoordLng(initialComplex.coordinates?.lng ?? NaN);
      setGooglePlaceId(initialComplex.googlePlaceId);
      setGoogleMapsUri(initialComplex.googleMapsUri);

      const pd = initialComplex.projectDetails;
      setIsGatedCommunity(pd?.isGatedCommunity ?? true);
      setSecurity247(pd?.security247 ?? true);
      setConciergeDesk(pd?.conciergeDesk ?? true);
      setShuttleToggle(pd?.shuttleService ?? Boolean(initialComplex.projectSpecs?.shuttleService));
      setVisitorAccessPolicy(
        pd?.visitorAccessPolicy || 'ID registration at security gate · Day visitors welcome 08:00–22:00'
      );
      setParkingType(pd?.parkingType || initialComplex.projectSpecs?.parkingRatio || 'Covered private & visitor parking');
      setCheckInWindow(pd?.checkInWindow || '15:00 – 22:00');
      setCheckOutTime(pd?.checkOutTime || '11:00');
      setTotalUnitsSpec(initialComplex.projectSpecs?.totalUnits ?? 60);
      setFloorsSpec(initialComplex.projectSpecs?.floors ?? 5);
      setBuildingsSpec(initialComplex.projectSpecs?.buildings ?? 2);
      setPetPolicySpec(initialComplex.projectSpecs?.petPolicy || 'On request');
      setShuttleSpec(initialComplex.projectSpecs?.shuttleService || 'Complimentary beach & mall shuttle');
      setGuestAmenities(
        pd?.guestAmenities?.length
          ? pd.guestAmenities
          : initialComplex.amenities?.length
            ? initialComplex.amenities
            : ['Lagoon Swimming Pool', '24/7 Reception & Concierge']
      );
      setVisitorAmenities(
        pd?.visitorAmenities?.length
          ? pd.visitorAmenities
          : ['Lobby Lounge & Reception', 'Visitor Parking Area']
      );
      setHouseRulesText(
        initialComplex.houseRules?.length
          ? initialComplex.houseRules.join('\n')
          : DEFAULT_HOUSE_RULES.join('\n')
      );
      setDistances(initialComplex.distances ?? []);

      const rc = initialComplex.rateCard;
      const baseRef = rc?.baseNightlyRate ?? rc?.highNightlyRate ?? (initialComplex.minPricePerNight || 180);
      setBaseNightlyRate(baseRef);
      setWeekendNightlyRate(rc?.weekendNightlyRate ?? Math.round(baseRef * 1.15));
      setPeakNightlyRate(rc?.peakNightlyRate ?? Math.round(baseRef * 1.35));
      setHighNightlyRate(rc?.highNightlyRate ?? baseRef);
      setGreenNightlyRate(rc?.greenNightlyRate ?? Math.round(baseRef * 0.78));
      setWeeklyDiscountPct(rc?.weeklyDiscountPct ?? 10);
      setMonthlyDiscountPct(rc?.monthlyDiscountPct ?? 20);
      setQuarterlyDiscountPct(rc?.quarterlyDiscountPct ?? 28);
      setEarlyBirdDiscountPct(rc?.earlyBirdDiscountPct ?? 0);
      setEarlyBirdDaysAhead(rc?.earlyBirdDaysAhead ?? 30);
      setLastMinuteDiscountPct(rc?.lastMinuteDiscountPct ?? 0);
      setLastMinuteWithinDays(rc?.lastMinuteWithinDays ?? 7);
      setCleaningFee(rc?.cleaningFee ?? 50);
      setSecurityDeposit(rc?.securityDeposit ?? 400);
      setIncludedGuests(rc?.includedGuests ?? 2);
      setExtraGuestFeePerNight(rc?.extraGuestFeePerNight ?? 0);
      setUtilityBillingMode(rc?.utilityBillingMode ?? 'included');
      setMinNights(rc?.minNights ?? 2);
      setMaxNights(rc?.maxNights ?? 180);
      setAdvanceNoticeDays(rc?.advanceNoticeDays ?? 1);
      setPrepBufferDays(rc?.prepBufferDays ?? 0);
      setCancellationPolicy(rc?.cancellationPolicy ?? 'moderate');
      setInstantBook(rc?.instantBook ?? true);
      setCalendarOwnership(
        initialComplex.calendarOwnership ||
          (rc?.instantBook === false ? 'partner_external' : 'platform_owned')
      );
      setPartnerConfirmationSlaHours(initialComplex.partnerConfirmationSlaHours ?? 4);
      setCommissionOverridePct(
        typeof initialComplex.commissionOverridePct === 'number'
          ? String(initialComplex.commissionOverridePct)
          : ''
      );
      setFeaturedPriority(initialComplex.featuredPriority ?? 0);
      setGuestMessages(rc?.guestMessages);
      setBahtRates(rc?.bahtRates??[]);
      setBookingPolicies(rc?.bookingPolicies??[]);
      setWindows(rc?.bookingWindows??[]);
      setDateOverrides(rc?.dateOverrides || []);
      setOccupancyRate(initialComplex.occupancyRate ?? 0);

      setGalleryImages(
        initialComplex.galleryImages?.length
          ? initialComplex.galleryImages
          : initialComplex.image ? [initialComplex.image] : []
      );
      setVideoTours(initialComplex.videoTours || []);

      const mapSummaryToDraft = (u: PropertyComplex['unitSummaries'][number]): StudioUnitDraft => ({
        id: u.unitId,
        unitCode: u.unitCode,
        building: u.building,
        floor: u.floor,
        availableFrom: u.availableFrom || 'Available Now',
        furnishing: u.furnishing || 'fully_furnished',
        minLeaseMonths: u.minLeaseMonths ?? 1,
        floorplanImage: u.floorplanImage,
        photos: u.photos || [],
        videoUrl: u.videoUrl || '',
        name: u.name,
        bedrooms: u.bedrooms,
        bathrooms: u.bathrooms ?? Math.max(1, u.bedrooms),
        maxGuests: u.maxGuests ?? Math.max(2, u.bedrooms * 2),
        bedConfiguration: u.bedConfiguration || `${Math.max(1, u.bedrooms)} King`,
        areaSqm: u.areaSqm,
        indoorSqm: u.indoorSqm ?? Math.round(u.areaSqm * 0.8),
        outdoorSqm: u.outdoorSqm ?? Math.round(u.areaSqm * 0.2),
        viewType: u.viewType || 'Resort View',
        checkInMethod: u.checkInMethod || 'smart_lock',
        wifiMbps: u.wifiMbps ?? 500,
        kitchenType: u.kitchenType || 'full_kitchen',
        unitAmenities: u.unitAmenities || ['Fiber 500+ Mbps Wi-Fi', 'Washer / Dryer'],
        safetyFeatures: u.safetyFeatures || ['Smoke Alarm', 'Digital In-Room Safe'],
        unitHouseRules: u.unitHouseRules || [],
        pricePerNight: u.pricePerNight,
        pricePerMonth: u.pricePerMonth,
        salePrice: u.salePrice,
        availableCount: u.availableCount,
      });

      setLoadingUnits(true);
      fetchPropertyUnits(initialComplex.id)
        .then((fetched: PropertyUnit[]) => {
          if (cancelled) return;
          if (appendMode) {
            const rows = fetched.length ? fetched : initialComplex.unitSummaries;
            setUnits([{...createDefaultUnit(rows.length),unitCode:nextStudioCode(rows)}]);
            setExpandedUnitIdx(0);
            setStep('units');
          } else if (fetched.length > 0) {
            setUnits(
              fetched.map((u) => ({
                id: u.id,
                unitCode: u.unitCode,
                building: u.building,
                floor: u.floor,
                availableFrom: u.availableFrom || 'Available Now',
                furnishing: u.furnishing || 'fully_furnished',
                minLeaseMonths: u.minLeaseMonths ?? 1,
                floorplanImage: u.floorplanImage,
                photos: u.photos || [],
                videoUrl: u.videoUrl || '',
                name: u.name,
                bedrooms: u.bedrooms,
                bathrooms: u.bathrooms,
                maxGuests: u.maxGuests ?? Math.max(2, u.bedrooms * 2),
                bedConfiguration: u.bedConfiguration || `${Math.max(1, u.bedrooms)} King`,
                areaSqm: u.areaSqm,
                indoorSqm: u.indoorSqm ?? Math.round(u.areaSqm * 0.8),
                outdoorSqm: u.outdoorSqm ?? Math.round(u.areaSqm * 0.2),
                viewType: u.viewType,
                checkInMethod: u.checkInMethod || 'smart_lock',
                wifiMbps: u.wifiMbps ?? 500,
                kitchenType: u.kitchenType || 'full_kitchen',
                unitAmenities: u.unitAmenities || ['Fiber 500+ Mbps Wi-Fi', 'Washer / Dryer'],
                safetyFeatures: u.safetyFeatures || ['Smoke Alarm', 'Digital In-Room Safe'],
                unitHouseRules: u.unitHouseRules || [],
                pricePerNight: u.pricePerNight,
                pricePerMonth: u.pricePerMonth,
                salePrice: u.salePrice,
                availableCount: u.availableCount,
              }))
            );
          } else if (initialComplex.unitSummaries.length > 0) {
            setUnits(initialComplex.unitSummaries.map(mapSummaryToDraft));
          }
        })
        .catch(() => {
          if (cancelled) return;
          setUnitsFailed(true);
          setFormError(t('Не удалось загрузить список квартир и номеров. Откройте объект заново.', 'Unable to load units. Reopen this listing.'));
        })
        .finally(() => { if (!cancelled) setLoadingUnits(false); });
    } else {
      setListingScope('portfolio_in_project');
      setPropertyCode(generateUniquePropertyCode(destinationId));
      setTitle('');
      setPropertyClass('condo');
      setArea('');
      setOwnershipType('mixed_quota');
      setDeveloperOrBrand('');
      setDeveloperId('');
      setCompletionQuarter('');
      setDealModes(['rent_long']);
      setConstructionStage('structure');
      setEiaStatus('pending');
      setForeignFreeholdQuotaPct(0);
      setDownPaymentPct(0);
      setSinkingFundThbPerSqm(0);
      setCamFeeUsdPerSqmMonth(0);
      setOffPlanUnitsLeft('');
      setShowUnitReady(false);
      setPaymentPlanSteps([]);
      setDescription('');
      setHighlightsInput('');
      setAddress('');
      setCoordLat(NaN);
      setCoordLng(NaN);
      setGooglePlaceId(undefined);
      setGoogleMapsUri(undefined);
      setCheckInWindow('15:00 – 22:00');
      setCheckOutTime('11:00');
      setTotalUnitsSpec(1);
      setFloorsSpec(1);
      setBuildingsSpec(1);
      setPetPolicySpec('On request');
      setHouseRulesText('');
      setDistances([]);
      setUnits([createDefaultUnit(0)]);
      setLegal({ rentalLicense: 'residential_only' });
      setPhases([]);
      setBuildings([]);
      setBaseNightlyRate(0);
      setWeekendNightlyRate(0);
      setPeakNightlyRate(0);
      setHighNightlyRate(0);
      setGreenNightlyRate(0);
      setWeeklyDiscountPct(0);
      setMonthlyDiscountPct(0);
      setQuarterlyDiscountPct(0);
      setEarlyBirdDiscountPct(0);
      setEarlyBirdDaysAhead(30);
      setLastMinuteDiscountPct(0);
      setLastMinuteWithinDays(7);
      setCleaningFee(0);
      setSecurityDeposit(0);
      setIncludedGuests(2);
      setExtraGuestFeePerNight(0);
      setUtilityBillingMode('included');
      setMinNights(2);
      setMaxNights(180);
      setAdvanceNoticeDays(1);
      setPrepBufferDays(0);
      setCancellationPolicy('moderate');
      setInstantBook(false);
      setCalendarOwnership('platform_owned');
      setPartnerConfirmationSlaHours(4);
      setCommissionOverridePct('');
      setFeaturedPriority(0);
      setGuestMessages(undefined);
      setBahtRates([]);
      setBookingPolicies([]);
      setWindows([]);
      setDateOverrides([]);
      setOccupancyRate(0);
      setGalleryImages([]);
      setGuestAmenities([]);
      setVisitorAmenities([]);
      setConciergeDesk(false);
      setSecurity247(false);
      setIsGatedCommunity(false);
      setShuttleToggle(false);
      setShuttleSpec('');
      setParkingType('');
      setVisitorAccessPolicy('');
      setVideoTours([]);
    }
    return () => { cancelled = true; };
  }, [isOpen, initialComplex, destinationId, isAdmin, appendMode]);

  const liveRateCardDraft = useMemo<PropertyRateCard>(
    () => ({
      baseNightlyRate: Math.max(10, Number(baseNightlyRate) || 0),
      weekendNightlyRate: Math.max(0, Number(weekendNightlyRate) || 0),
      peakNightlyRate: Math.max(0, Number(peakNightlyRate) || 0),
      highNightlyRate: Math.max(0, Number(highNightlyRate) || 0),
      greenNightlyRate: Math.max(0, Number(greenNightlyRate) || 0),
      weeklyDiscountPct: Math.min(60, Math.max(0, Number(weeklyDiscountPct) || 0)),
      monthlyDiscountPct: Math.min(70, Math.max(0, Number(monthlyDiscountPct) || 0)),
      quarterlyDiscountPct: Math.min(75, Math.max(0, Number(quarterlyDiscountPct) || 0)),
      earlyBirdDiscountPct: Math.min(50, Math.max(0, Number(earlyBirdDiscountPct) || 0)),
      earlyBirdDaysAhead: Math.max(7, Number(earlyBirdDaysAhead) || 30),
      lastMinuteDiscountPct: Math.min(50, Math.max(0, Number(lastMinuteDiscountPct) || 0)),
      lastMinuteWithinDays: Math.max(1, Number(lastMinuteWithinDays) || 7),
      cleaningFee: Math.max(0, Number(cleaningFee) || 0),
      securityDeposit: Math.max(0, Number(securityDeposit) || 0),
      includedGuests: Math.max(1, Number(includedGuests) || 2),
      extraGuestFeePerNight: Math.max(0, Number(extraGuestFeePerNight) || 0),
      utilityBillingMode,
      minNights: Math.max(1, Number(minNights) || 1),
      maxNights: Math.max(Math.max(1, Number(minNights) || 1), Number(maxNights) || 180),
      advanceNoticeDays: Math.min(30, Math.max(0, Number(advanceNoticeDays) || 0)),
      prepBufferDays: Math.min(3, Math.max(0, Number(prepBufferDays) || 0)),
      cancellationPolicy,
      instantBook,
      ...(guestMessages?{guestMessages}:{}),
      bahtRates,
      bookingPolicies,
      bookingWindows,
      dateOverrides,
    }),
    [
      baseNightlyRate,
      weekendNightlyRate,
      peakNightlyRate,
      highNightlyRate,
      greenNightlyRate,
      weeklyDiscountPct,
      monthlyDiscountPct,
      quarterlyDiscountPct,
      earlyBirdDiscountPct,
      earlyBirdDaysAhead,
      lastMinuteDiscountPct,
      lastMinuteWithinDays,
      cleaningFee,
      securityDeposit,
      includedGuests,
      extraGuestFeePerNight,
      utilityBillingMode,
      minNights,
      maxNights,
      advanceNoticeDays,
      prepBufferDays,
      cancellationPolicy,
      instantBook,
      bahtRates,
      bookingPolicies,
      bookingWindows,
      guestMessages,
      dateOverrides,
    ]
  );

  // Explicit, tab-local snapshots for new listings only. Never reapply a stale edit
  // over a live property, and never persist approval or commission controls.
  const draftKey = !initialComplex && isOpen ? propertyDraftKey(auth.currentUser?.uid, destinationId, isAdmin) : '';
  const [hasDraft, setHasDraft] = useState(false);
  const currentDraft = React.useRef('');
  const [replaceDraft, setReplaceDraft] = useState(false);
  useEffect(() => {
    currentDraft.current = '';
    setReplaceDraft(false);
    try { setHasDraft(!!draftKey && !!sessionStorage.getItem(draftKey)); }
    catch { setHasDraft(false); }
  }, [draftKey]);

  if (!isOpen) return null;

  const fields = {
    listingScope: [listingScope, setListingScope],
    propertyCode: [propertyCode, setPropertyCode],
    title: [title, setTitle],
    propertyClass: [propertyClass, setPropertyClass],
    area: [area, setArea],
    ownershipType: [ownershipType, setOwnershipType],
    developerOrBrand: [developerOrBrand, setDeveloperOrBrand],
    developerId: [developerId, setDeveloperId],
    completionQuarter: [completionQuarter, setCompletionQuarter],
    dealModes: [dealModes, setDealModes],
    constructionStage: [constructionStage, setConstructionStage],
    eiaStatus: [eiaStatus, setEiaStatus],
    foreignFreeholdQuotaPct: [foreignFreeholdQuotaPct, setForeignFreeholdQuotaPct],
    downPaymentPct: [downPaymentPct, setDownPaymentPct],
    sinkingFundThbPerSqm: [sinkingFundThbPerSqm, setSinkingFundThbPerSqm],
    camFeeUsdPerSqmMonth: [camFeeUsdPerSqmMonth, setCamFeeUsdPerSqmMonth],
    offPlanUnitsLeft: [offPlanUnitsLeft, setOffPlanUnitsLeft],
    showUnitReady: [showUnitReady, setShowUnitReady],
    paymentPlanSteps: [paymentPlanSteps, setPaymentPlanSteps],
    description: [description, setDescription],
    highlightsInput: [highlightsInput, setHighlightsInput],
    address: [address, setAddress],
    coordLat: [coordLat, setCoordLat],
    coordLng: [coordLng, setCoordLng],
    googlePlaceId: [googlePlaceId, setGooglePlaceId],
    googleMapsUri: [googleMapsUri, setGoogleMapsUri],
    isGatedCommunity: [isGatedCommunity, setIsGatedCommunity],
    security247: [security247, setSecurity247],
    conciergeDesk: [conciergeDesk, setConciergeDesk],
    shuttleToggle: [shuttleToggle, setShuttleToggle],
    visitorAccessPolicy: [visitorAccessPolicy, setVisitorAccessPolicy],
    parkingType: [parkingType, setParkingType],
    checkInWindow: [checkInWindow, setCheckInWindow],
    checkOutTime: [checkOutTime, setCheckOutTime],
    totalUnitsSpec: [totalUnitsSpec, setTotalUnitsSpec],
    floorsSpec: [floorsSpec, setFloorsSpec],
    buildingsSpec: [buildingsSpec, setBuildingsSpec],
    petPolicySpec: [petPolicySpec, setPetPolicySpec],
    shuttleSpec: [shuttleSpec, setShuttleSpec],
    guestAmenities: [guestAmenities, setGuestAmenities],
    visitorAmenities: [visitorAmenities, setVisitorAmenities],
    customGuestAmenity: [customGuestAmenity, setCustomGuestAmenity],
    customVisitorAmenity: [customVisitorAmenity, setCustomVisitorAmenity],
    houseRulesText: [houseRulesText, setHouseRulesText],
    distances: [distances, setDistances],
    units: [units, setUnits],
    legal: [legal, setLegal],
    phases: [phases, setPhases],
    buildings: [buildings, setBuildings],
    unitPhotoDrafts: [unitPhotoDrafts, setUnitPhotoDrafts],
    baseNightlyRate: [baseNightlyRate, setBaseNightlyRate],
    weekendNightlyRate: [weekendNightlyRate, setWeekendNightlyRate],
    peakNightlyRate: [peakNightlyRate, setPeakNightlyRate],
    highNightlyRate: [highNightlyRate, setHighNightlyRate],
    greenNightlyRate: [greenNightlyRate, setGreenNightlyRate],
    weeklyDiscountPct: [weeklyDiscountPct, setWeeklyDiscountPct],
    monthlyDiscountPct: [monthlyDiscountPct, setMonthlyDiscountPct],
    quarterlyDiscountPct: [quarterlyDiscountPct, setQuarterlyDiscountPct],
    earlyBirdDiscountPct: [earlyBirdDiscountPct, setEarlyBirdDiscountPct],
    earlyBirdDaysAhead: [earlyBirdDaysAhead, setEarlyBirdDaysAhead],
    lastMinuteDiscountPct: [lastMinuteDiscountPct, setLastMinuteDiscountPct],
    lastMinuteWithinDays: [lastMinuteWithinDays, setLastMinuteWithinDays],
    cleaningFee: [cleaningFee, setCleaningFee],
    securityDeposit: [securityDeposit, setSecurityDeposit],
    includedGuests: [includedGuests, setIncludedGuests],
    extraGuestFeePerNight: [extraGuestFeePerNight, setExtraGuestFeePerNight],
    utilityBillingMode: [utilityBillingMode, setUtilityBillingMode],
    minNights: [minNights, setMinNights],
    maxNights: [maxNights, setMaxNights],
    advanceNoticeDays: [advanceNoticeDays, setAdvanceNoticeDays],
    prepBufferDays: [prepBufferDays, setPrepBufferDays],
    cancellationPolicy: [cancellationPolicy, setCancellationPolicy],
    instantBook: [instantBook, setInstantBook],
    calendarOwnership: [calendarOwnership, setCalendarOwnership],
    partnerConfirmationSlaHours: [partnerConfirmationSlaHours, setPartnerConfirmationSlaHours],
    guestMessages: [guestMessages,setGuestMessages],
    bahtRates: [bahtRates,setBahtRates],
    bookingPolicies: [bookingPolicies,setBookingPolicies],
    bookingWindows: [bookingWindows,setWindows],
    dateOverrides: [dateOverrides, setDateOverrides],
    calendarScopeUnitId: [calendarScopeUnitId, setCalendarScopeUnitId],
    occupancyRate: [occupancyRate, setOccupancyRate],
    galleryImages: [galleryImages, setGalleryImages],
    customPhotoUrl: [customPhotoUrl, setCustomPhotoUrl],
    bulkUrlsText: [bulkUrlsText, setBulkUrlsText],
    videoTours: [videoTours, setVideoTours],
  } as const;
  function changeDraft(action: 'save' | 'restore' | 'discard') {
    if (!draftKey || draftKey !== propertyDraftKey(auth.currentUser?.uid, destinationId, isAdmin)) return;
    try {
      setReplaceDraft(false);
      if (action === 'discard') {
        currentDraft.current = '';
        sessionStorage.removeItem(draftKey);
        setHasDraft(false);
      } else if (action === 'save') {
        if (currentDraft.current !== draftKey && sessionStorage.getItem(draftKey) && !replaceDraft) {
          setReplaceDraft(true);
          return;
        }
        sessionStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(
          Object.entries(fields).map(([key, [value]]) => [key, value])
        )));
        currentDraft.current = draftKey;
        setHasDraft(true);
      } else {
        const data = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
        if (!data || !Array.isArray(data.units) || !Array.isArray(data.galleryImages) || typeof data.title !== 'string') throw Error();
        currentDraft.current = draftKey;
        for (const [key, [, set]] of Object.entries(fields)) {
          // Each setter consumes its paired value from this version's snapshot.
          set(data[key] as never);
        }
        setExpandedUnitIdx(0);
        setCalendarScopeUnitId('all');
        setStep('scope_location');
      }
      setFormError(null);
    } catch {
      setFormError(t('Не удалось открыть черновик. Проверьте, разрешено ли браузеру сохранять данные сайта.', 'Draft unavailable. Check browser storage.'));
    }
  }

  const isStandalone = listingScope === 'standalone';
  const isHotelScope = listingScope === 'hotel' || listingScope === 'full_resort';
  // An admin's save stamps the licence as verified, so for them the declared licence is enough.
  const nightlyAllowed = minAllowedStayDays(legal) <= 1;
  // Without a verified hotel licence a stay under 30 days is not allowed: nightly rent becomes monthly.
  const effectiveDealModes: DealMode[] = nightlyAllowed
    ? dealModes
    : dealModes.includes('rent_short')
      ? [...dealModes.filter((m) => m !== 'rent_short'), ...(dealModes.includes('rent_long') ? [] : (['rent_long'] as DealMode[]))]
      : dealModes;
  const supportsNightly = effectiveDealModes.includes('rent_short');
  const supportsMonthly = effectiveDealModes.includes('rent_long');
  const supportsSale = isForSale(effectiveDealModes);

  const isSingleUnitScope = listingScope === 'standalone' || listingScope === 'single_unit_in_project';

  const handleSelectScope = (nextScope: ListingScope) => {
    setListingScope(nextScope);
    if (nextScope === 'standalone') {
      if (propertyClass === 'resort' || propertyClass === 'hotel') {
        setPropertyClass('villa');
      }
      setTotalUnitsSpec(1);
      setBuildingsSpec(1);
      setFloorsSpec(2);
    } else if (nextScope === 'hotel') {
      setPropertyClass('hotel');
      setOwnershipType('hotel_managed');
      setDealModes(prev=>prev.length?prev:['rent_long']);
      // A hotel listing is not proof of a verified licence.
    } else if (nextScope === 'full_resort') {
      if (propertyClass !== 'resort') {
        setPropertyClass('resort');
      }
    } else if (nextScope === 'single_unit_in_project' || nextScope === 'portfolio_in_project') {
      if (propertyClass === 'hotel' || propertyClass === 'resort' || propertyClass === 'land') {
        setPropertyClass('condo');
      }
    }
  };

  const handleImportGooglePlace = (details: ImportedGooglePlaceDetails, applyNameAsTitle: boolean) => {
    if (applyNameAsTitle && details.displayName) {
      setTitle(details.displayName);
    }
    if (details.formattedAddress) setAddress(details.formattedAddress);
    if (details.area) setArea(propertyDistrict(details.area,districtChoices,initialComplex?.area));
    setCoordLat(details.coordinates.lat);
    setCoordLng(details.coordinates.lng);
    if (details.placeId) setGooglePlaceId(details.placeId);
    if (details.googleMapsUri) setGoogleMapsUri(details.googleMapsUri);
    if (details.computedDistances.length > 0) {
      setDistances(details.computedDistances);
    }
  };

  const toggleDealMode = (mode: DealMode) => {
    setDealModes((prev) => {
      if (prev.includes(mode)) {
        return prev.length > 1 ? prev.filter((m) => m !== mode) : prev;
      }
      return [...prev, mode];
    });
  };

  const toggleListItem = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    item: string
  ) => {
    setter(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const updateUnitRow = (index: number, patch: Partial<StudioUnitDraft>) => {
    setUnits((prev) => prev.map((u, idx) => (idx === index ? { ...u, ...patch } : u)));
  };

  const toggleUnitChip = (
    index: number,
    field: 'unitAmenities' | 'safetyFeatures',
    value: string
  ) => {
    setUnits((prev) =>
      prev.map((u, idx) => {
        if (idx !== index) return u;
        const curr = u[field] || [];
        return {
          ...u,
          [field]: curr.includes(value) ? curr.filter((x) => x !== value) : [...curr, value],
        };
      })
    );
  };

  const addUnitRow = () => {
    if (units.length >= 20) return;
    const nextIdx = units.length;
    setUnits((prev) => [...prev, {...createDefaultUnit(nextIdx), unitCode:nextStudioCode(prev)}]);
    setExpandedUnitIdx(nextIdx);
  };

  const duplicateUnitRow = (idx: number) => {
    if (units.length >= 20) return;
    const src = units[idx];
    const nextIdx = units.length;
    setUnits((prev) => [
      ...prev,
      {
        ...src,
        id: undefined,
        unitCode: nextStudioCode(prev, src.unitCode),
        name: `${src.name} (Copy)`,
      },
    ]);
    setExpandedUnitIdx(nextIdx);
  };

  const copySpecsToAllUnits = (sourceIdx: number) => {
    const src = units[sourceIdx];
    if (!src || units.length <= 1) return;
    setUnits((prev) =>
      prev.map((u, i) =>
        i === sourceIdx
          ? u
          : {
              ...u,
              checkInMethod: src.checkInMethod,
              wifiMbps: src.wifiMbps,
              kitchenType: src.kitchenType,
              furnishing: src.furnishing,
              unitAmenities: [...(src.unitAmenities || [])],
              safetyFeatures: [...(src.safetyFeatures || [])],
            }
      )
    );
  };

  const removeUnitRow = (index: number) => {
    if (units.length <= 1) return;
    setBahtRates(prev=>removeCalendarUnit(units,index,prev));
    setBookingPolicies(prev=>removeCalendarUnit(units,index,prev));
    setWindows(prev=>removeCalendarUnit(units,index,prev));
    setDateOverrides(prev => removeCalendarUnit(units, index, prev));
    setCalendarScopeUnitId('all');
    setUnitPhotoDrafts({});
    setUnits((prev) => prev.filter((_, idx) => idx !== index));
    setExpandedUnitIdx(0);
  };

  const addCustomPhoto = () => {
    const trimmed = customPhotoUrl.trim();
    if (!isListingPhoto(trimmed) || (galleryImages.length >= 16 && !galleryImages.includes(trimmed))) {
      setFormError(t('Укажите ссылку на фото, которая начинается с https://. Можно добавить до 16 фото.', 'Use an HTTPS link. Maximum 16 photos.'));
      return;
    }
    setFormError(null);
    setGalleryImages((prev) => [trimmed, ...prev.filter((p) => p !== trimmed)].slice(0, 16));
    setCustomPhotoUrl('');
  };

  const importBulkPhotos = () => {
    const lines = bulkUrlsText
      .split(/[\n,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const merged = [...new Set([...galleryImages, ...lines])];
    if (!lines.length || !lines.every(isListingPhoto) || merged.length > 16) {
      setFormError(t('Проверьте ссылки на фото. Каждая должна начинаться с https://. Можно добавить до 16 фото.', 'Check HTTPS links. Maximum 16 photos.'));
      return;
    }
    setFormError(null);
    setGalleryImages(merged);
    setBulkUrlsText('');
  };

  const setAsCoverPhoto = (idx: number) => {
    if (idx <= 0 || idx >= galleryImages.length) return;
    setGalleryImages((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      return [item, ...next];
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current || saving || loadingUnits || unitsFailed || !structureReady) return;
    if (initialComplex && !onUpdateComplex) {
      setFormError(t('Редактирование недоступно.', 'Editing unavailable.'));
      return;
    }
    setFormError(null);
    if (appendMode && initialComplex && onUpdateComplex) {
      if (units.length!==1 || units[0].availableCount>1 || !units[0].unitCode?.trim() || invalidStudioUnit(units,supportsNightly,supportsMonthly,supportsSale,supportsNightly||supportsMonthly)!==-1) {
        setFormError(t('Заполните номер, название, площадь и цены одного юнита. Количество — 0 или 1.','Fill the code, title, area and prices of one unit. Quantity must be 0 or 1.')); return;
      }
      submitLock.current=true;setSaving(true);
      try {
        await onUpdateComplex({propertyId:initialComplex.id,expectedUpdatedAt:initialComplex.updatedAt??null,patch:{},units,appendUnitsOnly:true});
        setSavedMessage(t('Юнит добавлен в существующий комплекс.','Unit added to the existing complex.'));
        setTimeout(()=>{setSavedMessage(null);onClose();},1350);
      } catch (err) {
        setFormError(err instanceof Error && err.message==='property_edit_conflict'?t('Объект изменился. Откройте его заново.','The project changed. Reopen it.') : err instanceof Error ? err.message : t('Не удалось добавить юнит.','Unable to add unit.'));
      } finally {submitLock.current=false;setSaving(false);}
      return;
    }
    if(isAdmin&&dealModes.includes('buy_new')&&sourceFields.some(k=>sources[k]&&!publicLink(sources[k]))){
      setStep('scope_location')
      setFormError(t('Проверьте ссылки застройщика. Используйте публичные HTTPS-адреса.','Enter public HTTPS links for developer sources.'))
      return
    }
    const location = studioLocation(coordLat, coordLng);
    if (location === null || (!location && initialComplex?.coordinates)) {
      setStep('scope_location');
      setFormError(t('Проверьте обе координаты объекта. Широта от −90 до 90, долгота от −180 до 180.', 'Check both coordinates. Latitude must be between −90 and 90, longitude between −180 and 180.'));
      return;
    }
    if (title.trim().length < 2 || title.trim().length > 160) {
      setStep('scope_location');
      setFormError(
        t(
          'Укажите название проекта или объекта на шаге 1. Длина названия — от 2 до 160 символов.',
          'Please enter a Property / Complex Title (2–160 characters) in Step 1 before publishing.'
        )
      );
      return;
    }
    if (!description.trim()) {
      setStep('scope_location');
      setFormError(
        t(
          'Добавьте краткое описание объекта на шаге 1.',
          'Please enter a short description in Step 1 before publishing.'
        )
      );
      return;
    }
    if (!propertyCode.trim() || propertyCode.trim().length < 3) {
      setStep('scope_location');
      setFormError(
        t(
          'Укажите уникальный код объекта длиной от трёх символов.',
          'Please provide a valid Unique Property ID (at least 3 characters).'
        )
      );
      return;
    }

    if (dealModes.includes('buy_assignment') &&
        (initialComplex?.handoverConfirmed || constructionStage === 'handover_ready') &&
        (!initialComplex?.dealModes.includes('buy_assignment') ||
          (initialComplex.newDevelopmentSpecs?.constructionStage !== 'handover_ready' && constructionStage === 'handover_ready'))) {
      setStep('scope_location');
      setFormError(t('Для сданного объекта выберите вторичную продажу вместо переуступки.',
        'For a completed property, choose resale instead of assignment.'));
      return;
    }
    if (dealModes.includes('rent_short') && !nightlyAllowed) {
      setStep('scope_location');
      setFormError(t('Подтвердите лицензию или снимите выбор посуточной аренды.', 'Verify the licence or deselect nightly rentals.'));
      return;
    }
    if (dealModes.includes('buy_new') && (!completionQuarter.trim() || downPaymentPct<5 || downPaymentPct>100 || !Number.isFinite(downPaymentPct) || (paymentPlanSteps.length>0 && (paymentPlanSteps.some(s=>!s.stage.trim()||!Number.isFinite(s.pct)||s.pct<1)|| Math.abs(paymentPlanSteps.reduce((n,s)=>n+s.pct,0)-100)>0.001)))) {
      setStep('scope_location');
      setFormError(t('Укажите срок сдачи и первый взнос от 5 до 100%. Если заполнен график платежей, укажите все этапы на сумму 100%.','Enter handover and a 5–100% down payment. If you add a payment plan, name each stage and allocate 100%.'));
      return;
    }
    if (!effectiveDealModes.length || effectiveDealModes.length > 4) {
      setStep('scope_location');
      setFormError(t('Можно выбрать до четырёх типов сделок.', 'Select up to four deal types.'));
      return;
    }
    const chosenArea=propertyDistrict(area,districtChoices,initialComplex?.area);
    if (!chosenArea) {
      setStep('scope_location');
      setFormError(t('Выберите район из справочника направления.','Select a district from this destination’s registry.'));
      return;
    }
    const collision=duplicatePropertyIdentity(existingProjects,destinationId,propertyCode,title,chosenArea,listingScope,initialComplex?.id);
    if(collision && (!initialComplex || propertyCode!==initialComplex.propertyCode)) {
      setStep('scope_location');setFormError(t('Похожий объект или код уже есть. Выберите существующий комплекс или другой код.','This project or code already exists. Choose the existing complex or a different code.'));return;
    }
    if(isSingleUnitScope && (units.length!==1||units[0].availableCount>1)){
      setStep('units');setFormError(t('Для одного объекта оставьте один вариант и количество 0 или 1. Для нескольких объектов выберите портфель.','One home requires a single row and quantity 0 or 1. Use a portfolio for multiple homes.'));return;
    }
    if((listingScope==='hotel')!==(propertyClass==='hotel')){
      setStep('scope_location');setFormError(t('Для отеля выберите формат и тип «Отель».','Select Hotel for both scope and property type.'));return;
    }
    if (!units.length || units.length > 20) {
      setStep('units');
      setFormError(t('Здесь можно добавить от 1 до 20 квартир, вилл или категорий номеров. Для большего количества используйте импорт.', 'Use 1–20 units in this editor. Use import for larger projects.'));
      return;
    }
    if (!galleryImages.length || galleryImages.length>16 || galleryImages.some(url=>url.length>350||!isListingPhoto(url))) {
      setStep('media');
      setFormError(t('Добавьте фото объекта. Каждая ссылка должна начинаться с https:// и содержать до 350 символов.', 'Add property photos. Each link must use HTTPS and contain at most 350 characters.'));
      return;
    }
    if(units.some(u=>(u.unitHouseRules?.length??0)>12||u.unitHouseRules?.some(r=>r.length>120))){
      setStep('units');setFormError(t('До 12 правил на вариант, до 120 знаков в каждом.','Use up to 12 rules of 120 characters each.'));return;
    }
    // The listing index still expects USD. Keep the exact THB source on the card.
    const pricedUnits=units.map((u,index)=>{
      const id=u.id||'unit_'+index;
      const native=bahtRates.find(r=>r.unitId===id)??bahtRates.find(r=>!r.unitId);
      return supportsNightly&&validThb(native?.nightly)?{...u,pricePerNight:native.nightly/getThbPerUsd()}:u;
    });
    const badUnit = invalidStudioUnit(pricedUnits, supportsNightly, supportsMonthly, supportsSale, supportsNightly||supportsMonthly);
    if(supportsSale && !pricedUnits.some(u=>u.salePrice>0)){
      setStep('units');
      setFormError(t('Укажите цену продажи хотя бы одного варианта или уберите продажу из типов сделок.','Enter at least one sale price or remove the sale option.'));
      return;
    }
    if (badUnit !== -1) {
      setExpandedUnitIdx(badUnit);
      setStep("units");
      setFormError(t(`Вариант № ${badUnit + 1}. Проверьте название, площадь и номер. Номер не должен повторяться в одном корпусе. Количество должно быть целым, от нуля. Проверьте вместимость, число спален и ванных, цены аренды и продажи.`, `Unit ${badUnit + 1}. Check the name, area, unique code within the building, non-negative integer inventory and check guests, bedrooms, bathrooms and prices.`));
      return;
    }
    const normalizedUnits: StudioUnitDraft[] = pricedUnits.map((u) => ({
      ...u,
      bedrooms: Math.max(0, Number(u.bedrooms) || 0),
      bathrooms: Math.max(1, Number(u.bathrooms) || 1),
      maxGuests: Math.max(1, Number(u.maxGuests) || Math.max(2, (Number(u.bedrooms) || 1) * 2)),
      areaSqm: Number(u.areaSqm),
      pricePerNight: supportsNightly ? Math.max(0, Number(u.pricePerNight) || baseNightlyRate) : 0,
      pricePerMonth: supportsMonthly ? Math.max(0, Number(u.pricePerMonth) || 0) : 0,
      salePrice: supportsSale ? Math.max(0, Number(u.salePrice) || 0) : 0,
      availableCount: Math.max(0, Number(u.availableCount ?? 1)),
    }));

    const nightlyValues = normalizedUnits.map((u) => u.pricePerNight).filter((n) => n > 0);
    const monthlyValues = normalizedUnits.map((u) => u.pricePerMonth).filter((n) => n > 0);
    const saleValues = normalizedUnits.filter(u=>u.availableCount>0).map((u) => u.salePrice).filter((n) => n > 0);

    const minPricePerNight = supportsNightly
      ? nightlyValues.length
        ? Math.min(...nightlyValues)
        : baseNightlyRate
      : 0;
    const minPricePerMonth = supportsMonthly
      ? monthlyValues.length
        ? Math.min(...monthlyValues)
        : 0
      : 0;
    const minSalePrice = supportsSale ? (saleValues.length ? Math.min(...saleValues) : 0) : 0;

    const primaryUnit = normalizedUnits[0];

    const projectDetails: ProjectAccessDetails = {
      isGatedCommunity,
      security247,
      ...(visitorAccessPolicy.trim() ? { visitorAccessPolicy: visitorAccessPolicy.trim() } : {}),
      guestAmenities: guestAmenities.slice(0, 24),
      visitorAmenities: visitorAmenities.slice(0, 16),
      ...(parkingType.trim() ? { parkingType: parkingType.trim() } : {}),
      shuttleService: shuttleToggle,
      conciergeDesk,
      checkInWindow: checkInWindow.trim() || '15:00 – 22:00',
      checkOutTime: checkOutTime.trim() || '11:00',
    };

    const combinedAmenities = Array.from(
      new Set([
        ...guestAmenities,
        ...(primaryUnit?.unitAmenities || []),
      ])
    ).slice(0, 32);

    const highlights = highlightsInput
      .split(/[·\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);

    const houseRules = houseRulesText
      .split('\n')
      .map((r) => r.trim())
      .filter(Boolean)
      .slice(0, 10);

    const newDevelopmentPayload: NewDevelopmentSpecs | undefined = dealModes.includes('buy_new')
      ? {
          constructionStage,
          handoverQuarter: completionQuarter.trim(),
          ...(Object.keys(sources).length?{sources}:{}),
          eiaStatus,
          foreignFreeholdQuotaPct: Math.min(100, Math.max(0, Number(foreignFreeholdQuotaPct) || 0)),
          ...(initialComplex?.newDevelopmentSpecs?.expectedAppreciationPct != null
            ? { expectedAppreciationPct: initialComplex.newDevelopmentSpecs.expectedAppreciationPct } : {}),
          ...(initialComplex?.newDevelopmentSpecs?.rentalGuaranteeText != null
            ? { rentalGuaranteeText: initialComplex.newDevelopmentSpecs.rentalGuaranteeText } : {}),
          sinkingFundThbPerSqm: Math.max(0, Number(sinkingFundThbPerSqm) || 0),
          camFeeUsdPerSqmMonth: Math.max(0, Number(camFeeUsdPerSqmMonth) || 0),
          downPaymentPct: Math.min(100, Math.max(5, Number(downPaymentPct) || 30)),
          totalTowersOrPhases: isStandalone ? 1 : Math.max(1, Number(buildingsSpec) || 1),
          ...(offPlanUnitsLeft!=='' ? {offPlanUnitsLeft: Math.max(0,Number(offPlanUnitsLeft))} : {}),
          showUnitReady,
          ...(developerId ? { developerId } : {}),
          paymentPlanSteps: paymentPlanSteps
            .filter((s) => s.stage.trim())
            .slice(0, 6)
            .map((s) => ({
              stage: s.stage.trim(),
              pct: Math.min(100, Math.max(1, Number(s.pct) || 10)),
              ...(s.dueTiming?.trim() ? { dueTiming: s.dueTiming.trim() } : {}),
            })),
        }
      : undefined;

    const complexPayload: Omit<
      PropertyComplex,
      'id' | 'ownerId' | 'approvalStatus' | 'image' | 'rating'
    > = {
      propertyCode: propertyCode.trim().toUpperCase(),
      listingScope,
      destinationId,
      title: title.trim(),
      propertyClass,
      dealModes: effectiveDealModes,
      legal,
      area: area===initialComplex?.area?area:chosenArea,
      ownershipType,
      ...(developerId ? { developerId } : {}),
      ...(developerOrBrand.trim() ? { developerOrBrand: developerOrBrand.trim() } : {}),
      ...(completionQuarter.trim() ? { completionQuarter: completionQuarter.trim() } : {}),
      ...(newDevelopmentPayload ? { newDevelopmentSpecs: newDevelopmentPayload } : {}),
      minPricePerNight,
      minPricePerMonth,
      minSalePrice,
      // Carry existing legacy fields through an edit, without inventing estimates on creation.
      ...(initialComplex?.projectedYield != null ? { projectedYield: initialComplex.projectedYield } : {}),
      occupancyRate: Math.min(100, Math.max(0, Number(occupancyRate) || 0)),
      adr: Math.max(0, Number(baseNightlyRate || minPricePerNight) || 0),
      bedrooms: primaryUnit?.bedrooms ?? 2,
      bathrooms: primaryUnit?.bathrooms ?? 2,
      maxGuests: primaryUnit?.maxGuests ?? 4,
      areaSqm: primaryUnit?.areaSqm ?? 90,
      rateCard: {...liveRateCardDraft,baseNightlyRate:baseNightlyRate>0?baseNightlyRate:minPricePerNight},
      galleryImages: galleryImages.slice(0, 16),
      highlights,
      houseRules,
      amenities: combinedAmenities,
      unitSummaries: normalizedUnits.map((u, idx) => ({
        unitId: u.id || `unit_${idx}`,
        ...(u.unitCode ? { unitCode: u.unitCode } : {}),
        ...(u.building ? { building: u.building } : {}),
        ...(typeof u.floor === 'number' ? { floor: u.floor } : {}),
        ...(u.availableFrom ? { availableFrom: u.availableFrom } : {}),
        ...(u.furnishing ? { furnishing: u.furnishing } : {}),
        ...(typeof u.minLeaseMonths === 'number' ? { minLeaseMonths: u.minLeaseMonths } : {}),
        ...(u.floorplanImage ? { floorplanImage: u.floorplanImage } : {}),
        ...(u.photos && u.photos.length ? { photos: u.photos.slice(0, 10) } : {}),
        ...(u.videoUrl ? { videoUrl: u.videoUrl } : {}),
        name: u.name,
        bedrooms: u.bedrooms,
        bathrooms: u.bathrooms,
        maxGuests: u.maxGuests,
        ...(u.bedConfiguration ? { bedConfiguration: u.bedConfiguration } : {}),
        areaSqm: u.areaSqm,
        ...(typeof u.indoorSqm === 'number' ? { indoorSqm: u.indoorSqm } : {}),
        ...(typeof u.outdoorSqm === 'number' ? { outdoorSqm: u.outdoorSqm } : {}),
        viewType: u.viewType,
        ...(u.checkInMethod ? { checkInMethod: u.checkInMethod } : {}),
        ...(typeof u.wifiMbps === 'number' ? { wifiMbps: u.wifiMbps } : {}),
        ...(u.kitchenType ? { kitchenType: u.kitchenType } : {}),
        ...(u.unitAmenities?.length ? { unitAmenities: u.unitAmenities.slice(0, 20) } : {}),
        ...(u.unitHouseRules?.length?{unitHouseRules:u.unitHouseRules.slice(0,12)}:{}),
        ...(u.safetyFeatures?.length ? { safetyFeatures: u.safetyFeatures.slice(0, 12) } : {}),
        pricePerNight: u.pricePerNight,
        pricePerMonth: u.pricePerMonth,
        salePrice: u.salePrice,
        availableCount: u.availableCount,
      })),
      ...(location ? { coordinates: location } : {}),
      ...(address.trim() ? { address: address.trim() } : {}),
      ...(googlePlaceId || initialComplex?.googlePlaceId ? { googlePlaceId: googlePlaceId || '' } : {}),
      ...(googleMapsUri || initialComplex?.googleMapsUri ? { googleMapsUri: googleMapsUri || '' } : {}),
      distances: distances
        .filter((d) => d.label.trim())
        .slice(0, 12)
        .map((d) => ({
          ...d,
          label: d.label.trim(),
          distanceKm: Math.max(0, Number(d.distanceKm) || 0),
          driveMinutes: Math.max(0, Number(d.driveMinutes) || 0),
        })),
      videoTours: videoTours.filter((v) => v.url.trim()).slice(0, 8),
      projectSpecs: {
        totalUnits: isStandalone ? 1 : Math.max(1, Number(totalUnitsSpec) || 20),
        floors: Math.max(1, Number(floorsSpec) || 2),
        buildings: isStandalone ? 1 : Math.max(1, Number(buildingsSpec) || 1),
        yearBuilt: completionQuarter.trim(),
        petPolicy: petPolicySpec.trim() || 'On request',
        parkingRatio: parkingType.trim(),
        shuttleService: shuttleToggle ? shuttleSpec.trim() : '',
        securityLevel: security247 ? '24/7' : '',
      },
      projectDetails,
      managedByTeam: initialComplex?.managedByTeam ?? isAdmin,
      calendarOwnership,
      ...(calendarOwnership === 'partner_external'
        ? { partnerConfirmationSlaHours: Math.max(1, Math.min(72, Number(partnerConfirmationSlaHours) || 4)) }
        : {}),
      ...(isAdmin && commissionOverridePct.trim() !== '' && !Number.isNaN(Number(commissionOverridePct))
        ? { commissionOverridePct: Math.max(0, Math.min(50, Number(commissionOverridePct))) }
        : {}),
      ...(isAdmin && featuredPriority > 0
        ? { featuredPriority: Math.min(999, Math.max(0, Math.round(featuredPriority))) }
        : {}),
      otaSync: initialComplex?.otaSync || { airbnb: false, booking: false, expedia: false },
      description: description.trim(),
    };

    submitLock.current = true;
    setSaving(true);
    try {
      if (isEditMode && initialComplex && onUpdateComplex) {
        await onUpdateComplex({
          propertyId: initialComplex.id,
          expectedUpdatedAt: initialComplex.updatedAt ?? null,
          patch: complexPayload,
          units: normalizedUnits,
          structure: { phases, buildings },
        });
        setSavedMessage(
          isAdmin ? t('Изменения сохранены. Проверьте статус публикации в списке объектов.','Changes saved. Check publication status in the listings list.')
            : t('Изменения сохранены. Изменённые данные объекта проходят повторную проверку.','Changes saved. Revised listing details require another review.')
        );
      } else {
        await onCreateComplex({
          complex: complexPayload,
          units: normalizedUnits,
          structure: { phases, buildings },
        });
        setSavedMessage(
          isAdmin
            ? t(
                'Новый объект опубликован в каталоге. Данные календаря обновлены.',
                'New listing published live and synced with the canonical calendar.'
              )
            : t(
                'Администратор получил заявку на публикацию.',
                'Submitted with your unique Property ID for Admin verification.'
              )
        );
      }
      if (draftKey && currentDraft.current === draftKey) changeDraft('discard');
      setTimeout(() => {
        setSavedMessage(null);
        onClose();
      }, 1350);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error && err.message === 'property_edit_conflict'
          ? t('Объект изменился после открытия. Скопируйте свои правки и обновите страницу. Изменения не сохранены.', 'This listing changed while you were editing. Copy your changes and reload the page. Nothing was saved.')
          : err instanceof Error ? err.message : 'Failed to save property listing. Please review inputs.'
      );
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  };

  const allStepsMeta: { id: StudioStep; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'scope_location', label: t('1. Тип объекта и адрес', '1. Scope & Google Maps'), icon: Building2 },
    {
      id: 'project_details',
      label: isStandalone ? t('2. Территория и доступ', '2. Access & Grounds') : t('2. Комплекс и доступ', '2. Complex & Access'),
      icon: Shield,
    },
    { id: 'rules', label: t('3. Правила и корпуса', '3. Rules & Structure'), icon: Scale },
    {
      id: 'units',
      label: isHotelScope
        ? t(`4. Категории номеров (${units.length})`, `4. Room categories (${units.length})`)
        : t(`4. Юниты (${units.length})`, `4. Units (${units.length})`),
      icon: Layers,
    },
    { id: 'rates_calendar', label: t('5. Тарифы и календарь', '5. Rates & Calendar'), icon: DollarSign },
    { id: 'media', label: t(`6. Фото и видео (${galleryImages.length})`, `6. Media (${galleryImages.length})`), icon: ImageIcon },
  ];

  const stepsMeta=appendMode?allStepsMeta.filter(s=>s.id==='units'):allStepsMeta;
  const stepIndex = stepsMeta.findIndex((s) => s.id === step);
  const calendarUnitOptions = units.map((u, idx) => ({
    id: u.id || `unit_${idx}`,
    label: `${u.unitCode ? `${u.unitCode} · ` : ''}${u.name}`,
  }));

  const activeCalendarUnit = units.find((u, idx) => (u.id || `unit_${idx}`) === calendarScopeUnitId);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto"
    >
      <motion.div
        initial={{ scale: 0.97, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.97, y: 12 }}
        role="dialog" aria-modal="true" aria-labelledby="property-studio-title"
        className="listing-studio bg-white border border-line rounded-card max-w-5xl w-full max-h-[92dvh] flex flex-col overflow-hidden my-4 shadow-2xl [&_input]:max-w-full [&_input]:min-w-0 [&_textarea]:max-w-full [&_select]:max-w-full"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-brand block">
              {destinationName} · {t('Недвижимость · Аренда и продажа', 'Real Estate Listing Studio · Rentals & Sales')}
            </span>
            <h3 id="property-studio-title" className="text-lg font-bold text-ink">
              {appendMode ? `${t('Новый юнит в комплексе:', 'New unit in complex:')} ${initialComplex?.title}` : isEditMode
                ? `${t('Редактирование:', 'Edit Listing:')} ${initialComplex?.title}`
                : t('Добавление недвижимости', 'Publish Standalone Home, Project Units, or Full Resort')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t('Закрыть студию объекта', 'Close property studio')}
            className="p-1.5 text-muted hover:text-ink rounded-ctl hover:bg-ink/[0.06] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Jumpable 6-Tab Bar */}
        {!savedMessage && stepIndex >= 0 && <div className="h-1 bg-wash shrink-0" role="progressbar"
          aria-label={t('Шаг заполнения','Listing step')} aria-valuemin={1} aria-valuenow={stepIndex+1} aria-valuemax={stepsMeta.length}>
          <div className="h-full bg-brand" style={{width:((stepIndex+1)/stepsMeta.length*100)+'%'}} />
        </div>}
        {!savedMessage && (
          <div className="px-4 sm:px-6 py-2 bg-mist border-b border-line flex shrink-0 overflow-x-auto whitespace-nowrap gap-2">
            {stepsMeta.map((item) => {
              const Icon = item.icon;
              const active = step === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "step" : undefined} aria-pressed={active} onClick={() => setStep(item.id)}
                  className={`min-h-11 px-3 py-1.5 rounded-ctl text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-brand text-white font-semibold'
                      : 'text-muted hover:text-ink bg-white border border-line'
                  }`}
                >
                  <Icon aria-hidden className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {savedMessage ? (
          <div className="p-12 text-center space-y-3">
            <CheckCircle className="w-11 h-11 text-confirmed mx-auto" />
            <h4 className="text-subhead text-ink">
              {t('Объект сохранён', 'Listing Saved')}
            </h4>
            <p className="text-sm text-muted max-w-md mx-auto">{savedMessage}</p>
          </div>
        ) : (
          <form onSubmit={handleSave} noValidate className="p-6 space-y-5 text-xs min-h-0 overflow-y-auto overscroll-contain">
            {draftKey && <div className="flex flex-wrap gap-3 items-center text-brand">
              {replaceDraft && <span role="alert" className="w-full text-ink">{t('Заменить сохранённый черновик другого объекта?', 'Replace the saved draft for another property?')}</span>}
              <button type="button" disabled={saving} className="underline py-2" onClick={() => changeDraft('save')}>
                {replaceDraft ? t('Сохранить','Save') : t('Сохранить черновик в этой вкладке', 'Save draft in this tab')}
              </button>
              {replaceDraft && <button type="button" className="underline py-2" onClick={()=>setReplaceDraft(false)}>{t('Отмена','Cancel')}</button>}
              {hasDraft && <>
                <button type="button" disabled={saving} className="underline py-2" onClick={() => changeDraft('restore')}>{t('Восстановить черновик', 'Restore draft')}</button>
                <button type="button" disabled={saving} className="underline py-2" onClick={() => changeDraft('discard')}>{t('Удалить черновик', 'Delete draft')}</button>
              </>}
            </div>}
            {/* Role & Unique ID Strip */}
            <div
              className={`rounded-card px-4 py-2.5 border flex flex-wrap items-center justify-between gap-2 ${
                isAdmin
                  ? 'bg-confirmed/10 border-confirmed/30 text-confirmed'
                  : 'bg-brand/10 border-brand/30 text-ink'
              }`}
            >
              <span>
                {isAdmin
                  ? t(
                      'Вы вошли как администратор. После публикации объект сразу появится в каталоге.',
                      'Admin Publisher: Unified Rentals & Sales model — publishes live to the public catalog immediately.'
                    )
                  : t(
                      'После сохранения объект получит номер и пройдёт проверку перед публикацией.',
                      'Partner Listing Application: Submitted with your unique Property ID for Admin review.'
                    )}
              </span>
              <span className="font-mono font-bold text-brand">ID: {propertyCode}</span>
            </div>

            {formError && (
              <div role="alert" ref={node => { if (node) node.scrollIntoView({block: "nearest"}); }} className="p-3 rounded-card bg-danger/10 border border-danger/35 text-danger font-medium">
                {formError}
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 1: LISTING SCOPE & GOOGLE MAPS COMPLEX SYNC                   */}
            {/* ================================================================= */}
            {appendMode&&<p className="rounded-ctl bg-mist p-3">{t('Добавляется только один новый юнит. Существующие юниты, тарифы и данные комплекса не изменяются.','Only one new unit is added. Existing units, rates and project details are unchanged.')}</p>}
            {step === 'scope_location' && !appendMode && (
              <div className="space-y-5">
                {isAdmin && !isEditMode && onChooseExisting && <fieldset className="rounded-card border border-line bg-mist p-3 space-y-2"><legend>{t('Добавить юнит в существующий комплекс','Add a unit to an existing complex')}</legend>
                  <select aria-label={t('Существующий комплекс','Existing complex')} className="w-full border rounded-ctl min-h-11 p-2" value={parentChoice} onChange={e=>setParentChoice(e.target.value)}>
                    <option value="">{t('Выберите комплекс','Choose a complex')}</option>
                    {availableParents.map(p=><option key={p.id} value={p.id}>{p.title} · {displayPropertyDistrict(p.area,t)} · {getPropertyDisplayCode(p)}</option>)}
                  </select>
                  {!availableParents.length&&<p>{t('В этом направлении нет опубликованных комплексов для добавления юнитов.','No published complexes in this destination are eligible for adding units.')}</p>}
                  <button type="button" disabled={!parentChoice} className="min-h-11 px-4 rounded-ctl bg-brand text-white disabled:opacity-40" onClick={()=>{const project=availableParents.find(p=>p.id===parentChoice);if(project){setAppendParentId(project.id);onChooseExisting(project)}}}>{t('Добавить юнит в выбранный комплекс','Add unit to selected complex')}</button>
                  <p>{t('Или заполните форму ниже для нового объекта. При выборе комплекса незаполненные данные новой формы не переносятся.','Or complete the form below for a new project. Choosing a complex does not carry over this new-project form.')}</p>
                </fieldset>}
                {isAdmin && !isEditMode && <RentalIntake t={t} apply={d=>{if(d.title)setTitle(d.title);if(d.area)setArea(d.area);if(d.description)setDescription(d.description)}}/>}
                {/* 4 Listing Scope Cards */}
                <div className="space-y-2">
                  <label className="text-ink font-semibold block">
                    {t('Что вы хотите разместить?', 'What are you listing?')}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {[
                      {
                        id: 'standalone' as ListingScope,
                        icon: Home,
                        title: t('Вилла или квартира', 'Villa or Apartment'),
                        desc: t('Отдельное жильё вне комплекса', 'One independent property outside a complex'),
                      },
                      {
                        id: 'single_unit_in_project' as ListingScope,
                        icon: Key,
                        title: t('Один объект в комплексе', '1 Unit in a Project'),
                        desc: t('Квартира или вилла в жилом комплексе', 'Single condo or villa inside a complex'),
                      },
                      {
                        id: 'portfolio_in_project' as ListingScope,
                        icon: Layers,
                        title: t('Несколько объектов', 'Portfolio in 1 Project'),
                        desc: t('Квартиры или виллы в одном комплексе', 'Manage multiple units in one complex'),
                      },
                      {
                        id: 'full_resort' as ListingScope,
                        icon: Building2,
                        title: t('Жилой или курортный комплекс', 'Complex / Resort'),
                        desc: t('Корпуса, виллы, квартиры и категории номеров', 'Buildings, villas, apartments and room categories'),
                      },
                      {
                        id: 'hotel' as ListingScope,
                        icon: Hotel,
                        title: t('Отель', 'Hotel'),
                        desc: t('Категории номеров, их количество и цены', 'Room categories with counts and rates'),
                      },
                    ].map((sc) => {
                      const Icon = sc.icon;
                      const active = listingScope === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => handleSelectScope(sc.id)}
                          className={`p-3 rounded-ctl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-brand bg-brand/12 text-ink'
                              : 'border-line bg-mist text-muted hover:border-ink/25'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <Icon className={`w-4 h-4 ${active ? 'text-brand' : 'text-muted'}`} />
                            {active && <Check className="w-3.5 h-3.5 text-brand" />}
                          </div>
                          <div className="font-semibold text-xs text-ink">{sc.title}</div>
                          <div className="text-xs text-muted mt-0.5 leading-snug">{sc.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* GOOGLE MAPS SYNC WIDGET */}
                <GoogleMapsLocationPicker
                  destinationId={destinationId}
                  coordinates={{ lat: coordLat, lng: coordLng }}
                  address={address}
                  area={area}
                  googlePlaceId={googlePlaceId}
                  googleMapsUri={googleMapsUri}
                  onChangeCoordinates={(c) => {
                    setGooglePlaceId('');
                    setGoogleMapsUri('');
                    setCoordLat(c.lat);
                    setCoordLng(c.lng);
                  }}
                  onChangeAddress={setAddress}
                  onImportPlace={handleImportGooglePlace}
                  onAutoFillDistances={setDistances}
                />

                {/* Core Identity Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-5">
                    <label className="text-muted block mb-1.5">
                      {isStandalone
                        ? t('Название виллы или дома *', 'Property Title *')
                        : t('Название комплекса или проекта *', 'Complex / Project Title *')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={
                        isStandalone
                          ? 'e.g. Villa Ananda Private Pool Layan'
                          : 'e.g. Laguna Lakelands Residence Phuket'
                      }
                      aria-label={t("Название объекта", "Property title")}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink focus:border-brand"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="text-muted block mb-1.5">
                      {t('Уникальный код объекта *', 'Unique Property ID *')}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        required
                        maxLength={32}
                        aria-label={t("Код объекта", "Property code")}
                        value={propertyCode}
                        onChange={(e) => setPropertyCode(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2.5 bg-mist border border-line rounded-ctl font-mono text-brand focus:border-brand"
                      />
                      {!isEditMode && (
                        <button
                          type="button"
                          onClick={() => setPropertyCode(generateUniquePropertyCode(destinationId))}
                          className="px-2.5 py-2 bg-wash hover:bg-sand text-ink rounded-ctl whitespace-nowrap cursor-pointer"
                        >
                          {t('Новый', 'New ID')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="text-muted block mb-1.5">
                      {t('Тип недвижимости', 'Property Class')}
                    </label>
                    <select
                      value={propertyClass}
                      aria-label={t('Тип недвижимости','Property Class')}
                      onChange={(e) => {
                        const type=e.target.value as PropertyClass;
                        if(type==='hotel' && listingScope!=='hotel') handleSelectScope('hotel');
                        else if(type==='resort' && listingScope!=='full_resort') handleSelectScope('full_resort');
                        else {
                          if(listingScope==='hotel' && type!=='hotel') setListingScope('full_resort');
                          setPropertyClass(type);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink"
                    >
                      {taxonomies?.propertyClasses?.length ? ['hotel','condo','villa','resort'].filter(id=>!taxonomies.propertyClasses.some(c=>c.id===id)).map(id=><option key={id} value={id}>{({hotel:t('Отель','Hotel'),villa:t('Вилла','Villa'),condo:t('Квартира','Condo'),resort:t('Курорт','Resort')} as Record<string,string>)[id]}</option>):null}
                      {taxonomies?.propertyClasses && taxonomies.propertyClasses.length > 0 ? (
                        taxonomies.propertyClasses.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {lang === 'ru' ? cls.labelRu : cls.labelEn}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="villa">{t('Вилла', 'Private Villa')}</option>
                          <option value="condo">{t('Кондоминиум', 'Condominium')}</option>
                          <option value="resort">{t('Курортный комплекс', 'Resort Complex')}</option>
                          <option value="hotel">{t('Отель или бутик-отель', 'Boutique / Luxury Hotel')}</option>
                          <option value="serviced_apartment">{t('Сервисные апартаменты', 'Serviced Residence')}</option>
                          <option value="townhouse">{t('Таунхаус', 'Townhouse')}</option>
                          <option value="land">{t('Земельный участок', 'Land Plot')}</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-muted block mb-1.5">{t('Район *', 'Neighborhood *')}</label>
                    <select aria-label={t('Район','District')} required value={propertyDistrict(area,districtChoices,initialComplex?.area)} onChange={e=>setArea(e.target.value)} className="w-full px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink">
                      <option value="">{t('Выберите район','Choose district')}</option>
                      {districtChoices.map(d=><option value={d} key={d}>{displayPropertyDistrict(d,t)}</option>)}
                      {initialComplex?.area && !districtChoices.some(d=>propertyDistrict(initialComplex.area,[d]))&&<option value={initialComplex.area}>{initialComplex.area} · {t('сохранённое значение','existing value')}</option>}
                    </select>
                    {!districtChoices.length&&<p>{t('Добавьте районы в настройках направления.','Add districts in destination settings.')}</p>}
                  </div>
                  <div>
                    <label className="text-muted block mb-1.5">
                      {t('Форма владения', 'Ownership Title')}
                    </label>
                    <select
                      value={ownershipType}
                      onChange={(e) => setOwnershipType(e.target.value as OwnershipType)}
                      className="w-full px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink"
                    >
                      <option value="freehold">{t('Собственность иностранца (Freehold)', 'Foreign Freehold')}</option>
                      <option value="leasehold">{t('Зарегистрированная аренда (Leasehold)', 'Registered Leasehold')}</option>
                      <option value="mixed_quota">{t('Собственность и долгосрочная аренда', 'Freehold + Leasehold Quota')}</option>
                      <option value="hotel_managed">{t('Под управлением отеля', 'Hotel-Managed Pool')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-muted block mb-1.5">
                      {t('Застройщик или управляющая компания', 'Developer / Brand')}
                    </label>
                    <select
                      value={developerId}
                      onChange={(e) => {
                        const d = developerList.find((x) => x.id === e.target.value);
                        setDeveloperId(e.target.value);
                        if (d) setDeveloperOrBrand(d.name);
                      }}
                      className="w-full px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink"
                    >
                      <option value="">{t('Выберите из списка', '— pick from the list —')}</option>
                      {developerList.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                      {developerId && !developerList.some((d) => d.id === developerId) && (
                        <option value={developerId}>{developerId}</option>
                      )}
                    </select>
                    <input
                      type="text"
                      placeholder={t('Название в карточке, если отличается', 'Brand on the card (if different)')}
                      value={developerOrBrand}
                      onChange={(e) => setDeveloperOrBrand(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink"
                    />
                    <span className="mt-1 block text-xs text-muted">
                      {t('Если компании нет в списке, добавьте её в разделе «Застройщики» в панели управления.', 'Not listed? Add it in Admin → Developers.')}
                    </span>
                  </div>
                </div>

                {/* Deal Modes */}
                <div className="bg-mist border border-line p-4 rounded-card space-y-2.5">
                  <span className="text-ink font-semibold block">
                    {t('Выберите все доступные типы сделок', 'Listing Modes (Select all available)')}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { id: 'rent_short' as DealMode, label: t('Посуточная аренда', 'Nightly / Short Stay') },
                      { id: 'rent_long' as DealMode, label: t('Долгосрочная аренда', 'Monthly / Long Lease') },
                      { id: 'buy_new' as DealMode, label: t('Продажа (Новостройка)', 'For Sale (New Build)') },
                      { id: 'buy_resale' as DealMode, label: t('Продажа (Вторичка)', 'For Sale (Resale)') },
                      { id: 'buy_assignment' as DealMode, label: t('Переуступка прав', 'Assignment (off-plan resale)') },
                    ].map((mode) => {
                      const active = dealModes.includes(mode.id);
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => toggleDealMode(mode.id)}
                          className={`px-3 py-2.5 rounded-ctl border text-left font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-brand bg-brand/15 text-ink'
                              : 'border-line text-muted hover:border-ink/20'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                  {dealModes.includes('buy_assignment') && <p className="text-sm text-muted">
                    {t('Переуступка — передача прав по договору до сдачи объекта. Для готового жилья выберите вторичную продажу. Если в проекте несколько типов продажи, укажите тип для каждой квартиры в настройках витрины.',
                      'Assignment transfers contract rights before handover. For a completed home, choose resale. If the project has several sale channels, assign each unit a channel in the directory settings.')}
                  </p>}
                  {!nightlyAllowed && dealModes.includes('rent_short') && (
                    <p role="status">{t('До проверки лицензии доступна только долгосрочная аренда. Укажите цену за месяц на шаге 4.', 'Until the licence is verified, only monthly rentals are allowed. Enter a monthly price in step 4.')}</p>
                  )}
                  {dealModes.includes('buy_new') && (
                    <div className="pt-3 mt-2 border-t border-line space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-brand font-semibold">
                          {t(
                            'Условия покупки в новостройке',
                            'New Development & Off-Plan Specification'
                          )}
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showUnitReady}
                            onChange={(e) => setShowUnitReady(e.target.checked)}
                            className="accent-brand"
                          />
                          <span>{t('Демонстрационная квартира открыта для просмотра', 'Show Unit Ready for Tour')}</span>
                        </label>
                      </div>

                      {isAdmin&&<SourceEditor projectId={initialComplex?.id||'new'} data={sources} change={setSources} describe={setDescription}/>}
                      {isAdmin&&<DeveloperInventoryReview key={initialComplex?.id||"new"} units={units} modes={dealModes} change={setUnits} blocked={unitsFailed||loadingUnits||saving||isSingleUnitScope}/>}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="text-muted block mb-1">
                            {t('Срок сдачи', 'Handover Quarter')}
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Q4 2026"
                            value={completionQuarter}
                            onChange={(e) => setCompletionQuarter(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                          />
                        </div>
                        <div>
                          <label className="text-muted block mb-1">
                            {t('Этап строительства', 'Construction Stage')}
                          </label>
                          <select
                            value={constructionStage}
                            onChange={(e) =>
                              setConstructionStage(e.target.value as ConstructionStage)
                            }
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                          >
                            <option value="presale">{t('Предварительные продажи', 'Pre-Sale Launch')}</option>
                            <option value="foundation">{t('Котлован и фундамент', 'Foundation Works')}</option>
                            <option value="structure">{t('Возведение каркаса', 'Superstructure')}</option>
                            <option value="finishing">{t('Отделка и прокладка коммуникаций', 'MEP & Finishing')}</option>
                            <option value="handover_ready">{t('Готов к сдаче', 'Handover Ready')}</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-muted block mb-1">
                            {t('Разрешения и экологическая оценка', 'EIA / Permit Status')}
                          </label>
                          <select
                            value={eiaStatus}
                            onChange={(e) => setEiaStatus(e.target.value as EiaApprovalStatus)}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                          >
                            <option value="approved">{t('Согласовано (EIA или PBG)', 'EIA Approved')}</option>
                            <option value="pending">{t('На согласовании', 'EIA Pending')}</option>
                            <option value="exempt">{t('Не требуется (менее 80 квартир)', 'Exempt (Low-Rise)')}</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-muted block mb-1">
                            {t('Квота на покупку в собственность (Freehold), %', 'Foreign Freehold Quota %')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={foreignFreeholdQuotaPct}
                            onChange={(e) => setForeignFreeholdQuotaPct(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="text-muted block mb-1">
                            {t('Первоначальный взнос, %', 'Down Payment (%)')}
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={100}
                            value={downPaymentPct}
                            onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                          />
                        </div>
                        <div>
                          <label className="text-muted block mb-1">
                            {t('Взнос в резервный фонд, ฿/м²', 'Sinking Fund (THB/m²)')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={sinkingFundThbPerSqm}
                            onChange={(e) => setSinkingFundThbPerSqm(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                          />
                        </div>
                        <div>
                          <label className="text-muted block mb-1">
                            {t('Обслуживание общих зон, $/м² в месяц', 'CAM Fee ($/m²/mo)')}
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            value={camFeeUsdPerSqmMonth}
                            onChange={(e) => setCamFeeUsdPerSqmMonth(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                          />
                        </div>
                        <div>
                          <label className="text-muted block mb-1">
                            {t('Объектов в продаже', 'Units Left')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={offPlanUnitsLeft}
                            onChange={(e) => setOffPlanUnitsLeft(e.target.value === '' ? '' : Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                          />
                        </div>
                      </div>


                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-muted font-medium">
                            {t('График платежей по рассрочке', 'Construction Payment Milestones')}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPaymentPlanSteps((prev) =>
                                prev.length >= 6
                                  ? prev
                                  : [...prev, { stage: '', pct: 0, dueTiming: '' }]
                              )
                            }
                            className="px-2 py-1 rounded bg-wash text-brand text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> {t('Этап', 'Add step')}
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {paymentPlanSteps.map((stepRow, sIdx) => (
                            <div key={sIdx} className="grid grid-cols-12 gap-2 items-center">
                              <input
                                type="text"
                                value={stepRow.stage}
                                onChange={(e) =>
                                  setPaymentPlanSteps((prev) =>
                                    prev.map((row, idx) =>
                                      idx === sIdx ? { ...row, stage: e.target.value } : row
                                    )
                                  )
                                }
                                placeholder={t('Название этапа', 'Stage title')}
                                className="col-span-5 px-2.5 py-1.5 bg-white border border-ink/[0.1] rounded text-ink"
                              />
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={stepRow.pct}
                                onChange={(e) =>
                                  setPaymentPlanSteps((prev) =>
                                    prev.map((row, idx) =>
                                      idx === sIdx ? { ...row, pct: Number(e.target.value) } : row
                                    )
                                  )
                                }
                                className="col-span-2 px-2 py-1.5 bg-white border border-ink/[0.1] rounded font-mono text-brand"
                              />
                              <input
                                type="text"
                                value={stepRow.dueTiming || ''}
                                onChange={(e) =>
                                  setPaymentPlanSteps((prev) =>
                                    prev.map((row, idx) =>
                                      idx === sIdx ? { ...row, dueTiming: e.target.value } : row
                                    )
                                  )
                                }
                                placeholder={t('Срок оплаты', 'Due timing')}
                                className="col-span-4 px-2.5 py-1.5 bg-white border border-ink/[0.1] rounded text-ink"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setPaymentPlanSteps((prev) =>
                                    prev.length > 1 ? prev.filter((_, idx) => idx !== sIdx) : prev
                                  )
                                }
                                className="col-span-1 text-muted hover:text-danger flex justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-muted block mb-1.5">
                    {t('Преимущества объекта (разделяйте знаком «·»)', 'Guest Highlights (separated by ·)')}
                  </label>
                  <input
                    type="text"
                    value={highlightsInput}
                    onChange={(e) => setHighlightsInput(e.target.value)}
                    className="w-full px-3.5 py-2 bg-mist border border-line rounded-ctl text-ink"
                  />
                </div>

                <div>
                  <label className="text-muted block mb-1.5">
                    {t('Описание объекта *', 'Editorial Description *')}
                  </label>
                  <textarea
                    required
                    rows={3}
                    aria-label={t("Описание объекта", "Property description")}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t(
                      'Расскажите о доме, удобствах, районе и о том, что находится рядом.',
                      'Describe architecture, complex facilities, neighborhood walkability, and team service...'
                    )}
                    className="w-full px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink"
                  />
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 2: PROJECT / COMPLEX DETAILS, GUEST VS VISITOR ACCESS         */}
            {/* ================================================================= */}
            {step === 'project_details' && (
              <div className="space-y-5">
                {/* Security, Gated Territory & Access Policy */}
                <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-4">
                  <div>
                    <span className="text-ink font-semibold block">
                      {isStandalone
                        ? t('Безопасность и правила доступа', 'Property Territory, Security & Access')
                        : t('Территория комплекса, охрана и доступ гостей', 'Project Territory, Gated Access & Visitor Policy')}
                    </span>
                    <span className="text-xs text-muted">
                      {t(
                        'Эти сведения появятся в карточке всего комплекса. Данные отдельных квартир и вилл заполните на шаге 4.',
                        'Displayed at the project/complex level separately from individual unit details.'
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      {
                        label: t('Закрытая территория', 'Gated Community'),
                        val: isGatedCommunity,
                        set: setIsGatedCommunity,
                      },
                      {
                        label: t('Круглосуточная охрана и видеонаблюдение', '24/7 Security & CCTV'),
                        val: security247,
                        set: setSecurity247,
                      },
                      {
                        label: t('Стойка регистрации или консьерж', 'Concierge / Reception'),
                        val: conciergeDesk,
                        set: setConciergeDesk,
                      },
                      {
                        label: t('Трансфер до пляжа или торгового центра', 'Beach / Mall Shuttle'),
                        val: shuttleToggle,
                        set: setShuttleToggle,
                      },
                    ].map((tog) => (
                      <button
                        key={tog.label}
                        type="button"
                        onClick={() => tog.set(!tog.val)}
                        className={`px-3 py-2.5 rounded-ctl border text-left font-medium transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          tog.val
                            ? 'border-confirmed/50 bg-confirmed/12 text-confirmed'
                            : 'border-line bg-white text-muted'
                        }`}
                      >
                        <span className="leading-snug">{tog.label}</span>
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            tog.val ? 'bg-confirmed text-white' : 'bg-ink/10'
                          }`}
                        >
                          {tog.val && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-6">
                      <label className="text-muted block mb-1">
                        {t('Правила для посетителей', 'Visitor Access Policy')}
                      </label>
                      <input
                        type="text"
                        value={visitorAccessPolicy}
                        onChange={(e) => setVisitorAccessPolicy(e.target.value)}
                        placeholder={t('На въезде нужен документ. Гости могут оставаться до 22:00.', 'ID registration at gate · Day visitors welcome until 22:00')}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-muted block mb-1">{t('Время заезда', 'Check-in Window')}</label>
                      <input
                        type="text"
                        value={checkInWindow}
                        onChange={(e) => setCheckInWindow(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-muted block mb-1">{t('Время выезда', 'Check-out Time')}</label>
                      <input
                        type="text"
                        value={checkOutTime}
                        onChange={(e) => setCheckOutTime(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {!isStandalone && (
                      <>
                        <div>
                          <label className="text-muted block mb-1">{t('Всего квартир', 'Total Units')}</label>
                          <input
                            type="number"
                            min={1}
                            value={totalUnitsSpec}
                            onChange={(e) => setTotalUnitsSpec(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                          />
                        </div>
                        <div>
                          <label className="text-muted block mb-1">{t('Корпусов', 'Buildings')}</label>
                          <input
                            type="number"
                            min={1}
                            value={buildingsSpec}
                            onChange={(e) => setBuildingsSpec(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                          />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="text-muted block mb-1">{t('Этажей', 'Floors')}</label>
                      <input
                        type="number"
                        min={1}
                        value={floorsSpec}
                        onChange={(e) => setFloorsSpec(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div className={isStandalone ? 'col-span-2' : ''}>
                      <label className="text-muted block mb-1">{t('Парковка', 'Parking')}</label>
                      <input
                        type="text"
                        value={parkingType}
                        onChange={(e) => setParkingType(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                      />
                    </div>
                    <div className={isStandalone ? 'col-span-2' : ''}>
                      <label className="text-muted block mb-1">{t('Проживание с питомцами', 'Pet Policy')}</label>
                      <input
                        type="text"
                        value={petPolicySpec}
                        onChange={(e) => setPetPolicySpec(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                      />
                    </div>
                  </div>
                  {shuttleToggle && (
                    <div>
                      <label className="text-muted block mb-1">{t('Маршрут и расписание трансфера', 'Shuttle Schedule & Route')}</label>
                      <input
                        type="text"
                        value={shuttleSpec}
                        onChange={(e) => setShuttleSpec(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                      />
                    </div>
                  )}
                </div>

                {/* Guest / Resident Project Amenities */}
                <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-ink font-semibold">
                      {t('Удобства для жильцов', 'Complex Amenities Available to Guests / Residents')}
                    </span>
                    <span className="text-xs font-mono text-brand">{guestAmenities.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Array.from(
                      new Set([
                        ...GUEST_PROJECT_AMENITIES,
                        ...(taxonomies?.projectAmenities || []),
                        ...guestAmenities,
                      ])
                    ).map((item) => {
                      const active = guestAmenities.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleListItem(guestAmenities, setGuestAmenities, item)}
                          className={`px-2.5 py-1.5 rounded-ctl border text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-brand bg-brand/15 text-ink font-medium'
                              : 'border-line bg-white text-muted hover:border-ink/25'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customGuestAmenity}
                      onChange={(e) => setCustomGuestAmenity(e.target.value)}
                      placeholder={t('Укажите другое удобство', 'Add custom complex amenity...')}
                      className="flex-1 px-3 py-1.5 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const v = customGuestAmenity.trim();
                        if (v && !guestAmenities.includes(v)) {
                          setGuestAmenities((prev) => [...prev, v]);
                        }
                        setCustomGuestAmenity('');
                      }}
                      className="px-3 py-1.5 bg-wash hover:bg-sand text-brand font-semibold rounded-ctl cursor-pointer"
                    >
                      + {t('Добавить', 'Add')}
                    </button>
                  </div>
                </div>

                {/* Visitor-Accessible Amenities */}
                <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-ink font-semibold block">
                        {t('Что доступно посетителям', 'Amenities Accessible to Day Visitors')}
                      </span>
                      <span className="text-xs text-muted">
                        {t(
                          'Например, ресторан, холл или парковка для гостей жильцов и приглашённых специалистов.',
                          'Facilities open to invited visitors (lobby, on-site restaurant, visitor parking, day-pass spaces).'
                        )}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-info">{visitorAmenities.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Array.from(new Set([...VISITOR_PROJECT_AMENITIES, ...visitorAmenities])).map((item) => {
                      const active = visitorAmenities.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleListItem(visitorAmenities, setVisitorAmenities, item)}
                          className={`px-2.5 py-1.5 rounded-ctl border text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-info/50 bg-info/15 text-info font-medium'
                              : 'border-line bg-white text-muted hover:border-ink/25'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customVisitorAmenity}
                      onChange={(e) => setCustomVisitorAmenity(e.target.value)}
                      placeholder={t('Укажите другое место для посетителей', 'Add custom visitor facility...')}
                      className="flex-1 px-3 py-1.5 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const v = customVisitorAmenity.trim();
                        if (v && !visitorAmenities.includes(v)) {
                          setVisitorAmenities((prev) => [...prev, v]);
                        }
                        setCustomVisitorAmenity('');
                      }}
                      className="px-3 py-1.5 bg-wash hover:bg-sand text-info font-semibold rounded-ctl cursor-pointer"
                    >
                      + {t('Добавить', 'Add')}
                    </button>
                  </div>
                </div>

                {/* Nearby Distances + House Rules */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-mist border border-line p-4 rounded-card space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-ink font-semibold">
                        {t('Расстояния до ближайших мест', 'Nearby Distances')}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDistances((prev) =>
                            prev.length >= 12
                              ? prev
                              : [
                                  ...prev,
                                  { label: 'New Landmark', category: 'shopping', distanceKm: 2.0, driveMinutes: 5 },
                                ]
                          )
                        }
                        className="px-2 py-1 rounded bg-wash text-brand text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> {t('Место', 'Add')}
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {distances.map((dist, dIdx) => (
                        <div key={dIdx} className="grid grid-cols-12 gap-1.5 items-center">
                          <input
                            type="text"
                            value={dist.label}
                            onChange={(e) =>
                              setDistances((prev) =>
                                prev.map((d, i) => (i === dIdx ? { ...d, label: e.target.value } : d))
                              )
                            }
                            className="col-span-5 px-2 py-1.5 bg-white border border-ink/[0.1] rounded text-ink"
                          />
                          <select
                            value={dist.category}
                            onChange={(e) =>
                              setDistances((prev) =>
                                prev.map((d, i) =>
                                  i === dIdx ? { ...d, category: e.target.value as DistanceCategory } : d
                                )
                              )
                            }
                            className="col-span-3 px-1.5 py-1.5 bg-white border border-ink/[0.1] rounded text-ink"
                          >
                            <option value="beach">{t('Пляж', 'Beach')}</option>
                            <option value="airport">{t('Аэропорт', 'Airport')}</option>
                            <option value="school">{t('Школа', 'School')}</option>
                            <option value="shopping">{t('Магазины', 'Shopping')}</option>
                            <option value="hospital">{t('Больница', 'Hospital')}</option>
                            <option value="dining">{t('Рестораны', 'Dining')}</option>
                          </select>
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            value={dist.distanceKm}
                            onChange={(e) =>
                              setDistances((prev) =>
                                prev.map((d, i) =>
                                  i === dIdx ? { ...d, distanceKm: Number(e.target.value) } : d
                                )
                              )
                            }
                            title={t('км', 'km')}
                            className="col-span-2 px-1.5 py-1.5 bg-white border border-ink/[0.1] rounded font-mono text-ink"
                          />
                          <input
                            type="number"
                            min={0}
                            value={dist.driveMinutes}
                            onChange={(e) =>
                              setDistances((prev) =>
                                prev.map((d, i) =>
                                  i === dIdx ? { ...d, driveMinutes: Number(e.target.value) } : d
                                )
                              )
                            }
                            title={t('мин', 'min')}
                            className="col-span-1 px-1 py-1.5 bg-white border border-ink/[0.1] rounded font-mono text-ink"
                          />
                          <button
                            type="button"
                            onClick={() => setDistances((prev) => prev.filter((_, i) => i !== dIdx))}
                            className="col-span-1 text-danger hover:text-danger flex justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-mist border border-line p-4 rounded-card space-y-2">
                    <span className="text-ink font-semibold block">
                      {t('Правила проживания (каждое с новой строки)', 'House Rules (one per line)')}
                    </span>
                    <textarea
                      rows={6}
                      value={houseRulesText}
                      onChange={(e) => setHouseRulesText(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 3: UNITS & UNIT-LEVEL DETAILS (AIRBNB PARITY)                 */}
            {/* ================================================================= */}
            {step === 'rules' && (
              <ProjectRulesStep
                isAdmin={isAdmin}
                propertyClass={propertyClass}
                listingScope={listingScope}
                legal={legal}
                legalLocked={isEditMode && !isAdmin}
                onLegal={setLegal}
                phases={phases}
                onPhases={setPhases}
                buildings={buildings}
                onBuildings={setBuildings}
              />
            )}

            {step === 'units' && (
              <div className="space-y-4">
                {!isAdmin && !isSingleUnitScope && units.length >= 20 && (
                  <aside className="rounded-card bg-mist p-3 text-sm text-body" role="status">
                    {t('Здесь можно добавить до 20 юнитов. Для импорта большего портфеля свяжитесь с командой myUNO.',
                      'This editor accepts up to 20 units. Contact the myUNO team to arrange a larger portfolio import.')}
                    <a className="inline-flex min-h-11 items-center px-2 text-brand underline" href={buildWhatsAppUrl('myUNO · '+t('Импорт объектов','Property import'))} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                  </aside>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-ink font-semibold block">
                      {isSingleUnitScope
                        ? t('Характеристики жилья', 'Property details')
                        : t('Квартиры, виллы и категории номеров', 'Portfolio Units & Room Categories')}
                    </span>
                    <span className="text-xs text-muted">
                      {loadingUnits
                        ? t('Загружаем варианты размещения…', 'Loading saved units...')
                        : t(
                            'Укажите спальные места, способ заселения, скорость интернета, тип кухни и удобства. Добавьте фотографии для каждого варианта.',
                            'Bed layout, check-in method, Wi-Fi speed, kitchen, unit amenities, safety & per-unit media.'
                          )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {units.length > 1 && (
                      <button
                        type="button"
                        onClick={() => copySpecsToAllUnits(expandedUnitIdx)}
                        className="px-3 py-1.5 rounded-ctl bg-wash hover:bg-sand text-body text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-brand" />
                        <span>{t('Скопировать удобства во все варианты', 'Copy Specs to All Units')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={addUnitRow}
                      disabled={appendMode || isSingleUnitScope || units.length >= 20}
                      className="px-3 py-1.5 rounded-ctl bg-brand hover:bg-brand-hover disabled:opacity-40 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isHotelScope?t('Добавить категорию номеров','Add room category'):t('Добавить юнит','Add unit')}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {units.map((unit, idx) => {
                    const isExpanded = expandedUnitIdx === idx;
                    return (
                      <div
                        key={unit.id || `draft_${idx}`}
                        className={`rounded-card border transition-colors ${
                          isExpanded
                            ? 'bg-mist border-brand/50'
                            : 'bg-mist/70 border-line'
                        }`}
                      >
                        {/* Unit Accordion Header */}
                        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedUnitIdx(isExpanded ? -1 : idx)}
                            className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-brand shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-muted shrink-0" />
                            )}
                            <span className="font-mono text-xs px-2 py-0.5 rounded bg-white border border-ink/[0.1] text-brand">
                              {unit.unitCode || `U-${idx + 1}`}
                            </span>
                            <span className="font-semibold text-ink truncate">{unit.name}</span>
                            <span className="text-xs text-muted hidden sm:inline">
                              · {unit.bedrooms}BR / {unit.bathrooms}BA · {unit.maxGuests || 2} {t('гост.', 'guests')} ·{' '}
                              {unit.areaSqm} m² · ${unit.pricePerNight}/nt
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={appendMode}
                              onClick={() => duplicateUnitRow(idx)}
                              title={t('Создать копию', 'Duplicate unit')}
                              className="p-1.5 rounded bg-white hover:bg-wash text-muted hover:text-ink cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {units.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeUnitRow(idx)}
                                title={t('Удалить вариант', 'Remove unit')}
                                className="p-1.5 rounded bg-white hover:bg-danger/20 text-danger cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Unit Expanded Editor */}
                        {isExpanded && (
                          <div className="px-4 pb-4 pt-2 border-t border-ink/[0.06] space-y-4">
                            {/* Row 1: Identity & Placement */}
                            <label className="block text-sm">{t('Правила этого жилья или категории номеров · по одному на строку','Unit or room category rules · one per line')}
                                <textarea rows={3} className="mt-1 p-3 rounded-ctl border w-full bg-white" value={(unit.unitHouseRules??[]).join('\n')} onChange={e=>updateUnitRow(idx,{unitHouseRules:e.target.value.split('\n')})}/>
                              </label>
                              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
                              <div className="col-span-2 sm:col-span-4">
                                <label className="text-muted block mb-1">{t('Название варианта', 'Unit / Room Title')}</label>
                                <input
                                  type="text"
                                  aria-label={t('Название юнита', 'Unit title')}
                                  value={unit.name}
                                  onChange={(e) => updateUnitRow(idx, { name: e.target.value })}
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="text-muted block mb-1">{isHotelScope?t('Код категории','Category code'):t('Номер квартиры или виллы', 'Unit Code')}</label>
                                <input
                                  type="text"
                                  aria-label={isHotelScope?t('Код категории','Category code'):t('Номер квартиры или виллы', 'Unit Code')}
                                  maxLength={32}
                                  value={unit.unitCode || ''}
                                  onChange={(e) => updateUnitRow(idx, { unitCode: e.target.value.toUpperCase() })}
                                  placeholder="B-304"
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-brand"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="text-muted block mb-1">{t('Корпус или зона', 'Building')}</label>
                                {buildings.length > 0 ? (
                                  <select
                                    value={unit.building || ''}
                                    onChange={(e) => updateUnitRow(idx, { building: e.target.value || undefined })}
                                    className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                  >
                                    <option value="">{t('Не выбран', 'Not set')}</option>
                                    {buildings.map((b) => (
                                      <option key={b.id} value={b.name}>{b.name}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={unit.building || ''}
                                    onChange={(e) => updateUnitRow(idx, { building: e.target.value })}
                                    placeholder={t('Корпус A', 'Bldg A')}
                                    className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                  />
                                )}
                              </div>
                              <div className="sm:col-span-1">
                                <label className="text-muted block mb-1">{t('Этаж', 'Floor')}</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={unit.floor ?? 1}
                                  onChange={(e) => updateUnitRow(idx, { floor: Number(e.target.value) })}
                                  className="w-full px-2 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="text-muted block mb-1">{t('Вид из окна', 'View')}</label>
                                <input
                                  type="text"
                                  value={unit.viewType}
                                  onChange={(e) => updateUnitRow(idx, { viewType: e.target.value })}
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                />
                              </div>
                              <div className="sm:col-span-1">
                                <label className="text-muted block mb-1">{isHotelScope?t('Номеров этой категории','Rooms in category'):t('Количество', 'Qty')}</label>
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={t("Количество", "Quantity")}
                                  max={appendMode||isSingleUnitScope?1:5000}
                                  value={unit.availableCount}
                                  onChange={(e) => updateUnitRow(idx, { availableCount: Number(e.target.value) })}
                                  className="w-full px-2 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                            </div>

                            {/* Row 2: Airbnb Space, Sleeping & Area */}
                            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
                              <div className="sm:col-span-1">
                                <label className="text-muted block mb-1">{t('Спальни', 'Beds')}</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={unit.bedrooms}
                                  onChange={(e) => updateUnitRow(idx, { bedrooms: Number(e.target.value) })}
                                  className="w-full px-2 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                              <div className="sm:col-span-1">
                                <label className="text-muted block mb-1">{t('Ванные комнаты', 'Baths')}</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={unit.bathrooms}
                                  onChange={(e) => updateUnitRow(idx, { bathrooms: Number(e.target.value) })}
                                  className="w-full px-2 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="text-muted block mb-1">{t('Максимум гостей', 'Max Guests')}</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={unit.maxGuests ?? 2}
                                  onChange={(e) => updateUnitRow(idx, { maxGuests: Number(e.target.value) })}
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                              <div className="col-span-2 sm:col-span-4">
                                <label className="text-muted block mb-1">
                                  {t('Спальные места', 'Bed Configuration')}
                                </label>
                                <input
                                  type="text"
                                  value={unit.bedConfiguration || ''}
                                  onChange={(e) => updateUnitRow(idx, { bedConfiguration: e.target.value })}
                                  placeholder={t('Двуспальная кровать, две односпальные и диван-кровать', '1 King, 2 Singles, 1 Sofa Bed')}
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="text-muted block mb-1">{t('Общая площадь, м²', 'Total m²')}</label>
                                <input
                                  type="number"
                                  min={15}
                                  aria-label={t('Площадь юнита', 'Unit area')}
                                  value={unit.areaSqm}
                                  onChange={(e) => updateUnitRow(idx, { areaSqm: Number(e.target.value) })}
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                              <div className="sm:col-span-1">
                                <label className="text-muted block mb-1">{t('Внутри, м²', 'In m²')}</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={unit.indoorSqm ?? Math.round(unit.areaSqm * 0.8)}
                                  onChange={(e) => updateUnitRow(idx, { indoorSqm: Number(e.target.value) })}
                                  className="w-full px-1.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                              <div className="sm:col-span-1">
                                <label className="text-muted block mb-1">{t('Снаружи, м²', 'Out m²')}</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={unit.outdoorSqm ?? Math.round(unit.areaSqm * 0.2)}
                                  onChange={(e) => updateUnitRow(idx, { outdoorSqm: Number(e.target.value) })}
                                  className="w-full px-1.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                            </div>

                            {/* Row 3: Check-in, Wi-Fi, Kitchen, Furnishing */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              <div>
                                <label className="text-muted block mb-1">{t('Способ заселения', 'Check-in Method')}</label>
                                <select
                                  value={unit.checkInMethod || 'smart_lock'}
                                  onChange={(e) =>
                                    updateUnitRow(idx, { checkInMethod: e.target.value as UnitCheckInMethod })
                                  }
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                >
                                  <option value="smart_lock">{t('Электронный замок', 'Smart Lock (Self Check-in)')}</option>
                                  <option value="keybox">{t('Сейф для ключей', 'Keybox / Lockbox')}</option>
                                  <option value="reception">{t('Круглосуточная стойка регистрации', '24/7 Reception Desk')}</option>
                                  <option value="host_greet">{t('Встреча с представителем', 'Personal Host Greeting')}</option>
                                </select>
                              </div>
                              <div>
                                <label className="text-muted block mb-1">{t('Скорость Wi-Fi, Мбит/с', 'Wi-Fi Speed (Mbps)')}</label>
                                <input
                                  type="number"
                                  min={10}
                                  value={unit.wifiMbps ?? 500}
                                  onChange={(e) => updateUnitRow(idx, { wifiMbps: Number(e.target.value) })}
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                                />
                              </div>
                              <div>
                                <label className="text-muted block mb-1">{t('Кухня', 'Kitchen Type')}</label>
                                <select
                                  value={unit.kitchenType || 'full_kitchen'}
                                  onChange={(e) =>
                                    updateUnitRow(idx, { kitchenType: e.target.value as UnitKitchenType })
                                  }
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                >
                                  <option value="full_kitchen">{t('Полноценная кухня', 'Full Kitchen')}</option>
                                  <option value="chef_kitchen">{t('Просторная кухня с островом', 'Chef Kitchen')}</option>
                                  <option value="kitchenette">{t('Мини-кухня', 'Kitchenette')}</option>
                                  <option value="none">{t('Без кухни (отельный номер)', 'None (Hotel Suite)')}</option>
                                </select>
                              </div>
                              <div>
                                <label className="text-muted block mb-1">{t('Меблировка', 'Furnishing')}</label>
                                <select
                                  value={unit.furnishing || 'fully_furnished'}
                                  onChange={(e) =>
                                    updateUnitRow(idx, {
                                      furnishing: e.target.value as StudioUnitDraft['furnishing'],
                                    })
                                  }
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                >
                                  <option value="fully_furnished">{t('С мебелью', 'Fully Furnished')}</option>
                                  <option value="designer_package">{t('Дизайнерская мебель', 'Designer Package')}</option>
                                  <option value="unfurnished">{t('Без мебели', 'Unfurnished')}</option>
                                </select>
                              </div>
                            </div>

                            {/* Row 4: Per-Unit Pricing */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-ctl bg-white border border-ink/[0.06]">
                              <div>
                                <label className="text-muted block mb-1">
                                  {t('Базовая цена за ночь, USD', 'Base Nightly (USD)')}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  disabled={!dealModes.includes('rent_short') || !nightlyAllowed}
                                  title={nightlyAllowed ? undefined : t('Нужна подтверждённая лицензия отеля', 'Needs a verified hotel licence')}
                                  value={unit.pricePerNight}
                                  onChange={(e) => updateUnitRow(idx, { pricePerNight: Number(e.target.value) })}
                                  className="w-full px-2.5 py-1.5 bg-mist border border-ink/[0.1] rounded font-mono text-brand disabled:opacity-40"
                                />
                              </div>
                              <div>
                                <label className="text-muted block mb-1">
                                  {t('Аренда в месяц, USD', 'Monthly Lease (USD)')}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  disabled={!supportsMonthly}
                                  aria-label={t('Аренда в месяц', 'Monthly lease')}
                                  value={unit.pricePerMonth}
                                  onChange={(e) => updateUnitRow(idx, { pricePerMonth: Number(e.target.value) })}
                                  className="w-full px-2.5 py-1.5 bg-mist border border-ink/[0.1] rounded font-mono text-ink disabled:opacity-40"
                                />
                              </div>
                              <div>
                                <label className="text-muted block mb-1">
                                  {t('Цена продажи, USD', 'Sale Price (USD)')}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={t('Цена продажи, USD','Sale price, USD')}
                                  max={500000000}
                                  disabled={!supportsSale}
                                  value={unit.salePrice || ''}
                                  onChange={(e) => updateUnitRow(idx, { salePrice: Number(e.target.value) })}
                                  className="w-full px-2.5 py-1.5 bg-mist border border-ink/[0.1] rounded font-mono text-confirmed disabled:opacity-40"
                                />
                                {supportsSale && (supportsNightly||supportsMonthly) && <p className="text-sm mt-2">{unit.salePrice>0?t('Аренда и продажа. Очистите цену для аренды без продажи.','Rent and sale. Clear this price for rent only.'):t('Только аренда. Укажите цену для продажи этого варианта.','Rent only. Add a price to offer this unit for sale.')}</p>}
                              </div>
                            </div>

                            {/* Row 5: Unit-Specific Amenities & Safety */}
                            <div className="space-y-2">
                              <span className="text-xs font-medium text-muted block">
                                {t('Удобства в этом варианте размещения', 'Private Unit Amenities')}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {Array.from(
                                  new Set([
                                    ...UNIT_AMENITY_OPTIONS,
                                    ...(taxonomies?.unitAmenities || []),
                                    ...(unit.unitAmenities || []),
                                  ])
                                ).map((am) => {
                                  const active = (unit.unitAmenities || []).includes(am);
                                  return (
                                    <button
                                      key={am}
                                      type="button"
                                      onClick={() => toggleUnitChip(idx, 'unitAmenities', am)}
                                      className={`px-2 py-1 rounded-ctl border text-xs cursor-pointer ${
                                        active
                                          ? 'border-brand bg-brand/15 text-ink'
                                          : 'border-line bg-white text-muted'
                                      }`}
                                    >
                                      {am}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <span className="text-xs font-medium text-muted block">
                                {t('Безопасность в помещении', 'Unit Safety Features')}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {UNIT_SAFETY_OPTIONS.map((sf) => {
                                  const active = (unit.safetyFeatures || []).includes(sf);
                                  return (
                                    <button
                                      key={sf}
                                      type="button"
                                      onClick={() => toggleUnitChip(idx, 'safetyFeatures', sf)}
                                      className={`px-2 py-1 rounded-ctl border text-xs cursor-pointer ${
                                        active
                                          ? 'border-confirmed/60 bg-confirmed/15 text-confirmed-50'
                                          : 'border-line bg-white text-muted'
                                      }`}
                                    >
                                      {sf}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Row 6: Per-Unit Media (Floorplan, Video, Photos) */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-ink/[0.06]">
                              <div>
                                <label className="text-muted block mb-1">{t('Планировка', 'Unit Floorplan')}</label>
                                <select
                                  value={unit.floorplanImage || ''}
                                  onChange={(e) => updateUnitRow(idx, { floorplanImage: e.target.value })}
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                >
                                  <option value="">{t('Без планировки', 'None')}</option>
                                  {FLOORPLAN_PRESETS.map((fp) => (
                                    <option key={fp.id} value={fp.id}>
                                      {fp.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="text-muted block mb-1">
                                  {t('Ссылка на видеообзор', 'Unit Video Tour URL')}
                                </label>
                                <input
                                  type="url"
                                  value={unit.videoUrl || ''}
                                  onChange={(e) => updateUnitRow(idx, { videoUrl: e.target.value })}
                                  placeholder="https://youtube.com/..."
                                  className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                />
                              </div>
                              <div>
                                <label className="text-muted block mb-1">
                                  {t('Ссылка на фото', 'Add Unit Photo URL')} ({unit.photos?.length || 0})
                                </label>
                                <div className="flex gap-1.5">
                                  <input
                                    type="url"
                                    value={unitPhotoDrafts[idx] || ''}
                                    onChange={(e) =>
                                      setUnitPhotoDrafts((prev) => ({ ...prev, [idx]: e.target.value }))
                                    }
                                    placeholder="https://..."
                                    className="flex-1 px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const url = (unitPhotoDrafts[idx] || '').trim();
                                      if (!url.startsWith('http://') && !url.startsWith('https://')) return;
                                      updateUnitRow(idx, {
                                        photos: [...(unit.photos || []), url].slice(0, 10),
                                      });
                                      setUnitPhotoDrafts((prev) => ({ ...prev, [idx]: '' }));
                                    }}
                                    className="px-2.5 py-1.5 bg-wash text-brand rounded-ctl font-semibold cursor-pointer"
                                  >
                                    +
                                  </button>
                                </div>
                                <div className="mt-1.5">
                                  <PhotoUploadButton
                                    compact
                                    scope={`${initialComplex?.id || 'new_listing'}_unit${idx}`}
                                    remaining={10 - (unit.photos?.length || 0)}
                                    onUploaded={(url) =>
                                      setUnits((prev) =>
                                        prev.map((u, i) => (i === idx ? { ...u, photos: [...(u.photos || []), url].slice(0, 10) } : u))
                                      )
                                    }
                                  />
                                </div>
                              </div>
                            </div>

                            {unit.photos && unit.photos.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {unit.photos.map((pUrl, pIdx) => (
                                  <div
                                    key={`${pUrl}_${pIdx}`}
                                    className="relative w-16 h-12 rounded-ctl overflow-hidden border border-ink/[0.15]"
                                  >
                                    <img
                                      src={resolveListingImage(pUrl)}
                                      alt={t('Вариант', 'Unit')}
                                      className="w-full h-full object-cover"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateUnitRow(idx, {
                                          photos: (unit.photos || []).filter((_, i) => i !== pIdx),
                                        })
                                      }
                                      className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/75 text-danger cursor-pointer"
                                    >
                                      <X className="w-2.5 h-2.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 4: AIRBNB-PARITY RATES, DISCOUNTS & CANONICAL CALENDAR        */}
            {/* ================================================================= */}
            {step === 'rates_calendar' && (
              <div className="space-y-5">
                {(supportsNightly||supportsMonthly)&&<>
                  <StayPolicyEditor units={units} rows={bookingPolicies} change={setBookingPolicies}/>
                  <GuestMessageSettingsEditor value={guestMessages} onChange={setGuestMessages}/>
                </>}
                {(supportsNightly||supportsMonthly)&&<ArrivalEditor units={units} rows={bookingWindows} change={setWindows}/>}
                {(supportsNightly || supportsMonthly) && <HostRatePreview
                  units={units} bookings={bookings} propertyId={initialComplex?.id}
                  card={liveRateCardDraft} nightly={supportsNightly} monthly={supportsMonthly}
                  minimum={nightlyAllowed?1:minAllowedStayDays(legal)} onChange={setDateOverrides}
                />}
                {supportsMonthly && !supportsNightly && <p className="text-xs text-muted">
                  {t('Для помесячной аренды укажите цену на шаге 4. Сезонные цены за ночь и скидки на них не применяются.', 'Set monthly rent under Units. Nightly seasonal rates and discounts do not apply to monthly leases.')}
                </p>}
                {/* Base, Weekend & Seasonal Rates */}
                <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-3">
                  <span className="text-ink font-semibold block">
                    {t('Цена за ночь в будни, выходные и по сезонам, USD', 'Base, Weekend & Seasonal Nightly Rates (USD)')}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div>
                      <label className="text-muted block mb-1">{t('Базовая цена за ночь', 'Base Nightly')}</label>
                      <input
                        type="number"
                        min={10}
                        value={baseNightlyRate}
                        onChange={(e) => setBaseNightlyRate(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-brand/40 rounded-ctl font-mono text-brand"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Выходные (пятница и суббота)', 'Weekend (Fri–Sat)')}</label>
                      <input
                        type="number"
                        min={0}
                        value={weekendNightlyRate}
                        onChange={(e) => setWeekendNightlyRate(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Пиковый сезон (декабрь–февраль)', 'Peak (Dec–Feb)')}</label>
                      <input
                        type="number"
                        min={0}
                        value={peakNightlyRate}
                        onChange={(e) => setPeakNightlyRate(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Высокий сезон (март, апрель и ноябрь)', 'High (Mar–Apr, Nov)')}</label>
                      <input
                        type="number"
                        min={0}
                        value={highNightlyRate}
                        onChange={(e) => setHighNightlyRate(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Низкий сезон (май–октябрь)', 'Green (May–Oct)')}</label>
                      <input
                        type="number"
                        min={0}
                        value={greenNightlyRate}
                        onChange={(e) => setGreenNightlyRate(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                  </div>
                </div>

                {/* Airbnb Length-of-Stay & Promotional Discounts */}
                <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-3">
                  <span className="text-ink font-semibold block">
                    {t('Скидки за длительность проживания и срок бронирования', 'Discounts by stay length and booking date')}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
                    <div>
                      <label className="text-muted block mb-1">{t('От 7 ночей, %', 'Weekly 7+n %')}</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={weeklyDiscountPct}
                        onChange={(e) => setWeeklyDiscountPct(Number(e.target.value))}
                        className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('От 28 ночей, %', 'Monthly 28+n %')}</label>
                      <input
                        type="number"
                        min={0}
                        max={70}
                        value={monthlyDiscountPct}
                        onChange={(e) => setMonthlyDiscountPct(Number(e.target.value))}
                        className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('От 90 ночей, %', 'Quarterly 90+n %')}</label>
                      <input
                        type="number"
                        min={0}
                        max={75}
                        value={quarterlyDiscountPct}
                        onChange={(e) => setQuarterlyDiscountPct(Number(e.target.value))}
                        className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Раннее бронирование, %', 'Early-Bird %')}</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={earlyBirdDiscountPct}
                        onChange={(e) => setEarlyBirdDiscountPct(Number(e.target.value))}
                        className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-confirmed"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Минимум дней до заезда', 'Days Ahead')}</label>
                      <input
                        type="number"
                        min={7}
                        value={earlyBirdDaysAhead}
                        onChange={(e) => setEarlyBirdDaysAhead(Number(e.target.value))}
                        className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Бронирование перед заездом, %', 'Last-Min %')}</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={lastMinuteDiscountPct}
                        onChange={(e) => setLastMinuteDiscountPct(Number(e.target.value))}
                        className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-info"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Максимум дней до заезда', 'Within Days')}</label>
                      <input
                        type="number"
                        min={1}
                        value={lastMinuteWithinDays}
                        onChange={(e) => setLastMinuteWithinDays(Number(e.target.value))}
                        className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                  </div>
                </div>

                {/* Fees, Extra Guests, Utilities & Availability Rules */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-3">
                    <span className="text-ink font-semibold block">
                      {t('Доплаты, сборы и коммунальные услуги', 'Fees, Extra Guests & Utilities')}
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-muted block mb-1">{t('Уборка, USD', 'Cleaning Fee (USD)')}</label>
                        <input
                          type="number"
                          min={0}
                          value={cleaningFee}
                          onChange={(e) => setCleaningFee(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-muted block mb-1">{t('Страховой депозит, USD', 'Security Deposit (USD)')}</label>
                        <input
                          type="number"
                          min={0}
                          value={securityDeposit}
                          onChange={(e) => setSecurityDeposit(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-muted block mb-1">{t('Сколько гостей включено в цену', 'Included Guests')}</label>
                        <input
                          type="number"
                          min={1}
                          value={includedGuests}
                          onChange={(e) => setIncludedGuests(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-muted block mb-1">
                          {t('За дополнительного гостя в сутки, USD', 'Extra Guest / nt (USD)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={extraGuestFeePerNight}
                          onChange={(e) => setExtraGuestFeePerNight(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-muted block mb-1">{t('Коммунальные услуги', 'Utility Billing Mode')}</label>
                        <select
                          value={utilityBillingMode}
                          onChange={(e) =>
                            setUtilityBillingMode(
                              e.target.value as 'included' | 'metered_electricity' | 'metered_all'
                            )
                          }
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                        >
                          <option value="included">{t('Включены в стоимость', 'All Utilities Included')}</option>
                          <option value="metered_electricity">
                            {t('Электричество по счётчику', 'Metered Electricity (Standard Phuket)')}
                          </option>
                          <option value="metered_all">
                            {t('Электричество и вода по счётчикам', 'Metered Electricity & Water')}
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-3">
                    <span className="text-ink font-semibold block">
                      {t('Правила бронирования и отмены', 'Booking Rules & Cancellation')}
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-muted block mb-1">{t('Минимум ночей', 'Min Nights')}</label>
                        <input
                          type="number"
                          min={1}
                          value={minNights}
                          onChange={(e) => setMinNights(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-muted block mb-1">{t('Максимум ночей', 'Max Nights')}</label>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={maxNights}
                          onChange={(e) => setMaxNights(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-muted block mb-1">
                          {t('Минимум дней до заезда для брони', 'Advance Notice (days)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={advanceNoticeDays}
                          onChange={(e) => setAdvanceNoticeDays(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-muted block mb-1">
                          {t('Дней на уборку между заездами', 'Prep Buffer (days)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={3}
                          value={prepBufferDays}
                          onChange={(e) => setPrepBufferDays(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-muted block mb-1">{t('Условия отмены', 'Cancellation')}</label>
                        <select
                          value={cancellationPolicy}
                          onChange={(e) =>
                            setCancellationPolicy(
                              e.target.value as 'flexible' | 'moderate' | 'strict' | 'non_refundable'
                            )
                          }
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                        >
                          <option value="flexible">{t('Гибкие (24 ч)', 'Flexible (24h)')}</option>
                          <option value="moderate">{t('Умеренные (5 дней)', 'Moderate (5 days)')}</option>
                          <option value="strict">{t('Строгие (14 дней)', 'Strict (14 days)')}</option>
                          <option value="non_refundable">{t('Невозвратный тариф', 'Non-Refundable')}</option>
                        </select>
                      </div>
                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={() => {
                            const next = !instantBook;
                            setInstantBook(next);
                            setCalendarOwnership(next ? 'platform_owned' : 'partner_external');
                          }}
                          className={`w-full px-3 py-2 rounded-ctl border font-semibold cursor-pointer ${
                            instantBook
                              ? 'border-confirmed/50 bg-confirmed/15 text-confirmed'
                              : 'border-ink/[0.1] bg-white text-muted'
                          }`}
                        >
                          {instantBook
                            ? t('Мгновенное бронирование включено', 'Instant Book: ON')
                            : t('По запросу', 'Request to Book')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hybrid Calendar Ownership, Commission Override & Featured Pin */}
                <div className="bg-mist border border-brand/25 p-4 rounded-card space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-brand">
                      {t(
                        'Управление календарём, комиссия и продвижение',
                        'Calendar Ownership, Commission Override & Merchandising'
                      )}
                    </span>
                    <span className="text-xs text-muted">
                      {t('Сверьте способ оплаты и получателя в настройках платежей.', 'Payments always go through the platform')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-muted block mb-1">
                        {t('Кто ведёт календарь', 'Calendar Ownership Mode')}
                      </label>
                      <select
                        value={calendarOwnership}
                        onChange={(e) => {
                          const mode = e.target.value as CalendarOwnership;
                          setCalendarOwnership(mode);
                          setInstantBook(mode === 'platform_owned');
                        }}
                        className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                      >
                        <option value="platform_owned">
                          {t(
                            'Платформа с мгновенным бронированием',
                            'Platform-Owned Calendar (Instant Book)'
                          )}
                        </option>
                        <option value="partner_external">
                          {t(
                            'Партнёр подтверждает даты по запросу',
                            'Partner External Calendar (Verified Request + SLA)'
                          )}
                        </option>
                      </select>
                    </div>

                    {calendarOwnership === 'partner_external' && (
                      <div>
                        <label className="text-muted block mb-1">
                          {t('Сколько часов есть у партнёра на ответ', 'Partner Confirmation SLA (hours)')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={72}
                          value={partnerConfirmationSlaHours}
                          onChange={(e) => setPartnerConfirmationSlaHours(Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                    )}

                    {isAdmin && (
                      <>
                        <div>
                          <label className="text-muted block mb-1">
                            {t(
                              'Комиссия для объекта, %. Оставьте поле пустым, чтобы использовать тариф партнёра или категории.',
                              'Listing Commission Override % (blank = inherit partner/vertical)'
                            )}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step="0.5"
                            placeholder="e.g. 12"
                            value={commissionOverridePct}
                            onChange={(e) => setCommissionOverridePct(e.target.value)}
                            className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-brand"
                          />
                        </div>
                        <div>
                          <label className="text-muted block mb-1">
                            {t(
                              'Приоритет от 0 до 999. Чем больше число, тем выше объект в каталоге.',
                              'Featured Pin Priority (0–999, higher pins first)'
                            )}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={999}
                            value={featuredPriority}
                            onChange={(e) => setFeaturedPriority(Number(e.target.value))}
                            className="w-full px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {isForSale(dealModes) && (
                  <div className="bg-mist border border-line p-4 rounded-card max-w-md">
                    <div>
                      <label className="text-muted block mb-1">
                        {t('Прогноз загрузки (%)', 'Projected Occupancy (%)')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={occupancyRate}
                        onChange={(e) => setOccupancyRate(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                  </div>
                )}

                {initialComplex?.id && activeCalendarUnit?.id && <IcalImport overrides={dateOverrides} unitId={activeCalendarUnit.id} capacity={activeCalendarUnit.availableCount} onChange={setDateOverrides}/>}
                {initialComplex?.id && activeCalendarUnit?.id && (
                  <div className="p-3.5 rounded-card bg-mist border border-ink/[0.1] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-ink block">
                        {t('iCal · Даты, когда все варианты выбранного типа заняты', 'iCal · fully locked dates for this unit type')}
                      </span>
                      <span className="font-mono text-xs text-muted truncate block">
                        {`/api/ical/${initialComplex.id}.ics?unit=${encodeURIComponent(activeCalendarUnit.id)}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const feedUrl = `${window.location.origin}/api/ical/${initialComplex.id}.ics?unit=${encodeURIComponent(activeCalendarUnit.id)}`;
                          navigator.clipboard?.writeText(feedUrl);
                        }}
                        className="px-3 py-1.5 rounded-ctl bg-white hover:bg-wash border border-ink/[0.14] text-brand font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t('Копировать ссылку', 'Copy Feed URL')}</span>
                      </button>
                      <a
                        href={`/api/ical/${initialComplex.id}.ics?unit=${encodeURIComponent(activeCalendarUnit.id)}`}
                        download={`${initialComplex.id}.ics`}
                        className="px-3 py-1.5 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold"
                      >
                        {t('Скачать календарь (.ics)', 'Download .ics')}
                      </a>
                    </div>
                  </div>
                )}

                {/* LIVE CANONICAL PLATFORM CALENDAR */}
                {supportsNightly&&<RateLibrary rows={{rules:dateOverrides,bahtRates,bookingPolicies}} unitId={calendarScopeUnitId==='all'?undefined:calendarScopeUnitId} scope={activeCalendarUnit?.name||t('Весь объект','Whole property')} change={next=>{setDateOverrides(next.rules);setBahtRates(next.bahtRates);setBookingPolicies(next.bookingPolicies)}}/>}
                <CanonicalCalendar
                  mode="host"
                  propertyId={initialComplex?.id}
                  baseNightlyRate={activeCalendarUnit?.pricePerNight || baseNightlyRate}
                  rateCard={liveRateCardDraft}
                  bookings={bookings}
                  unitName={activeCalendarUnit?.name}
                  unitInventoryCount={activeCalendarUnit?.availableCount ?? 1}
                  unitOptions={calendarUnitOptions}
                  onBahtRates={supportsNightly?setBahtRates:undefined}
                  activeScopeUnitId={calendarScopeUnitId}
                  onChangeScopeUnitId={setCalendarScopeUnitId}
                  onChangeOverrides={next => {
                    if (next.length > 365 && next.length > dateOverrides.length) {
                      setFormError(t('В календаре лимит 365 исключений. Чтобы добавить новое, удалите устаревшие.', '365 calendar exceptions reached. Remove expired entries first.'));
                      return false;
                    }
                    setDateOverrides(next);
                  }}
                />
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 5: MEDIA MANAGER (GALLERY, BULK PASTE & VIDEO TOURS)          */}
            {/* ================================================================= */}
            {step === 'media' && dealModes.includes('buy_new') && (
              <div className={`mb-4 rounded-card border p-4 text-xs ${readiness.canPublish ? 'border-confirmed/30 bg-confirmed/5' : 'border-danger/30 bg-danger/5'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {t('Готовность к публикации', 'Project readiness')}: {readiness.score}%
                  </span>
                  <span className={readiness.canPublish ? 'text-confirmed' : 'text-danger'}>
                    {readiness.canPublish ? t('Можно публиковать', 'Ready to publish') : t('Нужно исправить', 'Blockers found')}
                  </span>
                </div>
                {readiness.issues.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {readiness.issues.map((i) => (
                      <li key={i.code} className="flex gap-2">
                        <span aria-hidden>{i.level === 'blocker' ? '⛔' : '⚠️'}</span>
                        <span className="text-ink">{t(i.ru, i.en)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {step === 'media' && (
              <div className="space-y-5">
                {/* Active Photo Gallery with Cover Selector */}
                <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-ink font-semibold block">
                        {t('Фотографии объекта', 'Active Property Gallery')} ({galleryImages.length}/16)
                      </span>
                      <span className="text-xs text-muted">
                        {t(
                          'Первое фото станет обложкой. Чтобы выбрать другое фото, нажмите ★.',
                          'First photo is the listing cover. Click ★ on any photo to make it the cover.'
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {galleryImages.map((imgId, idx) => (
                      <div
                        key={`${imgId}_${idx}`}
                        className={`relative aspect-[16/10] rounded-ctl overflow-hidden border ${
                          idx === 0 ? 'border-brand ring-1 ring-brand' : 'border-line'
                        }`}
                      >
                        <img
                          src={resolveListingImage(imgId)}
                          alt={`Gallery ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-brand text-white text-xs font-bold">
                            {t('Обложка', 'Cover')}
                          </span>
                        )}
                        <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => setAsCoverPhoto(idx)}
                              title={t('Сделать обложкой', 'Set as cover')}
                              className="p-1 rounded bg-black/75 text-brand hover:bg-black cursor-pointer"
                            >
                              <Star className="w-3 h-3" />
                            </button>
                          )}
                          {galleryImages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setGalleryImages((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 rounded bg-black/75 text-danger hover:bg-black cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2">
                    <PhotoUploadButton
                      scope={initialComplex?.id || 'new_listing'}
                      remaining={16 - galleryImages.length}
                      onUploaded={(url) => setGalleryImages((prev) => [...prev, url].slice(0, 16))}
                    />
                  </div>

                  {/* Single URL + Bulk URLs Paste */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-ink/[0.06]">
                    <div className="space-y-1.5">
                      <label className="text-xs text-muted block">
                        {t('Ссылка на фото (HTTPS)', 'Add Single Photo (HTTPS URL)')}
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="url"
                          aria-label={t('Ссылка на фото объекта', 'Property photo URL')}
                          value={customPhotoUrl}
                          onChange={(e) => setCustomPhotoUrl(e.target.value)}
                          placeholder="https://images.unsplash.com/..."
                          className="flex-1 px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                        />
                        <button
                          type="button"
                          onClick={addCustomPhoto}
                          className="px-3 py-2 bg-wash hover:bg-sand text-brand font-semibold rounded-ctl cursor-pointer"
                        >
                          {t('Добавить', 'Add')}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-muted block">
                        {t('Добавьте несколько фото по ссылкам. Каждую ссылку вставьте с новой строки.', 'Bulk Import Photo URLs (one HTTPS URL per line)')}
                      </label>
                      <div className="flex gap-1.5">
                        <textarea
                          rows={2}
                          value={bulkUrlsText}
                          onChange={(e) => setBulkUrlsText(e.target.value)}
                          placeholder={'https://...\nhttps://...'}
                          className="flex-1 px-3 py-1.5 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                        />
                        <button
                          type="button"
                          onClick={importBulkPhotos}
                          className="px-3 py-2 bg-brand text-white font-semibold rounded-ctl cursor-pointer self-stretch"
                        >
                          {t('Добавить по ссылкам', 'Import URLs')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Video Walkthroughs */}
                <div className="bg-mist border border-line p-4 rounded-card space-y-3">
                  <div className="flex items-center gap-2">
                    <Video className="w-4 h-4 text-brand" />
                    <span className="text-ink font-semibold">
                      {t('Видеообзоры комплекса и района', 'Video Walkthroughs (Walkthrough / Drone / Area)')}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={newVideoTitle}
                      onChange={(e) => setNewVideoTitle(e.target.value)}
                      placeholder={t('Название видео', 'Video title')}
                      className="sm:col-span-4 px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                    />
                    <input
                      type="url"
                      value={newVideoUrl}
                      onChange={(e) => setNewVideoUrl(e.target.value)}
                      placeholder="https://youtube.com/watch?v=..."
                      className="sm:col-span-4 px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                    />
                    <select
                      value={newVideoType}
                      onChange={(e) =>
                        setNewVideoType(e.target.value as 'walkthrough' | 'drone' | 'neighborhood')
                      }
                      className="sm:col-span-2 px-2.5 py-2 bg-white border border-ink/[0.1] rounded-ctl text-ink"
                    >
                      <option value="walkthrough">{t('Обзор', 'Walkthrough')}</option>
                      <option value="drone">{t('Съёмка с дрона', 'Drone')}</option>
                      <option value="neighborhood">{t('Район', 'Area')}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newVideoUrl.trim().startsWith('http')) return;
                        setVideoTours((prev) => [
                          ...prev,
                          {
                            id: `vid_${Date.now()}`,
                            title: newVideoTitle.trim() || 'Property Video Tour',
                            duration: '2:30',
                            url: newVideoUrl.trim(),
                            type: newVideoType,
                          },
                        ]);
                        setNewVideoTitle('');
                        setNewVideoUrl('');
                      }}
                      className="sm:col-span-2 px-3 py-2 bg-wash hover:bg-sand text-brand font-semibold rounded-ctl cursor-pointer"
                    >
                      + {t('Видео', 'Add')}
                    </button>
                  </div>

                  {videoTours.length > 0 && (
                    <div className="space-y-1.5">
                      {videoTours.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-ctl bg-white border border-ink/[0.06]"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-ink">{v.title}</span>
                            <span className="ml-2 text-xs font-mono uppercase text-brand">{v.type}</span>
                            <div className="text-xs text-muted truncate">{v.url}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setVideoTours((prev) => prev.filter((item) => item.id !== v.id))}
                            className="text-danger hover:text-danger cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <details className="rounded-card border p-3 space-y-2 break-words" open={step === 'media'}>
              <summary className="cursor-pointer font-bold">{t('Предпросмотр объявления', 'Preview listing')}</summary>
              {galleryImages[0] && <img className="w-full max-w-sm aspect-video object-cover rounded-ctl" src={resolveListingImage(galleryImages[0])} alt={title} />}
              <h3 className="font-semibold">{title} · {area} · {destinationName}</h3>
              <p>{description}</p>
              <ul>{units.map((u, i) => <li key={i}>
                {u.name} · {t('Доступно', 'Inventory')} {u.availableCount ?? 1}
                {supportsNightly && ` · ${u.pricePerNight} USD/${t('ночь','night')}`}
                {supportsMonthly && ` · ${u.pricePerMonth} USD/${t('мес.','month')}`}
                {supportsSale && u.salePrice>0 && ` · ${t('Продажа','Sale')} ${u.salePrice} USD`}
              </li>)}</ul>
              <p>{t('Исключений в календаре', 'Calendar exceptions')} · {dateOverrides.length}</p>
            </details>
            {!isAdmin && initialComplex?.approvalStatus==='approved' && <p className="px-4 py-2 text-sm text-ink bg-mist">{t('При изменении описания или состава объекта публикация приостанавливается до повторной проверки.','Editing listing details or units pauses publication until the next review.')}</p>}
            {/* Footer Navigation & Save */}
            <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {stepIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => setStep(stepsMeta[stepIndex - 1].id)}
                    className="px-4 py-2 rounded-ctl bg-wash hover:bg-sand text-ink font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t('Назад', 'Back')}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {stepIndex < stepsMeta.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setStep(stepsMeta[stepIndex + 1].id)}
                    className="px-4 py-2 rounded-ctl bg-wash hover:bg-sand text-ink font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{t('Далее', 'Next Step')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving || loadingUnits || unitsFailed || !structureReady}
                  className="px-5 py-2.5 rounded-ctl bg-brand hover:bg-brand-hover disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>
                    {saving
                      ? t('Сохраняем…', 'Saving...')
                      : appendMode
                        ? t('Добавить юнит на витрину','Add unit to storefront')
                        : isEditMode
                        ? t('Сохранить изменения', 'Save Changes')
                        : isAdmin
                          ? t('Опубликовать на витрину', 'Publish Live')
                          : t('Отправить на проверку', 'Submit Listing')}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
