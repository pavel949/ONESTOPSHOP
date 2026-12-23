import {areaLabel} from '../domain/areaNames';
import {MyPhuketTrip} from './MyPhuketTrip';
import {prepareArrival} from '../domain/arrivalTransfer';
import {isAirportRequest} from '../domain/tripContinuity';
import {ExperienceTerms} from './ExperienceTerms'
import {guestSubject,guestTableText,protectedThread,threadState} from '../domain/guestThread'
import {hasStayTransfer} from '../domain/arrivalTransfer'
import {OrderIndex} from './OrderIndex'
import {GuestVoucher} from './GuestVoucher'
import {ResortRequest} from './ResortRequest'
import {LocalTranslation} from './LocalTranslation';
import {openCenter} from '../domain/resolution';
import { profilePhone } from '../domain/profilePhone';
import { purchaseNotes } from '../domain/purchaseNotes';
import { DeliveryPointLink } from './DeliveryPointLink';
import {stayRange} from '../domain/realEstate';
import { canDownloadBookingReceipt, invoiceReportingStatus, invoiceUsd } from '../domain/financialSummary';
import { activeAssistanceRequests } from '../domain/crmRequests';
import DirectDesk from './DirectDesk';
import { usePaymentRails } from '../services/paymentRails';
import ServiceFulfillment from './ServiceFulfillment';
import { relocationTaskCopy } from '../data/relocationTasks';
import React, { useState } from 'react';
import BuyerDealRoom from './BuyerDealRoom';
import { motion } from 'motion/react';
import {
  ShieldCheck,
  FileText,
  CheckCircle,
  UploadCloud,
  Calendar,
  PlaneLanding,
  Sparkles,
  AlertTriangle,
  Heart,
  Building2,
  Compass,
  Wrench,
  User,
  Briefcase,
  ArrowRight,
  ToggleLeft,
  ToggleRight,
  SlidersHorizontal,
  MessageSquare,
  MessageCircle,
  Mail,
  AlertCircle,
  Award,
  Star,
  Send,
  Link2,
  CreditCard,
  Download,
  XCircle,
} from 'lucide-react';
import {
  UnifiedUserProfile,
  PlatformRole,
  BookingRecord,
  ServiceTicket,
  InvestmentInquiry,
  RelocationTask,
  EmergencyRequest,
  PropertyComplex,
  StayListing,
  CustomerEnquiry,
  UserPreferences,
  PartnerAccount,
  ReviewRecord,
  Invoice,
  PaymentMethodId,
} from '../types';
import PropertyMedia from './PropertyMedia';
import { CheckoutSettlementPanel, verifyAndConfirmPayment } from './CheckoutSettlementPanel';
import { useCurrency } from '../currency';
import { useLanguage } from '../i18n';
import { AttachToCaseButton, MessageAttachments } from './CaseAttachments';
import { formatSize, uploadFile as uploadToStorage, validateUpload } from '../services/uploads';
import { InstantPriceConverter } from './CurrencyConverterWidget';
import {
  PUBLIC_CONTACT_EMAIL, HAS_PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
  getPropertyDisplayCode,
} from '../utils/contactRouting';
import { enumLabel } from '../utils/enumLabels';

interface QuickNavTarget {
  tab: 'stays' | 'experiences' | 'services' | 'relocation' | 'investments' | 'consoles';
  serviceCategory?: string;
  relatedBookingId?: string;
  /** Open the services/experiences catalog pre-filtered to this saved offer title. */
  search?: string;
}

interface CrmProfileHubProps {
  staffTools?: React.ReactNode;
  editorAccess?: React.ReactNode;
  otherSaved?: {kind:'services'|'experiences'; id:string; title?:string; remove:()=>void}[];

  profile: UnifiedUserProfile;
  activeRole: PlatformRole;
  isAdmin: boolean;
  destinationName?: string;
  destinationId?: string;
  bookings?: BookingRecord[];
  serviceTickets?: ServiceTicket[];
  inquiries?: InvestmentInquiry[];
  enquiries?: CustomerEnquiry[];
  reviews?: ReviewRecord[];
  relocationTasks?: RelocationTask[];
  emergencyRequests?: EmergencyRequest[];
  partnerAccounts?: PartnerAccount[];
  savedComplexes?: PropertyComplex[];
  savedStays?: StayListing[];
  onToggleSave?: (id: string) => void;
  onOpenProject?: (projectId: string) => void;
  onOpenBuyerProject: (projectId: string) => void;
  onNavigateAction?: (target: QuickNavTarget) => void;
  onCompleteTicket?: (ticket: ServiceTicket) => Promise<void>;
  onToggleTask?: (task: RelocationTask) => Promise<void>;
  onOpenSos?: () => void;
  onRoleSwitch: (role: PlatformRole) => void;
  onUpdateIdentity: (fields: {
    name: string;
    email: string;
    phone: string;
    nationality: string;
    preferredLanguages: string[];
  }) => Promise<void>;
  onUpdatePreferences?: (preferences: UserPreferences) => Promise<void>;
  onToggleRole: (role: PlatformRole) => Promise<void>;
  onUploadKycDoc: (
    docType: string,
    fileName: string,
    fileSize: string,
    notes?: string,
    file?: { storagePath: string; downloadUrl: string; contentType: string }
  ) => Promise<void>;
  onAppendEnquiryMessage?: (params: {
    enquiryId: string;
    text: string;
    nextStatus?: CustomerEnquiry['status'];
    attachments?: Array<{ name: string; url: string }>;
  }) => Promise<void>;
  onCreateReview?: (params: {
    targetType: ReviewRecord['targetType'];
    targetId: string;
    targetTitle: string;
    destinationId: string;
    referenceType: ReviewRecord['referenceType'];
    referenceId: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  invoices?: Invoice[];
  onReleaseOrRefundInvoice?: (params: { invoice: Invoice; nextStatus: 'paid' | 'refunded' }) => Promise<void>;
  onSettleInvoice?: (params: {
    invoice: Invoice;
    paymentMethod: PaymentMethodId;
    paymentReference: string;
    receiptNumber: string;
  }) => Promise<void>;
  onCancelBooking?: (params: {
    booking: BookingRecord;
    invoice?: Invoice;
    reason?: string;
  }) => Promise<void>;
}

const DEFAULT_PREFS: UserPreferences = {
  preferredCurrency: 'USD',
  stayPurpose: 'long_stay',
  preferredDistricts: ['Bangtao', 'Laguna'],
  bedroomsMin: 2,
  monthlyBudgetUsd: 3500,
  petFriendly: false,
  nearBeach: true,
  nearSchools: false,
  workspaceNeeded: true,
  privatePool: true,
  contactChannel: 'whatsapp',
  telegramHandle: '',
};

const DISTRICT_CHOICES = [
  'Bangtao',
  'Laguna',
  'Rawai',
  'Nai Harn',
  'Kamala',
  'Surin',
  'Kata',
  'Karon',
  'Patong',
  'Cherngtalay',
  'Chalong',
  'Canggu',
  'Ubud',
  'Nimman',
];

export default function CrmProfileHub({
  staffTools,editorAccess,otherSaved=[],
  profile,
  activeRole,
  isAdmin,
  destinationName = 'Phuket',
  destinationId = 'phuket',
  bookings = [],
  serviceTickets = [],
  inquiries = [],
  enquiries = [],
  reviews = [],
  relocationTasks = [],
  emergencyRequests = [],
  partnerAccounts = [],
  savedComplexes = [],
  savedStays = [],
  onToggleSave,
  onOpenProject,
  onOpenBuyerProject,
  onNavigateAction,
  onCompleteTicket,
  onToggleTask,
  onOpenSos,
  onRoleSwitch,
  onUpdateIdentity,
  onUpdatePreferences,
  onToggleRole,
  onUploadKycDoc,
  onAppendEnquiryMessage,
  onCreateReview,
  invoices = [],
  onReleaseOrRefundInvoice,
  onSettleInvoice,
  onCancelBooking,
}: CrmProfileHubProps) {
  const { currency, formatPrice, setCurrency } = useCurrency();
  const { t, lang } = useLanguage();
  const availableRails = usePaymentRails();
  type Section='trips'|'enquiries'|'saved'|'documents'|'purchase';
  const [tripNavOpen,setTripNavOpen] = useState(false);
  const [selection,select] = useState<Section>(()=>{
    const section=new URLSearchParams(window.location.search).get('section');
    return section==='enquiries'||section==='documents'||section==='saved'||section==='purchase'?section:'trips';
  });
  const [threadId,focusThread]=useState(()=>new URLSearchParams(window.location.search).get('thread'));
  // Follow external navigations (bottom nav, header, notifications) that rewrite ?section/&thread.
  React.useEffect(()=>{
    const sync=()=>{
      const params=new URLSearchParams(window.location.search);
      const p=params.get('section');
      const s:Section=p==='enquiries'||p==='documents'||p==='saved'||p==='purchase'?p:'trips';
      const th=s==='enquiries'?params.get('thread'):null;
      select(prev=>prev===s?prev:s);
      focusThread(prev=>prev===th?prev:th);
    };
    window.addEventListener('popstate',sync);
    window.addEventListener('hub:navigate',sync);
    return ()=>{window.removeEventListener('popstate',sync);window.removeEventListener('hub:navigate',sync);};
  },[]);

  function setHubTab(section:Section, requestId?: string) {
    const url=new URL(window.location.href);
    url.searchParams.set('section',section);
    if(section==='enquiries'&&requestId)url.searchParams.set('thread',requestId);
    else url.searchParams.delete('thread');
    window.history.replaceState(window.history.state,'',url);
    focusThread(section==='enquiries'&&requestId?requestId:null);
    select(section);
  }

  function showOrder(id: string) {
    requestAnimationFrame(()=>{
      const node=document.getElementById(id);
      node?.focus({preventScroll:true});
      node?.scrollIntoView({block:'center'});
    });
  }

  const [isEditing, setIsEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [editForm, setEditForm] = useState({
    name: profile.name,
    email: profile.email,
    phone: profile.phone || '',
    nationality: profile.nationality || '',
    preferredLanguages: profile.preferredLanguages || ['English'],
  });

  // Personal Preferences state synced to profile.preferences
  const [prefsForm, setPrefsForm] = useState<UserPreferences>({
    ...DEFAULT_PREFS,
    preferredCurrency: currency,
    ...(profile.preferences || {}),
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [uploadDocType, setUploadDocType] = useState<string>('passport');
  const [uploadFileName, setUploadFileName] = useState<string>('');
  const [uploadFileSize, setUploadFileSize] = useState<string>('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadDocNotes, setUploadDocNotes] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  const [docFeedback, setDocFeedback] = useState<string | null>(null);
  const [isUpdatingRoles, setIsUpdatingRoles] = useState<string | null>(null);

  // Two-way enquiry client reply state
  const [clientReplyByEnq, setClientReplyByEnq] = useState<Record<string, string>>({});
  const [replyErrorId, setReplyErrorId] = useState<string | null>(null);
  const [sendingReplyEnqId, setSendingReplyEnqId] = useState<string | null>(null);

  // Post-order verified review state
  const [reviewFormTargetId, setReviewFormTargetId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  // Phase 2 Checkout Settlement & Cancellation state
  const [payingInvoiceBookingId, setPayingInvoiceBookingId] = useState<string | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethodId>('card');
  const [settlingInvoiceId, setSettlingInvoiceId] = useState<string | null>(null);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [submittingCancelId, setSubmittingCancelId] = useState<string | null>(null);
  const [bookingActionMsg, setBookingActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const availableLanguages = ['English', 'Russian', 'Thai', 'Chinese', 'French', 'Japanese'];

  const profilePhoneInput = React.useRef<HTMLInputElement>(null);
  const [invalidPhone, markInvalidPhone] = useState(false);
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    if (!editForm.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email.trim())) {
      setProfileFeedback({
        type: 'err',
        text: t('Проверьте имя и адрес почты.', 'Please enter a valid name and email address.'),
      });
      return;
    }
    if (!editForm.nationality.trim()) {
      setProfileFeedback({ type: 'err', text: t('Укажите гражданство.', 'Enter your nationality.') });
      return;
    }
    const phone = profilePhone(editForm.phone);
    markInvalidPhone(phone === null);
    if (phone === null) {
      profilePhoneInput.current?.focus();
      return;
    }
    setSavingProfile(true);
    try {
      await onUpdateIdentity({
        ...editForm,
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone,
        nationality: editForm.nationality.trim(),
      });
      setIsEditing(false);
      setProfileFeedback({
        type: 'ok',
        text: t('Контактные данные сохранены.', 'Contact details saved.'),
      });
    } catch (err) {
      console.error('CrmProfileHub operation failed');
      setProfileFeedback({
        type: 'err',
        text: t('Не удалось сохранить профиль.', 'Could not save profile changes.'),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdatePreferences) return;
    setPrefsFeedback(null);
    setSavingPrefs(true);
    try {
      await onUpdatePreferences(prefsForm);
      setCurrency(prefsForm.preferredCurrency);
      setPrefsFeedback({
        type: 'ok',
        text: t(
          'Предпочтения сохранены.',
          'Personal preferences saved to your profile.'
        ),
      });
    } catch (err) {
      console.error('CrmProfileHub operation failed');
      setPrefsFeedback({
        type: 'err',
        text: t('Не удалось сохранить предпочтения. Попробуйте ещё раз.', 'Failed to save preferences. Please retry.'),
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const togglePreferredDistrict = (district: string) => {
    setPrefsForm((prev) => {
      const exists = prev.preferredDistricts.includes(district);
      return {
        ...prev,
        preferredDistricts: exists
          ? prev.preferredDistricts.filter((d) => d !== district)
          : [...prev.preferredDistricts, district],
      };
    });
  };

  const handleToggleRole = async (role: PlatformRole) => {
    setIsUpdatingRoles(role);
    try {
      await onToggleRole(role);
    } finally {
      setIsUpdatingRoles(null);
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;
    setDocFeedback(null);
    setUploadError(null);
    setIsUploading(true);
    try {
      const stored = await uploadToStorage('kyc', uploadDocType, uploadFile, setUploadProgress);
      await onUploadKycDoc(
        uploadDocType,
        (uploadFileName.trim() || stored.name).slice(0, 160),
        stored.sizeLabel,
        uploadDocNotes.trim() || undefined,
        { storagePath: stored.storagePath, downloadUrl: stored.downloadUrl, contentType: stored.contentType }
      );
      setUploadFile(null);
      setUploadFileName('');
      setUploadFileSize('');
      setUploadDocNotes('');
      setDocFeedback(
        t(
          'Документ сохранён и отправлен на проверку.',
          'Document saved to your wallet and queued for KYC review.'
        )
      );
    } catch (err) {
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : t('Не удалось загрузить файл. Попробуйте ещё раз.', 'Upload failed. Please try again.')
      );
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };

  const toggleLang = (langItem: string) => {
    const current = [...editForm.preferredLanguages];
    if (current.includes(langItem)) {
      setEditForm({
        ...editForm,
        preferredLanguages: current.filter((l) => l !== langItem),
      });
    } else {
      setEditForm({
        ...editForm,
        preferredLanguages: [...current, langItem],
      });
    }
  };

  const myBookings = bookings.filter((b) => !b.directOrderId && b.userId === profile.userId);
  const myTickets = serviceTickets.filter((tk) => tk.userId === profile.userId);
  const myInquiries = inquiries.filter((i) => i.userId === profile.userId);
  const myEnquiries = enquiries.filter((e) => e.userId === profile.userId);
  const [requestedPurchase,showPurchase]=useState<{inquiryId:string}>()
  const hubTab=selection;
  const target=hubTab==='enquiries' && myEnquiries.some(e=>e.id===threadId)?threadId:null;
  React.useEffect(()=>{
    if(!target)return;
    const timer=window.setTimeout(()=>{
      const node=document.getElementById('thread-'+target);
      if(node?.contains(document.activeElement))return;
      node?.focus({preventScroll:true});
      node?.scrollIntoView({block:'center',behavior:'instant'});
    },300);
    return ()=>window.clearTimeout(timer);
  },[target]);
  const myInvoices = invoices.filter((inv) => inv.userId === profile.userId);
  const unpaidInvoicesCount = myInvoices.filter((inv) => inv.status === 'unpaid' && !inv.cancelledAt).length;
  const passportReady = Boolean(
    profile.kycDocuments?.some(
      (d) => d.type === 'passport' && (d.status === 'verified' || d.status === 'uploaded')
    )
  );
  const activeSos = activeAssistanceRequests(emergencyRequests, profile.userId);
  const completedTasksCount = relocationTasks.filter((tk) => tk.status === 'completed').length;
  const savedTotal = savedComplexes.length + savedStays.length;

  const handleDownloadBookingReceipt = (bk: BookingRecord, inv: Invoice) => {
    if (!canDownloadBookingReceipt(bk, inv, profile.userId)) return;
    const lines = [
      '=============================================',
      '        myUNO',
      '        BOOKING PAYMENT RECORD',
      'Internal payment record. Not a tax receipt.',
      '=============================================',
      `Booking ID: ${bk.id}`,
      `Receipt #: ${bk.receiptNumber || inv.receiptNumber || inv.id || 'ON-FILE'}`,
      `Payment Ref: ${bk.paymentReference || inv.paymentReference || 'N/A'}`,
      `Payment Method: ${(bk.paymentMethod || inv.paymentMethod || 'N/A').toUpperCase()}`,
      `Guest: ${bk.clientName} (${bk.clientEmail})`,
      `Property / Asset: ${bk.stayTitle}`,
      `Check-In: ${bk.checkInDate} (${bk.durationMonths} ${bk.durationUnit === 'days' ? 'nights/days' : 'months'})`,
      `Booking Status: ${enumLabel(bk.status, t).toUpperCase()}`,
      `Invoice Status: ${inv.status.toUpperCase()}`,
      '---------------------------------------------',
      `Total Charged: ${invoiceUsd(inv.amount)}`,
      ...(bk.promoCode ? [`Promo Applied: ${bk.promoCode} (-$${bk.promoDiscountAmount || 0} USD)`] : []),
      '=============================================',
    ].join('\n');
    const blob = new Blob([lines], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `receipt_${bk.receiptNumber || bk.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const humanizeStatus = (status: string) => {
    if (status === 'new') return t('Новая заявка', 'New request');
    if (status === 'pending') return t('Ждёт подтверждения', 'Pending SLA Confirmation');
    if (status === 'escrow') return t('Оплачено', 'Paid');
    if (status === 'active') return t('Проживание', 'Checked In · Active');
    if (status === 'cancelled') return t('Отменено', 'Cancelled');
    if (status === 'assigned') return t('Специалист назначен', 'Specialist Assigned');
    if (status === 'in_progress') return t('В работе', 'In Progress');
    if (status === 'in_review') return t('На проверке у специалиста', 'Advisor Reviewing');
    if (status === 'dispatched') return t('Команда в пути', 'Team En Route');
    if (status === 'on_site') return t('Специалист на месте', 'Specialist On Site');
    if (status === 'completed') return t('Завершено', 'Completed');
    if (status === 'resolved') return t('Решено', 'Resolved');
    return status.replace(/_/g, ' ');
  };

  const roleLabels: Record<PlatformRole, string> = {
    tourist: t('Путешественник', 'Traveler'),
    expat: t('Резидент', 'Resident'),
    investor: t('Инвестор', 'Investor'),
    owner: t('Собственник', 'Owner'),
    provider: t('Партнёр', 'Provider'),
    admin: 'Admin',
    crm: 'CRM',
    finance: 'Finance',
  };

  const myReviewByRef = new Map<string, ReviewRecord>();
  reviews
    .filter((r) => r.userId === profile.userId)
    .forEach((r) => myReviewByRef.set(r.referenceType+':'+r.referenceId, r));

  return (
    <div id="my-abroad-hub" className={hubTab==='trips'?'space-y-4 text-ink sm:space-y-6':'space-y-6 text-ink'}>
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ocean">{destinationName}</p>
          <h1 className="text-page text-ink">{hubTab==='trips'?t('Моя поездка','My trip'):t('Личный кабинет','My account')}</h1>
        </div>
        {onOpenSos && <button type="button" onClick={onOpenSos}
          className="inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-danger-50 text-danger font-semibold text-sm cursor-pointer">
          <AlertTriangle size={17} aria-hidden />
          <span className="sm:hidden">SOS</span><span className="hidden sm:inline">{t('Экстренная помощь','Emergency help')}</span>
        </button>}
      </header>

      {/* Glanceable account summary metrics */}
      <div className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setHubTab('trips')}
          className="text-left rounded-card border border-line bg-field p-4 shadow-card hover:border-ocean transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-muted truncate">{t('Заказы', 'Bookings')}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
            {myBookings.length + myTickets.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setHubTab('enquiries')}
          className="text-left rounded-card border border-line bg-field p-4 shadow-card hover:border-ocean transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-muted truncate">{t('Сообщения', 'Messages')}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
            {myEnquiries.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setHubTab('saved')}
          className="text-left rounded-card border border-line bg-field p-4 shadow-card hover:border-ocean transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-muted truncate">{t('Избранное', 'Saved')}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
            {savedTotal + otherSaved.length}
          </p>
        </button>
      </div>

      {hubTab==='trips'&&<button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ocean sm:hidden cursor-pointer"
        aria-expanded={tripNavOpen} aria-controls="crm-account-sections" onClick={()=>setTripNavOpen(open=>!open)}>
        {t('Разделы кабинета','Account sections')} <span aria-hidden className={tripNavOpen?'rotate-180':''}>⌄</span>
      </button>}
      <nav id="crm-account-sections" aria-label={t('Разделы кабинета','Account sections')}
        className={(hubTab==='trips'&&!tripNavOpen?'hidden ':'grid ')+'grid-cols-2 gap-1.5 rounded-card border border-line-soft bg-mist p-1.5 sm:flex sm:flex-wrap'}>
        {[
          {
            id:'trips' as const,label:t('Моя поездка','My trip'),
          },
          {
            id:'enquiries' as const,label:t('Сообщения','Messages')+' ('+myEnquiries.length+')',
          },
          {id:'purchase' as const,label:t('Моя покупка','My purchase')},
          {
            id:'saved' as const,label:t('Избранное','Saved')+' ('+(savedTotal+otherSaved.length)+')',
          },
          {id:'documents' as const,label:t('Профиль','Profile')},
        ].map((tab) => {
          const Icon = {trips:Calendar,enquiries:MessageSquare,purchase:Building2,saved:Heart,documents:User}[tab.id];
          return <button key={tab.id} type="button" aria-pressed={hubTab===tab.id}
            onClick={() => setHubTab(tab.id)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-ctl border border-transparent min-h-11 px-2.5 py-2 text-xs sm:text-sm font-medium text-muted hover:text-ink cursor-pointer transition-colors aria-pressed:bg-navy-surface aria-pressed:border-navy-surface aria-pressed:text-white aria-pressed:font-semibold">
            <Icon aria-hidden size={16} className="shrink-0" />
            <span className="truncate">{tab.label}</span>
          </button>
        })}
      </nav>

      {hubTab==='trips' && <>
        <MyPhuketTrip uid={profile.userId} destinationId={destinationId} bookings={myBookings}
          enquiries={myEnquiries} tickets={myTickets} bookingStatus={humanizeStatus}
          openBooking={id=>showOrder('booking-'+id)} openTicket={id=>showOrder('ticket-'+id)}
          openThread={id=>setHubTab('enquiries',id)}
          addTransfer={id=>{
            const stay=id?myBookings.find(b=>b.id===id):undefined;
            if(stay&&stay.checkInDate&&stay.guestsCount)prepareArrival(stay.checkInDate,stay.guestsCount,stay.id);
            onNavigateAction?.({tab:'services',serviceCategory:'transfer',relatedBookingId:id});
          }}/>
        {/* One-Stop Quick Shortcuts */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateAction?.({ tab: 'services', serviceCategory: 'transfer' })}
            className="min-h-11 px-4 bg-field hover:border-ocean border border-line rounded-full text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer shadow-card transition-colors whitespace-nowrap"
          >
            <PlaneLanding className="w-3.5 h-3.5 text-ocean" />
            <span>{t('Трансфер', 'Airport Transfer')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateAction?.({ tab: 'services', serviceCategory: 'cleaning' })}
            className="min-h-11 px-4 bg-field hover:border-ocean border border-line rounded-full text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer shadow-card transition-colors whitespace-nowrap"
          >
            <Wrench className="w-3.5 h-3.5 text-ocean" />
            <span>{t('Уборка и уход за домом', 'Cleaning & home care')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateAction?.({ tab: 'experiences' })}
            className="min-h-11 px-4 bg-field hover:border-ocean border border-line rounded-full text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer shadow-card transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-ochre" />
            <span>{t('Яхты и туры', 'Book Yacht / Tour')}</span>
          </button>
        </div>
        {myEnquiries.some(e=>e.status==='replied') && <button type="button" className="min-h-11 text-ocean font-semibold underline cursor-pointer" onClick={()=>setHubTab('enquiries')}>{t('Посмотреть ответы команды','View team replies')}</button>}
        {unpaidInvoicesCount>0 && <p className="font-mono text-sm tabular-nums">{t('Счета к оплате','Unpaid invoices')} · {unpaidInvoicesCount}</p>}
        <DirectDesk role="buyer" account={profile.userId} historyView={(direct,reset)=><OrderIndex rows={[
          ...myBookings.map(b=>({key:'booking-'+b.id,group:t('Бронирования','Bookings'),title:b.stayTitle,date:b.checkInDate,status:humanizeStatus(b.status)})),
          ...myTickets.map(b=>({key:'ticket-'+b.id,group:t('Услуги','Services'),title:b.providerName,date:b.dateScheduled,status:humanizeStatus(b.status)})),
          ...direct.filter(b=>b.buyerId===profile.userId).map(b=>({key:'direct-'+b.id,group:t('Прямые заказы','Direct orders'),title:b.title,date:b.date,status:enumLabel(b.status,t)})),
          ...myEnquiries.map(b=>({key:'thread-'+b.id,group:t('Обращения','Enquiries'),title:guestSubject(b.subjectTitle,t),date:b.checkInDate,status:threadState(b,t)})),
          ...myInquiries.map(b=>({key:'purchase-'+b.id,group:t('Покупка недвижимости','Property purchase'),title:b.propertyTitle,status:humanizeStatus(b.status)})),
          ...activeSos.map(b=>({key:'help-'+b.id,group:t('Помощь','Assistance'),title:enumLabel(b.category,t),status:humanizeStatus(b.status)}))
        ]} open={key=>{
          if(key.startsWith('thread-')){setHubTab('enquiries',key.slice(7));return}
          if(key.startsWith('purchase-'))setHubTab('purchase')
          if(key.startsWith('direct-'))reset()
          showOrder(key)
        }}/>}/>
      </>}
      {/* TAB 1: TRIPS, STAYS & SERVICES */}
      {hubTab === 'trips' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            {/* Active & Upcoming Stays */}
            <div className="bg-field border border-line rounded-card p-6 space-y-4 shadow-card">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-card text-ink">
                    {t(`Жильё и яхты (${myBookings.length})`, `Your Stays & Charters (${myBookings.length})`)}
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {t(
                      'К бронированию можно добавить трансфер из аэропорта, уборку и другие услуги.',
                      'Add airport transfer, housekeeping, or local help directly to any reservation.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateAction?.({ tab: 'stays' })}
                  className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  {t('Каталог жилья', 'Browse Homes')}
                </button>
              </div>

              {bookingActionMsg && (
                <div
                  className={`p-3 rounded-card border text-xs flex items-center gap-2 ${
                    bookingActionMsg.type === 'ok'
                      ? 'bg-confirmed-50 border-confirmed/25 text-confirmed'
                      : 'bg-danger-50 border-danger/25 text-danger'
                  }`}
                >
                  {bookingActionMsg.type === 'ok' ? (
                    <CheckCircle className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{bookingActionMsg.text}</span>
                </div>
              )}

              {myBookings.length === 0 ? (
                <div className="p-8 border border-dashed border-ink/[0.14] bg-mist/70 rounded-card text-center space-y-3 text-xs">
                  <Calendar className="w-7 h-7 text-subtle mx-auto" />
                  <p className="text-muted">
                    {t(
                      'У вас пока нет активных или предстоящих бронирований.',
                      'You have no upcoming stays or yacht charters yet.'
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateAction?.({ tab: 'stays' })}
                    className="px-4 py-2 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer transition-colors"
                  >
                    {t(`Подобрать жильё: ${destinationName}`, `Explore Homes in ${destinationName}`)}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myBookings.map((bk) => {
                    const existingRev = myReviewByRef.get('booking:'+bk.id);
                    const linkedInv = myInvoices.find((inv) => inv.referenceId === bk.id && inv.billingType === 'rental');
                    const canReview =
                      Boolean(onCreateReview) &&
                      (bk.status === 'active' || bk.status === 'completed');
                    const isReviewOpen = reviewFormTargetId === 'booking:'+bk.id;
                    const isPayingHere = payingInvoiceBookingId === bk.id && linkedInv?.status === 'unpaid';
                    const isCancellingHere = cancellingBookingId === bk.id;
                    const offlineOrder = linkedInv?.paymentMethod === 'bank_wire' || linkedInv?.paymentMethod === 'manager_invoice';
                    const cancelCheckout = offlineOrder && linkedInv?.status === 'unpaid';
                    const canCancel =
                      Boolean(onCancelBooking) && !linkedInv?.cancelledAt && !linkedInv?.reviewRequired &&
                      (!offlineOrder || cancelCheckout || isAdmin) &&
                      (bk.status === 'pending' || bk.status === 'escrow');
                    const linkedTickets = myTickets.filter((tk) => tk.relatedBookingId === bk.id);
                    const hasTransferBooked = hasStayTransfer(linkedTickets, bk.id);
                    const hasCleaningBooked = linkedTickets.some((tk) =>
                      tk.category.toLowerCase().includes('clean')
                    );
                    const isPropertyStay = bk.verticalKey
                      ? bk.verticalKey !== 'experience_charter'
                      : !bk.stayId.startsWith('ch_') && !bk.stayId.startsWith('off_');

                    return (
                      <div
                        key={bk.id} id={'booking-'+bk.id} tabIndex={-1}
                        className="bg-mist border border-line rounded-card p-4 space-y-3 text-xs"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div>
                            <span className="font-semibold text-sm text-ink block">
                              {bk.stayTitle}
                            </span><button type="button" className="block text-brand underline min-h-11" onClick={()=>openCenter('bookings:'+bk.id)}>{t('Возникла проблема?','Report an issue')}</button>
                            <span className="text-muted font-mono tabular-nums mt-0.5 block">
                              {!isPropertyStay ? <>{t('Дата начала','Start date')} {bk.checkInDate}
                              {bk.durationUnit==='days'&&bk.durationMonths>1?' · '+t('Дней','Days')+' '+bk.durationMonths:''}
                              {bk.guestsCount?' · '+t('Гостей','Guests')+' '+bk.guestsCount:''}</> : <>{t('Заезд', 'Check-in')} {bk.checkInDate} → {stayRange(bk.checkInDate,bk.durationMonths,bk.durationUnit??'months')?.end||'—'} {bk.departedAt?t('Выезд отмечен','Checked out'):bk.arrivedAt?t('Гость заехал','Checked in'):''} · {bk.durationMonths}{' '}
                              {bk.durationUnit === 'days'
                                ? t('ноч./дн.', 'nights/days')
                                : t('мес.', 'months')}</>}
                            </span>
                            {(bk.receiptNumber || linkedInv?.receiptNumber || bk.paymentMethod || linkedInv?.paymentMethod) && (
                              <span className="text-xs text-muted font-mono mt-0.5 block">
                                {bk.receiptNumber || linkedInv?.receiptNumber || linkedInv?.id} ·{' '}
                                {(bk.paymentMethod || linkedInv?.paymentMethod || '—').replace('_', ' ')}
                                {bk.promoCode ? ` · ${bk.promoCode}` : ''}
                              </span>
                            )}
                            <DeliveryPointLink point={bk.deliveryPoint} />
                            {bk.relatedBookingId && (
                              <span className="text-xs text-brand inline-flex items-center gap-1 mt-1 font-medium">
                                <Link2 className="w-3 h-3" />
                                {t('Бронирование:', 'Linked to booking:')} {bk.relatedBookingId}
                              </span>
                            )}
                          </div>
                          <div className="text-left sm:text-right">
                            <span className="font-mono font-bold text-sm text-ink tabular-nums block">
                              {formatPrice(bk.totalAmount)} {currency}
                            </span>
                            <span
                              className={`text-xs font-semibold block ${
                                bk.status === 'pending'
                                  ? 'text-ochre'
                                  : bk.status === 'cancelled'
                                    ? 'text-danger'
                                    : 'text-confirmed'
                              }`}
                            >
                              {humanizeStatus(bk.status)}
                            </span>
                            {linkedInv && (
                              <span
                                className={`text-xs font-semibold uppercase tracking-wide block ${
                                  linkedInv.status === 'unpaid'
                                    ? 'text-danger'
                                    : linkedInv.status === 'refunded'
                                      ? 'text-brand'
                                      : linkedInv.status === 'paid'
                                        ? 'text-confirmed'
                                        : 'text-ochre'
                                }`}
                              >
                                {t('Счёт:', 'Invoice:')} {enumLabel(invoiceReportingStatus(linkedInv), t)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Arrival Concierge Timeline Checklist for Active/Upcoming Property Stays */}
                        {isPropertyStay && bk.status !== 'cancelled' && bk.status !== 'completed' && (
                          <div className="p-2.5 rounded-ctl bg-white border border-line space-y-1.5">
                            <span className="text-xs font-semibold text-ink block">
                              {t('План прилёта и заселения', 'Arrival Concierge Readiness')}
                            </span>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                              <div className="flex items-center gap-1.5">
                                <CheckCircle
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    hasTransferBooked ? 'text-confirmed' : 'text-subtle'
                                  }`}
                                />
                                <span className={hasTransferBooked ? 'text-confirmed font-medium' : 'text-muted'}>
                                  {hasTransferBooked
                                    ? t('Трансфер заказан', 'Transfer Booked')
                                    : t('Трансфер не выбран', 'No Transfer Yet')}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <CheckCircle
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    hasCleaningBooked ? 'text-confirmed' : 'text-subtle'
                                  }`}
                                />
                                <span className={hasCleaningBooked ? 'text-confirmed font-medium' : 'text-muted'}>
                                  {hasCleaningBooked
                                    ? t('Клининг заказан', 'Cleaning Booked')
                                    : t('Уборка не заказана', 'Prep Optional')}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <CheckCircle
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    passportReady ? 'text-confirmed' : 'text-ochre'
                                  }`}
                                />
                                <span className={passportReady ? 'text-confirmed font-medium' : 'text-ochre'}>
                                  {passportReady
                                    ? t('Паспорт для TM30 готов', 'TM30 Passport Ready')
                                    : t('Нужен паспорт', 'Need Passport (KYC)')}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}

                        {isPayingHere && linkedInv && onSettleInvoice && (
                          <div className="p-3.5 bg-white border border-brand/30 rounded-card space-y-3">
                            <CheckoutSettlementPanel
                              tone="light"
                              grossAmountUsd={linkedInv.amount}
                              paymentMethod={settleMethod === 'manager_invoice' ? 'card' : settleMethod}
                              onChangePaymentMethod={setSettleMethod}
                              allowDeferredInvoice={false}
                              hidePromoInput
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setPayingInvoiceBookingId(null)}
                                className="px-3 py-1.5 border border-ink/[0.14] rounded-ctl text-muted cursor-pointer"
                              >
                                {t('Отмена', 'Cancel')}
                              </button>
                              <button
                                type="button"
                                disabled={settlingInvoiceId === linkedInv.id}
                                onClick={async () => {
                                  setBookingActionMsg(null);
                                  setSettlingInvoiceId(linkedInv.id);
                                  try {
                                    const methodToUse =
                                      settleMethod === 'manager_invoice' ? 'card' : settleMethod;
                                    const res = await verifyAndConfirmPayment({
                                      grossAmountUsd: linkedInv.amount,
                                      paymentMethod: methodToUse,
                                      itemTitle: bk.stayTitle,
                                      customerEmail: profile.email,
                                      referenceType: 'invoice_settlement',
                                    });
                                    await onSettleInvoice({
                                      invoice: linkedInv,
                                      paymentMethod: res.paymentMethod,
                                      paymentReference: res.paymentReference,
                                      receiptNumber: res.receiptNumber,
                                    });
                                    setPayingInvoiceBookingId(null);
                                    setBookingActionMsg({
                                      type: 'ok',
                                      text: t(
                                        `Счёт оплачен (${res.receiptNumber}).`,
                                        `Invoice paid (${res.receiptNumber}).`
                                      ),
                                    });
                                  } catch (err) {
                                    setBookingActionMsg({
                                      type: 'err',
                                      text:
                                        err instanceof Error
                                          ? err.message
                                          : t('Не удалось оплатить счёт. Попробуйте ещё раз.', 'Invoice payment failed.'),
                                    });
                                  } finally {
                                    setSettlingInvoiceId(null);
                                  }
                                }}
                                className="px-3.5 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-50"
                              >
                                {settlingInvoiceId === linkedInv.id
                                  ? t('Оплачиваем…', 'Settling...')
                                  : t('Подтвердить оплату', 'Confirm Online Payment')}
                              </button>
                            </div>
                          </div>
                        )}

                        {isCancellingHere && onCancelBooking && (
                          <div className="p-3 bg-white border border-danger/35 rounded-card space-y-2.5">
                            <span className="font-semibold text-danger block">
                              {cancelCheckout ? t(
                                'Отменить все заказы, которые входят в этот платёж? Если вы уже перевели деньги, обратитесь в поддержку.',
                                'Cancel all orders in this checkout? If you already sent money, contact support instead.'
                              ) : linkedInv?.status === 'escrow'
                                ? t(
                                    'Отменить бронирование и вернуть деньги?',
                                    'Cancel reservation and request a refund?'
                                  )
                                : t('Отменить бронирование?', 'Confirm booking cancellation?')}
                            </span>
                            <input
                              type="text"
                              value={cancelReason}
                              onChange={(e) => setCancelReason(e.target.value)}
                              placeholder={t('Причина отмены (по желанию)', 'Cancellation reason (optional)...')}
                              className="w-full p-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setCancellingBookingId(null)}
                                className="px-3 py-1 border border-ink/[0.14] rounded-ctl text-muted cursor-pointer"
                              >
                                {t('Назад', 'Keep Booking')}
                              </button>
                              <button
                                type="button"
                                disabled={submittingCancelId === bk.id}
                                onClick={async () => {
                                  setBookingActionMsg(null);
                                  setSubmittingCancelId(bk.id);
                                  try {
                                    await onCancelBooking({
                                      booking: bk,
                                      invoice: linkedInv,
                                      reason: cancelReason.trim() || undefined,
                                    });
                                    setCancellingBookingId(null);
                                    setCancelReason('');
                                    setBookingActionMsg({
                                      type: 'ok',
                                      text: cancelCheckout ? t('Заказы этого платежа отменены.', 'Orders in this checkout cancelled.')
                                        : linkedInv?.status !== 'escrow' ? t('Бронирование отменено.', 'Booking cancelled.') : t(
                                        'Бронирование отменено. Статус возврата можно проверить в списке бронирований.',
                                        'Booking cancelled and refund ledger entry recorded.'
                                      ),
                                    });
                                  } catch (err) {
                                    setBookingActionMsg({
                                      type: 'err',
                                      text:
                                        err instanceof Error
                                          ? err.message
                                          : t('Не удалось отменить бронь.', 'Cancellation failed.'),
                                    });
                                  } finally {
                                    setSubmittingCancelId(null);
                                  }
                                }}
                                className="px-3 py-1 bg-danger hover:bg-danger text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-50"
                              >
                                {submittingCancelId === bk.id
                                  ? t('Отменяем…', 'Cancelling...')
                                  : cancelCheckout ? t('Отменить все заказы платежа', 'Cancel all orders in this checkout')
                                  : linkedInv?.status === 'escrow' ? t('Да, отменить и вернуть', 'Confirm Cancel & Refund')
                                  : t('Да, отменить', 'Confirm cancellation')}
                              </button>
                            </div>
                          </div>
                        )}

                        <GuestVoucher order={bk} invoice={linkedInv} user={profile.userId}/>
                        {existingRev && (
                          <div className="p-2.5 rounded-ctl bg-confirmed-50 border border-confirmed/25 text-ink">
                            <span className="font-semibold text-confirmed inline-flex items-center gap-1">
                              <Star className="w-3 h-3 fill-gold text-gold" />
                              {existingRev.rating}/5 · {t('Ваш отзыв', 'Your Verified Review')}
                            </span>
                            <p className="mt-0.5 text-body">{existingRev.comment}</p>
                          </div>
                        )}

                        {isReviewOpen && canReview && onCreateReview && !existingRev && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (reviewComment.trim().length < 3) return;
                              setSubmittingReview(true);
                              try {
                                await onCreateReview({
                                  targetType: isPropertyStay ? 'property' : 'experience',
                                  targetId: bk.stayId,
                                  targetTitle: bk.stayTitle,
                                  destinationId: bk.destinationId,
                                  referenceType: 'booking',
                                  referenceId: bk.id,
                                  rating: reviewRating,
                                  comment: reviewComment.trim(),
                                });
                                setReviewFormTargetId(null);
                                setReviewComment('');
                                setReviewRating(5);
                              } finally {
                                setSubmittingReview(false);
                              }
                            }}
                            className="p-3 bg-white border border-line rounded-card space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink">
                                {t('Оценка проживания / программы', 'Rate Your Experience')}
                              </span>
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setReviewRating(n)}
                                    className="p-0.5 cursor-pointer"
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        n <= reviewRating
                                          ? 'fill-gold text-gold'
                                          : 'text-subtle'
                                      }`}
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>
                            <textarea
                              rows={2}
                              required
                              minLength={3}
                              value={reviewComment}
                              onChange={(e) => setReviewComment(e.target.value)}
                              placeholder={t('Расскажите, как всё прошло', 'Share honest feedback (min 3 chars)...')}
                              className="w-full p-2 bg-mist border border-line rounded-ctl text-ink"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setReviewFormTargetId(null)}
                                className="px-3 py-1 border border-line rounded-ctl text-muted cursor-pointer"
                              >
                                {t('Отмена', 'Cancel')}
                              </button>
                              <button
                                type="submit"
                                disabled={submittingReview || reviewComment.trim().length < 3}
                                className="px-3 py-1 bg-brand text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-50"
                              >
                                {submittingReview ? t('Публикуем…', 'Submitting...') : t('Опубликовать отзыв', 'Submit Review')}
                              </button>
                            </div>
                          </form>
                        )}

                        <div className="pt-2.5 border-t border-ink/[0.06] flex flex-wrap gap-2">
                          {offlineOrder && linkedInv && !linkedInv.cancelledAt && linkedInv.status === 'unpaid' && (
                            <span className="break-all">
                              {t('Ждём подтверждения оплаты. Если обратитесь в поддержку, сообщите номер платежа', 'Awaiting payment confirmation. Payment reference for support')} · {linkedInv.paymentReference}
                            </span>
                          )}
                          {offlineOrder && linkedInv?.status === 'escrow' && !isAdmin && (
                            <span>{t('Для отмены оплаченной брони обратитесь в поддержку.', 'Contact support to cancel a paid booking.')}</span>
                          )}
                          {availableRails.card && !offlineOrder && linkedInv && !linkedInv.cancelledAt && linkedInv.status === 'unpaid' && onSettleInvoice && (
                            <button
                              type="button"
                              onClick={() => {
                                setSettleMethod('card');
                                setPayingInvoiceBookingId(isPayingHere ? null : bk.id);
                              }}
                              className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <CreditCard className="w-3 h-3" />
                              <span>{t('Оплатить счёт сейчас', 'Pay Invoice Now')}</span>
                            </button>
                          )}
                          {linkedInv && canDownloadBookingReceipt(bk, linkedInv, profile.userId) && (
                            <button
                              type="button"
                              onClick={() => handleDownloadBookingReceipt(bk, linkedInv)}
                              className="px-3 py-1.5 bg-white hover:border-brand border border-line rounded-ctl text-ink font-medium cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <Download className="w-3 h-3 text-brand" />
                              <span>{t('Чек', 'Receipt')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateAction?.({
                                tab: 'services',
                                serviceCategory: 'transfer',
                                relatedBookingId: bk.id,
                              })
                            }
                            className="px-3 py-1.5 bg-white hover:border-brand border border-line rounded-ctl text-ink font-medium cursor-pointer transition-colors whitespace-nowrap"
                          >
                            {t('Добавить трансфер', 'Add Airport Pickup')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateAction?.({
                                tab: 'services',
                                serviceCategory: 'cleaning',
                                relatedBookingId: bk.id,
                              })
                            }
                            className="px-3 py-1.5 bg-white hover:border-brand border border-line rounded-ctl text-ink font-medium cursor-pointer transition-colors whitespace-nowrap"
                          >
                            {t('Заказать клининг', 'Order Cleaning / Prep')}
                          </button>
                          {canCancel && !isCancellingHere && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelReason('');
                                setCancellingBookingId(bk.id);
                              }}
                              className="px-3 py-1.5 bg-white hover:border-danger border border-danger/35 text-danger font-medium rounded-ctl cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>{t('Отменить', 'Cancel')}</span>
                            </button>
                          )}
                          {canReview && !existingRev && !isReviewOpen && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewFormTargetId('booking:'+bk.id);
                                setReviewRating(5);
                                setReviewComment('');
                              }}
                              className="px-3 py-1.5 bg-white hover:border-gold border border-gold/40 text-ochre font-semibold rounded-ctl cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <Star className="w-3 h-3" />
                              <span>{t('Оставить отзыв', 'Leave Review')}</span>
                            </button>
                          )}
                          {onOpenSos && (
                            <button
                              type="button"
                              onClick={onOpenSos}
                              className="px-3 py-1.5 bg-danger-50 hover:bg-danger-50 text-danger font-medium rounded-ctl cursor-pointer transition-colors whitespace-nowrap"
                            >
                              {t('Экстренная помощь', 'Emergency help')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active 24/7 SOS Requests */}
            {activeSos.length > 0 && (
              <div className="bg-white border border-danger/30 rounded-card p-6 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-card text-ink flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-danger" />
                    <span>
                      {t(`Экстренные обращения (${activeSos.length})`, `Active Assistance Requests (${activeSos.length})`)}
                    </span>
                  </h3>
                  {onOpenSos && (
                    <button
                      type="button"
                      onClick={onOpenSos}
                      className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                    >
                      {t('Открыть детали', 'Open Dispatch Details')}
                    </button>
                  )}
                </div>
                <div className="space-y-2.5">
                  {activeSos.map((req) => (
                    <div
                      key={req.id} id={'help-'+req.id} tabIndex={-1}
                      className="bg-mist border border-line rounded-card p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold text-ink capitalize block">
                          {enumLabel(req.category, t)} · {req.locationText}
                        </span>
                        <span className="text-muted">
                          {req.assignedStaffName
                            ? t(`Назначен специалист: ${req.assignedStaffName}`, `Assigned specialist: ${req.assignedStaffName}`)
                            : t(`Обратный звонок до ${req.slaTargetMinutes} мин`, `Target callback under ${req.slaTargetMinutes} min`)}
                        </span>
                      </div>
                      <span className="text-ochre font-semibold">
                        {humanizeStatus(req.status)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Scheduled Services & Experiences */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-line rounded-card p-6 space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-card text-ink">
                    {t(`Мои услуги (${myTickets.length})`, `Scheduled Services (${myTickets.length})`)}
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {t(
                      'Бытовые услуги, Fast Track, юристы и трансферы.',
                      'Home care, fast-track, legal & airport transfers.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateAction?.({ tab: 'services' })}
                  className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  {t('Заказать услугу', 'Order Service')}
                </button>
              </div>

              {myTickets.length === 0 ? (
                <div className="p-8 border border-dashed border-ink/[0.14] bg-mist/70 rounded-card text-center space-y-2 text-xs">
                  <Wrench className="w-6 h-6 text-subtle mx-auto" />
                  <p className="text-muted">
                    {t(
                      'Заказанных услуг и трансферов пока нет.',
                      'No home care, transfer, or specialist requests scheduled yet.'
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {myTickets.map((tk) => {
                    const existingTicketRev = myReviewByRef.get('service_ticket:'+tk.id);
                    const isTicketReviewOpen = reviewFormTargetId === 'service_ticket:'+tk.id;
                    return (
                      <div
                        key={tk.id} id={'ticket-'+tk.id} tabIndex={-1}
                        className="bg-mist border border-line rounded-card p-4 space-y-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-semibold text-sm text-ink block">
                              {tk.providerName}
                            </span><button type="button" className="block text-brand underline min-h-11" onClick={()=>openCenter('serviceTickets:'+tk.id)}>{t('Возникла проблема?','Report an issue')}</button>
                            <span className="text-muted capitalize">
                              {enumLabel(tk.category, t)} ·{' '}
                              <span className="font-mono tabular-nums">{tk.dateScheduled}</span>
                            </span>
                            <DeliveryPointLink point={tk.deliveryPoint} />
                            {tk.relatedBookingId && (
                              <span className="text-xs text-brand inline-flex items-center gap-1 mt-1 font-medium">
                                <Link2 className="w-3 h-3" />
                                {t('К броне:', 'Linked booking:')} {tk.relatedBookingId}
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-bold text-ink tabular-nums">
                            {formatPrice(tk.price)} {currency}
                          </span>
                        </div>

                        <GuestVoucher order={tk} invoice={myInvoices.find(i => i.referenceId === tk.id && i.billingType === 'service')} user={profile.userId}/>
                        {existingTicketRev && (
                          <div className="p-2.5 rounded-ctl bg-confirmed-50 border border-confirmed/25 text-ink">
                            <span className="font-semibold text-confirmed inline-flex items-center gap-1">
                              <Star className="w-3 h-3 fill-gold text-gold" />
                              {existingTicketRev.rating}/5 · {t('Ваш отзыв', 'Your Review')}
                            </span>
                            <p className="mt-0.5 text-body">{existingTicketRev.comment}</p>
                          </div>
                        )}

                        {isTicketReviewOpen && tk.status === 'completed' && onCreateReview && !existingTicketRev && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (reviewComment.trim().length < 3) return;
                              setSubmittingReview(true);
                              try {
                                await onCreateReview({
                                  targetType: 'service',
                                  targetId: tk.providerId,
                                  targetTitle: tk.providerName,
                                  destinationId: tk.destinationId,
                                  referenceType: 'service_ticket',
                                  referenceId: tk.id,
                                  rating: reviewRating,
                                  comment: reviewComment.trim(),
                                });
                                setReviewFormTargetId(null);
                                setReviewComment('');
                                setReviewRating(5);
                              } finally {
                                setSubmittingReview(false);
                              }
                            }}
                            className="p-3 bg-white border border-line rounded-card space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink">
                                {t('Оцените качество услуги', 'Rate Service Quality')}
                              </span>
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setReviewRating(n)}
                                    className="p-0.5 cursor-pointer"
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        n <= reviewRating
                                          ? 'fill-gold text-gold'
                                          : 'text-subtle'
                                      }`}
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>
                            <textarea
                              rows={2}
                              required
                              minLength={3}
                              value={reviewComment}
                              onChange={(e) => setReviewComment(e.target.value)}
                              placeholder={t('Напишите отзыв о специалисте...', 'Review the specialist...')}
                              className="w-full p-2 bg-mist border border-line rounded-ctl text-ink"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setReviewFormTargetId(null)}
                                className="px-2.5 py-1 border border-line rounded-ctl text-muted cursor-pointer"
                              >
                                {t('Отмена', 'Cancel')}
                              </button>
                              <button
                                type="submit"
                                disabled={submittingReview || reviewComment.trim().length < 3}
                                className="px-3 py-1 bg-brand text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-50"
                              >
                                {submittingReview ? t('Сохраняем…', 'Saving...') : t('Отправить', 'Submit')}
                              </button>
                            </div>
                          </form>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-ink/[0.06]">
                          <div className="flex flex-wrap gap-2">
                            {onCompleteTicket ? (
                              <ServiceFulfillment
                                ticket={tk}
                                invoice={myInvoices.find(i => i.referenceId === tk.id && i.billingType === 'service')}
                                currentUid={profile.userId}
                                isAdmin={false}
                                t={t}
                                onCompleteTicket={onCompleteTicket}
                                onCancel={onReleaseOrRefundInvoice ? invoice => onReleaseOrRefundInvoice({ invoice, nextStatus: 'refunded' }) : undefined}
                              />
                            ) : <span>{humanizeStatus(tk.status)}</span>}
                            {tk.status === 'completed' &&
                              onCreateReview &&
                              !existingTicketRev &&
                              !isTicketReviewOpen && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewFormTargetId('service_ticket:'+tk.id);
                                    setReviewRating(5);
                                    setReviewComment('');
                                  }}
                                  className="px-3 py-1 bg-white border border-gold/40 text-ochre font-semibold rounded-ctl cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Star className="w-3 h-3" />
                                  <span>{t('Оставить отзыв', 'Review')}</span>
                                </button>
                              )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MY ENQUIRIES & QUESTIONS */}
      {hubTab === 'enquiries' && (
        <div className="space-y-6">
          <div className="bg-white border border-line rounded-card p-6 space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-card text-ink flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-brand" />
                  <span>
                    {t(
                      `Мои вопросы и заявки (${myEnquiries.length})`,
                      `My Property Questions & Service Enquiries (${myEnquiries.length})`
                    )}
                  </span>
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  {t(
                    `По вопросам о заказах напишите консьержу здесь или в WhatsApp ${ADMIN_WHATSAPP_DISPLAY}.`,
                    `Message our concierge here or on WhatsApp ${ADMIN_WHATSAPP_DISPLAY} about your order.`
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={buildAdminWhatsAppUrl(`Hello! Following up from My Hub (${profile.name}).`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-confirmed-50 hover:bg-confirmed-50 border border-confirmed/30 text-confirmed rounded-ctl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                </a>
                {HAS_PUBLIC_CONTACT_EMAIL && <a
                  href={buildAdminMailtoUrl(`Client Follow-Up (${profile.name})`, `Hello,\n\nClient: ${profile.name} (${profile.email})`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-mist hover:bg-wash border border-ink/[0.14] text-ink rounded-ctl text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5 text-brand" />
                  <span>{PUBLIC_CONTACT_EMAIL}</span>
                </a>}
              </div>
            </div>

            {myEnquiries.length === 0 ? (
              <div className="p-8 border border-dashed border-ink/[0.14] bg-mist/70 rounded-card text-center space-y-3 text-xs">
                <MessageSquare className="w-7 h-7 text-subtle mx-auto" />
                <p className="text-muted">
                  {t(
                    'Здесь появятся ваши вопросы о жилье и услугах, а также ответы на них.',
                    'You have not submitted any property questions or service enquiries yet.'
                  )}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateAction?.({ tab: 'stays' })}
                    className="px-4 py-2 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer transition-colors"
                  >
                    {t('Смотреть недвижимость', 'Browse Real Estate')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAction?.({ tab: 'services' })}
                    className="px-4 py-2 bg-white border border-ink/[0.14] hover:border-brand text-ink font-semibold rounded-ctl cursor-pointer transition-colors"
                  >
                    {t('Заказать услугу', 'Request a Service')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 items-start gap-4 text-sm">
                {myEnquiries.map((enq) => {
                  const booking=myBookings.find(b=>b.id===enq.relatedBookingId)
                  const locked=protectedThread(enq)
                  const label=guestSubject(enq.subjectTitle,t)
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
                                  senderName: t('Консьерж', 'Concierge'),
                                  text: enq.adminReply,
                                  sentAtText: enq.createdAtText || '',
                                },
                              ]
                            : []),
                        ];
                  return (
                    <div
                      key={enq.id} id={'thread-'+enq.id} tabIndex={-1}
                      className={'min-w-0 [overflow-wrap:anywhere] '+(target===enq.id?'ring-2 ring-brand ':'')+'bg-mist border border-line rounded-card p-4 space-y-2.5'}
                    >
                      {replyErrorId === enq.id && (
                        <p role="alert" className="text-danger">{t('Не удалось сохранить. Проверьте соединение и статус обращения.', 'Could not save. Check your connection and the case status.')}</p>
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1 text-xs">
                            <span className="text-ochre capitalize font-semibold">
                              {enumLabel(enq.enquiryType, t)}
                            </span>
                            {enq.situationCategory && (
                              <>
                                <span className="text-subtle">·</span>
                                <span className="text-brand font-medium capitalize">
                                  {enq.situationCategory.replace(/_/g, ' ')}
                                </span>
                              </>
                            )}
                            {enq.propertyCode && (
                              <>
                                <span className="text-subtle">·</span>
                                <span className="font-mono font-semibold text-brand">
                                  ID: {enq.propertyCode}
                                </span>
                              </>
                            )}
                          </div>
                          <span className="font-semibold text-sm text-ink block">
                            {label}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-semibold max-w-[45%] ${
                            (enq.status === 'replied' || locked)
                              ? 'text-confirmed'
                              : enq.status === 'closed'
                                ? 'text-muted'
                                : 'text-ochre'
                          }`}
                        >
                          {threadState(enq,t)}
                        </span>
                      </div>

                      <div className="rounded-card bg-white p-3 text-sm space-y-1">
                        <p className="text-xs text-muted">{t('Номер обращения','Enquiry ID')} · <span title={enq.id}>{enq.id.length>20?enq.id.slice(-10):enq.id}</span></p>
                        {booking && <button type="button" className="text-brand min-h-11 underline font-semibold text-left" onClick={()=>{
                          setHubTab('trips')
                          requestAnimationFrame(()=>{
                            const node=document.getElementById('booking-'+booking.id)
                            node?.focus({preventScroll:true})
                            node?.scrollIntoView({block:'center'})
                          })
                        }}>{t('Связанная бронь','Linked booking')} · {booking.stayTitle} · {humanizeStatus(booking.status)} →</button>}
                        {locked ? <p>{t('Чтобы изменить или отменить бронь, напишите консьержу. Сообщение само по себе не отменяет бронь.','Message the concierge to request changes or cancellation. Sending a message does not cancel your booking.')}</p>
                        : enq.status==='closed'?<p>{t('Переписка завершена. Статус брони проверяйте отдельно.','Conversation closed. Check booking status separately.')}</p>
                        : ['rental_booking','booking_inquiry','experience_enquiry','service_enquiry'].includes(enq.enquiryType)&&<p>{t('Статус обращения не подтверждает бронь. Проверьте ответ и условия заказа.','Enquiry status does not confirm a booking. Check the reply and order terms.')}</p>}
                      </div>
                      <ExperienceTerms row={enq} role="guest"/>
                      <ResortRequest row={enq} t={t}
                        hasTransfer={hasStayTransfer(myTickets, enq.relatedBookingId || `stay_${enq.id}`) ||
                          myEnquiries.some(other=>other.relatedBookingId===(enq.relatedBookingId || `stay_${enq.id}`)&&
                            other.status!=='closed'&&isAirportRequest(other))}/>
                      {(enq.unitName || enq.checkInDate || enq.relatedBookingId) && (
                        <p className="font-mono text-xs text-muted">
                          {enq.unitName ? `${enq.unitName}` : ''}
                          {enq.checkInDate
                            ? `${enq.unitName ? ' · ' : ''}${enq.checkInDate}${enq.checkOutDate ? ` → ${enq.checkOutDate}` : ''}`
                            : ''}
                          {enq.guests ? ` · ${enq.guests} ${t('гост.', 'guests')}` : ''}
                          {enq.relatedBookingId
                            ? `${enq.unitName || enq.checkInDate ? ' · ' : ''}${t('Бронь', 'Booking')} ${enq.relatedBookingId}`
                            : ''}
                        </p>
                      )}

                      <div role="log" aria-label={label} tabIndex={0} className="space-y-2 max-h-80 overflow-y-auto pr-1 focus-visible:ring-2 focus-visible:ring-brand">
                        {thread.map((msg, idx) => (
                          <div
                            key={`${enq.id}_m_${idx}`}
                            className={`p-2.5 rounded-card border ${
                              msg.senderRole === 'client'
                                ? 'bg-white border-line text-ink'
                                : 'bg-confirmed-50 border-confirmed/25 text-ink'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide">
                              <span
                                className={
                                  msg.senderRole === 'client' ? 'text-muted' : 'text-confirmed'
                                }
                              >
                                {msg.senderRole==='client'?t('Вы','You'):msg.senderRole==='partner'?t('Партнёр','Partner'):'myUNO · '+t('Консьерж','Concierge')}
                              </span>
                              {msg.sentAtText && (
                                <span className="whitespace-nowrap tabular-nums text-subtle">{msg.sentAtText}</span>
                              )}
                            </div>
                            <p className="mt-0.5 leading-relaxed text-body whitespace-pre-wrap">{guestTableText(enq,msg.text,t)}<LocalTranslation text={msg.text}/></p>
                            <MessageAttachments items={msg.attachments} />
                          </div>
                        ))}
                      </div>

                      {onAppendEnquiryMessage && enq.status !== 'closed' && (
                        <div className="pt-2 border-t border-line space-y-2">
                          <div className="grid grid-cols-[minmax(0,1fr)_minmax(44px,auto)_auto] items-start gap-1.5 [&>span]:max-w-20 [&>span]:break-words [&>span>button]:min-h-11 [&>span>button]:justify-center">
                            <input
                              type="text"
                              maxLength={1000}
                              disabled={sendingReplyEnqId === enq.id}
                              value={clientReplyByEnq[enq.id] || ''}
                              onChange={(e) =>
                                setClientReplyByEnq({
                                  ...clientReplyByEnq,
                                  [enq.id]: e.target.value,
                                })
                              }
                              aria-label={t('Ваш ответ','Your reply')} placeholder={t('Ответ…', 'Reply…')}
                              className="w-full min-w-0 min-h-11 text-base px-2 py-1.5 bg-white border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                            />
                            <AttachToCaseButton
                              enquiryId={enq.id}
                              onSend={(text, attachments) => onAppendEnquiryMessage({ enquiryId: enq.id, text, attachments })}
                            />
                            <button
                              type="button"
                              disabled={
                                sendingReplyEnqId !== null ||
                                !(clientReplyByEnq[enq.id] || '').trim()
                              }
                              onClick={async () => {
                                const text = (clientReplyByEnq[enq.id] || '').trim();
                                if (!text) return;
                                setSendingReplyEnqId(enq.id);
                                setReplyErrorId(null);
                                try {
                                  await onAppendEnquiryMessage({ enquiryId: enq.id, text });
                                  setClientReplyByEnq(prev => ({ ...prev, [enq.id]: '' }));
                                } catch {
                                  setReplyErrorId(enq.id);
                                } finally {
                                  setSendingReplyEnqId(null);
                                }
                              }}
                              className="min-w-11 justify-center min-h-11 text-sm px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Send aria-hidden className="w-4 h-4" />
                              <span className="sr-only sm:not-sr-only">{t('Отправить', 'Send')}</span>
                            </button>
                          </div>
                          {!locked&&<div className="flex justify-end">
                            <button
                              type="button"
                              disabled={sendingReplyEnqId !== null}
                              onClick={async () => {
                                setSendingReplyEnqId(enq.id);
                                setReplyErrorId(null);
                                try {
                                  await onAppendEnquiryMessage({
                                    enquiryId: enq.id,
                                    text: t('Вопрос решён.', 'Marked resolved by client.'),
                                    nextStatus: 'closed',
                                  });
                                } catch {
                                  setReplyErrorId(enq.id);
                                } finally {
                                  setSendingReplyEnqId(null);
                                }
                              }}
                              className="text-xs text-muted hover:text-ink underline cursor-pointer"
                            >
                              {t('Закрыть запрос', 'Mark Resolved & Close')}
                            </button>
                          </div>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {hubTab === 'purchase' && <div className="space-y-6"><div id="my-purchase-detail" tabIndex={-1} className="scroll-mt-32">
        <BuyerDealRoom requested={requestedPurchase} onOpenProject={onOpenBuyerProject} />
      </div>
          {/* Active Property Acquisition Inquiries */}
          <div className="bg-white border border-line rounded-card p-6 space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
            <div className="flex items-center justify-between">
              <h3 className="text-card text-ink flex items-center gap-2">
                <Building2 className="w-4 h-4 text-brand" />
                <span>
                  {t(
                    `Заявки на покупку и просмотры (${myInquiries.length})`,
                    `Property Viewing & Purchase Inquiries (${myInquiries.length})`
                  )}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateAction?.({ tab: 'investments' })}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                {t('Выбрать недвижимость', 'Browse properties')}
              </button>
            </div>
            {myInquiries.length === 0 ? (
              <p className="text-xs text-muted">
                {t(
                  'У вас пока нет активных заявок на покупку недвижимости.',
                  'No property purchase or developer viewing requests submitted yet.'
                )}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {myInquiries.map((inq) => (
                  <div
                    key={inq.id} id={'purchase-'+inq.id} tabIndex={-1}
                    className="bg-mist border border-line rounded-card p-4 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-sm text-ink">
                        {inq.propertyTitle}
                      </span>
                      <span className="text-ochre font-semibold">
                        {humanizeStatus(inq.status)}
                      </span>
                    </div>
                    <p className="font-mono text-muted tabular-nums">
                      {t('Бюджет', 'Budget')} {formatPrice(inq.customBudget)}
                    </p>
                    <button type="button" className="min-h-11 text-brand font-semibold underline" onClick={()=>{
                      showPurchase({inquiryId:inq.id})
                      const room=document.getElementById('my-purchase-detail')
                      room?.focus({preventScroll:true})
                      room?.scrollIntoView({block:'start'})
                    }}>{t('Проверить связанную сделку','View linked purchase')}</button>
                    {purchaseNotes(inq.notes) && <p className="text-muted italic">{purchaseNotes(inq.notes)}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>}

      {/* TAB 3: SAVED HOMES & PURCHASE INQUIRIES */}
      {hubTab === 'saved' && (
        <div className="space-y-8">
          {otherSaved.map(item=><div key={item.kind+item.id} className="rounded-card bg-white p-4 border border-line">
            <p className="font-semibold break-words">{item.title||t('Предложение недоступно','Listing unavailable')}</p>
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <button type="button" className="min-h-11 text-brand underline" onClick={()=>onNavigateAction?.({tab:item.kind,search:item.title||undefined})}>
                {item.kind==='services'?t('Перейти к услугам','Browse services'):t('Перейти к впечатлениям','Browse experiences')}
              </button>
              <button type="button" className="min-h-11 underline" onClick={item.remove}>{t('Убрать из избранного','Remove from saved')}</button>
            </div>
          </div>)}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-card text-ink">
                  {t(`Избранные объекты (${savedTotal})`, `Saved Wishlist Homes (${savedTotal})`)}
                </h3>
                <p className="text-xs text-muted">
                  {t(
                    'Сравните жильё, которое вы добавили в избранное.',
                    'Compare shortlisted villas, condos, and resorts side by side.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateAction?.({ tab: 'stays' })}
                className="text-xs font-semibold text-brand inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>{t('Больше объектов', 'Explore More Homes')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {savedTotal === 0 ? (
              <div className="bg-white border border-dashed border-ink/[0.14] rounded-card p-10 text-center space-y-3 text-xs">
                <Heart className="w-7 h-7 text-subtle mx-auto" />
                <p className="text-muted">
                  {t(
                    'Нажмите на сердце в карточке, чтобы добавить жильё в избранное.',
                    'Tap the heart icon on any residence or villa to save it to your shortlist.'
                  )}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {savedComplexes.map((prop) => (
                  <div
                    key={prop.id}
                    className="bg-white border border-line rounded-card overflow-visible flex flex-col justify-between shadow-[0_2px_12px_rgba(20,23,26,0.03)]"
                  >
                    <div>
                      <div className="aspect-[4/3] relative bg-wash overflow-hidden rounded-t-2xl">
                        <PropertyMedia
                          id={prop.id}
                          photos={[...(Array.isArray(prop.galleryImages) ? prop.galleryImages : []), prop.image]}
                          title={prop.title}
                          area={areaLabel(prop.area,t)}
                          destinationId={prop.destinationId}
                          className="w-full h-full object-cover"
                        />
                        {onToggleSave && (
                          <button
                            type="button"
                            onClick={() => onToggleSave(prop.id)}
                            aria-label={t('Убрать из избранного', 'Remove from wishlist')}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center cursor-pointer shadow-xs"
                          >
                            <Heart className="w-4 h-4 fill-danger text-danger" />
                          </button>
                        )}
                      </div>
                      <div className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted">
                          <span>
                            {areaLabel(prop.area,t)} · {prop.propertyClass}
                          </span>
                          <span className="font-mono text-xs font-semibold text-ochre">
                            {getPropertyDisplayCode(prop)}
                          </span>
                        </div>
                        <h4 className="text-subhead text-ink">
                          {prop.title}
                        </h4>
                        <InstantPriceConverter
                          usdAmount={
                            prop.minPricePerNight > 0
                              ? prop.minPricePerNight
                              : prop.minPricePerMonth > 0
                                ? prop.minPricePerMonth
                                : prop.minSalePrice
                          }
                          suffix={
                            prop.minPricePerNight > 0
                              ? t('/ ночь', '/night')
                              : prop.minPricePerMonth > 0
                                ? t('/ мес', '/mo')
                                : ''
                          }
                          compact
                          tone="light"
                          priceClassName="font-mono font-bold text-sm text-ink tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="px-4 pb-4">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenProject ? onOpenProject(prop.id) : onNavigateAction?.({ tab: 'stays' })
                        }
                        className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-ctl cursor-pointer transition-colors"
                      >
                        {t('Открыть проект', 'Open Project & Units')}
                      </button>
                    </div>
                  </div>
                ))}

                {savedStays.map((st) => (
                  <div
                    key={st.id}
                    className="bg-white border border-line rounded-card overflow-visible flex flex-col justify-between shadow-[0_2px_12px_rgba(20,23,26,0.03)]"
                  >
                    <div>
                      <div className="aspect-[4/3] relative bg-wash overflow-hidden rounded-t-2xl">
                        <PropertyMedia
                          id={st.id}
                          photos={[st.image]}
                          title={st.title}
                          area={areaLabel(st.area,t)}
                          destinationId={st.destinationId}
                          className="w-full h-full object-cover"
                        />
                        {onToggleSave && (
                          <button
                            type="button"
                            onClick={() => onToggleSave(st.id)}
                            aria-label={t('Убрать из избранного', 'Remove from wishlist')}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center cursor-pointer shadow-xs"
                          >
                            <Heart className="w-4 h-4 fill-danger text-danger" />
                          </button>
                        )}
                      </div>
                      <div className="p-4 space-y-1.5">
                        <span className="text-xs text-muted">
                          {areaLabel(st.area,t)} · {st.type.replace('_', ' ')}
                        </span>
                        <h4 className="text-subhead text-ink">
                          {st.title}
                        </h4>
                        <InstantPriceConverter
                          usdAmount={st.pricePerNight}
                          suffix={t('/ ночь', '/night')}
                          secondaryUsdAmount={st.pricePerMonth}
                          secondarySuffix={t(' / мес', '/mo')}
                          compact
                          tone="light"
                          priceClassName="font-mono font-bold text-sm text-ink tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="px-4 pb-4">
                      <button
                        type="button"
                        onClick={() => onNavigateAction?.({ tab: 'stays' })}
                        className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-ctl cursor-pointer transition-colors"
                      >
                        {t('Открыть в каталоге', 'Open in Marketplace')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>


        </div>
      )}

      {hubTab==='documents' && <>
      {/* Unified Identity, Multi-Role Switcher & KYC Status Strip */}
      <div className="bg-white border border-line rounded-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                profile.kycStatus === 'verified'
                  ? 'text-confirmed'
                  : profile.kycStatus === 'pending'
                    ? 'text-ochre'
                    : 'text-subtle'
              }`}
            />
            <div>
              <span className="text-muted block">{t('Проверка документов', 'KYC Identity Status')}</span>
              <span
                className={`font-semibold ${
                  profile.kycStatus === 'verified'
                    ? 'text-confirmed'
                    : profile.kycStatus === 'pending'
                      ? 'text-ochre'
                      : 'text-ink'
                }`}
              >
                {profile.kycStatus === 'verified'
                  ? t('Профиль подтверждён', 'Verified')
                  : profile.kycStatus === 'pending'
                    ? t('Документы на проверке', 'Documents In Review')
                    : t('Документы можно добавить по запросу', 'Add documents when requested')}
              </span>
            </div>
          </div>
        </div>

        {profile.activeRoles.length > 1 && <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted mr-1">{t('Роль:', 'Active role:')}</span>
          {profile.activeRoles.map(
            (r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRoleSwitch(r)}
                className={`px-2.5 py-1.5 rounded-ctl font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeRole === r
                    ? 'bg-brand text-white font-semibold'
                    : 'bg-mist hover:bg-wash border border-ink/[0.1] text-ink'
                }`}
              >
                {roleLabels[r] || r}
              </button>
            )
          )}
        </div>}
      </div>

      {staffTools}
      </>}
      {/* TAB 4: VISA CHECKLIST, DOCUMENT WALLET & ACCOUNT */}
      {hubTab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* LEFT: Personal Profile + Optional Host/Partner Mode */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-line p-6 rounded-card shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-brand text-white font-display font-bold text-base flex items-center justify-center rounded-card shrink-0">
                    {profile.name
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((n) => n[0].toUpperCase())
                      .join('') || 'U'}
                  </div>
                  <div>
                    <h3 className="text-card text-ink flex items-center gap-2">
                      <span>{profile.name}</span>
                      {profile.kycStatus === 'verified' && (
                        <ShieldCheck className="w-4 h-4 text-confirmed" />
                      )}
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      {profile.nationality
                        ? `${profile.nationality}`
                        : t('Укажите гражданство для подбора визы', 'Add nationality for visa tailoring')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-5 border-t border-ink/[0.06] grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-muted block mb-0.5">Email</span>
                  <span className="font-medium text-ink break-all">{profile.email}</span>
                </div>
                <div>
                  <span className="text-muted block mb-0.5">WhatsApp / {t('Телефон', 'Phone')}</span>
                  <span className="font-mono text-ink tabular-nums">
                    {profile.phone || t('Не указан', 'Not added yet')}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted block mb-0.5">{t('Предпочитаемые языки', 'Preferred languages')}</span>
                  <span className="text-ink">{profile.preferredLanguages.join(' · ')}</span>
                </div>
              </div>

              <div className="mt-5">
                {profileFeedback && (
                  <div role={profileFeedback.type === 'err' ? 'alert' : 'status'}
                    className={`mb-3 p-2.5 rounded-card border text-xs flex items-center gap-2 ${
                      profileFeedback.type === 'ok'
                        ? 'bg-confirmed-50 border-confirmed/25 text-confirmed'
                        : 'bg-danger-50 border-danger/25 text-danger'
                    }`}
                  >
                    {profileFeedback.type === 'ok' ? (
                      <CheckCircle className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{profileFeedback.text}</span>
                  </div>
                )}
                {!isEditing ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileFeedback(null);
                      markInvalidPhone(false);
                      setEditForm({
                        name: profile.name,
                        email: profile.email,
                        phone: profile.phone || '',
                        nationality: profile.nationality || '',
                        preferredLanguages: profile.preferredLanguages || ['English'],
                      });
                      setIsEditing(true);
                    }}
                    className="w-full py-2.5 px-4 bg-mist hover:bg-wash border border-line text-ink text-xs font-semibold rounded-card transition-colors cursor-pointer"
                  >
                    {t('Обновить контактные данные', 'Update Contact Details')}
                  </button>
                ) : (
                  <motion.form
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    onSubmit={handleUpdateProfile}
                    className="bg-mist p-4 rounded-card border border-line text-xs space-y-3 mt-3"
                  >
                    <div>
                      <label htmlFor="contact-name" className="text-muted block mb-1">{t('Имя и фамилия', 'Full Name')}</label>
                      <input id="contact-name" name="name" maxLength={120} autoComplete="name"
                        type="text"
                        required
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="w-full bg-white text-ink border border-ink/[0.14] p-2 min-h-11 text-base focus:border-brand rounded-ctl"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="contact-email" className="text-muted block mb-1">Email</label>
                        <input id="contact-email" name="email" maxLength={160} autoComplete="email"
                          type="email"
                          required
                          value={editForm.email}
                          onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                          className="w-full bg-white text-ink border border-ink/[0.14] p-2 min-h-11 text-base focus:border-brand rounded-ctl"
                        />
                      </div>
                      <div>
                        <label htmlFor="contact-nationality" className="text-muted block mb-1">{t('Гражданство', 'Nationality')}</label>
                        <input id="contact-nationality" name="nationality" maxLength={80} aria-describedby="nationality-hint"
                          type="text"
                          required
                          value={editForm.nationality}
                          onChange={(e) => setEditForm({ ...editForm, nationality: e.target.value })}
                          className="w-full bg-white text-ink border border-ink/[0.14] p-2 min-h-11 text-base focus:border-brand rounded-ctl"
                        />
                      <p id="nationality-hint" className="mt-1 text-muted">{t('Обязательное поле. По гражданству подбираем визовые условия.', 'Required to match visa requirements to your nationality.')}</p>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="contact-phone" className="text-muted block mb-1">WhatsApp / {t('Телефон', 'Phone')}</label>
                      <input id="contact-phone" name="phone" maxLength={40} autoComplete="tel" ref={profilePhoneInput} inputMode="tel" aria-invalid={invalidPhone} aria-describedby="contact-phone-hint"
                        type="tel"
                        value={editForm.phone}
                        onChange={(e) => {markInvalidPhone(false); setEditForm({ ...editForm, phone: e.target.value });}}
                        className="w-full bg-white text-ink border border-ink/[0.14] p-2 min-h-11 text-base focus:border-brand rounded-ctl font-mono"
                      />
                      <p id="contact-phone-hint" role={invalidPhone ? 'alert' : undefined} className={invalidPhone ? 'mt-1 text-danger' : 'mt-1 text-muted'}>
                        {invalidPhone ? t('Проверьте номер. Начните с + и кода страны, всего от 8 до 15 цифр. Можно оставить поле пустым.', 'Use + and the country code, with 8 to 15 digits in total, or leave this blank.') : t('Необязательно. Укажите код страны, например +66 81 234 5678.', 'Optional. Include the country code, for example +66 81 234 5678.')}
                      </p>
                    </div>
                    <div>
                      <p id="contact-languages" className="text-muted block mb-1.5">{t('Языки общения', 'Preferred languages')}</p>
                      <div role="group" aria-labelledby="contact-languages" className="flex flex-wrap gap-1.5">
                        {availableLanguages.map((langItem) => {
                          const isSelected = editForm.preferredLanguages.includes(langItem);
                          return (
                            <button
                              key={langItem} aria-pressed={isSelected}
                              type="button"
                              onClick={() => toggleLang(langItem)}
                              className={`px-2.5 py-1 text-xs rounded-ctl border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-brand text-white border-brand'
                                  : 'bg-white text-muted border-line hover:text-ink'
                              }`}
                            >
                              {langItem}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="flex-1 py-2 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-ctl cursor-pointer"
                      >
                        {savingProfile ? t('Сохраняем…', 'Saving...') : t('Сохранить', 'Save Changes')}
                      </button>
                      <button
                        type="button"
                        disabled={savingProfile} onClick={() => setIsEditing(false)}
                        className="flex-1 py-2 border border-ink/[0.14] hover:bg-white text-ink text-xs font-medium rounded-ctl cursor-pointer"
                      >
                        {t('Отмена', 'Cancel')}
                      </button>
                    </div>
                  </motion.form>
                )}
              </div>
            </div>

            {/* Partner Application Status Card (if user has applied via Become a Partner) */}
            {partnerAccounts.length > 0 && (
              <div className="bg-white border border-gold/35 p-5 rounded-card space-y-3 shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
                <div className="flex items-center justify-between border-b border-ink/[0.06] pb-2.5">
                  <h3 className="text-subhead text-ink flex items-center gap-2">
                    <Award className="w-4 h-4 text-ochre" />
                    <span>{t('Мои партнёрские заявки', 'Partner Account Status')}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigateAction?.({ tab: 'consoles' })}
                    className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                  >
                    {t('Кабинет партнёра →', 'Partner Console →')}
                  </button>
                </div>
                <div className="space-y-2 text-xs">
                  {partnerAccounts.map((pa) => (
                    <div
                      key={pa.id}
                      className="p-3 rounded-card bg-mist border border-line flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold text-ink block">{pa.companyName}</span>
                        <span className="text-xs text-muted">
                          {enumLabel(pa.verificationTier, t)}
                          {typeof pa.commissionOverridePct === 'number'
                            ? ` · ${pa.commissionOverridePct}% ${t('комиссия', 'commission')}`
                            : ''}
                        </span>
                      </div>
                      <span
                        className={`font-semibold capitalize ${
                          pa.status === 'approved'
                            ? 'text-confirmed'
                            : pa.status === 'rejected'
                              ? 'text-danger'
                              : 'text-ochre'
                        }`}
                      >
                        {enumLabel(pa.status, t)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Account Modes / Partner Access */}
            <div className="bg-white border border-line p-6 rounded-card space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
              <div className="flex justify-between items-start border-b border-ink/[0.06] pb-3">
                <div>
                  <h3 className="text-subhead text-ink flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-brand" />
                    <span>{t('Роли', 'Stay & Partner Modes')}</span>
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {t(
                      'Включите режим собственника или партнёра, если сдаёте виллы или оказываете услуги.',
                      'Enable Hosting or Partner mode if you list villas or offer local services.'
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    id: 'tourist' as PlatformRole,
                    label: t('Путешественник', 'Traveler'),
                    desc: t('Краткосрочная аренда, яхты, туры и консьерж', 'Short stays, yachts, shows & arrival concierge'),
                  },
                  {
                    id: 'expat' as PlatformRole,
                    label: t('Резидент (долгосрочно)', 'Long-Stay Resident'),
                    desc: t('Долгосрочная аренда, визы и обслуживание жилья', 'Multi-month leases, visas & home care'),
                  },
                  {
                    id: 'investor' as PlatformRole,
                    label: t('Инвестор / Покупатель', 'Property Buyer'),
                    desc: t('Новостройки, готовое жильё и условия покупки', 'New builds, resale homes and purchase terms'),
                  },
                  {
                    id: 'owner' as PlatformRole,
                    label: t('Собственник', 'Property owner'),
                    desc: t('Размещение вилл, сезонные тарифы и заявки', 'List villas, seasonal rates & track bookings'),
                  },
                  {
                    id: 'provider' as PlatformRole,
                    label: t('Поставщик услуг', 'Service provider'),
                    desc: t('Управление заказами и выплатами', 'Manage scheduled client tasks'),
                  },
                ].map((roleRow) => {
                  const isEnabled = profile.activeRoles.includes(roleRow.id);
                  const isActiveView = activeRole === roleRow.id;
                  return (
                    <div
                      key={roleRow.id}
                      className={`p-3 rounded-card border transition-colors ${
                        isActiveView
                          ? 'bg-brand/[0.06] border-brand/40'
                          : isEnabled
                            ? 'bg-mist border-line'
                            : 'bg-mist/50 border-ink/[0.04] opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-xs text-ink block">
                            {roleRow.label}
                          </span>
                          <span className="text-xs text-muted">{roleRow.desc}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isEnabled && (
                            <button
                              type="button"
                              onClick={() => onRoleSwitch(roleRow.id)}
                              className={`px-2.5 py-1 text-xs font-semibold rounded-ctl cursor-pointer transition-colors ${
                                isActiveView
                                  ? 'bg-brand text-white'
                                  : 'bg-white border border-ink/[0.14] text-ink hover:border-brand'
                              }`}
                            >
                              {isActiveView ? t('Активен', 'Active') : t('Выбрать', 'Use')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleRole(roleRow.id)}
                            disabled={isUpdatingRoles !== null}
                            aria-label={`Toggle ${roleRow.label}`}
                            className="cursor-pointer"
                          >
                            {isEnabled ? (
                              <ToggleRight className="w-6 h-6 text-confirmed" />
                            ) : (
                              <ToggleLeft className="w-6 h-6 text-subtle" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT: Personal Preferences + Relocation Checklist + Document Wallet */}
          <div className="lg:col-span-7 space-y-6">
            {/* Personal Stay & Lifestyle Preferences */}
            {onUpdatePreferences && (
              <form
                onSubmit={handleSavePreferences}
                className="bg-white border border-line p-6 rounded-card space-y-4 text-xs shadow-[0_2px_12px_rgba(20,23,26,0.03)]"
              >
                <div className="flex items-start justify-between gap-3 border-b border-ink/[0.06] pb-3">
                  <div>
                    <h4 className="text-subhead text-ink flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-brand" />
                      <span>
                        {t('Личные предпочтения и подбор жилья', 'Personal Stay & Lifestyle Preferences')}
                      </span>
                    </h4>
                    <p className="text-xs text-muted mt-0.5">
                      {t(
                        'Выберите валюту, укажите бюджет и районы, где хотите жить. Подскажите, как с вами связаться.',
                        'Save your currency, budget, preferred districts, lifestyle needs, and contact channel.'
                      )}
                    </p>
                  </div>
                </div>

                {prefsFeedback && (
                  <div
                    className={`p-2.5 rounded-card border flex items-center gap-2 ${
                      prefsFeedback.type === 'ok'
                        ? 'bg-confirmed-50 border-confirmed/25 text-confirmed'
                        : 'bg-danger-50 border-danger/25 text-danger'
                    }`}
                  >
                    {prefsFeedback.type === 'ok' ? (
                      <CheckCircle className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{prefsFeedback.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-muted block mb-1">
                      {t('Основная валюта', 'Preferred Currency')}
                    </label>
                    <select
                      value={prefsForm.preferredCurrency}
                      onChange={(e) =>
                        setPrefsForm({
                          ...prefsForm,
                          preferredCurrency: e.target.value as UserPreferences['preferredCurrency'],
                        })
                      }
                      className="w-full px-3 py-2 bg-mist border border-line rounded-ctl text-ink"
                    >
                      <option value="RUB">RUB (₽)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="THB">THB (฿)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-muted block mb-1">
                      {t('Цель поездки', 'Stay Purpose')}
                    </label>
                    <select
                      value={prefsForm.stayPurpose}
                      onChange={(e) =>
                        setPrefsForm({
                          ...prefsForm,
                          stayPurpose: e.target.value as UserPreferences['stayPurpose'],
                        })
                      }
                      className="w-full px-3 py-2 bg-mist border border-line rounded-ctl text-ink"
                    >
                      <option value="short_stay">{t('Отпуск / краткосрочно', 'Holiday / Short Stay')}</option>
                      <option value="long_stay">{t('Зимовка / релокация', 'Long Stay / Relocation')}</option>
                      <option value="buy_invest">{t('Покупка / инвестиции', 'Buy / Invest')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-muted block mb-1">
                      {t('Канал связи', 'Preferred Contact')}
                    </label>
                    <select
                      value={prefsForm.contactChannel}
                      onChange={(e) =>
                        setPrefsForm({
                          ...prefsForm,
                          contactChannel: e.target.value as UserPreferences['contactChannel'],
                        })
                      }
                      className="w-full px-3 py-2 bg-mist border border-line rounded-ctl text-ink"
                    >
                      <option value="whatsapp">WhatsApp</option>
                      <option value="telegram">Telegram</option>
                      <option value="email">Email</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-muted block mb-1">
                      {t('Спален, от', 'Min. Bedrooms')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={prefsForm.bedroomsMin}
                      onChange={(e) =>
                        setPrefsForm({
                          ...prefsForm,
                          bedroomsMin: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full px-3 py-2 bg-mist border border-line rounded-ctl font-mono text-ink"
                    />
                  </div>
                  <div>
                    <label className="text-muted block mb-1">
                      {t('Бюджет / мес ($ USD)', 'Monthly Budget ($ USD)')}
                    </label>
                    <input
                      type="number"
                      min={500}
                      step={250}
                      value={prefsForm.monthlyBudgetUsd}
                      onChange={(e) =>
                        setPrefsForm({
                          ...prefsForm,
                          monthlyBudgetUsd: Math.max(500, Number(e.target.value) || 500),
                        })
                      }
                      className="w-full px-3 py-2 bg-mist border border-line rounded-ctl font-mono text-ink"
                    />
                  </div>
                  <div>
                    <label className="text-muted block mb-1">
                      {t('Telegram @username', 'Telegram Handle')}
                    </label>
                    <input
                      type="text"
                      placeholder="@username"
                      value={prefsForm.telegramHandle || ''}
                      onChange={(e) =>
                        setPrefsForm({ ...prefsForm, telegramHandle: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-mist border border-line rounded-ctl text-ink"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-muted block mb-1.5">
                    {t('Предпочитаемые районы', 'Preferred Districts')}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DISTRICT_CHOICES.map((district) => {
                      const active = prefsForm.preferredDistricts.includes(district);
                      return (
                        <button
                          key={district}
                          type="button"
                          onClick={() => togglePreferredDistrict(district)}
                          className={`px-2.5 py-1 rounded-ctl border transition-colors cursor-pointer ${
                            active
                              ? 'bg-brand/10 border-brand text-brand font-semibold'
                              : 'bg-mist border-ink/[0.1] text-muted hover:text-ink'
                          }`}
                        >
                          {district}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-muted block mb-1.5">
                    {t('Приоритеты для проживания', 'Lifestyle Priorities')}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { key: 'nearBeach' as const, label: t('Рядом с пляжем', 'Near Beach') },
                      { key: 'privatePool' as const, label: t('Частный бассейн', 'Private Pool') },
                      { key: 'workspaceNeeded' as const, label: t('Рабочая зона / Wi-Fi', 'Dedicated Workspace') },
                      { key: 'nearSchools' as const, label: t('Рядом школы', 'Near Intl. Schools') },
                      { key: 'petFriendly' as const, label: t('Можно с питомцами', 'Pet Friendly') },
                    ].map((opt) => (
                      <label
                        key={opt.key}
                        className={`px-3 py-2 rounded-ctl border flex items-center gap-2 cursor-pointer transition-colors ${
                          prefsForm[opt.key]
                            ? 'bg-brand/[0.06] border-brand/40 text-ink font-medium'
                            : 'bg-mist border-line text-muted'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="accent-brand"
                          checked={prefsForm[opt.key]}
                          onChange={(e) =>
                            setPrefsForm({ ...prefsForm, [opt.key]: e.target.checked })
                          }
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={savingPrefs}
                    className="px-5 py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {savingPrefs
                      ? t('Сохраняем…', 'Saving...')
                      : t('Сохранить предпочтения', 'Save Preferences')}
                  </button>
                </div>
              </form>
            )}

            {/* Visa & Arrival Milestones */}
            <div className="bg-white border border-line p-6 rounded-card space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-subhead text-ink flex items-center gap-2">
                    <Compass className="w-4 h-4 text-brand" />
                    <span>
                      {t(`${destinationName}: виза и прилёт по шагам`, `${destinationName} Relocation & Visa Checklist`)}
                    </span>
                  </h4>
                  <p className="text-xs text-muted mt-0.5 tabular-nums">
                    {t(
                      `Выполнено ${completedTasksCount} из ${relocationTasks.length} шагов`,
                      `${completedTasksCount} of ${relocationTasks.length} steps completed`
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateAction?.({ tab: 'relocation' })}
                  className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  {t('Гид по переезду', 'Full Relocation Guide')}
                </button>
              </div>

              <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                {relocationTasks.slice(0, 6).map((task) => {
                  const done = task.status === 'completed';
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onToggleTask?.(task)}
                      className="w-full text-left bg-mist hover:border-brand/40 border border-line rounded-ctl p-3.5 flex items-start justify-between gap-3 text-xs transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                            done
                              ? 'bg-confirmed border-confirmed text-white'
                              : 'border-ink/30 bg-white'
                          }`}
                        >
                          {done && <CheckCircle className="w-3 h-3" />}
                        </span>
                        <div>
                          <span
                            className={`font-medium block ${
                              done ? 'line-through text-subtle' : 'text-ink'
                            }`}
                          >
                            {relocationTaskCopy(task, t).title}
                          </span>
                          <span className="text-xs text-muted">{relocationTaskCopy(task, t).details}</span>
                        </div>
                      </div>
                      <span className="text-xs font-mono text-muted shrink-0">
                        {task.dueDate}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Travel & Residence Document Wallet */}
            <div className="bg-white border border-line p-6 rounded-card space-y-5 shadow-[0_2px_12px_rgba(20,23,26,0.03)]">
              <div className="flex justify-between items-start border-b border-ink/[0.06] pb-3">
                <div>
                  <h4 className="text-subhead text-ink flex items-center gap-2">
                    <User className="w-4 h-4 text-brand" />
                    <span>{t('Документы для поездки и ВНЖ', 'Travel & Residence Document Wallet')}</span>
                  </h4>
                  <p className="text-xs text-muted mt-0.5">
                    {t(
                      'Здесь можно хранить документы для заселения и подачи уведомления о проживании по форме TM30.',
                      'Keep your passport, visa copy, lease, or proof of funds ready for TM30 registration and property handovers.'
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {!profile.kycDocuments?.length && (
                  <p className="rounded-card border border-dashed border-line p-4 text-xs text-muted">
                    {t('Документов пока нет. Загрузите паспорт, визу или договор — их будут использовать для заселения и TM30.','No documents yet. Upload a passport, visa or lease — they are used for check-in and TM30 filing.')}
                  </p>
                )}
                {profile.kycDocuments?.map((doc) => (
                  <div
                    key={doc.id}
                    className="bg-mist p-3.5 rounded-card border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <FileText className="w-4 h-4 text-brand shrink-0" />
                      <div>
                        <span className="font-semibold text-ink block">
                          {doc.type === 'passport' && t('Копия загранпаспорта', 'International Passport Copy')}
                          {doc.type === 'proof_of_funds' && t('Выписка о средствах', 'Proof of Funds / Bank Letter')}
                          {doc.type === 'contract' && t('Договор аренды или купли-продажи', 'Lease or Purchase Agreement')}
                          {!['passport', 'proof_of_funds', 'contract'].includes(doc.type) &&
                            `${t('Документ', 'Document')}: ${doc.type.replace('_', ' ')}`}
                        </span>
                        <span className="text-xs text-muted font-mono block mt-0.5">
                          {doc.status === 'verified' && `${t('Проверен', 'Verified')} · ${doc.name} · ${doc.uploadedAt}`}
                          {doc.status === 'uploaded' && `${t('Загружен', 'Submitted')} · ${doc.name} (${doc.fileSize || 'PDF'})`}
                          {doc.status === 'missing' && (doc.notes ? doc.notes : t('Нужен для быстрого заселения и визы', 'Needed for faster check-in & visa filing'))}
                        </span>
                        {doc.notes && doc.status !== 'missing' && (
                          <span className="text-xs text-muted block mt-0.5 italic">{doc.notes}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {doc.downloadUrl && (
                        <a
                          href={doc.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-brand font-semibold hover:underline"
                        >
                          {t('Открыть файл', 'Open file')}
                        </a>
                      )}
                      {doc.status === 'missing' && (
                        <span className={doc.notes ? 'text-danger font-semibold' : 'text-muted'}>
                          {doc.notes ? t('Требует обновления', 'Needs Revision') : t('Не загружен', 'Optional / Pending')}
                        </span>
                      )}
                      {doc.status === 'uploaded' && (
                        <span className="text-ochre font-semibold">{t('На проверке', 'In Review')}</span>
                      )}
                      {doc.status === 'verified' && (
                        <span className="text-confirmed font-semibold inline-flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> {t('Готов', 'Ready')}
                        </span>
                      )}


                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleUploadDocument}
                className="bg-mist border border-line rounded-card p-4 text-xs space-y-3"
              >
                <span className="font-semibold text-ink block">
                  {t('Добавить документ', 'Upload KYC / Residence Document')}
                </span>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-muted block mb-1">{t('Тип документа', 'Document Type')}</label>
                    <select
                      value={uploadDocType}
                      onChange={(e) => setUploadDocType(e.target.value)}
                      className="w-full bg-white text-ink border border-ink/[0.14] p-2 text-xs focus:border-brand rounded-ctl"
                    >
                      <option value="passport">{t('Загранпаспорт', 'Passport Copy')}</option>
                      <option value="visa_copy">{t('Виза / штамп въезда', 'Visa / Entry Stamp Copy')}</option>
                      <option value="contract">{t('Договор аренды / покупки', 'Lease or Purchase Agreement')}</option>
                      <option value="proof_of_funds">{t('Выписка о средствах', 'Proof of Funds Letter')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-muted block mb-1">{t('Выбрать файл (PDF, JPG, PNG)', 'Select File (PDF, JPG, PNG)')}</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const problem = validateUpload('kyc', file, lang === 'ru');
                        setUploadError(problem);
                        if (problem) {
                          setUploadFile(null);
                          return;
                        }
                        setUploadFile(file);
                        setUploadFileName(file.name);
                        setUploadFileSize(formatSize(file.size));
                      }}
                      className="w-full bg-white text-ink border border-ink/[0.14] p-1.5 text-xs rounded-ctl file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-brand/10 file:text-brand file:font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-muted block mb-1">{t('Название файла', 'File Name')}</label>
                    <input
                      type="text"
                      placeholder={t('напр. Passport_2026.pdf', 'e.g. Passport_2026.pdf')}
                      value={uploadFileName}
                      onChange={(e) => setUploadFileName(e.target.value)}
                      className="w-full bg-white text-ink border border-ink/[0.14] p-2 text-xs focus:border-brand rounded-ctl font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-muted block mb-1">{t('Комментарий (по желанию)', 'Note / Expiry Date (optional)')}</label>
                    <input
                      type="text"
                      placeholder={t('Напр. действителен до 2032', 'e.g. Valid until 2032')}
                      value={uploadDocNotes}
                      onChange={(e) => setUploadDocNotes(e.target.value)}
                      className="w-full bg-white text-ink border border-ink/[0.14] p-2 text-xs focus:border-brand rounded-ctl"
                    />
                  </div>
                </div>

                {docFeedback && (
                  <p className="text-confirmed font-medium text-xs">{docFeedback}</p>
                )}
                {uploadError && <p className="text-danger font-medium text-xs">{uploadError}</p>}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted font-mono tabular-nums">
                    {uploadFileName ? `${uploadFileName} · ${uploadFileSize}` : ''}
                  </span>
                  <button
                    type="submit"
                    disabled={isUploading || !uploadFile}
                    className="px-4 py-2 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-ctl inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 transition-colors"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>{isUploading
                        ? `${t('Загружаем', 'Uploading')}${uploadProgress !== null ? ` ${uploadProgress}%` : '...'}`
                        : t('Сохранить документ', 'Save to Wallet')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {hubTab === 'documents' && editorAccess}
    </div>
  );
}
