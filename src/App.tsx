import {DemoMarket} from './components/Showcase';
import {ShelfProvider} from './components/Shelf';
import { searchForNewPage } from './domain/heroNavigation';
import { experienceVertical, saleProject, serviceOfferings, uniqueProviders } from './domain/market';
import { pageMeta, type MetaTab } from './domain/pageMeta';
import { track } from './utils/analytics';
import type { BuyCriteria } from './domain/buySearch';
import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  RotateCw,
  MapPin,
  UserCheck,
  Settings2,
  LogIn,
  LogOut,
  ShieldCheck,
  Compass,
  AlertTriangle,
  Menu,
  X,
  Briefcase,
  Globe,
  Sparkles,
  ChevronDown,
  LifeBuoy,
  Layers,
  MessageCircle,
  Mail,
} from 'lucide-react';
import { describeSignInError } from './domain/authMessages';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';

import { auth, googleProvider } from './firebase';
import {
  checkCatalogSeeded,
  seedProductionCatalog,
  ensureUserAccount,
  fetchDestinations,
  fetchStays,
  fetchServiceProviders,
  fetchInvestmentProperties,
  fetchCharters,
  fetchOperationalRecords,
  type ListingAssignment,
  createStayBooking,
  createCharterBooking,
  createServiceOrder,
  completeServiceOrderAndReleaseEscrow,
  releaseBookingEscrow,
  settleUnpaidInvoice,
  cancelBookingAndProcessRefund,
  issueInvoiceRefundOrRelease,
  offlinePayment,
  createInvestmentInquiry,
  updateInvestmentInquiryStatus,
  createStayListing,
  updateStayOtaSync,
  createServiceProviderListing,
  createInvestmentPropertyListing,
  moderateListing,
  createWorkOrder,
  completeWorkOrder,
  updateUserIdentityProfile,
  updateUserPreferences,
  switchUserActiveRole,
  toggleProfileRole,
  uploadKycDoc,
  approveKycDoc,
  rejectKycDoc,
  fetchPendingKycUsers,
  toggleUserRelocationTask,
  addUserRelocationTask,
  updateCrmLeadPipelineStage,
  saveDestinationPreset,
  fetchPropertyComplexes,
  createPropertyComplex,
  updatePropertyComplex,
  bookPropertyUnitRental,
  createPropertyPurchaseInquiry,
  fetchCatalogVerticals,
  upsertCatalogVertical,
  fetchCatalogOfferings,
  createCatalogOffering,
  bookCatalogOffering,
  fetchStaffRoster,
  updateStaffShiftStatus,
  createEmergencyRequest,
  dispatchEmergencyRequest,
  cancelOwnEmergencyRequest,
  createCustomerEnquiry,
  replyToCustomerEnquiry,
  appendEnquiryMessage,
  fetchPlatformRegistries,
  saveCanonicalCurrenciesRegistry,
  saveCanonicalTaxonomiesRegistry,
  saveCanonicalCommissionsRegistry,
  fetchPartnerAccounts,
  submitPartnerApplication,
  updatePartnerAccountAdmin,
  fetchPromotions,
  upsertPromotion,
  deletePromotion,
  confirmPartnerCalendarBooking,
  fetchReviews,
  createVerifiedReview,
} from './services/firestoreService';
import { fetchDevelopers } from './services/projectChain';
import {
  SEED_DESTINATIONS,
  buildSeedStays,
  buildSeedProviders,
  buildSeedInvestments,
  buildSeedCharters,
  buildDefaultRelocationTasks,
  buildSeedProperties,
  buildSeedCatalogVerticals,
  buildSeedCatalogOfferings,
  buildSeedStaffRoster,
} from './data/seedCatalog';
import {
  buildDefaultPlatformRegistries,
  buildSeedPromotions,
  getActivePromosForDestination,
  SERVICE_GROUPS_META,
} from './utils/platformRegistries';

import {
  StayListing,
  RelocationTask,
  ServiceProvider,
  ServiceTicket,
  BookingRecord,
  InvestmentProperty,
  InvestmentInquiry,
  DeveloperProfile,
  CharterListing,
  WorkOrder,
  CrmLead,
  Invoice,
  PaymentMethodId,
  PlatformRole,
  VisaType,
  UnifiedUserProfile,
  DestinationConfig,
  ApprovalStatus,
  PropertyComplex,
  PropertyUnit,
  CatalogVertical,
  CatalogOffering,
  StaffMember,
  EmergencyRequest,
  EmergencyCategory,
  UserPreferences,
  CustomerEnquiry,
  EnquiryType,
  PlatformRegistriesState,
  CanonicalCurrencyEntry,
  CanonicalTaxonomiesRegistry,
  CanonicalCommissionsRegistry,
  PartnerAccount,
  PartnerTrack,
  CalendarOwnership,
  PlatformPromotion,
  LifeSituationCategoryId,
  SituationUrgency,
  ReviewRecord,
  AdminKycReviewItem,
} from './types';

const OnboardingQuiz = lazy(() => import('./components/OnboardingQuiz'));
import FirstScreenConcierge, {
  QuickActionTarget,
  HeroSearchPayload,
} from './components/FirstScreenConcierge';
const RealEstateHub = lazy(() => import('./components/RealEstateHub'));
import type { StudioUnitDraft } from './components/AdminPropertyStudioModal';
const ExperiencesAndCatalog = lazy(() => import('./components/ExperiencesAndCatalog'));
import EmergencySosModal from './components/EmergencySosModal';
const RelocationHub = lazy(() => import('./components/RelocationHub'));
import type { ServicesFilterKey } from './components/ServicesMarketplace';
const ServicesMarketplace = lazy(() => import('./components/ServicesMarketplace'));
import LifeSituationsHub, { LIFE_SITUATION_CATEGORIES, LIFE_SITUATIONS_CATALOG } from './components/LifeSituationsHub';
const InvestmentRealEstate = lazy(() => import('./components/InvestmentRealEstate'));
const Consoles = lazy(() => import('./components/Consoles'));
const CrmProfileHub = lazy(() => import('./components/CrmProfileHub'));
const DestinationConfigLayer = lazy(() => import('./components/DestinationConfigLayer'));
import GeoKnowledgeSection from './components/GeoKnowledgeSection';
import { HeaderCurrencySelect } from './components/CurrencyConverterWidget';
const BecomePartnerPortal = lazy(() => import('./components/BecomePartnerPortal'));
const TripBundleDrawer = lazy(() => import('./components/TripBundleDrawer'));
import { PromoSpotlightBand } from './components/MarketplaceTrustAndPromos';
import { TripBundleProvider, useTripBundle } from './tripBundle';
import {
  ADMIN_CONTACT_EMAIL,
  HAS_PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_NUMBER,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
} from './utils/contactRouting';
import {
  useLanguage,
  localizeDestinationName,
  localizeDestinationCountry,
} from './i18n';
import { useCurrency } from './currency';
import NotificationInbox from './components/NotificationInbox';
import { subscribeUserOps, type AppNotification } from './services/realtime';
import type { SearchSources } from './utils/federatedSearch';
import MarketplaceGrid from './components/MarketplaceGrid';
import SettlementBanner from './components/SettlementBanner';
import { loadLedgerMode } from './services/ledgerClient';
import { hideMigrated } from './domain/legacyMigration';

type AppTab =
  | 'home'
  | 'stays'
  | 'experiences'
  | 'relocation'
  | 'services'
  | 'situations'
  | 'investments'
  | 'become-partner'
  | 'consoles'
  | 'crm-profile'
  | 'destination-config';

const VALID_TABS: AppTab[] = [
  'home',
  'stays',
  'experiences',
  'relocation',
  'services',
  'situations',
  'investments',
  'become-partner',
  'consoles',
  'crm-profile',
  'destination-config',
];

const VALID_ROLES: PlatformRole[] = [
  'tourist',
  'expat',
  'investor',
  'owner',
  'provider',
  'admin',
  'crm',
  'finance',
];

// Never substitute sample inventory for a missing production record.
const preview = import.meta.env.DEV && import.meta.env.VITE_CATALOG_PREVIEW === 'true';

function getInitialUrlParams() {
  if (typeof window === 'undefined') {
    return {
      dest: 'phuket',
      tab: 'home' as AppTab,
      role: 'tourist' as PlatformRole,
      svc: 'All' as ServicesFilterKey,
      sit: 'all' as LifeSituationCategoryId | 'all',
      view: 'listings' as 'listings' | 'projects',
      project: null as string | null,
      reMode: null as 'all' | 'rent_short' | 'rent_long' | 'buy' | null,
      exp: 'all',
      inv: 'all' as 'all' | 'new_builds' | 'resale' | 'developers',
    };
  }
  const params = new URLSearchParams(window.location.search);
  const rawDest = params.get('dest') || 'phuket';
  const rawTabParam = params.get('tab');
  const normalizedTab = (rawTabParam === 'charters' ? 'experiences' : rawTabParam) as AppTab | null;
  const rawRole = params.get('role') as PlatformRole | null;
  const rawSvc = params.get('svc') as ServicesFilterKey | null;
  const rawSit = params.get('sit');
  const validSit: LifeSituationCategoryId | 'all' =
    rawSit && LIFE_SITUATION_CATEGORIES.some((c) => c.id === rawSit)
      ? (rawSit as LifeSituationCategoryId)
      : 'all';
  const rawView = params.get('view');
  const rawProject = params.get('project');
  const rawReMode = params.get('reMode');
  const rawExp = params.get('exp');
  const rawInv = params.get('inv');
  return {
    dest: rawDest,
    tab:
      normalizedTab && VALID_TABS.includes(normalizedTab)
        ? normalizedTab
        : rawProject
          ? ('stays' as AppTab)
          : ('home' as AppTab),
    role: rawRole && VALID_ROLES.includes(rawRole) ? rawRole : ('tourist' as PlatformRole),
    svc: rawSvc || ('All' as ServicesFilterKey),
    sit: validSit,
    view: (rawView === 'projects' || rawProject ? 'projects' : 'listings') as 'listings' | 'projects',
    project: rawProject || null,
    reMode:
      rawReMode === 'all' ||
      rawReMode === 'rent_short' ||
      rawReMode === 'rent_long' ||
      rawReMode === 'buy'
        ? rawReMode
        : null,
    exp: rawExp || 'all',
    inv:
      rawInv === 'new_builds' || rawInv === 'resale' || rawInv === 'developers'
        ? rawInv
        : 'all',
  };
}

function AppContent() {
  const { lang, setLang, t } = useLanguage();
  const demo=typeof window!=='undefined'&&new URLSearchParams(location.search).get('demo')==='1';
  const { syncCanonicalCurrencies } = useCurrency();
  const {
    items: bundleItems,
    drawerOpen: bundleDrawerOpen,
    setDrawerOpen: setBundleDrawerOpen,
    bundleDiscountPct,
  } = useTripBundle();
  // Avoid mounting checkout and its policy listeners until first use.
  // Keep it mounted thereafter so closing the drawer cannot reset a pending checkout.
  const [bundleStarted, setBundleStarted] = useState(bundleDrawerOpen);
  useEffect(() => { if (bundleDrawerOpen) setBundleStarted(true); }, [bundleDrawerOpen]);
  const initialParams = getInitialUrlParams();
  const saved: HeroSearchPayload | undefined = window.history.state?.search;
  const nextSearch = useRef<HeroSearchPayload | undefined>(undefined);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [catalogSeeded, setCatalogSeeded] = useState<boolean>(true);
  const [fleetNeedsSync, setFleetNeedsSync] = useState<boolean>(false);
  const [seedingCatalog, setSeedingCatalog] = useState(false);

  const [profile, setProfile] = useState<UnifiedUserProfile | null>(null);
  const [destinations, setDestinations] = useState<DestinationConfig[]>(SEED_DESTINATIONS);
  const [activeDestinationId, setActiveDestinationId] = useState<string>(initialParams.dest);
  const [registries, setRegistries] = useState<PlatformRegistriesState>(() =>
    buildDefaultPlatformRegistries()
  );
  const [partnerAccounts, setPartnerAccounts] = useState<PartnerAccount[]>([]);
  const [promotions, setPromotions] = useState<PlatformPromotion[]>([]);

  const [stays, setStays] = useState<StayListing[]>([]);
  const [propertyComplexes, setPropertyComplexes] = useState<PropertyComplex[]>([]);
  const [catalogVerticals, setCatalogVerticals] = useState<CatalogVertical[]>(
    []
  );
  const [catalogOfferings, setCatalogOfferings] = useState<CatalogOffering[]>([]);
  const [staffRoster, setStaffRoster] = useState<StaffMember[]>([]);
  const [emergencyRequests, setEmergencyRequests] = useState<EmergencyRequest[]>([]);
  const [charters, setCharters] = useState<CharterListing[]>([]);
  const [relocationChecklist, setRelocationChecklist] = useState<RelocationTask[]>([]);
  const [serviceProviders, setServiceProviders] = useState<ServiceProvider[]>([]);
  const [serviceTickets, setServiceTickets] = useState<ServiceTicket[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [investmentProperties, setInvestmentProperties] = useState<InvestmentProperty[]>([]);
  const [investmentInquiries, setInvestmentInquiries] = useState<InvestmentInquiry[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [crmLeads, setCrmLeads] = useState<CrmLead[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [enquiries, setEnquiries] = useState<CustomerEnquiry[]>([]);
  const [storedDevelopers, setStoredDevelopers] = useState<DeveloperProfile[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [pendingKycUsers, setPendingKycUsers] = useState<AdminKycReviewItem[]>([]);
  const [linkedBookingIdForOrder, setLinkedBookingIdForOrder] = useState<string | null>(null);

  const [activeRole, setActiveRole] = useState<PlatformRole>(initialParams.role);
  const [activeTab, setActiveTab] = useState<AppTab>(initialParams.tab);
  const lastPageKeyRef = useRef<string | null>(null);
  const lastFilterSigRef = useRef('');
  const restoringHistoryRef = useRef(false);
  const [realEstateView, setRealEstateView] = useState<'listings' | 'projects'>(initialParams.view);
  const [realEstateDealIntent, setRealEstateDealIntent] = useState<
    'all' | 'rent_short' | 'rent_long' | 'buy' | null
  >(initialParams.reMode);
  const [experienceVerticalFilter, setExperienceVerticalFilter] = useState<string>(
    initialParams.exp
  );
  const [investmentSection, setInvestmentSection] = useState<
    'all' | 'new_builds' | 'resale' | 'developers'
  >(initialParams.inv);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(initialParams.project);

  // Back/Forward: restore the page the URL describes.
  useEffect(() => {
    const onPop = () => {
      const next = getInitialUrlParams();
      restoringHistoryRef.current = true;
      const search: HeroSearchPayload | undefined = window.history.state?.search;
      setHeroSearchRequest(search?.marketMode === 'rent' ? search : null);
      setHeroBuySearch(search?.marketMode === 'buy' ? { ...search, criteria: search.buy } : null);
      setHeroExpSearch(search?.marketMode === 'experiences' ? { ...search, date: search.checkInDate } : null);
      setHeroServiceSearch(search?.marketMode === 'services' ? search : null);
      setServiceCategoryFilter(next.svc);
      setExperienceVerticalFilter(next.exp);
      setInvestmentSection(next.inv);
      setRealEstateDealIntent(next.reMode);
      setActiveTab(next.tab);
      setActiveProjectId(next.project);
      setRealEstateView(next.view);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [serviceCategoryFilter, setServiceCategoryFilter] = useState<ServicesFilterKey>(
    initialParams.svc
  );
  const [situationCategoryFilter, setSituationCategoryFilter] = useState<
    LifeSituationCategoryId | 'all'
  >(initialParams.sit);
  const [visaType, setVisaType] = useState<VisaType>('nomad');
  const [showQuiz, setShowQuiz] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [catalogError, setCatalogError] = useState(false);
  const [dbLoading, setDbLoading] = useState(true);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [openNavMenu, setOpenNavMenu] = useState<
    'stays' | 'experiences' | 'services' | 'situations' | 'investments' | null
  >(null);
  const navMenuRef = useRef<HTMLElement>(null);
  const [heroSearchRequest, setHeroSearchRequest] = useState<HeroSearchPayload | null>(saved?.marketMode === 'rent' ? saved : null);
  const [heroBuySearch, setHeroBuySearch] = useState<{
    query: string;
    timestamp: number;
    criteria?: BuyCriteria;
  } | null>(saved?.marketMode === 'buy' ? { ...saved, criteria: saved.buy } : null);
  const [heroExpSearch, setHeroExpSearch] = useState<{
    query: string;
    timestamp: number;
    date?: string;
    guests?: number;
  } | null>(saved?.marketMode === 'experiences' ? { ...saved, date: saved.checkInDate } : null);
  const [heroServiceSearch, setHeroServiceSearch] = useState<{
    query: string;
    timestamp: number;
  } | null>(saved?.marketMode === 'services' ? saved : null);

  useEffect(() => {
    loadLedgerMode();
  }, []);

  // Published developers of the active destination.
  useEffect(() => {
    let alive = true;
    fetchDevelopers(false, activeDestinationId)
      .then((list) => alive && setStoredDevelopers(list))
      .catch(() => alive && setStoredDevelopers([]));
    return () => {
      alive = false;
    };
  }, [activeDestinationId]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!openNavMenu) return;
    const onOutside = (event: MouseEvent) => {
      if (navMenuRef.current && !navMenuRef.current.contains(event.target as Node)) {
        setOpenNavMenu(null);
      }
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenNavMenu(null);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [openNavMenu]);

  const [bookingLoading, setBookingLoading] = useState<string | null>(null);
  const [charterBookingLoading, setCharterBookingLoading] = useState<string | null>(null);
  const [serviceLoading, setServiceLoading] = useState(false);

  const [savedPropertyIds, setSavedPropertyIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('osa_saved_homes');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const handleToggleSaveProperty = useCallback((propertyId: string) => {
    setSavedPropertyIds((prev) => {
      const exists = prev.includes(propertyId);
      const next = exists ? prev.filter((id) => id !== propertyId) : [...prev, propertyId];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('osa_saved_homes', JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  }, []);

  const isAuthenticated = Boolean(firebaseUser && firebaseUser.emailVerified);
  const canPublish =
    isAdmin || Boolean(profile?.activeRoles?.some((r) => r === 'owner' || r === 'provider'));
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [queueReady, setQueueReady] = useState(false);
  const [queueRetry, setQueueRetry] = useState(0);
  const liveUid = isAuthenticated ? firebaseUser!.uid : null;

  // Live updates: statuses, replies and payments appear without a reload.
  useEffect(() => {
    setQueueReady(false);
    setEnquiries([]);
    setBookings([]);
    setInvoices([]);
    setServiceTickets([]);
    setEmergencyRequests([]);
    if (!liveUid) {
      setNotifications([]);
      return;
    }
    return subscribeUserOps(liveUid, isAdmin, {
      bookings: setBookings,
      invoices: (rows) => setInvoices(rows.filter((invoice) => !invoice.cancelledAt)),
      serviceTickets: setServiceTickets,
      enquiries: setEnquiries,
      enquiriesSynced: setQueueReady,
      emergencyRequests: setEmergencyRequests,
      notifications: setNotifications,
    });
  }, [liveUid, isAdmin, queueRetry]);

  const loadGeneration = useRef(0);
  const loadWorkspaceData = useCallback(
    async (user: User | null, destId: string) => {
      const generation = ++loadGeneration.current;
      try {
        setCatalogError(false);
        const seeded = await checkCatalogSeeded();
        if (generation !== loadGeneration.current) return;
        setCatalogSeeded(seeded);

        const [loadedDestinations, loadedRegistries] = await Promise.all([
          fetchDestinations(),
          fetchPlatformRegistries().catch(() => buildDefaultPlatformRegistries()),
        ]);
        if (generation !== loadGeneration.current) return;
        const effectiveDestinations =
          loadedDestinations.length > 0 ? loadedDestinations : SEED_DESTINATIONS;
        setDestinations(effectiveDestinations);
        setRegistries(loadedRegistries);
        syncCanonicalCurrencies(loadedRegistries.currencies);

        const activeDestObj =
          effectiveDestinations.find((d) => d.id === destId) || effectiveDestinations[0];
        const activeDestName = activeDestObj?.name || 'Phuket';

        function applyCatalog(
          homes: StayListing[], providers: ServiceProvider[], investments: InvestmentProperty[],
          fleet: CharterListing[], projects: PropertyComplex[], verticals: CatalogVertical[],
          offerings: CatalogOffering[], staff: StaffMember[], promos: PlatformPromotion[]
        ) {
          // An empty live collection is a valid result, including after unpublishing.
          const demo = preview && !seeded;
          const fill = <T,>(rows: T[], sample: () => T[]) => demo && !rows.length ? sample() : rows;
          setStays(hideMigrated(fill(homes, () => buildSeedStays('catalog_preview')), projects, 'stay'));
          setServiceProviders(fill(providers, () => buildSeedProviders('catalog_preview')));
          setInvestmentProperties(hideMigrated(fill(investments, () => buildSeedInvestments('catalog_preview')), projects, 'investment'));
          setCharters(fill(fleet, () => buildSeedCharters('catalog_preview')));
          setPropertyComplexes(fill(projects, () => buildSeedProperties('catalog_preview')));
          setCatalogVerticals(fill(verticals, buildSeedCatalogVerticals));
          setCatalogOfferings(fill(offerings, () => buildSeedCatalogOfferings('catalog_preview')));
          setStaffRoster(fill(staff, buildSeedStaffRoster));
          setPromotions(fill(promos, buildSeedPromotions));
          setFleetNeedsSync(preview && seeded && (!fleet.length || !projects.length || !verticals.length || !staff.length));
        }

        if (user && user.emailVerified) {
          const accountState = await ensureUserAccount(user, destId, activeDestName);
          if (generation !== loadGeneration.current) return;
          const verifiedAdmin = accountState.isAdmin;
          setIsAdmin(verifiedAdmin);
          setProfile(accountState.profile);
          setRelocationChecklist(accountState.relocationTasks);
          setActiveRole(accountState.profile.currentRole);

          const [
            fsStays,
            fsProviders,
            fsInvestments,
            fsCharters,
            fsComplexes,
            fsVerticals,
            fsOfferings,
            fsStaff,
            fsPartners,
            fsPromos,
            fsReviews,
            fsPendingKyc,
            ops,
          ] = await Promise.all([
            fetchStays(user.uid, verifiedAdmin),
            fetchServiceProviders(user.uid, verifiedAdmin),
            fetchInvestmentProperties(user.uid, verifiedAdmin),
            fetchCharters(user.uid, verifiedAdmin),
            fetchPropertyComplexes(user.uid, verifiedAdmin),
            fetchCatalogVerticals(verifiedAdmin),
            fetchCatalogOfferings(user.uid, verifiedAdmin),
            fetchStaffRoster(),
            fetchPartnerAccounts(user.uid, verifiedAdmin).catch(() => []),
            fetchPromotions(verifiedAdmin).catch(() => []),
            fetchReviews().catch(() => []),
            verifiedAdmin ? fetchPendingKycUsers().catch(() => []) : Promise.resolve([]),
            fetchOperationalRecords(user.uid, verifiedAdmin, true),
          ]);

          if (generation !== loadGeneration.current) return;
          applyCatalog(fsStays, fsProviders, fsInvestments, fsCharters, fsComplexes, fsVerticals, fsOfferings, fsStaff, fsPromos);
          setPartnerAccounts(fsPartners);
          setReviews(fsReviews);
          setPendingKycUsers(fsPendingKyc);
          setInvestmentInquiries(ops.investmentInquiries);
          setWorkOrders(ops.workOrders);
          setCrmLeads(ops.crmLeads);
        } else {
          setIsAdmin(false);
          setProfile(null);

          const [
            fsStays,
            fsProviders,
            fsInvestments,
            fsCharters,
            fsComplexes,
            fsVerticals,
            fsOfferings,
            fsStaff,
            fsPromos,
            fsReviews,
          ] = await Promise.all([
            fetchStays(undefined, false),
            fetchServiceProviders(undefined, false),
            fetchInvestmentProperties(undefined, false),
            fetchCharters(undefined, false),
            fetchPropertyComplexes(undefined, false),
            fetchCatalogVerticals(false),
            fetchCatalogOfferings(undefined, false),
            fetchStaffRoster(),
            fetchPromotions(false).catch(() => []),
            fetchReviews().catch(() => []),
          ]);

          if (generation !== loadGeneration.current) return;
          applyCatalog(fsStays, fsProviders, fsInvestments, fsCharters, fsComplexes, fsVerticals, fsOfferings, fsStaff, fsPromos);
          setEmergencyRequests([]);
          setPartnerAccounts([]);
          setReviews(fsReviews);
          setPendingKycUsers([]);
          setRelocationChecklist(buildDefaultRelocationTasks(destId, activeDestName));
          setBookings([]);
          setServiceTickets([]);
          setInvestmentInquiries([]);
          setInvoices([]);
          setWorkOrders([]);
          setCrmLeads([]);
          setEnquiries([]);
        }
      } catch (err) {
        if (generation !== loadGeneration.current) return;
        setCatalogError(true);
        const offline = /offline|unavailable|network|Нет соединения/i.test(
          err instanceof Error ? err.message : String(err)
        );
        if (!preview || !offline) {
          setStays([]);
          setServiceProviders([]);
          setInvestmentProperties([]);
          setCharters([]);
          setPropertyComplexes([]);
          setCatalogVerticals([]);
          setCatalogOfferings([]);
          setStaffRoster([]);
          setPromotions([]);
          setReviews([]);
          return;
        }
        // Explicit development preview only.
        const registries = buildDefaultPlatformRegistries();
        setDestinations(SEED_DESTINATIONS);
        setRegistries(registries);
        syncCanonicalCurrencies(registries.currencies);
        setStays(buildSeedStays('catalog_preview'));
        setServiceProviders(buildSeedProviders('catalog_preview'));
        setInvestmentProperties(buildSeedInvestments('catalog_preview'));
        setCharters(buildSeedCharters('catalog_preview'));
        setPropertyComplexes(buildSeedProperties('catalog_preview'));
        setCatalogVerticals(buildSeedCatalogVerticals());
        setCatalogOfferings(buildSeedCatalogOfferings('catalog_preview'));
        setStaffRoster(buildSeedStaffRoster());
        setPromotions(buildSeedPromotions());
        setReviews([]);
      } finally {
        if (generation === loadGeneration.current) setDbLoading(false);
      }
    },
    [syncCanonicalCurrencies]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) setAuthError(null);
      setAuthReady(true);
      void loadWorkspaceData(user, activeDestinationId);
    });
    return () => unsubscribe();
  }, [activeDestinationId, loadWorkspaceData]);

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      // Closing or cancelling the Google sign-in window is a normal user action, not a crash.
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError(describeSignInError(code, lang === 'ru').message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('stays');
  };

  const [purgingDemo, setPurgingDemo] = useState(false);
  const [purgeNote, setPurgeNote] = useState<string | null>(null);
  const [migratingLegacy, setMigratingLegacy] = useState(false);
  const [migrationNote, setMigrationNote] = useState<string | null>(null);

  const handleMigrateLegacy = async () => {
    if (!firebaseUser || !isAdmin) return;
    setMigratingLegacy(true);
    setMigrationNote(null);
    try {
      const r = await import('./services/legacyMigrationService').then(m => m.migrateLegacyListings());
      setMigrationNote(
        t(
          `Перенесено: ${r.migrated}. Уже были перенесены: ${r.alreadyDone}. Старые записи не удалены, на витрине они скрыты.`,
          `Migrated ${r.migrated}. Already done: ${r.alreadyDone}. Old records are kept but hidden on the storefront.`
        )
      );
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } catch {
      setMigrationNote(t('Не удалось перенести. Проверьте права администратора.', 'Migration failed. Check admin rights.'));
    } finally {
      setMigratingLegacy(false);
    }
  };

  const handlePurgeDemo = async () => {
    if (!firebaseUser || !isAdmin) return;
    const ok = window.confirm(
      t(
        'Удалить демонстрационный каталог? Будут удалены только объекты из встроенного набора (по их идентификаторам). Объекты, добавленные вами, не затрагиваются. Если на демо-объекты уже есть брони, сначала разберитесь с ними.',
        'Delete the demo catalog? Only records from the built-in set (by their ids) are removed. Records you added yourself are not touched. If demo items already have bookings, resolve those first.'
      )
    );
    if (!ok) return;
    setPurgingDemo(true);
    setPurgeNote(null);
    try {
      const n = await import('./services/demoPurge').then(m => m.purgeDemoCatalog());
      setPurgeNote(t(`Демо-каталог удалён (проверено записей: ${n}).`, `Demo catalog removed (${n} records checked).`));
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } catch {
      setPurgeNote(t('Не удалось удалить демо-каталог. Проверьте права администратора.', 'Could not remove the demo catalog. Check admin rights.'));
    } finally {
      setPurgingDemo(false);
    }
  };

  const handleSeedCatalog = async () => {
    if (!preview || !firebaseUser || !isAdmin) return;
    setSeedingCatalog(true);
    try {
      await seedProductionCatalog(firebaseUser.uid);
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } finally {
      setSeedingCatalog(false);
    }
  };

  const handleDestinationSwitch = async (id: string) => {
    setActiveDestinationId(id);
    setActiveProjectId(null);
    if (authReady) {
      await loadWorkspaceData(firebaseUser, id);
    }
  };

  const handleRoleSwitch = async (role: PlatformRole, keepCurrentTab = false) => {
    const safeRole: PlatformRole =
      !isAdmin && (role === 'admin' || role === 'finance' || role === 'crm') ? 'tourist' : role;
    setActiveRole(safeRole);

    if (firebaseUser && firebaseUser.emailVerified && profile) {
      await switchUserActiveRole(firebaseUser.uid, safeRole, profile.activeRoles, isAdmin);
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    }

    if (keepCurrentTab) return;

    if (
      safeRole === 'owner' ||
      safeRole === 'provider' ||
      safeRole === 'admin' ||
      safeRole === 'crm' ||
      safeRole === 'finance'
    ) {
      setActiveTab('consoles');
    } else if (safeRole === 'investor') {
      setActiveTab('investments');
    } else if (safeRole === 'expat') {
      setActiveTab('relocation');
    } else {
      setActiveTab('stays');
    }
  };

  const handleNavigateQuickAction = (target: QuickActionTarget) => {
    setLinkedBookingIdForOrder(target.relatedBookingId ?? null);
    if (target.serviceCategory) {
      setServiceCategoryFilter(target.serviceCategory as ServicesFilterKey);
    } else if (target.tab === 'services') {
      setServiceCategoryFilter('All');
    }
    setActiveTab(target.tab);
  };

  const handleBookStay = async (params: {
    stay: StayListing;
    durationMonths: number;
    checkInDate: string;
    notes?: string;
    totalAmountOverride?: number;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    promoCode?: string;
    discountAmount?: number;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (firebaseUser?.emailVerified) throw new Error(t('Профиль загружается. Повторите через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Заказ не создан. Войдите и подтвердите почту.', 'Order not created. Sign in and verify your email.'));
    }
    setBookingLoading(params.stay.id);
    try {
      await createStayBooking({
        stay: params.stay,
        durationMonths: params.durationMonths,
        checkInDate: params.checkInDate,
        notes: params.notes,
        totalAmountOverride: params.totalAmountOverride,
        paymentMethod: params.paymentMethod,
        paymentReference: params.paymentReference,
        receiptNumber: params.receiptNumber,
        promoCode: params.promoCode,
        discountAmount: params.discountAmount,
        profile,
        userId: firebaseUser.uid,
      });
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } finally {
      setBookingLoading(null);
    }
  };

  const handleCreateStay = async (input: {
    destinationId: string;
    title: string;
    type: StayListing['type'];
    area: string;
    pricePerNight: number;
    pricePerMonth: number;
    occupancyRate: number;
    adr: number;
    amenities: string[];
    description: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      return;
    }
    await createStayListing(input, firebaseUser.uid, isAdmin);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleBookCharter = async (params: {
    charter: CharterListing;
    durationDays: number;
    startDate: string;
    notes?: string;
    relatedBookingId?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    promoCode?: string;
    discountAmount?: number;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (firebaseUser?.emailVerified) throw new Error(t('Профиль загружается. Повторите через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Заказ не создан. Войдите и подтвердите почту.', 'Order not created. Sign in and verify your email.'));
    }
    setCharterBookingLoading(params.charter.id);
    try {
      await createCharterBooking({
        charter: params.charter,
        durationDays: params.durationDays,
        startDate: params.startDate,
        notes: params.notes,
        relatedBookingId: params.relatedBookingId,
        paymentMethod: params.paymentMethod,
        paymentReference: params.paymentReference,
        receiptNumber: params.receiptNumber,
        promoCode: params.promoCode,
        discountAmount: params.discountAmount,
        profile,
        userId: firebaseUser.uid,
      });
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } finally {
      setCharterBookingLoading(null);
    }
  };

  const handleBookComplexUnit = async (params: {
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
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (firebaseUser?.emailVerified) throw new Error(t('Профиль загружается. Повторите через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Заказ не создан. Войдите и подтвердите почту.', 'Order not created. Sign in and verify your email.'));
    }
    setBookingLoading(params.complex.id);
    try {
      const matchedPartner = partnerAccounts.find(
        (p) => p.status === 'approved' && p.id === params.complex.partnerId
      );
      await bookPropertyUnitRental({
        ...params,
        profile,
        userId: firebaseUser.uid,
        partnerAccount: matchedPartner || null,
        commissionsRegistry: registries.commissions,
      });
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } finally {
      setBookingLoading(null);
    }
  };

  const handleSubmitComplexPurchase = async (params: {
    complex: PropertyComplex;
    unitName: string;
    salePrice: number;
    dealMode: 'buy_new' | 'buy_resale' | 'buy_assignment';
    notes?: string;
    unitId?: string;
    phaseId?: string;
    buildingId?: string;
    source?: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (!firebaseUser?.emailVerified) await handleSignIn();
      throw new Error(t('Заявка не отправлена. Проверьте вход и повторите.', 'Request not sent. Check sign-in and retry.'));
    }
    await createPropertyPurchaseInquiry({
      ...params,
      profile,
      userId: firebaseUser.uid,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCreateComplex = async (params: {
    complex: Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'image' | 'rating'>;
    initialUnit?: Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>;
    units?: Array<Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>>;
    structure?: import('./services/propertyStructure').PropertyStructureInput;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error(t("Войдите и повторите сохранение.", "Sign in and save again."));
    }
    await createPropertyComplex({
      ...params,
      userId: firebaseUser.uid,
      isAdmin,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpdateComplex = async (params: {
    propertyId: string;
    patch: Partial<
      Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'rating' | 'image'>
    >;
    units?: StudioUnitDraft[];
    structure?: import('./services/propertyStructure').PropertyStructureInput;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error(t("Войдите и повторите сохранение.", "Sign in and save again."));
    }
    await updatePropertyComplex({
      ...params,
      userId: firebaseUser.uid,
      isAdmin,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleBookOffering = async (params: {
    offering: CatalogOffering;
    vertical?: CatalogVertical;
    quantity: number;
    scheduledDate: string;
    notes?: string;
    relatedBookingId?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    promoCode?: string;
    discountAmount?: number;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (firebaseUser?.emailVerified) throw new Error(t('Профиль загружается. Повторите через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Заказ не создан. Войдите и подтвердите почту.', 'Order not created. Sign in and verify your email.'));
    }
    setCharterBookingLoading(params.offering.id);
    try {
      const matchedPartner = partnerAccounts.find(
        (p) => p.status === 'approved' && p.id === params.offering.partnerId
      );
      const vertical = catalogVerticals.find((v) => v.id === params.offering.verticalId);
      if (!vertical?.isActive) throw new Error(t('Категория недоступна.', 'Category unavailable.'));
      await bookCatalogOffering({
        ...params,
        vertical,
        profile,
        userId: firebaseUser.uid,
        partnerAccount: matchedPartner || null,
        commissionsRegistry: registries.commissions,
      });
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } finally {
      setCharterBookingLoading(null);
    }
  };

  const handleCreateOffering = async (
    input: Omit<CatalogOffering, 'id' | 'ownerId' | 'approvalStatus' | 'image'> & { image?: string }
  ) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error('verified-session-required');
    }
    await createCatalogOffering(input, firebaseUser.uid, isAdmin);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpsertVertical = async (vertical: CatalogVertical) => {
    if (!firebaseUser || !isAdmin) return;
    await upsertCatalogVertical(vertical);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCreateEmergency = async (params: {
    category: EmergencyCategory;
    urgency: EmergencyRequest['urgency'];
    contactPhone: string;
    locationText: string;
    description: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error(t("Запрос не отправлен. Войдите и повторите.", "Request not sent. Sign in and try again."));
    }
    const current = profile?.userId === firebaseUser.uid ? profile : null;
    await createEmergencyRequest({
      ...params,
      userId: firebaseUser.uid,
      destinationId: activeDestinationId,
      clientName: current?.name || firebaseUser.displayName || 'Guest',
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleDispatchEmergency = async (params: {
    sosId: string;
    status: EmergencyRequest['status'];
    assignedStaff?: StaffMember;
    dispatchNotes?: string;
  }) => {
    if (!firebaseUser || !isAdmin) return;
    await dispatchEmergencyRequest(params);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCancelEmergency = async (sosId: string) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    await cancelOwnEmergencyRequest(sosId);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpdateStaffShift = async (
    staffId: string,
    shiftStatus: StaffMember['shiftStatus']
  ) => {
    if (!firebaseUser || !isAdmin) return;
    await updateStaffShiftStatus(staffId, shiftStatus);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleBookService = async (params: {
    provider: ServiceProvider;
    dateScheduled: string;
    notes?: string;
    relatedBookingId?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    promoCode?: string;
    discountAmount?: number;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (firebaseUser?.emailVerified) throw new Error(t('Профиль загружается. Повторите через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Заказ не создан. Войдите и подтвердите почту.', 'Order not created. Sign in and verify your email.'));
    }
    setServiceLoading(true);
    try {
      const matchedPartner = partnerAccounts.find(
        (p) => p.status === 'approved' && p.id === params.provider.partnerId
      );
      await createServiceOrder({
        provider: params.provider,
        dateScheduled: params.dateScheduled,
        notes: params.notes,
        relatedBookingId: params.relatedBookingId,
        paymentMethod: params.paymentMethod,
        paymentReference: params.paymentReference,
        receiptNumber: params.receiptNumber,
        promoCode: params.promoCode,
        discountAmount: params.discountAmount,
        profile,
        userId: firebaseUser.uid,
        partnerAccount: matchedPartner || null,
        commissionsRegistry: registries.commissions,
      });
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } finally {
      setServiceLoading(false);
    }
  };

  const handleCreateProvider = async (input: {
    destinationId: string;
    name: string;
    category: ServiceProvider['category'];
    offerType?:string;
    area?: string;
    image?: string;
    priceRate: string;
    priceAmount: number;
    description: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error('verified-session-required');
    }
    await createServiceProviderListing(input, firebaseUser.uid, isAdmin);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCompleteTicket = async (ticket: ServiceTicket) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите и подтвердите почту.', 'Sign in and verify your email.'));
    const matchingInvoice = invoices.find((inv) => inv.referenceId === ticket.id);
    await completeServiceOrderAndReleaseEscrow({
      ticket,
      invoice: matchingInvoice,
      actingUid: firebaseUser.uid,
      isAdmin,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleReleaseBookingEscrow = async (booking: BookingRecord) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите и подтвердите почту.', 'Sign in and verify your email.'));
    const matchingInvoice = invoices.find((inv) => inv.referenceId === booking.id);
    await releaseBookingEscrow(booking, matchingInvoice, firebaseUser.uid, isAdmin);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleSettleInvoice = async (params: {
    invoice: Invoice;
    paymentMethod: PaymentMethodId;
    paymentReference: string;
    receiptNumber: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите и подтвердите почту.', 'Sign in and verify your email.'));
    await settleUnpaidInvoice({
      ...params,
      actingUid: firebaseUser.uid,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const requestRefundReference = (invoice?: Invoice) => {
    if (invoice?.status !== 'escrow' || !offlinePayment(invoice.paymentMethod)) return;
    if (!isAdmin) throw new Error(t('Обратитесь к администратору для возврата.', 'Contact the administrator for a refund.'));
    const reference = window.prompt(t(
      'Укажите номер фактически выполненного возврата. Эта запись не переводит деньги.',
      'Enter the reference of a completed refund. Recording it does not transfer money.'
    ))?.trim();
    if (!reference || !/^[A-Za-z0-9 ./_:-]{4,128}$/.test(reference)) {
      throw new Error(t('Возврат не записан. Нужен номер из 4–128 символов.', 'Refund not recorded. A reference of 4–128 characters is required.'));
    }
    return reference;
  };

  const handleCancelBookingRefund = async (params: {
    booking: BookingRecord;
    invoice?: Invoice;
    reason?: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите и подтвердите почту.', 'Sign in and verify your email.'));
    const matchingInvoice =
      params.invoice || invoices.find((inv) => inv.referenceId === params.booking.id);
    await cancelBookingAndProcessRefund({
      booking: params.booking,
      invoice: matchingInvoice,
      reason: params.reason,
      refundReference: requestRefundReference(matchingInvoice),
      actingUid: firebaseUser.uid,
      isAdmin,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleReleaseOrRefundInvoice = async (params: {
    invoice: Invoice;
    nextStatus: 'paid' | 'refunded';
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите и подтвердите почту.', 'Sign in and verify your email.'));
    await issueInvoiceRefundOrRelease({
      invoice: params.invoice,
      nextStatus: params.nextStatus,
      refundReference: params.nextStatus === 'refunded' ? requestRefundReference(params.invoice) : undefined,
      actingUid: firebaseUser.uid,
      isAdmin,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleSubmitInvestmentInquiry = async (params: {
    property: InvestmentProperty;
    customBudget: number;
    occupancyProjection: number;
    adrProjection: number;
    projectedNetYield: number;
    notes?: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (!firebaseUser?.emailVerified) await handleSignIn();
      throw new Error(t('Заявка не отправлена. Проверьте вход и повторите.', 'Request not sent. Check sign-in and retry.'));
    }
    await createInvestmentInquiry({
      ...params,
      profile,
      userId: firebaseUser.uid,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCreateInvestmentProperty = async (input: {
    destinationId: string;
    title: string;
    area: string;
    purchasePrice: number;
    projectedYield: number;
    occupancyRate: number;
    adr: number;
    annualRevenue: number;
    maintenanceCost: number;
    description: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      return;
    }
    await createInvestmentPropertyListing(input, firebaseUser.uid, isAdmin);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleToggleTask = async (task: RelocationTask) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      return;
    }
    await toggleUserRelocationTask(firebaseUser.uid, task);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleAddTask = async (input: {
    destinationId: string;
    title: string;
    category: RelocationTask['category'];
    dueDate: string;
    details: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      return;
    }
    await addUserRelocationTask(firebaseUser.uid, input);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCreateWorkOrder = async (params: {
    stayId: string;
    propertyTitle: string;
    destinationId: string;
    task: string;
    priority: WorkOrder['priority'];
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    await createWorkOrder({
      ...params,
      ownerId: firebaseUser.uid,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCompleteWorkOrder = async (workOrderId: string) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    await completeWorkOrder(workOrderId);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleToggleOtaSync = async (
    stay: StayListing,
    channel: 'airbnb' | 'booking' | 'expedia'
  ) => {
    const current = stay.otaSync || { airbnb: true, booking: false, expedia: true };
    await updateStayOtaSync(stay.id, {
      ...current,
      [channel]: !current[channel],
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleModerateListing = async (
    collectionName:
      | 'stays'
      | 'serviceProviders'
      | 'investmentProperties'
      | 'charters'
      | 'properties'
      | 'catalogOfferings',
    docId: string,
    status: ApprovalStatus
  ) => {
    await moderateListing(collectionName, docId, status);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpdateInquiryStatus = async (
    inquiryId: string,
    status: InvestmentInquiry['status'],
    propertyId?: string
  ) => {
    await updateInvestmentInquiryStatus(inquiryId, status, propertyId);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpdateLeadStage = async (
    leadId: string,
    stage: CrmLead['pipelineStage']
  ) => {
    await updateCrmLeadPipelineStage(leadId, stage);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpdateIdentity = async (fields: {
    name: string;
    email: string;
    phone: string;
    nationality: string;
    preferredLanguages: string[];
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    await updateUserIdentityProfile(firebaseUser.uid, fields);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpdatePreferences = async (preferences: UserPreferences) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    await updateUserPreferences(firebaseUser.uid, preferences);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCreateEnquiry = async (params: {
    enquiryType: EnquiryType;
    subjectTitle: string;
    propertyId?: string;
    propertyCode?: string;
    unitName?: string;
    serviceId?: string;
    situationCategory?: LifeSituationCategoryId;
    urgency?: SituationUrgency;
    relatedBookingId?: string;
    targetOwnerId?: string;
    partnerId?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    checkInDate?: string;
    checkOutDate?: string;
    guests?: number;
    message: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error(t('Заявка не отправлена. Войдите, подтвердите почту и повторите отправку.', 'Enquiry not sent. Sign in, verify your email and submit again.'));
    }
    const current = profile?.userId === firebaseUser.uid ? profile : null;
    await createCustomerEnquiry({
      ...params,
      userId: firebaseUser.uid,
      destinationId: activeDestinationId,
      clientName: params.clientName || current?.name || firebaseUser.displayName || 'Guest',
      clientEmail: params.clientEmail || current?.email || firebaseUser.email || '',
      clientPhone: params.clientPhone || current?.phone || '',
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleReplyEnquiry = async (params: {
    enquiryId: string;
    status: CustomerEnquiry['status'];
    adminReply?: string;
  }) => {
    if (!firebaseUser || !isAdmin) return;
    await replyToCustomerEnquiry(params);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleAppendEnquiryMessage = async (params: {
    enquiryId: string;
    text: string;
    nextStatus?: CustomerEnquiry['status'];
    attachments?: Array<{ name: string; url: string }>;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) throw new Error('Verified account required');
    const targetEnq = enquiries.find((e) => e.id === params.enquiryId);
    const senderRole: 'client' | 'admin' | 'partner' = isAdmin
      ? 'admin'
      : targetEnq?.targetOwnerId === firebaseUser.uid
        ? 'partner'
        : 'client';
    await appendEnquiryMessage({
      enquiryId: params.enquiryId,
      senderRole,
      senderName: profile.name || firebaseUser.displayName || 'Member',
      text: params.text,
      nextStatus: params.nextStatus,
      attachments: params.attachments,
    });
    // The live enquiry subscription delivers the new message; no full reload needed.
  };

  const handleCreateReview = async (params: {
    targetType: ReviewRecord['targetType'];
    targetId: string;
    targetTitle: string;
    destinationId: string;
    referenceType: ReviewRecord['referenceType'];
    referenceId: string;
    rating: number;
    comment: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) return;
    await createVerifiedReview({
      ...params,
      userId: firebaseUser.uid,
      authorName: profile.name || firebaseUser.displayName || 'Guest',
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleToggleRole = async (role: PlatformRole) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) return;
    await toggleProfileRole(firebaseUser.uid, role, profile.activeRoles, isAdmin);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUploadKycDoc = async (
    docType: string,
    fileName: string,
    fileSize: string,
    notes?: string,
    file?: { storagePath: string; downloadUrl: string; contentType: string }
  ) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    await uploadKycDoc(firebaseUser.uid, docType, fileName, fileSize, notes, file);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleApproveKycDoc = async (targetUid: string, docId: string) => {
    if (!firebaseUser || !isAdmin) return;
    await approveKycDoc(targetUid, docId);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleRejectKycDoc = async (targetUid: string, docId: string, notes: string) => {
    if (!firebaseUser || !isAdmin) return;
    await rejectKycDoc(targetUid, docId, notes);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleSaveDestination = async (config: DestinationConfig) => {
    await saveDestinationPreset(config);
    await loadWorkspaceData(firebaseUser, config.id);
  };

  const handleSaveCurrencies = async (items: CanonicalCurrencyEntry[]) => {
    if (!firebaseUser || !isAdmin) return;
    await saveCanonicalCurrenciesRegistry(items);
    syncCanonicalCurrencies(items);
    setRegistries((prev) => ({ ...prev, currencies: items }));
  };

  const handleSaveTaxonomies = async (payload: CanonicalTaxonomiesRegistry) => {
    if (!firebaseUser || !isAdmin) return;
    await saveCanonicalTaxonomiesRegistry(payload);
    setRegistries((prev) => ({ ...prev, taxonomies: payload }));
  };

  const handleSaveCommissions = async (payload: CanonicalCommissionsRegistry) => {
    if (!firebaseUser || !isAdmin) return;
    await saveCanonicalCommissionsRegistry(payload);
    setRegistries((prev) => ({ ...prev, commissions: payload }));
  };

  const handleSubmitPartnerApplication = async (input: {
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
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error(t("Войдите и повторите отправку.", "Sign in and submit again."));
    }
    await submitPartnerApplication({
      ...input,
      userId: firebaseUser.uid,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const market = useMemo(() => {
    const published = (r: {destinationId: string; approvalStatus: string}) =>
      r.destinationId === activeDestinationId && r.approvalStatus === 'approved';
    const ratings = new Map<string, {sum: number; count: number}>();
    for (const review of reviews) {
      if (review.targetType !== 'property') continue;
      const prior = ratings.get(review.targetId) ?? {sum: 0, count: 0};
      ratings.set(review.targetId, {sum: prior.sum + review.rating, count: prior.count + 1});
    }
    const projects = propertyComplexes.filter(published).map(project => {
      const totals = ratings.get(project.id);
      return {...project, rating: totals ? totals.sum / totals.count : 0};
    });
    const sales = projects.filter(saleProject);
    const offerings = catalogOfferings.filter(published);
    const verticals = new Set(catalogVerticals.filter(experienceVertical).map(v => v.id));
    const tours = offerings.filter(o => verticals.has(o.verticalId));
    const services = serviceOfferings(offerings, catalogVerticals, activeDestinationId);
    const providers = uniqueProviders(serviceProviders.filter(published), services, activeDestinationId);
    const fleet = charters.filter(published);
    const cars = fleet.filter(c => c.category === 'car');
    const yachts = fleet.filter(c => c.category === 'yacht');
    return {projects, sales, tours, services, providers, fleet, cars, yachts};
  }, [propertyComplexes, catalogOfferings, catalogVerticals, charters, serviceProviders, activeDestinationId, reviews]);

  const searchSources = useMemo<SearchSources>(() => ({
    verticals: catalogVerticals,
    complexes: market.projects, stays: [], investments: [],
    offerings: [...market.tours, ...market.services],
    serviceIds: new Set(market.services.map(o => o.id)),
    saleIds: new Set(market.sales.map(o => o.id)),
    charters: market.fleet, providers: market.providers, situations: LIFE_SITUATIONS_CATALOG,
  }), [market,catalogVerticals]);

  const marketplaceStats = useMemo(() => {
    const {projects, sales, tours, services, providers, cars, yachts} = market;
    const min = (values: number[]) => values.reduce<number | undefined>(
      (best, n) => n > 0 && (best === undefined || n < best) ? n : best, undefined);
    return {
      stays: { count: projects.length, fromUsd: min(projects.map(c => c.minPricePerNight)), unit: 'night' as const },
      experiences: { count: tours.length + yachts.length, fromUsd: min([...tours.map(o => o.priceAmount), ...yachts.map(c => c.pricePerDay)]), unit: 'item' as const },
      services: { count: services.length + providers.length + cars.length, fromUsd: min([...services.map(o => o.priceAmount), ...providers.map(p => p.priceAmount), ...cars.map(c => c.pricePerDay)]), unit: 'item' as const },
      situations: { count: LIFE_SITUATIONS_CATALOG.length },
      investments: { count: sales.length, fromUsd: min(sales.map(c => c.minSalePrice)), unit: 'total' as const },
    };
  }, [market]);

  /** One router for every search entry point: hero tabs, "see all" and result clicks. */
  const routeHeroSearch = (payload: HeroSearchPayload) => {
    nextSearch.current = payload;
    const stamp = { query: payload.query, timestamp: payload.timestamp };
    if (payload.marketMode === 'buy') {
      setInvestmentSection('all');
      setHeroBuySearch({ ...stamp, criteria: payload.buy });
      setActiveTab('investments');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (payload.marketMode === 'experiences') {
      setExperienceVerticalFilter('all');
      setHeroExpSearch({ ...stamp, guests: payload.guests, date: payload.checkInDate || undefined });
      setActiveTab('experiences');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (payload.marketMode === 'services') {
      setServiceCategoryFilter(payload.serviceGroup ? (`group:${payload.serviceGroup}` as typeof serviceCategoryFilter) : 'All');
      setHeroServiceSearch(stamp);
      setActiveTab('services');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setRealEstateView('listings');
      setRealEstateDealIntent('all');
      setActiveProjectId(null);
      setHeroSearchRequest({ ...payload, marketMode: 'rent' });
      setActiveTab('stays');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleUpdatePartnerAccount = async (params: {
    partnerId: string;
    status: PartnerAccount['status'];
    verificationTier: PartnerAccount['verificationTier'];
    commissionOverridePct?: number | null;
    adminNotes?: string;
    assignListings?: ListingAssignment[];
  }) => {
    if (!firebaseUser || !isAdmin) return;
    await updatePartnerAccountAdmin(params);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpsertPromotion = async (
    promo: Omit<PlatformPromotion, 'id'> & { id?: string }
  ) => {
    if (!firebaseUser || !isAdmin) return;
    await upsertPromotion(promo);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleDeletePromotion = async (promoId: string) => {
    if (!firebaseUser || !isAdmin) return;
    await deletePromotion(promoId);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleConfirmPartnerBooking = async (params: {
    bookingId: string;
    decision: 'available' | 'unavailable';
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error('Sign in required');
    await confirmPartnerCalendarBooking(params);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleSelectPromo = (promo: PlatformPromotion) => {
    if (promo.targetType === 'property') {
      setActiveTab('stays');
      if (promo.targetId) {
        const matched = propertyComplexes.find((c) => c.id === promo.targetId);
        if (matched) {
          setRealEstateView('projects');
          setActiveProjectId(matched.id);
          return;
        }
      }
      setRealEstateView('listings');
      setActiveProjectId(null);
      return;
    }
    if (promo.targetType === 'experience') {
      setActiveTab('experiences');
      return;
    }
    if (promo.targetType === 'service') {
      setActiveTab('services');
      return;
    }
    setActiveTab('stays');
  };

  const handleSaveOnboardingProfile = async (params: {
    name: string;
    email: string;
    nationality: string;
    role: PlatformRole;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) return;
    await updateUserIdentityProfile(firebaseUser.uid, {
      name: params.name,
      email: params.email,
      phone: profile.phone,
      nationality: params.nationality,
      preferredLanguages: profile.preferredLanguages,
    });
    await switchUserActiveRole(firebaseUser.uid, params.role, profile.activeRoles, isAdmin);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleQuizComplete = (results: {
    role: PlatformRole;
    visaType: VisaType;
    budget: number;
    withKids: boolean;
    servicesNeeded: string[];
  }) => {
    setVisaType(results.visaType);
    void handleRoleSwitch(results.role);
    setShowQuiz(false);
  };

  const activeDestination = destinations.find((d) => d.id === activeDestinationId);
  const rawDestinationName = activeDestination ? activeDestination.name : 'Phuket';
  const rawDestinationCountry = activeDestination ? activeDestination.country : 'Thailand';
  const activeDestinationName = localizeDestinationName(
    activeDestinationId,
    rawDestinationName,
    lang
  );
  const activeDestinationCountry = localizeDestinationCountry(
    activeDestinationId,
    rawDestinationCountry,
    lang
  );

  // Sync URL query params & dynamic SEO / GEO document head metadata
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    params.set('dest', activeDestinationId);
    params.set('lang', lang);
    params.set('role', activeRole);
    params.set('tab', activeTab);
    if (activeTab === 'services' && serviceCategoryFilter !== 'All') {
      params.set('svc', serviceCategoryFilter);
    } else {
      params.delete('svc');
    }
    if (activeTab === 'situations' && situationCategoryFilter !== 'all') {
      params.set('sit', situationCategoryFilter);
    } else {
      params.delete('sit');
    }
    if (activeTab === 'stays' && realEstateView === 'projects') {
      params.set('view', 'projects');
    } else {
      params.delete('view');
    }
    if (activeTab === 'stays' && realEstateDealIntent && realEstateDealIntent !== 'all') {
      params.set('reMode', realEstateDealIntent);
    } else {
      params.delete('reMode');
    }
    if (activeTab === 'stays' && activeProjectId) {
      params.set('project', activeProjectId);
    } else {
      params.delete('project');
    }
    if (activeTab === 'experiences' && experienceVerticalFilter !== 'all') {
      params.set('exp', experienceVerticalFilter);
    } else {
      params.delete('exp');
    }
    if (activeTab === 'investments') {
      params.set('inv', investmentSection);
    } else {
      params.delete('inv');
    }
    if(new URLSearchParams(location.search).get('demo')==='1')params.set('demo','1');
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    // A new page (tab or project) gets its own history entry so Back works;
    // filter tweaks only replace the current one.
    const pageKey = `${activeTab}|${activeTab === 'stays' && activeProjectId || ''}`;
    if (lastPageKeyRef.current && lastPageKeyRef.current !== pageKey && !restoringHistoryRef.current) {
      const search = searchForNewPage(window.history.state, pageKey, nextSearch.current);
      window.history.pushState({ pageKey, search }, '', nextUrl);
      // A fresh navigation must agree with a reload of the same history entry.
      if (search?.marketMode !== 'rent') setHeroSearchRequest(null);
      if (search?.marketMode !== 'buy') setHeroBuySearch(null);
      if (search?.marketMode !== 'experiences') setHeroExpSearch(null);
      if (search?.marketMode !== 'services') setHeroServiceSearch(null);
    } else {
      window.history.replaceState({ ...window.history.state, pageKey, search: nextSearch.current ?? window.history.state?.search }, '', nextUrl);
    }
    nextSearch.current = undefined;
    if (lastPageKeyRef.current !== pageKey) {
      track('tab_view', { tab: activeTab, destination: activeDestinationId });
      if (activeProjectId) track('project_view', { project: activeProjectId });
    } else {
      // Same page, different filters: report which filters are set, so we learn which ones are used.
      const filterKeys = ['svc', 'sit', 'view', 'reMode', 'exp', 'inv'].filter((k) => params.has(k));
      const filterSig = filterKeys.map((k) => `${k}=${params.get(k)}`).join('&');
      if (filterSig && filterSig !== lastFilterSigRef.current) track('filter_apply', { tab: activeTab, filter: filterSig });
      lastFilterSigRef.current = filterSig;
    }
    lastPageKeyRef.current = pageKey;
    restoringHistoryRef.current = false;

    const { title: nextTitle, description: nextDesc } = pageMeta(
      activeTab as MetaTab,
      lang,
      activeDestinationName,
      activeDestinationCountry
    );
    document.title = nextTitle;

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', nextDesc);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', nextTitle);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', nextDesc);
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    const publicParams = new URLSearchParams();
    if (activeTab !== 'home') publicParams.set('tab', activeTab);
    if (activeTab === 'stays' && activeProjectId) publicParams.set('project', activeProjectId);
    if (activeDestinationId !== 'phuket') publicParams.set('dest', activeDestinationId);
    const publicUrl = (locale: string) => {
      publicParams.set('lang', locale);
      return `${window.location.origin}/?${publicParams}`;
    };
    canonical.setAttribute('href', publicUrl(lang));
    document.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]').forEach(link => {
      if (['ru', 'en'].includes(link.hreflang)) link.href = publicUrl(link.hreflang);
    });
  }, [
    activeDestinationId,
    activeDestinationName,
    activeDestinationCountry,
    lang,
    activeRole,
    activeTab,
    serviceCategoryFilter,
    situationCategoryFilter,
    realEstateView,
    realEstateDealIntent,
    activeProjectId,
    experienceVerticalFilter,
    investmentSection,
  ]);

  if (dbLoading && activeTab !== 'home') {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex flex-col items-center justify-center p-6 text-center text-[#14171A]">
        <RotateCw className="w-7 h-7 text-[#0F4C4C] animate-spin mb-4" strokeWidth={1.75} />
        <h2 className="text-panel">
          {t('Открываем каталог', 'Preparing your concierge')}
        </h2>
        <p className="text-sm text-[#5E666E] mt-1">
          {t(
            'Собираем виллы, яхты и сервисы — это займёт пару секунд…',
            'Loading residences, yachts, and on-island specialists...'
          )}
        </p>
      </div>
    );
  }

  const activeExperienceVerticals = catalogVerticals.filter(
    experienceVertical
  );

  const hasOperatorOrPartnerAccess =
    isAdmin ||
    partnerAccounts.some((p) => p.userId === firebaseUser?.uid) ||
    Boolean(
      profile?.activeRoles?.some((r) =>
        ['owner', 'provider', 'crm', 'finance'].includes(r)
      )
    );

  const primaryNavItems: {
    id: AppTab;
    label: string;
    hasSubmenu?: 'stays' | 'experiences' | 'services' | 'situations' | 'investments';
  }[] = [
    { id: 'stays', label: t('Аренда', 'Stays'), hasSubmenu: 'stays' },
    { id: 'experiences', label: t('Впечатления', 'Experiences'), hasSubmenu: 'experiences' },
    { id: 'services', label: t('Услуги', 'Services'), hasSubmenu: 'services' },
    { id: 'situations', label: t('Особые ситуации', 'Expat Life'), hasSubmenu: 'situations' },
    { id: 'investments', label: t('Покупка и ROI', 'Buy & ROI'), hasSubmenu: 'investments' },
  ];

  const perspectiveRoles: { id: PlatformRole; label: string }[] = [
    { id: 'tourist', label: t('Турист', 'Tourist') },
    { id: 'expat', label: t('Экспат', 'Expat') },
    { id: 'investor', label: t('Инвестор', 'Investor') },
    { id: 'owner', label: t('Владелец', 'Owner') },
    { id: 'provider', label: t('Партнёр', 'Provider') },
    ...(isAdmin ? [{ id: 'admin' as PlatformRole, label: t('Админ', 'Admin') }] : []),
  ];

  const emptyMarket = (activeTab === 'services' || activeTab === 'experiences' ||
    activeTab === 'investments' || activeTab === 'stays') && marketplaceStats[activeTab].count === 0;
  const catalogNotice = preview ? (
    <p role="status" className="p-3 text-center">{t('Демонстрационный каталог', 'Demo catalog')}</p>
  ) : catalogError ? (
    <div role="alert" className="p-3 text-center">
      {t('Каталог временно недоступен.', 'Catalog temporarily unavailable.')}
      <button className="ml-3 underline" onClick={() => void loadWorkspaceData(firebaseUser, activeDestinationId)}>
        {t('Повторить', 'Retry')}
      </button>
    </div>
  ) : emptyMarket ? (
    <div role="status" className="mb-5 rounded-2xl border border-teal-900/15 bg-teal-50 p-4 text-sm text-teal-950">
      <p className="font-semibold">{t(
        `${activeDestinationName} · В этом разделе пока нет опубликованных предложений.`,
        `${activeDestinationName} · No listings have been published here yet.`
      )}</p>
      {isAdmin && <p className="mt-2">{t(
        'Проверьте направление, категорию и статус модерации в кабинете администратора.',
        'Check the destination, category and approval status in your admin workspace.'
      )}</p>}
      <button type="button" className="mt-2 min-h-11 rounded-xl bg-teal-900 px-4 font-medium text-white"
        onClick={() => {setActiveTab('home'); window.scrollTo(0,0);}}>
        {t('Другие разделы','Explore other categories')}
      </button>
    </div>
  ) : null;

  const userInitials = (profile?.name || firebaseUser?.displayName || 'G')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#FAF8F4] text-[#14171A] font-sans flex flex-col overflow-x-hidden">
        {/* SINGLE UNIFIED STICKY HEADER (3-Zone Contract with Structured Submenus) */}
        <header className="sticky top-0 z-40 bg-[#FAF8F4]/92 backdrop-blur-xl border-b border-[#14171A]/[0.08]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-1 sm:gap-6">
            {/* Zone 1: Clean single-line brand wordmark */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setActiveProjectId(null);
                setOpenNavMenu(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="font-display font-extrabold text-sm min-[380px]:text-base sm:text-lg tracking-tight text-[#14171A] hover:text-[#0F4C4C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              One-Stop Abroad
            </button>

            {/* Zone 2: Clean single-line navigation links + structured dropdown submenus */}
            <nav
              ref={navMenuRef}
              className="hidden lg:flex items-center gap-5"
              aria-label={t('Основная навигация', 'Primary navigation')}
            >
              {primaryNavItems.map((item) => {
                const isActive = activeTab === item.id;
                const menuKey = item.hasSubmenu;
                const isMenuOpen = Boolean(menuKey && openNavMenu === menuKey);

                return (
                  <div
                    key={item.id}
                    className="relative flex items-center"
                    onMouseEnter={() => {
                      if (menuKey) setOpenNavMenu(menuKey);
                    }}
                    onMouseLeave={() => {
                      if (menuKey) setOpenNavMenu((prev) => (prev === menuKey ? null : prev));
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        if (item.id === 'stays') {
                          setActiveProjectId(null);
                        }
                        if (item.id === 'services') {
                          setServiceCategoryFilter('All');
                        }
                        if (item.id === 'experiences') {
                          setExperienceVerticalFilter('all');
                        }
                        if (item.id === 'situations') {
                          setSituationCategoryFilter('all');
                        }
                        setOpenNavMenu(null);
                      }}
                      className={`relative py-6 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                        isActive ? 'text-[#0F4C4C] font-semibold' : 'text-[#5E666E] hover:text-[#14171A]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {menuKey && (
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${
                            isMenuOpen ? 'rotate-180 text-[#0F4C4C]' : 'opacity-65'
                          }`}
                          strokeWidth={1.75}
                        />
                      )}
                      <span
                        className={`absolute inset-x-0 bottom-0 h-[2px] bg-[#0F4C4C] transition-transform duration-200 origin-left ${
                          isActive ? 'scale-x-100' : 'scale-x-0'
                        }`}
                      />
                    </button>

                    <AnimatePresence>
                      {menuKey && isMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.98 }}
                          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                          className={`absolute top-full -mt-1 bg-white border border-[#14171A]/[0.1] rounded-2xl shadow-[0_20px_48px_rgba(20,23,26,0.14)] p-2 z-50 text-xs ${
                            menuKey === 'situations' ? '-left-20 w-[440px]' : 'left-0 w-72'
                          }`}
                        >
                          {menuKey === 'stays' && (
                            <div className="space-y-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('stays');
                                  setActiveProjectId(null);
                                  setRealEstateView('listings');
                                  setRealEstateDealIntent('rent_short');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                              >
                                <div className="font-semibold text-[#14171A]">
                                  {t('Жильё для отпуска', 'Holiday Stays & Villas')}
                                </div>
                                <div className="text-[11px] text-[#5E666E]">
                                  {t('Посуточная аренда, отели и виллы с сервисом', 'Nightly hotels, resorts & serviced villas')}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('stays');
                                  setActiveProjectId(null);
                                  setRealEstateView('listings');
                                  setRealEstateDealIntent('rent_long');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                              >
                                <div className="font-semibold text-[#14171A]">
                                  {t('Долгосрочная аренда', 'Long-Term Leases')}
                                </div>
                                <div className="text-[11px] text-[#5E666E]">
                                  {t('Договор на 1–12 месяцев и помощь с переездом', 'Monthly contracts 1–12 mos & family leases')}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('stays');
                                  setActiveProjectId(null);
                                  setRealEstateView('projects');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                              >
                                <div className="font-semibold text-[#14171A]">
                                  {t('Жилые комплексы', 'Featured Rental Complexes')}
                                </div>
                                <div className="text-[11px] text-[#5E666E]">
                                  {t('Планировки, расположение и свободные квартиры', 'Project directory with floorplans & amenities')}
                                </div>
                              </button>
                              <div className="h-px bg-[#14171A]/[0.07] my-1" />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('stays');
                                  setActiveProjectId(null);
                                  setRealEstateView('listings');
                                  setRealEstateDealIntent('all');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl text-left font-semibold text-[#0F4C4C] hover:bg-[#0F4C4C]/[0.06] transition-colors cursor-pointer"
                              >
                                {t('Все объекты на карте →', 'Browse All Rentals →')}
                              </button>
                            </div>
                          )}

                          {menuKey === 'experiences' && (
                            <div className="space-y-0.5">
                              {activeExperienceVerticals.map((v) => {
                                const ruFallback: Record<string, { title: string; desc: string }> = {
                                  sea_programs: {
                                    title: 'Морские прогулки, яхты и катамараны',
                                    desc: 'Приватные чартеры, катамараны и острова Пхи-Пхи',
                                  },
                                  shows_events: {
                                    title: 'Шоу, билеты и пляжные клубы',
                                    desc: 'VIP-места на шоу, муай-тай и пляжные клубы',
                                  },
                                  food_culture: {
                                    title: 'Гастрономия, шеф-повар и культура',
                                    desc: 'Шеф на виллу, гастро-туры и мастер-классы',
                                  },
                                  wellness_nature: {
                                    title: 'Велнес, гольф и заповедная природа',
                                    desc: 'Заповедники слонов, гольф и спа с выездом',
                                  },
                                };
                                const fb = ruFallback[v.id] || ruFallback[v.slug];
                                return (
                                  <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => {
                                      setActiveTab('experiences');
                                      setExperienceVerticalFilter(v.id);
                                      setOpenNavMenu(null);
                                    }}
                                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                                  >
                                    <div className="font-semibold text-[#14171A]">
                                      {lang === 'ru' ? v.titleRu || fb?.title || v.title : v.title}
                                    </div>
                                    <div className="text-[11px] text-[#5E666E] line-clamp-1">
                                      {lang === 'ru' ? v.descriptionRu || fb?.desc || v.description : v.description}
                                    </div>
                                  </button>
                                );
                              })}
                              <div className="h-px bg-[#14171A]/[0.07] my-1" />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('experiences');
                                  setExperienceVerticalFilter('all');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl text-left font-semibold text-[#0F4C4C] hover:bg-[#0F4C4C]/[0.06] transition-colors cursor-pointer"
                              >
                                {t('Все впечатления и яхты →', 'All Experiences & Yachts →')}
                              </button>
                            </div>
                          )}

                          {menuKey === 'services' && (
                            <div className="space-y-0.5">
                              {SERVICE_GROUPS_META.map((grp) => (
                                <button
                                  key={grp.id}
                                  type="button"
                                  onClick={() => {
                                    setActiveTab('services');
                                    setServiceCategoryFilter(`group:${grp.id}`);
                                    setOpenNavMenu(null);
                                  }}
                                  className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                                >
                                  <div className="font-semibold text-[#14171A]">
                                    {t(grp.labelRu, grp.labelEn)}
                                  </div>
                                  <div className="text-[11px] text-[#5E666E]">
                                    {t(grp.subtitleRu, grp.subtitleEn)}
                                  </div>
                                </button>
                              ))}
                              <div className="h-px bg-[#14171A]/[0.07] my-1" />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('services');
                                  setServiceCategoryFilter('All');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl text-left font-semibold text-[#0F4C4C] hover:bg-[#0F4C4C]/[0.06] transition-colors cursor-pointer"
                              >
                                {t('Все сервисы и команда →', 'All Island Services & Crew →')}
                              </button>
                            </div>
                          )}

                          {menuKey === 'situations' && (
                            <div className="space-y-1">
                              <div className="grid grid-cols-2 gap-1">
                                {LIFE_SITUATION_CATEGORIES.map((cat) => {
                                  const Icon = cat.icon;
                                  return (
                                    <button
                                      key={cat.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveTab('situations');
                                        setSituationCategoryFilter(cat.id);
                                        setOpenNavMenu(null);
                                      }}
                                      className="px-3 py-2 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer flex items-start gap-2"
                                    >
                                      <Icon
                                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                                          cat.id === 'emergency_24_7'
                                            ? 'text-[#C53030]'
                                            : 'text-[#0F4C4C]'
                                        }`}
                                      />
                                      <div className="min-w-0">
                                        <div className="font-semibold text-[#14171A] truncate">
                                          {lang === 'ru' ? cat.labelRu : cat.labelEn}
                                        </div>
                                        <div className="text-[10px] text-[#5E666E] line-clamp-1">
                                          {lang === 'ru' ? cat.subtitleRu : cat.subtitleEn}
                                        </div>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="h-px bg-[#14171A]/[0.07] my-1" />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('situations');
                                  setSituationCategoryFilter('all');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl text-left font-semibold text-[#0F4C4C] hover:bg-[#0F4C4C]/[0.06] transition-colors cursor-pointer"
                              >
                                {t('Все особые ситуации →', 'Explore All Expat Life Situations →')}
                              </button>
                            </div>
                          )}

                          {menuKey === 'investments' && (
                            <div className="space-y-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('investments');
                                  setInvestmentSection('new_builds');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                              >
                                <div className="font-semibold text-[#14171A]">
                                  {t('Новостройки', 'New Builds (Off-Plan)')}
                                </div>
                                <div className="text-[11px] text-[#5E666E]">
                                  {t('Этапы стройки, EIA, рассрочка и квота Freehold', 'Construction stages, EIA status & payment schedules')}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('investments');
                                  setInvestmentSection('resale');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                              >
                                <div className="font-semibold text-[#14171A]">
                                  {t('Вторичное жильё', 'Resale Properties')}
                                </div>
                                <div className="text-[11px] text-[#5E666E]">
                                  {t('Готовые виллы и апартаменты с подтверждённой доходностью', 'Title-ready villas & condos with audited yield')}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('investments');
                                  setInvestmentSection('developers');
                                  setOpenNavMenu(null);
                                }}
                                className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                              >
                                <div className="font-semibold text-[#14171A]">
                                  {t('Застройщики', 'Vetted Developers')}
                                </div>
                                <div className="text-[11px] text-[#5E666E]">
                                  {t('Проверенные застройщики и их сданные объекты', 'Track record, delivered units & live projects')}
                                </div>
                              </button>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </nav>

            {/* Zone 3: Trip Bundle Bag + Unified Account & Workspace Popover */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setBundleDrawerOpen(true)}
                aria-label={t('Открыть единый маршрут поездки', 'Open Trip Bundle Bag')}
                className={`relative inline-flex items-center justify-center min-h-11 min-w-11 gap-2 px-3 py-2 rounded-full border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  bundleItems.length > 0
                    ? 'bg-[#0F4C4C] text-white border-[#0F4C4C] shadow-xs hover:bg-[#0B3A3A]'
                    : 'bg-white text-[#14171A] border-[#14171A]/[0.12] hover:border-[#0F4C4C]/40'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span className="hidden md:inline">
                  {t('Маршрут', 'Trip Bag')}
                </span>
                {bundleItems.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[#0F4C4C] text-[10px] font-mono font-bold tabular-nums leading-none">
                    {bundleItems.length}
                  </span>
                )}
                {bundleDiscountPct > 0 && (
                  <span className="hidden sm:inline text-[10px] font-mono font-bold text-[#E9C978]">
                    −{bundleDiscountPct}%
                  </span>
                )}
              </button>

              <span className="hidden sm:inline-flex">
                <HeaderCurrencySelect destination={activeDestination} />
              </span>

              {liveUid && (
                <NotificationInbox
                  uid={liveUid}
                  notifications={notifications}
                  onOpen={() => setActiveTab('crm-profile')}
                />
              )}

              {!firebaseUser && (
                <button type="button" onClick={handleSignIn} disabled={signingIn}
                  aria-label={t('Войти через Google', 'Sign in with Google')}
                  aria-busy={signingIn}
                  className="sm:hidden inline-flex min-h-11 items-center justify-center rounded-full bg-[#0F4C4C] px-3 text-sm font-semibold text-white disabled:opacity-70">
                  {signingIn ? t('Вход…', 'Wait…') : t('Войти', 'Sign in')}
                </button>
              )}
              <div ref={accountMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-label={isAuthenticated
                    ? t('Меню и личный кабинет', 'Menu & account')
                    : t('Меню и вход', 'Menu & Sign In')}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center justify-center min-h-11 min-w-11 gap-1 sm:gap-2.5 px-2 sm:pl-3.5 py-1.5 bg-white border border-[#14171A]/[0.12] hover:border-[#0F4C4C]/40 rounded-full shadow-[0_1px_4px_rgba(20,23,26,0.06)] transition-all cursor-pointer whitespace-nowrap"
                >
                  {accountMenuOpen ? (
                    <X className="w-4 h-4 text-[#14171A]" strokeWidth={1.75} />
                  ) : (
                    <Menu className="w-4 h-4 text-[#14171A]" strokeWidth={1.75} />
                  )}
                  <span className="text-xs font-semibold text-[#14171A] hidden sm:inline">
                    {isAuthenticated
                      ? profile?.name?.split(' ')[0] || t('Кабинет', 'Account')
                      : t('Меню и вход', 'Menu & Sign In')}
                  </span>
                  <span className={`w-7 h-7 rounded-full bg-[#0F4C4C] text-white text-[11px] font-bold items-center justify-center ${isAuthenticated ? "flex" : "hidden sm:flex"}`}>
                    {isAuthenticated ? userInitials : <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  </span>
                </button>

              <AnimatePresence>
                {accountMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 mt-2.5 w-[min(340px,calc(100vw-24px))] sm:w-[348px] max-h-[calc(100dvh-80px)] overflow-y-auto overscroll-contain bg-white border border-[#14171A]/[0.1] rounded-2xl shadow-[0_20px_50px_rgba(20,23,26,0.16)] p-4 space-y-4 z-50 text-xs"
                  >
                    {/* Account Status */}
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#14171A]/[0.08]">
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-[#14171A] truncate">
                          {isAuthenticated
                            ? profile?.name || firebaseUser?.displayName || t('Клиент', 'Guest')
                            : t('Гостевой доступ', 'Guest Mode')}
                        </div>
                        <div className="text-[11px] text-[#5E666E] break-words">
                          {isAuthenticated
                            ? `${firebaseUser?.email}${isAdmin ? ' · Admin' : ''}`
                            : t('Войдите, чтобы видеть брони и заявки', 'Sign in for bookings & My Hub')}
                        </div>
                      </div>
                      {isAuthenticated ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void handleSignOut();
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#14171A]/[0.12] text-[#5E666E] hover:text-[#14171A] hover:bg-[#FAF8F4] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>{t('Выйти', 'Sign Out')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void handleSignIn();
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>{t('Войти', 'Sign In')}</span>
                        </button>
                      )}
                    </div>

                    {/* Workspace Navigation Links */}
                    <div className="grid grid-cols-1 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          if (!isAuthenticated) {
                            void handleSignIn();
                          } else {
                            setActiveTab('crm-profile');
                          }
                        }}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between text-left font-medium transition-colors cursor-pointer ${
                          activeTab === 'crm-profile'
                            ? 'bg-[#0F4C4C]/[0.08] text-[#0F4C4C]'
                            : 'text-[#14171A] hover:bg-[#FAF8F4]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <UserCheck className="w-4 h-4 text-[#0F4C4C]" strokeWidth={1.6} />
                          <span>{t('Личный кабинет', 'My Hub & Bookings')}</span>
                        </span>
                        {profile?.kycStatus === 'verified' && (
                          <span className="text-[11px] font-semibold text-[#157F56]">
                            {t('Профиль подтверждён', 'Verified')}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setActiveTab('situations');
                        }}
                        className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left font-medium transition-colors cursor-pointer ${
                          activeTab === 'situations'
                            ? 'bg-[#0F4C4C]/[0.08] text-[#0F4C4C]'
                            : 'text-[#14171A] hover:bg-[#FAF8F4]'
                        }`}
                      >
                        <LifeBuoy className="w-4 h-4 text-[#0F4C4C]" strokeWidth={1.6} />
                        <span>{t('Особые ситуации', 'Expat Life Situations')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setActiveTab('relocation');
                        }}
                        className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left font-medium transition-colors cursor-pointer ${
                          activeTab === 'relocation'
                            ? 'bg-[#0F4C4C]/[0.08] text-[#0F4C4C]'
                            : 'text-[#14171A] hover:bg-[#FAF8F4]'
                        }`}
                      >
                        <Compass className="w-4 h-4 text-[#0F4C4C]" strokeWidth={1.6} />
                        <span>{t('Визы и релокация', 'Visas & Relocation')}</span>
                      </button>

                      {hasOperatorOrPartnerAccess && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              setActiveTab('consoles');
                            }}
                            className={`w-full px-3 py-2 rounded-xl flex items-center justify-between text-left font-medium transition-colors cursor-pointer ${
                              activeTab === 'consoles'
                                ? 'bg-[#0F4C4C]/[0.08] text-[#0F4C4C]'
                                : 'text-[#14171A] hover:bg-[#FAF8F4]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2.5">
                              <Briefcase className="w-4 h-4 text-[#0F4C4C]" strokeWidth={1.6} />
                              <span>
                                {isAdmin
                                  ? t('Админ-панель и операции', 'Admin & Operations OS')
                                  : t('Кабинет партнёра / владельца', 'Owner & Partner Portal')}
                              </span>
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              setActiveTab('destination-config');
                            }}
                            className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left font-medium transition-colors cursor-pointer ${
                              activeTab === 'destination-config'
                                ? 'bg-[#0F4C4C]/[0.08] text-[#0F4C4C]'
                                : 'text-[#14171A] hover:bg-[#FAF8F4]'
                            }`}
                          >
                            <Settings2 className="w-4 h-4 text-[#0F4C4C]" strokeWidth={1.6} />
                            <span>{t('Реестры, валюты и правила', 'Registries, FX & Rules')}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setActiveTab('become-partner');
                        }}
                        className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left font-medium transition-colors cursor-pointer ${
                          activeTab === 'become-partner'
                            ? 'bg-[#0F4C4C]/[0.08] text-[#0F4C4C]'
                            : 'text-[#14171A] hover:bg-[#FAF8F4]'
                        }`}
                      >
                        <Briefcase className="w-4 h-4 text-[#C89B3C]" strokeWidth={1.6} />
                        <span>{t('Стать партнёром (жильё / сервисы)', 'Become a Partner')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setShowQuiz(true);
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left font-medium text-[#14171A] hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-[#C89B3C]" strokeWidth={1.6} />
                        <span>{t('Составить план переезда', 'Plan Your Move Quiz')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setShowSosModal(true);
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center justify-between text-left font-semibold text-[#C53030] bg-[#FDECEC]/70 hover:bg-[#FDECEC] transition-colors cursor-pointer mt-1"
                      >
                        <span className="inline-flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
                          <span>{t('Экстренная помощь', 'Emergency SOS')}</span>
                        </span>
                      </button>
                    </div>

                    {/* Destination & Preferences */}
                    <div className="pt-3 border-t border-[#14171A]/[0.08] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="menu-territory-select"
                          className="text-[11px] font-semibold text-[#5E666E] inline-flex items-center gap-1.5"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#0F4C4C]" strokeWidth={1.6} />
                          <span>{t('Направление', 'Destination')}</span>
                        </label>
                        <select
                          id="menu-territory-select"
                          value={activeDestinationId}
                          onChange={(e) => {
                            void handleDestinationSwitch(e.target.value);
                          }}
                          className="bg-[#FAF8F4] text-[#14171A] border border-[#14171A]/[0.1] rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
                        >
                          {destinations.map((dest) => (
                            <option key={dest.id} value={dest.id}>
                              {localizeDestinationName(dest.id, dest.name, lang)},{' '}
                              {localizeDestinationCountry(dest.id, dest.country, lang)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#5E666E] inline-flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-[#0F4C4C]" strokeWidth={1.6} />
                          <span>{t('Язык', 'Language')}</span>
                        </span>
                        <div className="inline-flex items-center bg-[#F2EFE9] p-0.5 rounded-lg border border-[#14171A]/[0.08]">
                          {(['ru', 'en'] as const).map((code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => setLang(code)}
                              className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold uppercase transition-colors cursor-pointer ${
                                lang === code
                                  ? 'bg-[#0F4C4C] text-white'
                                  : 'text-[#5E666E] hover:text-[#14171A]'
                              }`}
                            >
                              {code}
                            </button>
                          ))}
                        </div>
                      </div>


                      {hasOperatorOrPartnerAccess && (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold text-[#5E666E] block">
                            {t('Режим просмотра (роль)', 'View perspective')}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {perspectiveRoles.map((role) => {
                              const isRoleActive = activeRole === role.id;
                              return (
                                <button
                                  key={role.id}
                                  type="button"
                                  onClick={() => {
                                    setAccountMenuOpen(false);
                                    void handleRoleSwitch(role.id);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer border ${
                                    isRoleActive
                                      ? 'bg-[#0F4C4C] text-white border-[#0F4C4C]'
                                      : 'bg-[#FAF8F4] text-[#5E666E] border-[#14171A]/[0.08] hover:text-[#14171A]'
                                  }`}
                                >
                                  {role.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Mobile compact nav row */}
          <nav
            className="grid lg:hidden grid-cols-5 gap-1 px-2 pb-1 border-t border-[#14171A]/[0.06]"
            aria-label={t('Мобильная навигация', 'Mobile navigation')}
          >
            {primaryNavItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id === 'stays') setActiveProjectId(null);
                  }}
                  className={`flex min-h-[44px] items-center justify-center px-1 text-center text-[11px] leading-tight font-medium border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#0F4C4C] text-[#0F4C4C] font-semibold'
                      : 'border-transparent text-[#5E666E] hover:text-[#14171A]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        {/* ADMIN INITIALIZATION / AUTH ALERT BANNERS */}
        {authError && (
          <div role="alert" className="fixed bottom-3 left-0 right-0 z-[100] gap-2 rounded-xl shadow-lg bg-[#FDECEC] border-b border-[#C53030]/25 px-6 py-2.5 text-xs text-[#9B2C2C] flex items-center justify-between max-w-7xl mx-auto w-full">
            <span>
              {authError}{' '}
              <button type="button" className="min-h-11 underline font-semibold mr-2" onClick={handleSignIn}>{t('Повторить вход', 'Retry sign-in')}</button>
              <a
                href={`https://wa.me/${ADMIN_WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                WhatsApp
              </a>
            </span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="min-h-11 underline font-medium cursor-pointer"
            >
              {t('Закрыть', 'Dismiss')}
            </button>
          </div>
        )}

        {preview && isAdmin && (!catalogSeeded || fleetNeedsSync) && (
          <div className="bg-[#FDF6E9] border-b border-[#C89B3C]/30 px-6 py-3">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-[#14171A]">
                <ShieldCheck className="w-4 h-4 text-[#A57A22] shrink-0" strokeWidth={1.75} />
                <span>
                  {fleetNeedsSync
                    ? 'New Hotels & Resorts, Experiences, Home Care Services, and 40+ Phuket Team Roster are ready to sync.'
                    : 'Starter destinations, properties, experiences, 40+ staff roster, and investment listings are ready to publish.'}
                </span>
              </div>
              <button
                type="button"
                disabled={seedingCatalog}
                onClick={handleSeedCatalog}
                className="px-4 py-1.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-lg shrink-0 cursor-pointer transition-colors"
              >
                {seedingCatalog
                  ? 'Syncing catalog...'
                  : fleetNeedsSync
                  ? 'Sync New Catalog Modules'
                  : 'Initialize Production Catalog'}
              </button>
            </div>
          </div>
        )}

        {isAdmin && catalogSeeded && (
          <div className="bg-[#F6F7F8] border-b border-[#14171A]/10 px-6 py-3">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-[#14171A]">
                {purgeNote ??
                  t(
                    'Перед внесением реальных данных уберите демонстрационные объекты. Ваши собственные записи удалены не будут.',
                    'Before entering real data, remove the demo objects. Records you added yourself are kept.'
                  )}
              </span>
              <button
                type="button"
                disabled={purgingDemo}
                onClick={handlePurgeDemo}
                className="px-4 py-1.5 bg-white border border-[#C53030]/40 text-[#9B2C2C] hover:bg-[#FDECEC] font-semibold rounded-lg shrink-0 cursor-pointer transition-colors disabled:opacity-50"
              >
                {purgingDemo ? t('Удаляю…', 'Removing…') : t('Удалить демо-каталог', 'Remove demo catalog')}
              </button>
            </div>
          </div>
        )}

        {isAdmin && catalogSeeded && (stays.length + investmentProperties.length > 0 || migrationNote) && (
          <div className="bg-[#EEF4F4] border-b border-[#0F4C4C]/20 px-6 py-3">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-[#14171A]">
                {migrationNote ??
                  t(
                    `Старых записей аренды и инвестиций: ${stays.length + investmentProperties.length}. Их можно перенести в единую модель проектов.`,
                    `${stays.length + investmentProperties.length} legacy stay and investment records can be moved into the unified project model.`
                  )}
              </span>
              {!migrationNote && (
                <button
                  type="button"
                  disabled={migratingLegacy}
                  onClick={handleMigrateLegacy}
                  className="px-4 py-1.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-lg shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                >
                  {migratingLegacy ? t('Переношу…', 'Migrating…') : t('Перенести в единую модель', 'Migrate to unified model')}
                </button>
              )}
            </div>
          </div>
        )}

        {/* MAIN VIEWPORT */}
        <ShelfProvider><main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-9 w-full">
          {(activeTab==='services'||activeTab==='experiences')&&<a className="block w-fit mb-3 text-sm text-teal-900 underline py-2" href={'?tab='+activeTab+'&lang='+lang+(demo?'':'&demo=1')}>{demo?t('Вернуться к предложениям поставщиков','Return to supplier offers'):t('Посмотреть демокаталог','Explore demo catalog')}</a>}
           {['stays','services','experiences','investments','situations','transport','mobility','home'].includes(activeTab)&&(
            <aside aria-label={t('Связь с командой','Contact the team')} className="mb-4 flex flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-teal-950 px-4 text-sm text-white">
              <button type="button" className="font-bold min-h-11 px-2 text-red-100" onClick={()=>setShowSosModal(true)}>SOS</button>
              <a className="inline-flex items-center gap-2 min-h-11 font-medium" href={buildAdminWhatsAppUrl(t('Нужна помощь','I need help')+' · '+activeDestinationName)} target="_blank" rel="noopener noreferrer"><MessageCircle size={17}/>{t('Написать нам','Contact us')}</a>
              <button type="button" className="min-h-11 underline underline-offset-4" onClick={()=>{setActiveTab('situations');setSituationCategoryFilter('emergency_24_7');window.scrollTo(0,0)}}>{t('Особые ситуации','Special assistance')} →</button>
            </aside>
          )}
          {/* Onboarding Wizard Modal */}
          <AnimatePresence>
            {showQuiz && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
              >
                <motion.div
                  initial={{ scale: 0.97, y: 10 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.97, y: 10 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-2xl"
                >
                  <Suspense fallback={<div role="status" className="bg-white rounded-xl p-4">{t('Загрузка…', 'Loading…')}</div>}>
                    <OnboardingQuiz
                      destinations={destinations}
                      activeDestinationId={activeDestinationId}
                      isAuthenticated={isAuthenticated}
                      initialName={profile?.name || firebaseUser?.displayName || ''}
                      initialEmail={profile?.email || firebaseUser?.email || ''}
                      initialNationality={profile?.nationality || ''}
                      onRequireAuth={handleSignIn}
                      onDestinationSelect={handleDestinationSwitch}
                      onSaveOnboardingProfile={handleSaveOnboardingProfile}
                      onQuizComplete={handleQuizComplete}
                      onClose={() => setShowQuiz(false)}
                    />
                  </Suspense>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          <EmergencySosModal
            isOpen={showSosModal}
            onClose={() => setShowSosModal(false)}
            destinationId={activeDestinationId}
            destinationName={activeDestinationName}
            isAuthenticated={isAuthenticated}
            userName={profile?.name || firebaseUser?.displayName || 'Guest'}
            userPhone={profile?.phone || ''}
            staffRoster={staffRoster}
            myRequests={emergencyRequests.filter((r) =>
              firebaseUser ? r.userId === firebaseUser.uid : false
            )}
            onRequireAuth={handleSignIn}
            onSubmitEmergency={handleCreateEmergency}
            onCancelRequest={handleCancelEmergency}
          />

          {liveUid && !queueReady && (
            <div role="status" className="p-3 text-center">
              {t('Заявки синхронизируются. Список может быть неполным.', 'Syncing enquiries. The list may be incomplete.')}
              <button className="ml-3 underline" onClick={() => setQueueRetry(n => n + 1)}>
                {t('Обновить', 'Refresh')}
              </button>
            </div>
          )}
          {!canPublish && ['stays','investments'].includes(activeTab) && (
            <div className="flex justify-end mb-2">
              <a className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-900 underline underline-offset-4"
                href={`?tab=become-partner&lang=${lang}&dest=${encodeURIComponent(activeDestinationId)}&track=${'property_owner'}`}>
                {t('Разместить предложение','List your offer')}
              </a>
            </div>
          )}
          {!['home','services','experiences'].includes(activeTab) && catalogNotice}
          {/* Active View */}
          <div className="min-h-[540px] space-y-12">
            <Suspense
              fallback={
                <div role="status" aria-live="polite" className="py-24 text-center text-sm text-[#5E666E]">
                  {t('Загружаем раздел…', 'Loading…')}
                </div>
              }
            >
            <AnimatePresence mode="wait">
              {activeTab === 'home' && (
                <motion.div
                  key="home_tab"
                  initial={false}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-10"
                >
                      <FirstScreenConcierge
                        initialSearch={window.history.state?.draft}
                        activeRole={activeRole}
                        activeDestination={activeDestination}
                        destinations={destinations}
                        onDestinationSelect={handleDestinationSwitch}
                        staffCountLabel={
                          activeDestinationId === 'phuket'
                            ? t('Команда на месте', 'Local team on site')
                            : t(
                                `${staffRoster.filter((s) => s.destinationId === activeDestinationId).length || 5}+ местных служб`,
                                `${staffRoster.filter((s) => s.destinationId === activeDestinationId).length || 5}+ on-island desks`
                              )
                        }
                        onSelectRole={(role) => handleRoleSwitch(role, true)}
                        onNavigateAction={handleNavigateQuickAction}
                        onOpenQuiz={() => setShowQuiz(true)}
                        onOpenSos={() => setShowSosModal(true)}
                        onHeroSearch={routeHeroSearch}
                        searchSources={searchSources}
                        marketStats={{
                          rent: marketplaceStats.stays,
                          buy: marketplaceStats.investments,
                          experiences: marketplaceStats.experiences,
                          services: marketplaceStats.services,
                        }}
                        onSeeAllInGroup={(group, criteria) => {
                          if (group === 'situations') {
                            setActiveTab('situations');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                            return;
                          }
                          const mode = group === 'rentals' ? 'rent' : group;
                          routeHeroSearch({
                            ...criteria,
                            marketMode: mode,
                            timestamp: Date.now(),
                          });
                        }}
                        onOpenSearchHit={(hit, criteria) => {
                          if (hit.group === 'rentals' && propertyComplexes.some((c) => c.id === hit.id)) {
                            const search = { ...criteria, marketMode: 'rent' as const };
                            nextSearch.current = search;
                            setHeroSearchRequest(search);
                            setActiveTab('stays');
                            setRealEstateView('projects');
                            setActiveProjectId(hit.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                            return;
                          }
                          if (hit.group === 'situations') {
                            setActiveTab('situations');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                            return;
                          }
                          const mode = hit.group === 'rentals' ? 'rent' : hit.group;
                          routeHeroSearch({
                            ...criteria,
                            query: hit.title || criteria.query,
                            marketMode: mode,
                            timestamp: Date.now(),
                          });
                        }}
                      />

                      <nav aria-label={t('Быстрый выбор','Quick access')} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 my-4">
                        {([
                          ['rent_short',t('Жильё на отпуск','Holiday rentals')],
                          ['rent_long',t('Долгосрочная аренда','Long stays')],
                          ['buy',t('Купить жильё','Buy a home')],
                          ['sea_programs',t('Яхты и катамараны','Yachts & catamarans')],
                          ['auto_rental',t('Авто и байки','Cars & bikes')],
                          ['restaurants',t('Рестораны','Restaurants')],
                          ['flowers',t('Цветы','Flowers')],
                          ['fast_track','Fast Track'],
                          ['legal',t('Юридическая помощь','Legal help')],
                          ['sos',t('Экстренная помощь','Emergency help')],
                        ] as const).map(([key,title])=>
                          <button key={key} type="button" className={'min-h-12 rounded-xl border p-2 text-sm font-semibold '+(key==='sos'?'bg-red-800 text-white':'bg-white text-teal-950 border-teal-900/15 hover:bg-teal-50')}
                            onClick={()=>{
                              if(key==='sos'){setShowSosModal(true);return}
                              if(key==='sea_programs'||key==='restaurants'){
                                setHeroExpSearch(null);
                                setExperienceVerticalFilter(key);
                                setActiveTab('experiences');
                              }else if(key==='flowers'||key==='auto_rental'||key==='fast_track'||key==='legal'){
                                setHeroServiceSearch(null);
                                setServiceCategoryFilter(key);
                                setActiveTab('services');
                              }else{
                                setActiveProjectId(null);
                                setRealEstateView('listings');
                                setRealEstateDealIntent(key);
                                setHeroSearchRequest(null);
                                setActiveTab('stays');
                              }
                              window.scrollTo(0,0);
                            }}>{title}</button>)}
                      </nav>
                      {catalogNotice}
                      <MarketplaceGrid
                        stats={marketplaceStats}
                        staffLabel={
                          activeDestinationId === 'phuket'
                            ? t('Команда на месте', 'Local team on site')
                            : t('Команда на месте', 'Local team on site')
                        }
                        onOpenSos={() => setShowSosModal(true)}
                        onOpen={(tab) => {
                          setActiveTab(tab);
                          setActiveProjectId(null);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      />

                      <PromoSpotlightBand
                        promotions={getActivePromosForDestination(
                          promotions,
                          activeDestinationId
                        )}
                        onSelectPromo={handleSelectPromo}
                      />
                                    </motion.div>
              )}

              {activeTab === 'stays' && (
                <motion.div
                  key="stays_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-10"
                >
                  <div id="marketplace-catalog">
                    <RealEstateHub
                      complexes={market.projects}
                      stays={stays}
                      bookings={bookings}
                      reviews={reviews}
                      destinationId={activeDestinationId}
                      destinationName={activeDestinationName}
                      isAuthenticated={isAuthenticated}
                      isAdmin={isAdmin}
                      canPublish={canPublish}
                      profile={profile}
                      savedIds={savedPropertyIds}
                      onToggleSave={handleToggleSaveProperty}
                      onRequireAuth={handleSignIn}
                      onGoToMyHub={() => setActiveTab('crm-profile')}
                      onBookComplexUnit={handleBookComplexUnit}
                      onSubmitComplexPurchase={handleSubmitComplexPurchase}
                      onCreateComplex={handleCreateComplex}
                      onUpdateComplex={handleUpdateComplex}
                      onBookStay={handleBookStay}
                      onCreateEnquiry={handleCreateEnquiry}
                      bookingLoading={bookingLoading}
                      onOpenQuiz={() => setShowQuiz(true)}
                      hubView={realEstateView}
                      onChangeHubView={setRealEstateView}
                      activeProjectId={activeProjectId}
                      onSelectProjectId={setActiveProjectId}
                      promotions={promotions}
                      commissionsRegistry={registries.commissions}
                      taxonomies={registries.taxonomies}
                      externalSearch={heroSearchRequest}
                      externalDealIntent={realEstateDealIntent}
                      onOpenInvestments={() => setActiveTab('investments')}
                    />
                  </div>
                </motion.div>
              )}

              {activeTab === 'experiences' && (
                <motion.div
                  key="experiences_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  {demo?<DemoMarket sea/>:<ExperiencesAndCatalog
                    profile={profile}
                    verticals={catalogVerticals}
                    offerings={market.tours}
                    charters={market.yachts}
                    userBookings={bookings}
                    preselectedBookingId={linkedBookingIdForOrder}
                    reviews={reviews}
                    promotions={promotions}
                    destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    initialVerticalId={experienceVerticalFilter}
                    isAuthenticated={isAuthenticated}
                    isAdmin={isAdmin}
                      canPublish={canPublish}
                    onRequireAuth={handleSignIn}
                    onBookOffering={handleBookOffering}
                    onCreateOffering={handleCreateOffering}
                    onBookCharter={handleBookCharter}
                    onCreateEnquiry={handleCreateEnquiry}
                    bookingLoading={charterBookingLoading}
                    externalSearchQuery={heroExpSearch}
                  />}
                </motion.div>
              )}

              {activeTab === 'relocation' && (
                <motion.div
                  key="relocation_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <RelocationHub
                    tasks={relocationChecklist}
                    destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    isAuthenticated={isAuthenticated}
                    onRequireAuth={handleSignIn}
                    onToggleTask={handleToggleTask}
                    onAddTask={handleAddTask}
                    visaType={visaType}
                    onChangeVisaType={setVisaType}
                    userContext={{
                      name: profile?.name || firebaseUser?.displayName || 'Guest',
                      nationality: profile?.nationality || 'International',
                      email: profile?.email || firebaseUser?.email || '',
                    }}
                    onOpenLegalServices={() => {
                      setServiceCategoryFilter('group:legal_tax');
                      setActiveTab('services');
                    }}
                  />
                </motion.div>
              )}

              {activeTab === 'services' && (
                <motion.div
                  key="services_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  {demo?<DemoMarket sea={false}/>:<ServicesMarketplace
                    onGoToMyHub={() => setActiveTab("crm-profile")}
                    providers={market.providers}
                    catalogOfferings={market.services}
                    catalogVerticals={catalogVerticals}
                    carCharters={market.cars}
                    taxonomies={registries.taxonomies}
                    tickets={serviceTickets.filter((t) =>
                      firebaseUser ? t.userId === firebaseUser.uid || t.providerOwnerId === firebaseUser.uid || isAdmin : false
                    )}
                    userBookings={bookings}
                    preselectedBookingId={linkedBookingIdForOrder}
                    reviews={reviews}
                    promotions={promotions}
                    destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    initialCategory={serviceCategoryFilter}
                    isAuthenticated={isAuthenticated}
                    isAdmin={isAdmin}
                      canPublish={canPublish}
                    onRequireAuth={handleSignIn}
                    onBookService={handleBookService}
                    onBookOffering={handleBookOffering}
                    onBookCharter={handleBookCharter}
                    onCompleteTicket={handleCompleteTicket}
                    onCreateProvider={handleCreateProvider}
                    onCreateEnquiry={handleCreateEnquiry}
                    profile={profile}
                    loading={serviceLoading}
                    externalSearchQuery={heroServiceSearch}
                  />}
                </motion.div>
              )}

              {activeTab === 'situations' && (
                <motion.div
                  key="situations_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <LifeSituationsHub destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    initialCategory={situationCategoryFilter}
                    isAuthenticated={isAuthenticated}
                    profile={profile}
                    userBookings={bookings}
                    onRequireAuth={handleSignIn}
                    onOpenSos={() => setShowSosModal(true)}
                    onCreateEnquiry={handleCreateEnquiry}
                    onNavigateMarketplace={(target) => {
                      if (target.tab === 'stays') {
                        setActiveProjectId(null);
                        setRealEstateView('listings');
                        setRealEstateDealIntent(target.staysDealIntent || 'all');
                        setActiveTab('stays');
                      } else if (target.tab === 'experiences') {
                        setExperienceVerticalFilter(target.experienceVerticalId || 'all');
                        setActiveTab('experiences');
                      } else if (target.tab === 'services') {
                        setServiceCategoryFilter(target.serviceFilter || 'All');
                        setActiveTab('services');
                      } else if (target.tab === 'investments') {
                        setActiveTab('investments');
                      } else {
                        setActiveTab('relocation');
                      }
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </motion.div>
              )}

              {activeTab === 'investments' && (
                <motion.div
                  key="investments_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <InvestmentRealEstate
                    storedDevelopers={storedDevelopers}
                    complexes={market.projects}
                    destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    initialSection={investmentSection}
                    taxonomies={registries.taxonomies}
                    isAuthenticated={isAuthenticated}
                    isAdmin={isAdmin}
                      canPublish={canPublish}
                    onRequireAuth={handleSignIn}
                    onOpenProjectProfile={(pid) => {
                      setActiveTab('stays');
                      setRealEstateView('projects');
                      setActiveProjectId(pid);
                    }}
                    onSubmitComplexPurchase={handleSubmitComplexPurchase}
                    onCreateComplex={handleCreateComplex}
                    onUpdateComplex={handleUpdateComplex}
                    onCreateEnquiry={handleCreateEnquiry}
                    userContext={{
                      name: profile?.name || firebaseUser?.displayName || 'Investor',
                      email: profile?.email || firebaseUser?.email || '',
                      phone: profile?.phone || '',
                    }}
                    externalSearchQuery={heroBuySearch}
                  />
                </motion.div>
              )}

              {activeTab === 'crm-profile' && (
                <motion.div
                  key="crm_profile_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  {profile ? (
                    <CrmProfileHub
                      profile={profile}
                      activeRole={activeRole}
                      isAdmin={isAdmin}
                      destinationName={activeDestinationName}
                      bookings={bookings}
                      serviceTickets={serviceTickets}
                      inquiries={investmentInquiries}
                      enquiries={enquiries}
                      reviews={reviews}
                      relocationTasks={relocationChecklist}
                      emergencyRequests={emergencyRequests}
                      partnerAccounts={partnerAccounts.filter(
                        (p) => p.userId === profile.userId
                      )}
                      savedComplexes={propertyComplexes.filter((c) =>
                        savedPropertyIds.includes(c.id)
                      )}
                      savedStays={stays.filter((s) => savedPropertyIds.includes(s.id))}
                      onToggleSave={handleToggleSaveProperty}
                      onOpenProject={(projectId) => {
                        setActiveTab('stays');
                        setRealEstateView('projects');
                        setActiveProjectId(projectId);
                      }}
                      onNavigateAction={handleNavigateQuickAction}
                      onCompleteTicket={handleCompleteTicket}
                      onToggleTask={handleToggleTask}
                      onOpenSos={() => setShowSosModal(true)}
                      onRoleSwitch={handleRoleSwitch}
                      onUpdateIdentity={handleUpdateIdentity}
                      onUpdatePreferences={handleUpdatePreferences}
                      onToggleRole={handleToggleRole}
                      onUploadKycDoc={handleUploadKycDoc}
                      onApproveKycDoc={handleApproveKycDoc}
                      onAppendEnquiryMessage={handleAppendEnquiryMessage}
                      onCreateReview={handleCreateReview}
                      invoices={invoices}
                      onSettleInvoice={handleSettleInvoice}
                      onCancelBooking={handleCancelBookingRefund}
                      onReleaseOrRefundInvoice={handleReleaseOrRefundInvoice}
                    />
                  ) : (
                    <div className="bg-white border border-[#14171A]/[0.08] shadow-[0_2px_14px_rgba(20,23,26,0.05)] rounded-2xl p-10 text-center space-y-4">
                      <h1 className="text-section text-[#14171A]">
                        {t('Войдите в личный кабинет', 'Sign in to open My Abroad Hub')}
                      </h1>
                      <p className="text-sm text-[#5E666E] max-w-md mx-auto leading-relaxed">
                        {t(
                          'Здесь собраны ваши брони, трансферы, избранное, документы для визы и заявки. Всё в одном месте.',
                          'Manage your active stays, airport transfers, saved homes, visa checklist, and support requests in one place.'
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={handleSignIn}
                        className="px-5 py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold text-xs rounded-xl cursor-pointer transition-colors"
                      >
                        {t('Войти через Google', 'Sign in with Google')}
                      </button>
                    </div>
                  )}
                </motion.div>
              )}

              {activeTab === 'become-partner' && (
                <motion.div
                  key="become_partner_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <BecomePartnerPortal
                    destinations={destinations}
                    activeDestinationId={activeDestinationId}
                    registries={registries}
                    myPartnerAccounts={
                      firebaseUser
                        ? partnerAccounts.filter((p) => p.userId === firebaseUser.uid)
                        : []
                    }
                    profile={profile}
                    isAuthenticated={isAuthenticated}
                    onRequireAuth={handleSignIn}
                    onOpenPartnerConsole={async account => {
                      if (account.destinationId !== activeDestinationId) await handleDestinationSwitch(account.destinationId);
                      setActiveRole(account.track === 'property_owner' ? 'owner' : 'provider');
                      setActiveTab('consoles');
                      window.scrollTo(0,0);
                    }}
                    onSubmitApplication={handleSubmitPartnerApplication}
                  />
                </motion.div>
              )}

              {activeTab === 'destination-config' && (
                <motion.div
                  key="destination_config_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="bg-white text-[#14171A] rounded-3xl p-5 md:p-8 border border-[#14171A]/[0.08] shadow-[0_12px_36px_rgba(20,23,26,0.08)]"
                >
                  <DestinationConfigLayer
                    destinations={destinations}
                    activeDestinationId={activeDestinationId}
                    isAdmin={isAdmin}
                    isAuthenticated={isAuthenticated}
                    onRequireAuth={handleSignIn}
                    onDestinationSelect={handleDestinationSwitch}
                    onSaveDestination={handleSaveDestination}
                    registries={registries}
                    onSaveCurrencies={handleSaveCurrencies}
                    onSaveTaxonomies={handleSaveTaxonomies}
                    onSaveCommissions={handleSaveCommissions}
                  />
                </motion.div>
              )}

              {activeTab === 'consoles' && (
                <motion.div
                  key="consoles_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <Consoles key={JSON.stringify([firebaseUser?.uid, activeDestinationId])}
                    onRefresh={() => loadWorkspaceData(firebaseUser, activeDestinationId)}
                    stays={stays}
                    providers={serviceProviders}
                    properties={investmentProperties}
                    charters={charters}
                    propertyComplexes={propertyComplexes}
                    catalogVerticals={catalogVerticals}
                    catalogOfferings={catalogOfferings}
                    staffRoster={staffRoster}
                    emergencyRequests={emergencyRequests}
                    bookings={bookings}
                    tickets={serviceTickets}
                    inquiries={investmentInquiries}
                    workOrders={workOrders}
                    leads={crmLeads}
                    invoices={invoices}
                    enquiries={enquiries}
                    activeRole={activeRole}
                    currentUid={firebaseUser?.uid || null}
                    isAuthenticated={isAuthenticated}
                    isAdmin={isAdmin}
                    activeDestinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    onRequireAuth={handleSignIn}
                    onCreateComplex={handleCreateComplex}
                    onUpdateComplex={handleUpdateComplex}
                    onCreateProvider={handleCreateProvider}
                    onCreateOffering={handleCreateOffering}
                    onReplyEnquiry={handleReplyEnquiry}
                    onAppendEnquiryMessage={handleAppendEnquiryMessage}
                    onCompleteTicket={handleCompleteTicket}
                    onReleaseBookingEscrow={handleReleaseBookingEscrow}
                    onCreateWorkOrder={handleCreateWorkOrder}
                    onCompleteWorkOrder={handleCompleteWorkOrder}
                    onToggleOtaSync={handleToggleOtaSync}
                    onModerateListing={handleModerateListing}
                    onUpdateInquiryStatus={handleUpdateInquiryStatus}
                    onUpdateLeadStage={handleUpdateLeadStage}
                    onDispatchEmergency={handleDispatchEmergency}
                    onUpdateStaffShift={handleUpdateStaffShift}
                    onUpsertVertical={handleUpsertVertical}
                    destinations={destinations}
                    registries={registries}
                    partnerAccounts={partnerAccounts}
                    promotions={promotions}
                    onUpdatePartner={handleUpdatePartnerAccount}
                    onUpsertPromotion={handleUpsertPromotion}
                    onDeletePromotion={handleDeletePromotion}
                    onConfirmPartnerBooking={handleConfirmPartnerBooking}
                    pendingKycUsers={pendingKycUsers}
                    onApproveKycDoc={handleApproveKycDoc}
                    onRejectKycDoc={handleRejectKycDoc}
                    onReleaseOrRefundInvoice={handleReleaseOrRefundInvoice}
                  />
                </motion.div>
              )}
            </AnimatePresence>
            </Suspense>
            {(activeTab==='services'||activeTab==='experiences') && catalogNotice}
            {!canPublish && (activeTab==='services'||activeTab==='experiences') &&
              <a className="block text-center rounded-xl bg-teal-900 text-white font-semibold p-4"
                href={`?tab=become-partner&lang=${lang}&dest=${encodeURIComponent(activeDestinationId)}&track=${activeTab==='services'?'service_provider':'experience_operator'}`}>
                {t('Стать поставщиком →','Become a supplier →')}
              </a>}

            {(activeTab === 'home' ||
              activeTab === 'stays' ||
              activeTab === 'experiences' ||
              activeTab === 'relocation' ||
              activeTab === 'services' ||
              activeTab === 'situations' ||
              activeTab === 'investments') && (
              <GeoKnowledgeSection destination={activeDestination} />
            )}
          </div>
        </main></ShelfProvider>

        <SettlementBanner onOpenHub={() => setActiveTab('crm-profile')} />

        {/* PHASE 3: CROSS-VERTICAL TRIP BUNDLE DRAWER */}
        {(bundleDrawerOpen || bundleStarted) && (
          <Suspense fallback={<div role="status" className="fixed bottom-4 right-4 bg-white rounded-xl p-4 z-50">{t('Открываем корзину…', 'Opening basket…')}</div>}>
            <TripBundleDrawer
              verticals={catalogVerticals}
              isAuthenticated={isAuthenticated}
              customerEmail={profile?.email || firebaseUser?.email || undefined}
              promotions={promotions}
              handlers={{
                onBookStay: handleBookStay,
                onBookComplexUnit: handleBookComplexUnit,
                // Bundle payloads use cart-friendly field names; map them onto the canonical booking handlers.
                onBookOffering: ({ bookingDate, participants, linkedBookingId, optionLabel, notes, optionPriceUsd: _optionPrice, ...rest }) =>
                  handleBookOffering({
                    ...rest,
                    quantity: participants,
                    scheduledDate: bookingDate,
                    relatedBookingId: linkedBookingId,
                    notes: [optionLabel, notes].filter(Boolean).join(' · ') || undefined,
                  }),
                onBookCharter: ({ bookingDate, ...rest }) =>
                  handleBookCharter({ ...rest, startDate: bookingDate }),
                onBookService: ({ serviceDate, address, linkedBookingId, packageLabel, notes, packageId: _pkgId, packagePriceUsd: _pkgPrice, ...rest }) =>
                  handleBookService({
                    ...rest,
                    dateScheduled: serviceDate,
                    relatedBookingId: linkedBookingId,
                    notes: [packageLabel, address, notes].filter(Boolean).join(' · ') || undefined,
                  }),
              } satisfies import('./tripBundle').TripBundleDispatchHandlers}
              onRequireAuth={handleSignIn}
              onGoToMyHub={() => setActiveTab('crm-profile')}
            />
          </Suspense>
        )}

        {/* COHESIVE 4-COLUMN EDITORIAL FOOTER */}
        <footer className="border-t border-[#14171A]/[0.08] bg-white mt-16 shrink-0">
          <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 text-xs text-[#5E666E]">
            {/* Col 1: Brand & Destination Proof */}
            <div className="lg:col-span-4 space-y-4">
              <div>
                <div className="font-display font-extrabold text-lg text-[#14171A]">
                  One-Stop Abroad
                </div>
                <p className="text-xs text-[#5E666E] mt-1.5 leading-relaxed max-w-sm">
                  {t(
                    'Жильё, сервисы, впечатления и покупка недвижимости за рубежом. Наша команда работает на месте и на связи.',
                    'Managed living, curated stays, home care, private charters, and real estate advisory abroad — backed by our on-island team.'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-semibold text-[#14171A] bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-lg px-2.5 py-1.5 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0F4C4C]" />
                  <span>
                    {activeDestinationName}, {activeDestinationCountry}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-[#157F56] bg-[#ECF7F2] border border-[#157F56]/20 rounded-lg px-2.5 py-1.5 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t('Команда на месте · Бронь подтверждаем вручную', 'On-island team · Bookings confirmed by hand')}</span>
                </span>
              </div>
            </div>

            {/* Col 2: Marketplaces */}
            <div className="lg:col-span-3 space-y-2.5">
              <div className="font-display font-bold text-xs uppercase tracking-wider text-[#14171A]">
                {t('Маркетплейсы', 'Marketplaces')}
              </div>
              <ul className="space-y-2">
                {[
                  {
                    label: t('Аренда', 'Stays'),
                    onClick: () => {
                      setActiveTab('stays');
                      setActiveProjectId(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                  {
                    label: t('Впечатления', 'Experiences'),
                    onClick: () => {
                      setActiveTab('experiences');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                  {
                    label: t('Услуги', 'Services'),
                    onClick: () => {
                      setActiveTab('services');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                  {
                    label: t('Особые ситуации', 'Expat Life'),
                    onClick: () => {
                      setActiveTab('situations');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                  {
                    label: t('Покупка и ROI', 'Buy & ROI'),
                    onClick: () => {
                      setActiveTab('investments');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                ].map((link) => (
                  <li key={link.label}>
                    <button
                      type="button"
                      onClick={link.onClick}
                      className="hover:text-[#0F4C4C] transition-colors cursor-pointer text-left"
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Col 3: Ecosystem & Account */}
            <div className="lg:col-span-2 space-y-2.5">
              <div className="font-display font-bold text-xs uppercase tracking-wider text-[#14171A]">
                {t('Платформа', 'Ecosystem')}
              </div>
              <ul className="space-y-2">
                <li>
                  <button
                    type="button"
                    onClick={() => setShowQuiz(true)}
                    className="hover:text-[#0F4C4C] transition-colors cursor-pointer text-left"
                  >
                    {t('Подбор плана за минуту', '1-Min Relocation Quiz')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setBundleDrawerOpen(true)}
                    className="hover:text-[#0F4C4C] transition-colors cursor-pointer text-left"
                  >
                    {t('Маршрут поездки (−5%)', 'Trip Bundle (−5%)')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        void handleSignIn();
                      } else {
                        setActiveTab('crm-profile');
                      }
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:text-[#0F4C4C] transition-colors cursor-pointer text-left"
                  >
                    {t('Личный кабинет', 'My Abroad Hub')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('become-partner');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="font-semibold text-[#0F4C4C] hover:underline cursor-pointer text-left"
                  >
                    {t('Стать партнёром →', 'Become a Partner →')}
                  </button>
                </li>
              </ul>
            </div>

            {/* Col 4: 24/7 Direct Concierge & SOS */}
            <div className="lg:col-span-3 space-y-3">
              <div className="font-display font-bold text-xs uppercase tracking-wider text-[#14171A]">
                {t('Связаться с командой', 'Contact the team')}
              </div>
              <div className="space-y-1.5">
                <a
                  href={buildAdminWhatsAppUrl(`Hello! Requesting assistance in ${activeDestinationName}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-[#14171A] hover:text-[#0F4C4C] font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#157F56]" />
                  <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                </a>
                {HAS_PUBLIC_CONTACT_EMAIL && (
                  <a
                    href={buildAdminMailtoUrl(`One-Stop Abroad Concierge (${activeDestinationName})`, "")}
                    className="flex items-center gap-2 text-[#5E666E] hover:text-[#0F4C4C]"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#0F4C4C]" />
                    <span>{ADMIN_CONTACT_EMAIL}</span>
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowSosModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#FFF5F5] border border-[#C53030]/30 hover:bg-[#C53030] text-[#C53030] hover:text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{t('SOS', 'Emergency SOS')}</span>
                </button>

                {preview && isAdmin && (
                  <button
                    type="button"
                    disabled={seedingCatalog}
                    onClick={handleSeedCatalog}
                    className="px-3 py-2 rounded-xl border border-[#C89B3C]/50 text-[#9A6B17] hover:bg-[#FDF6E9] transition-colors text-xs font-semibold cursor-pointer"
                  >
                    {seedingCatalog
                      ? t('Обновляем…', 'Syncing...')
                      : t('Обновить каталог', 'Sync Catalog')}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sub-Footer Legal & Auth Strip */}
          <div className="border-t border-[#14171A]/[0.06] bg-[#FAF8F4]/70">
            <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-[#7C848D]">
              <span>
                © {new Date().getFullYear()} One-Stop Abroad ·{' '}
                {t(
                  'Управляемый маркетплейс недвижимости, сервисов и впечатлений · Карты: Google Maps Platform',
                  'Managed Real Estate, Local Services & Experiences Platform · Location data via Google Maps Platform'
                )}
              </span>
              {isAuthenticated ? (
                <span>
                  {t('Аккаунт:', 'Signed in:')}{' '}
                  <strong className="text-[#14171A]">{firebaseUser?.email}</strong>
                  {isAdmin ? ' · Admin' : ''}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="text-[#0F4C4C] font-semibold hover:underline cursor-pointer"
                >
                  {t('Войти через Google →', 'Sign In with Google →')}
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <TripBundleProvider>
      <AppContent />
    </TripBundleProvider>
  );
}
