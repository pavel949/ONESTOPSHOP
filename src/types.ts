import type { DeliveryPoint } from './domain/deliveryPoint';
type DestinationArea = string;

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface StayListing {
  id: string;
  destinationId: string;
  title: string;
  type: 'villa' | 'condo' | 'serviced_apartment';
  area: DestinationArea;
  pricePerNight: number;
  pricePerMonth: number;
  rating: number;
  image: string;
  amenities: string[];
  occupancyRate: number;
  adr: number;
  description: string;
  ownerId: string;
  approvalStatus: ApprovalStatus;
  otaSync?: {
    airbnb: boolean;
    booking: boolean;
    expedia: boolean;
  };
}

export type VisaType = 'nomad' | 'family' | 'retiree' | string;

export interface RelocationTask {
  id: string;
  userId?: string;
  destinationId: string;
  title: string;
  category: 'visa' | 'housing' | 'schools' | 'banking' | 'healthcare' | 'arrival';
  status: 'pending' | 'in_progress' | 'completed';
  dueDate: string;
  details: string;
}

export type ServiceGroupId = 'home_care' | 'auto_rental' | 'legal_tax' | 'business';

export type LifeSituationCategoryId =
  | 'family_kids'
  | 'events_celebrations'
  | 'relocation_pmzh'
  | 'arrival_everyday'
  | 'health_safety'
  | 'legal_property_protection'
  | 'business_finance';

export type SituationUrgency = 'urgent' | 'planned' | 'relocation';

export type ServiceProviderCategory =
  | 'legal'
  | 'tax'
  | 'visa'
  | 'cleaning'
  | 'driver'
  | 'tutor'
  | 'fast_track'
  | 'transfer'
  | 'household'
  | 'business'
  | 'auto_rental';

export interface ServiceProvider {
  offerType?: string;
  area?: string;
  image?: string;
  id: string;
  destinationId: string;
  name: string;
  category: ServiceProviderCategory;
  rating: number;
  priceRate: string;
  priceAmount: number;
  verifiedBadge: boolean;
  description: string;
  nameRu?: string;
  descriptionRu?: string;
  ownerId: string;
  approvalStatus: ApprovalStatus;
  partnerId?: string;
  calendarOwnership?: CalendarOwnership;
  partnerConfirmationSlaHours?: number;
  commissionOverridePct?: number;
  featuredPriority?: number;
}

export type PaymentMethodId =
  | 'card'
  | 'promptpay_qr'
  | 'apple_pay'
  | 'bank_wire'
  | 'manager_invoice';

export interface ServiceTicket {
  deliveryPoint?: DeliveryPoint;
  id: string;
  userId: string;
  providerId: string;
  providerOwnerId: string;
  providerName: string;
  destinationId: string;
  category: string;
  clientName: string;
  status: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  dateScheduled: string;
  price: number;
  notes?: string;
  relatedBookingId?: string;
  paymentMethod?: PaymentMethodId;
  paymentReference?: string;
  receiptNumber?: string;
  promoCode?: string;
  discountAmount?: number;
}

export type BookingCheckoutReceipt = Pick<Invoice, 'id' | 'status' | 'paymentReference' | 'receiptNumber'>;

export interface BookingRecord {
  createdAt?: { toMillis(): number };
  deliveryPoint?: DeliveryPoint;
  arrivedAt?: {toMillis():number};
  departedAt?: {toMillis():number};
  directOrderId?: string;
  id: string;
  userId: string;
  stayId: string;
  stayTitle: string;
  stayOwnerId: string;
  destinationId: string;
  clientName: string;
  clientEmail: string;
  durationMonths: number;
  durationUnit?: 'months' | 'days';
  monthlyRate: number;
  totalAmount: number;
  status: 'pending' | 'escrow' | 'active' | 'completed' | 'cancelled';
  checkInDate: string;
  notes?: string;
  relatedBookingId?: string;
  calendarDecision?: 'available' | 'unavailable';
  calendarReviewedAt?: { toMillis(): number };
  calendarReviewedBy?: string;
  calendarOwnership?: CalendarOwnership;
  protectionGuaranteeActive?: boolean;
  partnerConfirmationSlaHours?: number;
  appliedCommissionPct?: number;
  commissionSource?: CommissionSource;
  /** Which revenue vertical this booking belongs to; drives reporting and the commission default. */
  verticalKey?: CommissionVerticalKey;
  /** Snapshot of the split at booking time, in `currencyCode`; later rate changes never rewrite history. */
  platformCommission?: number;
  providerPayout?: number;
  /** Currency of every amount on this record. Amounts are stored in USD. */
  currencyCode?: 'USD';
  promoId?: string;
  promoDiscountAmount?: number;
  promoCode?: string;
  paymentMethod?: PaymentMethodId;
  paymentReference?: string;
  receiptNumber?: string;
  yachtRoute?: {name:string;quotedThb:number};
  guestsCount?: number;
  childrenCount?:number; childUsd?:number; childMaxAge?:number;
  rentalTerms?: ReturnType<typeof import('./domain/residenceTerms').rentalSnapshot> & {quotedThb?:number};
  cancellationReason?: string;
  /** Booked unit type (property bookings); the server checks capacity and stay length against it. */
  unitId?: string;
}

export interface CharterListing {
  id: string;
  destinationId: string;
  title: string;
  category: 'yacht' | 'car';
  area: string;
  pricePerDay: number;
  pricePerWeek: number;
  capacity: number;
  specs: string;
  image: string;
  description: string;
  titleRu?: string;
  specsRu?: string;
  descriptionRu?: string;
  ownerId: string;
  partnerId?: string;
  approvalStatus: ApprovalStatus;
}

export interface InvestmentProperty {
  id: string;
  destinationId: string;
  title: string;
  area: DestinationArea;
  purchasePrice: number;
  projectedYield?: number;
  occupancyRate: number;
  adr?: number;
  annualRevenue: number;
  maintenanceCost: number;
  image: string;
  description: string;
  status: 'available' | 'reserved' | 'sold';
  ownerId: string;
  approvalStatus: ApprovalStatus;
}

export interface InvestmentInquiry {
  id: string;
  userId: string;
  propertyId: string;
  propertyTitle: string;
  propertyOwnerId: string;
  destinationId: string;
  clientName: string;
  clientEmail: string;
  customBudget: number;
  occupancyProjection: number;
  adrProjection: number;
  projectedNetYield?: number;
  status: 'new' | 'in_review' | 'reserved' | 'closed';
  notes?: string;
}

export interface WorkOrder {
  id: string;
  ownerId: string;
  stayId: string;
  propertyTitle: string;
  destinationId: string;
  task: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
}

export interface CrmLead {
  id: string;
  userId: string;
  destinationId: string;
  name: string;
  email: string;
  nationality: string;
  role: 'tourist' | 'expat' | 'owner' | 'investor';
  lifecycleStage: 'new_tourist' | 'engaged_long_stayer' | 'prospect_investor' | 'active_owner';
  segmentTag: string;
  pipelineStage: 'lead' | 'contacted' | 'negotiation' | 'closed';
  dealSize: number;
  tasksCount: number;
}

export interface Invoice {
  partialRefundAt?: { toMillis(): number };
  partialRefundUsd?: number;
  payoutBlocked?: boolean;
  payoutSentAt?: unknown;
  /** The listing is the company's own: the supplier share stayed with it. */
  payoutRetainedAt?: unknown;
  payoutVersion?: number;
  reviewRequired?: boolean;
  serviceReviewId?: string;
  serviceReviewResolvedAt?: unknown;
  serviceReviewReason?: string;
  cancelledAt?: unknown;
  id: string;
  userId: string;
  payeeId: string;
  clientName: string;
  destinationId: string;
  amount: number;
  platformCommission: number;
  providerPayout: number;
  status: 'unpaid' | 'escrow' | 'paid' | 'refunded';
  billingType: 'rental' | 'service' | 'subscription' | 'investment';
  referenceId: string;
  dateCreated: string;
  dueDate: string;
  appliedCommissionPct?: number;
  commissionSource?: CommissionSource;
  verticalKey?: CommissionVerticalKey;
  partnerId?: string;
  paymentMethod?: PaymentMethodId;
  paymentReference?: string;
  receiptNumber?: string;
  promoCode?: string;
  discountAmount?: number;
  paidAtText?: string;
  refundedAtText?: string;
}

export type PlatformRole =
  | 'tourist'
  | 'expat'
  | 'owner'
  | 'investor'
  | 'provider'
  | 'admin'
  | 'crm'
  | 'finance';


export interface PhuketAiQuestion {
  question: string;
  category: 'visa' | 'property' | 'school' | 'general';
}

export interface KycDocument {
  updatedAt?: {seconds:number;nanoseconds:number};
  id: string;
  userId: string;
  name: string;
  type: string;
  status: 'missing' | 'uploaded' | 'verified';
  uploadedAt?: string;
  fileSize?: string;
  notes?: string;
  storagePath?: string;
  downloadUrl?: string;
  contentType?: string;
}

export interface UnifiedUserProfile {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  nationality: string;
  preferredLanguages: string[];
  kycStatus: 'unverified' | 'pending' | 'verified';
  kycDocuments: KycDocument[];
  activeRoles: PlatformRole[];
  currentRole: PlatformRole;
  lifecycleStagePerRole: Record<string, string>;
  bookings: {
    id: string;
    stayTitle: string;
    date: string;
    amount: number;
    status: 'pending' | 'escrow' | 'active' | 'completed' | 'cancelled';
  }[];
  servicesUsed: {
    id: string;
    serviceName: string;
    category: string;
    date: string;
    price: number;
    status: string;
  }[];
  propertiesOwned: {
    id: string;
    title: string;
    purchasePrice: number;
    area: string;
    yield?: number;
  }[];
  lifetimeValue: number;
  spend: number;
  escrowLocked: number;
  releasedPayouts: number;
  segmentationTags: string[];
  preferences?: UserPreferences;
}

export interface UserPreferences {
  preferredCurrency: string;
  stayPurpose: 'short_stay' | 'long_stay' | 'buy_invest';
  preferredDistricts: string[];
  bedroomsMin: number;
  monthlyBudgetUsd: number;
  petFriendly: boolean;
  nearBeach: boolean;
  nearSchools: boolean;
  workspaceNeeded: boolean;
  privatePool: boolean;
  contactChannel: 'whatsapp' | 'telegram' | 'email';
  telegramHandle?: string;
}

export interface DestinationVisaConfig {
  type: string;
  label: string;
  requirements: string[];
  duration: string;
  costUsd: number;
  renewalTerms: string;
  popularFor: string;
}

export interface PropertyOwnershipRule {
  assetType: 'condo' | 'villa' | 'land';
  quotaPercent?: number;
  leaseLimitYears: number;
  renewalsAllowed: boolean;
  legalMechanism: string;
}

/** Public: stored on destinations/{id}, which anyone can read. Costs and rates belong in commercialTerms. */
export interface PaymentMethodConfig {
  id: string;
  name: string;
  type: 'qr' | 'bank_transfer' | 'card' | 'crypto';
  provider: string;
  settlementTime: string;
}

export interface NeighborhoodConfig {
  name: string;
  description: string;
  airportDistanceKm: number;
  vibe: string;
  nearbySchools: string[];
  averagePricePerMonth: number;
}

/** Public directory entry. Commission and payout terms belong in commercialTerms, never here. */
export interface PartnerEcosystemConfig {
  id: string;
  name: string;
  category: 'legal' | 'visa' | 'cleaning' | 'driver' | 'tutor' | 'developer';
  slaResponseMin: number;
}

export interface DestinationConfig {
  policy?: import("./domain/destinationPolicy").DestinationPolicy;
  id: string;
  name: string;
  country: string;
  currencyCode: string;
  currencySymbol: string;
  flagUrl: string;
  /** Listed in the public destination selector. Phuket stays public for legacy documents without the field. */
  public?: boolean;
  /** IANA timezone of the destination; unset falls back to the registered clock for known ids, then UTC. */
  timeZone?: string;
  /** Set by writers; 2 = partner and payment entries hold only public keys (see firestore.rules). */
  entrySchema?: 2;
  visas: DestinationVisaConfig[];
  ownershipRules: PropertyOwnershipRule[];
  paymentMethods: PaymentMethodConfig[];
  neighborhoods: NeighborhoodConfig[];
  pointsOfInterest: string[];
  languages: string[];
  localizationKeys: {
    taxLabel: string;
    taxRate: number;
    disclaimerText: string;
  };
  partners: PartnerEcosystemConfig[];
}

// --- HIERARCHICAL REAL ESTATE (Hotels, Resorts, Condos, Villas, New-Builds & Resale) ---
export type PropertyClass =
  | 'hotel'
  | 'resort'
  | 'condo'
  | 'villa'
  | 'serviced_apartment'
  | 'townhouse'
  | 'land'
  | (string & {});

export type DealMode = 'rent_short' | 'rent_long' | 'buy_new' | 'buy_resale' | 'buy_assignment';

export type OwnershipType = 'freehold' | 'leasehold' | 'mixed_quota' | 'hotel_managed';

export type ListingScope =
  | 'standalone'
  | 'single_unit_in_project'
  | 'portfolio_in_project'
  | 'full_resort'
  | 'hotel';

export type DistanceCategory =
  | 'beach'
  | 'airport'
  | 'school'
  | 'shopping'
  | 'hospital'
  | 'dining';

export interface ProjectCoordinates {
  lat: number;
  lng: number;
}

export interface ProjectDistanceItem {
  label: string;
  category: DistanceCategory;
  distanceKm: number;
  driveMinutes: number;
  walkMinutes?: number;
  lat?: number;
  lng?: number;
}

export interface ProjectVideoTour {
  id: string;
  title: string;
  duration: string;
  url: string;
  thumbnail?: string;
  type: 'walkthrough' | 'drone' | 'neighborhood';
}

export interface ProjectSpecifications {
  totalUnits?: number;
  floors?: number;
  buildings?: number;
  yearBuilt?: string;
  petPolicy?: string;
  parkingRatio?: string;
  shuttleService?: string;
  securityLevel?: string;
}

export interface ProjectAccessDetails {
  isGatedCommunity: boolean;
  security247: boolean;
  visitorAccessPolicy?: string;
  guestAmenities: string[];
  visitorAmenities: string[];
  parkingType?: string;
  shuttleService?: boolean;
  conciergeDesk?: boolean;
  checkInWindow?: string;
  checkOutTime?: string;
}

interface ProjectFacilityGroup {
  category: string;
  items: string[];
}

export interface CalendarDateOverride {
  nightlyThb?: number;
  annual?: boolean;
  exclusions?: {start:string;end:string}[];
  seasonKey?: 'green'|'shoulder'|'high'|'peak';
  adjustmentPct?: number;
  weeklyPct?: number;
  monthlyPct?: number;
  minNights?: number;
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (inclusive)
  unitId?: string; // undefined = property-wide
  blocked?: boolean;
  nightlyRate?: number;
  label?: string;
}

export type UnitCheckInMethod = 'smart_lock' | 'keybox' | 'reception' | 'host_greet';
export type UnitKitchenType = 'full_kitchen' | 'kitchenette' | 'chef_kitchen' | 'none';

export interface PropertyUnitSummary {
  unitId: string;
  unitCode?: string;
  name: string;
  bedrooms: number;
  bathrooms?: number;
  maxGuests?: number;
  bedConfiguration?: string;
  areaSqm: number;
  indoorSqm?: number;
  outdoorSqm?: number;
  floor?: number;
  building?: string;
  viewType?: string;
  furnishing?: 'fully_furnished' | 'designer_package' | 'unfurnished';
  checkInMethod?: UnitCheckInMethod;
  wifiMbps?: number;
  kitchenType?: UnitKitchenType;
  unitAmenities?: string[];
  safetyFeatures?: string[];
  unitHouseRules?: string[];
  availableFrom?: string;
  minLeaseMonths?: number;
  pricePerNight: number;
  pricePerMonth: number;
  salePrice: number;
  availableCount: number;
  photos?: string[];
  floorplanImage?: string;
  videoUrl?: string;
}

export interface PropertyRateCard {
  /** Tariff table in baht: property row, category rows and single units (`parentId` = category). See domain/tariffs. */
  bahtRates?: Array<{
    unitId?: string; parentId?: string;
    nightly?: number; weekend?: number; low?: number; high?: number; peak?: number;
    weeklyPct?: number; monthlyPct?: number; minNights?: number;
    cleaning?: number; deposit?: number; includedGuests?: number; extraGuest?: number;
  }>;
  guestMessages?: import('./domain/guestMessages').GuestMessageSettings;
  bookingPolicies?: Array<{
    unitId?: string;
    shortCancellation?: PropertyRateCard['cancellationPolicy'];
    longCancellation?: PropertyRateCard['cancellationPolicy'];
    shortTerms?: string;
    longTerms?: string;
    noticeDays?: number;
    cutoff?: string;
  }>;
  baseNightlyRate?: number;
  weekendNightlyRate?: number;
  peakNightlyRate?: number;
  highNightlyRate?: number;
  greenNightlyRate?: number;
  weeklyDiscountPct?: number;
  monthlyDiscountPct?: number;
  quarterlyDiscountPct?: number;
  earlyBirdDiscountPct?: number;
  earlyBirdDaysAhead?: number;
  lastMinuteDiscountPct?: number;
  lastMinuteWithinDays?: number;
  cleaningFee?: number;
  securityDeposit?: number;
  includedGuests?: number;
  extraGuestFeePerNight?: number;
  utilityBillingMode?: 'included' | 'metered_electricity' | 'metered_all';
  minNights?: number;
  maxNights?: number;
  advanceNoticeDays?: number;
  prepBufferDays?: number;
  cancellationPolicy?: 'flexible' | 'moderate' | 'strict' | 'non_refundable';
  instantBook?: boolean;
  bookingWindows?: CalendarDateOverride[];
  dateOverrides?: CalendarDateOverride[];
}

export type ConstructionStage =
  | 'presale'
  | 'foundation'
  | 'structure'
  | 'finishing'
  | 'handover_ready';

export type EiaApprovalStatus = 'approved' | 'pending' | 'exempt';

export interface PaymentMilestoneStep {
  stage: string;
  pct: number;
  dueTiming?: string;
}

export interface NewDevelopmentSpecs {
  sources?: import("./domain/developerSources").DeveloperSources;
  constructionStage: ConstructionStage;
  handoverQuarter: string;
  eiaStatus: EiaApprovalStatus;
  foreignFreeholdQuotaPct: number;
  expectedAppreciationPct?: number;
  rentalGuaranteeText?: string;
  sinkingFundThbPerSqm?: number;
  camFeeUsdPerSqmMonth?: number;
  downPaymentPct: number;
  paymentPlanSteps: PaymentMilestoneStep[];
  developerId?: string;
  totalTowersOrPhases?: number;
  offPlanUnitsLeft?: number;
  showUnitReady?: boolean;
}

export interface DeveloperProfile {
  id: string;
  destinationId: string;
  name: string;
  foundedYear: number;
  completedProjectsCount: number;
  activeProjectsCount: number;
  totalUnitsDelivered: number;
  avgProjectedYieldPct?: number;
  specialtyArea: string;
  ownershipFocus: string;
  trackRecordSummary: string;
  trackRecordSummaryRu: string;
  verifiedTier: 'tier_1_public' | 'boutique_verified' | 'hospitality_group';
  warrantyYears: number;
  /** Stored developers are managed by admins; absent on seed entries. 'draft' stays hidden from visitors. */
  status?: 'draft' | 'published';
  website?: string;
  whatsapp?: string;
  logoUrl?: string;
  description?: string;
  descriptionRu?: string;
}

export type ProjectPostKind = 'progress' | 'report' | 'offer' | 'news' | 'meeting';
/** 'owners' content is visible only to people who bought in the project (see ProjectOwner). */
export type ContentAudience = 'public' | 'owners';

export interface ContentAttachment {
  name: string;
  url: string;
}

/**
 * One entry of a project's feed (properties/{id}/updates): construction progress, developer
 * reports, special offers, news and meetings. One model for everything developers post.
 */
export interface ProjectUpdate {
  id: string;
  propertyId: string;
  ownerId: string;
  kind: ProjectPostKind;
  audience: ContentAudience;
  /** ISO date (YYYY-MM-DD) the update is about. */
  date: string;
  title: string;
  body?: string;
  titleRu?: string;
  bodyRu?: string;
  stage?: ConstructionStage;
  phaseId?: string;
  progressPct?: number;
  photos?: string[];
  attachments?: ContentAttachment[];
  /** Offers stop showing after this ISO date. */
  validUntil?: string;
  /** Link to the original post in the developer's group, kept for provenance. */
  sourceUrl?: string;
  /** Posts published together to several projects share this id. */
  batchId?: string;
}

export type DocumentType = 'brochure' | 'floorplan' | 'price_list' | 'permit' | 'report' | 'contract' | 'receipt' | 'handover_act' | 'tech_passport' | 'other';

/** A file attached to a project (properties/{id}/documents) or, later, to a deal. The URL is the tokenized download URL. */
export interface DocumentRecord {
  id: string;
  propertyId: string;
  ownerId: string;
  title: string;
  docType: DocumentType;
  audience: ContentAudience;
  url: string;
  unitId?: string;
  sizeLabel?: string;
}

/** Proof that a person bought in a project; opens the owners-only content. Written when a deal reaches the contract. */
export interface ProjectOwner {
  uid: string;
  propertyId: string;
  dealId?: string;
  unitId?: string;
  since: string;
}

/** Purchase pipeline. 'lost' can be reached from any open stage. */
export type DealStage =
  | 'inquiry'
  | 'viewing'
  | 'reserved'
  | 'contract'
  | 'paying'
  | 'handover'
  | 'closed'
  | 'lost';

export interface DealStageEntry {
  stage: DealStage;
  at: string;
  by: string;
}

/**
 * One purchase from first enquiry to handover. Carries the whole chain
 * developer → project → phase → building → unit → user, so any of them can be traced.
 */
export interface Deal {
  id: string;
  userId: string;
  destinationId: string;
  dealMode: 'buy_new' | 'buy_resale' | 'buy_assignment';
  projectId: string;
  projectCode?: string;
  projectTitle: string;
  ownerId: string;
  developerId?: string;
  phaseId?: string;
  buildingId?: string;
  unitId?: string;
  unitName?: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  budgetUsd: number;
  agreedPriceUsd?: number;
  source?: string;
  stage: DealStage;
  stageHistory: DealStageEntry[];
  notes?: string;
  inquiryId?: string;
}

export type DealEntryKind = 'payment' | 'meeting' | 'document' | 'handover' | 'note';
export type DealEntryStatus = 'due' | 'paid' | 'open' | 'done';

/**
 * One line in a deal room (`deals/{id}/entries`): a payment on the schedule, a meeting with the
 * developer, a document, a handover snag, or a plain note. One model, so the buyer sees one timeline.
 * The buyer only reads; the admin (or the project owner) writes.
 */
export interface DealEntry {
  id: string;
  dealId: string;
  /** The buyer, copied from the deal so the rules can authorise a read without another lookup. */
  userId: string;
  ownerId: string;
  projectId: string;
  kind: DealEntryKind;
  title: string;
  titleRu?: string;
  body?: string;
  bodyRu?: string;
  /** ISO date: due date, meeting day, document date. */
  date: string;
  amountUsd?: number;
  status?: DealEntryStatus;
  url?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PropertyComplex {
  updatedAt?: import('firebase/firestore').Timestamp;
  /** Public display projection of projectLinks, never user-controlled property metadata. */
  handoverConfirmed?: boolean;
  developerId?: string;
  id: string;
  propertyCode?: string;
  listingScope?: ListingScope;
  destinationId: string;
  title: string;
  propertyClass: PropertyClass;
  dealModes: DealMode[];
  area: DestinationArea;
  ownershipType: OwnershipType;
  developerOrBrand?: string;
  completionQuarter?: string;
  newDevelopmentSpecs?: NewDevelopmentSpecs;
  minPricePerNight: number;
  minPricePerMonth: number;
  minSalePrice: number;
  projectedYield?: number;
  occupancyRate: number;
  adr: number;
  rating: number;
  bedrooms?: number;
  bathrooms?: number;
  maxGuests?: number;
  areaSqm?: number;
  rateCard?: PropertyRateCard;
  galleryImages?: string[];
  highlights?: string[];
  houseRules?: string[];
  amenities: string[];
  unitSummaries: PropertyUnitSummary[];
  managedByTeam: boolean;
  otaSync?: {
    airbnb: boolean;
    booking: boolean;
    expedia: boolean;
  };
  coordinates?: ProjectCoordinates;
  address?: string;
  googlePlaceId?: string;
  googleMapsUri?: string;
  distances?: ProjectDistanceItem[];
  videoTours?: ProjectVideoTour[];
  projectSpecs?: ProjectSpecifications;
  projectDetails?: ProjectAccessDetails;
  facilityGroups?: ProjectFacilityGroup[];
  /** Legal facts that decide what may be offered to a foreigner. Verified by an admin. */
  legal?: LegalProfile;
  image: string;
  description: string;
  ownerId: string;
  approvalStatus: ApprovalStatus;
  partnerId?: string;
  calendarOwnership?: CalendarOwnership;
  partnerConfirmationSlaHours?: number;
  commissionOverridePct?: number;
  featuredPriority?: number;
}

export interface PropertyUnit {
  id: string;
  propertyId: string;
  ownerId: string;
  unitCode?: string;
  building?: string;
  floor?: number;
  orientation?: string;
  furnishing?: 'fully_furnished' | 'designer_package' | 'unfurnished';
  availableFrom?: string;
  minLeaseMonths?: number;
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
  /** Inventory: how many identical rooms/units this type stands for (hotel category, layout). */
  availableCount: number;
  availabilityStatus: 'available' | 'reserved' | 'sold';
  photos?: string[];
  floorplanImage?: string;
  videoUrl?: string;
  /** 'room_category' = hotel/resort room type; 'layout' = developer floor plan. */
  kind?: 'room_category' | 'layout';
  buildingId?: string;
  phaseId?: string;
  offers?: UnitOffer[];
  /** Shortest rent stay on offer, derived from `offers`; Firestore rules check it against the licence. */
  minRentStayDays?: number;
}

/** A single physical apartment/villa for sale or long rent (condo B304, plot 04). */
export interface PhysicalUnit {
  id: string;
  propertyId: string;
  ownerId: string;
  typeId?: string;
  buildingId?: string;
  phaseId?: string;
  unitCode: string;
  floor?: number;
  name?: string;
  bedrooms?: number;
  bathrooms?: number;
  areaSqm?: number;
  viewType?: string;
  status: 'available' | 'reserved' | 'sold' | 'rented';
  offers: UnitOffer[];
  minRentStayDays?: number;
  photos?: string[];
  /** ISO date (yyyy-mm-dd) the availability of this unit was last confirmed by an import; drives "data as of". */
  syncedAt?: string;
}

/** Where a project's availability sheet lives and how its columns map; saved once per project. */
export interface ImportSource {
  id: string;
  propertyId: string;
  ownerId: string;
  /** Google Sheet or Drive link, empty when the admin uploads files by hand. */
  url?: string;
  /** field -> column index, see domain/unitImport. */
  mapping: Record<string, number>;
  buildingId?: string;
  /** Multiplier from sheet currency to USD (1 for USD, 1/35 for baht). */
  priceToUsd: number;
  lastRunAt?: unknown;
}

/** One applied import: what changed, from where, by whom. Never edited, only appended. */
export interface ImportJournalEntry {
  id: string;
  propertyId: string;
  ownerId: string;
  appliedBy: string;
  sourceLabel: string;
  counts: { new: number; status: number; price: number; details: number; blocked: number; missing: number; done?: number; total?: number };
  /** Short human lines ("B304: available -> sold"), capped. */
  lines: string[];
  appliedAt?: unknown;
}

// --- Legal profile, tenure and offers (Thai market rules) ---
export type RentalLicense = 'hotel_licensed' | 'residential_only' | 'unknown';
export type LandTitle = 'chanote' | 'nor_sor_3_gor' | 'nor_sor_3' | 'other' | 'unknown';
export type Tenure = 'freehold' | 'leasehold_30';

export interface LegalProfile {
  rentalLicense: RentalLicense;
  landTitle?: LandTitle;
  condoRegistrationNo?: string;
  /** ISO date an admin last verified these facts; absent = not verified. */
  reviewedAt?: string;
  notes?: string;
}

export interface ForeignQuota {
  totalSqm: number;
  foreignSqm: number;
  asOf?: string;
}

export interface ProjectPhase {
  id: string;
  propertyId: string;
  ownerId: string;
  name: string;
  order: number;
  constructionStage: ConstructionStage;
  handoverQuarter?: string;
  eiaStatus?: EiaApprovalStatus;
  downPaymentPct?: number;
  paymentPlanSteps?: PaymentMilestoneStep[];
  offPlanUnitsLeft?: number;
}

export interface ProjectBuilding {
  id: string;
  propertyId: string;
  ownerId: string;
  name: string;
  phaseId?: string;
  floors?: number;
  /** Quota is counted per registered condominium, which is often one building. */
  foreignQuota?: ForeignQuota;
  legal?: LegalProfile;
}

export interface RentOffer {
  mode: 'rent';
  minStayDays: number;
  maxStayDays?: number;
  pricePerNight?: number;
  pricePerMonth?: number;
  pricePerYear?: number;
}

export interface SaleOffer {
  mode: 'sale';
  kind: 'new' | 'resale' | 'assignment';
  price: number;
  tenures: Tenure[];
}

export type UnitOffer = RentOffer | SaleOffer;

// --- EXTENSIBLE VERTICALS & UNIFIED OFFERINGS (Experiences, Sea, Property Care) ---
export type VerticalGroup = 'experiences' | 'services' | 'mobility' | 'custom';

interface VerticalAttributeField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'boolean';
  placeholder?: string;
}

export interface CatalogVertical {
  id: string;
  slug: string;
  title: string;
  titleRu?: string;
  group: VerticalGroup;
  description: string;
  descriptionRu?: string;
  commissionRate: number;
  slaMinutes: number;
  subcategories: string[];
  attributeSchema: VerticalAttributeField[];
  isActive: boolean;
  sortOrder: number;
}

export type OfferingPricingUnit =
  | 'per_trip'
  | 'per_day'
  | 'per_hour'
  | 'per_person'
  | 'per_visit'
  | 'monthly';

export interface CatalogOffering {
  /** Synthetic showcase data, not a supplier offer. */
  sample?: boolean;
  offerType?: string;
  id: string;
  destinationId: string;
  verticalId: string;
  subcategory: string;
  title: string;
  area: DestinationArea;
  pricingUnit: OfferingPricingUnit;
  priceAmount: number;
  durationLabel: string;
  capacity: number;
  highlights: string[];
  customAttributes: Record<string, string | number | boolean>;
  managedByInHouseTeam: boolean;
  image: string;
  description: string;
  titleRu?: string;
  descriptionRu?: string;
  highlightsRu?: string[];
  ownerId: string;
  approvalStatus: ApprovalStatus;
  partnerId?: string;
  calendarOwnership?: CalendarOwnership;
  partnerConfirmationSlaHours?: number;
  commissionOverridePct?: number;
  featuredPriority?: number;
}

// --- 40+ ON-ISLAND TEAM & 24/7 EMERGENCY LINE ---
type StaffDepartment =
  | 'medical'
  | 'legal'
  | 'engineering'
  | 'concierge'
  | 'property_care';

export interface StaffMember {
  id: string;
  destinationId: string;
  name: string;
  department: StaffDepartment;
  roleTitle: string;
  languages: string[];
  areaCoverage: string;
  shiftStatus: 'on_duty' | 'busy' | 'off_duty';
  responseSlaMinutes: number;
}

export type EmergencyCategory =
  | 'medical'
  | 'legal'
  | 'property_emergency'
  | 'airport_crisis'
  | 'general_sos';

export interface EmergencyRequest {
  id: string;
  userId: string;
  destinationId: string;
  clientName: string;
  contactPhone: string;
  category: EmergencyCategory;
  urgency: 'critical' | 'high' | 'standard';
  locationText: string;
  relatedBookingId?: string;
  description: string;
  status: 'new' | 'dispatched' | 'on_site' | 'resolved' | 'cancelled';
  assignedStaffId?: string;
  assignedStaffName?: string;
  slaTargetMinutes: number;
  dispatchNotes?: string;
}

export type EnquiryType =
  | 'property_question'
  | 'booking_inquiry'
  | 'rental_booking'
  | 'purchase_inquiry'
  | 'service_enquiry'
  | 'experience_enquiry'
  | 'life_situation'
  | 'partner_application';

export interface EnquiryMessage {
  senderRole: 'client' | 'admin' | 'partner';
  senderName: string;
  text: string;
  sentAtText: string;
  attachments?: Array<{ name: string; url: string }>;
}

export interface CustomerEnquiry {
  experienceParty?: { children: number; departure: string };
  experienceProposal?: import('./domain/experienceProposal').ExperienceProposal;
  buyerBrief?: import('./domain/buyerBrief').PurchaseBrief;
  /** A table, spa time or event. Written by the server only. */
  request?: import('./domain/placeRequest').PlaceRequest;
  id: string;
  userId: string;
  destinationId: string;
  enquiryType: EnquiryType;
  subjectTitle: string;
  propertyId?: string;
  propertyCode?: string;
  unitName?: string;
  serviceId?: string;
  situationCategory?: LifeSituationCategoryId | string;
  urgency?: SituationUrgency;
  relatedBookingId?: string;
  targetOwnerId?: string;
  partnerId?: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  checkInDate?: string;
  checkOutDate?: string;
  guests?: number;
  message: string;
  messages?: EnquiryMessage[];
  recipientEmail: string;
  recipientWhatsApp: string;
  status: 'new' | 'replied' | 'scheduled' | 'closed';
  adminReply?: string;
  createdAtText?: string;
}

// --- SCALABLE PLATFORM OPERATING LAYER (Registries, Dual-Calendar, Commissions, Partners, Promos) ---

export type CalendarOwnership = 'platform_owned' | 'partner_external';

export type CommissionVerticalKey =
  | 'short_term_rental'
  | 'long_term_rental'
  | 'property_sale'
  | 'local_service'
  | 'experience_charter';

export type CommissionSource = 'listing_override' | 'partner_override' | 'vertical_default';

export interface CanonicalCurrencyEntry {
  code: string;
  symbol: string;
  labelRu: string;
  labelEn: string;
  ratePerUsd: number;
  locale: string;
  roundStep: number;
  active: boolean;
}

export interface CanonicalTaxonomiesRegistry {
  propertyClasses: { id: string; labelEn: string; labelRu: string }[];
  projectAmenities: string[];
  unitAmenities: string[];
  serviceCategories: { id: string; labelEn: string; labelRu: string }[];
  protectionHighlights: {
    titleEn: string;
    titleRu: string;
    detailEn: string;
    detailRu: string;
  }[];
}

export interface CanonicalCommissionsRegistry {
  verticalDefaults: Record<CommissionVerticalKey, number>;
  defaultPartnerSlaHours: number;
  backupAlternativeGuaranteeHours: number;
  escrowHoldPolicyEn: string;
  escrowHoldPolicyRu: string;
}

export interface PlatformRegistriesState {
  currencies: CanonicalCurrencyEntry[];
  taxonomies: CanonicalTaxonomiesRegistry;
  currenciesSource?: 'stored' | 'missing' | 'unavailable';
  serviceCategoriesSource?: 'stored' | 'missing' | 'unavailable';
  commissionsSource?: 'stored' | 'missing' | 'unavailable';
  commissions: CanonicalCommissionsRegistry;
}

export type PartnerTrack = 'property_owner' | 'service_provider' | 'experience_operator';

type PartnerVerificationTier =
  | 'pending_review'
  | 'verified_partner'
  | 'exclusive_managed';

export interface PartnerAccount {
  id: string;
  userId: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  whatsapp?: string;
  destinationId: string;
  districtsServed: string[];
  track: PartnerTrack;
  calendarPreference: CalendarOwnership;
  portfolioSummary: string;
  unitOrServiceCount: number;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  verificationTier: PartnerVerificationTier;
  commissionOverridePct?: number;
  adminNotes?: string;
  createdAtText?: string;
}

export type PromoPlacement = 'hero_spotlight' | 'featured_pin' | 'special_deal';

export type PromoTargetType = 'property' | 'service' | 'experience' | 'destination';

export interface PlatformPromotion {
  id: string;
  destinationId: string;
  placement: PromoPlacement;
  targetType: PromoTargetType;
  targetId: string;
  targetTitle: string;
  title: string;
  subtitle: string;
  /** Russian copy; English fields are the fallback. */
  titleRu?: string;
  subtitleRu?: string;
  badgeLabel: string;
  discountPct?: number;
  promoCode?: string;
  ctaLabel?: string;
  imageUrl?: string;
  priority: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface ReviewRecord {
  id: string;
  sample?: boolean;
  userId: string;
  authorName: string;
  targetType: 'property' | 'service' | 'experience';
  targetId: string;
  targetTitle: string;
  destinationId: string;
  referenceType: 'booking' | 'service_ticket' | 'restaurant_visit';
  referenceId: string;
  rating: number;
  comment: string;
  createdAtText: string;
}

export interface AdminKycReviewItem {
  uid: string;
  name: string;
  email: string;
  nationality: string;
  kycStatus: 'unverified' | 'pending' | 'verified';
  activeRoles: PlatformRole[];
  documents: KycDocument[];
}

/** What a buyer's enquiry carries from a project page; the deal keeps the chain links. */
export interface PurchaseInquiryParams {
  complex: PropertyComplex;
  unitName: string;
  salePrice: number;
  dealMode: 'buy_new' | 'buy_resale' | 'buy_assignment';
  notes?: string;
  unitId?: string;
  phaseId?: string;
  buildingId?: string;
  source?: string;
}
