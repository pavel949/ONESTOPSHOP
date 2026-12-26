import { latestConfirmedTransferStay, prepareArrival } from './domain/arrivalTransfer';
import { isBootstrappedAdmin } from './firebaseErrors';
import { isPublicDestination } from './domain/markets';
import { registerDestinationZones } from './domain/destinationClock';
import {editionTrip,withEditionTrip} from './domain/editionTrip';
import {ShopRoute,readShopId,resolveShop,nicheFor} from './components/ShopRoute';
import {clearSchedules} from './domain/requestDraft'
import ConfirmHost, { askConfirm } from './components/ConfirmDialog';
import {Publications,usePublications} from './components/ProjectDirectory';
import { PAGE_FILTER_KEYS } from './hooks/useUrlFilters';
import {rememberHomeScroll, restoreHomeScroll} from './components/homeScroll'
import {HomeRentals,HomeStays} from './components/HomeRail'
import {HomeStayThenBuy} from './components/HomeStayThenBuy'
import {HomeAsk} from './components/HomeAsk'
import {HomeToday} from './components/HomeToday'
import {GuestRequestHost,GuestRequests,sendAsGuest} from './components/GuestRequest'
import type {GuestChannel} from './domain/guestRequest'
import { editorialDevelopment } from './data/developments';
import {HeaderPreferences,useThemePreference} from './components/HeaderPreferences';
import {useWide} from './hooks/useWide';
import {HomeNeighbourhoods} from './components/HomeNeighbourhoods';
import {HomePopularServices} from './components/HomePopularServices';
import {HomeHowWeWork} from './components/HomeHowWeWork';
import {HomeFaq} from './components/HomeFaq';
import {StorageNotice,STORAGE_NOTICE_KEY} from './components/StorageNotice';
import {Brand} from './components/Brand';
import {aboutCopy,aboutHref,aboutLanguage,aboutLinks,aboutRoute,legalLinks} from './domain/about';
import {syncAboutHead,leaveAbout} from './domain/aboutHead';
import {HomeOffers} from './components/HomeOffers';
import {linkedPromotion} from './domain/homeOffers';
import {getPropertyDisplayCode} from './utils/contactRouting';
import {DatePicker} from "./components/DatePicker";
import {languages,type Locale} from './locales';
import {openCenter} from './domain/resolution';
import {caseFromNote,caseFromSearch,roleAfterAccountLoad,type CaseTarget} from './domain/consoleRoute';
import {Pages,usePages} from './components/Storefront'
import {normalize,type Market} from './domain/storefront'
import MarketAdvice from './components/MarketAdvice';
import {marketFooter} from './domain/marketCopy';
import {marketNames} from './domain/marketCopy';
import {withPreviewMedia} from './assets/media';
import {guestCatalogOfferings} from './domain/guestCatalog';
import { savedCancellation } from './domain/savedCancellation';
import {CatalogState} from './domain/catalogState';
import {AccountShelf,useAccountShelf} from './components/AccountShelf';
import {shownServices} from './data/phuketServices';
import {useOfferEdits} from './services/offerEditsLive';
import { projectForMarket } from './domain/projectInventory';
import type { DeliveryPoint } from './domain/deliveryPoint';
import {GuideContact} from './components/GuideContact';
import {ShelfProvider} from './components/Shelf';
import { searchForNewPage } from './domain/heroNavigation';
import { experienceVertical, saleProject, serviceOfferings, uniqueProviders } from './domain/market';
import { pageMeta, type MetaTab } from './domain/pageMeta';
import { track } from './utils/analytics';
import type { BuyCriteria } from './domain/buySearch';
import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  House, ListChecks, Sailboat, Search,
  RotateCw,
  MapPin,
  UserCheck,
  Settings2,
  LogIn,
  LogOut,
  ShieldCheck,
  Compass,
  Menu,
  X,
  Briefcase,
  Building2,
  Check,
  ChevronRight,
  ClipboardList,
  Globe,
  ChevronDown,
  LifeBuoy,
  HardDrive,
  ShoppingBag,
  MessageCircle,
  Mail,
  Moon,
  Sun,
} from 'lucide-react';
import { AuthExperience, AuthModal, type AuthViewMode } from './components/AuthDialog';
import type { User } from 'firebase/auth';

import type {ProjectLink} from './services/projectLinks';
import { firebase, firebaseIfLoaded, live } from './firebaseLazy';
import { readWorkspaceScope } from './services/workspaceScope';
import {
  checkCatalogSeeded,
  seedProductionCatalog,
  ensureUserAccount,
  fetchDestinations,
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
  updateInvestmentInquiryStatus,
  updateStayOtaSync,
  createServiceProviderListing,
  moderateListing,
  createWorkOrder,
  completeWorkOrder,
  updateUserIdentityProfile,
  updateUserPreferences,
  switchUserActiveRole,
  toggleProfileRole,
  uploadKycDoc,
  reviewKycUpload,

  toggleUserRelocationTask,
  addUserRelocationTasks,
  saveUserTrip,
  removeUserRelocationTasks,
  updateCrmLeadPipelineStage,
  saveDestinationPreset,
  createPropertyComplex,
  updatePropertyComplex,
  bookPropertyUnitRental,
  createPropertyPurchaseInquiry,
  upsertCatalogVertical,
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
  submitPartnerApplication,
  updatePartnerAccountAdmin,
  upsertPromotion,
  deletePromotion,
  confirmPartnerCalendarBooking,
  fetchReviews,
  createVerifiedReview,
  fetchDeskRecords,
} from './services/firestoreLazy';
import type {DeskRecords} from './services/firestoreService';
// Deal-room and project-update code stays out of the entry chunk; developers load after first paint.
const fetchDevelopers = (...args: Parameters<typeof import('./services/projectChain').fetchDevelopers>) =>
  import('./services/projectChain').then(m => m.fetchDevelopers(...args));
import { SEED_DESTINATIONS } from './data/seedDestinations';
import {
  buildDefaultPlatformRegistries,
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
  SituationUrgency,
  ReviewRecord,
  AdminKycReviewItem,
} from './types';

import { devRetryUrl, retryImport } from './utils/staleVersion';

function lazyRetry<T extends React.ComponentType<any>>(
  load: () => Promise<{ default: T }>,
  devPath: string,
  pick?: (mod: any) => T,
) {
  return lazy(() =>
    retryImport(load, {
      retryLoad: import.meta.env.DEV
        ? attempt =>
            import(/* @vite-ignore */ devRetryUrl(devPath, attempt)).then(m =>
              pick ? { default: pick(m) } : m,
            )
        : undefined,
    }),
  );
}

// Below the fold on home, or only inside drawers that are lazy themselves.
const DailyDestinationHome = lazyRetry(() => import('./components/DailyDestinationHome'), '/src/components/DailyDestinationHome.tsx');
const DestinationDiscovery = lazyRetry(() => import('./components/DestinationDiscovery'), '/src/components/DestinationDiscovery.tsx');
import { usePublishedArticles } from './components/LifestyleSuggestions';
import { lifestyleGuides } from './domain/lifestyleGuides';
import type { ParsedSearchIntent } from './domain/searchIntent';
const TripPlan = lazyRetry(() => import('./components/TripPlan'), '/src/components/TripPlan.tsx');
import type { TripChoice } from './components/TripPlan';
import { enquirySteps, isTripTask, noteAsked, ownTask, stepOfCategory, tripDetails, tripTaskId, type StepLookup, type Trip } from './domain/tripPlan';
import { serviceNode } from './domain/marketTree';
import { destinationDay } from './domain/destinationClock';
const StaffCalendar = lazyRetry(() => import('./components/StaffCalendar').then(m => ({ default: m.StaffCalendar })), '/src/components/StaffCalendar.tsx', m => m.StaffCalendar);
const AboutContent = lazyRetry(() => import('./components/AboutContent').then(m => ({ default: m.AboutContent })), '/src/components/AboutContent.tsx', m => m.AboutContent);
const Resolution = lazyRetry(() => import('./components/Resolution'), '/src/components/Resolution.tsx');
const DemoMarket = lazyRetry(() => import('./components/Showcase').then(m=>({default:m.DemoMarket})), '/src/components/Showcase.tsx', m => m.DemoMarket);
const ReferenceImport = lazyRetry(() => import('./components/ReferenceImport').then(m=>({default:m.ReferenceImport})), '/src/components/ReferenceImport.tsx', m => m.ReferenceImport);
const OperatorTasks = lazyRetry(()=>import('./components/BusinessTasks'), '/src/components/BusinessTasks.tsx');
const EmployeeDesk = lazyRetry(()=>import('./components/StaffAccess').then(m=>({default:m.EmployeeDesk})), '/src/components/StaffAccess.tsx', m => m.EmployeeDesk);
const IslandLibrary = lazyRetry(() => import('./components/IslandLibrary'), '/src/components/IslandLibrary.tsx');
const OnboardingQuiz = lazyRetry(() => import('./components/OnboardingQuiz'), '/src/components/OnboardingQuiz.tsx');
import FirstScreenConcierge, {
  QuickActionTarget,
  HeroSearchPayload,
} from './components/FirstScreenConcierge';
const RealEstateHub = lazyRetry(() => import('./components/RealEstateHub'), '/src/components/RealEstateHub.tsx');
import type { StudioUnitDraft } from './components/AdminPropertyStudioModal';
const ExperiencesAndCatalog = lazyRetry(() => import('./components/ExperiencesAndCatalog'), '/src/components/ExperiencesAndCatalog.tsx');
const LifePlan = lazyRetry(() => import('./components/LifePlan'), '/src/components/LifePlan.tsx');
import type { ServicesFilterKey } from './components/ServicesMarketplace';
const ServicesMarketplace = lazyRetry(() => import('./components/ServicesMarketplace'), '/src/components/ServicesMarketplace.tsx');
import { chapterOf, chapters, planNote, visibleSituations, type ChapterId, type HomesLink, type Situation } from './domain/situations';
import { lifeHref } from './domain/lifeRoute';
import { useSituations } from './services/situationsLive';
const IslandLife = lazyRetry(() => import('./components/IslandLife'), '/src/components/IslandLife.tsx');
const InvestmentRealEstate = lazyRetry(() => import('./components/InvestmentRealEstate'), '/src/components/InvestmentRealEstate.tsx');
const Consoles = lazyRetry(() => import('./components/Consoles'), '/src/components/Consoles.tsx');
const CrmProfileHub = lazyRetry(() => import('./components/CrmProfileHub'), '/src/components/CrmProfileHub.tsx');
const DestinationConfigLayer = lazyRetry(() => import('./components/DestinationConfigLayer'), '/src/components/DestinationConfigLayer.tsx');
const GoogleDriveWorkspace = lazyRetry(() => import('./components/GoogleDriveWorkspace'), '/src/components/GoogleDriveWorkspace.tsx');
const GeoKnowledgeSection = lazyRetry(() => import('./components/GeoKnowledgeSection'), '/src/components/GeoKnowledgeSection.tsx');
import { HeaderCurrencySelect } from './components/HeaderCurrencySelect';
const BecomePartnerPortal = lazyRetry(() => import('./components/BecomePartnerPortal'), '/src/components/BecomePartnerPortal.tsx');
const TripBundleDrawer = lazyRetry(() => import('./components/TripBundleDrawer'), '/src/components/TripBundleDrawer.tsx');
import { PromoSpotlightBand } from './components/MarketplaceTrustAndPromos';
import { TripBundleProvider, useTripBundle } from './tripBundle';
import {
  PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_NUMBER,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminTelegramUrl,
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
import {BrowseContext,Suggestions} from './components/Discover';
import MarketplaceGrid,{NicheLinks} from './components/MarketplaceGrid';
import { VisitPlanner } from './components/VisitPlanner';
import { fromQuiz, visitTarget, type Task as VisitTask, type Preferences, type Visit } from './domain/visit';
import { supplierHref, supplierLane } from './domain/invite';
import { RequestMember } from './components/RequestSignIn';
import { clearPartnerDrafts } from './domain/partnerDraft';
import {experienceCollection,salesHub,monthly,marketParams,marketCanonicalHref,marketPath,marketPageKey,marketRoute,parentHub,niches,type Hub,type Niche} from './domain/marketHubs';
import { getSosTopic, isSosTopicId, type SosTopicId } from './domain/sosTopics';
const SosEmergencyHub = lazy(() => import('./components/SosEmergencyHub'));
import SettlementBanner from './components/SettlementBanner';
import { loadLedgerMode } from './services/ledgerClient';
import { hideMigrated } from './domain/legacyMigration';

type AppTab =
  | 'about'
  | 'home'
  | 'stays'
  | 'experiences'
  | 'relocation'
  | 'trip'
  | 'services'
  | 'situations'
  | 'sos'
  | 'investments'
  | 'become-partner'
  | 'consoles'
  | 'crm-profile'
  | 'destination-config'
  | 'drive';

const VALID_TABS: AppTab[] = [
  'home',
  'stays',
  'experiences',
  'relocation',
  'trip',
  'services',
  'situations',
  'sos',
  'investments',
  'become-partner',
  'consoles',
  'crm-profile',
  'destination-config',
  'drive',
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
      sit: undefined as ChapterId | undefined,
      life: undefined as string | undefined,
      view: 'listings' as 'listings' | 'projects' | 'featured',
      project: null as string | null,
      reMode: null as 'all' | 'rent_short' | 'rent_long' | 'buy' | null,
      exp: 'all',
      inv: 'all' as 'all' | 'new_builds' | 'resale' | 'assignments' | 'directory' | 'developers',
      sosTopic: 'accident' as SosTopicId,
    };
  }
  const info = aboutRoute(window.location.pathname);
  const params = info ? new URLSearchParams() : marketParams(window.location.pathname,window.location.search);
  const rawDest = params.get('dest') || 'phuket';
  const rawTabParam = params.get('tab');
  const normalizedTab = (rawTabParam === 'charters' ? 'experiences' : rawTabParam) as AppTab | null;
  const rawRole = params.get('role') as PlatformRole | null;
  const rawSvc = params.get('svc') as ServicesFilterKey | null;
  const rawView = params.get('view');
  const rawProject = params.get('project');
  const rawReMode = params.get('reMode');
  const rawExp = params.get('exp');
  const rawInv = params.get('inv');
  const rawTopic = params.get('topic');
  return {
    dest: rawDest,
    tab: info ? ('about' as AppTab) :
      normalizedTab && VALID_TABS.includes(normalizedTab)
        ? normalizedTab
        : rawProject
          ? ('stays' as AppTab)
          : ('home' as AppTab),
    role: rawRole && VALID_ROLES.includes(rawRole) ? rawRole : ('tourist' as PlatformRole),
    svc: rawSvc || ('All' as ServicesFilterKey),
    sit: chapterOf(params.get('sit')),
    life: params.get('life') ?? undefined,
    view: (rawView === 'projects' || rawProject ? 'projects' : rawView==='featured' && rawDest==='phuket' ? 'featured' : 'listings') as 'listings' | 'projects' | 'featured',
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
      rawInv === 'new_builds' || rawInv === 'resale' || rawInv === 'directory' || rawInv === 'assignments' || rawInv === 'developers'
        ? rawInv
        : 'all',
    sosTopic: isSosTopicId(rawTopic) ? rawTopic : ('accident' as SosTopicId),
  };
}

function AppContent({ resetWorkspace }: { resetWorkspace: () => void }) {
  const { lang, locale, setLang, t } = useLanguage();
  const demo=typeof window!=='undefined'&&new URLSearchParams(location.search).get('demo')==='1';
  const { syncCanonicalCurrencies,currency } = useCurrency();
  const { dark, toggleDark } = useThemePreference();
  const wideFooter = useWide();
  const [storageNoticeVisible, setStorageNoticeVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(STORAGE_NOTICE_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const dismissStorageNotice = useCallback(() => {
    setStorageNoticeVisible(false);
    try {
      window.localStorage.setItem(STORAGE_NOTICE_KEY, '1');
    } catch {}
  }, []);
  const mobilePreferences=useRef<HTMLDialogElement>(null)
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
  const [homeMode, setHomeMode] = useState<HeroSearchPayload['marketMode']>(
    () => window.history.state?.draft?.marketMode ?? 'all'
  );
  const nextSearch = useRef<HeroSearchPayload | undefined>(undefined);
  const pendingAptRef = useRef<string | null>(null);
  const pendingEventParamsRef = useRef<Record<string, string> | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authHeaderHint, setAuthHeaderHint] = useState<{ firstName: string; initials: string } | null>(() => {
    try {
      const raw = window.localStorage.getItem('myuno_auth_hint');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { firstName?: unknown; initials?: unknown };
      if (typeof parsed.initials !== 'string' || !parsed.initials.trim()) return null;
      return {
        firstName: typeof parsed.firstName === 'string' ? parsed.firstName.slice(0, 40) : '',
        initials: parsed.initials.slice(0, 2).toUpperCase(),
      };
    } catch {
      return null;
    }
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthViewMode>('signin');
  const [authRevision, setAuthRevision] = useState(0);
  const authWaitersRef = useRef<Array<() => void>>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [catalogSeeded, setCatalogSeeded] = useState<boolean>(true);
  const [fleetNeedsSync, setFleetNeedsSync] = useState<boolean>(false);
  const [seedingCatalog, setSeedingCatalog] = useState(false);

  const [profile, setProfile] = useState<UnifiedUserProfile | null>(null);
  const [destinations, setDestinations] = useState<DestinationConfig[]>(SEED_DESTINATIONS);
  const [activeDestinationId, setActiveDestinationId] = useState<string>(initialParams.dest);
  const destinationRef = useRef(initialParams.dest);
  const [registries, setRegistries] = useState<PlatformRegistriesState>(() =>
    buildDefaultPlatformRegistries()
  );
  const [partnerAccounts, setPartnerAccounts] = useState<PartnerAccount[]>([]);
  const [agreementId, setAgreementId] = useState<string>();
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
  // An alert link or the bell names one record. It is kept here until the console shows it.
  const [caseTarget, setCaseTarget] = useState<CaseTarget | null>(() => caseFromSearch(window.location.search));
  const [storedDevelopers, setStoredDevelopers] = useState<DeveloperProfile[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [pendingKycUsers, setPendingKycUsers] = useState<AdminKycReviewItem[]>([]);
  const [linkedBookingIdForOrder, setLinkedBookingIdForOrder] = useState<string | null>(null);

  const [activeRole, setActiveRole] = useState<PlatformRole>(initialParams.role);
  // A role named in the link (a console deep link) or picked in this session wins over the role
  // stored in the profile, which only arrives after the account loads. Without this the console
  // jumps from the requested desk to the stored one seconds after opening.
  const chosenRole = useRef<PlatformRole | null>(
    new URLSearchParams(window.location.search).has('role') && initialParams.role !== 'tourist' ? initialParams.role : null,
  );
  const [reading,setReading]=useState(()=>initialParams.tab !== 'about' && new URLSearchParams(window.location.search).has('read'))
  const [activeTab, setActiveTabRaw] = useState<AppTab>(initialParams.tab);
  const [sosTopic, setSosTopic] = useState<SosTopicId>(initialParams.sosTopic);
  const publicDestinations = useMemo(() => destinations.filter(isPublicDestination), [destinations]);
  useEffect(()=>{ registerDestinationZones(destinations); },[destinations]);
  const infoPage = activeTab === 'about' ? aboutRoute(location.pathname) : undefined;
  // Filters belong to the page they were set on. They are removed from the address synchronously, before the new
  // page mounts, so it cannot read the previous page's filters.
  const setActiveTab = (next: AppTab) => {
    if(next!==activeTab&&!restoringHistoryRef.current)setShopId(undefined);
    if (next !== activeTab && !restoringHistoryRef.current && typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (PAGE_FILTER_KEYS.some((k) => p.has(k))) {
        PAGE_FILTER_KEYS.forEach((k) => p.delete(k));
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${p.toString() ? `?${p}` : ''}`);
      }
    }
    if (next !== activeTab && !restoringHistoryRef.current) setActiveProjectId(null);
    setActiveTabRaw(next);
  };
  const lastPageKeyRef = useRef<string | null>(null);

  /** Level change (L1→L4): start at the top with focus on the new heading once it renders; Back restores focus and scroll (design-and-voice §12 item 17). */
  const scheduleRouteFocus = (pageKey: string) => {
    const focusHeading = () => {
      const main = document.getElementById('main');
      if (!main) return false;
      const heading = main.querySelector<HTMLElement>('h1');
      if (heading) heading.tabIndex = -1;
      (heading ?? main).focus({preventScroll: true});
      return true;
    };
    let tries = 0, checks = 0, placed = false;
    // Wait for the new level to render, focus its heading, then re-focus while React swaps in lazy chunks.
    const attempt = () => {
      const main = document.getElementById('main');
      if (!main?.querySelector('h1') && tries++ < 20) return void setTimeout(attempt, 50);
      window.scrollTo({top: 0, behavior: 'instant'});
      placed = focusHeading();
      const watch = () => {
        if (checks++ > 6) return;
        // Only focus lost with a replaced element is put back. A control the guest has since reached, such as SOS, keeps it.
        const at = document.activeElement;
        if (!at || at === document.body || (!placed && !document.getElementById('main')?.contains(at))) placed = focusHeading();
        setTimeout(watch, 200);
      };
      setTimeout(watch, 200);
    };
    setTimeout(attempt, 0);
  };
  const lastFilterSigRef = useRef('');
  const restoringHistoryRef = useRef(false);
  // Counts Back/Forward steps. Effects of a render made before the latest step must not touch history.
  const historyStep = useRef(0);
  const [renderedStep, setRenderedStep] = useState(0);
  const [realEstateView, setRealEstateView] = useState<'listings' | 'projects' | 'featured'>(initialParams.view);
  const [shopId,setShopId]=useState(()=>readShopId(initialParams.tab));
  const shop=useMemo(()=>resolveShop(activeTab,shopId,catalogVerticals),[activeTab,shopId,catalogVerticals]);
  const [marketVisit, newMarketVisit]=useState(0);
  const [realEstateDealIntent, setRealEstateDealIntent] = useState<
    'all' | 'rent_short' | 'rent_long' | 'buy' | null
  >(initialParams.reMode);
  const [experienceVerticalFilter, setExperienceVerticalFilter] = useState<string>(
    initialParams.exp
  );
  const [investmentSection, setInvestmentSection] = useState<
    'all' | 'new_builds' | 'resale' | 'assignments' | 'directory' | 'developers'
  >(initialParams.inv);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(initialParams.project);

  const [serviceCategoryFilter, setServiceCategoryFilter] = useState<ServicesFilterKey>(
    initialParams.svc
  );
  const [situationQuery,setSituationQuery]=useState(saved?.marketMode==='situations'?saved.query:'');
  const [chapter, setChapter] = useState<ChapterId | undefined>(initialParams.sit);
  const [situationId, setSituationId] = useState<string | undefined>(initialParams.life);
  const { rows: allSituations } = useSituations();
  const situations = useMemo(() => visibleSituations(allSituations, activeDestinationId), [allSituations, activeDestinationId]);
  const [visaType, setVisaType] = useState<VisaType>('nomad');
  const [showQuiz, setShowQuiz] = useState(false);

  const [retryingCatalog, setRetryingCatalog] = useState(false);
  const [online,setOnline]=useState(()=>navigator.onLine);
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener('online',update);
    window.addEventListener('offline',update);
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)};
  },[]);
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
    unitId?:string; projectId?:string;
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

  const isAuthenticated = Boolean(firebaseUser && firebaseUser.emailVerified);
  const hasUnverifiedSession = Boolean(firebaseUser && !firebaseUser.emailVerified);
  useEffect(() => {
    if (!authReady) return;
    if (isAuthenticated) {
      const display = (profile?.name || firebaseUser?.displayName || '').trim();
      const firstName = display.split(/\s+/)[0] || '';
      const initials = (display || 'G')
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      const next = { firstName, initials };
      setAuthHeaderHint(next);
      try {
        window.localStorage.setItem('myuno_auth_hint', JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
    } else {
      setAuthHeaderHint(null);
      try {
        window.localStorage.removeItem('myuno_auth_hint');
      } catch {
        /* storage unavailable */
      }
    }
  }, [authReady, isAuthenticated, profile?.name, firebaseUser?.displayName]);
  const canPublish =
    isAdmin || Boolean(profile?.activeRoles?.some((r) => r === 'owner' || r === 'provider'));
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [partnersReady,setPartnersReady]=useState(false)
  const [opsReady,setOpsReady]=useState(false)
  const [queueReady, setQueueReady] = useState(false);
  const [queueRetry, setQueueRetry] = useState(0);
  const liveUid = isAuthenticated ? firebaseUser!.uid : null;
  const activeAgreement = partnersReady && liveUid && activeTab==='consoles'
    ? partnerAccounts.find(a=>a.id===agreementId && a.status==='approved' &&
        a.userId===liveUid && a.destinationId===activeDestinationId) : undefined;
  useEffect(()=>{ if(activeTab!=='consoles')setAgreementId(undefined) },[activeTab]);
  useEffect(()=>{setAgreementId(undefined)},[liveUid]);

  const pages=usePages(activeDestinationId);
  const shelf=useAccountShelf(liveUid,activeDestinationId);
  const savedPropertyIds=shelf.items.homes;
  const handleToggleSaveProperty=(id:string)=>shelf.toggle('homes',id);

  // Live updates: statuses, replies and payments appear without a reload.
  useEffect(() => {
    setOpsReady(false);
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
      adminRevoked: () => {
        // Discard cached privileged views and in-flight reads, including nested editors.
        loadGeneration.current++;
        resetWorkspace();
      },
      bookings: setBookings,
      invoices: (rows) => setInvoices(rows.filter((invoice) => !invoice.cancelledAt)),
      serviceTickets: setServiceTickets,
      enquiries: setEnquiries,
      enquiriesSynced: setQueueReady,
      opsSynced: isAdmin?setOpsReady:undefined,
      emergencyRequests: setEmergencyRequests,
      notifications: setNotifications,
    });
  }, [liveUid, isAdmin, queueRetry, resetWorkspace]);

  // A stale partner decision must not appear to be an empty approval queue.
  useEffect(() => {
    setPartnersReady(false);
    setPartnerAccounts([]);
    if (!liveUid) return;
    return live(({ fs: { collection, onSnapshot, query, where }, db }) => {
      const accounts = collection(db, 'partnerAccounts');
      const scope = isAdmin ? accounts : query(accounts, where('userId', '==', liveUid));
      return onSnapshot(scope, { includeMetadataChanges: true }, snapshot => {
        setPartnersReady(!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites);
        setPartnerAccounts(snapshot.docs.map(row => ({ ...row.data(), id: row.id } as PartnerAccount)));
      }, () => {
        setPartnersReady(false);
        setPartnerAccounts([]);
      });
    });
  }, [liveUid, isAdmin, queueRetry]);

  const loadGeneration = useRef(0);
  const lastBootScopeRef = useRef<string | null>(null);
  // Lists the operator opened in this visit; a refresh reads those again and no others.
  const openedRecords = useRef(new Set<DeskRecords>());
  const loadDeskRecords = useCallback(async (kind: DeskRecords) => {
    const generation = loadGeneration.current;
    const rows = await fetchDeskRecords(kind);
    if (generation !== loadGeneration.current || !openedRecords.current.has(kind)) return;
    if (kind === 'investmentInquiries') setInvestmentInquiries(rows as InvestmentInquiry[]);
    else if (kind === 'workOrders') setWorkOrders(rows as WorkOrder[]);
    else setCrmLeads(rows as CrmLead[]);
  }, []);
  const needRecords = useCallback((kind: DeskRecords) => {
    if (openedRecords.current.has(kind)) return;
    openedRecords.current.add(kind);
    // A failed read must not look like an empty list. The retry in the notice reads it again.
    loadDeskRecords(kind).catch(() => setCatalogError(true));
  }, [loadDeskRecords]);
  const loadWorkspaceData = useCallback(
    async (user: User | null, destId: string, retry = false) => {
      // Late refreshes from an old booking form cannot replace another region.
      if (destId !== destinationRef.current) return;
      const generation = ++loadGeneration.current;
      const signedIn = Boolean(user && user.emailVerified);
      const fallbackDestName = SEED_DESTINATIONS.find((d) => d.id === destId)?.name || 'Phuket';
      setRetryingCatalog(retry);
      try {
        setCatalogError(false);
        // The SDK can remain offline briefly after connectivity has returned.
        // Only repeat the read probe on explicit retry, never writes or a superseded user's load.
        let seeded = false;
        if (retry) {
          for (const wait of [0, 500, 1500, 4000, 6000]) {
            if (wait) await new Promise(resolve => setTimeout(resolve, wait));
            if (generation !== loadGeneration.current) return;
            try {
              seeded = await checkCatalogSeeded(true);
              break;
            } catch (err) {
              if (wait === 6000 || !/offline|unavailable|network|Нет соединения/i.test(String(err))) throw err;
            }
          }
          if (generation !== loadGeneration.current) return;
          setCatalogSeeded(seeded);
        }

        const [probeSeeded, loadedDestinations, loadedRegistries, scoped, fsStaff, fsReviews] = await Promise.all([
          retry ? Promise.resolve(seeded) : checkCatalogSeeded(false),
          fetchDestinations(),
          fetchPlatformRegistries().catch(() => buildDefaultPlatformRegistries()),
          readWorkspaceScope(
            signedIn ? user!.uid : undefined,
            signedIn ? ensureUserAccount(user!, destId, fallbackDestName) : Promise.resolve(null),
            () => generation === loadGeneration.current,
          ),
          fetchStaffRoster(),
          fetchReviews().catch(() => []),
        ]);
        if (generation !== loadGeneration.current || !scoped) return;
        const {accountState, stays: fsStays, providers: fsProviders, investments: fsInvestments,
          charters: fsCharters, complexes: fsComplexes, verticals: fsVerticals, offerings: fsOfferings,
          promos: fsPromos, pendingKyc: fsPendingKyc, ops} = scoped;
        if (!retry) {
          seeded = probeSeeded;
          setCatalogSeeded(seeded);
        }

        const effectiveDestinations =
          loadedDestinations.length > 0 ? loadedDestinations : SEED_DESTINATIONS;
        setDestinations(effectiveDestinations);
        setRegistries(loadedRegistries);
        syncCanonicalCurrencies(loadedRegistries.currencies);

        // Demo rows are generated only for an explicit demo preview; live catalogs never load the seed module.
        const seedLib = preview && !seeded ? await import('./data/seedCatalog') : null;
        if (generation !== loadGeneration.current) return;

        function applyCatalog(
          homes: StayListing[], providers: ServiceProvider[], investments: InvestmentProperty[],
          fleet: CharterListing[], projects: PropertyComplex[], verticals: CatalogVertical[],
          offerings: CatalogOffering[], staff: StaffMember[], promos: PlatformPromotion[]
        ) {
          // An empty live collection is a valid result, including after unpublishing.
          const demo = preview && !seeded;
          const fill = <T,>(rows: T[], sample: () => T[]) => demo && !rows.length ? sample() : rows;
          setStays(hideMigrated(fill(homes, () => seedLib!.buildSeedStays('catalog_preview').map(withPreviewMedia)), projects, 'stay'));
          setServiceProviders(fill(providers, () => seedLib!.buildSeedProviders('catalog_preview')));
          setInvestmentProperties(hideMigrated(fill(investments, () => seedLib!.buildSeedInvestments('catalog_preview').map(withPreviewMedia)), projects, 'investment'));
          setCharters(fill(fleet, () => seedLib!.buildSeedCharters('catalog_preview').map(withPreviewMedia)));
          setPropertyComplexes(fill(projects, () => seedLib!.buildSeedProperties('catalog_preview').map(withPreviewMedia)));
          setCatalogVerticals(fill(verticals, () => seedLib!.buildSeedCatalogVerticals()));
          setCatalogOfferings(fill(offerings, () => seedLib!.buildSeedCatalogOfferings('catalog_preview').map(withPreviewMedia)));
          setStaffRoster(fill(staff, () => seedLib!.buildSeedStaffRoster()));
          setPromotions(promos);
          setFleetNeedsSync(preview && seeded && (!fleet.length || !projects.length || !verticals.length || !staff.length));
        }

        if (signedIn && accountState && ops) {
          const verifiedAdmin = accountState.isAdmin;
          setIsAdmin(verifiedAdmin);
          setProfile(accountState.profile);
          setRelocationChecklist(accountState.relocationTasks);
          const pinned = chosenRole.current;
          setActiveRole(roleAfterAccountLoad(pinned, verifiedAdmin, accountState.profile.currentRole));

          applyCatalog(fsStays, fsProviders, fsInvestments, fsCharters, fsComplexes, fsVerticals, fsOfferings, fsStaff, fsPromos);
          setReviews(fsReviews);
          setPendingKycUsers(fsPendingKyc);
          const opened = verifiedAdmin ? openedRecords.current : new Set<DeskRecords>();
          if (!opened.has('investmentInquiries')) setInvestmentInquiries(ops.investmentInquiries);
          if (!opened.has('workOrders')) setWorkOrders(ops.workOrders);
          if (!opened.has('crmLeads')) setCrmLeads(ops.crmLeads);
          await Promise.all([...opened].map(loadDeskRecords));
        } else {
          openedRecords.current.clear();
          setIsAdmin(false);
          setProfile(null);

          applyCatalog(fsStays, fsProviders, fsInvestments, fsCharters, fsComplexes, fsVerticals, fsOfferings, fsStaff, fsPromos);
          setEmergencyRequests([]);
          setPartnerAccounts([]);
          setReviews(fsReviews);
          setPendingKycUsers([]);
          setRelocationChecklist([]);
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
        const seedDev = await import('./data/seedCatalog');
        if (generation !== loadGeneration.current) return;
        setDestinations(SEED_DESTINATIONS);
        setRegistries(registries);
        syncCanonicalCurrencies(registries.currencies);
        setStays(seedDev.buildSeedStays('catalog_preview').map(withPreviewMedia));
        setServiceProviders(seedDev.buildSeedProviders('catalog_preview'));
        setInvestmentProperties(seedDev.buildSeedInvestments('catalog_preview').map(withPreviewMedia));
        setCharters(seedDev.buildSeedCharters('catalog_preview').map(withPreviewMedia));
        setPropertyComplexes(seedDev.buildSeedProperties('catalog_preview').map(withPreviewMedia));
        setCatalogVerticals(seedDev.buildSeedCatalogVerticals());
        setCatalogOfferings(seedDev.buildSeedCatalogOfferings('catalog_preview').map(withPreviewMedia));
        setStaffRoster(seedDev.buildSeedStaffRoster());
        setPromotions([]);
        setReviews([]);
      } finally {
        if (generation === loadGeneration.current) { setDbLoading(false); setRetryingCatalog(false); }
      }
    },
    [syncCanonicalCurrencies]
  );

  const resolveAuthWaiters = useCallback(() => {
    const waiters = authWaitersRef.current.splice(0, authWaitersRef.current.length);
    for (const done of waiters) done();
  }, []);

  useEffect(() => {
    // The first render does not wait for Firebase. The SDK restores a session asynchronously, so
    // the boot scope is anonymous exactly as before; the auth listener switches it once known.
    const initialDest = destinationRef.current;
    const initialUser = firebaseIfLoaded()?.auth.currentUser ?? null;
    lastBootScopeRef.current = `${initialDest}|${initialUser?.emailVerified ? initialUser.uid : 'anon'}`;
    void loadWorkspaceData(initialUser, initialDest);

    return live(({ au, auth }) => au.onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthRevision((r) => r + 1);
      if (user) setAuthError(null);
      if (user?.emailVerified) {
        setAuthModalOpen(false);
        resolveAuthWaiters();
      }
      setAuthReady(true);
      const nextScope = `${destinationRef.current}|${user?.emailVerified ? user.uid : 'anon'}`;
      if (lastBootScopeRef.current === nextScope) return;
      lastBootScopeRef.current = nextScope;
      void loadWorkspaceData(user, destinationRef.current);
    }));
  }, [loadWorkspaceData, resolveAuthWaiters]);

  const handleEmailVerified = useCallback(
    (verifiedUser: User) => {
      setFirebaseUser(verifiedUser);
      setAuthRevision((r) => r + 1);
      setAuthError(null);
      const nextScope = `${destinationRef.current}|${verifiedUser.uid}`;
      if (lastBootScopeRef.current !== nextScope) {
        lastBootScopeRef.current = nextScope;
        void loadWorkspaceData(verifiedUser, destinationRef.current);
      }
      resolveAuthWaiters();
    },
    [loadWorkspaceData, resolveAuthWaiters]
  );

  const openAuthDialog = useCallback(
    (requestedMode?: AuthViewMode): Promise<void> => {
      setAuthError(null);
      const mode: AuthViewMode =
        firebaseUser && !firebaseUser.emailVerified ? 'verify' : requestedMode ?? 'signin';
      setAuthModalMode(mode);
      setAuthModalOpen(true);
      return new Promise<void>((resolve) => {
        authWaitersRef.current.push(resolve);
      });
    },
    [firebaseUser]
  );

  const closeAuthDialog = useCallback(() => {
    setAuthModalOpen(false);
    resolveAuthWaiters();
  }, [resolveAuthWaiters]);

  const handleSignIn = useCallback(() => openAuthDialog(), [openAuthDialog]);

  const handleSignOut = async () => {
    // Only a loaded Drive module can hold a token; import() of a loaded module resolves at once.
    await import('./services/googleDrive').then(m => m.clearDriveAccessToken(), () => undefined);
    const { au, auth } = await firebase();
    await au.signOut(auth);
    setLinkedBookingIdForOrder(null);
    clearSchedules();
    clearPartnerDrafts();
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
    const ok = (await askConfirm(
      t(
        'Удалить демонстрационный каталог? Будут удалены только объекты из встроенного набора (по их идентификаторам). Объекты, добавленные вами, не затрагиваются. Если на демо-объекты уже есть брони, сначала разберитесь с ними.',
        'Delete the demo catalog? Only records from the built-in set (by their ids) are removed. Records you added yourself are not touched. If demo items already have bookings, resolve those first.'
      )
    ));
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

  const switchWorkspace = useCallback(async (id: string) => {
    if (id === destinationRef.current) return;
    destinationRef.current = id;
    loadGeneration.current++;
    lastBootScopeRef.current = `${id}|${firebaseUser?.emailVerified ? firebaseUser.uid : 'anon'}`;
    setDbLoading(true);
    setActiveDestinationId(id);
    if (authReady) await loadWorkspaceData(firebaseUser, id);
  }, [authReady, firebaseUser, loadWorkspaceData]);

  const handleDestinationSwitch = async (id: string) => {
    if (id === destinationRef.current) return;
    setActiveProjectId(null);
    await switchWorkspace(id);
  };

  // Back/Forward: restore the page the URL describes.
  useEffect(() => {
    const onPop = () => {
      setRenderedStep(++historyStep.current);
      const next = getInitialUrlParams();
      // The hero is controlled. A reload on a result page drops its in-memory mode.
      if (next.tab === 'home') setHomeMode(window.history.state?.draft?.marketMode ?? 'all');
      setShopId(readShopId(next.tab));
      if(next.tab==="services"||next.tab==="experiences")newMarketVisit(n=>n+1);
      restoringHistoryRef.current = lastPageKeyRef.current !== marketPageKey(marketParams(location.pathname, location.search));
      if (next.dest !== destinationRef.current) void switchWorkspace(next.dest);
      nextSearch.current = undefined;
      const search: HeroSearchPayload | undefined = window.history.state?.search;
      setHeroSearchRequest(search?.marketMode === 'rent' ? search : null);
      setHeroBuySearch(search?.marketMode === 'buy' ? { ...search, criteria: search.buy } : null);
      setHeroExpSearch(search?.marketMode === 'experiences' ? { ...search, date: search.checkInDate } : null);
      setSituationQuery(search?.marketMode==='situations'?search.query:'');
      setHeroServiceSearch(search?.marketMode === 'services' ? search : null);
      setServiceCategoryFilter(next.svc);
      setExperienceVerticalFilter(next.exp);
      setInvestmentSection(next.inv);
      setRealEstateDealIntent(next.reMode??"all");setChapter(next.sit);setSituationId(next.life);
      setSosTopic(next.sosTopic);
      setActiveTab(next.tab);
      setActiveProjectId(next.project);
      setRealEstateView(next.view);
      if (next.tab === 'about') {
        restoringHistoryRef.current = false;
        if (location.hash) {
          requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
          return;
        }
      }
      const y=history.state?.returnY || 0;
      window.scrollTo({ top: 0 });
      const homeScroll = next.tab === 'home' && history.state?.homeScroll;
      if(y || homeScroll) {
        const url=location.href;
        // Storefront cards and photos arrive in stages, so the layout keeps moving for a moment.
        // Re-apply the position until it holds; stop as soon as the guest scrolls, touches or types.
        let userMoved=false;
        const stop=()=>{userMoved=true};
        const events=['wheel','touchstart','keydown','mousedown'] as const;
        events.forEach(e=>window.addEventListener(e,stop,{once:true,passive:true}));
        const settle=(left:number)=>setTimeout(()=>{
          if(location.href !== url || userMoved){events.forEach(e=>window.removeEventListener(e,stop));return}
          if(homeScroll && left===6) restoreHomeScroll(homeScroll);
          if(y && Math.abs(window.scrollY-y)>2) window.scrollTo({top:y, behavior:'instant'});
          if(left>1) settle(left-1); else events.forEach(e=>window.removeEventListener(e,stop));
        },400);
        settle(6);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [switchWorkspace]);
  const handleRoleSwitch = async (role: PlatformRole, keepCurrentTab = false) => {
    const safeRole: PlatformRole =
      !isAdmin && (role === 'admin' || role === 'finance' || role === 'crm') ? 'tourist' : role;
    chosenRole.current = safeRole;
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
    if (target.search?.trim() && (target.tab === 'services' || target.tab === 'experiences')) {
      const stamp = { query: target.search.trim().slice(0, 80), timestamp: Date.now() };
      if (target.tab === 'services') setHeroServiceSearch(stamp);
      else setHeroExpSearch(stamp);
    }
    if (target.serviceCategory) {
      setServiceCategoryFilter(target.serviceCategory as ServicesFilterKey);
    } else if (target.tab === 'services') {
      setServiceCategoryFilter('All');
    }
    setActiveTab(target.tab);
  };

  const handleBookStay = async (params: {
    bundleLine?: import('./domain/bundle').BundleLine;
    stay: StayListing;
    durationMonths: number;
    durationUnit?: 'days' | 'months';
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
      if (firebaseUser?.emailVerified) throw new Error(t('Загружаем профиль. Попробуйте ещё раз через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Чтобы оформить заказ, войдите в аккаунт и подтвердите адрес электронной почты.', 'Order not created. Sign in and verify your email.'));
    }
    setBookingLoading(params.stay.id);
    try {
      const receipt = await createStayBooking({
        stay: params.stay,
        durationMonths: params.durationMonths,
        durationUnit: params.durationUnit,
        checkInDate: params.checkInDate,
        notes: params.notes,
        totalAmountOverride: params.totalAmountOverride,
        paymentMethod: params.paymentMethod,
        paymentReference: params.paymentReference,
        bundleLine: params.bundleLine,
        receiptNumber: params.receiptNumber,
        promoCode: params.promoCode,
        discountAmount: params.discountAmount,
        profile,
        userId: firebaseUser.uid,
      });
      if (params.bundleLine) return;
      track('order_submit',{kind:'stay',destination:activeDestinationId});
      await loadWorkspaceData(firebaseUser, activeDestinationId);
      return receipt;
    } finally {
      setBookingLoading(null);
    }
  };


  const handleBookCharter = async (params: {
    bundleLine?: import('./domain/bundle').BundleLine;
    charter: CharterListing;
    yachtRoute?: {name:string;quotedThb:number};
    guestsCount?: number;
    durationDays: number;
    startDate: string;
    notes?: string;
    deliveryPoint?: DeliveryPoint;
    relatedBookingId?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    promoCode?: string;
    discountAmount?: number;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (firebaseUser?.emailVerified) throw new Error(t('Загружаем профиль. Попробуйте ещё раз через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Чтобы оформить заказ, войдите в аккаунт и подтвердите адрес электронной почты.', 'Order not created. Sign in and verify your email.'));
    }
    setCharterBookingLoading(params.charter.id);
    try {
      const receipt = await createCharterBooking({
        charter: params.charter,
        yachtRoute:params.yachtRoute,
        guestsCount: params.guestsCount,
        durationDays: params.durationDays,
        startDate: params.startDate,
        notes: params.notes,
        deliveryPoint: params.deliveryPoint,
        relatedBookingId: params.relatedBookingId,
        paymentMethod: params.paymentMethod,
        paymentReference: params.paymentReference,
        bundleLine: params.bundleLine,
        receiptNumber: params.receiptNumber,
        promoCode: params.promoCode,
        discountAmount: params.discountAmount,
        profile,
        userId: firebaseUser.uid,
      });
      if (params.bundleLine) return;
      track('order_submit',{kind:'charter',destination:activeDestinationId});
      await loadWorkspaceData(firebaseUser, activeDestinationId);
      return receipt;
    } finally {
      setCharterBookingLoading(null);
    }
  };

  const handleBookComplexUnit = async (params: {
    bundleLine?: import('./domain/bundle').BundleLine;
    complex: PropertyComplex;
    unitName: string;
    unitId?:string;
    durationCount: number;
    durationUnit: 'months' | 'days';
    unitRate: number;
    totalAmountOverride?: number;
    guestsCount?:number;
    quotedThb?: number;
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
      if (firebaseUser?.emailVerified) throw new Error(t('Загружаем профиль. Попробуйте ещё раз через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Чтобы оформить заказ, войдите в аккаунт и подтвердите адрес электронной почты.', 'Order not created. Sign in and verify your email.'));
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
      if (params.bundleLine) return;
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
      throw new Error(t('Не удалось отправить заявку. Проверьте, что вы вошли в аккаунт, и попробуйте ещё раз.', 'Request not sent. Check sign-in and retry.'));
    }
    await createPropertyPurchaseInquiry({
      ...params,
      profile,
      userId: firebaseUser.uid,
    });
    // The transaction already returned a purchase receipt. Reload failure cannot undo it.
    void loadWorkspaceData(firebaseUser, activeDestinationId).catch(() => setDbLoading(false));
  };

  const handleCreateComplex = async (params: {
    complex: Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'image' | 'rating'>;
    initialUnit?: Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>;
    units?: Array<Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>>;
    structure?: import('./services/propertyStructure').PropertyStructureInput;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error(t("Войдите в аккаунт и сохраните изменения ещё раз.", "Sign in and save again."));
    }
    await createPropertyComplex({
      ...params,
      userId: firebaseUser.uid,
      isAdmin,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleUpdateComplex = async (params: {
    expectedUpdatedAt: PropertyComplex['updatedAt'] | null;
    appendUnitsOnly?: boolean;
    propertyId: string;
    patch: Partial<
      Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'rating' | 'image'>
    >;
    units?: StudioUnitDraft[];
    structure?: import('./services/propertyStructure').PropertyStructureInput;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error(t("Войдите в аккаунт и сохраните изменения ещё раз.", "Sign in and save again."));
    }
    await updatePropertyComplex({
      ...params,
      userId: firebaseUser.uid,
      isAdmin,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleBookOffering = async (params: {
    childrenCount?:number; childUsd?:number; childMaxAge?:number;
    bundleLine?: import('./domain/bundle').BundleLine;
    offering: CatalogOffering;
    vertical?: CatalogVertical;
    quantity: number;
    scheduledDate: string;
    notes?: string;
    deliveryPoint?: DeliveryPoint;
    relatedBookingId?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    promoCode?: string;
    discountAmount?: number;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (firebaseUser?.emailVerified) throw new Error(t('Загружаем профиль. Попробуйте ещё раз через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Чтобы оформить заказ, войдите в аккаунт и подтвердите адрес электронной почты.', 'Order not created. Sign in and verify your email.'));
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
      if (params.bundleLine) return;
      await loadWorkspaceData(firebaseUser, activeDestinationId);
    } finally {
      setCharterBookingLoading(null);
    }
  };

  const handleCreateOffering = async (
    input: Omit<CatalogOffering, 'id' | 'ownerId' | 'approvalStatus' | 'image'> & { image?: string },
    reviewOnly = false
  ) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error('verified-session-required');
    }
    await createCatalogOffering(input, firebaseUser.uid, isAdmin, reviewOnly);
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
      throw new Error(t("Войдите в аккаунт и отправьте запрос ещё раз.", "Request not sent. Sign in and try again."));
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
    bundleLine?: import('./domain/bundle').BundleLine;
    provider: ServiceProvider;
    dateScheduled: string;
    notes?: string;
    deliveryPoint?: DeliveryPoint;
    relatedBookingId?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    promoCode?: string;
    discountAmount?: number;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
      if (firebaseUser?.emailVerified) throw new Error(t('Загружаем профиль. Попробуйте ещё раз через несколько секунд.', 'Profile loading. Try again in a few seconds.'));
      await handleSignIn();
      throw new Error(t('Чтобы оформить заказ, войдите в аккаунт и подтвердите адрес электронной почты.', 'Order not created. Sign in and verify your email.'));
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
        deliveryPoint: params.deliveryPoint,
        relatedBookingId: params.relatedBookingId,
        paymentMethod: params.paymentMethod,
        paymentReference: params.paymentReference,
        bundleLine: params.bundleLine,
        receiptNumber: params.receiptNumber,
        promoCode: params.promoCode,
        discountAmount: params.discountAmount,
        profile,
        userId: firebaseUser.uid,
        partnerAccount: matchedPartner || null,
        commissionsRegistry: registries.commissions,
      });
      if (params.bundleLine) return;
      track('order_submit',{kind:'service',destination:activeDestinationId});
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
  }, reviewOnly = false) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error('verified-session-required');
    }
    await createServiceProviderListing(input, firebaseUser.uid, isAdmin, reviewOnly);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleCompleteTicket = async (ticket: ServiceTicket) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите в аккаунт и подтвердите адрес электронной почты.', 'Sign in and verify your email.'));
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
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите в аккаунт и подтвердите адрес электронной почты.', 'Sign in and verify your email.'));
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
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите в аккаунт и подтвердите адрес электронной почты.', 'Sign in and verify your email.'));
    await settleUnpaidInvoice({
      ...params,
      actingUid: firebaseUser.uid,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const requestRefundReference = async (invoice?: Invoice, booking?: BookingRecord) => {
    if (invoice?.status === 'escrow' && isAdmin && invoice.billingType !== 'service') {
      const order = booking ?? bookings.find(b => b.id === invoice.referenceId);
      const terms = savedCancellation(order?.rentalTerms, lang === 'ru');
      if (terms && !(await askConfirm([
        terms,
        t('Проверили право на полный возврат по сохранённым условиям?', 'Have you verified eligibility for a full refund under the saved terms?')
      ].join('\n\n')))) throw new Error(t('Возврат не подтверждён.', 'Refund not confirmed.'));
    }
    if (invoice?.status !== 'escrow' || !offlinePayment(invoice.paymentMethod)) return;
    if (!isAdmin) throw new Error(t('Чтобы оформить возврат, обратитесь к администратору.', 'Contact the administrator for a refund.'));
    const reference = window.prompt(t(
      'Укажите номер операции из банковской выписки. Запись подтвердит уже выполненный возврат. Деньги повторно не спишутся.',
      'Enter the reference of a completed refund. Recording it does not transfer money.'
    ))?.trim();
    if (!reference || !/^[A-Za-z0-9 ./_:-]{4,128}$/.test(reference)) {
      throw new Error(t('Не удалось сохранить возврат. Укажите номер операции длиной от 4 до 128 символов.', 'Refund not recorded. A reference of 4–128 characters is required.'));
    }
    return reference;
  };

  const handleCancelBookingRefund = async (params: {
    booking: BookingRecord;
    invoice?: Invoice;
    reason?: string;
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите в аккаунт и подтвердите адрес электронной почты.', 'Sign in and verify your email.'));
    const matchingInvoice =
      params.invoice || invoices.find((inv) => inv.referenceId === params.booking.id);
    await cancelBookingAndProcessRefund({
      booking: params.booking,
      invoice: matchingInvoice,
      reason: params.reason,
      refundReference: await requestRefundReference(matchingInvoice, params.booking),
      actingUid: firebaseUser.uid,
      isAdmin,
    });
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleReleaseOrRefundInvoice = async (params: {
    invoice: Invoice;
    nextStatus: 'paid' | 'refunded';
  }) => {
    if (!firebaseUser || !firebaseUser.emailVerified) throw new Error(t('Войдите в аккаунт и подтвердите адрес электронной почты.', 'Sign in and verify your email.'));
    await issueInvoiceRefundOrRelease({
      invoice: params.invoice,
      nextStatus: params.nextStatus,
      refundReference: params.nextStatus === 'refunded' ? await requestRefundReference(params.invoice) : undefined,
      actingUid: firebaseUser.uid,
      isAdmin,
    });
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
    await addUserRelocationTasks(firebaseUser.uid, [input]);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleAddSteps = async (situation: Situation, steps: string[]) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleSignIn();
      return;
    }
    const category = chapters.find((c) => c.id === situation.chapter)!.task;
    await addUserRelocationTasks(firebaseUser.uid, steps.map((title) => ({
      destinationId: activeDestinationId, title, category, dueDate: '', details: planNote(situation.id),
    })));
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  // Trip plan ticks must feel instant: keep the changed rows here instead of reloading the whole workspace.
  const saveTrip = async (trip: Trip) => {
    if (!liveUid) return;
    const destinationId = activeDestinationId, id = tripTaskId(destinationId), details = tripDetails(trip);
    await saveUserTrip(liveUid, destinationId, id, details);
    setRelocationChecklist(rows => rows.some(x => x.id === id) ? rows.map(x => x.id === id ? { ...x, details } : x)
      : [...rows, { id, userId: liveUid, destinationId, title: 'Trip plan', category: 'arrival', status: 'pending', dueDate: '', details }]);
  };
  /** Which step of the trip plan a catalogue record belongs to. */
  const tripStep: StepLookup = id => {
    const reference = shownServices().find(x => x.id === id);
    if (reference) return stepOfCategory(reference.category);
    const fleet = charters.find(x => x.id === id);
    if (fleet) return stepOfCategory(fleet.category);
    const offer = catalogOfferings.find(x => x.id === id);
    if (offer) return stepOfCategory(serviceNode(offer)?.category) ?? stepOfCategory(offer.verticalId) ?? stepOfCategory(offer.subcategory);
    return stepOfCategory(serviceProviders.find(x => x.id === id)?.category);
  };

  const handleRemoveTasks = async (ids: string[]) => {
    if (!firebaseUser) return;
    await removeUserRelocationTasks(firebaseUser.uid, ids);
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

  const handleModerateListing: React.ComponentProps<typeof Consoles>['onModerateListing'] = async (collection, reviewed, status) => {
    await moderateListing(collection, reviewed.id, status, reviewed);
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
    experienceParty?: {children:number; departure:string};
    buyerBrief?: import('./domain/buyerBrief').PurchaseBrief;
    onCreated?: (id:string)=>void;
    enquiryType: EnquiryType;
    subjectTitle: string;
    propertyId?: string;
    propertyCode?: string;
    unitName?: string;
    serviceId?: string;
    situationCategory?: string;
    urgency?: SituationUrgency;
    relatedBookingId?: string;
    targetOwnerId?: string;
    partnerId?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    guestChannel?: GuestChannel;
    checkInDate?: string;
    checkOutDate?: string;
    guests?: number;
    message: string;
  }) => {
    if (!firebaseUser) {
      const {onCreated:_thread,guestChannel,clientName,clientPhone,clientEmail,relatedBookingId:_stay,targetOwnerId:_owner,partnerId:_partner,...enquiry}=params;
      // The server takes the supplier from the listing itself; a visitor cannot choose who receives the request.
      await sendAsGuest({...enquiry,destinationId:activeDestinationId},{name:clientName==='Guest'?'':clientName,phone:clientPhone,email:clientEmail,channel:guestChannel});
      // The reply goes to a phone, so the trip plan on this device remembers that the step was requested.
      noteAsked(activeDestinationId,enquirySteps(enquiry,tripStep),destinationDay(activeDestinationId));
      return;
    }
    if (!firebaseUser.emailVerified) {
      await handleSignIn();
      throw new Error(t('Чтобы отправить заявку, войдите в аккаунт и подтвердите адрес электронной почты.', 'Enquiry not sent. Sign in, verify your email and submit again.'));
    }
    const current = profile?.userId === firebaseUser.uid ? profile : null;
    const {onCreated,guestChannel:_channel,...details}=params;
    const enquiryId=await createCustomerEnquiry({
      ...details,
      userId: firebaseUser.uid,
      destinationId: activeDestinationId,
      clientName: params.clientName || current?.name || firebaseUser.displayName || 'Guest',
      clientEmail: params.clientEmail || current?.email || firebaseUser.email || '',
      clientPhone: params.clientPhone || current?.phone || '',
    });
    onCreated?.(enquiryId);
    void loadWorkspaceData(firebaseUser, activeDestinationId).catch(() => setDbLoading(false));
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
    // Removing the pinned role hands the choice back to the profile.
    if (chosenRole.current === role && profile.activeRoles.includes(role)) chosenRole.current = null;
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

  const handleKycReview = async (uid: string,id: string, version: string,method:'reject'|'attachment'|'original',notes?:string) => {
    if (!firebaseUser || !isAdmin) throw new Error('Administrator access required');
    await reviewKycUpload(uid,id,version,method,notes);
    await loadWorkspaceData(firebaseUser, activeDestinationId);
  };

  const handleSaveDestination = async (config: DestinationConfig) => {
    await saveDestinationPreset(config);
    await loadWorkspaceData(firebaseUser, destinationRef.current);
  };

  const handleSaveCurrencies = async (items: CanonicalCurrencyEntry[]) => {
    if (!firebaseUser || !isAdmin) return;
    await saveCanonicalCurrenciesRegistry(items);
    syncCanonicalCurrencies(items);
    setRegistries((prev) => ({ ...prev, currencies: items,currenciesSource:'stored' }));
    import('./services/paymentRails').then(({ invalidatePaymentRailsCache }) =>
      invalidatePaymentRailsCache(true),
    );
  };

  const handleSaveTaxonomies = async (payload: CanonicalTaxonomiesRegistry) => {
    if (!firebaseUser || !isAdmin) return;
    await saveCanonicalTaxonomiesRegistry(payload);
    setRegistries((prev) => ({ ...prev, taxonomies: payload,serviceCategoriesSource:'stored' }));
  };

  const handleSaveCommissions = async (payload: CanonicalCommissionsRegistry) => {
    if (!firebaseUser || !isAdmin) return;
    await saveCanonicalCommissionsRegistry(payload);
    setRegistries((prev) => ({ ...prev, commissions: payload,commissionsSource:'stored' }));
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
    const partnerId = await submitPartnerApplication({
      ...input,
      userId: firebaseUser.uid,
    });
    track('partner_submit',{kind:input.track,destination:input.destinationId});
    await loadWorkspaceData(firebaseUser, activeDestinationId);
    return partnerId;
  };

  const publications=usePublications(activeDestinationId);
  // Every page redraws when an operator's card edit arrives.
  useOfferEdits();
  const [guideLinks,setGuideLinks] = useState<Record<string,ProjectLink>>({});
  useEffect(() => {
    if(activeDestinationId !== 'phuket') { setGuideLinks({}); return; }
    return live(({fs:{onSnapshot,collection},db}) => onSnapshot(collection(db,'projectLinks'), snapshot => {
      setGuideLinks(Object.fromEntries(snapshot.docs.map(d=>[d.id,d.data() as ProjectLink])));
    }, () => setGuideLinks({})));
  },[activeDestinationId]);
  const guestOfferings = useMemo(() => guestCatalogOfferings(catalogOfferings, preview), [catalogOfferings]);
  const market = useMemo(() => {
    const completed = new Set(Object.values<ProjectLink>(guideLinks).filter(link=>link.completed).map(link=>link.propertyId));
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
      return {...projectForMarket(project), handoverConfirmed: completed.has(project.id), rating: totals ? totals.sum / totals.count : 0};
    });
    const sales = projects.filter(saleProject);
    const offerings = guestOfferings.filter(published);
    const verticals = new Set(catalogVerticals.filter(experienceVertical).map(v => v.id));
    const tours = offerings.filter(o => verticals.has(o.verticalId));
    const services = serviceOfferings(offerings, catalogVerticals, activeDestinationId);
    const providers = uniqueProviders(serviceProviders.filter(published), services, activeDestinationId);
    const fleet = charters.filter(published);
    const cars = fleet.filter(c => c.category === 'car');
    const yachts = fleet.filter(c => c.category === 'yacht');
    return {projects, sales, tours, services, providers, fleet, cars, yachts};
  }, [propertyComplexes, guestOfferings, catalogVerticals, charters, serviceProviders, activeDestinationId, reviews, guideLinks]);

  const editorialFeedDest = activeDestinationId === 'bali' ? 'bali' : 'phuket';
  const { articles: publishedLifestyleArticles } = usePublishedArticles(editorialFeedDest, 100);
  const destinationEvents = useMemo(
    () => (activeDestinationId === 'phuket' || activeDestinationId === 'bali' ? publishedLifestyleArticles : []),
    [activeDestinationId, publishedLifestyleArticles],
  );
  const destinationPlaces = useMemo(
    () => (activeDestinationId === 'phuket' ? lifestyleGuides(lang === 'ru' ? 'ru' : 'en') : []),
    [activeDestinationId, lang],
  );

  const searchSources = useMemo<SearchSources>(() => ({
    verticals: catalogVerticals,
    complexes: market.projects, stays: [], investments: [],
    offerings: [...market.tours, ...market.services],
    serviceIds: new Set(market.services.map(o => o.id)),
    saleIds: new Set(market.sales.map(o => o.id)),
    charters: market.fleet, providers: market.providers,
    events: destinationEvents,
    places: destinationPlaces,
    situations: situations.map((s) => {
      const c = chapters.find((x) => x.id === s.chapter)!;
      return { id: s.id, titleRu: s.ru, titleEn: s.en, problemRu: c.ru, problemEn: c.en, category: s.words ?? '' };
    }),
  }), [market, catalogVerticals, situations, destinationEvents, destinationPlaces]);

  // Read only approved listings. Keep booking and account state in the active region.
  const regionalSources=useMemo(()=>new Map(destinations.map(({id})=>{
    if(id===activeDestinationId)return [id,searchSources] as const;
    const visible=(r:{destinationId:string;approvalStatus:string})=>r.destinationId===id&&r.approvalStatus==='approved';
    const complexes=propertyComplexes.filter(visible).map(c=>projectForMarket(c));
    const rows=guestOfferings.filter(visible);
    const services=serviceOfferings(rows,catalogVerticals,id);
    const tours=new Set(catalogVerticals.filter(experienceVertical).map(v=>v.id));
    const source:SearchSources={...searchSources,complexes,saleIds:new Set(complexes.filter(saleProject).map(c=>c.id)),
      offerings:[...rows.filter(o=>tours.has(o.verticalId)),...services],serviceIds:new Set(services.map(o=>o.id)),
      charters:charters.filter(visible),providers:uniqueProviders(serviceProviders.filter(visible),services,id)};
    return [id,source] as const;
  })),[destinations,activeDestinationId,searchSources,propertyComplexes,guestOfferings,catalogVerticals,charters,serviceProviders]);

  const marketplaceStats = useMemo(() => {
    const {projects, sales, tours, services, providers, cars, yachts} = market;
    const rentals=projects.filter(p=>p.dealModes.some(mode=>mode==="rent_short"||mode==="rent_long"));
    const min = (values: number[]) => values.reduce<number | undefined>(
      (best, n) => Number.isFinite(n) && n > 0 && (best === undefined || n < best) ? n : best, undefined);
    return {
      stays: { count: rentals.length, priced: rentals.filter(p => (Number.isFinite(p.minPricePerNight) && p.minPricePerNight > 0) || (Number.isFinite(p.minPricePerMonth) && p.minPricePerMonth > 0)).length, fromUsd: min(rentals.map(c => c.minPricePerNight)), unit: 'night' as const },
      experiences: { count: tours.length + yachts.length, fromUsd: min([...tours.map(o => o.priceAmount), ...yachts.map(c => c.pricePerDay)]), unit: 'item' as const },
      services: { count: services.length + providers.length + cars.length, fromUsd: min([...services.map(o => o.priceAmount), ...providers.map(p => p.priceAmount), ...cars.map(c => c.pricePerDay)]), unit: 'item' as const },
      situations: { count: situations.length },
      investments: { count: sales.length, priced: sales.filter(p => Number.isFinite(p.minSalePrice) && p.minSalePrice > 0).length, fromUsd: min(sales.map(c => c.minSalePrice)), unit: 'total' as const },
    };
  }, [market, situations]);

  /** One router for every search entry point: hero tabs, "see all" and result clicks. */
  const routeHeroSearch = (payload: HeroSearchPayload) => {
    if(payload.marketMode!=='situations'){
      const kind=payload.marketMode==='buy'?'investments':payload.marketMode==='rent'?'stays':
        payload.marketMode==='all'?'concierge':payload.marketMode;
      track('onboarding',{kind,value:'intent',destination:activeDestinationId});
    }
    nextSearch.current = payload;
    const stamp = { query: payload.query, timestamp: payload.timestamp };
    if(payload.marketMode==='situations'){
      openSituation({chapter:payload.topic,query:payload.query});
    } else if (payload.marketMode === 'buy') {
      setActiveProjectId(null);
      setInvestmentSection('all');
      setHeroBuySearch({ ...stamp, criteria: payload.buy });
      setActiveTab('investments');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (payload.marketMode === 'experiences') {
      const collection=payload.vertical ? undefined : experienceCollection(payload.query);
      setExperienceVerticalFilter(payload.vertical??collection?.vertical??'all');
      setHeroExpSearch({ ...stamp,query:collection?.query??stamp.query, guests: payload.guests, date: payload.checkInDate || undefined });
      setActiveTab('experiences');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (payload.marketMode === 'services') {
      setServiceCategoryFilter(payload.vertical ? payload.vertical as typeof serviceCategoryFilter : payload.serviceGroup ? (`group:${payload.serviceGroup}` as typeof serviceCategoryFilter) : 'All');
      setHeroServiceSearch(stamp);
      setActiveTab('services');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setRealEstateView('listings');
      setRealEstateDealIntent(payload.rentalMode??'all');
      setActiveProjectId(null);
      setHeroSearchRequest({ ...payload, marketMode: 'rent' });
      setActiveTab('stays');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const EVENT_QUERY_KEYS = ['when', 'area', 'cat', 'family', 'free', 'indoor', 'col', 'q'] as const;

  const openEventsWithParams = (eventParams: Record<string, string>) => {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(eventParams)) {
      if (v && v.trim()) clean[k] = v.trim();
    }
    const urlParams = new URLSearchParams(window.location.search);
    for (const k of EVENT_QUERY_KEYS) urlParams.delete(k);
    for (const [k, v] of Object.entries(clean)) urlParams.set(k, v);
    const qs = urlParams.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs ? '?' + qs : ''}`);
    pendingEventParamsRef.current = clean;
    const eventsNiche = niches.find((n) => n[0] === 'experiences' && n[1] === 'events');
    if (eventsNiche) openMarket(eventsNiche);
    else openMarket('experiences');
  };

  const handleApplySearchIntent = (intent: ParsedSearchIntent) => {
    const base = {
      query: intent.cleanQuery,
      checkInDate: '',
      checkOutDate: '',
      guests: 1,
      timestamp: Date.now(),
    };
    if (intent.target === 'events') {
      const params: Record<string, string> = {};
      if (intent.when) params.when = intent.when;
      if (intent.area) params.area = intent.area;
      if (intent.eventCategory) params.cat = intent.eventCategory;
      if (intent.family) params.family = '1';
      if (intent.free) params.free = '1';
      if (intent.indoor) params.indoor = '1';
      if (intent.collectionId) params.col = intent.collectionId;
      if (intent.cleanQuery) params.q = intent.cleanQuery;
      openEventsWithParams(params);
      return;
    }
    if (intent.target === 'experiences') {
      routeHeroSearch({ ...base, marketMode: 'experiences', vertical: intent.expVertical });
      return;
    }
    if (intent.target === 'services') {
      routeHeroSearch({ ...base, marketMode: 'services', vertical: intent.svcCategory });
      return;
    }
    if (intent.target === 'stays') {
      routeHeroSearch({ ...base, marketMode: 'rent', rentalMode: intent.rentalMode });
      return;
    }
    if (intent.target === 'buy') {
      routeHeroSearch({ ...base, marketMode: 'buy' });
      return;
    }
    openSituation({ query: intent.cleanQuery });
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

  function openBuyerProject(id:string){
    setActiveTab('investments');
    setRealEstateView('projects');
    setActiveProjectId(id);
  }
  function openHomeProject(id:string){
    openMarket('stays');
    setRealEstateView('projects');
    setActiveProjectId(id);
  }

  const handleSelectPromo = (promo: PlatformPromotion) => {
    if(!linkedPromotion(promo,market))return;
    if(promo.targetType==='property')return openHomeProject(promo.targetId);
    const service=promo.targetType==='service';
    const row=(service?market.services:market.tours).find(r=>r.id===promo.targetId);
    if(row)routeHeroSearch({marketMode:service?'services':'experiences',query:row.title,checkInDate:'',checkOutDate:'',guests:1,timestamp:Date.now()});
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

  // Keep private answers in memory for this workspace only. No contact or budget in URLs.
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [visit, setVisit] = useState<Visit|null>(null);
  useEffect(()=>{setVisit(null);setPlannerOpen(false)},[activeDestinationId,liveUid]);
  const handleQuizComplete = (results: Preferences) => {
    setShowQuiz(false);
    const next = fromQuiz(results);
    // A holiday has its own plan with dates, requests and replies.
    if (next.goal === 'arrival') return openTrip();
    setVisit(next);
    setPlannerOpen(true);
  };

  function pickVisit(task: VisitTask) {
    setPlannerOpen(false);
    if(task==='host') {
      location.assign(supplierHref(activeDestinationId,locale,'stays'));
      return;
    }
    const entry = visitTarget(task);
    if(!entry) {
      openSituation({id:task==='schools'?'school':'company'});
      return;
    }
    if(task==='monthly' && visit?.monthlyUsd) {
      routeHeroSearch({marketMode:'rent',rentalMode:'rent_long',monthlyUsd:visit.monthlyUsd,
        guests:1,query:'',checkInDate:'',checkOutDate:'',timestamp:Date.now()});
    } else openMarket(entry);
  }

  const activeDestination = destinations.find((d) => d.id === activeDestinationId);
  const rawDestinationName = activeDestination ? activeDestination.name : 'Phuket';
  const rawDestinationCountry = activeDestination ? activeDestination.country : 'Thailand';
  const activeDestinationName = localizeDestinationName(
    activeDestinationId,
    rawDestinationName,
    locale
  );
  const activeDestinationCountry = localizeDestinationCountry(
    activeDestinationId,
    rawDestinationCountry,
    locale
  );

  useEffect(() => {
    if (!infoPage || !location.hash) return;
    const frame = requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [infoPage]);

  // Sync URL query params & dynamic SEO / GEO document head metadata
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Back arrived after this render: writing its address now would add a step and lose the restored search.
    if (renderedStep !== historyStep.current) return;
    if (infoPage) {
      const pageKey = syncAboutHead(infoPage, aboutLanguage(locale), locale);
      if (lastPageKeyRef.current !== pageKey) track('tab_view', {tab:activeTab, destination:'phuket'});
      lastPageKeyRef.current = pageKey;
      restoringHistoryRef.current = false;
      nextSearch.current = undefined;
      return;
    }
    if (lastPageKeyRef.current?.startsWith('about|')) leaveAbout();
    const params = new URLSearchParams(window.location.search);
    params.set('dest', activeDestinationId);
    if(shopId&&(shop||dbLoading||catalogError)&&['experiences','services'].includes(activeTab))params.set('shop',shopId);else params.delete('shop');
    params.set('lang', locale);
    params.set('role', activeRole);
    params.set('tab', activeTab);
    const nextApt = pendingAptRef.current;
    if (nextApt) {
      params.set('apt', nextApt);
      pendingAptRef.current = null;
    }
    if(activeTab!=='stays'||activeDestinationId!=='phuket'){params.delete('apt');params.delete('stayGuests')}
    if(activeTab!=='stays'){params.delete('arrival');params.delete('departure');params.delete('stayTypes');params.delete('stayAreas');params.delete('stayAmenities');params.delete('priceFrom');params.delete('priceTo');params.delete('term')}
    if(activeTab!=='become-partner'){params.delete('track');params.delete('supply');params.delete('invitation')}
    if(activeTab!=='consoles')params.delete('desk');
    if(activeTab!=='crm-profile'){params.delete('section');params.delete('thread')}
    if (activeTab === 'services' && serviceCategoryFilter !== 'All') {
      params.set('svc', serviceCategoryFilter);
    } else {
      params.delete('svc');
    }
    if (activeTab === 'situations' && situationId) params.set('life', situationId);
    else params.delete('life');
    if (activeTab === 'situations' && chapter && !situationId) params.set('sit', chapter);
    else params.delete('sit');
    if (activeTab === 'stays' && realEstateView !== 'listings') {
      params.set('view', realEstateView);
    } else {
      params.delete('view');
    }
    if (activeTab === 'stays' && realEstateDealIntent && realEstateDealIntent !== 'all') {
      params.set('reMode', realEstateDealIntent);
    } else {
      params.delete('reMode');
    }
    if ((activeTab === 'stays' || activeTab === 'investments') && activeProjectId) {
      params.set('project', activeProjectId);
    } else {
      params.delete('project');
    }
    if (activeTab === 'experiences' && experienceVerticalFilter !== 'all') {
      params.set('exp', experienceVerticalFilter);
    } else {
      params.delete('exp');
    }
    const nextEventParams = pendingEventParamsRef.current;
    if (activeTab === 'experiences' && experienceVerticalFilter === 'events') {
      if (nextEventParams) {
        for (const k of ['when', 'area', 'cat', 'family', 'free', 'indoor', 'col', 'q']) params.delete(k);
        for (const [k, v] of Object.entries<string>(nextEventParams)) params.set(k, v);
        pendingEventParamsRef.current = null;
      }
    } else {
      for (const k of ['when', 'area', 'cat', 'family', 'free', 'indoor', 'col']) params.delete(k);
    }
    if (activeTab === 'investments') {
      params.set('inv', investmentSection);
    } else {
      params.delete('inv');
    }
    if (activeTab === 'sos') {
      params.set('topic', sosTopic);
    } else {
      params.delete('topic');
    }
    if(new URLSearchParams(location.search).get('demo')==='1')params.set('demo','1');
    // Filters belong to the page they were set on: drop them when the user moves to another page.
    const pageKey = marketPageKey(params);
    if (lastPageKeyRef.current && lastPageKeyRef.current !== pageKey && !restoringHistoryRef.current) {
      PAGE_FILTER_KEYS.forEach((k) => params.delete(k));
    }
    const path=marketPath(params);
    const route=marketRoute(path);
    if(new URLSearchParams(location.search).get('inventory')==='1')params.set('inventory','1')
    // The path already names the situation.
    if (path.includes('/life/')) params.delete('life');
    const nextUrl=path+'?'+params.toString();
    // A new page (tab or project) gets its own history entry so Back works;
    // filter tweaks only replace the current one.
    if (lastPageKeyRef.current && lastPageKeyRef.current !== pageKey && !restoringHistoryRef.current) {
      const previous = window.history.state;
      const search = searchForNewPage(
        previous?.destination === activeDestinationId ? previous : null,
        pageKey,
        nextSearch.current
      );
      const fromCatalogue = activeProjectId && /^(stays|investments)\|/.test(previous?.pageKey || '') && !new URLSearchParams(location.search).has('project');
      // Leaving any storefront: remember where the guest was, so Back lands on the same card.
      if (fromCatalogue || /^(stays|experiences|services|investments|situations)\|/.test(previous?.pageKey || '')) {
        // openMarket already captured the position before its scroll-to-top; keep that fresher value.
        const captured = typeof previous?.returnAt === 'number' && Date.now() - previous.returnAt < 1500;
        history.replaceState({...previous, returnY: captured ? previous.returnY : window.scrollY, returnAt: undefined},'');
      }
      scheduleRouteFocus(pageKey);
      window.history.pushState({ parentShop:(params.has('shop')||route?.niche)&&previous?.pageKey?.startsWith(activeTab+'|')?activeTab:null, fromSales:fromCatalogue&&previous?.pageKey?.startsWith('investments|'), fromCatalogue, pageKey, destination: activeDestinationId, search }, '', nextUrl);
      // A fresh navigation must agree with a reload of the same history entry.
      if (search?.marketMode !== 'rent') setHeroSearchRequest(null);
      if (search?.marketMode !== 'buy') setHeroBuySearch(null);
      if (search?.marketMode !== 'experiences') setHeroExpSearch(null);
      if(search?.marketMode!=='situations'&&activeTab!=='situations')setSituationQuery('');
      if (search?.marketMode !== 'services') setHeroServiceSearch(null);
    } else {
      window.history.replaceState({ ...window.history.state, pageKey, destination: activeDestinationId, search: nextSearch.current ?? window.history.state?.search }, '', nextUrl);
    }
    if (nextApt) window.dispatchEvent(new Event('apartmentchange'));
    nextSearch.current = undefined;
    if (lastPageKeyRef.current !== pageKey) {
      track('tab_view', { tab: activeTab, destination: activeDestinationId });
      if(activeProjectId && !restoringHistoryRef.current) window.scrollTo({top:0,behavior:'instant'});
      if (activeProjectId) track('project_view', { project: activeProjectId,destination:activeDestinationId });
    } else {
      // Same page, different filters: report which filters are set, so we learn which ones are used.
      const filterKeys = ['svc', 'sit', 'view', 'reMode', 'exp', 'inv'].filter((k) => params.has(k));
      const filterSig = filterKeys.map((k) => `${k}=${params.get(k)}`).join('&');
      if (filterSig && filterSig !== lastFilterSigRef.current) track('filter_apply', { tab: activeTab, filter: filterSig });
      lastFilterSigRef.current = filterSig;
    }
    lastPageKeyRef.current = pageKey;
    restoringHistoryRef.current = false;

    const editorial = (activeTab === 'stays' || activeTab === 'investments') ? editorialDevelopment(activeProjectId) : undefined;
    const shown = activeTab === 'situations' ? situations.find((s) => s.id === situationId) : undefined;
    const { title: baseTitle, description: baseDesc } = pageMeta(
      activeTab as MetaTab,
      lang,
      activeDestinationName,
      activeDestinationCountry,
      undefined,
      'about',
      shown && t(shown.ru, shown.en),
      route?.niche?.[1]
    );
    const nextDesc = editorial ? t(editorial.description, editorial.en) : baseDesc;
    const nextTitle=editorial ? editorial.name + ' | myUNO' : route?.niche? t(route.niche[2],route.niche[3])+' · '+activeDestinationName+' | myUNO':baseTitle;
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
    const publicUrl = (language: string) => window.location.origin + marketCanonicalHref(params, language);
    canonical.setAttribute('href', publicUrl(locale));
    document.querySelector('meta[property="og:url"]')?.setAttribute('content',publicUrl(locale));
    document.querySelector('meta[name="twitter:title"]')?.setAttribute('content',nextTitle);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute('content',nextDesc);
    document.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]').forEach(link => {
      if (editorial || ['ru', 'en'].includes(link.hreflang)) link.href = publicUrl(link.hreflang);
      else link.remove();
    });
  }, [
    renderedStep,
    activeDestinationId,
    activeDestinationName,
    activeDestinationCountry,
    lang,locale,t,
    activeRole,
    activeTab,
    sosTopic,
    serviceCategoryFilter,
    chapter,
    situationId,
    situations,
    realEstateView,
    realEstateDealIntent,
    activeProjectId,
    experienceVerticalFilter,shop,shopId,dbLoading,catalogError,infoPage,
    investmentSection,
  ]);

  if(!infoPage&&firebaseUser&&new URLSearchParams(location.search).get('inventory')==='1')return <Suspense fallback={null}><div key={firebaseUser.uid}><StaffCalendar/></div></Suspense>;

  const hasOperatorOrPartnerAccess =
    isAdmin ||
    partnerAccounts.some((p) => p.userId === firebaseUser?.uid) ||
    Boolean(
      profile?.activeRoles?.some((r) =>
        ['owner', 'provider', 'crm', 'finance'].includes(r)
      )
    );

  const primaryNavItems=[
    {id:'stays' as const,label:t(marketNames.stays.ru,marketNames.stays.en),hasSubmenu:'stays' as const},
    {id:'investments' as const,label:t(salesHub.ru,salesHub.en),hasSubmenu:'investments' as const},
    {id:'experiences' as const,label:t(marketNames.experiences.ru,marketNames.experiences.en),hasSubmenu:'experiences' as const},
    {id:'services' as const,label:t(marketNames.services.ru,marketNames.services.en),hasSubmenu:'services' as const},
    {id:'situations' as const,label:t(marketNames.situations.ru,marketNames.situations.en),hasSubmenu:'situations' as const},
  ];

  const edition = activeDestinationId==='phuket'||activeDestinationId==='bali' ? '/'+activeDestinationId : '';
  const magazineHref=withEditionTrip('/lifestyle'+edition+'?lang='+lang,
    activeTab==='stays'||activeTab==='experiences'
      ?editionTrip(new URLSearchParams(location.search),activeDestinationId,activeTab):new URLSearchParams());
  const helpHref=buildAdminWhatsAppUrl(t('Нужна помощь','I need help')+' · '+activeDestinationName);
  const preferences=<>
    <label className="relative inline-flex items-center gap-1 min-h-11 px-2 text-xs font-semibold text-brand focus-within:ring-2 rounded-ctl">
      <Globe size={16}/>{locale.toUpperCase()}<ChevronDown size={12}/>
      <select aria-label={t('Язык','Language')} value={locale} onChange={e=>setLang(e.target.value as Locale)}
        className="absolute inset-0 w-full opacity-0 cursor-pointer">
        {Object.entries(languages).map(([code,name])=><option key={code} value={code} lang={code}>{name}</option>)}
      </select>
    </label>
    <HeaderCurrencySelect destination={activeDestination}/>
  </>;
  function marketMenu(id:Hub|'situations'){
    const itemBase="group/item w-full px-3 min-h-11 rounded-ctl flex items-center justify-between gap-2 text-left text-sm transition-colors cursor-pointer";
    const itemClass=(active:boolean)=>`${itemBase} ${active?'bg-brand-50 text-brand font-semibold':'text-ink font-medium hover:bg-brand-50/70 hover:text-brand'}`;
    const headings={
      stays:t('Аренда жилья','Rent · Stays'),
      investments:t('Покупка недвижимости','Buy · Property'),
      experiences:t(marketNames.experiences.ru,marketNames.experiences.en),
      services:t(marketNames.services.ru,marketNames.services.en),
      situations:t(marketNames.situations.ru,marketNames.situations.en),
    };
    const all={
      stays:t('Вся аренда','All rentals'),
      experiences:t('Все впечатления','All experiences'),
      services:t('Все услуги','All services'),
      investments:t('Все объекты на покупку','All properties to buy'),
      situations:t('Все ситуации','All situations'),
    };
    const situation=openSituation;
    const featuredActive=activeTab==='stays'&&realEstateView==='featured';
    return <div className="grid gap-0.5" role={id==='services'||id==='situations'?'navigation':undefined}
      aria-label={id==='services'||id==='situations'?t('Разделы каталога','Categories'):undefined}>
      <div className="px-3 pt-1 pb-1.5 mb-0.5 text-xs font-semibold text-muted border-b border-line/80 select-none">
        {headings[id]}
      </div>
      {id==='situations'?chapters.filter(c=>situations.some(s=>s.chapter===c.id)).map(c=>{
        const isCurrent=activeTab==='situations'&&!situationId&&chapter===c.id;
        return <button key={c.id} type="button" aria-pressed={isCurrent} className={itemClass(isCurrent)} onClick={()=>situation({chapter:c.id})}>
          <span className="min-w-0">{t(c.ru,c.en)}</span>
          {isCurrent?<Check className="size-4 shrink-0 text-brand" aria-hidden="true"/>:<ChevronRight className="size-3.5 shrink-0 text-muted/45 group-hover/item:text-brand transition-colors" aria-hidden="true"/>}
        </button>;
      }):
       id==='services'?SERVICE_GROUPS_META.map(g=>{
        const isCurrent=activeTab==='services'&&serviceCategoryFilter===`group:${g.id}`;
        return <button key={g.id} type="button" aria-pressed={isCurrent} className={itemClass(isCurrent)} onClick={()=>{openMarket('services');setServiceCategoryFilter(`group:${g.id}`)}}>
          <span className="min-w-0">{t(g.labelRu,g.labelEn)}</span>
          {isCurrent?<Check className="size-4 shrink-0 text-brand" aria-hidden="true"/>:<ChevronRight className="size-3.5 shrink-0 text-muted/45 group-hover/item:text-brand transition-colors" aria-hidden="true"/>}
        </button>;
      }):
        <NicheLinks menu open={openMarket} hub={id} active={activeTab==='stays'&&realEstateView!=='featured'&&realEstateDealIntent==='rent_long'?'monthly':activeTab==='stays'&&realEstateView==='featured'?undefined:currentNiche?.[1]}/>}
      {id==='stays'&&activeDestinationId==='phuket'&&<button aria-pressed={featuredActive} className={itemClass(featuredActive)} type="button" onClick={()=>{openMarket('stays');setRealEstateView('featured')}}>
        <span className="min-w-0">{t('Лучшие комплексы для аренды','Best rental projects')}</span>
        {featuredActive?<Check className="size-4 shrink-0 text-brand" aria-hidden="true"/>:<ChevronRight className="size-3.5 shrink-0 text-muted/45 group-hover/item:text-brand transition-colors" aria-hidden="true"/>}
      </button>}
      {id==='situations'&&<a data-edition href={magazineHref} className={itemClass(false)}>
        <span className="min-w-0">{t('Журнал и гиды по районам','Journal and area guides')}</span>
        <ChevronRight className="size-3.5 shrink-0 text-muted/45" aria-hidden="true"/>
      </a>}
      <div className="mt-1 pt-1 border-t border-line/80">
        <button type="button" className="w-full px-3 min-h-11 rounded-ctl flex items-center justify-between gap-2 text-left text-sm font-semibold text-brand hover:bg-brand-50 transition-colors cursor-pointer" onClick={()=>id==='situations'?situation():openMarket(id)}>
          <span>{all[id]}</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  }

  const browseNav = ['home','stays','experiences','services','situations','investments','trip'].includes(activeTab)
    && !reading && !bundleDrawerOpen && !activeProjectId && !new URLSearchParams(location.search).has('apt');
  const buyingProject=activeTab==='investments' && !!activeProjectId;
  const viewingDevelopment=activeTab==='stays' && !!activeProjectId && (!!editorialDevelopment(activeProjectId)||window.history.state?.fromSales);
  const activeHub=viewingDevelopment?salesHub:parentHub(activeTab);
  const footerCopy=Object.hasOwn(marketNames,activeTab)?normalize(activeTab as Market,pages.data[activeTab as Market]).footer:null;
  const currentNiche=niches.find(n=>n[0]===activeTab&&n[5]===(
    activeTab==='services'?serviceCategoryFilter:activeTab==='experiences'?experienceVerticalFilter:
    activeTab==='investments'?(investmentSection==='assignments'?'new_builds':investmentSection):realEstateDealIntent?.startsWith("rent_")?"rent_short":null));
  function openSituation({id,chapter:next,query=''}:{id?:string;chapter?:ChapterId;query?:string}={}){
    track('onboarding',{kind:'situations',value:'intent',destination:activeDestinationId});
    setSituationQuery(query);
    newMarketVisit(n=>n+1);setOpenNavMenu(null);setChapter(next);setSituationId(id);
    setActiveTab('situations');
    window.scrollTo(0,0);
  }
  function openPlan() {
    setAccountMenuOpen(false);
    setOpenNavMenu(null);
    setActiveTab('relocation');
    window.scrollTo(0, 0);
  }
  function bookTransfer() {
    const own = latestConfirmedTransferStay(bookings, liveUid, activeDestinationId);
    handleNavigateQuickAction({tab:'services',serviceCategory:'transfer',...(own ? {relatedBookingId: own.id} : {})});
    window.scrollTo(0,0);
  }
  function openTrip() {
    setAccountMenuOpen(false);
    setOpenNavMenu(null);
    setBundleDrawerOpen(false);
    setActiveTab('trip');
    window.scrollTo(0, 0);
  }
  function chooseForTrip({ step, from, to, guests, stay }: TripChoice) {
    const entry = (slug: string) => niches.find(n => n[1] === slug)!;
    if (step === 'stay') return routeHeroSearch({ marketMode: 'rent', rentalMode: 'rent_short', query: '', checkInDate: from, checkOutDate: to, guests, timestamp: Date.now() });
    if (step === 'docs') return openSituation({ id: 'entry' });
    if (step === 'transfer') {
      if (from) prepareArrival(from, guests, bookings.some(b => b.id === stay && b.status === 'active') ? stay : undefined);
      openMarket(entry('transfers'));
      return setLinkedBookingIdForOrder(stay || null);
    }
    if (step === 'leisure') return openMarket('experiences');
    openMarket(entry(step === 'fast' ? 'fast-track' : step === 'car' ? 'car-rental' : 'restaurants'));
  }
  function openHomes(kind: HomesLink) {
    if (kind === 'buy') openMarket('investments');
    else if (kind === 'rent_long') openMarket(monthly);
    else openMarket('stays');
  }
  function openSosRoute(topic?: SosTopicId) {
    setAccountMenuOpen(false);
    setOpenNavMenu(null);
    if (topic) setSosTopic(getSosTopic(topic).id);
    setActiveTab('sos');
    window.scrollTo(0, 0);
  }
  function openMarket(entry:Hub|Niche){
    setShopId(undefined);
    if(['stays','services','experiences','investments','situations'].includes(activeTab))history.replaceState({...history.state,returnY:window.scrollY,returnAt:Date.now()},'');
    newMarketVisit(n=>n+1);
    const niche=typeof entry==='string'?undefined:entry;
    const tab=typeof entry==='string'?entry:entry[0];
    track('onboarding',{kind:tab,value:'intent',destination:activeDestinationId});
    setOpenNavMenu(null);
    setActiveProjectId(null);
    setHeroSearchRequest(null);setHeroBuySearch(null);setHeroServiceSearch(null);setHeroExpSearch(null);
    setRealEstateView('listings');
    setRealEstateDealIntent(niche?.[4]==="reMode"?niche[5]:"all");
    setInvestmentSection(niche?.[4]==='inv'?niche[5]:'all');
    setExperienceVerticalFilter(niche?.[4]==='exp'?niche[5]:'all');
    setServiceCategoryFilter(niche?.[4]==='svc'?niche[5]:'All');
    setActiveTab(tab);
    window.scrollTo(0,0);
  }

  const perspectiveRoles: { id: PlatformRole; label: string }[] = [
    { id: 'tourist', label: t('Турист', 'Tourist') },
    { id: 'expat', label: t('Экспат', 'Expat') },
    { id: 'investor', label: t('Инвестор', 'Investor') },
    { id: 'owner', label: t('Владелец', 'Owner') },
    { id: 'provider', label: t('Партнёр', 'Provider') },
    ...(isAdmin ? [{ id: 'admin' as PlatformRole, label: t('Админ', 'Admin') }] : []),
  ];
  const platformOwner = isAdmin && isBootstrappedAdmin(firebaseUser);
  const adminBadge = platformOwner ? t('Суперадмин', 'Super admin') : t('Админ', 'Admin');
  // An administrator looks at the platform through another role without changing it.
  // Only the screen changes: the stored role and every server and rules check stay admin.
  const previewing = isAdmin && !['admin', 'finance', 'crm'].includes(activeRole);
  const previewLabel = perspectiveRoles.find((r) => r.id === activeRole)?.label ?? activeRole;
  const previewAs = (role: PlatformRole) => {
    chosenRole.current = role;
    setActiveRole(role);
    if (role === 'expat') return openSituation({ chapter: 'move' });
    setActiveTab(role === 'owner' || role === 'provider' ? 'consoles' : role === 'investor' ? 'investments' : 'stays');
    window.scrollTo(0, 0);
  };
  const openAdminPanel = () => {
    if (activeRole === 'admin') {
      setActiveTab('consoles');
      window.scrollTo(0, 0);
    } else void handleRoleSwitch('admin');
  };

  /** The Phuket home. Its other search modes and the other cities keep the catalogue layout. */
  const phuketHome = activeTab === 'home' && homeMode === 'all' && activeDestinationId === 'phuket';
  const homePromos = homeMode === 'all' && !dbLoading && !catalogError && (
    <PromoSpotlightBand
      promotions={getActivePromosForDestination(promotions,activeDestinationId).filter(p=>linkedPromotion(p,market))}
      onSelectPromo={handleSelectPromo}
    />
  );
  const catalogNotice = preview ? (
    <p role="status" className="py-1 text-xs text-center">{t('Демокаталог · Фото для примера', 'Demo catalog · Illustrative photos')}</p>
  ) : retryingCatalog ? (
    <p role="status" className="p-3 text-center">{t('Восстанавливаем соединение…', 'Reconnecting…')}</p>
  ) : catalogError ? (
    <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-ctl bg-mist px-3 text-sm text-ink">
      <span>{t('Каталог временно недоступен.', 'Catalog temporarily unavailable.')}</span>
      <button className="min-h-11 font-semibold underline" onClick={() => void loadWorkspaceData(firebaseUser, activeDestinationId, true)}>
        {t('Повторить', 'Retry')}
      </button>
    </div>
  ) : null;

  const savedTripOffers = (activeTab === "trip" || activeTab === "crm-profile") ? (['services','experiences'] as const).flatMap(kind=>shelf.items[kind].map(id=>{
                        const service=kind==='services';
                        const ref=service && activeDestinationId==='phuket'?shownServices().find(r=>r.id===id):undefined;
                        const title=ref?t(ref.ru,ref.en):
                          (service?market.services:market.tours).find(r=>'offer-'+r.id===id)?.title ??
                          (service?market.cars:market.yachts).find(r=>'fleet-'+r.id===id)?.title ??
                          (service?market.providers.find(r=>'provider-'+r.id===id)?.name:undefined);
                        return {kind,id,title,remove:()=>shelf.toggle(kind,id)};
                      })) : [];

  const userInitials = (profile?.name || firebaseUser?.displayName || 'G')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const headerSigned = isAuthenticated || (!authReady && Boolean(authHeaderHint));
  const headerFirstName = isAuthenticated
    ? profile?.name?.split(' ')[0] || firebaseUser?.displayName?.split(' ')[0] || t('Кабинет', 'Account')
    : authHeaderHint?.firstName || t('Кабинет', 'Account');
  const headerInitials = isAuthenticated ? userInitials : authHeaderHint?.initials || 'G';

  return (
    <CatalogState.Provider value={dbLoading || retryingCatalog ? 'loading' : catalogError && !(preview && catalogVerticals.length) ? 'error' : 'ready'}>
    <MotionConfig reducedMotion="user">
      <DatePicker/>
      <div className="min-h-screen bg-cream text-ink font-sans flex flex-col overflow-x-clip">
        {/* Keyboard users reach the page content in one step (design-and-voice §10, §12 item 7). */}
        <a href="#main" data-skip-link className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-ctl focus:bg-field focus:px-4 focus:font-semibold focus:text-brand focus:shadow-lg">
          {t('Перейти к содержимому','Skip to content')}
        </a>
        {/* SINGLE UNIFIED STICKY HEADER (3-Zone Contract with Structured Submenus) */}
        <header data-signed={headerSigned} data-home={activeTab==="home"} className="site-header sticky top-0 z-40 bg-field border-b border-line">
          <div className="masthead max-w-[1360px] mx-auto px-4 sm:px-6 h-[55px] sm:h-[63px] lg:h-[67px] flex items-center justify-between gap-1 sm:gap-3">
            {/* Zone 1: Clean single-line brand wordmark */}
            <button
              type="button"
              onClick={() => {
                if(activeTab==='services'||activeTab==='experiences'){
                  history.replaceState({...history.state,returnY:window.scrollY},'')
                }
                setActiveTab('home');
                setHomeMode('all');
                setActiveProjectId(null);
                setOpenNavMenu(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-11 font-display font-extrabold text-sm min-[380px]:text-base sm:text-xl tracking-tight text-brand hover:text-brand-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Brand />
            </button>

            {/* Zone 2: Clean single-line navigation links + structured dropdown submenus (always visible across all pages) */}
            <nav
              ref={navMenuRef}
              onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpenNavMenu(null)}}
              className={`main-markets hidden ${activeTab==='consoles'?'':'lg:flex'} items-center gap-4 xl:gap-6 min-w-0`}
              aria-label={t('Основная навигация', 'Primary navigation')}
            >
              {primaryNavItems.map((item) => {
              const isActive=(activeHub?.id??activeTab)===item.id;
                const menuKey = item.hasSubmenu;
                const isMenuOpen = Boolean(menuKey && openNavMenu === menuKey);

                return (
                  <div
                    key={item.id}
                    className="relative flex items-center shrink-0"
                    onMouseEnter={() => {
                      if (menuKey) setOpenNavMenu(menuKey);
                    }}
                    onMouseLeave={() => {
                      if (menuKey) setOpenNavMenu((prev) => (prev === menuKey ? null : prev));
                    }}
                  >
                    <button
                      type="button"
                      aria-current={isActive?'page':undefined}
                      aria-expanded={menuKey?isMenuOpen:undefined}
                      onKeyDown={e=>{if(menuKey&&e.key==='ArrowDown'){e.preventDefault();setOpenNavMenu(menuKey)}}}
                      onClick={()=>item.id==='situations'?openSituation():openMarket(item.id)}
                      className={`relative min-h-11 px-1 whitespace-nowrap shrink-0 text-sm font-medium transition-colors cursor-pointer inline-flex items-center gap-1 ${
                        isActive ? 'text-brand font-semibold' : 'text-muted hover:text-ink'
                      }`}
                    >
                      <span>{item.label}</span>
                      {menuKey && (
                        <ChevronDown
                          aria-hidden="true"
                          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                            isMenuOpen ? 'rotate-180 text-brand' : 'opacity-65'
                          }`}
                          strokeWidth={1.75}
                        />
                      )}
                      <span
                        className={`absolute inset-x-0 bottom-0 h-[2px] bg-brand transition-transform duration-200 origin-left ${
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
                          className="site-submenu absolute top-full left-0 -mt-1 w-76 max-h-[75vh] overflow-y-auto overscroll-contain bg-field border border-line rounded-card shadow-raised p-2.5 z-50 text-xs"
                        >
                          {marketMenu(menuKey)}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
              <button
                type="button"
                aria-current={activeTab === 'become-partner' ? 'page' : undefined}
                onClick={() => { setOpenNavMenu(null); setActiveTab('become-partner'); window.scrollTo(0, 0); }}
                className={`relative inline-flex min-h-11 px-1 whitespace-nowrap shrink-0 text-sm font-medium transition-colors cursor-pointer items-center ${
                  activeTab === 'become-partner' ? 'text-ocean font-semibold' : 'text-muted hover:text-ink'
                }`}
              >
                {t('Партнёрам', 'Partners')}
                <span
                  className={`absolute inset-x-0 bottom-0 h-[2px] bg-ocean transition-transform duration-200 origin-left ${
                    activeTab === 'become-partner' ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            </nav>
            <nav className="masthead-tools flex items-center gap-1 text-xs sm:text-sm font-semibold text-brand" aria-label={t('Быстрые действия','Quick actions')}>
              <button type="button" title={t('Экстренная помощь','Emergency help')} aria-current={activeTab==='sos'?'page':undefined} className="min-w-11 min-h-11 px-1 sm:px-2 font-bold text-danger hover:bg-danger-50 rounded-ctl" onClick={()=>openSosRoute()}>SOS</button>
            </nav>
            <button type="button" aria-haspopup="dialog" aria-label={t('Язык и валюта','Language and currency')+' · '+locale.toUpperCase()+' · '+currency}
              className="phone-prefs inline-flex sm:hidden items-center justify-center gap-1 min-h-11 min-w-11 px-1 font-semibold text-xs text-brand" onClick={()=>mobilePreferences.current?.showModal()}>
              <Globe className="hidden min-[450px]:block size-4"/><span>{locale.toUpperCase()} · {currency}</span>
            </button>
            {activeTab==='home'&&<div className="phone-shortcuts">
              <button type="button" aria-label={t('Поиск','Search')} className="grid place-items-center text-brand size-11" onClick={()=>{
                const input=document.getElementById('hero-search-query')||document.querySelector<HTMLInputElement>('.intro-query input')
                input?.scrollIntoView({block:'center'});input?.focus({preventScroll:true})
              }}><Search size={19}/></button>
            </div>}
            {/* Zone 3: Trip Bundle Bag + Unified Account & Workspace Popover */}
            <div className="phone-actions flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-open-trip=""
                onClick={openTrip}
                aria-current={activeTab === 'trip' ? 'page' : undefined}
                aria-label={t('План поездки', 'Trip plan')} title={t('План поездки', 'Trip plan')}
                className="phone-bag phone-empty inline-flex items-center justify-center min-h-11 min-w-11 rounded-full border border-line bg-field text-ink hover:border-brand/40 aria-[current=page]:border-brand aria-[current=page]:text-brand cursor-pointer"
              >
                <ListChecks className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </button>
              {bundleItems.length > 0 && <button
                type="button"
                onClick={() => setBundleDrawerOpen(true)}
                aria-label={t('Корзина, позиций — ', 'Basket items — ') + bundleItems.length}
                className={`phone-bag relative inline-flex items-center justify-center min-h-11 min-w-11 gap-2 px-3 py-2 rounded-full border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  bundleItems.length > 0
                    ? 'bg-brand text-white border-brand shadow-xs hover:bg-brand-hover'
                    : 'bg-field text-ink border-line hover:border-brand/40'
                }`}
              >
                <ShoppingBag className="size-5 shrink-0" strokeWidth={1.75} />
                {bundleItems.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] grid place-items-center px-1 rounded-full bg-brand text-white border border-field text-xs font-mono font-bold tabular-nums leading-none">
                    {bundleItems.length}
                  </span>
                )}
                {bundleDiscountPct > 0 && (
                  <span className="sr-only">
                    −{bundleDiscountPct}%
                  </span>
                )}
              </button>}

              <div className="wide-prefs hidden sm:flex items-center gap-1">
                <HeaderPreferences destination={activeDestination} dark={dark} onToggleTheme={toggleDark} />
              </div>

              {liveUid ? (
                <NotificationInbox
                  uid={liveUid}
                  notifications={notifications}
                  onOpen={n => {
                    if(n.kind==='resolution')openCenter('',n.link || '')
                    else if(n.kind==='guide'&&n.link&&/^\/phuket\/guides\/[a-zA-Z0-9_-]+$/.test(n.link))location.assign(n.link)
                    else if(isAdmin&&n.kind==='guide-watch'&&n.link&&/^https:\/\/thailand\.prd\.go\.th\/en\/content\/category\/detail\/id\/2078\/iid\/\d+$/.test(n.link))window.open(n.link,'_blank','noopener,noreferrer')
                    else {
                      const target=isAdmin&&firebaseUser?caseFromNote(n,firebaseUser.uid,enquiries):null
                      if(!target)return setActiveTab('crm-profile')
                      setCaseTarget(target)
                      if(target.dest&&destinations.some(d=>d.id===target.dest))void handleDestinationSwitch(target.dest)
                      openAdminPanel()
                    }
                  }}
                />
              ) : headerSigned ? (
                <span aria-hidden="true" className="hidden sm:inline-block size-11 shrink-0" />
              ) : null}

              <div ref={accountMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-label={headerSigned
                    ? t('Меню и личный кабинет', 'Menu & account')
                    : t('Меню и вход', 'Menu & Sign In')}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className="phone-menu inline-flex items-center justify-center min-h-11 min-w-11 gap-1 sm:gap-2.5 px-2 sm:pl-3.5 py-1.5 bg-field border border-line hover:border-brand/40 rounded-full shadow-xs transition-all cursor-pointer whitespace-nowrap"
                >
                  {accountMenuOpen ? (
                    <X className="w-4 h-4 text-ink" strokeWidth={1.75} />
                  ) : (
                    <Menu className="w-4 h-4 text-ink" strokeWidth={1.75} />
                  )}
                   {!headerSigned&&<span className="phone-login sm:hidden text-xs font-semibold text-brand">{t('Войти','Sign in')}</span>}
                  <span className={`text-xs font-semibold text-ink ${headerSigned ? 'hidden xl:inline max-w-[100px] truncate' : 'sr-only'}`}>
                    {headerSigned
                      ? headerFirstName
                      : t('Меню и вход', 'Menu & Sign In')}
                  </span>
                  <span className={`w-7 h-7 rounded-full bg-navy-surface text-white text-xs font-bold items-center justify-center ${headerSigned ? "flex" : "hidden sm:flex"}`}>
                    {headerSigned ? headerInitials : <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  </span>
                </button>

              <AnimatePresence>
                {accountMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 mt-2 w-[min(340px,calc(100vw-24px))] sm:w-[356px] max-h-[calc(100dvh-76px)] overflow-y-auto overscroll-contain bg-field border border-line rounded-card shadow-raised p-3.5 space-y-3 z-50 text-xs"
                  >
                    {/* Account Identity Header */}
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-line">
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-ink truncate">
                          {isAuthenticated
                            ? profile?.name || firebaseUser?.displayName || t('Клиент', 'Guest')
                            : hasUnverifiedSession
                              ? t('Подтвердите почту', 'Verify your email')
                              : t('Гостевой доступ', 'Guest Mode')}
                        </div>
                        <div className="text-xs text-muted break-words mt-0.5">
                          {isAuthenticated || hasUnverifiedSession
                            ? firebaseUser?.email
                            : t('Войдите, чтобы увидеть свои бронирования и заявки', 'Sign in for bookings & My Hub')}
                        </div>
                        {isAdmin && (
                          <span className="mt-1.5 inline-flex rounded-ctl bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand">
                            {adminBadge}
                          </span>
                        )}
                      </div>
                      {isAuthenticated ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void handleSignOut();
                          }}
                          className="min-h-10 px-3 py-1.5 rounded-ctl border border-line text-muted hover:text-ink hover:bg-mist font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                        >
                          <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>{t('Выйти', 'Sign Out')}</span>
                        </button>
                      ) : hasUnverifiedSession ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              void openAuthDialog('verify');
                            }}
                            className="min-h-10 px-3 py-1.5 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold inline-flex items-center transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {t('Подтвердить', 'Verify')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              void handleSignOut();
                            }}
                            aria-label={t('Выйти', 'Sign Out')}
                            className="min-h-10 min-w-10 px-2.5 py-1.5 rounded-ctl border border-line text-muted hover:text-ink hover:bg-mist inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void handleSignIn();
                          }}
                          className="min-h-10 px-3.5 py-1.5 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                        >
                          <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>{t('Войти', 'Sign In')}</span>
                        </button>
                      )}
                    </div>

                    {/* Marketplace Directory (compact viewports < xl) */}
                    {!isAdmin && <div className="grid grid-cols-1 gap-0.5 pb-2.5 border-b border-line lg:hidden">
                      <div className="px-3 pb-1 text-xs font-semibold text-muted select-none">
                        {t('Разделы платформы', 'Marketplaces')}
                      </div>
                      {primaryNavItems.map(({id,label})=>{
                        const active=(activeHub?.id??activeTab)===id;
                        return (
                          <button
                            key={id}
                            type="button"
                            aria-current={active?'page':undefined}
                            className="group/nav w-full min-h-11 px-3 rounded-ctl flex items-center justify-between gap-2 text-left text-sm font-medium text-ink hover:bg-mist aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand aria-[current=page]:font-semibold transition-colors cursor-pointer"
                            onClick={()=>{setAccountMenuOpen(false);id==='situations'?openSituation():openMarket(id)}}
                          >
                            <span>{label}</span>
                            <ChevronRight className="size-3.5 shrink-0 text-muted/50 group-hover/nav:text-brand aria-hidden" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>}

                    <div className="grid gap-1 pb-2 border-b border-line">
                      {!isAdmin&&activeDestinationId==='phuket'&&<a data-open-edition href={magazineHref} className="flex items-center min-h-11 px-3 rounded-ctl text-left text-sm font-medium text-brand hover:bg-mist">
                        {t('Журнал о Пхукете','Phuket journal')}</a>}
                      <a className="inline-flex gap-2 items-center min-h-11 px-3 text-sm font-medium text-brand hover:underline" href={helpHref} target="_blank" rel="noopener noreferrer">
                        <MessageCircle size={17}/>{t('Помощь в WhatsApp','Help via WhatsApp')}
                      </a>
                      <button type="button" className="flex gap-2 items-center min-h-11 px-3 text-sm font-medium text-brand" onClick={openTrip}>
                        <ListChecks size={17}/>{t('План поездки','Trip plan')}
                      </button>
                      <button type="button" data-plan aria-haspopup="dialog" className="flex gap-2 items-center min-h-11 px-3 text-sm font-medium text-brand" onClick={()=>{setAccountMenuOpen(false);setPlannerOpen(true)}}>
                        <Compass size={17}/>{visit ? t('С чего начать','Your next steps') : t('Что вы планируете?','What brings you here?')}
                      </button>
                      {bundleItems.length>0&&<button type="button" className="xl:hidden flex gap-2 items-center min-h-11 px-3 text-sm font-medium text-brand" onClick={()=>{setAccountMenuOpen(false);setBundleDrawerOpen(true)}}>
                        <ShoppingBag size={17}/>{t('Корзина','Basket')} · {bundleItems.length}
                      </button>}
                      <button type="button" aria-haspopup="dialog" className="menu-prefs sm:hidden flex gap-2 items-center min-h-11 px-3 text-sm font-medium text-brand"
                        onClick={()=>{setAccountMenuOpen(false);mobilePreferences.current?.showModal()}}>
                        <Globe size={17}/>{t('Язык и валюта','Language and currency')} · {locale.toUpperCase()} · {currency}
                      </button>
                    </div>

                    {/* Personal & Concierge Workspace */}
                    <div className="grid grid-cols-1 gap-0.5">
                      <div className="px-3 pb-1 text-xs font-semibold text-muted select-none">
                        {isAdmin ? t('Личное', 'Personal') : t('Кабинет и сервисы', 'Account & services')}
                      </div>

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
                        className={`w-full min-h-11 px-3 py-2 rounded-ctl flex items-center justify-between gap-2 text-left text-sm font-medium transition-colors cursor-pointer ${
                          activeTab === 'crm-profile'
                            ? 'bg-brand-50 text-brand font-semibold'
                            : 'text-ink hover:bg-mist'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <UserCheck className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                          <span className="truncate">{t('Личный кабинет', 'My Hub & Bookings')}</span>
                        </span>
                        {profile?.kycStatus === 'verified' && (
                          <span className="text-xs font-semibold text-confirmed shrink-0">
                            {t('Профиль подтверждён', 'Verified')}
                          </span>
                        )}
                      </button>

                      {isAdmin && <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setActiveTab('drive');
                        }}
                        className={`w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                          activeTab === 'drive'
                            ? 'bg-brand-50 text-brand font-semibold'
                            : 'text-ink hover:bg-mist'
                        }`}
                      >
                        <HardDrive className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                        <span>{t('Google Диск · Документы', 'Google Drive · Files')}</span>
                      </button>}

                      {!isAdmin && <>
                      <button
                        type="button"
                        onClick={() => {
                          openPlan();
                        }}
                        className={`w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                          activeTab === 'relocation'
                            ? 'bg-brand-50 text-brand font-semibold'
                            : 'text-ink hover:bg-mist'
                        }`}
                      >
                        <Compass className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                        <span>{t('Мой план', 'My plan')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          openSituation();
                        }}
                        className={`w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                          activeTab === 'situations'
                            ? 'bg-brand-50 text-brand font-semibold'
                            : 'text-ink hover:bg-mist'
                        }`}
                      >
                        <LifeBuoy className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                        <span>{t(marketNames.situations.ru,marketNames.situations.en)}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          openCenter();
                        }}
                        className="w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium text-ink hover:bg-mist transition-colors cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                        <span>{t('Решение спорных ситуаций', 'Resolution center')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setShowQuiz(true);
                        }}
                        className="w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium text-ink hover:bg-mist transition-colors cursor-pointer"
                      >
                        <ClipboardList className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                        <span>{t('Составить план переезда', 'Plan Your Move Quiz')}</span>
                      </button>
                      <a href={aboutHref('about',locale)} className="min-h-11 px-3 rounded-ctl flex items-center text-sm font-medium text-ink hover:bg-mist">
                        {aboutCopy[aboutLanguage(locale)].links.about}
                      </a>

                      <a
                        href={supplierHref(activeDestinationId, locale, 'stays')}
                        onClick={() => setAccountMenuOpen(false)}
                        className="w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium text-ink hover:bg-mist transition-colors"
                      >
                        <Building2 className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                        <span>{t('Разместить объект', 'List a property')}</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setActiveTab('become-partner');
                        }}
                        className={`w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                          activeTab === 'become-partner'
                            ? 'bg-brand-50 text-brand font-semibold'
                            : 'text-ink hover:bg-mist'
                        }`}
                      >
                        <Briefcase className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                        <span>{t('Стать партнёром', 'Become a Partner')}</span>
                      </button>
                      </>}
                    </div>

                    {hasOperatorOrPartnerAccess && (
                      <div className="pt-2.5 border-t border-line grid grid-cols-1 gap-0.5">
                        <div className="px-3 pb-1 text-xs font-semibold text-muted select-none">
                          {isAdmin ? t('Управление', 'Management') : t('Управление и операции', 'Operations')}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            if (isAdmin) openAdminPanel();
                            else setActiveTab('consoles');
                          }}
                          className={`w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                            activeTab === 'consoles'
                              ? 'bg-brand-50 text-brand font-semibold'
                              : 'text-ink hover:bg-mist'
                          }`}
                        >
                          <Briefcase className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                          <span>
                            {isAdmin
                              ? t('Админ-панель', 'Admin panel')
                              : t('Кабинет партнёра или владельца', 'Owner & Partner Portal')}
                          </span>
                        </button>

                        {isAdmin && <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setActiveTab('destination-config');
                          }}
                          className={`w-full min-h-11 px-3 py-2 rounded-ctl flex items-center gap-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                            activeTab === 'destination-config'
                              ? 'bg-brand-50 text-brand font-semibold'
                              : 'text-ink hover:bg-mist'
                          }`}
                        >
                          <Settings2 className="w-4 h-4 text-brand shrink-0" strokeWidth={1.7} />
                          <span>{t('Реестры, валюты и правила', 'Registries, FX & Rules')}</span>
                        </button>}
                      </div>
                    )}

                    {/* Preferences */}
                    <div className="pt-2.5 border-t border-line space-y-2.5">

                      {isAdmin && activeTab === 'destination-config' && (
                        <div className="flex items-center justify-between gap-2 px-1">
                          <label
                            htmlFor="menu-territory-select"
                            className="text-xs font-semibold text-muted inline-flex items-center gap-1.5"
                          >
                            <MapPin className="w-3.5 h-3.5 text-brand shrink-0" strokeWidth={1.7} />
                            <span>{t('Направление', 'Destination')}</span>
                          </label>
                          <select
                            id="menu-territory-select"
                            value={activeDestinationId}
                            onChange={(e) => {
                              void handleDestinationSwitch(e.target.value);
                            }}
                            className="bg-mist text-ink border border-line rounded-ctl px-2.5 py-1.5 text-xs font-semibold cursor-pointer hover:border-brand/40 transition-colors"
                          >
                            {destinations.map((dest) => (
                              <option key={dest.id} value={dest.id}>
                                {localizeDestinationName(dest.id, dest.name, locale)},{' '}
                                {localizeDestinationCountry(dest.id, dest.country, locale)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {hasOperatorOrPartnerAccess && (
                        <div className="space-y-1.5 px-1">
                          <span className="text-xs font-semibold text-muted block">
                            {isAdmin ? t('Посмотреть платформу как', 'View the platform as') : t('Выберите роль', 'View perspective')}
                          </span>
                          <div className="flex flex-wrap gap-1 p-1 rounded-card bg-mist border border-line/70">
                            {perspectiveRoles.filter((role) => !isAdmin || role.id !== 'admin').map((role) => {
                              const isRoleActive = activeRole === role.id;
                              return (
                                <button
                                  key={role.id}
                                  type="button"
                                  onClick={() => {
                                    setAccountMenuOpen(false);
                                    if (isAdmin) previewAs(role.id);
                                    else void handleRoleSwitch(role.id);
                                  }}
                                  className={`px-2.5 py-1 rounded-ctl text-xs font-semibold transition-colors cursor-pointer ${
                                    isRoleActive
                                      ? 'bg-brand text-white shadow-xs'
                                      : 'text-muted hover:text-ink hover:bg-white'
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

          <dialog ref={mobilePreferences} aria-label={t('Язык, валюта и тема','Language, currency and theme')} className="m-auto w-[90vw] max-w-sm p-5 rounded-card bg-field text-ink border border-line backdrop:bg-black/40" onClick={e=>{if(e.target===e.currentTarget)mobilePreferences.current?.close()}}>
            <div className="space-y-4"><div className="flex items-center justify-between">
              <strong>{t('Язык, валюта и тема','Language, currency and theme')}</strong>
              <button className="size-11 text-xl" aria-label={t('Закрыть','Close')} type="button" onClick={()=>mobilePreferences.current?.close()}>×</button>
            </div>
            <div className="flex justify-around items-center rounded-ctl bg-mist py-2">{preferences}</div>
            <div className="flex items-center justify-between rounded-ctl bg-mist px-3 py-2">
              <span className="text-sm font-medium text-ink">{t('Тема оформления','Appearance')}</span>
              <button type="button" aria-pressed={dark} onClick={toggleDark} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-field px-3.5 text-xs font-semibold text-ink cursor-pointer">
                {dark ? <><Sun className="size-3.5 text-ocean" aria-hidden="true"/><span>{t('Светлая','Light')}</span></> : <><Moon className="size-3.5 text-brand" aria-hidden="true"/><span>{t('Тёмная','Dark')}</span></>}
              </button>
            </div>
            <button type="button" className="min-h-11 rounded-ctl bg-brand text-white font-semibold w-full cursor-pointer" onClick={()=>mobilePreferences.current?.close()}>{t('Готово','Done')}</button></div>
          </dialog>
        </header>

        {/* ADMIN INITIALIZATION / AUTH ALERT BANNERS */}
        {authError && (
          <div role="alert" className="fixed bottom-3 left-0 right-0 z-[100] gap-2 rounded-card shadow-lg bg-danger-50 border-b border-danger/25 px-6 py-2.5 text-xs text-danger flex items-center justify-between max-w-7xl mx-auto w-full">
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
          <div className="bg-ochre-50 border-b border-gold/30 px-6 py-3">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-ink">
                <ShieldCheck className="w-4 h-4 text-ochre shrink-0" strokeWidth={1.75} />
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
                className="px-4 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl shrink-0 cursor-pointer transition-colors"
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

        {isAdmin && activeTab==='destination-config' && catalogSeeded && (
          <div className="bg-mist border-b border-ink/10 px-6 py-3">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-ink">
                {purgeNote ??
                  t(
                    'Перед запуском удалите примеры из каталога. Все добавленные вами записи сохранятся.',
                    'Before entering real data, remove the demo objects. Records you added yourself are kept.'
                  )}
              </span>
              <button
                type="button"
                disabled={purgingDemo}
                onClick={handlePurgeDemo}
                className="px-4 py-1.5 bg-white border border-danger/40 text-danger hover:bg-danger-50 font-semibold rounded-ctl shrink-0 cursor-pointer transition-colors disabled:opacity-50"
              >
                {purgingDemo ? t('Удаляю…', 'Removing…') : t('Удалить демо-каталог', 'Remove demo catalog')}
              </button>
            </div>
          </div>
        )}

        {isAdmin && activeTab==='destination-config' && catalogSeeded && (stays.length + investmentProperties.length > 0 || migrationNote) && (
          <div className="bg-wash border-b border-brand/20 px-6 py-3">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-ink">
                {migrationNote ??
                  t(
                    `Записей в прежних разделах аренды и покупки: ${stays.length + investmentProperties.length}. Их можно перенести в общий каталог недвижимости.`,
                    `${stays.length + investmentProperties.length} legacy stay and investment records can be moved into the unified project model.`
                  )}
              </span>
              {!migrationNote && (
                <button
                  type="button"
                  disabled={migratingLegacy}
                  onClick={handleMigrateLegacy}
                  className="px-4 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                >
                  {migratingLegacy ? t('Переношу…', 'Migrating…') : t('Перенести в общий каталог', 'Migrate to unified model')}
                </button>
              )}
            </div>
          </div>
        )}

        {/* MAIN VIEWPORT */}
        <ShopRoute.Provider value={{root:shop,slug:currentNiche?.[1],enter:branch=>{
          if(activeTab!=='services'&&activeTab!=='experiences')return;
          const niche=branch&&nicheFor(activeTab,branch.id);
          if(!branch&&history.state?.parentShop===activeTab){history.back();return}
          openMarket(niche??activeTab);
          if(branch&&(!niche||niche[1]==='car-rental'))setShopId(branch.id)
        }}}><GuestRequests.Provider value={true}><Publications.Provider value={publications}><AccountShelf.Provider value={shelf}><GuideContact.Provider value={{openDevelopments:()=>openMarket(niches.find(n=>n[1]==='new-developments')!),authenticated:isAuthenticated,signIn:handleSignIn,send:handleCreateEnquiry,
          projects:market.projects,
          referenceId:id=>Object.keys(guideLinks).find(k=>guideLinks[k]?.propertyId===id),
          linkedProject: id => {
            const link = guideLinks[id];
            return link && market.projects.some(p=>p.id===link.propertyId) ? link : undefined;
          },
          openBuyerProject: pid => {setInvestmentSection('resale');openBuyerProject(pid)},
          openProject: pid => {if(activeTab==='investments'||editorialDevelopment(pid)){openBuyerProject(pid);}else{openHomeProject(pid);}}}}><Pages.Provider value={pages}><ShelfProvider><BrowseContext.Provider value={{region:activeDestinationId,open:openMarket}}><RequestMember.Provider value={liveUid}>{previewing&&<div role="status" data-admin-preview className="bg-brand text-white text-sm"><div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-1 flex flex-wrap items-center justify-between gap-x-4"><span className="py-2">{t('Вы смотрите платформу как','You are viewing the platform as')} «{previewLabel}». {t('Ваши права администратора не меняются.','Your admin rights stay the same.')}</span><button type="button" className="min-h-11 font-semibold underline" onClick={openAdminPanel}>{t('Вернуться в админ-панель','Back to the admin panel')}</button></div></div>}<main id="main" tabIndex={-1} className={`flex-1 max-w-[1360px] mx-auto px-4 sm:px-8 ${browseNav && storageNoticeVisible ? 'pb-[calc(132px+env(safe-area-inset-bottom))] sm:pb-12' : browseNav ? 'pb-[calc(84px+env(safe-area-inset-bottom))] sm:pb-12' : storageNoticeVisible ? 'pb-[calc(64px+env(safe-area-inset-bottom))] sm:pb-12' : 'pb-12'} w-full outline-none focus-visible:outline-none`} style={{paddingTop:activeTab==="home"?0:activeHub?16:24}}>
          {!online && (activeHub||activeTab==='home') && <div role="status" className="my-3 rounded-card bg-ochre-50 p-4 text-sm text-ochre">
            <strong>{t('Нет подключения к интернету','No internet connection')}</strong>
            <p>{t('Цены и доступность могут измениться. Перед заказом восстановите соединение.', 'Prices and availability may change. Reconnect before placing an order.')}</p>
          </div>}
          <Suspense fallback={null}><Resolution uid={liveUid} admin={isAdmin} destination={activeDestinationId} bookings={bookings} tickets={serviceTickets} providers={serviceProviders} login={handleSignIn} specialists={(query)=>{setHeroServiceSearch({query,timestamp:Date.now()});setServiceCategoryFilter('legal');setActiveTab('services');window.scrollTo(0,0)}}/></Suspense>
          {shelf.warning && (activeTab==="crm-profile" || activeTab==="stays") && <p role="alert">{t("Не удалось сохранить избранное. Проверьте подключение и обновите страницу.","Could not save favorites. Check your connection and reload.")}</p>}
          {activeDestinationId==='phuket' && reading &&
            <Suspense fallback={<p>Загружаем гиды…</p>}>
              <IslandLibrary panels={{local:<GeoKnowledgeSection destination={activeDestination}/>}}
                explore={(marketMode,query,vertical)=>routeHeroSearch({marketMode,vertical,query,checkInDate:'',checkOutDate:'',guests:2,timestamp:Date.now()})}
                situation={chapter=>openSituation({chapter})} key={JSON.stringify([liveUid,reading])} uid={liveUid} editor={!reading} login={handleSignIn} close={()=>{
                const url=new URL(location.href)
                url.searchParams.delete('read')
                history.replaceState(history.state,'',url)
                setReading(false)
              }}/>
            </Suspense>}
          {(activeTab==='services'||activeTab==='experiences')&&demo&&<a className="block w-fit mb-3 text-sm text-brand underline py-2" href={'?tab='+activeTab+'&lang='+locale+(demo?'':'&demo=1')}>{t('Вернуться к предложениям поставщиков','Return to supplier offers')}</a>}

            {!situationId && activeTab !== 'relocation' && <MarketAdvice before current={currentNiche?.[1]} tab={viewingDevelopment?'investments':activeTab} open={openMarket} urgent={activeTab==='sos'}/>}
          {/* Onboarding Wizard Modal */}
          <AnimatePresence>
            {plannerOpen && <VisitPlanner destination={activeDestinationName} visit={visit} setVisit={next=>{if(next?.goal==='arrival'){setPlannerOpen(false);openTrip()}else setVisit(next)}}
              close={()=>setPlannerOpen(false)} pick={pickVisit} quiz={()=>{setPlannerOpen(false);setShowQuiz(true)}}
              help={()=>{setPlannerOpen(false);openSituation()}}/>}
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
                  <Suspense fallback={<div role="status" className="bg-white rounded-card p-4">{t('Загрузка…', 'Loading…')}</div>}>
                    <OnboardingQuiz
                      destinations={publicDestinations}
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

          <ConfirmHost />
          <GuestRequestHost signIn={()=>void handleSignIn()}/>
          <AuthModal
            open={authModalOpen}
            initialMode={authModalMode}
            unverifiedUser={hasUnverifiedSession ? firebaseUser : null}
            onClose={closeAuthDialog}
            onAuthenticated={resolveAuthWaiters}
            onVerified={handleEmailVerified}
            onSignOut={handleSignOut}
          />

          {liveUid && !queueReady && (
            <div role="status" className="p-3 text-center">
              {t('Обновляем список. Пока в нём могут быть не все заявки.', 'Syncing enquiries. The list may be incomplete.')}
              <button className="ml-3 underline" onClick={() => setQueueRetry(n => n + 1)}>
                {t('Обновить', 'Refresh')}
              </button>
            </div>
          )}
          {isAdmin && !['home','sos','services','experiences','situations','crm-profile','become-partner','about'].includes(activeTab) && (activeTab!=='investments'||buyingProject||preview||!catalogError) && catalogNotice}
          {/* Active View */}
          <div className="min-h-[540px] space-y-12">
            <Suspense
              fallback={
                <div role="status" aria-live="polite" className="py-24 text-center text-sm text-muted">
                  {t('Загружаем раздел…', 'Loading…')}
                </div>
              }
            >
            <AnimatePresence mode="wait">
              {infoPage && <div key={infoPage}><AboutContent page={infoPage} lang={aboutLanguage(locale)} locale={locale}/></div>}
              {activeTab === 'sos' && (
                <motion.div
                  key="sos_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <SosEmergencyHub
                    selectedTopicId={sosTopic}
                    onSelectTopic={setSosTopic}
                    onBackHome={() => {
                      setActiveTab('home');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    isAuthenticated={isAuthenticated}
                    userName={profile?.name || firebaseUser?.displayName || 'Guest'}
                    userPhone={profile?.phone || ''}
                    myRequests={emergencyRequests.filter((r) =>
                      firebaseUser ? r.userId === firebaseUser.uid : false
                    )}
                    onRequireAuth={handleSignIn}
                    onSubmitEmergency={handleCreateEmergency}
                    onCancelRequest={handleCancelEmergency}
                  />
                </motion.div>
              )}
              {activeTab === 'home' && (
                <motion.div
                  key="home_tab"
                  onClickCapture={rememberHomeScroll}
                  initial={false}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-4 sm:space-y-6 md:space-y-8"
                >
                      <FirstScreenConcierge
                        retry={()=>void loadWorkspaceData(firebaseUser,activeDestinationId,true)}
                        initialSearch={window.history.state?.draft}
                        activeMode={homeMode}
                        onModeChange={setHomeMode}
                        activeRole={activeRole}
                        activeDestination={activeDestination}
                        destinations={publicDestinations}
                        onDestinationSelect={handleDestinationSwitch}
                        onSelectRole={(role) => handleRoleSwitch(role, true)}
                        onNavigateAction={handleNavigateQuickAction}
                        onOpenTrip={openTrip}
                        onOpenSosRoute={(topic) => openSosRoute(topic)}
                        onOpenMarketHub={(hub) => (hub === 'situations' ? openSituation() : openMarket(hub))}
                        topics={chapters}
                        onHeroSearch={routeHeroSearch}
                        regionalSources={regionalSources}
                        searchSources={searchSources}
                        marketStats={{
                          rent: marketplaceStats.stays,
                          buy: marketplaceStats.investments,
                          experiences: marketplaceStats.experiences,
                          services: marketplaceStats.services,
                        }}
                        onSeeAllInGroup={(group, criteria) => {
                          if (group === 'situations') {
                            routeHeroSearch({...criteria,marketMode:'situations',timestamp:Date.now()});
                            return;
                          }
                          const mode = group === 'rentals' ? 'rent' : group;
                          routeHeroSearch({
                            ...criteria,
                            marketMode: mode,
                            timestamp: Date.now(),
                          });
                        }}
                        onApplyIntent={handleApplySearchIntent}
                        onOpenEvents={() => openEventsWithParams({})}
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
                            openSituation({ id: hit.id });
                            return;
                          }
                          const mode = hit.group === 'rentals' ? 'rent' : hit.group;
                          routeHeroSearch({
                            ...criteria,
                            query: hit.title || criteria.query,
                            vertical: hit.vertical,
                            marketMode: mode,
                            timestamp: Date.now(),
                          });
                        }}
                      />

                      {phuketHome ? (
                      <div className="flex flex-col gap-14 pt-8 sm:pt-12 lg:gap-24 lg:pt-16">
                        {(!catalogError||preview)&&catalogNotice}
                        <HomeStays
                          projects={market.projects}
                          region="phuket"
                          open={openHomeProject}
                          all={()=>{openMarket('stays');setRealEstateView('projects')}}
                        />
                        <HomeStayThenBuy
                          projects={market.projects}
                          rent={openHomeProject}
                          all={()=>routeHeroSearch({marketMode:'buy',query:'',checkInDate:'',checkOutDate:'',guests:1,timestamp:Date.now()})}
                        />
                        <HomeNeighbourhoods allHref={magazineHref} />
                        {homePromos}
                        <HomeToday all={()=>openEventsWithParams({})} />
                        <Suspense fallback={null}><DestinationDiscovery fresh dest="phuket" magazine={magazineHref}/></Suspense>
                        <HomeAsk
                          open={openMarket}
                          openShop={(id) => { openMarket('services'); setShopId(id); }}
                          openTrip={activeRole==='tourist'||activeRole==='expat'?openTrip:undefined}
                          bookTransfer={bookTransfer}
                        />
                      </div>
                      ) : (
                      <MarketplaceGrid>
                        {(!catalogError||preview)&&catalogNotice}

                        {homeMode === 'all' && (
                          <Suspense fallback={null}>
                            <DailyDestinationHome
                              destinationId={activeDestinationId}
                              destinationName={activeDestinationName}
                              offerings={market.tours}
                              charters={market.yachts}
                              onOpenMarket={openMarket}
                              onOpenEventsWithParams={openEventsWithParams}
                              onOpenTripPlan={openTrip}
                              onOpenSituations={() => openSituation()}
                            />
                          </Suspense>
                        )}

                        {homeMode !== 'all' && !(homeMode==='rent' && activeDestinationId==='phuket') && (
                          <div className="flex flex-wrap items-center justify-between gap-2 -mb-3">
                            <button
                              type="button"
                              onClick={() => setHomeMode('all')}
                              className="min-h-10 text-xs sm:text-sm font-semibold text-muted hover:text-ink cursor-pointer"
                            >
                              ← {t('Показать все разделы', 'Show all sections')}
                            </button>
                            {homeMode !== 'situations' && <button
                              type="button"
                              onClick={() => {
                                if (homeMode === 'rent') openMarket('stays');
                                else if (homeMode === 'experiences') openMarket('experiences');
                                else if (homeMode === 'services') openMarket('services');
                                else if (homeMode === 'buy') openMarket('investments');
                              }}
                              className="min-h-10 text-xs sm:text-sm font-semibold text-brand hover:underline cursor-pointer"
                            >
                              {t('Перейти в полный каталог с фильтрами →', 'Open full catalog with filters →')}
                            </button>}
                          </div>
                        )}

                        {homePromos}

                        {[
                          {slot:'rentals', element: (homeMode === 'all' || homeMode === 'rent') && (
                          <HomeRentals
                            projects={market.projects}
                            region={activeDestinationId}
                            open={openHomeProject}
                            all={()=>{openMarket('stays');setRealEstateView('projects')}}
                          />
                        )},
                          {slot:'neighbourhoods', element: activeDestinationId === 'phuket' && homeMode === 'rent' && (
                          <HomeNeighbourhoods allHref={magazineHref} />
                        )},
                          {slot:'suggestions', element: (homeMode === 'all' || homeMode === 'experiences' || homeMode === 'services') && (
                          <Suggestions
                            items={shelf.items}
                            services={market.services}
                            tours={market.tours}
                            reviews={reviews}
                            only={homeMode === 'services' ? 'services' : 'experiences'}
                            search={(marketMode,query)=>routeHeroSearch({marketMode,query,checkInDate:'',checkOutDate:'',guests:1,timestamp:Date.now()})}
                          />
                        )},
                          {slot:'popular-services', element: homeMode === 'all' && (
                          <HomePopularServices
                            onOpen={openMarket}
                            onOpenShop={(id) => { openMarket('services'); setShopId(id); }}
                          />
                        )},
                          {slot:'how-we-work', element: homeMode === 'all' && (
                          <HomeHowWeWork destinationName={activeDestinationName} />
                        )},
                          {slot:'sale', element: (homeMode === 'all' || homeMode === 'buy') && (
                          <HomeOffers
                            all={()=>routeHeroSearch({marketMode:'buy',query:'',checkInDate:'',checkOutDate:'',guests:1,timestamp:Date.now()})}
                            projects={market.projects}
                            region={activeDestinationId}
                            more={lane=>openMarket(lane==='rentals'?'stays':niches.find(n=>n[1]===lane)!)}
                            open={(p,lane,unitId)=>{
                              if(lane==='rentals')return openHomeProject(p.id);
                              const query=getPropertyDisplayCode(p)
                              routeHeroSearch({marketMode:'buy',query,checkInDate:'',checkOutDate:'',guests:1,timestamp:Date.now()});
                              if(unitId)setHeroBuySearch({query,timestamp:Date.now(),unitId,projectId:p.id})
                            }}
                          />
                        )},
                        ].map(({slot,element})=><React.Fragment key={slot}>{element}</React.Fragment>)}

                        {(activeDestinationId==='phuket'||activeDestinationId==='bali')&&<Suspense fallback={null}><DestinationDiscovery dest={activeDestinationId} magazine={magazineHref}/></Suspense>}
                        {homeMode === 'all' && <HomeFaq />}
                        {!canPublish && homeMode === 'all' && <a data-supply-home href={supplierHref(activeDestinationId,locale,'stays')} className="group flex flex-wrap gap-3 items-center justify-between rounded-card p-4 bg-field border border-line hover:border-ocean">
                          <span className="font-semibold text-ink">{t('Сдаёте жильё, проводите экскурсии или оказываете услуги?','Have a property, activity or service to offer?')}</span>
                          <span className="min-h-11 inline-flex items-center rounded-full px-4 bg-mist text-brand font-bold group-hover:underline">{t('Стать партнёром','Become a partner')} →</span>
                        </a>}
                        <section data-support aria-label={t('Жизнь на острове','Island life')} className="space-y-3 rounded-card border border-line bg-mist p-4 sm:p-5">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                            <h2 className="text-section text-ink">{t('Жизнь на острове','Island life')}</h2>
                            <a className="inline-flex min-h-11 items-center text-sm font-semibold text-ocean hover:underline" href={lifeHref(activeDestinationId,locale)} onClick={e=>{e.preventDefault();openSituation()}}>{t('Все ситуации','All situations')} →</a>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {chapters.filter(c=>situations.some(s=>s.chapter===c.id)).map(c=><button key={c.id} type="button" onClick={()=>openSituation({chapter:c.id})} className="min-h-11 rounded-full border border-line bg-field px-4 text-sm font-semibold text-ink hover:border-ocean">{t(c.ru,c.en)}</button>)}
                          </div>
                        </section>
                      </MarketplaceGrid>
                      )}
                                    </motion.div>
              )}

              {(activeTab === 'stays' || buyingProject) && (
                <motion.div
                  key="stays_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-10"
                >
                  <div id="marketplace-catalog">
                    <RealEstateHub key={buyingProject?'buyer-'+activeProjectId:marketVisit}
                      purchaseContext={buyingProject}
                      onBuyerBack={()=>{setActiveProjectId(null);window.scrollTo(0,0)}}
                      complexes={market.projects}
                      sourceProjects={propertyComplexes}
                      stays={stays}
                      bookings={bookings}
                      reviews={reviews}
                      destinationId={activeDestinationId}
                      destinationName={activeDestinationName}
                      propertyDistricts={(activeDestination?.neighborhoods ?? []).map(n=>n.name)}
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
                      externalDealIntent={realEstateDealIntent} onModeChange={setRealEstateDealIntent}
                      onRetryCatalog={() => void loadWorkspaceData(firebaseUser, activeDestinationId, true)}
                      onOpenInvestments={()=>{setActiveProjectId(null);setInvestmentSection('new_builds');setActiveTab('investments');window.scrollTo(0,0)}}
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
                  {demo?<DemoMarket sea/>:<ExperiencesAndCatalog key={marketVisit}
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
                    destinationAreas={activeDestination?.neighborhoods?.map(n=>n.name)}
                    initialVerticalId={experienceVerticalFilter} resetVertical={()=>setExperienceVerticalFilter('all')}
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
                  <Suspense fallback={<div role="status" className="bg-white rounded-card p-4">{t('Загрузка…', 'Loading…')}</div>}>
                  <LifePlan
                    tasks={relocationChecklist.filter((x) => x.destinationId === activeDestinationId && !isTripTask(x))}
                    destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    isAuthenticated={isAuthenticated}
                    name={profile?.name || firebaseUser?.displayName || ''}
                    visaType={visaType}
                    onChangeVisaType={setVisaType}
                    onRequireAuth={handleSignIn}
                    onToggleTask={handleToggleTask}
                    onAddTask={handleAddTask}
                    onRemoveTasks={handleRemoveTasks}
                    onOpen={(id) => openSituation({ id })}
                  />
                  </Suspense>
                </motion.div>
              )}

              {activeTab === 'trip' && (
                <Suspense fallback={<div role="status" className="bg-white rounded-card p-4">{t('Загрузка…', 'Loading…')}</div>}>
                  {liveUid && profile?.userId !== liveUid ? <p role="status" className="py-24 text-center text-muted">{t('Загружаем план…', 'Loading your plan…')}</p>
                  : <TripPlan key={(liveUid ?? 'guest') + activeDestinationId} uid={liveUid} destinationId={activeDestinationId} destination={activeDestinationName}
                    lookup={tripStep} bookings={bookings} tickets={serviceTickets} enquiries={enquiries} invoices={invoices} tasks={relocationChecklist}
                    offers={savedTripOffers} login={handleSignIn} choose={chooseForTrip} send={handleCreateEnquiry} saveTrip={saveTrip}
                    addOwn={async titles => { await addUserRelocationTasks(liveUid!, titles.map(title => ownTask(activeDestinationId, title))); await loadWorkspaceData(firebaseUser, activeDestinationId); }}
                    toggleOwn={async id => {
                      const task = relocationChecklist.find(x => x.id === id);
                      if (!task) return;
                      await toggleUserRelocationTask(liveUid!, task);
                      setRelocationChecklist(rows => rows.map(x => x.id === id ? { ...x, status: task.status === 'completed' ? 'pending' : 'completed' } : x));
                    }}
                    removeOwn={async id => { await removeUserRelocationTasks(liveUid!, [id]); setRelocationChecklist(rows => rows.filter(x => x.id !== id)); }}/>}
                </Suspense>
              )}

              {activeTab === 'services' && (
                <motion.div
                  key="services_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  {demo?<DemoMarket sea={false}/>:<ServicesMarketplace key={marketVisit}
                    onGoToMyHub={() => setActiveTab("crm-profile")}
                    providers={market.providers}
                    catalogOfferings={market.services}
                    catalogVerticals={catalogVerticals}
                    onClearTripLink={() => setLinkedBookingIdForOrder(null)}
                    carCharters={market.cars}
                    taxonomies={registries.taxonomies}
                    serviceCategoriesSource={registries.serviceCategoriesSource}
                    tickets={serviceTickets.filter((t) =>
                      firebaseUser ? t.userId === firebaseUser.uid || t.providerOwnerId === firebaseUser.uid || isAdmin : false
                    )}
                    userBookings={bookings}
                    preselectedBookingId={linkedBookingIdForOrder}
                    reviews={reviews}
                    promotions={promotions}
                    destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    initialCategory={serviceCategoryFilter} resetCategory={()=>{setShopId(undefined);setServiceCategoryFilter('All')}}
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
                  key={"situations_tab"+marketVisit}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <Suspense fallback={<div role="status" className="bg-white rounded-card p-4">{t('Загрузка…', 'Loading…')}</div>}>
                  <IslandLife destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    situationId={situationId} chapter={chapter} initialQuery={situationQuery}
                    onOpen={(id) => openSituation({ id })}
                    onChapter={setChapter}
                    onOpenHomes={openHomes}
                    onOpenSos={openSosRoute}
                    onOpenPlan={openPlan}
                    tasks={relocationChecklist.filter((x) => !isTripTask(x))}
                    onAddSteps={handleAddSteps}
                    isAuthenticated={isAuthenticated}
                    profile={profile}
                    userBookings={bookings}
                    onRequireAuth={handleSignIn}
                    onCreateEnquiry={handleCreateEnquiry}
                  />
                  </Suspense>
                </motion.div>
              )}

              {activeTab === 'investments' && !buyingProject && (
                <motion.div
                  key="investments_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <InvestmentRealEstate key={marketVisit}
                    retryCatalog={()=>void loadWorkspaceData(firebaseUser,activeDestinationId,true)}
                    storedDevelopers={storedDevelopers}
                    complexes={market.projects}
                    sourceProjects={propertyComplexes}
                    destinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    propertyDistricts={(activeDestination?.neighborhoods ?? []).map(n=>n.name)}
                    initialSection={investmentSection} onSectionChange={setInvestmentSection}
                    taxonomies={registries.taxonomies}
                    isAuthenticated={isAuthenticated}
                    isAdmin={isAdmin}
                      canPublish={canPublish}
                    onRequireAuth={handleSignIn}
                    onOpenProjectProfile={openBuyerProject}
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
                  <a href={lifeHref(activeDestinationId, lang, 'check')} className="mt-6 inline-flex min-h-11 items-center font-semibold text-ocean hover:underline"
                    onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); openSituation({ id: 'check' }); }}>
                    {t('Как проверить квартиру перед покупкой', 'How to check a home before you buy')} →
                  </a>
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
                  {liveUid && profile?.userId===liveUid ? (
                    <><button type="button" className="mb-3 text-brand font-semibold min-h-11 px-4 rounded-ctl border border-line" onClick={()=>openCenter()}>{t('Проблема с заказом? Откройте обращение','Problem with an order? Open a case')}</button>
                    <CrmProfileHub key={JSON.stringify([liveUid,activeDestinationId])}
                      destinationId={activeDestinationId}
                      staffTools={!isAdmin&&<Suspense fallback={null}><OperatorTasks admin={false} uid={liveUid} destination={activeDestinationId}/></Suspense>}
                      editorAccess={!isAdmin&&<Suspense fallback={null}><EmployeeDesk uid={liveUid}/></Suspense>}
                      otherSaved={savedTripOffers}
                      profile={profile}
                      activeRole={activeRole}
                      isAdmin={isAdmin}
                      destinationName={activeDestinationName}
                      bookings={bookings}
                      serviceTickets={serviceTickets}
                      inquiries={investmentInquiries}
                      enquiries={enquiries}
                      reviews={reviews}
                      relocationTasks={relocationChecklist.filter((x) => !isTripTask(x))}
                      emergencyRequests={emergencyRequests}
                      partnerAccounts={partnerAccounts.filter(
                        (p) => p.userId === profile.userId
                      )}
                      savedComplexes={propertyComplexes.filter((c) =>
                        savedPropertyIds.includes(c.id)
                      )}
                      savedStays={stays.filter((s) => savedPropertyIds.includes(s.id))}
                      onToggleSave={handleToggleSaveProperty}
                      onOpenBuyerProject={openBuyerProject}
                      onOpenProject={(projectId) => {
                        setActiveTab('stays');
                        setRealEstateView('projects');
                        setActiveProjectId(projectId);
                      }}
                      onNavigateAction={handleNavigateQuickAction}
                      onCompleteTicket={handleCompleteTicket}
                      onToggleTask={handleToggleTask}
                      onOpenSos={() => openSosRoute()}
                      onRoleSwitch={handleRoleSwitch}
                      onUpdateIdentity={handleUpdateIdentity}
                      onUpdatePreferences={handleUpdatePreferences}
                      onToggleRole={handleToggleRole}
                      onUploadKycDoc={handleUploadKycDoc}
                      onAppendEnquiryMessage={handleAppendEnquiryMessage}
                      onCreateReview={handleCreateReview}
                      invoices={invoices}
                      onSettleInvoice={handleSettleInvoice}
                      onCancelBooking={handleCancelBookingRefund}
                      onReleaseOrRefundInvoice={handleReleaseOrRefundInvoice}
                      authUser={firebaseUser}
                      authRevision={authRevision}
                      onAuthUserUpdated={() => setAuthRevision((r) => r + 1)}
                    /></>
                  ) : liveUid && dbLoading ? (
                    <div role="status" className="py-24 flex flex-col items-center justify-center text-center text-ink">
                      <RotateCw className="w-6 h-6 text-brand animate-spin mb-3" strokeWidth={1.75} />
                      <p className="text-sm text-muted">{t('Загружаем профиль…', 'Loading account…')}</p>
                    </div>
                  ) : (
                    <section className="mx-auto my-4 grid max-w-4xl overflow-hidden rounded-sheet border border-line bg-white shadow-card md:my-10 md:grid-cols-12 items-stretch">
                      <div className="relative min-h-44 md:col-span-5 md:min-h-full">
                        <img
                          src="/guides/bang.webp"
                          alt={t('Побережье Пхукета', 'Phuket coastline')}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                        <div className="relative flex h-full flex-col justify-end p-6 sm:p-7 text-white space-y-2">
                          <span className="text-xs font-semibold tracking-tight text-navy-muted">
                            myUNO · {activeDestinationName}
                          </span>
                          <p className="text-base font-semibold leading-snug text-balance">
                            {t(
                              'Единый кабинет для аренды, услуг, документов и связи с командой на месте.',
                              'One account for stays, local services, documents, and direct team support.'
                            )}
                          </p>
                          <p className="text-xs text-navy-muted leading-relaxed">
                            {t(
                              'Уже отправляли заявку ранее? Используйте тот же адрес электронной почты.',
                              'Already sent an enquiry earlier? Sign in with the same email address.'
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="p-5 sm:p-8 md:col-span-7">
                        <AuthExperience
                          variant="inline"
                          unverifiedUser={hasUnverifiedSession ? firebaseUser : null}
                          onVerified={handleEmailVerified}
                          onSignOut={handleSignOut}
                        />
                      </div>
                    </section>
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
                    currentUid={firebaseUser?.uid} accountsReady={partnersReady}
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
                      if (!partnersReady || !liveUid || account.userId!==liveUid || account.status!=='approved'
                        || !destinations.some(d=>d.id===account.destinationId)) return;
                      if (account.destinationId !== activeDestinationId) await handleDestinationSwitch(account.destinationId);
                      if ((await firebase()).auth.currentUser?.uid!==account.userId || destinationRef.current!==account.destinationId) return;
                      // Select this agreement only in this visit. Keep profile permissions and other workspaces intact.
                      setAgreementId(account.id);
                      chosenRole.current = account.track === 'property_owner' ? 'owner' : 'provider';
                      setActiveRole(chosenRole.current);
                      setActiveTab('consoles');
                      window.scrollTo(0,0);
                    }}
                    onSubmitApplication={handleSubmitPartnerApplication}
                  />
                </motion.div>
              )}

              {!isAdmin && (activeTab === 'destination-config' || activeTab === 'drive') && (
                <section key="staff_only" data-staff-only="" className="mx-auto max-w-lg space-y-4 rounded-card border border-line bg-field p-6 text-center">
                  <h1 className="text-xl font-semibold text-ink">{t('Этот раздел только для команды', 'This section is for our team')}</h1>
                  <button type="button" className="min-h-12 rounded-ctl bg-brand px-5 font-semibold text-white" onClick={() => setActiveTab('home')}>{t('На главную', 'Back to home')}</button>
                  {!isAuthenticated && <button type="button" className="block w-full min-h-11 text-brand underline" onClick={() => void handleSignIn()}>{t('Войти', 'Sign in')}</button>}
                </section>
              )}
              {isAdmin && activeTab === 'destination-config' && (
                <motion.div
                  key="destination_config_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="bg-white text-ink rounded-sheet p-5 md:p-8 border border-line shadow-[0_12px_36px_rgba(20,23,26,0.08)]"
                >
                  {activeDestinationId==='phuket'&&<ReferenceImport/>}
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
                  <Consoles
                    target={caseTarget}
                    onTargetShown={()=>setCaseTarget(null)}
                    activeAgreementId={activeAgreement?.id}
                    queueReady={queueReady}
                    synced={partnersReady&&opsReady&&queueReady&&!catalogError&&!dbLoading}
                    settings={()=>{setActiveTab('destination-config');window.scrollTo(0,0)}}
                    profile={firebaseUser?{name:profile?.name||firebaseUser.displayName||'',
                      open:()=>{setActiveTab('crm-profile');window.scrollTo(0,0)},
                      site:()=>{setActiveTab('home');window.scrollTo(0,0)},
                      signOut:()=>void handleSignOut()}:undefined}
                    key={JSON.stringify([firebaseUser?.uid, activeDestinationId])}
                    onNeedRecords={needRecords}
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
                    activeRole={activeAgreement ? (activeAgreement.track==='property_owner'?'owner':'provider') : activeRole}
                    currentUid={firebaseUser?.uid || null}
                    isAuthenticated={isAuthenticated}
                    isAdmin={isAdmin}
                    activeDestinationId={activeDestinationId}
                    destinationName={activeDestinationName}
                    propertyDistricts={(activeDestination?.neighborhoods ?? []).map(n=>n.name)}
                    destinationAreas={activeDestination?.neighborhoods?.map(n=>n.name)}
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
                    onKycReview={handleKycReview}
                    onReleaseOrRefundInvoice={handleReleaseOrRefundInvoice}
                  />
                </motion.div>
              )}

              {isAdmin && activeTab === 'drive' && (
                <motion.div
                  key="drive_tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <GoogleDriveWorkspace />
                </motion.div>
              )}
            </AnimatePresence>
            </Suspense>
            {(isAdmin || preview) && (activeTab==='services'||activeTab==='experiences') && catalogNotice}
            {!canPublish && (activeTab==='services'||activeTab==='experiences') &&
              <a className="mx-auto flex min-h-11 w-fit items-center rounded-full border border-line bg-field px-6 text-sm font-semibold text-brand hover:border-brand"
                href={supplierHref(activeDestinationId,locale,supplierLane(activeTab,currentNiche?.[1]))}>
                {t('Стать поставщиком →','Become a supplier →')}
              </a>}

            {!situationId && activeTab !== 'relocation' && <MarketAdvice current={currentNiche?.[1]} tab={viewingDevelopment?'investments':activeTab} open={openMarket} urgent={activeTab==='sos'}/>}
            {(activeTab!=='home'||activeDestinationId!=='phuket') && ['home','relocation','investments'].includes(activeTab) && (
              <details className="my-6 border-y border-line">
                <summary className="flex items-center justify-between gap-3 list-none [&::-webkit-details-marker]:hidden after:content-['+'] after:text-xl after:text-muted in-open:after:content-['−'] cursor-pointer py-4 font-semibold">{t('Жильё, визы и местные правила','Housing, visas and local rules')} · {activeDestinationName}</summary>
                <Suspense fallback={null}><GeoKnowledgeSection destination={activeDestination} /></Suspense>
              </details>
            )}
          </div>
          {isAdmin&&!demo&&(activeTab==='services'||activeTab==='experiences')&&<a className="block w-fit my-4 text-sm text-brand underline py-3" href={'?tab='+activeTab+'&lang='+locale+'&demo=1'}>{t('Посмотреть демокаталог','Explore demo catalog')}</a>}
        </main></RequestMember.Provider></BrowseContext.Provider></ShelfProvider></Pages.Provider></GuideContact.Provider></AccountShelf.Provider></Publications.Provider></GuestRequests.Provider></ShopRoute.Provider>

        <StorageNotice
          visible={storageNoticeVisible}
          onDismiss={dismissStorageNotice}
          hasBottomNav={browseNav}
        />

        {browseNav && (
          <div className="sm:hidden">
            <nav data-mobile-browse="" aria-label={t('Быстрая навигация','Quick navigation')}
              className="fixed inset-x-0 bottom-0 z-30 flex justify-around bg-field border-t border-line pb-[env(safe-area-inset-bottom)] text-muted">
              {/* The account stays in the top bar for everyone; the last place goes to the trip plan. */}
              {([
                [Compass,t('Обзор','Home'),'home'],
                [House,t(marketNames.stays.ru,marketNames.stays.en),'stays'],
                [Building2,t(salesHub.ru,salesHub.en),'investments'],
                [Sailboat,t(marketNames.experiences.ru,marketNames.experiences.en),'experiences'],
                [Briefcase,t(marketNames.services.ru,marketNames.services.en),'services'],
                [ListChecks,t('Поездка','Trip'),'trip'],
              ] as const).map(([Icon,label,target])=>{
                const isCurrent = activeTab === target;
                return (
                  <button key={target} type="button" aria-current={isCurrent?'page':undefined}
                    className="min-h-[60px] min-w-0 flex-1 flex flex-col items-center justify-center gap-1 px-1 text-xs font-semibold cursor-pointer aria-[current=page]:text-ocean"
                    onClick={()=>{
                      if(target==='home'){
                        setActiveTab('home');
                        setHomeMode('all');
                        setActiveProjectId(null);
                      }else if(target==='trip'){
                        openTrip();
                      }else{
                        openMarket(target);
                      }
                      window.scrollTo(0,0);
                    }}>
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true"/>
                    <span className="max-w-full truncate">{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        <SettlementBanner onOpenHub={() => setActiveTab('crm-profile')} />

        {/* PHASE 3: CROSS-VERTICAL TRIP BUNDLE DRAWER */}
        {(bundleDrawerOpen || bundleStarted) && (
          <Suspense fallback={<div role="status" className="fixed bottom-4 right-4 bg-white rounded-card p-4 z-50">{t('Открываем корзину…', 'Opening basket…')}</div>}>
            <TripBundleDrawer
              key={liveUid}
              destinationId={activeDestinationId}
              onOpenTrip={openTrip}
              onCommitted={() => {
                track('order_submit',{kind:'bundle',destination:activeDestinationId});
                void loadWorkspaceData(firebaseUser, activeDestinationId).catch(()=>undefined);
              }}
              verticals={catalogVerticals}
              isAuthenticated={isAuthenticated}
              customerEmail={profile?.email || firebaseUser?.email || undefined}
              promotions={promotions}
              handlers={{
                onBookStay: async (params) => { await handleBookStay(params); },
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
                onBookCharter: async ({ bookingDate, ...rest }) => {
                  await handleBookCharter({ ...rest, startDate: bookingDate });
                },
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

        {/* Editorial footer */}
        {activeTab!=='consoles'&&<footer className={`site-footer border-t border-navy-panel bg-navy-surface text-navy-ink shrink-0 ${browseNav && storageNoticeVisible ? "pb-[calc(124px+env(safe-area-inset-bottom))] sm:pb-0" : browseNav ? "pb-[calc(72px+env(safe-area-inset-bottom))] sm:pb-0" : storageNoticeVisible ? "pb-[calc(60px+env(safe-area-inset-bottom))] sm:pb-0" : ""} ${activeTab==="home"?"":"mt-8"}`}>
          <div className="footer-groups max-w-[1360px] mx-auto px-4 sm:px-8 py-2 md:py-8 grid grid-cols-2 gap-x-4 lg:grid-cols-12 lg:gap-5 text-xs text-navy-muted">
            {/* Col 1: Brand & Destination Proof */}
            <div className="hidden lg:flex lg:col-span-12 items-start justify-between gap-6 border-b border-navy-panel pb-5">
              <div>
                <div className="font-display font-extrabold text-lg text-navy-ink">
                  <Brand onDark />
                </div>
                <p className="mt-1 text-sm font-medium text-navy-muted">{lang==='ru' ? 'Помогать людям чувствовать себя за рубежом как дома.' : 'Make life abroad feel local.'}</p>
                <p className="text-xs text-navy-muted mt-1.5 leading-relaxed max-w-sm">
                  {footerCopy?t(footerCopy.ru,footerCopy.en):t(...marketFooter(activeTab))}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={buildAdminTelegramUrl(t(`Здравствуйте. Нужна помощь: ${activeDestinationName}.`, `Hello! I need help in ${activeDestinationName}.`))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-11 rounded-full bg-navy-panel px-4 text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 hover:bg-ocean"
                >
                  Telegram
                </a>
                <a
                  href={buildAdminWhatsAppUrl(t(`Здравствуйте. Нужна помощь: ${activeDestinationName}.`, `Hello! I need help in ${activeDestinationName}.`))}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => track('contact_click', { channel: 'whatsapp', kind: 'footer' })}
                  className="min-h-11 rounded-full bg-navy-panel px-4 text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 hover:bg-ocean"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  <span>WhatsApp · {ADMIN_WHATSAPP_DISPLAY}</span>
                </a>
              </div>
            </div>

            {/* Col 2: Marketplaces */}
            <details open={wideFooter || undefined} className="lg:col-span-2">
              <summary>
                {t('Разделы каталога', 'Marketplaces')}
              </summary>
              <ul className="space-y-2">
                {[
                  ...primaryNavItems.map(({id,label})=>({label,onClick:()=>id==='situations'?openSituation():openMarket(id)})),
                ].map((link) => (
                  <li key={link.label}>
                    <button
                      type="button"
                      onClick={link.onClick}
                      className="text-navy-muted hover:text-white transition-colors cursor-pointer text-left"
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            </details>

            {[
              {title:t('Недвижимость','Real estate'),links:[
                ...niches.filter(n=>n[0]==='investments').map(n=>({name:t(n[2],n[3]),go:()=>openMarket(n)})),
                ...(activeDestinationId==='phuket'?[{name:t('Лучшие комплексы для аренды','Best rental projects'),go:()=>{openMarket('stays');setRealEstateView('featured')}},
                  {name:t('Каталог проектов и экскурсия по объекту','Project directory & property viewing'),go:()=>{openMarket('investments');setInvestmentSection('directory');setTimeout(()=>document.getElementById('project-tour')?.scrollIntoView({block:'center'}),450)}}]:[])]},
              {title:t('Путешествие и переезд','Explore'),links:[
                ...(activeDestinationId==='phuket'?[{name:t('Журнал о Пхукете','Phuket journal'),href:magazineHref}]:[]),
                {name:t('План поездки','Trip plan'),go:openTrip},
                {name:t('Переезд','Moving here'),go:()=>openSituation({chapter:'move'})},
                {name:t('Найти школу ребёнку','Find a school'),go:()=>openSituation({id:'school'})},
                {name:t('Открыть компанию','Set up a company'),go:()=>openSituation({id:'company'})}]},
              {title:t('Партнёрам','For partners'),links:[
                {name:t('Стать партнёром','Become a partner'),go:()=>{setActiveTab('become-partner');window.scrollTo(0,0)}},
                {name:t('Разместить жильё или отель','List a property or hotel'),go:()=>location.assign('/?tab=become-partner&track=property_owner&dest='+activeDestinationId+'&lang='+locale)},
                {name:t('Подключить объекты УК','List a managed portfolio'),go:()=>location.assign('/?tab=become-partner&track=management_company&dest='+activeDestinationId+'&lang='+locale)},
                {name:t('Предлагать услуги','Offer services'),go:()=>location.assign(supplierHref(activeDestinationId,locale,activeTab==='situations'?'assistance':'services'))},
                {name:t('Организовать впечатления','Host experiences'),go:()=>location.assign('/?tab=become-partner&track=experience_operator&dest='+activeDestinationId+'&lang='+locale)},
                {name:t('Личный кабинет','My account'),go:()=>{if(!isAuthenticated)void handleSignIn();else{setActiveTab('crm-profile');window.scrollTo(0,0)}}}]}
            ].map(group=><details open={wideFooter || undefined} key={group.title} aria-label={group.title} className="lg:col-span-2">
              <summary>{group.title}</summary>
              {group.links.map(l=>'href' in l
                ? <a key={l.name} href={l.href} className="block text-left py-2 text-navy-muted hover:text-white">{l.name}</a>
                : <button key={l.name} type="button" className="block text-left py-2 text-navy-muted hover:text-white cursor-pointer" onClick={l.go}>{l.name}</button>)}
            </details>)}
            <details open={wideFooter || undefined} className="lg:col-span-2">
              <summary>{aboutCopy[aboutLanguage(locale)].links.about}</summary>
              {[...aboutLinks,...legalLinks].map(id=><a key={id} href={aboutHref(id,locale)} className="block py-2 text-navy-muted hover:text-white focus-visible:underline">{aboutCopy[aboutLanguage(locale)][id].label}</a>)}
            </details>
            <details open={wideFooter || undefined} className="lg:col-span-2">
              <summary>
                {t('Помощь и контакты', 'Help & contacts')}
              </summary>
              <div className="space-y-1.5">
                <button type="button" className="block text-left py-2 text-navy-ink hover:text-white font-semibold cursor-pointer" onClick={()=>openCenter()}>{t('Решение спорных ситуаций','Resolution center')}</button>
                <a
                  href={buildAdminWhatsAppUrl(t(`Здравствуйте. Нужна помощь: ${activeDestinationName}.`, `Hello! I need help in ${activeDestinationName}.`))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-navy-ink hover:text-white font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-navy-muted" />
                  <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                </a>
                  <a
                    href={buildAdminMailtoUrl(`myUNO Concierge (${activeDestinationName})`, "")}
                    className="flex items-center gap-2 text-navy-muted hover:text-white"
                  >
                    <Mail className="w-3.5 h-3.5 text-navy-muted" />
                    <span>{PUBLIC_CONTACT_EMAIL}</span>
                  </a>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">

                {preview && isAdmin && (
                  <button
                    type="button"
                    disabled={seedingCatalog}
                    onClick={handleSeedCatalog}
                    className="px-3 py-2 rounded-ctl border border-gold/50 text-gold hover:bg-navy-panel transition-colors text-xs font-semibold cursor-pointer"
                  >
                    {seedingCatalog
                      ? t('Обновляем…', 'Syncing...')
                      : t('Обновить каталог', 'Sync Catalog')}
                  </button>
                )}
              </div>
            </details>
          </div>

          {/* Sub-Footer Legal & Auth Strip */}
          <div className="border-t border-navy-panel bg-navy-surface">
            <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-2 sm:py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1 sm:gap-2 text-xs text-navy-muted">
              <span>
                © {new Date().getFullYear()} myUNO · Ignatev Estate Co., Ltd.
                <span className="hidden sm:inline">{' · '}
                {t(
                  'Недвижимость, услуги и впечатления · Карты Google',
                  'Managed Real Estate, Local Services & Experiences Platform · Location data via Google Maps Platform'
                )}</span>
              </span>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {/* WhatsApp is the main channel: on phones the brand column is hidden, so it sits here, always visible. */}
              <a
                href={buildAdminWhatsAppUrl(t(`Здравствуйте. Нужна помощь: ${activeDestinationName}.`, `Hello! I need help in ${activeDestinationName}.`))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('contact_click', { channel: 'whatsapp', kind: 'footer' })}
                className="lg:hidden inline-flex min-h-11 items-center gap-1.5 font-semibold text-navy-ink"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                WhatsApp
              </a>
              {isAuthenticated ? (
                <span>
                  {t('Аккаунт:', 'Signed in:')}{' '}
                  <strong className="text-navy-ink">{firebaseUser?.email}</strong>
                  {isAdmin ? ' · Admin' : ''}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="min-h-11 text-navy-ink hover:text-white font-semibold hover:underline cursor-pointer"
                >
                  {hasUnverifiedSession
                    ? t('Подтвердить почту →', 'Verify email →')
                    : t('Войти в личный кабинет →', 'Sign in to account →')}
                </button>
              )}
              </span>
            </div>
          </div>
        </footer>}
      </div>
    </MotionConfig>
    </CatalogState.Provider>
  );
}

export default function App() {
  const [workspace, setWorkspace] = useState(0);
  const resetWorkspace = useCallback(() => setWorkspace(w => w + 1), []);
  return (
    <TripBundleProvider>
      <React.Fragment key={workspace}><AppContent resetWorkspace={resetWorkspace} /></React.Fragment>
    </TripBundleProvider>
  );
}
