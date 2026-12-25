import { areaLabel } from '../domain/areaNames';
import {serviceCategoryOptions,canCreateServiceCategory} from '../domain/serviceCategoryRegistry';
import {subcategoryLabel} from '../domain/catalogTaxonomy';
import type { ModerationCollection, ModerationSnapshot } from '../services/firestoreService';
import {partnerWorkspace} from '../domain/partnerWorkspace';
import {partnerLanes} from './PartnerLanes';
import { adminOrderScope } from '../domain/adminOrderScope';
import { manualConversation, resortThread } from '../domain/guestThread';
import {SupplyAudit} from './SupplyAudit'
import {NightlyPerformance} from './NightlyPerformance'
import {consoleSection,consoleUrl,type CaseTarget,type ConsoleSection} from '../domain/consoleRoute';
import {IncidentSummary} from './IncidentSummary';
import {LeadDesk} from './LeadDesk';
import { askConfirm } from './ConfirmDialog';
import {LocalTranslation} from './LocalTranslation';
import {openCenter} from '../domain/resolution';
import { KycReview, type KycReviewAction } from './KycReview';
import { savedCancellation } from '../domain/savedCancellation';
import type {CrmEntry} from './CrmOverview';
import CommercialCRM from './CommercialCRM';
import PortfolioRates from "./PortfolioRates";
import {destinationDay} from '../domain/destinationClock';
import {ListingSteps} from './ListingSteps';
import {listingSteps} from '../domain/listingSteps';
import {SlotIncidents} from './SlotIncidents';
import { purchaseNotes } from '../domain/purchaseNotes';
import { DeliveryPointLink } from './DeliveryPointLink';
import {ExperienceTerms} from './ExperienceTerms';
import {LocalMarkets,TableDecision} from './LocalMarkets';
import {CatalogIntake} from './CatalogIntake';
import {ShowcaseEditor} from './Showcase';
import {CategorySales} from './CategorySales';
import {ShelfEditor,VerticalEditor,CatalogTaxonomyInitializer,useShelf} from './Shelf';
import HostBoard from './HostBoard';
import { OccupancyReport } from './OccupancyReport';
import {formatThb} from '../domain/seasonRules';
import {confirmedStay,unitKey,visitActions,hostBookings,hostEvent,type HostEvent,type HostProperty} from '../domain/HostSchedule';
import {stayRange} from '../domain/realEstate';
import {services as serviceTypes,formats,label} from '../domain/marketTree';
import {OfferType} from './MarketTree';
import {changePropertyPublication} from '../services/supplierPublication';
import {auth,db,isBootstrappedAdmin} from '../firebase';
import {Operations,Portfolio} from './BusinessDesk'
import {SupplierAvailability} from './SupplierAvailability';
import {PublisherTools,usePublisherDraft} from './PublisherDraft';
import FleetStudio from './FleetStudio';
import SupplierImport from './SupplierImport';
import SupplierMetrics from './SupplierMetrics';
import { isPromoActiveNow } from '../utils/platformRegistries';
import SupplierPublications from './SupplierPublications';
import ConsoleMenu,{type MenuExtra} from './ConsoleMenu';
import ListingDesk,{type AddOption} from './ListingDesk';
import {listingRows,type ListingRow} from '../domain/listingDesk';
import { availableExperiences, buildExperience, emptyExperience, experienceCategories } from '../domain/supplierExperience';
import StripeReviews from './StripeReviews';
import PaymentPolicySettings from './PaymentPolicySettings';
import BankAccountForm from './BankAccountForm';
import DirectDesk from './DirectDesk';
import ServiceFulfillment from './ServiceFulfillment';
import { authHeaders as offlineHeaders, settleOwnListing } from '../services/ledgerClient';
import OfflineDesk from './OfflineDesk';
import { needsCalendarReview, bookingCommitments, invoiceView, invoiceReportingStatus, invoiceUsd, reportableInvoice, retainedUsd } from '../domain/financialSummary';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle,
  Wrench,
  Plus,
  Download,
  ShieldAlert,
  Lock,
  Building2,
  AlertTriangle,
  Layers,
  Users,
  Edit3,
  MessageSquare,
  MessageCircle,
  Mail,
  Sparkles,
  Briefcase,
  Hash,
  X,
  Megaphone,
  BookOpen,
  Percent,
  Wallet,
  Kanban,
  Clock,
  ShieldCheck,
  Globe,
  Inbox, LayoutList,
  LogOut,
  Settings2,
  Send,
  Copy,
} from 'lucide-react';
import InviteLinks from './InviteLinks';
import { useLanguage } from '../i18n';
import GooglePlacesSearchInput from './GooglePlacesSearchInput';
import type { ListingAssignment } from '../services/firestoreService';
import { AttachToCaseButton, MessageAttachments } from './CaseAttachments';
import { useCurrency } from '../currency';
import AdminPropertyStudioModal, { StudioUnitDraft } from './AdminPropertyStudioModal';
import AdminPlatformGrowthPanels from './AdminPlatformGrowthPanels';
import SaleFinance from './SaleFinance';
import AdminDevelopersDeals from './AdminDevelopersDeals';
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  getPropertyDisplayCode,
} from '../utils/contactRouting';
import {
  StayListing,
  ServiceProvider,
  InvestmentProperty,
  CharterListing,
  BookingRecord,
  ServiceTicket,
  InvestmentInquiry,
  WorkOrder,
  CrmLead,
  Invoice,
  PlatformRole,
  ApprovalStatus,
  PropertyComplex,
  PropertyUnit,
  CatalogVertical,
  CatalogOffering,
  StaffMember,
  EmergencyRequest,
  VerticalGroup,
  CustomerEnquiry,
  OfferingPricingUnit,
  DestinationConfig,
  PartnerAccount,
  PlatformPromotion,
  PlatformRegistriesState,
  AdminKycReviewItem,
} from '../types';
import { enumLabel, humanDate } from '../utils/enumLabels';

const BusinessTasks=React.lazy(()=>import('./BusinessTasks'))
const OfferInbox=React.lazy(()=>import('./OfferInbox'))
const BusinessContracts=React.lazy(()=>import('./BusinessContracts'))
const BusinessCosts=React.lazy(()=>import('./BusinessCosts'))
const BusinessResults=React.lazy(()=>import('./BusinessResults'))
const OperatorAccess=React.lazy(()=>import('./OperatorAccess'))
const MarketSignals=React.lazy(()=>import('./MarketSignals'))
const StaffAccess=React.lazy(()=>import('./StaffAccess'))
const OwnerCustomers=React.lazy(()=>import('./OwnerCustomers'))
const ContentDesk=React.lazy(()=>import('./ContentDesk'))
interface ConsolesProps {
  synced:boolean;
  queueReady?:boolean;
  settings:()=>void;

  stays: StayListing[];
  providers: ServiceProvider[];
  properties: InvestmentProperty[];
  charters?: CharterListing[];
  propertyComplexes?: PropertyComplex[];
  catalogVerticals?: CatalogVertical[];
  catalogOfferings?: CatalogOffering[];
  staffRoster?: StaffMember[];
  emergencyRequests?: EmergencyRequest[];
  enquiries?: CustomerEnquiry[];
  bookings: BookingRecord[];
  tickets: ServiceTicket[];
  inquiries: InvestmentInquiry[];
  workOrders: WorkOrder[];
  leads: CrmLead[];
  invoices: Invoice[];
  /** The signed-in person: used by the console menu. */
  profile?: { name: string; open: () => void; site: () => void; signOut: () => void };
  activeRole: PlatformRole;
  currentUid: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  activeDestinationId: string;
  destinationName?: string;
  propertyDistricts?: string[];
  destinationAreas?: string[];
  onRequireAuth: () => void;
  onCreateComplex?: (params: {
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
  onCreateProvider?: (input: {
    destinationId: string;
    name: string;
    category: ServiceProvider['category'];
    offerType?:string;
    area?: string;
    image?: string;
    priceRate: string;
    priceAmount: number;
    description: string;
  }, reviewOnly?: boolean) => Promise<void>;
  onCreateOffering?: (
    input: Omit<CatalogOffering, 'id' | 'ownerId' | 'approvalStatus' | 'image'> & { image?: string },
    reviewOnly?: boolean
  ) => Promise<void>;
  onReplyEnquiry?: (params: {
    enquiryId: string;
    reviewed?: CustomerEnquiry;
    status: CustomerEnquiry['status'];
    adminReply?: string;
  }) => Promise<void>;
  onRefresh: () => Promise<void>;
  onCompleteTicket: (ticket: ServiceTicket) => Promise<void>;
  onReleaseBookingEscrow: (booking: BookingRecord) => Promise<void>;
  onCreateWorkOrder: (params: {
    stayId: string;
    propertyTitle: string;
    destinationId: string;
    task: string;
    priority: WorkOrder['priority'];
  }) => Promise<void>;
  onCompleteWorkOrder: (workOrderId: string) => Promise<void>;
  onToggleOtaSync: (
    stay: StayListing,
    channel: 'airbnb' | 'booking' | 'expedia'
  ) => Promise<void>;
  onModerateListing: (collection: ModerationCollection, reviewed: ModerationSnapshot, status: 'approved' | 'rejected') => Promise<void>;
  onUpdateInquiryStatus: (
    inquiryId: string,
    status: InvestmentInquiry['status'],
    propertyId?: string
  ) => Promise<void>;
  onUpdateLeadStage: (
    leadId: string,
    stage: CrmLead['pipelineStage']
  ) => Promise<void>;
  onDispatchEmergency?: (params: {
    sosId: string;
    status: EmergencyRequest['status'];
    assignedStaff?: StaffMember;
    dispatchNotes?: string;
  }) => Promise<void>;
  onUpdateStaffShift?: (
    staffId: string,
    shiftStatus: StaffMember['shiftStatus']
  ) => Promise<void>;
  onUpsertVertical?: (vertical: CatalogVertical) => Promise<void>;
  destinations?: DestinationConfig[];
  registries?: PlatformRegistriesState;
  partnerAccounts?: PartnerAccount[];
  activeAgreementId?: string;
  promotions?: PlatformPromotion[];
  onUpdatePartner?: (params: {
    partnerId: string;
    status: PartnerAccount['status'];
    verificationTier: PartnerAccount['verificationTier'];
    commissionOverridePct?: number | null;
    adminNotes?: string;
    assignListings?: ListingAssignment[];
  }) => Promise<void>;
  onUpsertPromotion?: (promo: Omit<PlatformPromotion, 'id'> & { id?: string }) => Promise<void>;
  onDeletePromotion?: (promoId: string) => Promise<void>;
  onConfirmPartnerBooking?: (params: {
    bookingId: string;
    decision: 'available' | 'unavailable';
  }) => Promise<void>;
  pendingKycUsers?: AdminKycReviewItem[];
  onKycReview?: KycReviewAction;
  onAppendEnquiryMessage?: (params: {
    enquiryId: string;
    text: string;
    nextStatus?: CustomerEnquiry['status'];
    attachments?: Array<{ name: string; url: string }>;
  }) => Promise<void>;
  onReleaseOrRefundInvoice?: (params: {
    invoice: Invoice;
    nextStatus: 'paid' | 'refunded';
  }) => Promise<void>;
  /** One record an alert asked to show. */
  target?: CaseTarget | null;
  onTargetShown?: () => void;
}

function eligibleForPaymentPolicy(row: {
  approvalStatus: string;
  ownerId: string;
  managedByTeam?: boolean;
  managedByInHouseTeam?: boolean;
}) {
  return row.approvalStatus === 'approved' && !!row.ownerId && !row.managedByTeam && !row.managedByInHouseTeam;
}

export default function Consoles({
  target: asked = null,
  onTargetShown: askedShown,
  stays,
  providers,
  properties,
  charters = [],
  propertyComplexes = [],
  catalogVerticals = [],
  catalogOfferings = [],
  staffRoster = [],
  emergencyRequests = [],
  enquiries = [],
  bookings,
  tickets,
  inquiries,
  workOrders,
  leads,
  invoices,
  activeRole,
  currentUid,
  isAuthenticated,
  isAdmin,
  activeDestinationId,
  destinationName = 'Phuket',
  propertyDistricts = [],
  destinationAreas,
  onRequireAuth,
  onCreateComplex,
  onUpdateComplex,
  onCreateProvider,
  onCreateOffering,
  onReplyEnquiry,
  onRefresh, synced,queueReady=synced,settings,profile,
  onCompleteTicket,
  onReleaseBookingEscrow,
  onCreateWorkOrder,
  onCompleteWorkOrder,
  onToggleOtaSync,
  onModerateListing,
  onUpdateInquiryStatus,
  onUpdateLeadStage,
  onDispatchEmergency,
  onUpdateStaffShift,
  onUpsertVertical,
  destinations = [],
  registries,
  partnerAccounts = [],
  activeAgreementId,
  promotions = [],
  onUpdatePartner,
  onUpsertPromotion,
  onDeletePromotion,
  onConfirmPartnerBooking,
  pendingKycUsers = [],
  onKycReview,
  onAppendEnquiryMessage,
  onReleaseOrRefundInvoice,
}: ConsolesProps) {
  const { t, lang } = useLanguage();
  const shelf=useShelf();
  const serviceCategoryRows=serviceCategoryOptions(registries?.taxonomies.serviceCategories);
  const { formatPrice, currency } = useCurrency();
  const [clientFocus, focusClient] = useState('');
  const [caseFocus, focusCase] = useState('');
  // A record to show: named by an alert, or picked in one section and kept in another.
  const [picked, pickRecord] = useState<CaseTarget|null>(null);
  const target = picked ?? asked;
  const onTargetShown = () => picked ? pickRecord(null) : askedShown?.();
  const openDeal = (inquiry:string) => pickRecord({desk:'developers',id:inquiry,dest:''});
  const [focusedOrder, focusOrder] = useState('');
  const [sectionQuery, setSectionQuery] = useState('');
  const [propertyBusy, setPropertyBusy] = useState(false);
  const [moderationBusy, setModerationBusy] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [editingComplex, setEditingComplex] = useState<PropertyComplex | null>(null);
  const [newWoText, setNewWoText] = useState('');
  const [newWoPriority, setNewWoPriority] = useState<WorkOrder['priority']>('medium');
  const [selectedStayId, setSelectedStayId] = useState<string>('');
  const [submittingWo, setSubmittingWo] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);
  const [copiedIcal, setCopiedIcal] = useState(false);

  // Admin / Partner quick Service & Experience publisher modals
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [serviceError, setServiceError] = useState('');
  const [savingService, setSavingService] = useState(false);
  const [serviceFormMsg, setServiceFormMsg] = useState<string | null>(null);
  const emptyService = {
    offerType:'',image:'',area:'',
    name: '',
    category: 'fast_track' as ServiceProvider['category'],
    priceAmount: 120,
    priceUnit: 'Package',
    description: '',
  };
  const serviceDraft = usePublisherDraft([currentUid,activeDestinationId,'service'],emptyService);

  const [expModalOpen, setExpModalOpen] = useState(false);
  const [savingExp, setSavingExp] = useState(false);
  const [expFormMsg, setExpFormMsg] = useState<string | null>(null);
  const [catalogService,setCatalogService]=useState(false);
  const catalogServices=catalogVerticals.filter(v=>v.isActive&&(v.group==='services'||v.group==='mobility'));
  const catalogDraft=usePublisherDraft([currentUid,activeDestinationId,'catalogService'],{...emptyExperience,image:'',offerType:''});
  const tourDraft = usePublisherDraft([currentUid,activeDestinationId,'tour'],{...emptyExperience,image:'',offerType:''});
  const expDraft=catalogService?catalogDraft:tourDraft;
  const catalogButton=onCreateOffering&&catalogServices.length>0&&<button
    type="button" disabled={serviceDraft.busy||savingService} className="my-2 min-h-11 rounded-ctl border border-brand/20 px-3 text-sm text-brand"
    onClick={()=>{setServiceModalOpen(false);setCatalogService(true);setExpError('');setExpFormMsg(null);setExpModalOpen(true)}}>
    {t('Добавить услугу из каталога','List a catalog service')}
  </button>;
  const {value:serviceForm,update:setServiceForm}=serviceDraft;
  const {value:expForm,update:setExpForm}=expDraft;
  const [expError, setExpError] = useState('');
  const experienceOptions = catalogService?catalogServices:availableExperiences(catalogVerticals);
  const selectedExperience = experienceOptions.find(v => v.id === expForm.verticalId);
  const subcategories = experienceCategories(selectedExperience);

  // Enquiry replies state
  const [replyDraftByEnq, setReplyDraftByEnq] = useState<Record<string, string>>({});
  const [replyErrorId, setReplyErrorId] = useState<string | null>(null);
  const [replyingEnqId, setReplyingEnqId] = useState<string | null>(null);

  const [replyNotice, setReplyNotice] = useState<{id:string; text:string}>();
  async function changeConversation(row: CustomerEnquiry) {
    if (!onReplyEnquiry || replyingEnqId || !manualConversation(row)) return;
    const reopen = row.status === 'closed';
    if (!reopen && replyDraftByEnq[row.id]?.trim()) return;
    const question = reopen
      ? t('Вернуть обращение в очередь ответов?', 'Return this enquiry to the reply queue?')
      : t('Закрыть переписку без нового сообщения? Сделка и заказы сохранятся.', 'Close the conversation without sending another message? The deal and orders will remain unchanged.');
    if (!await askConfirm(question + '\n' + row.clientName + ' · ' + row.subjectTitle)) return;
    setReplyingEnqId(row.id);
    setReplyErrorId(null);
    setReplyNotice(undefined);
    try {
      await onReplyEnquiry({ enquiryId:row.id, status:reopen ? 'new' : 'closed', reviewed:row });
      setReplyNotice({id:row.id, text:reopen ? t('Обращение снова в очереди.', 'Enquiry returned to the queue.') : t('Переписка закрыта.', 'Conversation closed.')});
    } catch {
      setReplyErrorId(row.id);
    } finally {
      setReplyingEnqId(null);
    }
  }

  // Dispatch notes & staff selection per SOS ID
  const [dispatchStaffBySos, setDispatchStaffBySos] = useState<Record<string, string>>({});
  const [dispatchNotesBySos, setDispatchNotesBySos] = useState<Record<string, string>>({});
  const [dispatchingSosId, setDispatchingSosId] = useState<string | null>(null);

  // Admin Vertical Builder state
  const [newVert, setNewVert] = useState({
    title: '',
    slug: '',
    group: 'experiences' as VerticalGroup,
    description: '',
    commissionRatePct: 12,
    slaMinutes: 30,
    subcategoriesCsv: '',
    attributeLabel: '',
    attributeKey: '',
  });
  const [savingVert, setSavingVert] = useState(false);

  const platformOwner=isAdmin&&auth.currentUser?.uid===currentUid&&isBootstrappedAdmin(auth.currentUser)
  const [crmEntry,enterCrm]=useState<CrmEntry|undefined>(undefined);
  function resolveSection(value:string|null) {
    return consoleSection(value,activeRole,isAdmin,platformOwner,activeDestinationId)
  }
  const [requested,requestSection] = useState<string|null>(()=>new URLSearchParams(location.search).get('desk'))
  const consoleView = resolveSection(requested)
  const ownerOnlyView=(['results','signals','customers'] as string[]).includes(consoleView)
  const deniedKind=(ownerOnlyView&&!platformOwner)?'owner'
    :((consoleView==='developers'&&!(isAdmin&&currentUid))||(consoleView==='verticals'&&!isAdmin))?'admin':null
  const viewDenied=deniedKind!==null
  const [consoleNotice, setConsoleNotice] = React.useState<{kind:'error'|'success'; text:string}|null>(null);
  const notify = React.useCallback((text:string, kind:'error'|'success'='error')=>setConsoleNotice({kind,text}),[]);
  React.useEffect(()=>{ if(!consoleNotice) return; const id=window.setTimeout(()=>setConsoleNotice(null),9000); return ()=>window.clearTimeout(id) },[consoleNotice]);
  const launch = isAdmin ? undefined : partnerWorkspace(partnerAccounts,activeAgreementId,currentUid,activeDestinationId,consoleView,catalogVerticals)
  // A destination switch must not keep a desk that belonged to the previous box.
  const deskDest = React.useRef(activeDestinationId);
  React.useEffect(()=>{
    if(deskDest.current===activeDestinationId) return
    deskDest.current=activeDestinationId
    requestSection(resolveSection(requested))
    setLocalInvoices(false)
  },[activeDestinationId,requested])
  const propertyWorkspace = !isAdmin && consoleView==='owner' && (!launch || launch.target==='property')
  const SupplierTools = propertyWorkspace ? 'details' : 'div'
  const guidance = launch ? partnerLanes(t)[launch.lane] : undefined
  function openSupplierForm(catalog: boolean) {
    const draft = catalog ? catalogDraft : tourDraft
    if (launch?.target===(catalog?'catalog':'experience') && launch.verticalId && Object.values(draft.value).every(value=>value==='')) {
      const verticalId=launch.verticalId
      draft.update({...draft.value,verticalId,pricingUnit:verticalId==='flowers'?'per_visit':verticalId==='restaurants'?'per_person':''})
    }
    setCatalogService(catalog)
    setExpFormMsg(null)
    setExpError('')
    setExpModalOpen(true)
  }
  function openServiceForm() {
    if (launch?.serviceCategory && (Object.keys(emptyService) as (keyof typeof emptyService)[])
      .every(key=>serviceForm[key]===emptyService[key])) {
      setServiceForm({...serviceForm,category:launch.serviceCategory})
    }
    setServiceFormMsg(null)
    setServiceError('')
    setServiceModalOpen(true)
  }
  const fleetForm = currentUid && <FleetStudio uid={currentUid} destinationId={activeDestinationId} isAdmin={isAdmin} charters={charters} destinationAreas={destinationAreas} refresh={onRefresh}/>

  const previousRole=React.useRef(activeRole)
  React.useEffect(()=>{
    if(previousRole.current!==activeRole){
      previousRole.current=activeRole
      const url=new URL(location.href)
      if(url.searchParams.get('role')!==activeRole&&url.searchParams.get('tab')==='consoles'){
        url.searchParams.delete('desk')
        history.replaceState(history.state,'',url)
        requestSection(null)
      }
    }
  },[activeRole])
  React.useEffect(()=>{
    function restore(){
      const params=new URLSearchParams(location.search)
      if(params.get('tab')!=='consoles')return
      requestSection(params.get('desk'))
      setSectionQuery('')
      focusCase('')
      focusClient('')
      enterCrm(undefined)
    }
    window.addEventListener('popstate',restore)
    return ()=>window.removeEventListener('popstate',restore)
  },[])
  function setConsoleView(next:ConsoleSection){
    const section=resolveSection(next)
    if(section!==consoleView){
      history.pushState(history.state,'',consoleUrl(location.href,section))
      requestSection(section)
    }
  }

  // Opens a section and brings one part of it into view once it is drawn.
  function openPart(section:ConsoleSection,selector:string){
    setConsoleView(section)
    let tries=0
    const timer=window.setInterval(()=>{
      const node=document.querySelector(selector)
      if(node)node.scrollIntoView({block:'start'})
      if(node||++tries>40)window.clearInterval(timer)
    },100)
  }
  const buildListings=React.useCallback((trash:ReadonlySet<string>)=>listingRows({properties:propertyComplexes,stays,investmentProperties:properties,charters,
    catalogOfferings,serviceProviders:providers},activeDestinationId,catalogVerticals,trash),
    [propertyComplexes,stays,properties,charters,catalogOfferings,providers,activeDestinationId,catalogVerticals]);
  const supplierName=(row:ListingRow)=>partnerAccounts.find(a=>a.id===row.partnerId)?.companyName
    ?? (row.ownerId===currentUid ? t('Наша компания','Our company') : partnerAccounts.find(a=>a.userId===row.ownerId)?.companyName) ?? t('Поставщик без договора','Supplier without agreement');

  const ownAgreements=partnerAccounts.filter(a=>a.userId===currentUid&&a.destinationId===activeDestinationId);
  const ownerStays = stays.filter(s=>s.destinationId===activeDestinationId&&(isAdmin||Boolean(currentUid&&s.ownerId===currentUid)));

  const primaryStay =
    ownerStays.find((s) => s.id === selectedStayId) || ownerStays[0] || null;

  const [arrival,setArrival]=useState('');
  const [propertyQuery,setPropertyQuery]=useState('');
  const [hostSearch,setHostSearch]=useState('');
  const [hostStatus,setHostStatus]=useState('');
  const [tiles,setTiles]=useState(false);
  const statusNames:Record<string,string>={approved:t('Одобрено','Approved'),pending:t('На проверке','Pending'),rejected:t('Нужны исправления','Changes requested')};
  const inPublicationWorkspace = (row: { destinationId: string; ownerId?: string; partnerId?: string }) =>
    row.destinationId === activeDestinationId && (isAdmin || (
      !!currentUid && row.ownerId === currentUid && (!launch || !row.partnerId || row.partnerId === launch.account.id)
    ));
  const workspaceProviders = providers.filter(inPublicationWorkspace);
  const workspaceOfferings = catalogOfferings.filter(inPublicationWorkspace);
  const portfolio = propertyComplexes.filter(inPublicationWorkspace);
  const visiblePortfolio=portfolio.filter(p=>(!hostStatus||p.approvalStatus===hostStatus)&&
    [p.title,p.area,p.id,getPropertyDisplayCode(p)].join(' ').toLowerCase().includes(hostSearch.trim().toLowerCase()));
  const questions=enquiries.filter(e=>currentUid&&e.targetOwnerId===currentUid);
  const jumpTo=(id:string)=>document.getElementById(id)?.scrollIntoView({block:'center'});
  const rentals=propertyComplexes.filter(p=>p.destinationId===activeDestinationId&&(isAdmin||p.ownerId===currentUid)&&p.dealModes?.some(mode=>mode.startsWith('rent_')));
  const hostProperties=[...new Map<string,HostProperty>([...ownerStays,...rentals].map(p=>[p.id,p])).values()];
  React.useEffect(()=>{if(consoleView!=='crm')enterCrm(undefined)},[consoleView]);
  React.useEffect(() => { focusOrder(''); }, [consoleView, activeDestinationId, synced, currentUid]);
  const journal=hostBookings(bookings,hostProperties,activeDestinationId,isAdmin,currentUid);
  const ownerBookings=journal.filter(b=>!b.directOrderId);
  const [event,setEvent]=useState<HostEvent>('arrival');
  const [unitFilter,setUnitFilter]=useState<string|null>(null);
  const [bookingFilter,setBookingFilter]=useState('');
  const propertyById=new Map(hostProperties.map(p=>[p.id,p] as const));
  const hostToday=destinationDay(activeDestinationId);
  const [propertyId,setPropertyId]=useState('');
  const [channel,setChannel]=useState('');
  const [confirmedOnly,setConfirmedOnly]=useState(false);
  const [directOpen,setDirectOpen]=useState(false);
  React.useEffect(()=>{
    setArrival('');setPropertyId('');setUnitFilter(null);setBookingFilter('');setChannel('');setConfirmedOnly(false);setDirectOpen(false);
  },[activeDestinationId,currentUid]);
  const arrivals=journal.filter(b=>(!propertyId||propertyId===b.stayId)&&
    (!channel||(channel==='direct')===!!b.directOrderId)&&
    (unitFilter===null||unitKey(propertyById.get(b.stayId),b)===unitFilter)&&
    (!bookingFilter||bookingFilter===b.id)&&
    (!confirmedOnly||confirmedStay(b))&&
    (!arrival||hostEvent(b,arrival,event)));
  const showBookings=(date:string,kind:HostEvent,id?:string,unit?:string)=>{
    setUnitFilter(unit??null);setBookingFilter('');
    setEvent(kind);setArrival(date);setPropertyId(id||'');setChannel('');
    setConfirmedOnly(!!date&&!id);
    requestAnimationFrame(()=>document.getElementById('host-journal')?.scrollIntoView());
  };

  // Opens the record named by an alert. Lists load in stages, so keep looking for a few seconds.
  React.useEffect(()=>{
    if(!target||!isAdmin||!synced||(target.dest&&target.dest!==activeDestinationId))return;
    if(target.desk==='resolution'){openCenter('',target.id);onTargetShown?.();return}
    const {id}=target;
    // Boats and activities are not stays, so they open as an order in the CRM.
    const inJournal=target.desk==='owner'&&journal.some(b=>b.id===id);
    const section=resolveSection(target.desk==='owner'&&!inJournal?'crm':target.desk);
    if(section!==consoleView){setConsoleView(section);return}
    if(!id){onTargetShown?.();return}
    if(target.desk==='owner'){
      if(inJournal){showBookings('','arrival');setBookingFilter(id)}
      else{
        if(bookings.some(b=>b.id===id))focusOrder(id);
        else notify(t('Этой записи больше нет в списке. Возможно, её уже обработали.','This record is no longer in the list. It may already be handled.'));
        onTargetShown?.();
        return;
      }
    }
    let tries=0;
    const timer=window.setInterval(()=>{
      const node=document.querySelector<HTMLElement>(`[data-record="${CSS.escape(id)}"]`);
      if(node){
        node.tabIndex=-1;
        node.focus({preventScroll:true});
        node.scrollIntoView({block:'center'});
        node.style.outline='2px solid var(--color-brand)';
        window.setTimeout(()=>{node.style.outline=''},6000);
        // Sections above may still be loading and push the record away.
        for(const wait of [700,1500,3000])window.setTimeout(()=>{
          const box=node.getBoundingClientRect();
          if(document.activeElement===node&&(box.bottom<0||box.top>window.innerHeight))node.scrollIntoView({block:'center'});
        },wait);
      }else if(++tries<40)return;
      else notify(t('Этой записи больше нет в списке. Возможно, её уже обработали.','This record is no longer in the list. It may already be handled.'));
      window.clearInterval(timer);
      onTargetShown?.();
    },250);
    return ()=>window.clearInterval(timer);
  },[target,isAdmin,synced,activeDestinationId,consoleView]);

  const commitments = bookingCommitments(ownerBookings.filter(confirmedStay));
  // Transport is a booking, not a service ticket or an accommodation arrival.
  const deliveryBookings = bookings.filter(b => b.deliveryPoint && !b.directOrderId &&
    b.verticalKey === 'experience_charter' && b.destinationId === activeDestinationId &&
    (isAdmin || Boolean(currentUid && b.stayOwnerId === currentUid)))
    .sort((a,b) => a.checkInDate.localeCompare(b.checkInDate));
  const providerTickets = isAdmin
    ? tickets
    : tickets.filter((t) => Boolean(currentUid && t.providerOwnerId === currentUid));

  async function reviewListing(collection: ModerationCollection, reviewed: ModerationSnapshot, status: 'approved' | 'rejected') {
    if (moderationBusy) return;
    setModerationBusy(true);
    try {
      await onModerateListing(collection, reviewed, status);
      notify(t('Решение сохранено.', 'Decision saved.'), 'success');
    } catch (error) {
      notify(error instanceof Error && error.message === 'stale-publication'
        ? t('Публикация изменилась. Обновите список и проверьте новую версию.', 'Listing changed. Refresh and review the latest version.')
        : t('Не удалось подтвердить решение. Обновите список перед повторной попыткой.', 'Decision not confirmed. Refresh the list before retrying.'));
    } finally {
      setModerationBusy(false);
    }
  }

  const awaitsReview = (row: { approvalStatus: ApprovalStatus; destinationId: string }) =>
    row.approvalStatus === 'pending' && row.destinationId === activeDestinationId;
  const pendingStays = stays.filter(awaitsReview);
  const pendingProviders = providers.filter(awaitsReview);
  const pendingProperties = properties.filter(awaitsReview);
  const pendingCharters = charters.filter(awaitsReview);
  const pendingComplexes = propertyComplexes.filter(awaitsReview);
  const pendingOfferings = catalogOfferings.filter(awaitsReview);
  const pendingOther = pendingStays.length + pendingProperties.length + pendingComplexes.length + pendingCharters.length;
  const pendingTotal = pendingOther + pendingProviders.length + pendingOfferings.length;
  const openEnquiriesCount = enquiries.filter((e) => e.status === 'new').length;

  const isOpenSos = (st: string) => st === 'new' || st === 'dispatched' || st === 'on_site';
  const openSos = emergencyRequests.filter((e) => isOpenSos(e.status));
  const closedSos = emergencyRequests.filter((e) => !isOpenSos(e.status));
  const [showSosHistory, setShowSosHistory] = useState(false);
  const viewingSosHistory = showSosHistory && closedSos.length > 0;
  const sosQueue = viewingSosHistory ? closedSos : openSos;
  const openSosCount = emergencyRequests.filter(
    (e) => e.status === 'new' || e.status === 'dispatched' || e.status === 'on_site'
  ).length;

  const [localInvoices, setLocalInvoices] = useState(false);
  // A partner's payouts never include what the same person paid as a guest.
  const statement = invoiceView(isAdmin ? invoices : invoices.filter(i=>currentUid&&i.payeeId===currentUid), !isAdmin || synced, isAdmin && localInvoices ? activeDestinationId : undefined);

  const handleAddWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWoText.trim()) return;
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    const targetStay = primaryStay;
    setSubmittingWo(true);
    try {
      await onCreateWorkOrder({
        stayId: targetStay?.id || `general_${activeDestinationId}`,
        propertyTitle: targetStay?.title || 'Owner Portfolio Property',
        destinationId: targetStay?.destinationId || activeDestinationId,
        task: newWoText.trim(),
        priority: newWoPriority,
      });
      setNewWoText('');
    } finally {
      setSubmittingWo(false);
    }
  };

  const handleDownloadInvoice = (inv: Invoice) => {
    const printContent = `
      myUNO
          ACCOUNT STATEMENT
${t('Номер счёта','Invoice ID')}: ${inv.id}
${t('Ссылка','Reference')}: ${inv.referenceId}
${t('Клиент','Client')}: ${inv.clientName}
${t('Тип','Billing type')}: ${enumLabel(inv.billingType, t)}
${t('Дата','Issued')}: ${humanDate(inv.dateCreated, lang)}
${t('Срок оплаты','Due')}: ${humanDate(inv.dueDate, lang)}
Status: ${enumLabel(invoiceReportingStatus(inv), t).toUpperCase()}

-----------------------------------------
Invoice amount: ${invoiceUsd(inv.amount)}
Partial refund: ${invoiceUsd(inv.partialRefundUsd??0)}
Accrued commission: ${inv.status === 'paid' ? invoiceUsd(inv.platformCommission) : '—'}
Partner payable: ${inv.status === 'paid' ? invoiceUsd(inv.providerPayout) : '—'}
-----------------------------------------
Internal statement only. Not a tax receipt or proof of transfer.
    `;
    const blob = new Blob([printContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `statement_${inv.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const otaSync = primaryStay?.otaSync || {
    airbnb: false,
    booking: false,
    expedia: false,
  };

  if (!isAuthenticated) {
    return (
      <div className="bg-white border border-line shadow-[0_2px_14px_rgba(20,23,26,0.05)] rounded-card p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-card bg-mist border border-line flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-brand" strokeWidth={1.75} />
        </div>
        <h2 className="text-section text-ink">
          {t(
            'Войдите в кабинет партнёра',
            'Sign in to access Operations & Partner Consoles'
          )}
        </h2>
        <p className="text-sm text-muted max-w-lg mx-auto leading-relaxed">
          {t(
            'Подтвердите адрес электронной почты, чтобы работать с заявками и бронированиями. Доступ к расчётам и отчётам зависит от вашей роли.',
            'Work orders, incoming rental bookings, service payouts, client inquiries, and financial invoices are protected per verified account.'
          )}
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-ctl transition-colors cursor-pointer"
        >
          {t('Войти через Google', 'Sign in with Google')}
        </button>
      </div>
    );
  }

  const pendingPartnersCount = partnerAccounts.filter((p) => p.status === 'pending').length;
  const activePromosCount = promotions.filter(p => isPromoActiveNow(p)).length;
  const {regionalBookings,pendingBookingsCount} = adminOrderScope(bookings,activeDestinationId,synced);
  const order = isAdmin && synced && consoleView==='crm' && focusedOrder
    ? regionalBookings.find(b=>b.id===focusedOrder) : undefined;

  type ConsoleNavItem = {
    id: typeof consoleView;
    label: string;
    badge?: number;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  };

  // Eight questions an owner asks, one group each. Section ids, links and permissions are unchanged.
  const nav = (show: boolean, id: ConsoleNavItem['id'], label: string, icon: ConsoleNavItem['icon'], badge?: number): ConsoleNavItem[] =>
    show ? [{ id, label, icon, badge }] : [];
  const sidebarGroups: Array<{ title: string; items: ConsoleNavItem[] }> = [
    { title: t('Сегодня', 'Today'), items: [
      ...nav(isAdmin, 'overview', t('Обзор', 'Overview'), Layers),
      ...nav(isAdmin, 'tasks', t('Работа команды', 'Team tasks'), Kanban),
      ...nav(true, 'dispatch', isAdmin ? t('Диспетчер SOS', '24/7 SOS Dispatch') : t('Мои обращения SOS', 'My SOS requests'), AlertTriangle, openSosCount),
    ] },
    { title: t('Заявки', 'Requests'), items: [
      ...nav(true, 'crm', isAdmin ? t('Клиенты и обращения', 'Customers and enquiries') : t('Мои сделки', 'My deals'), Kanban),
      ...nav(isAdmin, 'admin', t('Проверка и заявки', 'Review and requests'), ShieldAlert, pendingTotal + openEnquiriesCount),
      ...nav(isAdmin && platformOwner, 'customers', t('Клиенты и заказы', 'Customer records'), Users),
    ] },
    { title: t('Каталог и календарь', 'Catalogue and calendar'), items: [
      ...nav(isAdmin, 'listings', t('Объявления', 'Listings'), LayoutList),
      ...nav(isAdmin, 'offers', t('Предложения поставщиков', 'Supplier offers'), Inbox),
      ...nav(true, 'owner', t('Мои объекты', 'My properties'), Building2),
      ...nav(isAdmin, 'portfolio', t('Объекты в управлении', 'Managed properties'), Building2),
      ...nav(true, 'provider', t('Мои услуги', 'My services'), Wrench),
      ...nav(isAdmin, 'developers', t('Застройщики и сделки', 'Developers and deals'), Building2),
    ] },
    { title: t('Партнёры', 'Partners'), items: [
      ...nav(isAdmin, 'partners', t('Партнёры', 'Partners'), Users, pendingPartnersCount),
      ...nav(isAdmin, 'contracts', t('Договоры', 'Agreements'), Building2),
    ] },
    { title: t('Деньги и результаты', 'Money and results'), items: [
      ...nav(true, 'finance', t('Финансы и выплаты', 'Finance and payouts'), Wallet),
      ...nav(isAdmin, 'commissions', t('Комиссии и сроки ответа', 'Commissions and response times'), Percent, pendingBookingsCount),
      ...nav(isAdmin, 'costs', t('Расходы', 'Expenses'), Wallet),
      ...nav(isAdmin && platformOwner, 'results', t('Результат бизнеса', 'Business results'), Percent),
      ...nav(isAdmin && platformOwner, 'signals', t('Спрос и предложение', 'Marketplace signals'), Layers),
    ] },
    { title: t('Витрина', 'Storefront'), items: [
      ...nav(isAdmin, 'promos', t('Акции и скидки', 'Offers and discounts'), Megaphone, activePromosCount),
      ...nav(isAdmin, 'verticals', t('Разделы каталога', 'Catalogue sections'), Layers),
    ] },
    { title: t('Контент', 'Content'), items: [
      ...nav(isAdmin, 'content', t('Гиды, ситуации и тексты', 'Guides, situations and texts'), BookOpen),
    ] },
    { title: t('Команда', 'Team'), items: [
      ...nav(isAdmin, 'access', t('Сотрудники и доступ', 'Team access'), ShieldAlert),
    ] },
  ].filter(group => group.items.length > 0);

  const allSidebarItems = sidebarGroups.flatMap((g) => g.items);
  const query = sectionQuery.trim().toLocaleLowerCase();
  const visibleGroups = sidebarGroups.map(group => ({
    ...group,
    items: group.items.filter(item => (group.title+' '+item.label).toLocaleLowerCase().includes(query))
  })).filter(group => group.items.length);

  const menuExtras: MenuExtra[] = [
    ...(isAdmin ? [{label:t('Центр урегулирования','Resolution center'),icon:ShieldCheck,run:()=>openCenter()}] : []),
    ...(isAdmin && (activeDestinationId==='phuket'||activeDestinationId==='bali') ? [{label:t('Редакция Lifestyle','Lifestyle editorial desk'),icon:Megaphone,
      href:'/lifestyle/editorial?destination='+activeDestinationId+'&lang='+(lang==='ru'?'ru':'en')}] : []),
    ...(isAdmin && settings ? [{label:t('Правила направления','Destination rules'),icon:Settings2,run:settings}] : []),
    ...(profile ? [{label:t('Открыть сайт','Open the site'),icon:Globe,run:profile.site},{label:t('Выйти','Sign Out'),icon:LogOut,run:profile.signOut}] : []),
  ];
  const addOptions: AddOption[] = [
    ...(onCreateComplex ? [{label:t('Жильё','Property'),hint:t('Аренда и продажа, код объекта и тарифы','Rentals and sales, property ID and rates'),run:()=>{setEditingComplex(null);setStudioOpen(true)}}] : []),
    ...(onCreateProvider ? [{label:t('Услуга','Service'),hint:t('Fast Track, трансферы, визы, юристы, уборка','Fast Track, transfers, visas, legal, cleaning'),run:openServiceForm}] : []),
    ...(onCreateOffering && catalogServices.length ? [{label:t('Услуга из каталога','Catalogue service'),hint:t('Цветы и другие разделы каталога услуг','Flowers and other service sections'),run:()=>openSupplierForm(true)}] : []),
    ...(onCreateOffering ? [{label:t('Впечатление','Experience'),hint:t('Яхты, морские туры, шеф-повара, гольф, шоу','Yachts, sea tours, chefs, golf and shows'),run:()=>openSupplierForm(false)}] : []),
    {label:t('Автомобиль или яхта в аренду','Car or yacht for rent'),hint:t('Цена за день и неделю, вместимость','Daily and weekly price, capacity'),run:()=>openPart('provider','.fleet-studio')},
  ];

  return (
    <div className={"bg-white text-ink min-w-0 rounded-card sm:p-4 sm:border sm:border-line "+(isAdmin?'pb-[calc(76px+env(safe-area-inset-bottom))] sm:pb-[calc(76px+env(safe-area-inset-bottom))] lg:pb-4':'')}>
      {!isAdmin&&<button className="mb-3 rounded-ctl px-4 min-h-11 border border-line text-brand font-semibold" type="button" onClick={()=>openCenter()}>{t('Мои обращения','My cases')}</button>}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* LEFT VERTICAL SIDEBAR (Desktop) */}
        <aside className="hidden lg:flex lg:w-64 shrink-0 flex-col bg-mist border border-line rounded-card p-4 space-y-4 sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto">
          <div className="pb-3.5 border-b border-line">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">
              {t('Операционная панель', 'Operations Console')}
            </p>
            <p className="text-xs text-muted mt-1">
              {destinationName} {isAdmin ? t('· Права администратора', '· Admin Access') : t('· Кабинет партнёра', '· Partner Desk')}
            </p>
          </div>

          <input type="search" className="min-h-11 w-full rounded-ctl border border-line bg-white px-3 text-sm"
            aria-label={t('Поиск раздела','Find a section')} placeholder={t('Поиск раздела','Find a section')}
            value={sectionQuery} onChange={event=>setSectionQuery(event.target.value)} />
          {!visibleGroups.length && <p role="status" className="text-sm text-muted">{t('Раздел не найден. Измените запрос.', 'No section found. Try another name.')}</p>}
          <nav className="space-y-5" aria-label={t('Навигация по операциям', 'Operations navigation')}>
            {visibleGroups.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <p className="px-2.5 text-xs font-semibold uppercase tracking-wider text-muted">
                  {group.title}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = consoleView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-section={item.id}
                        aria-current={active ? "page" : undefined}
                        onClick={() => { setSectionQuery(''); setConsoleView(item.id) }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 min-h-11 rounded-ctl text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-brand font-semibold border border-line'
                            : 'text-muted hover:text-ink hover:bg-ink/[0.04] border border-transparent'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${active ? 'text-brand' : 'text-muted'}`}
                            strokeWidth={1.7}
                          />
                          <span className="text-left break-words">{item.label}</span>
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-ctl text-xs font-mono font-semibold shrink-0 tabular-nums ${
                              active
                                ? 'bg-brand text-white'
                                : 'bg-ink/[0.08] text-body'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {isAdmin && !query && <div className="space-y-1.5">
              <p className="px-2.5 text-xs font-semibold uppercase tracking-wider text-muted">{t('Инструменты и настройки', 'Tools and settings')}</p>
              {menuExtras.map(({label,icon:Icon,run,href})=>{
                const look="w-full flex items-center gap-2.5 px-2.5 py-2 min-h-11 rounded-ctl text-left text-sm font-medium text-muted hover:text-ink hover:bg-ink/[0.04]";
                const inside=<><Icon className="w-4 h-4 shrink-0" strokeWidth={1.7}/><span>{label}</span></>;
                return href?<a key={label} href={href} className={look}>{inside}</a>:<button key={label} type="button" className={look} onClick={run}>{inside}</button>
              })}
            </div>}
          </nav>
        </aside>

        {/* Phones and tablets: current section, drawer and, for the operator, the daily bar */}
        <ConsoleMenu groups={sidebarGroups} active={consoleView} go={setConsoleView} place={destinationName}
          person={profile&&{name:profile.name||t('Мой профиль','My profile'),open:profile.open}} extras={menuExtras}
          bar={isAdmin?[
            {id:'overview',label:t('Сегодня','Today'),icon:Layers,badge:openSosCount},
            {id:'admin',label:t('Заявки','Inbox'),icon:MessageSquare,badge:pendingTotal+openEnquiriesCount},
            {id:'listings',label:t('Каталог','Catalogue'),icon:LayoutList},
            {id:'finance',label:t('Деньги','Money'),icon:Wallet},
          ]:undefined}/>

        {/* MAIN WORKSPACE CONTENT */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {consoleNotice && (
            <div role={consoleNotice.kind==='error'?'alert':'status'} data-console-notice={consoleNotice.kind}
              className={`flex items-start justify-between gap-3 rounded-card border p-3 text-sm ${consoleNotice.kind==='error'?'border-danger/40 bg-danger/5 text-ink':'border-confirmed/40 bg-confirmed/5 text-ink'}`}>
              <span className="[overflow-wrap:anywhere]">{consoleNotice.text}</span>
              <button type="button" className="min-h-8 shrink-0 font-semibold text-brand underline" onClick={()=>setConsoleNotice(null)}>{t('Скрыть','Dismiss')}</button>
            </div>
          )}
          {/* Console Active View Header */}
          <div className="border-b border-line pb-5 space-y-1.5">
            <h2 className="text-section text-ink">
              {['offers','tasks','contracts','costs','results','signals'].includes(consoleView)&&allSidebarItems.find(item=>item.id===consoleView)?.label}
              {consoleView==='overview'&&t('Обзор бизнеса','Business overview')}
              {consoleView==='listings'&&t('Объявления','Listings')}
              {consoleView==='customers'&&t('Клиенты и заказы','Customers and orders')}
          {consoleView==='portfolio'&&t('Объекты в управлении','Managed properties')}
              {consoleView==='access'&&t('Сотрудники и доступ','Staff access')}
              {consoleView==='content'&&t('Контент','Content')}
              {consoleView === 'owner' && t('Кабинет владельца', 'Owner portal')}
              {consoleView === 'provider' && t('Кабинет поставщика услуг', 'Service provider workspace')}
              {consoleView === 'dispatch' && (isAdmin ? t('Экстренные обращения и дежурная команда', 'Emergency response team') : t('Мои обращения SOS', 'My SOS requests'))}
              {consoleView === 'verticals' && t('Разделы каталога', 'Catalogue sections')}
              {consoleView === 'partners' && t('Партнёры и условия комиссии', 'Partners and commission terms')}
              {consoleView === 'promos' && t('Акции, скидки и спецпредложения', 'Offers, discounts and featured listings')}
              {consoleView === 'commissions' && t('Комиссии и сроки подтверждения брони', 'Commissions and booking confirmation times')}
              {consoleView === 'developers' && t('Застройщики, сделки и ход строительства', 'Developers, deals and construction progress')}
              {consoleView === 'admin' && t('Проверка объявлений, документов и заявок', 'Listing, document and request review')}
              {consoleView === 'crm' && (isAdmin ? t('Обращения и клиенты', 'Enquiries and customers') : t('Мои сделки', 'My deals'))}
              {consoleView === 'finance' && t('Финансы и выплаты', 'Finance and payouts')}
            </h2>
            <p className="text-sm text-muted">
              {consoleView === 'owner' &&
                t(
                  'Обновляйте объявления, сверяйте календари и отвечайте на заявки гостей.',
                  'Manage owned properties, channel sync, incoming lease bookings, and maintenance orders.'
                )}
              {consoleView === 'provider' &&
                t(
                  'Отслеживайте оплаченные заказы и подтверждайте оказание услуг.',
                  'Track paid service orders and confirm delivery.'
                )}
              {consoleView === 'dispatch' && isAdmin &&
                t(
                  'Назначайте ответственных за срочные обращения и следите за сроками ответа.',
                  'Route live 24/7 medical, legal, and property SOS tickets to duty leads and manage shift capacity.'
                )}
              {consoleView === 'verticals' &&
                t(
                  'Добавляйте разделы услуг и впечатлений. Для каждого раздела можно настроить поля карточки и размер комиссии.',
                  'Add new service & experience verticals dynamically with custom fields and commission rates.'
                )}
              {consoleView === 'partners' &&
                t(
                  'Проверяйте заявки собственников, компаний и гидов. Указывайте, какие сведения подтверждены, и устанавливайте комиссию.',
                  'Approve incoming property owner, service provider, and experience applications and assign custom commission rates.'
                )}
              {consoleView === 'promos' &&
                t(
                  'Настройте баннеры на главной странице, отметки на карточках и сезонные скидки.',
                  'Launch hero spotlights, featured listing pins, and seasonal promo deals directly onto the live storefront.'
                )}
              {consoleView === 'commissions' &&
                t(
                  'Проверяйте комиссии по разделам и следите за сроками подтверждения бронирований во внешних календарях.',
                  'Audit vertical commission revenue splits and confirm partner-calendar booking requests within SLA.'
                )}
              {consoleView === 'admin' &&
                t(
                  'Проверяйте предложения перед публикацией и отвечайте на вопросы клиентов.',
                  'Approve newly submitted complexes, experiences, stays, partners, and manage acquisition inquiries.'
                )}
              {consoleView === 'crm' && isAdmin &&
                t(
                  'Откройте обращение, чтобы посмотреть переписку и ответить клиенту.',
                  'Open an enquiry to read the conversation and reply.'
                )}
              {consoleView === 'finance' &&
                t(
                  'Сверяйте счета, комиссии платформы и суммы, которые пока не перечислены партнёрам.',
                  'Audit live invoices, platform commission take-rates, and protected deposit holdings.'
                )}
            </p>
          </div>

        {isAdmin&&currentUid&&<React.Suspense fallback={<p>Загрузка…</p>}>
          {consoleView==='overview'&&<LeadDesk open={lead=>lead.source?openDeal(lead.id):setConsoleView('crm')}/>}
          {consoleView==='overview'&&<IncidentSummary destination={activeDestinationId} open={()=>setConsoleView('tasks')}/>}
          {platformOwner&&consoleView==='overview'&&<NightlyPerformance key={activeDestinationId} region={activeDestinationId} ready={synced} bookings={bookings} invoices={invoices}/>}
          {consoleView==='overview'&&<Operations enterCrm={entry=>{enterCrm(entry);setConsoleView('crm')}} uid={currentUid}
            reply={onReplyEnquiry ? ({enquiryId, reviewed, text, nextStatus}) =>
              onReplyEnquiry({enquiryId, reviewed, adminReply:text, status:nextStatus}) : onAppendEnquiryMessage}
            ready={synced} destination={activeDestinationId} owner={platformOwner} go={setConsoleView} settings={settings}
            pending={pendingTotal}
            bookings={journal} reviewCount={pendingBookingsCount} openStay={b=>{
              setConsoleView('owner');
              showBookings('','arrival');
              setBookingFilter(b.id);
            }}
            {...{enquiries,emergencyRequests,invoices,partnerAccounts}}/>}
          {consoleView==='tasks'&&isAdmin&&<SlotIncidents key={activeDestinationId} destination={activeDestinationId}/>}
          {consoleView==='tasks'&&<BusinessTasks uid={currentUid} admin={isAdmin} destination={activeDestinationId}/>}
          {consoleView==='offers'&&isAdmin&&<OfferInbox key={activeDestinationId} destination={activeDestinationId} notify={notify} refresh={onRefresh}/>}
          {consoleView==='contracts'&&<BusinessContracts destination={activeDestinationId}/>}
          {consoleView==='costs'&&<BusinessCosts destination={activeDestinationId} onChange={()=>{}}/>}
          {consoleView==='results'&&platformOwner&&<BusinessResults destination={activeDestinationId} go={setConsoleView}/>}
          {consoleView==='signals'&&platformOwner&&<MarketSignals destination={activeDestinationId}/>}
          {consoleView==='access'&&platformOwner&&<OperatorAccess destination={activeDestinationId}/>}
          {consoleView==='portfolio'&&<Portfolio key={activeDestinationId} destination={activeDestinationId} uid={currentUid} {...{propertyComplexes,stays,charters,properties}}/>}
          {consoleView==='access'&&<StaffAccess uid={currentUid} admin={isAdmin}/>}
          {consoleView==='customers'&&platformOwner&&<OwnerCustomers initialUid={clientFocus}/>}
          {consoleView==='content'&&<ContentDesk/>}
        </React.Suspense>}
        {viewDenied&&(
          <section role="status" className="rounded-card bg-white border border-line p-4 text-sm text-ink" data-console-denied="">
            <p className="font-medium">
              {deniedKind==='owner'&&t('Раздел доступен только владельцу платформы.','This section is available to the platform owner only.')}
              {deniedKind==='admin'&&t('Раздел доступен только администратору.','This section is available to administrators only.')}
            </p>
            <p className="text-muted mt-1">{t('Другие разделы — в меню.','Other sections are in the menu.')}</p>
          </section>
        )}
        {currentUid && (consoleView==='owner'||consoleView==='provider') && (
          <section className="min-w-0 space-y-3 bg-white rounded-card p-4 mb-4 text-sm">
              {!isAdmin && (launch ? (
                <div className="rounded-card border border-brand/30 bg-brand/5 p-3 [overflow-wrap:anywhere]" data-agreement-context="">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand">{t('Согласование партнёра', 'Approved agreement')}</p>
                  <p className="mt-1 font-semibold text-ink">{launch.account.companyName}{guidance ? ` · ${guidance.title}` : ''}</p>
                  <p className="mt-1 text-muted">{t('Привязанные публикации показаны для этого согласования. Предложения без договора также доступны для проверки.','Linked listings are shown for this agreement. Unlinked listings remain available for review.')}</p>
                </div>
              ) : (
                <div className="rounded-card border border-dashed border-line p-3" data-agreement-none="">
                  <p className="font-semibold text-ink">{t('Здесь только ваши записи', 'Only your own records are shown here')}</p>
                  {ownAgreements.some(a=>a.status==='approved')
                    ? <p className="mt-1 text-muted">{t('Партнёрство подтверждено','Partnership approved')}: {ownAgreements.filter(a=>a.status==='approved').map(a=>a.companyName).join(', ')}</p>
                    : ownAgreements.some(a=>a.status==='pending')
                    ? <p className="mt-1 text-muted">{t('Заявка на проверке. Заказы и выплаты появятся после одобрения.','Your application is in review. Orders and payouts appear once it is approved.')}</p>
                    : <>
                  <p className="mt-1 text-muted">{t('Заказы и выплаты партнёра появятся после одобрения заявки.','Partner orders and payouts appear once your application is approved.')}</p>
                  <a href="?tab=become-partner" className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand underline">{t('Стать партнёром','Become a partner')}</a></>}
                </div>
              ))}
              <div>
                <h3 className="text-card text-ink">
                  {t('Публикация новых предложений', 'Partner Listing Applications')}
                </h3>
                {launch && guidance ? <div className="mt-2 space-y-2 rounded-card bg-mist p-3 [overflow-wrap:anywhere]">
                  <strong>{launch.account.companyName} · {guidance.title}</strong>
                  <ul className="list-disc pl-5">{guidance.prompts.map(prompt=><li key={prompt}>{prompt}</li>)}</ul>
                  <p>{t('Отправьте карточку на проверку. Команда отдельно проверит её привязку к договору.',
                    'Submit the listing for review. Our team checks its agreement separately.')}</p>
                </div> : <p className="text-muted mt-1 leading-relaxed">
                  {t(
                    'Разместите жильё, предложите услугу или организуйте экскурсию. Перед публикацией мы проверим заявку.',
                    'Apply to list your property, island service, or tour experience. Submissions enter the Admin approval queue before public launch.'
                  )}
                </p>}
                {propertyWorkspace && <p className="mt-3 text-sm leading-relaxed text-body" data-property-host="myUNO">
                  {t('Объединяйте жильё в одном комплексе в одно объявление. Для каждой квартиры или виллы, которую можно снять отдельно, добавляйте свой юнит. Гостей принимает myUNO.',
                    'Group homes in the same development in one listing. Add a separate unit for each home you rent individually. myUNO is the host for guests.')}
                </p>}
                {launch?.target==='fleet' && fleetForm}
                <div className="grid sm:grid-cols-3 gap-2 mt-3">
                  {[
                    {key:'property', enabled:!!onCreateComplex, Icon:Building2, label:t('Добавить объект недвижимости', 'Apply to List Property'),
                      open:()=>{setEditingComplex(null);setStudioOpen(true)}},
                    {key:'service', enabled:!!onCreateProvider, Icon:Briefcase, label:t('Добавить сервис / услугу', 'Apply to List Service'), open:openServiceForm},
                    {key:'experience', enabled:!!onCreateOffering, Icon:Sparkles, label:t('Добавить впечатление / тур', 'Apply to List Experience'), open:()=>openSupplierForm(false)},
                    {key:'catalog', enabled:!!onCreateOffering && launch?.target==='catalog', Icon:Briefcase, label:t('Добавить букет','List a bouquet'), open:()=>openSupplierForm(true)},
                  ].filter(action=>action.enabled && (!propertyWorkspace || action.key==='property')).sort((a,b)=>Number(b.key===launch?.target)-Number(a.key===launch?.target))
                    .map(({key,Icon,label,open})=><button key={key} type="button" onClick={open}
                      className={'min-h-11 w-full py-2 px-3 font-semibold rounded-ctl inline-flex items-center justify-center gap-1.5 cursor-pointer '+
                        ((launch?.target??'property')===key?'bg-brand hover:bg-brand-hover text-white':'bg-wash hover:bg-mist text-ink')}>
                      <Icon className="w-3.5 h-3.5 shrink-0"/><span>{label}</span>
                    </button>)}
                  {propertyWorkspace && onCreateComplex && portfolio.length>0 &&
                    <button type="button" className="min-h-11 rounded-ctl bg-wash text-ink font-semibold hover:bg-mist" onClick={()=>jumpTo('host-listings')}>
                      {t('Ваши объявления','Your listings')} · {portfolio.length}
                    </button>}
                </div>
              </div>

            {consoleView==='owner' && !!(workspaceProviders.length || workspaceOfferings.length) &&
              <SupplierPublications key={launch?.account.id ?? 'personal'} uid={currentUid} providers={workspaceProviders} offerings={workspaceOfferings} refresh={onRefresh}/>}
            <SupplierTools className="space-y-3">
              {propertyWorkspace && <>
                <summary className="min-h-11 cursor-pointer py-3 text-brand font-semibold">{t('Другие инструменты поставщика','Other supplier tools')}</summary>
                <div className="flex flex-wrap gap-2">
                  {onCreateProvider && <button type="button" className="min-h-11 rounded-ctl bg-wash px-3" onClick={openServiceForm}>{t('Добавить сервис / услугу', 'Apply to List Service')}</button>}
                  {onCreateOffering && <button type="button" className="min-h-11 rounded-ctl bg-wash px-3" onClick={()=>openSupplierForm(false)}>{t('Добавить впечатление / тур', 'Apply to List Experience')}</button>}
                </div>
              </>}
            {launch?.target!=='fleet' && fleetForm}
            <SupplierAvailability verticals={catalogVerticals} admin={isAdmin} uid={currentUid} destinationId={activeDestinationId} providers={providers} offerings={catalogOfferings} charters={charters}/>
            <SupplierImport admin={isAdmin} uid={currentUid} destinationId={activeDestinationId} providers={providers} offerings={catalogOfferings} verticals={catalogVerticals} serviceCategoryIds={serviceCategoryRows.map(c=>c.id)} serviceCategoriesSource={registries?.serviceCategoriesSource} refresh={onRefresh}/>
            </SupplierTools>
            <SupplierMetrics uid={currentUid} destinationId={activeDestinationId} {...{propertyComplexes,providers,catalogOfferings,charters,bookings,tickets,invoices}}/>
          </section>
        )}
            {(consoleView === 'provider' || consoleView === 'owner') && deliveryBookings.length > 0 && (
              <section className="rounded-card bg-white p-4 space-y-3 mb-4">
                <h3 className="text-card">{t('Бронирования с доставкой', 'Bookings with delivery')}</h3>
                {deliveryBookings.map(b => (
                  <article key={b.id} className="rounded-ctl border p-3 text-sm space-y-1 break-words">
                    <strong>{b.stayTitle} · {b.checkInDate}</strong>
                    <p>{b.clientName} · {enumLabel(b.status, t)} · {b.id}</p>
                    {b.notes && <p className="whitespace-pre-wrap">{b.notes}</p>}
                    {b.status !== 'cancelled' && <DeliveryPointLink point={b.deliveryPoint} />}
                  </article>
                ))}
              </section>
            )}
          <AnimatePresence mode="wait">
        {/* 1. OWNER CONSOLE */}
        {consoleView === 'owner' && (
          <motion.div
            key="owner"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6"
          >
            <nav aria-label={t('Управление объектами','Property management')} className="lg:col-span-3 flex flex-wrap gap-2 text-sm text-brand [&_button]:rounded-full [&_button]:bg-mist [&_button]:px-3 [&_button]:py-3">
              <button type="button" onClick={()=>showBookings(destinationDay(activeDestinationId),'arrival')}>{t('Заезды сегодня','Arrivals today')}</button>
              <button type="button" onClick={()=>jumpTo('host-week')}>{t('Календарь','Calendar')}</button>
              {onCreateComplex&&<button type="button" onClick={()=>jumpTo('host-listings')}>{t('Объявления','Listings')} · {portfolio.length}</button>}
              <button type="button" onClick={()=>jumpTo('host-journal')}>{t('Бронирования','Bookings')}</button>
              <button type="button" onClick={()=>jumpTo('host-messages')}>{t('Вопросы гостей','Guest questions')} · {questions.length}</button>
            </nav>
            <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-5 border border-line rounded-card">
                <span className="text-xs text-muted block">{t('Объекты в управлении', 'Managed stays')}</span>
                <span className="text-2xl font-display font-bold text-ink font-mono tabular-nums mt-1 block">
                  {hostProperties.length}
                </span>
                <p className="text-xs text-muted mt-1 truncate">
                  {hostProperties.length ? `${hostProperties[0].title} · ${hostProperties[0].area}` : t('Опубликуйте объект для управления', 'Publish a residence in Stays to manage')}
                </p>
              </div>
              <div className="bg-white p-5 border border-line rounded-card">
                <span className="text-xs text-muted block">{t('Брони платформы', 'Platform bookings')}</span>
                <span className="text-2xl font-display font-bold text-brand font-mono tabular-nums mt-1 block">
                  {ownerBookings.length}
                </span>
                <p className="text-xs text-muted mt-1 font-mono tabular-nums">
                  {t('Подтверждены, включая завершённые', 'Confirmed, including completed')} · {commitments.count} · {invoiceUsd(commitments.usd)}
                  {commitments.excluded > 0 && <span role="alert"> · {t('Исключено до проверки', 'Excluded for review')} {commitments.excluded}</span>}
                </p>
              </div>
              <div className="bg-white p-5 border border-line rounded-card">
                <span className="text-xs text-muted">{t('Прямые брони за всё время','All direct bookings')}</span>
                <strong className="block text-2xl my-1">{journal.length-ownerBookings.length}</strong>
                <button type="button" className="text-xs underline text-brand" onClick={()=>{showBookings('','arrival');setChannel('direct')}}>{t('Оплата поставщику','Supplier payments')}</button>
              </div>
            </div>
            <div id="host-week" className="lg:col-span-3 min-w-0" key={activeDestinationId}><HostBoard openBooking={id=>{showBookings('','arrival');setBookingFilter(id)}} admin={isAdmin} properties={hostProperties} orders={journal} destination={activeDestinationId} show={showBookings} refresh={onRefresh}/></div>
            <div className="lg:col-span-3 min-w-0"><OccupancyReport key={activeDestinationId} properties={hostProperties.filter((p): p is PropertyComplex => 'dealModes' in p)} bookings={journal} destination={activeDestinationId} ready={synced}/></div>

            {/* Maintenance Work Orders */}
            <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-card text-ink flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-brand" />
                    <span>{t('Заявки на обслуживание', 'Maintenance Work Orders')}</span>
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {t('Для выбранного объекта','For the selected property')}
                  </p>
                </div>

                {ownerStays.length > 0 && (
                  <select
                    value={primaryStay?.id || ''}
                    onChange={(e) => setSelectedStayId(e.target.value)}
                    className="bg-mist text-ink border border-ink/[0.1] rounded-ctl px-2.5 py-1.5 text-xs max-w-[220px]"
                  >
                    {ownerStays.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <form onSubmit={handleAddWorkOrder} className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  placeholder={t('Опишите задачу по обслуживанию...', 'Describe maintenance task...')}
                  value={newWoText}
                  onChange={(e) => setNewWoText(e.target.value)}
                  className="flex-1 min-w-[200px] px-3.5 py-2 border border-ink/[0.1] bg-mist text-ink rounded-ctl text-sm focus:border-brand"
                />
                <select
                  value={newWoPriority}
                  onChange={(e) => setNewWoPriority(e.target.value as WorkOrder['priority'])}
                  className="px-3 py-2 border border-ink/[0.1] bg-mist text-ink rounded-ctl text-xs"
                >
                  <option value="low">{t('Низкий', 'Low')}</option>
                  <option value="medium">{t('Средний', 'Medium')}</option>
                  <option value="high">{t('Высокий', 'High')}</option>
                </select>
                <button
                  type="submit"
                  disabled={submittingWo || !newWoText.trim()}
                  className="px-4 py-2 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white rounded-ctl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{submittingWo ? t('Сохраняем…','Saving…') : t('Добавить задачу','Add task')}</span>
                </button>
              </form>

              <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                {workOrders.length === 0 ? (
                  <p className="text-xs text-muted py-6 text-center border border-dashed border-ink/[0.1] rounded-ctl">
                    {t('Заявок пока нет.','No maintenance requests yet.')}
                  </p>
                ) : (
                  workOrders.map((wo) => (
                    <div
                      key={wo.id}
                      className="p-3.5 border border-line rounded-ctl flex items-center justify-between gap-3 bg-mist"
                    >
                      <div>
                        <span className="font-medium text-sm text-ink block">{wo.task}</span>
                        <span className="text-xs text-muted inline-block first-letter:uppercase">
                          {wo.propertyTitle} · {t('Приоритет','Priority')}: {wo.priority==='low'?t('Низкий','Low'):wo.priority==='medium'?t('Средний','Medium'):t('Высокий','High')}
                        </span>
                      </div>
                      {wo.status === 'completed' ? (
                        <span className="text-confirmed text-xs font-medium inline-flex items-center gap-1 shrink-0">
                          <CheckCircle className="w-3.5 h-3.5" /> {t('Выполнено','Completed')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onCompleteWorkOrder(wo.id)}
                          className="px-3 py-1.5 bg-ink hover:bg-ink text-white font-semibold rounded-ctl text-xs transition-colors shrink-0 cursor-pointer"
                        >
                          {t('Отметить выполненной','Mark as done')}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* OTA Channel Sync */}
            <div className="bg-white border border-line p-6 rounded-card space-y-4">
              <div>
                <h3 className="text-card text-ink">{t('Отметки каналов продаж', 'Channel markers')}</h3>
                <p className="text-xs text-muted mt-0.5">
                  {primaryStay
                    ? primaryStay.title
                    : t('Выберите объект','Select a property')} · {t('Эти отметки не запускают синхронизацию.', 'These markers do not start synchronization.')}
                </p>
              </div>

              <div className="space-y-3 pt-1">
                {[
                  { id: 'airbnb' as const, label: 'Airbnb', active: otaSync.airbnb },
                  { id: 'booking' as const, label: t('Канал Booking.com', 'Booking.com Channel'), active: otaSync.booking },
                  { id: 'expedia' as const, label: t('Expedia Luxury', 'Expedia Luxury'), active: otaSync.expedia },
                ].map((ota) => (
                  <div
                    key={ota.id}
                    className="flex justify-between items-center py-2 border-b border-ink/[0.06] last:border-none"
                  >
                    <span className="text-sm text-ink">{ota.label}</span>
                    <button
                      type="button"
                      disabled={!primaryStay}
                      onClick={() => primaryStay && onToggleOtaSync(primaryStay, ota.id)}
                      aria-label={ota.label} aria-pressed={!!ota.active}
                      className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer disabled:opacity-40 ${
                        ota.active ? 'bg-brand' : 'bg-ink/15'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded-full bg-mist transition-transform ${
                          ota.active ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              {primaryStay && (
                <div className="pt-3 border-t border-line space-y-2 text-xs">
                  <span className="text-muted block font-medium">
                    {t('iCal · заблокированные даты', 'iCal · locked dates')}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const url = `${window.location.origin}/api/ical/${primaryStay.id}.ics`;
                        navigator.clipboard?.writeText(url);
                        setCopiedIcal(true);
                        setTimeout(() => setCopiedIcal(false), 1800);
                      }}
                      className="flex-1 py-1.5 px-2.5 bg-mist hover:bg-sand border border-line rounded-ctl text-brand font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedIcal ? t('Скопировано', 'Copied') : t('Копировать URL', 'Copy iCal URL')}</span>
                    </button>
                    <a
                      href={`/api/ical/${primaryStay.id}.ics`}
                      download={`${primaryStay.id}.ics`}
                      className="py-1.5 px-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl whitespace-nowrap"
                    >
                      .ics
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Property Listings & Seasonal Rate Manager */}
            {onCreateComplex && (
              <div id="host-listings" className="min-w-0 bg-white border border-line p-4 rounded-card space-y-4 lg:col-span-3">
                <div key={activeDestinationId}><PortfolioRates properties={portfolio} refresh={onRefresh}/></div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-card text-ink">
                      {t('Ваши объявления','Your listings')}
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      {t('Откройте редактор объекта, чтобы изменить фото, цены и доступность.', 'Edit a listing to manage photos, rates and availability.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingComplex(null);
                      setStudioOpen(true);
                    }}
                    className="px-4 py-2 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-ctl inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {t('Добавить объект недвижимости','Add property')}
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input type="search" className="rounded-ctl border p-3 min-w-0 flex-1 basis-48" aria-label={t('Поиск объявлений','Search listings')} placeholder={t('Название, район или код','Name, area or code')} value={hostSearch} onChange={e=>setHostSearch(e.target.value)}/>
                  <select className="border rounded-ctl p-2" aria-label={t('Статус объявления','Listing status')} value={hostStatus} onChange={e=>setHostStatus(e.target.value)}>
                    <option value="">{t('Все статусы','All statuses')}</option>
                    {Object.entries(statusNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}
                  </select>
                  <button type="button" className="text-brand px-2" onClick={()=>setTiles(!tiles)}>{tiles?t('Список','List'):t('Плитка','Grid')}</button>
                </div>
                {!visiblePortfolio.length&&<p>{portfolio.length?t('Измените запрос или статус.','Try another search or status.'):t('Здесь появится ваш первый объект.','Your first listing will appear here.')}</p>}
                <div className={tiles?'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs':'grid grid-cols-1 gap-3 text-xs'}>
                  {visiblePortfolio.map((prop) => (
                      <div
                        key={prop.id}
                        className="p-4 bg-mist border border-line rounded-card flex flex-col justify-between gap-3"
                      >
                        <div>
                          {(prop.galleryImages?.[0]||prop.image)&&<img alt="" loading="lazy" src={prop.galleryImages?.[0]||prop.image} className={tiles?'w-full aspect-video object-cover rounded-card mb-3':'float-left mr-3 w-20 h-20 rounded-card object-cover'}/>}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-mist border border-ink/[0.1] text-brand inline-flex items-center gap-1">
                              <Hash className="w-3 h-3" />
                              {getPropertyDisplayCode(prop)}
                            </span>
                            <span
                              className={`text-xs font-medium inline-block first-letter:uppercase px-2 py-0.5 rounded ${
                                prop.approvalStatus === 'approved'
                                  ? 'bg-confirmed/15 text-confirmed'
                                  : prop.approvalStatus === 'pending'
                                    ? 'bg-ochre/15 text-ochre'
                                    : 'bg-danger/15 text-danger'
                              }`}
                            >
                              {statusNames[prop.approvalStatus]??prop.approvalStatus}
                            </span>
                          </div>
                          <span className="font-semibold text-sm text-ink block mt-2">
                            {prop.title}
                          </span>
                          <span className="text-muted block mt-1">
                            {areaLabel(prop.area, t)} · {t('Планировок','Plans')} {prop.unitSummaries.length}
                          </span>
                          <span className="text-muted font-mono tabular-nums block mt-1">
                            {prop.minPricePerNight > 0 && `${formatPrice(prop.minPricePerNight)}/${t('ночь', 'nt')} `}
                            {prop.minPricePerMonth > 0 && `· ${formatPrice(prop.minPricePerMonth)}/${t('мес', 'mo')} `}
                            {prop.minSalePrice > 0 && `· ${formatPrice(prop.minSalePrice)}`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingComplex(prop);
                            setStudioOpen(true);
                          }}
                          className="w-full py-2 bg-wash hover:bg-sand border border-ink/[0.1] text-ink font-medium rounded-ctl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-brand" />
                          <span>{t('Редактировать объект и тарифы', 'Edit Listing & Rates')}</span>
                        </button>
                        {currentUid && prop.ownerId===currentUid && (
                          <button type="button" className="min-h-11 underline" disabled={propertyBusy} onClick={async()=>{
                            if (propertyBusy || (prop.approvalStatus!=='rejected' && !(await askConfirm(t('Снять объявление с публикации? Все бронирования сохранятся.', 'Withdraw property? Existing reservations remain.'))))) return;
                            setPropertyBusy(true);
                            try {
                              await changePropertyPublication(db,prop,currentUid);
                              await onRefresh();
                            } catch {
                              notify(t('Обновите страницу и проверьте статус объекта.', 'Reload and check the property status.'));
                            } finally {setPropertyBusy(false)}
                          }}>{prop.approvalStatus==='rejected'?t('На повторную проверку','Resubmit property'):t('Снять объект','Withdraw property')}</button>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Incoming Property Bookings (with Partner Calendar SLA Confirmation) */}
            <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-3">
              <div>
                <h3 className="text-card text-ink">
                  {t('Входящие заявки и бронирования', 'Incoming Lease & Stay Applications')}
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  {t(
                    'Сверьте даты с внешним календарём и ответьте на запрос. После заселения отметьте заезд.',
                    'Confirm partner-calendar requests within SLA or record check-in.'
                  )}
                </p>
              </div>
              <div id="host-journal" className="flex flex-wrap items-center gap-2 scroll-mt-24 text-sm">
                <select className="border rounded-ctl p-2" aria-label={t('Событие','Event')} value={event} onChange={e=>setEvent(e.target.value as HostEvent)}>
                  <option value="arrival">{t('Заезды','Arrivals')}</option><option value="departure">{t('Выезды','Departures')}</option><option value="night">{t('Ночёвки','Stays')}</option>
                </select>
                <label>{event==='arrival'?t('Дата заезда','Arrival date'):event==='departure'?t('Дата выезда','Departure date'):t('Ночь','Night')} <input className="border rounded p-2" type="date" value={arrival} onChange={e=>setArrival(e.target.value)}/></label>
                <select className="border rounded-ctl p-2 max-w-full" aria-label={t('Объект','Property')} value={propertyId} onChange={e=>{setPropertyId(e.target.value);setUnitFilter(null);setBookingFilter('')}}>
                  <option value="">{t('Все объекты','All properties')}</option>
                  {hostProperties.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                {propertyId&&rentals.some(p=>p.id===propertyId&&p.unitSummaries?.length>0)&&<select className="border rounded-ctl p-2 max-w-full" aria-label={t('Номер или категория','Room or category')} value={unitFilter===null?'':JSON.stringify(unitFilter)} onChange={e=>setUnitFilter(e.target.value?JSON.parse(e.target.value):null)}>
                  <option value="">{t('Все номера и категории','All rooms and categories')}</option>
                  {rentals.find(p=>p.id===propertyId)?.unitSummaries.map(u=><option key={u.unitId} value={JSON.stringify(u.unitId)}>{u.name} · {u.unitCode||u.unitId}</option>)}
                  <option value={JSON.stringify('')}>{t('Без привязки','Unassigned')}</option>
                </select>}
                {bookingFilter&&<button type="button" className="p-2 underline break-all" onClick={()=>setBookingFilter('')}>{t('Бронь','Booking')} {bookingFilter} ×</button>}
                <select className="border rounded-ctl p-2" aria-label={t('Канал','Channel')} value={channel} onChange={e=>setChannel(e.target.value)}>
                  <option value="">{t('Все каналы','All channels')}</option><option value="direct">{t('Напрямую','Direct')}</option><option value="platform">{t('Платформа','Platform')}</option>
                </select>
                <label><input type="checkbox" checked={confirmedOnly} onChange={e=>setConfirmedOnly(e.target.checked)}/> {t('Только подтверждённые','Confirmed only')}</label>
                <button className="p-2 underline" type="button" onClick={()=>showBookings('','arrival')}>{t('Сбросить фильтры бронирований','Clear booking filters')}</button>
              </div>
              {directOpen&&<div id="host-direct" className="scroll-mt-24 min-w-0"><button type="button" className="p-2 underline" onClick={()=>setDirectOpen(false)}>{t('Закрыть прямые заказы','Close direct orders')}</button><DirectDesk role={isAdmin?'admin':'supplier'} account={currentUid}/></div>}
              {arrivals.length === 0 ? (
                <p className="text-xs text-muted py-6 text-center border border-dashed border-ink/[0.1] rounded-ctl">
                  {t('Нет бронирований для выбранных условий.', 'No stay bookings recorded for your properties yet.')}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {arrivals.map((bk) => {
                    const actions=visitActions(bk,hostToday);
                    const unit=rentals.find(p=>p.id===bk.stayId)?.unitSummaries?.find(u=>u.unitId===bk.unitId);
                    const offlineStay = ['manager_invoice','bank_wire','card','apple_pay'].includes(bk.paymentMethod);
                    const canManageBooking = isAdmin || bk.stayOwnerId === currentUid;
                    const direct = bk as BookingRecord & {directStatus?:string;directDispute?:boolean};
                    const state = new Map([
                      ['requested',t('Ожидает принятия','Awaiting acceptance')],
                      ['accepted',t('Принят, ожидает расчёта','Accepted, payment pending')],
                      ['received',t('Поставщик подтвердил оплату','Supplier confirmed payment')],
                      ['completed',t('Исполнено','Completed')],
                      ['approved',t('Подтверждено гостем','Accepted by guest')],
                      ['cancelled',t('Отменено','Cancelled')],
                      ['refunded',t('Возврат зарегистрирован','Refund recorded')],
                      ['pending',t('Ожидает подтверждения','Pending confirmation')],
                      ['escrow',t('Оплачено','Paid')],
                      ['active',t('Активно','Active')],
                    ]);
                    return (
                      <div
                        key={bk.id}
                        data-record={bk.id}
                        className="p-4 border border-line rounded-ctl bg-mist flex flex-col justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-ink">
                              {bk.stayTitle}
                            </span>
                            <span
                              className={`inline-block first-letter:uppercase font-medium px-2 py-0.5 rounded text-xs ${
                                bk.status === 'active' || bk.status === 'completed'
                                  ? 'bg-confirmed/15 text-confirmed'
                                  : bk.status === 'cancelled'
                                    ? 'bg-danger/15 text-danger'
                                    : bk.status === 'pending'
                                      ? 'bg-ochre/15 text-ochre'
                                      : 'bg-brand/15 text-brand'
                              }`}
                            >
                              {bk.directOrderId&&direct.directDispute?t('Спор','Disputed'):state.get((bk.directOrderId&&direct.directStatus)||bk.status)??bk.status}
                            </span>
                          </div>
                          <span className="text-muted block">
                            {bk.directOrderId?t('Прямой заказ','Direct order'):t('Платформа','Platform')} · <span className="break-all">{bk.id}</span>
                            {bk.unitId&&<span className="block break-all">{t('Номер или категория','Room or category')} · {unit?.name} {unit?.unitCode||bk.unitId}</span>}
                            {!!bk.guestsCount&&<span className="block">{t('Гостей','Guests')} · {bk.guestsCount}</span>}
                            {bk.clientName&&<span className="block">{t('Гость','Guest')} · {bk.clientName} {bk.clientEmail}</span>}
                          </span>
                          <span className="text-muted font-mono tabular-nums block">
                            {t('Заезд', 'Check-in')} {bk.checkInDate} → {stayRange(bk.checkInDate,bk.durationMonths,bk.durationUnit??'months')?.end||'—'} {bk.departedAt?t('Выезд отмечен','Checked out'):bk.arrivedAt?t('Гость заехал','Checked in'):''} · {bk.durationMonths}{' '}
                            {bk.durationUnit === 'days' ? t('ноч.', 'nights') : t('мес.', 'mo')} ·{' '}
                            <strong className="text-ink">{Number.isFinite(bk.totalAmount)?invoiceUsd(bk.totalAmount):t('Сумма не указана','Amount unavailable')}</strong>
                            {bk.rentalTerms && <span className="block break-words">{savedCancellation(bk.rentalTerms, lang === 'ru')}</span>}
                            {typeof bk.rentalTerms?.quotedThb==='number'&&<span className="block">{t('Стоимость до промокода','Quoted before promo code')} · {formatThb(bk.rentalTerms.quotedThb)}</span>}
                          </span>
                          {bk.calendarOwnership === 'partner_external' && bk.status === 'pending' && !bk.calendarDecision && (
                            <span className="inline-flex items-center gap-1 text-xs text-ochre mt-0.5 font-medium">
                              <Clock className="w-3 h-3" />
                              {t('Проверьте свободные даты во внешнем календаре. Срок ответа', 'SLA Escalation Active · Confirm partner calendar within window')}
                              {bk.partnerConfirmationSlaHours ? ` (${bk.partnerConfirmationSlaHours} ${t('ч', 'h SLA')})` : ''}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-ink/[0.06]">
                          {bk.directOrderId&&<button type="button" className="p-3 bg-brand text-white rounded-ctl" onClick={()=>{setDirectOpen(true);requestAnimationFrame(()=>document.getElementById('host-direct')?.scrollIntoView())}}>{t('Управлять прямыми заказами','Manage direct orders')}</button>}
                          {bk.status === 'pending' && bk.calendarDecision && (
                            <span className="text-xs">{bk.calendarDecision === 'available'
                              ? t('Даты доступны. Оплата проверяется отдельно.', 'Dates available. Payment is verified separately.')
                              : t('Даты недоступны. Требуется решение оператора.', 'Dates unavailable. Operator action required.')}</span>
                          )}
                          {bk.calendarOwnership === 'partner_external' && !bk.directOrderId && !bk.calendarDecision && bk.status === 'pending' && onConfirmPartnerBooking && canManageBooking && (
                            <>
                              <button
                                type="button"
                                disabled={busyBookingId === bk.id}
                                onClick={async () => {
                                  setBusyBookingId(bk.id);
                                  try {
                                    await onConfirmPartnerBooking({
                                      bookingId: bk.id,
                                      decision: 'available',
                                    });
                                  } catch {
                                    notify(t('Не удалось сохранить решение. Обновите календарь.', 'Decision not saved. Refresh the calendar.'));
                                  } finally {
                                    setBusyBookingId(null);
                                  }
                                }}
                                className="px-3 py-1.5 bg-confirmed hover:bg-confirmed disabled:opacity-50 text-white font-semibold rounded-ctl cursor-pointer transition-colors"
                              >
                                {busyBookingId === bk.id
                                  ? t('Сохранение...', 'Saving...')
                                  : t('Подтвердить даты', 'Confirm Availability')}
                              </button>
                              <button
                                type="button"
                                disabled={busyBookingId === bk.id}
                                onClick={async () => {
                                  setBusyBookingId(bk.id);
                                  try {
                                    await onConfirmPartnerBooking({
                                      bookingId: bk.id,
                                      decision: 'unavailable',
                                    });
                                  } catch {
                                    notify(t('Не удалось сохранить решение. Обновите календарь.', 'Decision not saved. Refresh the calendar.'));
                                  } finally {
                                    setBusyBookingId(null);
                                  }
                                }}
                                className="px-3 py-1.5 bg-ink/[0.08] hover:bg-danger/25 text-ink font-medium rounded-ctl cursor-pointer transition-colors"
                              >
                                {t('Даты недоступны', 'Dates unavailable')}
                              </button>
                            </>
                          )}

                          {offlineStay && bk.userId!==currentUid && actions.visit &&
                            (bk.stayOwnerId===currentUid || (isAdmin && rentals.some(p=>p.id===bk.stayId&&p.managedByTeam))) && (
                            <button type="button" disabled={!!busyBookingId} className="border rounded p-3" onClick={async()=>{
                              if(!(await askConfirm(t('Отметить визит? Даты бронирования и сумма оплаты останутся прежними.','Record visit? Payment and reserved dates stay unchanged.'))))return;
                              setBusyBookingId(bk.id);
                              try{
                                const r=await fetch('/api/ledger/stay-visit',{method:'POST',headers:{...await offlineHeaders(),'Content-Type':'application/json'},body:JSON.stringify({bookingId:bk.id,action:bk.arrivedAt?'departure':'arrival'})});
                                if(!r.ok)throw Error();
                                await onRefresh();
                              }catch{notify(t('Проверьте даты, оплату и права хоста','Check dates, payment and host permissions'))}
                              finally{setBusyBookingId(null)}
                            }}>{bk.arrivedAt?t('Отметить выезд','Record departure'):t('Отметить заезд','Record arrival')}</button>
                          )}
                          {offlineStay && actions.complete && bk.userId!==currentUid && bk.stayOwnerId===currentUid && (
                            <button type="button" disabled={!!busyBookingId} className="p-2 rounded bg-brand text-white"
                              onClick={async()=>{
                                if(!(await askConfirm(t('Подтверждаете, что услуга оказана полностью?', 'Confirm that the stay is complete?')))) return;
                                setBusyBookingId(bk.id);
                                try {
                                  const r=await fetch('/api/ledger/complete-stay',{method:'POST',headers:{...await offlineHeaders(),'Content-Type':'application/json'},body:JSON.stringify({bookingId:bk.id})});
                                  if(!r.ok) throw Error();
                                  await onRefresh();
                                  notify(t('Исполнение зарегистрировано','Completion recorded'),'success');
                                } catch {notify(t('Не удалось подтвердить исполнение','Unable to confirm completion'))}
                                finally {setBusyBookingId(null)}
                              }}>{t('Подтвердить исполнение','Mark complete')}</button>
                          )}
                          {!bk.directOrderId && !offlineStay && bk.status === 'escrow' && canManageBooking && (
                            <button
                              type="button"
                              onClick={async () => {if((await askConfirm(t('Перечислить средства поставщику?', 'Release the payout to the supplier?'))))onReleaseBookingEscrow(bk)}}
                              className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer transition-colors"
                            >
                              {t('Перечислить средства', 'Release payout')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Direct Partner Inquiries Routed to This Owner */}
            {currentUid && (
              <div id="host-messages" className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-3">
                {!questions.length&&<p>{t('Вопросов пока нет.','No questions yet.')}</p>}
                <div>
                  <h3 className="text-card text-ink flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-brand" />
                    <span>{t('Вопросы клиентов по вашим объектам', 'Direct Guest Questions for Your Listings')}</span>
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {t(
                      'Гости увидят ваши ответы в личном кабинете.',
                      'Respond directly to guests in their My Abroad Hub thread.'
                    )}
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {questions
                    .map((enq) => {
                      const thread =
                        Array.isArray(enq.messages) && enq.messages.length > 0
                          ? enq.messages
                          : [
                              {
                                senderRole: 'client' as const,
                                senderName: enq.clientName,
                                text: enq.message,
                                sentAtText: enq.createdAtText || '',
                              },
                              ...(enq.adminReply
                                ? [
                                    {
                                      senderRole: 'partner' as const,
                                      senderName: 'Partner',
                                      text: enq.adminReply,
                                      sentAtText: enq.createdAtText || '',
                                    },
                                  ]
                                : []),
                            ];
                      return (
                        <div
                          key={enq.id}
                          className="min-w-0 [overflow-wrap:anywhere] p-4 border border-line rounded-card bg-mist space-y-2.5"
                        >
                          {replyErrorId === enq.id && (
                            <p role="alert" className="text-danger">{t('Не удалось сохранить. Проверьте соединение и статус обращения.', 'Could not save. Check your connection and the case status.')}</p>
                          )}
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <span className="font-semibold text-sm text-ink block">
                                {enq.subjectTitle}
                              </span>
                              <span className="text-muted">
                                {enq.clientName} · {enq.clientEmail}
                              </span>
                            </div>
                            <span className="inline-block first-letter:uppercase px-2 py-0.5 rounded bg-brand/15 text-brand font-medium">
                              {enumLabel(enq.status, t)}
                            </span>
                          </div>
                          <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            {thread.map((m, i) => (
                              <div
                                key={`${enq.id}_o_${i}`}
                                className={`p-2 rounded-ctl border ${
                                  m.senderRole === 'client'
                                    ? 'bg-mist border-line text-body'
                                    : 'bg-confirmed/10 border-confirmed/25 text-confirmed'
                                }`}
                              >
                                <span className="text-xs uppercase font-semibold block">
                                  {m.senderName}
                                </span>
                                <p>{m.text}<LocalTranslation text={m.text}/></p>
                                <MessageAttachments items={m.attachments} />
                              </div>
                            ))}
                          </div>
                          <TableDecision item={enq} reply={onAppendEnquiryMessage}/>
                          {enq.status !== 'closed' && (onAppendEnquiryMessage || onReplyEnquiry) && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              <input
                                type="text"
                                maxLength={1000}
                                disabled={replyingEnqId === enq.id}
                                value={replyDraftByEnq[enq.id] || ''}
                                onChange={(e) =>
                                  setReplyDraftByEnq({ ...replyDraftByEnq, [enq.id]: e.target.value })
                                }
                                placeholder={t('Ваш ответ гостю...', 'Reply to guest...')}
                                className="min-w-0 basis-48 grow px-2.5 py-1.5 bg-mist border border-ink/[0.1] rounded text-ink"
                              />
                              {onAppendEnquiryMessage && (
                                <AttachToCaseButton
                                  enquiryId={enq.id}
                                  onSend={(text, attachments) =>
                                    onAppendEnquiryMessage({ enquiryId: enq.id, text, attachments, nextStatus: 'replied' })
                                  }
                                />
                              )}
                              <button
                                type="button"
                                disabled={replyingEnqId !== null || !(replyDraftByEnq[enq.id] || '').trim()}
                                onClick={async () => {
                                  const txt = (replyDraftByEnq[enq.id] || '').trim();
                                  if (!txt) return;
                                  setReplyingEnqId(enq.id);
                                  setReplyErrorId(null);
                                  try {
                                    if (onAppendEnquiryMessage) {
                                      await onAppendEnquiryMessage({ enquiryId: enq.id, text: txt, nextStatus: 'replied' });
                                    } else if (onReplyEnquiry) {
                                      await onReplyEnquiry({ enquiryId: enq.id, status: 'replied', adminReply: txt });
                                    }
                                    setReplyDraftByEnq(prev => ({ ...prev, [enq.id]: '' }));
                                  } catch {
                                    setReplyErrorId(enq.id);
                                  } finally {
                                    setReplyingEnqId(null);
                                  }
                                }}
                                className="px-3 py-1.5 bg-brand text-white font-semibold rounded cursor-pointer disabled:opacity-50"
                              >
                                {t('Ответить', 'Send')}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* 2. PROVIDER CONSOLE */}
        {consoleView === 'provider' && (
          <motion.div
            key="provider"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6"
          >
            {currentUid && <SupplierPublications key={launch?.account.id ?? 'personal'} uid={currentUid} providers={workspaceProviders} offerings={workspaceOfferings} refresh={onRefresh} />}
            <div className="lg:col-span-3 min-w-0"><DirectDesk role="supplier" account={currentUid} /></div>
            <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-2">
              <div>
                <h3 className="text-card text-ink">
                  {t('Заказы на услуги и расчёты', 'Service Orders & Payout Tickets')}
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  {t(
                    'Примите оплаченный заказ. Когда закончите работу, отметьте заказ как выполненный. Выплату подтвердит клиент или администратор.',
                    'Accept a paid order and mark it delivered. The customer or administrator confirms the payout.'
                  )}
                </p>
              </div>

              <div className="space-y-3">
                {providerTickets.length === 0 ? (
                  <p className="text-xs text-muted py-8 text-center border border-dashed border-ink/[0.1] rounded-ctl">
                    {t('У вас пока нет активных заказов.', 'No active service orders linked to your account yet.')}
                  </p>
                ) : (
                  providerTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      data-record={ticket.id}
                      className="p-4 border border-line rounded-ctl flex flex-col sm:flex-row justify-between sm:items-center gap-3 bg-mist"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-ink text-sm">{ticket.providerName}</span>
                          <span className="text-muted">·</span>
                          <span className="inline-block first-letter:uppercase text-brand">{enumLabel(ticket.category, t)}</span>
                        </div>
                        <p className="text-xs text-muted font-mono tabular-nums">
                          {t('Клиент', 'Client')}: {ticket.clientName} · {t('Дата', 'Scheduled')} {ticket.dateScheduled} ·{' '}
                          <strong className="text-ink">{formatPrice(ticket.price)}</strong> ({currency})
                        </p>
                        {ticket.notes && <p className="text-xs whitespace-pre-wrap break-words">{ticket.notes}</p>}
                        {ticket.status !== 'cancelled' && <DeliveryPointLink point={ticket.deliveryPoint} />}
                      </div>

                      <ServiceFulfillment
                        ticket={ticket}
                        invoice={invoices.find(i => i.referenceId === ticket.id && i.billingType === 'service')}
                        currentUid={currentUid}
                        isAdmin={isAdmin}
                        t={t}
                        onCompleteTicket={onCompleteTicket}
                        onRefresh={onRefresh}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white border border-line p-6 rounded-card space-y-5 text-xs">
              <div className="space-y-3 pt-3 border-t border-line">
                <h4 className="text-subhead text-ink">
                  {t('Заказы услуг без прямых расчётов', 'Service tickets excluding direct orders')}
                </h4>
                <div className="flex justify-between border-b border-ink/[0.06] pb-2.5">
                  <span className="text-muted">{t('Всего заказов', 'Orders logged')}</span>
                  <span className="text-ink font-mono font-semibold tabular-nums">
                    {providerTickets.length}
                  </span>
                </div>
                <div className="flex justify-between border-b border-ink/[0.06] pb-2.5">
                  <span className="text-muted">{t('Выполнено', 'Completed')}</span>
                  <span className="text-confirmed font-mono font-semibold tabular-nums">
                    {providerTickets.filter((ticket) => ticket.status === 'completed').length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">{t('Комиссия', 'Platform fee')}</span>
                  <span className="text-ink font-mono tabular-nums">{t('См. условия заказа', 'See order terms')}</span>
                </div>
              </div>
            </div>

            {currentUid && enquiries.filter((e) => e.targetOwnerId === currentUid).length > 0 && (
              <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-3">
                <div>
                  <h3 className="text-card text-ink">
                    {t('Вопросы об услугах и турах', 'Guest Questions on Your Services & Experiences')}
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {t(
                      'Переписка с клиентом сохранится в карточке заказа.',
                      'Reply directly to guests — all messages stay synced in the client enquiry thread.'
                    )}
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {enquiries
                    .filter((e) => e.targetOwnerId === currentUid)
                    .map((enq) => {
                      const thread =
                        Array.isArray(enq.messages) && enq.messages.length > 0
                          ? enq.messages
                          : [
                              {
                                senderRole: 'client' as const,
                                senderName: enq.clientName,
                                text: enq.message,
                                sentAtText: enq.createdAtText || '',
                              },
                              ...(enq.adminReply
                                ? [
                                    {
                                      senderRole: 'partner' as const,
                                      senderName: 'Partner',
                                      text: enq.adminReply,
                                      sentAtText: enq.createdAtText || '',
                                    },
                                  ]
                                : []),
                            ];
                      return (
                        <div
                          key={enq.id}
                          className="min-w-0 [overflow-wrap:anywhere] p-4 border border-line rounded-card bg-mist space-y-2.5"
                        >
                          {replyErrorId === enq.id && (
                            <p role="alert" className="text-danger">{t('Не удалось сохранить. Проверьте соединение и статус обращения.', 'Could not save. Check your connection and the case status.')}</p>
                          )}
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <span className="font-semibold text-sm text-ink block">
                                {enq.subjectTitle}
                              </span>
                              <span className="text-muted">
                                {enq.clientName} · {enq.clientEmail}
                              </span>
                            </div>
                            <span className="inline-block first-letter:uppercase text-brand font-medium">
                              {enumLabel(enq.status, t)}
                            </span>
                          </div>
                          <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            {thread.map((m, i) => (
                              <div
                                key={`${enq.id}_p_${i}`}
                                className={`p-2 rounded-ctl border ${
                                  m.senderRole === 'client'
                                    ? 'bg-mist border-line text-body'
                                    : 'bg-confirmed/10 border-confirmed/25 text-confirmed'
                                }`}
                              >
                                <span className="text-xs uppercase font-semibold block">
                                  {m.senderName}
                                </span>
                                <p>{m.text}<LocalTranslation text={m.text}/></p>
                                <MessageAttachments items={m.attachments} />
                              </div>
                            ))}
                          </div>
                          <ExperienceTerms row={enq} role="supplier"/>
                          <TableDecision item={enq} reply={onAppendEnquiryMessage}/>
                          {enq.status !== 'closed' && (onAppendEnquiryMessage || onReplyEnquiry) && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              <input
                                type="text"
                                maxLength={1000}
                                disabled={replyingEnqId === enq.id}
                                value={replyDraftByEnq[enq.id] || ''}
                                onChange={(e) =>
                                  setReplyDraftByEnq({ ...replyDraftByEnq, [enq.id]: e.target.value })
                                }
                                placeholder={t('Ваш ответ клиенту...', 'Reply to guest...')}
                                className="min-w-0 basis-48 grow px-2.5 py-1.5 bg-mist border border-ink/[0.1] rounded text-ink"
                              />
                              {onAppendEnquiryMessage && (
                                <AttachToCaseButton
                                  enquiryId={enq.id}
                                  onSend={(text, attachments) =>
                                    onAppendEnquiryMessage({ enquiryId: enq.id, text, attachments, nextStatus: 'replied' })
                                  }
                                />
                              )}
                              <button
                                type="button"
                                disabled={replyingEnqId !== null || !(replyDraftByEnq[enq.id] || '').trim()}
                                onClick={async () => {
                                  const txt = (replyDraftByEnq[enq.id] || '').trim();
                                  if (!txt) return;
                                  setReplyingEnqId(enq.id);
                                  setReplyErrorId(null);
                                  try {
                                    if (onAppendEnquiryMessage) {
                                      await onAppendEnquiryMessage({
                                        enquiryId: enq.id,
                                        text: txt,
                                        nextStatus: 'replied',
                                      });
                                    } else if (onReplyEnquiry) {
                                      await onReplyEnquiry({
                                        enquiryId: enq.id,
                                        status: 'replied',
                                        adminReply: txt,
                                      });
                                    }
                                    setReplyDraftByEnq(prev => ({ ...prev, [enq.id]: '' }));
                                  } catch {
                                    setReplyErrorId(enq.id);
                                  } finally {
                                    setReplyingEnqId(null);
                                  }
                                }}
                                className="px-3 py-1.5 bg-brand text-white font-semibold rounded cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                {t('Ответить', 'Send')}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* 3. ADMIN CONSOLE */}
        {consoleView === 'developers' && isAdmin && currentUid && (
          <AdminDevelopersDeals
            propertyComplexes={propertyComplexes}
            activeDestinationId={activeDestinationId}
            currentUid={currentUid}
            focusInquiry={target?.desk==='developers'?target.id:undefined}
          />
        )}

        {consoleView === 'listings' && isAdmin && (
          <ListingDesk key={activeDestinationId} destination={activeDestinationId} projects={propertyComplexes} uid={currentUid??''} build={buildListings} refresh={onRefresh} notify={notify} supplier={supplierName}
            editHome={id=>{const home=propertyComplexes.find(p=>p.id===id);if(home){setEditingComplex(home);setStudioOpen(true)}}}
            calendar={row=>row.groups.includes('rent')?openPart('owner','#host-week'):openPart('provider','.availability-panel')}
            add={addOptions}/>
        )}
        {consoleView === 'admin' && (
          <motion.div
            key="admin"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-6"
          >
            {!isAdmin ? (
              <div className="bg-white border border-ochre/30 p-6 rounded-card flex items-start gap-3 text-xs text-ochre-50">
                <ShieldAlert className="w-5 h-5 text-brand shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-semibold text-sm text-ink block">
                    {t('Раздел доступен только администратору.','This section is available to administrators only.')}
                  </span>
                  <p className="text-muted">
                    {t('Ваши объявления на проверке видны в разделах «Мои объекты» и «Мои услуги».','Your listings under review are in My properties and My services.')}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {isAdmin&&currentUid&&<div className="contents" key={activeDestinationId}><SupplyAudit partnerAccounts={partnerAccounts} openPartners={()=>setConsoleView('partners')} destinationId={activeDestinationId} {...{providers,catalogOfferings,catalogVerticals,propertyComplexes,charters}}/></div>}
                {currentUid && <SupplierPublications admin uid={currentUid} providers={workspaceProviders} offerings={workspaceOfferings} refresh={onRefresh} />}
                <button type="button" className="lg:col-span-3 rounded-ctl bg-brand text-white min-h-12 font-semibold" onClick={()=>{setConsoleView('owner');requestAnimationFrame(()=>jumpTo('host-week'))}}>
                  {t('Календарь объектов · занятость и тарифы','Property calendar · occupancy and rates')} →
                </button>
                {/* ADMIN DIRECT PUBLIC SETUP CENTER */}
                <div className="lg:col-span-3 bg-white border border-brand/25 p-6 rounded-card space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-card text-ink mt-0.5">
                        {t('Опубликовать предложение','Publish a listing')} · {destinationName}
                      </h3>
                      <p className="text-xs text-muted mt-0.5">
                        {t('Объявления администратора сразу видны гостям. Заявки приходят на','Listings from administrators go live at once. Enquiries go to')} {ADMIN_CONTACT_EMAIL} · WhatsApp {ADMIN_WHATSAPP_DISPLAY}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    {onCreateComplex && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingComplex(null);
                          setStudioOpen(true);
                        }}
                        className="p-4 bg-mist hover:bg-sand border border-ink/[0.1] hover:border-brand/50 rounded-ctl text-left flex items-start gap-3 transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-ctl bg-brand/15 text-brand flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-semibold text-sm text-ink block">
                            {t('Жильё','Property')}
                          </span>
                          <span className="text-muted block mt-0.5">
                            {t('Аренда и продажа, код объекта и тарифы','Rentals and sales, property ID and rates')}
                          </span>
                        </div>
                      </button>
                    )}
                    {onCreateProvider && (
                      <button
                        type="button"
                        onClick={() => {
                          setServiceFormMsg(null);
                          setServiceError('');
                          setServiceModalOpen(true);
                        }}
                        className="p-4 bg-mist hover:bg-sand border border-ink/[0.1] hover:border-brand/50 rounded-ctl text-left flex items-start gap-3 transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-ctl bg-confirmed/15 text-confirmed flex items-center justify-center shrink-0">
                          <Briefcase className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-semibold text-sm text-ink block">
                            {t('Услуга','Service')}
                          </span>
                          <span className="text-muted block mt-0.5">
                            {t('Fast Track, трансферы, визы, юристы, уборка','Fast Track, transfers, visas, legal, cleaning')}
                          </span>
                        </div>
                      </button>
                    )}
                    {onCreateOffering && (
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogService(false);
                          setExpFormMsg(null);
                          setExpError('');
                          setExpModalOpen(true);
                        }}
                        className="p-4 bg-mist hover:bg-sand border border-ink/[0.1] hover:border-brand/50 rounded-ctl text-left flex items-start gap-3 transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-ctl bg-info/15 text-info flex items-center justify-center shrink-0">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-semibold text-sm text-ink block">
                            {t('Впечатление','Experience')}
                          </span>
                          <span className="text-muted block mt-0.5">
                            {t('Яхты, морские туры, шеф-повара, гольф, шоу','Yachts, sea tours, chefs, golf and shows')}
                          </span>
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-2">
                  <div>
                    <h3 className="text-card text-ink">
                      {t('Прочие заявки на публикацию', 'Other listing applications')} ({pendingOther})
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      {t('Проверьте заявки владельцев и партнёров до публикации.','Check submissions from owners and partners before they go live.')}
                    </p>
                  </div>

                  {pendingOther === 0 ? (
                    <div className="p-8 border border-dashed border-line rounded-ctl text-center text-muted text-xs">
                      {t('Нет других заявок на проверку.', 'No other applications awaiting review.')}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pendingStays.map((s) => (
                        <div
                          key={s.id}
                          className="p-4 border border-line rounded-ctl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-mist"
                        >
                          <div>
                            <span className="font-medium text-sm text-ink block">{s.title}</span>
                            <span className="text-xs text-muted">
                              Residence ({s.type}) · {s.area} · ${s.pricePerMonth}/mo
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={moderationBusy}
                              onClick={() => void reviewListing('stays', s, 'approved')}
                              className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl text-xs cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={moderationBusy}
                              onClick={() => void reviewListing('stays', s, 'rejected')}
                              className="px-3 py-1.5 border border-danger/40 text-danger hover:bg-danger/10 rounded-ctl text-xs cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}



                      {pendingProperties.map((prop) => (
                        <div
                          key={prop.id}
                          className="p-4 border border-line rounded-ctl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-mist"
                        >
                          <div>
                            <span className="font-medium text-sm text-ink block">{prop.title}</span>
                            <span className="text-xs text-muted">
                              Investment Asset · {prop.area} · ${prop.purchasePrice.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={moderationBusy}
                              onClick={() => void reviewListing('investmentProperties', prop, 'approved')}
                              className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl text-xs cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={moderationBusy}
                              onClick={() => void reviewListing('investmentProperties', prop, 'rejected')}
                              className="px-3 py-1.5 border border-danger/40 text-danger hover:bg-danger/10 rounded-ctl text-xs cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}

                      {pendingCharters.map((ch) => (
                        <div
                          key={ch.id}
                          className="p-4 border border-line rounded-ctl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-mist"
                        >
                          <div>
                            <span className="font-medium text-sm text-ink block">{ch.title}</span>
                            <span className="text-xs text-muted inline-block first-letter:uppercase">
                              {ch.category === 'yacht' ? 'Private Yacht' : 'Luxury Vehicle'} · {ch.area} · ${ch.pricePerDay.toLocaleString()}/day
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={moderationBusy}
                              onClick={() => void reviewListing('charters', ch, 'approved')}
                              className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl text-xs cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={moderationBusy}
                              onClick={() => void reviewListing('charters', ch, 'rejected')}
                              className="px-3 py-1.5 border border-danger/40 text-danger hover:bg-danger/10 rounded-ctl text-xs cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}

                      {pendingComplexes.map((prop) => (
                        <div
                          key={prop.id}
                          className="p-4 border border-line rounded-ctl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-mist"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-mist border border-ink/[0.1] text-brand">
                                ID: {getPropertyDisplayCode(prop)}
                              </span>
                              <span className="font-medium text-sm text-ink">
                                {prop.title}
                              </span>
                            </div>
                            <span className="text-xs text-muted inline-block first-letter:uppercase block mt-1">
                              {t('Заявка партнёра', 'Partner application')} ({enumLabel(prop.propertyClass, t)}) · {prop.area} · {prop.dealModes.map(m => enumLabel(m, t)).join(', ')}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={moderationBusy}
                              onClick={() => void reviewListing('properties', prop, 'approved')}
                              className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl text-xs cursor-pointer"
                            >
                              Approve &amp; Publish
                            </button>
                            <button
                              type="button"
                              disabled={moderationBusy}
                              onClick={() => void reviewListing('properties', prop, 'rejected')}
                              className="px-3 py-1.5 border border-danger/40 text-danger hover:bg-danger/10 rounded-ctl text-xs cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}


                    </div>
                  )}
                </div>

                {/* Catalog Summary KPI */}
                <div className="bg-white border border-line p-6 rounded-card space-y-4 text-xs">
                  <h3 className="text-card text-ink">
                    {t('Каталог и заявки', 'Inventory and inquiries')}
                  </h3>
                  <div className="space-y-3">
                    <div className="flex justify-between border-b border-ink/[0.06] pb-2.5">
                      <span>{t('Одобренные проекты', 'Approved projects')}</span>
                      <span>{propertyComplexes.filter(p => p.approvalStatus === 'approved').length}</span>
                    </div>
                    <div className="flex justify-between border-b border-ink/[0.06] pb-2.5">
                      <span className="text-muted">{t('Отдельные объекты аренды', 'Standalone stays')}</span>
                      <span className="text-ink font-mono font-semibold tabular-nums">
                        {stays.filter((s) => s.approvalStatus === 'approved').length}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-ink/[0.06] pb-2.5">
                      <span className="text-muted">{t('Одобренные яхты и авто', 'Approved yachts & cars')}</span>
                      <span className="text-ink font-mono font-semibold tabular-nums">
                        {charters.filter((c) => c.approvalStatus === 'approved').length}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-ink/[0.06] pb-2.5">
                      <span className="text-muted">{t('Одобренные услуги', 'Approved services')}</span>
                      <span className="text-ink font-mono font-semibold tabular-nums">
                        {providers.filter((p) => p.approvalStatus === 'approved').length}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-ink/[0.06] pb-2.5">
                      <span className="text-muted">{t('Инвестиционные объекты', 'Investment assets')}</span>
                      <span className="text-ink font-mono font-semibold tabular-nums">
                        {properties.filter((p) => p.approvalStatus === 'approved').length}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">{t('Открытые заявки на покупку', 'Open purchase inquiries')}</span>
                      <span className="text-brand font-mono font-semibold tabular-nums">
                        {inquiries.filter((i) => i.status !== 'closed').length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Incoming Investment Inquiries Queue */}
                <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-3">
                  <div>
                    <h3 className="text-card text-ink flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-brand" />
                      <span>{t('Запросы на инвестиционное бронирование', 'Investment Reservation Inquiries')}</span>
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      {t('Проверьте выбранный объект, бюджет и комментарии покупателя.', 'Review the property, budget and buyer’s notes.')}
                    </p>
                  </div>

                  {inquiries.length === 0 ? (
                    <p className="text-xs text-muted py-6 text-center border border-dashed border-ink/[0.1] rounded-ctl">
                      {t('Заявок на покупку пока нет.', 'No purchase inquiries yet.')}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {inquiries.map((inq) => (
                        <div
                          key={inq.id}
                          data-record={inq.id}
                          className="p-4 border border-line rounded-ctl bg-mist space-y-2.5 text-xs"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <span className="font-semibold text-sm text-ink block">
                                {inq.propertyTitle}
                              </span>
                              <span className="text-muted">
                                {inq.clientName} · {inq.clientEmail}
                              </span>
                            </div>
                            <span className="inline-block first-letter:uppercase px-2 py-0.5 rounded bg-brand/15 text-brand font-medium">
                              {enumLabel(inq.status, t)}
                            </span>
                          </div>
                          <div className="font-mono text-body tabular-nums">
                            {t('Бюджет', 'Budget')} {formatPrice(inq.customBudget)}
                          </div>
                          {purchaseNotes(inq.notes) && <p className="text-muted italic">{purchaseNotes(inq.notes)}</p>}
                          {/* A request with a deal is worked in one place: the deal. Its status follows. */}
                          {inq.id.startsWith('pinq_') ? (
                            <button type="button" onClick={() => openDeal(inq.id)} className="min-h-11 text-left font-semibold text-brand underline cursor-pointer">
                              {t('Открыть сделку', 'Open the deal')}
                            </button>
                          ) : <div className="flex flex-wrap gap-2 pt-1">
                            {inq.status === 'new' && (
                              <button
                                type="button"
                                onClick={() => onUpdateInquiryStatus(inq.id, 'in_review')}
                                className="px-3 py-1 bg-wash hover:bg-sand text-ink rounded text-xs cursor-pointer"
                              >
                                {t('Взять в работу','Start review')}
                              </button>
                            )}
                            {inq.status !== 'reserved' && inq.status !== 'closed' && (
                              <button
                                type="button"
                                onClick={() => onUpdateInquiryStatus(inq.id, 'reserved', inq.propertyId)}
                                className="px-3 py-1 bg-brand hover:bg-brand-hover text-white font-semibold rounded text-xs cursor-pointer"
                              >
                                {t('Зарезервировать','Reserve home')}
                              </button>
                            )}
                            {inq.status !== 'closed' && (
                              <button
                                type="button"
                                onClick={() => onUpdateInquiryStatus(inq.id, 'closed')}
                                className="px-3 py-1 border border-line text-muted hover:text-ink rounded text-xs cursor-pointer"
                              >
                                {t('Закрыть','Close')}
                              </button>
                            )}
                          </div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Cross-User KYC Identity Verification Queue (Admin) */}
                <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-3">
                  <div>
                    <h3 className="text-card text-ink flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-brand" />
                      <span>
                        {t(
                          `Проверка личности и документов (${pendingKycUsers.length})`,
                          `Member KYC & Document Verification Queue (${pendingKycUsers.length})`
                        )}
                      </span>
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      {t(
                        'Перед заселением или подтверждением статуса резидента или собственника проверьте документы пользователя.',
                        'Verify submitted passports, visas, and proof-of-funds across member accounts.'
                      )}
                    </p>
                  </div>

                  {pendingKycUsers.length === 0 ? (
                    <p className="text-xs text-muted py-6 text-center border border-dashed border-ink/[0.1] rounded-ctl">
                      {t('Нет документов, ожидающих KYC-проверки.', 'No user KYC documents awaiting verification.')}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      {pendingKycUsers.map((item) => (
                        <div
                          key={item.uid}
                          className="p-4 border border-line rounded-card bg-mist space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-semibold text-sm text-ink block">
                                {item.name}
                              </span>
                              <span className="text-muted">
                                {item.email} · {item.nationality}
                              </span>
                              <span className="text-xs font-mono text-body block mt-0.5">
                                Roles: {item.activeRoles.join(' / ')}
                              </span>
                            </div>
                            <span
                              className={`inline-block first-letter:uppercase px-2 py-0.5 rounded font-semibold shrink-0 ${
                                item.kycStatus === 'verified'
                                  ? 'bg-confirmed/15 text-confirmed'
                                  : item.kycStatus === 'pending'
                                    ? 'bg-ochre/15 text-ochre'
                                    : 'bg-ink/10 text-muted'
                              }`}
                            >
                              {item.kycStatus}
                            </span>
                          </div>

                          <div className="space-y-2">
                            {item.documents
                              .filter((d) => d.status !== 'missing')
                              .map((docItem) => {
                                return (
                                  <div
                                    key={docItem.id}
                                    className="p-2.5 rounded-ctl bg-mist border border-ink/[0.06] space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <span className="font-medium text-ink block truncate">
                                          {enumLabel(docItem.type, t)}: {docItem.name}
                                        </span>
                                        <span className="text-xs text-muted font-mono">
                                          {docItem.fileSize || 'PDF'} · {docItem.uploadedAt || 'Submitted'}
                                          {docItem.notes ? ` · ${docItem.notes}` : ''}
                                        </span>
                                        {docItem.downloadUrl ? (
                                          <a
                                            href={docItem.downloadUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="block text-xs font-semibold text-brand hover:underline mt-0.5"
                                          >
                                            {t('Открыть файл', 'Open file')}
                                          </a>
                                        ) : (
                                          <span className="block text-xs text-danger mt-0.5">
                                            {t('Файл не приложен. Запросите его или проверьте оригинал лично.', 'No file attached. Request a new upload or inspect the original in person.')}
                                          </span>
                                        )}
                                      </div>
                                      <span
                                        className={`inline-block first-letter:uppercase font-semibold shrink-0 ${
                                          docItem.status === 'verified'
                                            ? 'text-confirmed'
                                            : 'text-brand'
                                        }`}
                                      >
                                        {enumLabel(docItem.status, t)}
                                      </span>
                                    </div>

                                    {docItem.status === 'uploaded' && onKycReview && item.uid !== currentUid && (
                                      <div key={docItem.updatedAt?.seconds + ':' + docItem.updatedAt?.nanoseconds}>
                                        <KycReview uid={item.uid} document={docItem} review={onKycReview}/>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Customer Enquiries & 2-Way Concierge Inbox */}
                <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-card text-ink flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-brand" />
                        <span>
                          {t('Обращения и переписка с клиентами','Customer enquiries and replies')} ({enquiries.length})
                        </span>
                      </h3>
                      <p className="text-xs text-muted mt-0.5">
                        {t('Проверьте историю переписки перед ответом.','Read the conversation before replying.')}
                      </p>
                    </div>
                  </div>

                  {enquiries.length === 0 ? (
                    <p className="text-xs text-muted py-6 text-center border border-dashed border-ink/[0.1] rounded-ctl">
                      {t('Пока нет обращений.','No customer enquiries yet.')}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {enquiries.map((enq) => {
                        const cleanPhone = (enq.clientPhone || '').replace(/[^\d]/g, '');
                        const thread =
                          Array.isArray(enq.messages) && enq.messages.length > 0
                            ? enq.messages
                            : [
                                {
                                  senderRole: 'client' as const,
                                  senderName: enq.clientName,
                                  text: enq.message,
                                  sentAtText: enq.createdAtText || '',
                                },
                                ...(enq.adminReply
                                  ? [
                                      {
                                        senderRole: 'admin' as const,
                                        senderName: 'Concierge',
                                        text: enq.adminReply,
                                        sentAtText: enq.createdAtText || '',
                                      },
                                    ]
                                  : []),
                              ];
                        return (
                          <div
                            key={enq.id}
                            data-record={enq.id}
                            tabIndex={-1}
                            ref={node=>{
                              if(node && caseFocus===enq.id){
                                node.focus({preventScroll:true});
                                node.scrollIntoView({block:'center'});
                                focusCase('');
                              }
                            }}
                            className="min-w-0 [overflow-wrap:anywhere] p-4 border border-line rounded-card bg-mist space-y-2.5"
                          >
                            {replyErrorId === enq.id && (
                              <p role="alert" className="text-danger">{t('Не удалось сохранить. Проверьте соединение и статус обращения.', 'Could not save. Check your connection and the case status.')}</p>
                            )}
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs px-1.5 py-0.5 rounded bg-brand/15 text-brand inline-block first-letter:uppercase font-medium">
                                    {enumLabel(enq.enquiryType, t)}
                                  </span>
                                  {enq.situationCategory && (
                                    <span className="text-xs px-1.5 py-0.5 rounded bg-info/15 text-info inline-block first-letter:uppercase">
                                      {enumLabel(enq.situationCategory, t)}
                                      {enq.urgency ? ` · ${enumLabel(enq.urgency, t)}` : ''}
                                    </span>
                                  )}
                                  {enq.propertyCode && (
                                    <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-mist border border-ink/[0.1] text-ink">
                                      ID: {enq.propertyCode}
                                    </span>
                                  )}
                                </div>
                                <span className="font-semibold text-sm text-ink block truncate">
                                  {enq.subjectTitle}
                                </span>
                                <span className="text-muted block">
                                  {enq.clientName} · {enq.clientEmail}
                                  {enq.clientPhone ? ` · ${enq.clientPhone}` : ''}
                                </span>
                              </div>
                              <span
                                className={`inline-block first-letter:uppercase px-2 py-0.5 rounded font-medium shrink-0 ${
                                  enq.status === 'replied'
                                    ? 'bg-confirmed/15 text-confirmed'
                                    : enq.status === 'closed'
                                      ? 'bg-ink/10 text-muted'
                                      : 'bg-ochre/15 text-ochre'
                                }`}
                              >
                                {enumLabel(enq.status, t)}
                              </span>
                            </div>

                            {(enq.unitName || enq.checkInDate || enq.relatedBookingId) && (
                              <div className="text-xs font-mono text-body bg-mist px-2.5 py-1.5 rounded border border-ink/[0.06]">
                                {enq.unitName ? `Unit: ${enq.unitName}` : ''}
                                {enq.checkInDate
                                  ? `${enq.unitName ? ' · ' : ''}Dates: ${enq.checkInDate}${enq.checkOutDate ? ` → ${enq.checkOutDate}` : ''}`
                                  : ''}
                                {enq.guests ? ` · ${enq.guests} guests` : ''}
                                {enq.relatedBookingId ? ` · Booking: ${enq.relatedBookingId}` : ''}
                              </div>
                            )}

                            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                              {thread.map((msg, idx) => (
                                <div
                                  key={`${enq.id}_ad_${idx}`}
                                  className={`p-2 rounded-ctl border ${
                                    msg.senderRole === 'client'
                                      ? 'bg-mist border-line text-body'
                                      : 'bg-confirmed/10 border-confirmed/25 text-confirmed'
                                  }`}
                                >
                                  <div className="flex justify-between gap-2 text-xs uppercase font-semibold">
                                    <span>{msg.senderName}</span>
                                    {msg.sentAtText && <span className="font-mono opacity-75">{msg.sentAtText}</span>}
                                  </div>
                                  <p className="mt-0.5 leading-relaxed">{msg.text}<LocalTranslation text={msg.text}/></p>
                                  <MessageAttachments items={msg.attachments} />
                                </div>
                              ))}
                            </div>

                            {replyNotice?.id === enq.id && <p role="status" className="text-brand">{replyNotice.text}</p>}
                            {enq.status === 'closed' && manualConversation(enq) && onReplyEnquiry && (
                              <button type="button" disabled={replyingEnqId !== null} onClick={()=>void changeConversation(enq)} className="min-h-11 px-3 rounded-ctl border border-line">
                                {t('Открыть снова','Reopen conversation')}
                              </button>
                            )}
                            {resortThread(enq) && <p>{t('Для изменения брони откройте управление заявкой в CRM.', 'Use Booking request in CRM to manage this reservation.')}</p>}
                            <ExperienceTerms row={enq} role="admin"/>
                            <TableDecision item={enq} reply={onAppendEnquiryMessage}/>
                            {(onAppendEnquiryMessage || onReplyEnquiry) && enq.status !== 'closed' && (
                              <div className="space-y-2 pt-2 border-t border-ink/[0.06]">
                                <input
                                  type="text"
                                  placeholder={t('Напишите ответ. Клиент увидит его в личном кабинете.', 'Type reply visible in client My Hub...')}
                                  maxLength={1000}
                                  disabled={replyingEnqId === enq.id}
                                  value={replyDraftByEnq[enq.id] ?? ''}
                                  onChange={(e) =>
                                    setReplyDraftByEnq({
                                      ...replyDraftByEnq,
                                      [enq.id]: e.target.value,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 bg-mist border border-ink/[0.1] rounded text-ink"
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                  {onAppendEnquiryMessage && (
                                    <AttachToCaseButton
                                      enquiryId={enq.id}
                                      onSend={(text, attachments) =>
                                        onAppendEnquiryMessage({ enquiryId: enq.id, text, attachments, nextStatus: 'replied' })
                                      }
                                    />
                                  )}
                                  <button
                                    type="button"
                                    disabled={replyingEnqId !== null || !(replyDraftByEnq[enq.id] || '').trim()}
                                    onClick={async () => {
                                      const text = (replyDraftByEnq[enq.id] || '').trim();
                                      if (!text || !await askConfirm(t('Отправить ответ гостю?', 'Send this reply to the guest?') + '\n' + enq.clientName + ' · ' + enq.subjectTitle)) return;
                                      setReplyingEnqId(enq.id);
                                      setReplyErrorId(null);
                                      setReplyNotice(undefined);
                                      try {
                                        if (onReplyEnquiry) {
                                          await onReplyEnquiry({ enquiryId:enq.id, status:'replied', adminReply:text, reviewed:enq });
                                        } else if (onAppendEnquiryMessage) {
                                          await onAppendEnquiryMessage({ enquiryId:enq.id, text, nextStatus:'replied' });
                                        }
                                        setReplyNotice({id:enq.id, text:t('Ответ сохранён в переписке.', 'Reply saved in the conversation.')});
                                        setReplyDraftByEnq(prev => ({ ...prev, [enq.id]: '' }));
                                      } catch {
                                        setReplyErrorId(enq.id);
                                      } finally {
                                        setReplyingEnqId(null);
                                      }
                                    }}
                                    className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>{t('Отправить ответ', 'Send Reply')}</span>
                                  </button>
                                  {manualConversation(enq) && onReplyEnquiry && (
                                    <>
                                      <button type="button" disabled={replyingEnqId !== null || !!replyDraftByEnq[enq.id]?.trim()}
                                        onClick={()=>void changeConversation(enq)} className="min-h-11 px-3 border border-line rounded disabled:opacity-50">
                                        {t('Закрыть переписку','Close conversation')}
                                      </button>
                                      {replyDraftByEnq[enq.id]?.trim() && <p>{t('Перед закрытием отправьте или очистите черновик.', 'Send or clear the draft before closing.')}</p>}
                                    </>
                                  )}
                                  {enq.clientEmail && (
                                    <a
                                      href={`mailto:${enq.clientEmail}?subject=${encodeURIComponent(`Re: ${enq.subjectTitle}`)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1.5 bg-wash text-ink rounded inline-flex items-center gap-1"
                                    >
                                      <Mail className="w-3 h-3 text-brand" />
                                      <span>Email</span>
                                    </a>
                                  )}
                                  {cleanPhone && (
                                    <a
                                      href={`https://wa.me/${cleanPhone}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1.5 bg-confirmed/20 text-confirmed rounded inline-flex items-center gap-1"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      <span>WhatsApp</span>
                                    </a>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Admin Direct Property & Rate Studio */}
                {onCreateComplex && (
                  <div className="bg-white border border-line p-6 rounded-card space-y-4 lg:col-span-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-card text-ink">
                          {t('Недвижимость · Аренда и продажа','Unified Property Catalog — Rentals & Sales')} ({propertyComplexes.length})
                        </h3>
                        <p className="text-xs text-muted mt-0.5">
                          <button type="button" className="text-brand underline py-2" onClick={()=>{setConsoleView('owner');requestAnimationFrame(()=>document.getElementById('host-arrivals')?.scrollIntoView())}}>{t('Заезды и выезды','Arrivals and departures')}</button>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingComplex(null);
                          setStudioOpen(true);
                        }}
                        className="px-4 py-2 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-ctl inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t('Добавить объект', 'Add Property Listing')}</span>
                      </button>
                    </div>
                    <input type="search" className="border rounded-ctl w-full p-3" placeholder={t('Название, район или код объекта','Name, area or property code')} value={propertyQuery} onChange={e=>setPropertyQuery(e.target.value)}/>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                      {propertyComplexes.filter(p=>[p.title,p.area,p.id,p.propertyCode].join(' ').toLowerCase().includes(propertyQuery.trim().toLowerCase())).map((prop) => (
                        <div
                          key={prop.id}
                          className="p-4 bg-mist border border-line rounded-card flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-xs text-brand block">
                              ID: {getPropertyDisplayCode(prop)} · {prop.approvalStatus}
                            </span>
                            <span className="font-semibold text-sm text-ink block truncate">
                              {prop.title}
                            </span>
                            <span className="text-muted font-mono tabular-nums block">
                              {prop.area}
                              {prop.minPricePerNight > 0 ? ` · $${prop.minPricePerNight}/nt` : ''}
                              {prop.minSalePrice > 0 ? ` · $${prop.minSalePrice.toLocaleString()}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingComplex(prop);
                              setStudioOpen(true);
                            }}
                            className="px-3 py-1.5 bg-wash hover:bg-brand text-ink hover:text-white font-semibold rounded-ctl shrink-0 inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t('Изменить', 'Edit')}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* 4. CRM PIPELINE */}
        {consoleView === 'crm' && (
          <motion.div
            key="crm"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="bg-white border border-line p-6 rounded-card space-y-5"
          >
            {isAdmin && currentUid && <CommercialCRM entry={crmEntry} key={activeDestinationId+':'+currentUid+':'+(crmEntry ?? 'default')} actor={currentUid}
              region={activeDestinationId} ready={queueReady} ops={synced}
              rows={enquiries} bookings={regionalBookings} invoices={invoices} leads={leads} tickets={tickets}
              profile={platformOwner?uid=>{focusClient(uid);setConsoleView('customers')}:undefined}
              open={id=>{focusCase(id);setConsoleView('admin')}}
              showBooking={id=>{
                if (!journal.some(visit=>visit.id===id)) { focusOrder(id); return; }
                setConsoleView('owner');showBookings('','arrival');setBookingFilter(id)
              }}/>}
            {!isAdmin && (
              <div className="space-y-2 text-sm text-ink" data-crm-own-only="">
                <p className="text-muted">{t('Переписка с клиентами и ваши обращения — в личном кабинете.','Customer conversations and your cases are in your account.')}</p>
                <a href="?tab=crm-profile&section=enquiries" className="inline-flex min-h-11 items-center font-semibold text-brand underline">
                  {t('Мои обращения и сообщения','My cases and messages')}
                </a>
              </div>
            )}
            {order&&<OrderDialog order={order} close={()=>focusOrder('')} review={()=>setConsoleView('commissions')}/>}
          </motion.div>
        )}

        {/* 5. FINANCE CONSOLE */}
        {consoleView === 'finance' && (
          <motion.div
            key="finance"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-6"
          >
            {isAdmin && <StripeReviews />}
            {isAdmin && currentUid && <div key={currentUid}><SaleFinance /></div>}
            {isAdmin && currentUid && <BankAccountForm />}
            {isAdmin && currentUid && <PaymentPolicySettings listings={[
              ...providers.filter(eligibleForPaymentPolicy).map(p => ({
                source: 'serviceProviders' as const, id: p.id, ownerId: p.ownerId,
                title: lang === 'ru' && p.nameRu || p.name,
              })),
              ...catalogOfferings.filter(eligibleForPaymentPolicy)
                .flatMap(o => {
                  const group = catalogVerticals.find(v => v.id === o.verticalId && v.isActive)?.group;
                  if (group !== 'services' && group !== 'mobility') return [];
                  return [{
                    source: group === 'mobility' ? 'mobility' as const : 'catalogOfferings' as const,
                    id: o.id, ownerId: o.ownerId, title: lang === 'ru' && o.titleRu || o.title,
                  }];
                }),
              ...propertyComplexes.filter(p => eligibleForPaymentPolicy(p) &&
                p.dealModes?.some(mode => mode === 'rent_short' || mode === 'rent_long')).map(p => ({
                source: 'properties' as const, id: p.id, ownerId: p.ownerId, title: p.title,
              })),
              ...stays.filter(eligibleForPaymentPolicy).map(s => ({
                source: 'stays' as const, id: s.id, ownerId: s.ownerId, title: s.title,
              })),
              ...charters.filter(eligibleForPaymentPolicy).map(c => ({
                source: 'charters' as const, id: c.id, ownerId: c.ownerId,
                title: lang === 'ru' && c.titleRu || c.title,
              })),
            ]} />}
            {isAdmin && <DirectDesk role="admin" account={currentUid} />}
            {isAdmin && <OfflineDesk onRefresh={onRefresh} t={t} account={currentUid} />}
            {isAdmin && <fieldset className="flex flex-wrap gap-2">
              <legend className="font-semibold">{t('Счета за всё время','Invoices · all time')}</legend>
              {[false,true].map(local=><button type="button" key={String(local)} aria-pressed={localInvoices===local}
                onClick={()=>setLocalInvoices(local)}
                className="min-h-11 rounded-full border border-line px-4 aria-pressed:bg-brand aria-pressed:text-white">
                {local?t('Регион','Region')+' · '+activeDestinationId:t('Все регионы','All regions')}
              </button>)}
            </fieldset>}
            {!statement ? <div role="status" className="rounded-card bg-ochre-50 p-4">
              {t('Синхронизация не подтверждена. Итоги и операции со счетами скрыты до обновления данных.',
                'Waiting for verified data. Invoice totals and actions are unavailable until sync completes.')}
              <button type="button" className="underline min-h-11 px-2" onClick={()=>window.location.reload()}>{t('Перезагрузить страницу','Reload page')}</button>
            </div> : <>
            {statement.invalid > 0 && <p role="alert">{t('Исключено из итогов из-за валюты или ошибки счёта', 'Excluded from totals due to currency or invoice errors')} · {statement.invalid}</p>}
            {statement.review > 0 && <p role="status">{t('Счета на проверке, включённые в итоги', 'Invoices under review included in totals')} · {statement.review}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 border border-line rounded-card">
                <span className="text-xs text-muted block">{t('Оплачено за вычетом возвратов', 'Paid after refunds')}</span>
                <span className="text-2xl font-display font-bold text-ink font-mono tabular-nums mt-1 block">
                  {invoiceUsd(statement.totals.paid)}
                </span>
                <p className="text-xs text-muted mt-1">{t('Аренда, услуги и бронирования', 'Rentals, services & reservations')}</p>
              <p className="text-xs text-body">
            {t('Ожидают оплаты', 'Unpaid')} {invoiceUsd(statement.totals.unpaid)} · {t('Удержано', 'Held')} {invoiceUsd(statement.totals.escrow)} · {t('Возвращено', 'Refunded')} {invoiceUsd(statement.totals.refunded)}
          </p>
          </div>

              <div className="bg-white p-5 border border-line rounded-card">
                <span className="text-xs text-muted block">{t('Комиссия платформы', 'Platform commission')}</span>
                <span className="text-2xl font-display font-bold text-brand font-mono tabular-nums mt-1 block">
                  {invoiceUsd(statement.totals.commission)}
                </span>
                <p className="text-xs text-muted mt-1">{t('Только оплаченные счета', 'Paid invoices only')}</p>
              </div>

              <div className="bg-white p-5 border border-line rounded-card">
                <span className="text-xs text-muted block">{t('Начислено партнёрам', 'Partner payables')}</span>
                <span className="text-2xl font-display font-bold text-ink font-mono tabular-nums mt-1 block">
                  {invoiceUsd(statement.totals.payable)}
                </span>
                <p className="text-xs text-muted mt-1">{t('До банковской сверки', 'Subject to bank reconciliation')}</p>
                {retainedUsd(statement.rows) > 0 && <p className="text-xs text-muted mt-1">{t('Осталось в компании', 'Kept by the company')} · {invoiceUsd(retainedUsd(statement.rows))}</p>}
              </div>

              <div className="bg-white p-5 border border-line rounded-card">
                <span className="text-xs text-muted block">{t('Ожидают выплаты', 'Protected funds held')}</span>
                <span className="text-2xl font-display font-bold text-ink font-mono tabular-nums mt-1 block">
                  {invoiceUsd(statement.totals.escrow)}
                </span>
                <p className="text-xs text-muted mt-1">{t('До подтверждения заселения или выполнения заказа', 'Pending client completion sign-off')}</p>
              </div>
            </div>

            <div className="bg-white border border-line p-6 rounded-card space-y-4">
              <div>
                <h3 className="text-card text-ink">
                  {t('Счета и распределение выплат', 'Invoices & Split-Payment Ledger')}
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  {t('Проверяйте платежи и комиссии, скачивайте выписки.', 'Review transactions and download internal statements.')}
                </p>
              </div>

              {statement.rows.length === 0 ? (
                <p className="text-xs text-muted py-8 text-center border border-dashed border-ink/[0.1] rounded-ctl">
                  {t(
                    'Счетов пока нет. Первый счёт появится после оформления заказа или бронирования.',
                    'No invoices generated yet. Book a residence or service order to create a ledger entry.'
                  )}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-body">
                    <thead>
                      <tr className="border-b border-line text-muted">
                        <th className="py-3 pr-4 font-medium">{t('Счёт / чек', 'Invoice / Receipt')}</th>
                        <th className="py-3 pr-4 font-medium">{t('Клиент', 'Client')}</th>
                        <th className="py-3 pr-4 font-medium text-right">{t('Сумма', 'Gross')}</th>
                        <th className="py-3 pr-4 font-medium text-right">{t('Комиссия', 'Commission')}</th>
                        <th className="py-3 pr-4 font-medium text-right">{t('Доля партнёра', 'Partner Share')}</th>
                        <th className="py-3 pr-4 font-medium">{t('Оплата / Статус', 'Method / Status')}</th>
                        <th className="py-3 pr-4 font-medium">{t('Тип', 'Type')}</th>
                        <th className="py-3 text-right font-medium">{t('Действия', 'Actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/[0.05]">
                      {statement.rows.map((inv) => {
                        if (!reportableInvoice(inv)) return <tr key={inv.id}><td colSpan={7}>{inv.id} · {t('Требуется сверка счёта', 'Invoice reconciliation needed')}</td></tr>;
                        const canManageInv = Boolean(onReleaseOrRefundInvoice) && !inv.reviewRequired && !inv.cancelledAt &&
                          inv.payeeId !== currentUid && (isAdmin || inv.userId === currentUid);
                        // The company's own listing: no supplier to pay, so the owner closes it alone.
                        const ownInv = platformOwner && inv.payeeId === currentUid && inv.userId !== currentUid && !inv.reviewRequired && !inv.cancelledAt;
                        const service = inv.billingType === 'service';
                        const order = service ? tickets.find(ticket => ticket.id === inv.referenceId) : undefined;
                        const offlineBooking = !service && ['bank_wire','manager_invoice'].includes(inv.paymentMethod);
                        const canRelease = offlineBooking ? bookings.some(b=>b.id===inv.referenceId && b.status==='completed') : !service || order?.status === 'completed';
                        const canRefund = !service || order?.status === 'pending' || order?.status === 'assigned' ||
                          (order?.status === 'completed' && Boolean(inv.serviceReviewResolvedAt));
                        return (
                          <tr key={inv.id} data-record={inv.id} className="hover:bg-ink/[0.02] transition-colors">
                            <td className="py-3.5 pr-4 font-mono text-ink tabular-nums">
                              <span className="block">{inv.id}</span>
                              {inv.receiptNumber && (
                                <span className="text-xs text-muted block">{inv.receiptNumber}</span>
                              )}
                            </td>
                            <td className="py-3.5 pr-4 font-medium text-ink">{inv.clientName}</td>
                            <td className="py-3.5 pr-4 font-mono text-ink text-right tabular-nums">
                              {invoiceUsd(inv.amount)}
                              {inv.partialRefundUsd!==undefined&&<span className="block">{t('Возвращено','Refunded')} · {invoiceUsd(inv.partialRefundUsd)}</span>}
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-brand text-right tabular-nums">
                              {inv.status === 'paid' ? invoiceUsd(inv.platformCommission) : '—'}
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-muted text-right tabular-nums">
                              {inv.status === 'paid' ? invoiceUsd(inv.providerPayout) : '—'}
                            </td>
                            <td className="py-3.5 pr-4 capitalize">
                              <span
                                className={`font-medium block ${
                                  inv.status === 'paid'
                                    ? 'text-confirmed'
                                    : inv.status === 'escrow'
                                      ? 'text-brand'
                                      : inv.status === 'refunded'
                                        ? 'text-info'
                                        : 'text-danger'
                                }`}
                              >
                                {enumLabel(invoiceReportingStatus(inv), t)}
                              </span>
                              {inv.paymentMethod && (
                                <span className="text-xs text-muted font-mono">
                                  {enumLabel(inv.paymentMethod, t)}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 pr-4 capitalize text-muted">{enumLabel(inv.billingType, t)}</td>
                            <td className="py-3.5 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {inv.payoutBlocked&&<span>{t('Выплата приостановлена','Payout on hold')}</span>}
                                {inv.payoutRetainedAt&&<span>{t('Выплата не нужна','No payout needed')}</span>}
                                {!inv.payoutSentAt&&!inv.payoutRetainedAt&&!inv.payoutBlocked&&inv.status==='paid'&&inv.providerPayout>0&&
                                  ['bank_wire','manager_invoice'].includes(inv.paymentMethod)&&
                                  (inv.userId===currentUid||inv.payeeId===currentUid)&&
                                  <button type="button" className="underline p-2" disabled={busyInvoiceId===inv.id} onClick={async()=>{
                                    const reason=window.prompt(t('Почему нужно приостановить выплату? Укажите от 5 до 500 символов без личных данных.','Why should we pause payment? Use 5–500 characters without personal details.'))?.trim();
                                    if(!reason)return;
                                    setBusyInvoiceId(inv.id);
                                    try{
                                      const res=await fetch('/api/ledger/adjust-payout',{method:'POST',headers:{...await offlineHeaders(),'Content-Type':'application/json'},body:JSON.stringify({invoiceId:inv.id,version:inv.payoutVersion??0,action:'hold',reason})});
                                      if(!res.ok)throw Error();
                                      window.dispatchEvent(new Event('offline-ledger-updated'));
                                      await onRefresh();
                                    }catch{notify(t('Проверьте причину и статус выплаты. Если деньги уже перечислены, обратитесь в поддержку.','Check the reason and payout status. Contact support if already sent.'))}
                                    finally{setBusyInvoiceId(null)}
                                  }}>{t('Оспорить выплату','Dispute payout')}</button>}
                                {inv.reviewRequired && <span>{t('На проверке', 'Under review')}</span>}
                                {canManageInv && canRelease && inv.status === 'escrow' && (
                                  <button
                                    type="button"
                                    disabled={busyInvoiceId === inv.id}
                                    onClick={async () => {
                                      if (!(await askConfirm(inv.status==='unpaid'
                                        ? t('Отменить все заказы этого платежа?', 'Cancel the entire checkout?')
                                        : t('Проверьте счёт и подтверждающий документ. Продолжить?', 'Verify the invoice and supporting record. Continue?')))) return;
                                      setBusyInvoiceId(inv.id);
                                      try {
                                        await onReleaseOrRefundInvoice?.({
                                          invoice: inv,
                                          nextStatus: 'paid',
                                        });
                                      window.dispatchEvent(new Event('offline-ledger-updated'));
                                      } catch {
                                        notify(t('Операция не подтверждена. Обновите реестр и проверьте статус.', 'Operation unconfirmed. Refresh the ledger and check status.'));
                                      } finally {
                                        setBusyInvoiceId(null);
                                      }
                                    }}
                                    className="px-2 py-1 rounded bg-confirmed/15 hover:bg-confirmed/25 border border-confirmed/35 text-confirmed text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                                  >
                                    {t('Начислить поставщику', 'Queue payout')}
                                  </button>
                                )}
                                {ownInv && !inv.payoutSentAt && !inv.payoutRetainedAt && !inv.payoutBlocked &&
                                  ((canRelease && inv.status === 'escrow') || inv.status === 'paid') && (
                                  <button
                                    type="button"
                                    disabled={busyInvoiceId === inv.id}
                                    onClick={async () => {
                                      if (!(await askConfirm(t('Закрыть заказ без выплаты поставщику?', 'Close this order with no supplier payout?') + '\n' +
                                        invoiceUsd(inv.amount) + ' · ' + inv.clientName + '\n' +
                                        t('Подтвердите, что объявление принадлежит компании и по этому заказу никому не нужно платить. Если услугу оказал поставщик, сначала передайте ему объявление в разделе «Партнёры». Возврат через приложение после закрытия оформить нельзя.',
                                          'Confirm that the listing belongs to the company and nobody else is owed for this order. If a supplier did the work, assign the listing to them under Partners first. A refund cannot be recorded in the app after closing.')))) return;
                                      setBusyInvoiceId(inv.id);
                                      try {
                                        await settleOwnListing(inv.id);
                                        window.dispatchEvent(new Event('offline-ledger-updated'));
                                        await onRefresh();
                                        notify(t('Заказ закрыт, выплата не нужна.', 'Order closed. No payout is needed.'), 'success');
                                      } catch {
                                        notify(t('Заказ не закрыт. Проверьте, что оплата подтверждена, заказ выполнен и объявление не закреплено за партнёром.', 'Order not closed. Check that payment is confirmed, the order is completed and the listing is not assigned to a partner.'));
                                      } finally {
                                        setBusyInvoiceId(null);
                                      }
                                    }}
                                    className="px-2 py-1 rounded bg-confirmed/15 hover:bg-confirmed/25 border border-confirmed/35 text-confirmed text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                                  >
                                    {t('Закрыть без выплаты', 'Close, no payout')}
                                  </button>
                                )}
                                {canManageInv&&inv.status==='unpaid'&&inv.id.startsWith('inv_trip_')&&
                                  ['manager_invoice','bank_wire'].includes(inv.paymentMethod)&&
                                  invoices.some(other=>other.id!==inv.id&&other.paymentReference===inv.paymentReference&&!other.cancelledAt)&&
                                  <button type="button" disabled={busyInvoiceId===inv.id} className="text-sm text-danger underline p-2" onClick={async()=>{
                                    setBusyInvoiceId(inv.id);
                                    try{
                                      const submit=async(confirm?:string)=>{
                                        const response=await fetch('/api/ledger/cancel-item',{method:'POST',headers:{...await offlineHeaders(),'Content-Type':'application/json'},body:JSON.stringify({invoiceId:inv.id,confirm})});
                                        if(!response.ok)throw Error();
                                        return response.json();
                                      };
                                      const preview=await submit();
                                      if(!preview.digest||!Number.isSafeInteger(preview.total))throw Error();
                                      if(!(await askConfirm(t('Отменить только эту позицию? Не подтверждайте, если уже оплатили заказ. Сумма до отмены','Cancel only this item? Stop if already paid. Previous total')+' '+invoiceUsd(preview.oldTotal)+'\n'+t('Новая сумма к оплате','New total due')+' '+invoiceUsd(preview.total)+'\n'+t('Оставшаяся скидка','Remaining discount')+' '+invoiceUsd(preview.discount))))return;
                                      if(!(await submit(preview.digest)).cancelled)throw Error();
                                      window.dispatchEvent(new Event('offline-ledger-updated'));
                                      await onRefresh();
                                    }catch{notify(t('Обновите счета. Если условия изменились или применён отдельный промокод, обратитесь в поддержку.','Refresh invoices. Contact support for changed terms or custom promo codes.'))}
                                    finally{setBusyInvoiceId(null)}
                                  }}>{t('Отменить позицию','Cancel item')}</button>}
                                {(canManageInv || (ownInv && !!onReleaseOrRefundInvoice && inv.status === 'escrow')) && canRefund && isAdmin && (inv.status === 'escrow' || inv.status === 'unpaid') && (
                                  <button
                                    type="button"
                                    disabled={busyInvoiceId === inv.id}
                                    onClick={async () => {
                                      if (!(await askConfirm(inv.status==='unpaid'
                                        ? t('Отменить все заказы этого платежа?', 'Cancel the entire checkout?')
                                        : t('Проверьте счёт и подтверждающий документ. Продолжить?', 'Verify the invoice and supporting record. Continue?')))) return;
                                      setBusyInvoiceId(inv.id);
                                      try {
                                        await onReleaseOrRefundInvoice?.({
                                          invoice: inv,
                                          nextStatus: 'refunded',
                                        });
                                      window.dispatchEvent(new Event('offline-ledger-updated'));
                                      } catch {
                                        notify(t('Операция не подтверждена. Обновите реестр и проверьте статус.', 'Operation unconfirmed. Refresh the ledger and check status.'));
                                      } finally {
                                        setBusyInvoiceId(null);
                                      }
                                    }}
                                    className="px-2 py-1 rounded bg-danger/10 hover:bg-danger/20 border border-danger/30 text-danger text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                                  >
                                    {inv.status==='unpaid'?t('Отменить весь платёж','Cancel entire checkout'):t('Возврат','Refund')}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDownloadInvoice(inv)}
                                  className="p-2 border border-ink/[0.1] hover:border-ink/25 hover:bg-ink/[0.04] text-ink rounded-ctl transition-colors cursor-pointer"
                                  title={t('Скачать выписку', 'Download statement')}
                                  aria-label={`Download invoice ${inv.id}`}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            </>}
          </motion.div>
        )}

        {/* 6. 24/7 EMERGENCY DISPATCH & 40+ TEAM ROSTER */}
        {consoleView === 'dispatch' && (
          <motion.div
            key="dispatch"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            <div className="lg:col-span-7 bg-white border border-line p-6 rounded-card space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-card text-ink flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-danger" />
                    <span>{viewingSosHistory ? t('История SOS', 'SOS history') : t('Активные обращения', 'Active SOS')} ({sosQueue.length})</span>
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {isAdmin
                      ? t('Выберите обращение и назначьте сотрудника, который сможет помочь.', 'Select a request and assign a specialist.')
                      : t('Здесь вы можете проверить статус обращения и узнать, кто вам помогает.', 'View your requests and assigned specialist.')}
                  </p>
                </div>
              </div>

              {closedSos.length > 0 && (
                <div className="flex gap-2" role="tablist" aria-label={t('Фильтр обращений SOS','SOS filter')}>
                  {([[false, t('Активные','Active')],[true, t(`История (${closedSos.length})`,`History (${closedSos.length})`)]] as const).map(([h,label])=>(
                    <button key={String(h)} type="button" role="tab" aria-selected={viewingSosHistory===h}
                      onClick={()=>setShowSosHistory(h)}
                      className={`min-h-9 px-3 rounded-full border text-xs font-semibold ${viewingSosHistory===h?'bg-ink text-white border-ink':'bg-white border-field-line text-ink hover:bg-mist'}`}>{label}</button>
                  ))}
                </div>
              )}

              {sosQueue.length === 0 ? (
                <div className="p-8 border border-dashed border-line rounded-ctl text-center text-xs text-muted">
                  {viewingSosHistory
                    ? t('Закрытых обращений пока нет.', 'No closed SOS cases yet.')
                    : t('Сейчас нет активных обращений. Здесь появятся заявки, отправленные через кнопку SOS.', 'No active SOS incidents. Emergency tickets from the header SOS button route here instantly.')}
                </div>
              ) : (
                <div className="space-y-3">
                  {sosQueue.map((sos) => {
                    const selectedStaffId =
                      dispatchStaffBySos[sos.id] ||
                      sos.assignedStaffId ||
                      staffRoster[0]?.id ||
                      '';
                    const staffObj = staffRoster.find((s) => s.id === selectedStaffId);
                    return (
                      <div
                        key={sos.id}
                        data-record={sos.id}
                        className="p-4 border border-line rounded-ctl bg-mist space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="font-semibold text-sm text-ink block">
                              {sos.clientName} · {enumLabel(sos.category, t).toUpperCase()}
                            </span>
                            <span className="text-muted font-mono">
                              {sos.contactPhone} · {sos.locationText} · {t('Целевое время ответа', 'Response target')} {sos.slaTargetMinutes} {t('мин', 'min')}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded font-medium inline-block first-letter:uppercase ${
                              sos.status === 'resolved'
                                ? 'bg-confirmed/15 text-confirmed'
                                : sos.status === 'new'
                                  ? 'bg-danger/15 text-danger'
                                  : 'bg-brand/15 text-brand'
                            }`}
                          >
                            {enumLabel(sos.status, t)}
                          </span>
                        </div>

                        <p className="text-body leading-relaxed">{sos.description}</p>

                        {sos.assignedStaffName && (
                          <p className="text-confirmed">
                            {t('Ответственный сотрудник —', 'Assigned Specialist:')} {sos.assignedStaffName}
                          </p>
                        )}

                        {isAdmin && onDispatchEmergency && sos.status !== 'resolved' && sos.status !== 'cancelled' && (
                          <div className="pt-2 border-t border-ink/[0.06] space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <select
                                value={selectedStaffId}
                                onChange={(e) =>
                                  setDispatchStaffBySos({
                                    ...dispatchStaffBySos,
                                    [sos.id]: e.target.value,
                                  })
                                }
                                className="px-2.5 py-1.5 bg-mist border border-ink/[0.1] rounded text-ink"
                              >
                                {staffRoster.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.name} ({st.department})
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                placeholder={t('Например, когда приедет скорая или как связаться с юристом', 'Dispatch note (ambulance ETA, lawyer en route)...')}
                                value={dispatchNotesBySos[sos.id] ?? sos.dispatchNotes ?? ''}
                                onChange={(e) =>
                                  setDispatchNotesBySos({
                                    ...dispatchNotesBySos,
                                    [sos.id]: e.target.value,
                                  })
                                }
                                className="px-2.5 py-1.5 bg-mist border border-ink/[0.1] rounded text-ink"
                              />
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={dispatchingSosId === sos.id}
                                onClick={async () => {
                                  setDispatchingSosId(sos.id);
                                  try {
                                    await onDispatchEmergency({
                                      sosId: sos.id,
                                      status: 'dispatched',
                                      assignedStaff: staffObj,
                                      dispatchNotes: dispatchNotesBySos[sos.id] ?? sos.dispatchNotes,
                                    });
                                  } finally {
                                    setDispatchingSosId(null);
                                  }
                                }}
                                className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded cursor-pointer"
                              >
                                {t('Назначить и направить на место', 'Assign & Dispatch')}
                              </button>
                              <button
                                type="button"
                                disabled={dispatchingSosId === sos.id}
                                onClick={async () => {
                                  setDispatchingSosId(sos.id);
                                  try {
                                    await onDispatchEmergency({
                                      sosId: sos.id,
                                      status: 'on_site',
                                      assignedStaff: staffObj,
                                      dispatchNotes: dispatchNotesBySos[sos.id] ?? sos.dispatchNotes,
                                    });
                                  } finally {
                                    setDispatchingSosId(null);
                                  }
                                }}
                                className="px-3 py-1.5 bg-wash hover:bg-sand text-ink rounded cursor-pointer"
                              >
                                {t('Сотрудник на месте', 'Mark On-Site')}
                              </button>
                              <button
                                type="button"
                                disabled={dispatchingSosId === sos.id}
                                onClick={async () => {
                                  setDispatchingSosId(sos.id);
                                  try {
                                    await onDispatchEmergency({
                                      sosId: sos.id,
                                      status: 'resolved',
                                      assignedStaff: staffObj,
                                      dispatchNotes: dispatchNotesBySos[sos.id] ?? sos.dispatchNotes,
                                    });
                                  } finally {
                                    setDispatchingSosId(null);
                                  }
                                }}
                                className="px-3 py-1.5 border border-confirmed/40 text-confirmed hover:bg-confirmed/10 rounded cursor-pointer"
                              >
                                {t('Закрыть обращение', 'Mark Resolved')}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 40+ Phuket Team Shift Roster */}
            {(isAdmin || staffRoster.length > 0) && <div className="lg:col-span-5 bg-white border border-line p-6 rounded-card space-y-4">
              <div>
                <h3 className="text-card text-ink flex items-center gap-2">
                  <Users className="w-4 h-4 text-brand" />
                  <span>{t('Руководители команд на Пхукете', 'Phuket team leads')}</span>
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  {t('Здесь можно выбрать ответственного за помощь в аэропорту, медицинскую или юридическую консультацию, ремонт и уборку.', 'Department leads covering Phuket medical, legal, engineering, housekeeping & HKT airport desks.')}
                </p>
              </div>

              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {staffRoster.map((st) => (
                  <div
                    key={st.id}
                    className="p-3.5 border border-line rounded-ctl bg-mist text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-semibold text-ink block">{st.name}</span>
                        <span className="text-muted block">{st.roleTitle}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-medium inline-block first-letter:uppercase shrink-0 ${
                          st.shiftStatus === 'on_duty'
                            ? 'bg-confirmed/15 text-confirmed'
                            : st.shiftStatus === 'busy'
                              ? 'bg-brand/15 text-brand'
                              : 'bg-ink/10 text-muted'
                        }`}
                      >
                        {enumLabel(st.shiftStatus, t)}
                      </span>
                    </div>
                    <div className="text-xs text-muted flex flex-wrap items-center justify-between gap-2">
                      <span>{st.areaCoverage}</span>
                      <span className="font-mono">SLA {st.responseSlaMinutes}m</span>
                    </div>
                    {isAdmin && onUpdateStaffShift && (
                      <div className="flex gap-1.5 pt-1">
                        {(['on_duty', 'busy', 'off_duty'] as const).map((status) => (
                          <button
                            key={status}
                            type="button"
                            onClick={() => void onUpdateStaffShift(st.id, status)}
                            className={`px-2 py-1 rounded text-xs inline-block first-letter:uppercase cursor-pointer ${
                              st.shiftStatus === status
                                ? 'bg-brand text-white font-semibold'
                                : 'bg-white text-muted hover:text-ink'
                            }`}
                          >
                            {enumLabel(status, t)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>}
          </motion.div>
        )}

        {/* 7. ADMIN VERTICAL BUILDER (EXTENSIBLE PLUGIN ARCHITECTURE) */}
        {consoleView === 'verticals' && isAdmin && (
          <motion.div
            key="verticals"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-lg:[&_button]:min-h-11 max-lg:[&_summary]:min-h-11 max-lg:[&_select]:min-h-11 max-lg:[&_input:not([type=checkbox]):not([type=radio])]:min-h-11"
          >
            <div className="lg:col-span-7 bg-white border border-line p-6 rounded-card space-y-4">
              <div>
                <h3 className="text-card text-ink flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand" />
                  <span>{t('Разделы каталога','Registered Catalog Verticals')} ({catalogVerticals.length})</span>
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  {t('Здесь видны все опубликованные предложения в выбранном регионе.','Storefronts show published listings in the selected region.')}
                </p>
              </div>

              <div className="space-y-3">
                {isAdmin&&<CategorySales destination={activeDestinationId} {...{providers,catalogOfferings,catalogVerticals,charters,bookings,tickets,invoices}}/>}
                {isAdmin&&onUpsertVertical&&<LocalMarkets rows={catalogVerticals} save={onUpsertVertical}/>}
                {isAdmin&&<CatalogTaxonomyInitializer refresh={onRefresh}/>}
                {isAdmin&&<ShelfEditor verticals={catalogVerticals}/>}
                {isAdmin&&<ShowcaseEditor/>}
                {catalogButton}
                {catalogVerticals.map((v) => {
                  const count = catalogOfferings.filter((o) => o.verticalId === v.id).length;
                  return (
                    <div
                      key={v.id}
                      className="p-4 border border-line rounded-ctl bg-mist text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-semibold text-sm text-ink block">
                            {v.title}
                          </span>
                          <span className="text-muted inline-block first-letter:uppercase">
                            Group: {v.group} · {!v.isActive&&v.commissionRate===0?t('Условия требуют проверки','Commercial terms to review'):`Commission: ${Math.round(v.commissionRate * 100)}% · SLA: ${v.slaMinutes}m`} · {count} listings
                          </span>
                        </div>
                        {isAdmin && onUpsertVertical && (
                          <button
                            type="button"
                            onClick={async () => {
                              if(!v.isActive&&!(await askConfirm(t('Подтвердите, что комиссия и срок ответа проверены. Одобренные предложения этого раздела станут доступны гостям.','Confirm that the commission and response time have been reviewed. Approved offers in this section may become visible to guests.'))))return;
                              if(v.isActive&&count&&!(await askConfirm(t('Скрыть все предложения в этом разделе?','Hide this vertical’s offers?'))))return;
                              try{await onUpsertVertical({ ...v, isActive: !v.isActive })}
                              catch{notify(t('Обновите каталог и повторите попытку','Refresh the catalog and retry'))}
                            }}
                            className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                              v.isActive
                                ? 'bg-confirmed/15 text-confirmed'
                                : 'bg-ink/10 text-muted'
                            }`}
                          >
                            {v.isActive ? t('Приостановить','Pause') : t('Активировать','Activate')}
                          </button>
                        )}
                      </div>
                      <p className="text-muted">{v.description}</p>
                      {isAdmin&&onUpsertVertical&&<VerticalEditor v={v} save={onUpsertVertical}/>}
                      <div className="text-xs text-brand">
                        {t('Подкатегории','Subcategories')} · {v.subcategories.join(' · ')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-line p-6 rounded-card space-y-4 text-xs">
              <h3 className="text-card text-ink">
                {t('Добавить раздел','Launch New Catalog Vertical')}
              </h3>
              {!isAdmin ? (
                <p className="text-muted">
                  {t('Раздел доступен только администратору.','This section is available to administrators only.')}
                </p>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newVert.title.trim() || !onUpsertVertical) return;
                    setSavingVert(true);
                    try {
                      const cleanSlug =
                        (newVert.slug.trim() || newVert.title.trim())
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '_')
                          .replace(/^_+|_+$/g, '') || `vert_${Date.now()}`;
                      const subcategories = newVert.subcategoriesCsv
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const schema =
                        newVert.attributeLabel.trim() && newVert.attributeKey.trim()
                          ? [
                              {
                                key: newVert.attributeKey
                                  .trim()
                                  .replace(/[^a-zA-Z0-9_]/g, ''),
                                label: newVert.attributeLabel.trim(),
                                type: 'text' as const,
                              },
                            ]
                          : [];

                      if(catalogVerticals.some(v=>v.id===cleanSlug||v.slug===cleanSlug)||cleanSlug.length>80||newVert.title.trim().length<2||subcategories.length>15||subcategories.some(s=>s.length>60)||new Set(subcategories.map(s=>s.toLowerCase())).size!==subcategories.length){
                        notify(t('Проверьте длину названия. Код раздела и названия подкатегорий не должны повторяться.','Check slug, name length and unique subcategories.'));
                        return;
                      }
                      await onUpsertVertical({
                        id: cleanSlug,
                        slug: cleanSlug,
                        title: newVert.title.trim(),
                        group: newVert.group,
                        description:
                          newVert.description.trim() ||
                          'Custom service vertical.',
                        commissionRate: Math.min(
                          0.5,
                          Math.max(0, Number(newVert.commissionRatePct) / 100)
                        ),
                        slaMinutes: Math.max(5, Number(newVert.slaMinutes) || 30),
                        subcategories: subcategories.length > 0 ? subcategories : ['Featured'],
                        attributeSchema: schema,
                        isActive: true,
                        sortOrder: catalogVerticals.length + 1,
                      });
                      setNewVert({
                        title: '',
                        slug: '',
                        group: 'experiences',
                        description: '',
                        commissionRatePct: 12,
                        slaMinutes: 30,
                        subcategoriesCsv: '',
                        attributeLabel: '',
                        attributeKey: '',
                      });
                    } catch {notify(t('Не удалось сохранить раздел','Could not save vertical'))} finally {
                      setSavingVert(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="text-muted block mb-1">{t('Название раздела *', 'Vertical Title *')}</label>
                    <input
                      type="text"
                      required
                      placeholder={t('напр. Чартеры вертолётов и бизнес-джетов', 'e.g. Helicopter & Private Jet Charters')}
                      value={newVert.title}
                      onChange={(e) => setNewVert({ ...newVert, title: e.target.value })}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-muted block mb-1">{t('Целевой раздел', 'Group Target')}</label>
                      <select
                        value={newVert.group}
                        onChange={(e) =>
                          setNewVert({ ...newVert, group: e.target.value as VerticalGroup })
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                      >
                        <option value="experiences">{t('Раздел «Досуг и экскурсии»', 'Tours and activities section')}</option>
                        <option value="services">{t('Раздел «Услуги на месте»', 'Local services section')}</option>
                        <option value="mobility">{t('Услуги · Прокат транспорта', 'Services · Vehicle rentals')}</option>
                        <option value="custom">{t('Свой раздел', 'Custom Track')}</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Комиссия (%)', 'Take-Rate (%)')}</label>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={newVert.commissionRatePct}
                        onChange={(e) =>
                          setNewVert({
                            ...newVert,
                            commissionRatePct: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-muted block mb-1">
                      Subcategories (comma-separated)
                    </label>
                    <input
                      type="text"
                      placeholder={t('Острова, трансферы из аэропорта, свои маршруты', 'Island Hopping, Airport Transfers, Custom Routes')}
                      value={newVert.subcategoriesCsv}
                      onChange={(e) =>
                        setNewVert({ ...newVert, subcategoriesCsv: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-muted block mb-1">{t('Название поля', 'Custom Field Label')}</label>
                      <input
                        type="text"
                        placeholder={t('Модель воздушного судна', 'Aircraft Model')}
                        value={newVert.attributeLabel}
                        onChange={(e) =>
                          setNewVert({ ...newVert, attributeLabel: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1">{t('Ключ поля', 'Field Key')}</label>
                      <input
                        type="text"
                        placeholder="aircraftModel"
                        value={newVert.attributeKey}
                        onChange={(e) =>
                          setNewVert({ ...newVert, attributeKey: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-muted block mb-1">{t('Описание', 'Description')}</label>
                    <textarea
                      rows={2}
                      value={newVert.description}
                      onChange={(e) => setNewVert({ ...newVert, description: e.target.value })}
                      placeholder={t('Укажите, что входит в услугу, в какой срок нужно ответить и какие условия действуют для партнёров.', 'Explain scope, SLA, and partner rules...')}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingVert}
                    className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer"
                  >
                    {savingVert ? t('Сохранение…','Publishing Vertical...') : t('Создать и активировать','Create & Activate Vertical')}
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        )}

        {/* 8. PARTNER CRM, PROMO MANAGER & COMMISSION LEDGER */}
        {(consoleView === 'partners' ||
          consoleView === 'promos' ||
          consoleView === 'commissions') &&
          registries &&
          onUpdatePartner &&
          onUpsertPromotion &&
          onDeletePromotion &&
          onConfirmPartnerBooking && (
            <motion.div
              key={consoleView}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
            >
              {isAdmin && consoleView==='partners' && <InviteLinks destination={activeDestinationId}/>}
              <AdminPlatformGrowthPanels
                focusPartnerId={target?.desk==='partners'?target.id:undefined}
                charters={charters}
                onOpenModeration={()=>setConsoleView('admin')}
                synced={synced}
                catalogVerticals={catalogVerticals}
                mode={consoleView}
                destinations={destinations}
                activeDestinationId={activeDestinationId}
                registries={registries}
                partnerAccounts={partnerAccounts}
                promotions={promotions}
                propertyComplexes={propertyComplexes}
                catalogOfferings={catalogOfferings}
                serviceProviders={providers}
                bookings={bookings}
                invoices={invoices}
                onUpdatePartner={onUpdatePartner}
                onUpsertPromotion={onUpsertPromotion}
                onDeletePromotion={onDeletePromotion}
                onConfirmPartnerBooking={onConfirmPartnerBooking}
              />
            </motion.div>
          )}
      </AnimatePresence>

      <AnimatePresence>
        {studioOpen && onCreateComplex && (
          <AdminPropertyStudioModal
            isOpen={studioOpen}
            onClose={() => {
              setStudioOpen(false);
              setEditingComplex(null);
            }}
            destinationId={activeDestinationId}
            destinationName={destinationName}
            propertyDistricts={propertyDistricts}
            existingProjects={propertyComplexes}
            onChooseExisting={setEditingComplex}
            isAdmin={isAdmin}
            initialComplex={editingComplex}
            bookings={bookings}
            taxonomies={registries?.taxonomies}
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

      {/* Admin / Partner Service Publisher Modal */}
      <AnimatePresence>
        {serviceModalOpen && onCreateProvider && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              role="dialog" aria-labelledby="publisher-title"
              className="bg-white border border-line rounded-card max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain [&_input]:min-h-11 [&_select]:min-h-11 [&_button]:min-h-11 [&_input]:text-base [&_select]:text-base [&_textarea]:text-base text-xs"
            >
              <div className="px-6 py-4 border-b border-line flex items-center justify-between">
                <span id="publisher-title" className="font-display font-semibold text-sm text-ink">
                  {isAdmin ? t('Опубликовать услугу', 'Publish Service') : t('Добавить услугу', 'Apply to List Service')} · {destinationName}
                </span>
                <button
                  type="button"
                  onClick={() => setServiceModalOpen(false)}
                  aria-label={t('Закрыть форму', 'Close form')}
                  className="grid place-items-center w-11 shrink-0 text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {!serviceFormMsg&&!serviceDraft.review&&<div className="px-6">{catalogButton}</div>}
              {serviceFormMsg ? (
                <div className="p-8 text-center space-y-2">
                  <CheckCircle className="w-8 h-8 text-confirmed mx-auto" />
                  <p className="text-sm font-semibold text-ink">{serviceFormMsg}</p>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (savingService || serviceDraft.busy) return;
                    if (!canCreateServiceCategory(serviceForm.category,serviceCategoryRows,registries?.serviceCategoriesSource)) {
                      setServiceError(t('Категория услуги недоступна. Обновите справочник и выберите категорию.','Service category unavailable. Refresh the registry and choose a category.'));return;
                    }
                    if (serviceForm.name.trim().length<2 || !serviceForm.description.trim()) {
                      setServiceError(t('Заполните название и описание.', 'Enter a name and description.'));
                      return;
                    }
                    setServiceError('');
                    if (!serviceDraft.review) {serviceDraft.preview(true);return}
                    const reviewOnly = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('data-publish') !== 'true';
                    setSavingService(true);
                    try {
                      await onCreateProvider({
                        destinationId: activeDestinationId,
                        name: serviceForm.name.trim(), area: serviceForm.area.trim(), image:serviceForm.image, offerType:serviceForm.offerType,
                        category: serviceForm.category,
                        priceAmount: Number(serviceForm.priceAmount),
                        priceRate: `$${serviceForm.priceAmount} / ${serviceForm.priceUnit}`,
                        description: serviceForm.description.trim(),
                      }, reviewOnly);
                      setServiceFormMsg(
                        isAdmin && !reviewOnly ? t('Услуга опубликована.', 'Service published live to public catalog.') : t('Заявка отправлена на модерацию.', 'Application submitted for Admin review.')
                      );
                      serviceDraft.clear();
                      setTimeout(() => {
                        setServiceModalOpen(false);
                        setServiceFormMsg(null);
                      }, 1500);
                    } catch {
                      setServiceError(t('Не удалось проверить, сохранилась ли услуга. Проверьте список услуг в кабинете, чтобы не создать копию.',
                        'Save not confirmed. Check sign-in and your service list before retrying.'));
                    } finally {
                      setSavingService(false);
                    }
                  }}
                  className="p-6 space-y-3.5"
                >
                  {serviceError && <p role="alert" className="text-danger">{serviceError}</p>}
                  <fieldset disabled={savingService || serviceDraft.busy}>
                    <PublisherTools scope="service" draft={serviceDraft} summary={[serviceForm.name,destinationName,serviceForm.area,serviceTypes.find(s=>s.category===serviceForm.category&&(!serviceForm.offerType||s.path[2].id===serviceForm.offerType))?.path.map(n=>label(n,lang)).join(' › '),`USD ${serviceForm.priceAmount} / ${serviceForm.priceUnit}`,serviceForm.description].filter(Boolean).join('\n')}/>
                  </fieldset>
                  <fieldset hidden={serviceDraft.review} disabled={serviceDraft.busy||savingService} className="space-y-3 min-w-0">
                  <ListingSteps steps={listingSteps(serviceForm, canCreateServiceCategory(serviceForm.category,serviceCategoryRows,registries?.serviceCategoriesSource))}/>
                  <CatalogIntake admin={isAdmin} service apply={({title,...rest})=>setServiceForm({...serviceForm,...rest,name:title!})}/>
                  <div>
                    <label>{t('Район','Area')}<input id="service-area" list="service-districts" maxLength={80} className="w-full border rounded p-2" value={serviceForm.area} onChange={e=>setServiceForm({...serviceForm,area:e.target.value})}/></label>
                    <datalist id="service-districts">{destinationAreas?.map(name=><option key={name} value={name}/>)}</datalist>
                    <label htmlFor="service-name"  className="text-muted block mb-1">{t('Название услуги / исполнителя *', 'Service / Provider Name *')}</label>
                    <input id="service-name" minLength={2} maxLength={160}
                      type="text"
                      required
                      value={serviceForm.name}
                      onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
                      placeholder={t('напр. VIP-встреча в аэропорту Пхукета', 'e.g. Phuket VIP Airport Meet & Greet')}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="service-category" className="text-muted block mb-1">{t('Категория', 'Category')}</label>
                      {registries?.serviceCategoriesSource!=='stored'&&<p>{registries?.serviceCategoriesSource==='unavailable'?t('Справочник не доступен. Обновите страницу.','Registry unavailable. Refresh this page.'):t('Справочник не заполнен; базовые коды.','Registry not initialized; base IDs.')}</p>}
                      {!serviceCategoryRows.length&&<p>{t('Нет доступных категорий','No available categories')}</p>}
                      <select id="service-category" required disabled={registries?.serviceCategoriesSource==='unavailable'}
                        value={canCreateServiceCategory(serviceForm.category,serviceCategoryRows,registries?.serviceCategoriesSource) ? serviceForm.category : ''}
                        onChange={(e) =>
                          setServiceForm({
                            ...serviceForm,
                            category: e.target.value as ServiceProvider['category'],offerType:'',
                          })
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                      >
                        <option value="" disabled>{t('Выберите категорию','Choose category')}</option>
                        {serviceCategoryRows.map(cat=><option key={cat.id} value={cat.id}>{lang==='ru'?cat.labelRu:cat.labelEn}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="service-price" className="text-muted block mb-1">{t('Цена ($ USD)', 'Price ($ USD)')}</label>
                      <input id="service-price" max={100000}
                        type="number"
                        min={10}
                        required
                        value={serviceForm.priceAmount}
                        onChange={(e) => {
                          const amt = Number(e.target.value);
                          setServiceForm({
                            ...serviceForm,
                            priceAmount: amt,
                          });
                        }}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl font-mono text-ink"
                      />
                    </div>
                  </div>
                  <div>
                    <OfferType category={serviceForm.category} value={serviceForm.offerType} onChange={offerType=>setServiceForm({...serviceForm,offerType})}/>
                    <label className="block mb-3">{t('Единица тарифа','Price per')}
                      <select className="block w-full border p-2 rounded" value={serviceForm.priceUnit}
                        onChange={e=>setServiceForm({...serviceForm,priceUnit:e.target.value})}>
                        <option value="Package">{t('Пакет','Package')}</option>
                        <option value="Visit">{t('Визит','Visit')}</option>
                        <option value="Hour">{t('Час','Hour')}</option>
                        <option value="Month">{t('Месяц','Month')}</option>
                      </select>
                    </label>
                    <label htmlFor="service-description"  className="text-muted block mb-1">{t('Состав и результат услуги *', 'Scope & Deliverables *')}</label>
                    <textarea id="service-description" maxLength={1500}
                      rows={3}
                      required
                      value={serviceForm.description}
                      onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                      placeholder={t('Что входит, время реакции, языки...', 'Included services, response time, languages...')}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                    />
                  </div>
                  </fieldset>
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setServiceModalOpen(false)}
                      className="px-4 py-2 border border-line rounded-ctl text-ink cursor-pointer"
                    >
                      {t('Отмена','Cancel')}
                    </button>
                    {isAdmin && serviceDraft.review && <button
                      type="submit"
                      disabled={savingService || serviceDraft.busy}
                      className="px-4 py-2 border border-line rounded-ctl text-ink cursor-pointer"
                    >{t('На модерацию','Save for review')}</button>}
                    <button
                      type="submit"
                      data-publish="true"
                      disabled={savingService || serviceDraft.busy}
                      className="px-4 py-2 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer"
                    >
                      {!serviceDraft.review ? t('Предпросмотр','Preview') : savingService ? t('Сохранение…','Saving…') : isAdmin ? t('Опубликовать','Publish Live') : t('Отправить на модерацию','Submit for review')}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin / Partner Experience Publisher Modal */}
      <AnimatePresence>
        {expModalOpen && onCreateOffering && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              role="dialog" aria-labelledby="publisher-title"
              className="bg-white border border-line rounded-card max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain [&_input]:min-h-11 [&_select]:min-h-11 [&_button]:min-h-11 [&_input]:text-base [&_select]:text-base [&_textarea]:text-base text-xs"
            >
              <div className="px-6 py-4 border-b border-line flex items-center justify-between">
                <span id="publisher-title" className="font-display font-semibold text-sm text-ink">
                  {catalogService?t('Услуга каталога','Catalog service'):t('Добавить впечатление', 'List experience')} · {destinationName}
                </span>
                <button
                  type="button"
                  disabled={savingExp || expDraft.busy} onClick={() => setExpModalOpen(false)}
                  aria-label={t('Закрыть форму', 'Close form')}
                  className="grid place-items-center w-11 shrink-0 text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {expFormMsg ? (
                <div className="p-8 text-center space-y-2">
                  <CheckCircle className="w-8 h-8 text-confirmed mx-auto" />
                  <p className="text-sm font-semibold text-ink">{expFormMsg}</p>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (savingExp) return;
                    const input = buildExperience(expForm, catalogVerticals, activeDestinationId, isAdmin,'quick',catalogService?'services':'experiences');
                    if (!input) {
                      setExpError(t('Выберите категорию и район. Заполните обязательные поля текстом, а не пробелами.',
                        'Check the category, area and required fields. Enter more than whitespace.'));
                      return;
                    }
                    setExpError('');
                    if(expDraft.busy)return;
                    if(!expDraft.review){expDraft.preview(true);return}
                    const reviewOnly = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('data-publish') !== 'true';
                    setSavingExp(true);
                    try {
                      await onCreateOffering({...input,image:expForm.image,offerType:expForm.offerType}, reviewOnly);
                      setExpFormMsg(isAdmin && !reviewOnly ? t('Предложение опубликовано.', 'Offering published.')
                        : t('Заявка отправлена на модерацию.', 'Application submitted for review.'));
                      expDraft.clear();
                      setTimeout(() => {
                        setExpModalOpen(false);
                        setExpFormMsg(null);
                      }, 1500);
                    } catch {
                      setExpError(t('Не удалось проверить, сохранилось ли предложение. Данные остались в форме. Перед повторной отправкой проверьте список предложений.',
                        'Save not confirmed. Your entries are still here. Check the list before submitting again.'));
                    } finally {
                      setSavingExp(false);
                    }
                  }}
                  className="p-6 space-y-3.5"
                >
                  <fieldset disabled={savingExp || !experienceOptions.length}>
                    <PublisherTools scope="tour" draft={expDraft} summary={[expForm.title,destinationName,expForm.area,expForm.subcategory,formats.find(f=>f.id===expForm.offerType)?.[lang==='ru'?'ru':'en'],expForm.durationLabel,expForm.capacity+' '+t('мест','places'),'USD '+expForm.priceAmount+' / '+expForm.pricingUnit,expForm.description].join('\n')}/>
                  </fieldset>
                    {expForm.verticalId==='restaurants'&&<p>{t('Укажите название ресторана, средний чек на человека в долларах США и число мест за столом. Добавьте в описание адрес, часы работы и меню.','Enter restaurant name, average USD spend per guest and party limit. Include address, opening hours and menu in description.')}</p>}
                    {expForm.verticalId==='flowers'&&<p>{t('Укажите состав букета, зону и срок доставки. Включите доставку в цену.','Describe stems, delivery area and lead time. Include delivery in price.')}</p>}
                  <fieldset hidden={expDraft.review} disabled={savingExp || expDraft.busy || !experienceOptions.length} className="min-w-0 space-y-3.5">
                    <ListingSteps steps={listingSteps(expForm,!!selectedExperience,subcategories)}/>
                    <CatalogIntake admin={isAdmin} apply={d=>setExpForm({...expForm,...d})}/>
                    <div>
                      <label htmlFor="quick-title" className="text-muted block mb-1">{catalogService?t('Название услуги *','Service name *'):t('Название впечатления *', 'Experience Title *')}</label>
                      <input
                        type="text"
                        required
                        minLength={2} maxLength={160} id="quick-title" value={expForm.title}
                        onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                        placeholder={t('Например, «На катамаране к островам Рача»', 'e.g. 55ft Private Catamaran to Racha Islands')}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-muted block mb-1">{t('Направление', 'Vertical')}</label>
                        <select
                          required
                          aria-label={t('Направление', 'Vertical')}
                          id="quick-direction"
                          value={selectedExperience?.id ?? ''}
                          onChange={(e) => setExpForm({ ...expForm, verticalId: e.target.value, subcategory: '', offerType:'', pricingUnit:e.target.value==='restaurants'?'per_person':e.target.value==='flowers'?'per_visit':'' })}
                          className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                        >
                          <option value="" disabled>{t('Выберите', 'Choose')}</option>
                          {experienceOptions.map(v => (
                            <option key={v.id} value={v.id}>{lang === 'ru' ? v.titleRu || v.title : v.title}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-muted block mb-1">{t('Район / марина', 'Area / Marina')}</label>
                        <GooglePlacesSearchInput
                          destinationId={activeDestinationId}
                          curatedAreas={destinationAreas}
                          required
                          id="quick-area"
                          ariaLabel={t('Район / марина', 'Area / Marina')} value={expForm.area}
                          onChange={(v) => setExpForm({ ...expForm, area: v })}
                          onSelectPlace={(place) => setExpForm({ ...expForm, area: place.area || place.name })}
                          inputClassName="w-full px-3 py-2 pl-9 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label>{t('Подкатегория', 'Subcategory')}
                        <select id="quick-sub" required disabled={!selectedExperience}
                          value={subcategories.includes(expForm.subcategory) ? expForm.subcategory : ''}
                          onChange={e => setExpForm({ ...expForm, subcategory: e.target.value })}
                          className="block w-full rounded-ctl border bg-mist px-3 py-2 mt-1">
                          <option value="" disabled>{t('Выберите', 'Choose')}</option>
                          {subcategories.map(sub => {const caption=shelf.find('experiences',1,{id:sub,en:sub,ru:subcategoryLabel(sub,'ru')});return <option key={sub} value={sub}>{caption?t(caption.ru,caption.en):subcategoryLabel(sub,lang)}</option>})}
                        </select>
                      </label>
                      <label>{t('Единица цены', 'Pricing unit')}
                        <select id="quick-unit" disabled={['restaurants','flowers'].includes(expForm.verticalId)} required value={expForm.pricingUnit}
                          onChange={e => setExpForm({ ...expForm, pricingUnit: e.target.value as OfferingPricingUnit })}
                          className="block w-full rounded-ctl border bg-mist px-3 py-2 mt-1">
                          <option value="" disabled>{t('Выберите', 'Choose')}</option>
                          <option value="per_person">{t('За гостя', 'Per guest')}</option>
                          <option value="per_trip">{t('За поездку', 'Per trip')}</option>
                          <option value="per_day">{t('За день', 'Per day')}</option>
                          <option value="per_hour">{t('За час', 'Per hour')}</option>
                          <option value="per_visit">{t('За визит', 'Per visit')}</option>
                          <option value="monthly">{t('За месяц', 'Monthly')}</option>
                        </select>
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="quick-priceAmount" className="text-muted block mb-1">{t('Цена ($ USD)', 'Price ($ USD)')}</label>
                        <input
                          type="number"
                          min={10}
                          required
                          max={1000000} step={1} id="quick-priceAmount" value={expForm.priceAmount}
                          onChange={(e) =>
                            setExpForm({ ...expForm, priceAmount: e.target.value === '' ? '' : Number(e.target.value) })
                          }
                          className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label htmlFor="quick-durationLabel" className="text-muted block mb-1">{t('Длительность', 'Duration')}</label>
                        <input
                          type="text"
                          required maxLength={60} id="quick-durationLabel" value={expForm.durationLabel}
                          onChange={(e) => setExpForm({ ...expForm, durationLabel: e.target.value })}
                          className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                        />
                      </div>
                      <div>
                        <label htmlFor="quick-capacity" className="text-muted block mb-1">{catalogService?t('Максимум клиентов','Max clients'):t('Макс. гостей', 'Max Guests')}</label>
                        <input
                          type="number"
                          min={1}
                          max={80}
                          required step={1} id="quick-capacity" value={expForm.capacity}
                          onChange={(e) =>
                            setExpForm({ ...expForm, capacity: e.target.value === '' ? '' : Number(e.target.value) })
                          }
                          className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl font-mono text-ink"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="quick-description" className="text-muted block mb-1">{catalogService?t('Описание услуги *','Service details *'):t('Маршрут и что включено *', 'Itinerary & Inclusions *')}</label>
                      <textarea
                        rows={3}
                        required
                        maxLength={2000} id="quick-description" value={expForm.description}
                        onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                        placeholder={catalogService?t('Что входит в стоимость услуги?','What does the price include?'):t('Укажите, входят ли в стоимость услуги экипажа, трансфер, еда и напитки.', 'What is included, captain/crew, transfers, food & drinks...')}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-ctl text-ink"
                      />
                    </div>
                    {!catalogService&&expForm.verticalId!=='restaurants'&&<OfferType value={expForm.offerType} onChange={offerType=>setExpForm({...expForm,offerType})}/>}
                  </fieldset>
                  {!experienceOptions.length && <p role="alert">{t('Нет доступных направлений. Обратитесь к администратору.',
                    'No active categories. Contact the administrator.')}</p>}
                  {expError && <p role="alert" className="text-danger">{expError}</p>}
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingExp || expDraft.busy} onClick={() => setExpModalOpen(false)}
                      className="px-4 py-2 border border-line rounded-ctl text-ink cursor-pointer"
                    >
                      {t('Отмена', 'Cancel')}
                    </button>
                    {isAdmin && expDraft.review && <button
                      type="submit"
                      disabled={savingExp || expDraft.busy || !experienceOptions.length}
                      className="px-4 py-2 border border-line rounded-ctl text-ink cursor-pointer"
                    >{t('На модерацию','Save for review')}</button>}
                    <button
                      type="submit"
                      data-publish="true"
                      disabled={savingExp || expDraft.busy || !experienceOptions.length}
                      className="px-4 py-2 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer"
                    >
                      {!expDraft.review ? t('Предпросмотр','Preview') : savingExp ? t('Сохранение…', 'Saving…') : isAdmin ? t('Опубликовать', 'Publish Live') : t('Отправить заявку', 'Submit Application')}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function OrderDialog({order, close, review}: {order: BookingRecord; close:()=>void; review:()=>void}) {
  const ref=React.useRef<HTMLDialogElement>(null);
  const {t}=useLanguage();
  React.useEffect(()=>{
    const dialog=ref.current;
    dialog?.showModal();
    return ()=>dialog?.close();
  },[]);
  const states = {
    pending:t('На рассмотрении','Pending'), active:t('Активно','Active'), escrow:t('Оплачено, к перечислению','Paid, not yet released'),
    completed:t('Завершено','Completed'), cancelled:t('Отменено','Cancelled')
  };
  return <dialog ref={ref} aria-labelledby="order-title" onCancel={close}
    className="fixed m-auto w-[min(92vw,30rem)] rounded-card p-5 text-ink backdrop:bg-black/40 space-y-3 [overflow-wrap:anywhere]">
    <h2 className="text-lg font-semibold" id="order-title">{order.stayTitle}</h2>
    <p>{order.id} · {states[order.status]}</p>
    <p>{order.clientName} · {order.checkInDate}</p>
    {!!order.guestsCount && <p>{t('Гостей','Guests')} · {order.guestsCount}</p>}
    {Number.isFinite(order.totalAmount) && <p>{t('Сумма заказа','Order total')} · {order.totalAmount.toFixed(2)} USD</p>}
    <div className="flex flex-wrap gap-2">
      {needsCalendarReview(order)&&<button type="button" onClick={review} className="min-h-11 rounded-ctl bg-brand text-white px-4">{t('Открыть очередь проверки дат','Open date review queue')}</button>}
      <button type="button" onClick={close} className="border rounded-ctl min-h-11 px-4">{t('Закрыть','Close')}</button>
    </div>
  </dialog>;
}
