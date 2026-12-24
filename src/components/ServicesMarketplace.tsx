import {serviceCategoryOptions,canCreateServiceCategory,type ServiceCategorySource} from '../domain/serviceCategoryRegistry';
import {areaLabel,canonicalArea} from '../domain/areaNames';
import {GuestRequests, guestCancelled} from './GuestRequest';
import { ConciergeRequestRail } from './ConciergeRequestRail';
import { marketLabel } from '../domain/marketCopy';
import type { BookingCheckoutReceipt } from '../types';
import { RequestSignInNote, useRequestSignIn } from './RequestSignIn';
import {GuestContactFields,replyText,useGuestContact} from './GuestContact';
import {needsVehicleQuote,providerTariff,serviceTerms,selectedServiceDate} from '../domain/serviceCheckout';
import {FlowerCheckout} from './FlowerCheckout';
import {CatalogState} from '../domain/catalogState';
import {StorefrontQuery} from './StorefrontQuery';
import {RequestReview,ScheduleDraft} from './RequestReview'
import {forgetSchedule} from '../domain/requestDraft'
import {BookingDate,RequestReceipt} from './RequestFields'
import {RequestFields,describe,serviceKind,type Kind,type Answers} from './RequestFields'
import {vehicleInventory} from '../domain/vehicleInventory'
import { useUrlFilters, oneOf } from '../hooks/useUrlFilters';
import {VehicleDetails,useVehicleTerms,MigrateVehicleTerms} from './VehicleTerms'
import TransferTermsEditor from './TransferTermsEditor'
import {vehicleKey,vehicleMatches,lateReturnEstimate} from '../domain/vehicleTerms'
import {transferEnquiryFields,type ReviewedTransfer} from '../domain/airportTransfer'
import {AirportTransfer,verifyTransferReview} from './AirportTransfer'
import {LocalTranslation} from './LocalTranslation';
import {publishedPrice} from '../domain/catalogPresentation';
import {useVehicleRange,vehiclePeriodOpen} from '../services/useVehicleRange'
import {useMarketResults} from './MarketResults';
import {AddToTrip} from '../tripBundle';
import {customerStays} from '../domain/customerStay';
import {confirmedTransferStays,resolveTransferBooking} from '../domain/arrivalTransfer';
import {PhuketServiceCards} from './PhuketServiceCards';
import {localMatches,phuketScope} from '../domain/phuketReferences';
import { useOfferEdits } from '../services/offerEditsLive';
import {findCards} from '../data/bangGuide';
import {BrowseContext} from './Discover';
import {niches} from '../domain/marketHubs';
import {SectionChips} from './SectionChips';
import {selectFlowers} from '../domain/flowerSelection';
import {BangGuide,AddressPresets} from './BangGuide';
import { DeliveryPointLink } from './DeliveryPointLink';
import DeliveryPointPicker from './DeliveryPointPicker';
import type { DeliveryPoint } from '../domain/deliveryPoint';
import CustomerSlots from './CustomerSlots';
import SupplierPreferences from './SupplierPreferences';
import {invalidServiceTime,emptyPreferences, supplierNotes, fulfilmentKind} from '../domain/serviceFulfilment';
import {vehiclePeriod,vehicleTiming,vehicleRequestDraft} from '../domain/vehicleRental';
import {destinationDay,destinationZone} from '../domain/destinationClock';
import {useShelf} from './Shelf';
import {activeFleet,catalogServicePath,matchesStorefront,sameFleetQuote,sortPrices,type ServiceSort} from '../domain/storefrontSearch';
import {MarketTree, OfferType, Picks, useBrowse} from './MarketTree';
import {subcategoryLabel} from '../domain/catalogTaxonomy';
import {label, primaryServices, carPath, pathText, serviceNode, servicePath} from '../domain/marketTree';
import { useListingClosed } from '../services/useListingClosed';
import { MobileFilters } from './MobileFilters';
import RentalCheckout from './RentalCheckout';
import { charterGrossUsd } from '../domain/checkoutPrice';
import { usePaymentPolicy } from '../services/paymentPolicy';
import { servicePaymentOptions } from './servicePaymentOptions';
import { usePaymentRails } from '../services/paymentRails';
import { DirectServiceOrderForm, type DirectServiceSelection } from './DirectServiceOrderForm';
import { ledgerEnforced } from '../services/ledgerClient';
import { serviceOfferings, uniqueProviders } from '../domain/market';
import React, { useState, useEffect } from 'react';
import { TeamHelperStrip } from './MarketplacePageHeader';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  CheckCircle,
  FileCheck,
  X,
  ShieldCheck,
  Plus,
  MessageCircle,
  Mail,
  Send,
  AlertCircle,
  Users,
  MapPin,
} from 'lucide-react';
import PlatformIcon from './PlatformIcon';
import {
  BookingRecord,
  CanonicalTaxonomiesRegistry,
  CharterListing,
  PaymentMethodId,
  PlatformPromotion,
  ReviewRecord,
  ServiceGroupId,
  ServiceProvider,
  ServiceTicket,
  CatalogOffering,
  CatalogVertical,
  EnquiryType,
  UnifiedUserProfile,
} from '../types';
import { pickText, pickList } from '../domain/localize';
import { useLanguage } from '../i18n';
import GooglePlacesSearchInput from './GooglePlacesSearchInput';
import { useCurrency } from '../currency';
import { InstantPriceConverter } from './CurrencyConverterWidget';
import MarketplaceMedia from './MarketplaceMedia';
import {
  CheckoutSettlementPanel,
  resolvePromoDiscountPct,
  verifyAndConfirmPayment,
} from './CheckoutSettlementPanel';
import { findDateRangeOverlap } from '../utils/pricingCalendar';
import {
  SERVICE_GROUPS_META,
} from '../utils/platformRegistries';
import {
  PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';
import { enumLabel } from '../utils/enumLabels';

export type ServicesFilterKey =
  | 'flowers'
  | 'All'
  | `group:${ServiceGroupId}`
  | ServiceProvider['category'];

interface ServicesMarketplaceProps {
  externalSearchQuery?: { query: string; timestamp: number } | null;
  providers: ServiceProvider[];
  catalogOfferings?: CatalogOffering[];
  catalogVerticals?: CatalogVertical[];
  carCharters?: CharterListing[];
  taxonomies?: CanonicalTaxonomiesRegistry;
  serviceCategoriesSource?: ServiceCategorySource;
  tickets: ServiceTicket[];
  userBookings?: BookingRecord[];
  preselectedBookingId?: string | null;
  reviews?: ReviewRecord[];
  promotions?: PlatformPromotion[];
  destinationId: string;
  destinationName: string;
  initialCategory?: ServicesFilterKey;
  resetCategory?:()=>void;
  isAuthenticated: boolean;
  isAdmin: boolean;
  canPublish?: boolean;
  onRequireAuth: () => void;
  onGoToMyHub?: () => void;
  onBookService: (params: {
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
  }) => Promise<void>;
  onBookOffering?: (params: {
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
  }) => Promise<void>;
  onBookCharter?: (params: {
    charter: CharterListing;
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
  }) => Promise<BookingCheckoutReceipt | void>;
  onCompleteTicket: (ticket: ServiceTicket) => Promise<void>;
  onCreateProvider: (input: {
    destinationId: string;
    name: string;
    category: ServiceProvider['category'];
    offerType?:string;
    priceRate: string;
    priceAmount: number;
    description: string;
  }) => Promise<void>;
  onCreateEnquiry?: (params: {
    onCreated?:(id:string)=>void; checkOutDate?:string; guests?:number;
    enquiryType: EnquiryType;
    subjectTitle: string;
    serviceId?: string;
    targetOwnerId?: string;
    partnerId?: string;
    relatedBookingId?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    checkInDate?: string;
    message: string;
  }) => Promise<void>;
  profile?: UnifiedUserProfile | null;
  loading: boolean;
}

const PRICING_UNIT_RU: Record<string, string> = {
  per_visit: 'за визит',
  per_person: 'за гостя',
  per_trip: 'за пакет',
  per_day: 'в день',
  per_hour: 'в час',
  monthly: 'в мес.',
};

const serviceDistricts = ['Phuket Airport', 'Bangtao', 'Kamala', 'Patong', 'Kata', 'Chalong', 'Rawai', 'Phuket Town'];

export default function ServicesMarketplace({
  providers,
  catalogOfferings = [],
  catalogVerticals = [],
  carCharters = [],
  taxonomies,
  serviceCategoriesSource,
  tickets,
  userBookings = [],
  preselectedBookingId = null,
  reviews = [],
  promotions = [],
  destinationId,
  destinationName,
  initialCategory = 'All',resetCategory,
  isAuthenticated,
  isAdmin,
  canPublish = false,
  onRequireAuth,
  onGoToMyHub,
  onBookService,
  onBookOffering,
  onBookCharter,
  onCompleteTicket,
  onCreateProvider,
  onCreateEnquiry,
  profile,
  loading,
  externalSearchQuery,
}: ServicesMarketplaceProps) {
  useOfferEdits();
  const { lang, t } = useLanguage();
  const catalogState=React.useContext(CatalogState);
  const ready=catalogState==="ready";
  const { formatPrice, currency } = useCurrency();
  const rails = usePaymentRails();
  const providerPolicy = usePaymentPolicy('serviceProviders');
  const mobilityPolicy=usePaymentPolicy('mobility');
  const isVehicle=(item:CatalogOffering)=>catalogVerticals.some(v=>v.isActive&&v.id===item.verticalId&&v.group==='mobility');
  const catalogPolicy = usePaymentPolicy('catalogOfferings');
  const [policyNotice, setPolicyNotice] = useState(false);
  const options = (item: ServiceProvider | CatalogOffering) => 'verticalId' in item
    ? servicePaymentOptions(isVehicle(item)?mobilityPolicy(item):catalogPolicy(item), item.managedByInHouseTeam)
    : servicePaymentOptions(providerPolicy(item));
  const policyChanged = t('Условия услуги, цена или способ оплаты изменились. Проверьте заказы в профиле, затем выберите доступный вариант.',
    'Service terms, pricing or payment options changed. Check your orders in your profile before choosing an available option.');
  const [direct, setDirect] = useState<(DirectServiceSelection & { buyerId: string; ownerId: string }) | null>(null);

  const directLimit = (item: ServiceProvider | CatalogOffering) =>
    'pricingUnit' in item && item.pricingUnit === 'per_person' ? Math.min(item.capacity, 60) : 60;
  const directAllowed = (item: ServiceProvider | CatalogOffering) => {
    const limit = directLimit(item);
    return options(item).supplier && rails.directSupplier && Number.isSafeInteger(limit) && limit > 0 &&
      item.approvalStatus === 'approved' && !!item.ownerId?.trim() && item.ownerId !== profile?.userId &&
      Number.isFinite(item.priceAmount) && item.priceAmount > 0;
  };
  const paymentActions = (item: ServiceProvider | CatalogOffering, title: string, unit: string) => {
    if(needsVehicleQuote(kindFor(item),'verticalId' in item && isVehicle(item)))return (
      <span className="max-w-52 text-sm text-muted">
        {t('Поставщик подтвердит наличие и цену за весь срок.','The supplier will confirm availability and the full rental price.')}
      </span>
    );
    if(!publishedPrice(item.priceAmount))return null;
    const catalog = 'verticalId' in item;
    if('verticalId' in item && isVehicle(item))return <button type="button" className="min-h-11 rounded-ctl bg-brand text-white px-4 text-sm font-semibold" onClick={()=>handleOpenOfferingBooking(item)}>{t('Оформить аренду','Book rental')}</button>;
    const platform = options(item).platform && (!catalog || !!onBookOffering);
    const supplier = directAllowed(item);
    if (!platform && !supplier) return (
      <span className="max-w-52 text-xs text-muted">
        {t('Сейчас оплата недоступна. Вы можете задать вопрос об услуге.', 'Payment unavailable. You can still send an enquiry.')}
      </span>
    );
    const actions=(
      <>
        {platform&&supplier&&<span className="text-sm font-medium">{t('Кому платить','Who to pay')}</span>}
        {platform && <button type="button"
          onClick={() => {
            setPolicyNotice(false);
            if (catalog) handleOpenOfferingBooking(item);
            else handleOpenBooking(item);
          }}
          className="min-h-11 flex-1 px-5 py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-ctl transition-colors whitespace-nowrap text-center cursor-pointer">
          {supplier?t('Оплата платформе', 'Pay the platform'):t('Заказать', 'Place order')}
        </button>}
        {supplier && <button type="button"
          onClick={() => {
            if (!isAuthenticated || !profile) return onRequireAuth();
            setPolicyNotice(false);
            setDirect({
              terms:serviceTerms(item), initialDate:selectedServiceDate(quickDate,today),
              buyerId: profile.userId, ownerId: item.ownerId, listingId: item.id, title, unit, unitPrice: item.priceAmount, limit: directLimit(item),
              source: catalog ? 'catalogOfferings' : 'serviceProviders',
            });
          }}
          className="min-h-11 px-4 py-2.5 text-xs font-semibold rounded-ctl border border-brand text-brand hover:bg-confirmed-50 cursor-pointer">
          {t('Оплата поставщику', 'Pay supplier directly')}
        </button>}
      </>
    );
    if(kindFor(item)!=='flowers')return actions
    return <FlowerCheckout key={JSON.stringify([item.id,item.ownerId,quickDate,today,profile?.userId])}
      source={catalog?'catalogOfferings':'serviceProviders'} listingId={item.id} date={quickDate||today}
      authenticated={isAuthenticated} login={onRequireAuth}>{actions}</FlowerCheckout>
  };

  const browseNav = React.useContext(BrowseContext);
  const [selectedCategory, setSelectedCategory] = useState<ServicesFilterKey>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!externalSearchQuery) return;
    setSearchQuery(externalSearchQuery.query || '');
  }, [externalSearchQuery]);
  const [teamFilter, setTeamFilter] = useState<'all' | 'inhouse' | 'partner'>('all');
  const [billingFilter, setBillingFilter] = useState<'all' | 'one_off' | 'monthly'>('all');

  const termRegistry=useVehicleTerms(destinationId)
  const [gear,setGear]=useState('all')
  const carKey=(id:string)=>vehicleKey('cars','fleet',id)
  const offerKey=(o:CatalogOffering)=>vehicleKey(offeringPath(o)[0].id,'catalog',o.id)
  const providerKey=(o:ServiceProvider)=>vehicleKey(servicePath(o)[0].id,'provider',o.id)
  const [carCapacityFilter, setCarCapacityFilter] = useState<'all' | 'up_to_5' | 'mpv_6_plus'>('all');

  useEffect(() => {
    if(initialCategory!==selectedCategory){setSelectedCategory(initialCategory);browse.choose([]);setTeamFilter('all');setBillingFilter('all');setSearchQuery('');setSortBy('featured');}setCarCapacityFilter('all');setGear('all');
  }, [initialCategory]);

  const [targetDate, setTargetDate] = useState(
    new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0]
  );
  const [carRentalDays, setCarRentalDays] = useState<number>(3);
  const [orderNotes, setOrderNotes] = useState('');
  const [deliveryPoint,setDeliveryPoint]=useState<DeliveryPoint>();
  const [serviceAddress, setServiceAddress] = useState('');
  const [preferences,setPreferences]=useState(emptyPreferences);
  const resetInstructions=()=>{
    setDeliveryPoint(undefined); setServiceAddress('');
    setPreferences(emptyPreferences);
    setOrderNotes('');
    setSelectedBookingId(preselectedBookingId || '');
  };
  const [selectedBookingId, setSelectedBookingId] = useState<string>(preselectedBookingId || '');
  const personalStays=customerStays(userBookings,isAuthenticated?profile?.userId:undefined,destinationId);
  const activeLink=personalStays.find(b=>b.id===selectedBookingId)?.id;
  const transferStays=confirmedTransferStays(userBookings,isAuthenticated?profile?.userId:undefined,destinationId);
  const transferStaysRef=React.useRef(transferStays);
  transferStaysRef.current=transferStays;
  const [bookingForProvider, setBookingForProvider] = useState<ServiceProvider | null>(null);
  const [bookingForOffering, setBookingForOffering] = useState<CatalogOffering | null>(null);
  const [bookingForCar, setBookingForCar] = useState<CharterListing | null>(null);
  const today=destinationDay(destinationId);
  const vehicle=bookingForOffering&&isVehicle(bookingForOffering)?bookingForOffering:null;
  const [units,setUnits]=useState(1);
  const qty=vehicle?units:1;
  const unit=vehicle?.pricingUnit;
  const maxUnits=unit==='monthly'?12:unit==='per_day'?60:unit==='per_hour'?24:unit==='per_person'?Math.min(60,vehicle!.capacity):1;
  const periodRental=!!bookingForCar||unit==='monthly'||unit==='per_day';
  const rentalPeriod=periodRental?vehiclePeriod(targetDate,today,bookingForCar?carRentalDays:qty,unit==='monthly'?'months':'days',bookingForCar??undefined):null;
  const duration=rentalPeriod?.days??1;
  const timing=vehicleTiming(rentalPeriod,preferences.time,preferences.returnTime??'');
  const unpricedTime=timing?.status==='quote'||timing?.status==='incomplete';
  const invalidRental=(periodRental&&!rentalPeriod)||!!vehicle&&(!Number.isInteger(qty)||qty<1||qty>maxUnits||!targetDate||targetDate<today);
  const closed = useListingClosed(bookingForCar?.id || bookingForProvider?.id || bookingForOffering?.id,
    targetDate, duration);
  const [submittedReference, setSubmittedReference] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('bank_wire');
  const [checkoutReady, setCheckoutReady] = useState(false);
  const checkoutLock = React.useRef(false);
  const [promoCode, setPromoCode] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  useEffect(() => {
    if (preselectedBookingId) {
      setSelectedBookingId(preselectedBookingId);
    }
  }, [preselectedBookingId]);

  // Service Enquiry modal (routed to Firestore + pavel@ignatevestate.com & WhatsApp)
  const [showEnquiryModal, setShowEnquiryModal] = useState(false);
  const [threadId,thread]=useState('');
  const [enquiryTopic, setEnquiryTopic] = useState('');
  const [enquiryServiceId, setEnquiryServiceId] = useState<string | undefined>(undefined);
  const [enquiryTargetOwnerId, setEnquiryTargetOwnerId] = useState<string | undefined>(undefined);
  const [enquiryPartnerId, setEnquiryPartnerId] = useState<string | undefined>(undefined);
  const signIn = useRequestSignIn(showEnquiryModal, isAuthenticated, onRequireAuth, 'services', destinationId);
  const requestProfile = signIn.acceptsProfile(profile?.userId) ? profile : null;
  const [enquiryName, setEnquiryName] = useState(requestProfile?.name || '');
  const [enquiryEmail, setEnquiryEmail] = useState(requestProfile?.email || '');
  const [enquiryPhone, setEnquiryPhone] = useState(requestProfile?.phone || '');
  const [enquiryDate, setEnquiryDate] = useState('');
  const enquiryLock=React.useRef(false);
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquirySending, setEnquirySending] = useState(false);
  const [brief,setBrief]=useState({language:'',area:'',time:'',urgent:false});
  const [transferReview,transferMode]=useState<ReviewedTransfer>()
  const [transferBookingId,setTransferBookingId]=useState('')
  // The stay offered when the transfer form opened. Keeps the selector visible after
  // the guest picks a standalone order, so the choice can be changed back.
  const [transferOffer,setTransferOffer]=useState('')
  const [transferNote,setTransferNote]=useState('')
  // Airport transfers can be requested without an account.
  const guestForm=useGuestContact()
  const guestTransfer=!!transferReview&&!isAuthenticated
  const canAsk=React.useContext(GuestRequests)||isAuthenticated
  const guestAttempt=React.useRef<{body:string;id:string}|null>(null)
  const [guestReply,setGuestReply]=useState('')
  const [requestKind,setKind]=useState<Kind>()
  const [answers,answer]=useState<Answers>({})
  const draftKey=JSON.stringify([destinationId,requestKind,enquiryServiceId])
  const details=describe(requestKind,answers,t)
  const enquiryBody=[enquiryMessage.trim()||(requestKind?t('Уточните доступность и итоговую стоимость.','Please confirm availability and total price.') : ''),details,
    transferReview&&transferNote.trim()&&t('Пожелания','Preferences')+' · '+transferNote.trim(),
    brief.language.trim()&&t('Язык','Language')+' · '+brief.language.trim(),
    brief.area.trim()&&t('Район','Area')+' · '+brief.area.trim(),
    brief.time&&t('Местное время','Local time')+' · '+brief.time,
    brief.urgent&&t('Нужен срочный ответ','Urgent response requested')
  ].filter(Boolean).join('\n');
  const [enquirySent, setEnquirySent] = useState(false);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);

  const previousCustomer = React.useRef(signIn.generation);
  React.useLayoutEffect(() => {
    if (previousCustomer.current !== signIn.generation) {
      setShowEnquiryModal(false);
      setEnquiryName(requestProfile?.name || '');
      setEnquiryEmail(requestProfile?.email || '');
      setEnquiryPhone(requestProfile?.phone || '');
      setBrief({language:'',area:'',time:'',urgent:false});
      setGuestReply('');guestAttempt.current=null;
      setEnquiryMessage('');setTransferNote('');transferMode(undefined);setTransferBookingId('');setTransferOffer('');
      thread('');setEnquirySent(false);setEnquiryTopic('');answer({});setKind(undefined);
      setEnquiryDate('');setEnquiryError(null);
      enquiryLock.current=false;setEnquirySending(false);
    }
    previousCustomer.current = signIn.generation;
  }, [signIn.generation, requestProfile]);

  useEffect(() => {
    if (requestProfile) {
      setEnquiryName((prev) => prev || requestProfile.name || '');
      setEnquiryEmail((prev) => prev || requestProfile.email || '');
      setEnquiryPhone((prev) => prev || requestProfile.phone || '');
    }
  }, [requestProfile]);

  // Real partner registration modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingProvider, setCreatingProvider] = useState(false);
  const [createMsg, setCreateMsg] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newProv, setNewProv] = useState({offerType:'',
    name: '',
    category: 'fast_track' as ServiceProvider['category'],
    priceAmount: '',
    priceRate: '',
    description: '',
  });

  const canonicalServiceCategories = serviceCategoryOptions(taxonomies?.serviceCategories);

  const shelf=useShelf();
  const verticalById=new Map(catalogVerticals.map(v=>[v.id,v]));
  const offeringPath=(row:CatalogOffering)=>catalogServicePath(row,verticalById.get(row.verticalId));
  const kindFor = (item?:CatalogOffering|ServiceProvider|null) => {
    if (!item) return 'service';
    if ('verticalId' in item) return fulfilmentKind(item.verticalId==='flowers'?'flowers':offeringPath(item)[0].id);
    return fulfilmentKind(servicePath(item)[0].id);
  };
  const baseKind=bookingForCar||vehicle?'vehicle':kindFor(bookingForOffering??bookingForProvider);
  const kind=baseKind==='service'?'delivery':baseKind;
  const missingDelivery=kind==='flowers'&&!deliveryPoint&&serviceAddress.trim().length<3;
  const invalidTime=invalidServiceTime(targetDate,preferences.time,destinationId);
  const instructions=kind==='flowers'?{...preferences,substitution:preferences.substitution??'contact' as const}:preferences;
  const {text:fullOrderNotes,tooLong}=supplierNotes(kind,destinationId,serviceAddress,instructions,orderNotes,t);
  const [sortBy,setSortBy]=useState<ServiceSort>('featured');
  useUrlFilters(
    { q: searchQuery.trim(), team: teamFilter, bill: billingFilter, carcap: carCapacityFilter, sort: sortBy },
    { q: '', team: 'all', bill: 'all', carcap: 'all', sort: 'featured' },
    (get, initial) => {
      if (get('q') !== null || !initial) setSearchQuery((get('q') || '').slice(0, 80));
      setTeamFilter(oneOf(get('team'), ['all', 'inhouse', 'partner'] as const, 'all'));
      setBillingFilter(oneOf(get('bill'), ['all', 'one_off', 'monthly'] as const, 'all'));
      setCarCapacityFilter(oneOf(get('carcap'), ['all', 'up_to_5', 'mpv_6_plus'] as const, 'all'));
      setSortBy(oneOf(get('sort'), ['featured', 'price_asc', 'price_desc'] as const, 'featured'));
    }
  );
  const rawOffers = serviceOfferings(catalogOfferings, catalogVerticals, destinationId);

  const matchesOfferingFilter = (o:CatalogOffering) => {
    if(selectedCategory==='All')return true;
    if(selectedCategory==='flowers')return offeringPath(o)[0].id==='flowers';
    if(['auto_rental','group:auto_rental'].includes(selectedCategory)&&['cars','bikes'].includes(offeringPath(o)[0].id))return true;
    const item=serviceNode(o);
    if(!item||item.path[0].id==='flowers')return false;
    if(selectedCategory.startsWith('group:'))return SERVICE_GROUPS_META.some(g=>'group:'+g.id===selectedCategory&&g.categories.includes(item.category));
    return selectedCategory===item.category && !(item.category==='cleaning' && item.path[1].id!=='cleaning');
  };

  const q = searchQuery.trim().toLowerCase();

  const rawProviders = uniqueProviders(providers, rawOffers, destinationId);
  const [quickDate,setQuickDate]=useState('');
  const [serviceArea,setServiceArea]=useState('');
  const [fleetDays,setFleetDays]=useState(3);
  const [pickupClock,setPickupClock]=useState('');
  const [returnClock,setReturnClock]=useState('');
  const fleetPeriod=vehiclePeriod(quickDate,today,fleetDays,'days')
  const fleetTiming=vehicleTiming(fleetPeriod,pickupClock,returnClock)
  const invalidPickup=invalidServiceTime(quickDate,pickupClock,destinationId)
  const timed=Boolean(pickupClock||returnClock)
  const uncertainFare=timed&&(invalidPickup||fleetTiming?.status!=='within')
  useUrlFilters({rentalDays:String(fleetDays),gear,pickupClock,returnClock},{rentalDays:'3',gear:'all',pickupClock:'',returnClock:''},get=>{
    const clock=(v:string|null|undefined)=>v&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:''
    setPickupClock(clock(get('pickupClock')))
    setReturnClock(clock(get('returnClock')))
    const days=Number(get('rentalDays'))
    setFleetDays(Number.isInteger(days)&&days>=1&&days<=60?days:3)
    setGear(oneOf(get('gear'),['manual','auto','all'] as const,'all'))
  })
  const rawCars=activeFleet(carCharters,destinationId,'car')
  const {terms,bindings,visible}=vehicleInventory([
    ...rawCars.map(listing=>({listing,key:carKey(listing.id),kind:'cars'})),
    ...rawOffers.map(listing=>({listing,key:offerKey(listing),kind:offeringPath(listing)[0].id})),
    ...rawProviders.map(listing=>({listing,key:providerKey(listing),kind:servicePath(listing)[0].id}))
  ],termRegistry)
  const scopedOfferings=rawOffers.filter(visible)
  const scopedProviders=rawProviders.filter(visible)
  const localCars=rawCars.filter(visible)
  const lateFee=timing?.status==='quote'?lateReturnEstimate(
    bookingForCar?terms[carKey(bookingForCar.id)]:vehicle?terms[offerKey(vehicle)]:undefined,
    preferences.time,preferences.returnTime??''):null
  const lateFeeText=lateFee?t('Ориентировочная доплата за поздний возврат','Estimated late-return surcharge')+' · '+lateFee.feeThb+' THB':''
  const vehicleCard=(key:string,capacity?:number)=>bindings[key]?<VehicleDetails key={destinationId+bindings[key].id} region={destinationId} id={bindings[key].id} legacy={bindings[key].legacy} admin={isAdmin} data={terms[key]} capacity={capacity}/>:null

  const matchesProviderFilter=(prov:ServiceProvider)=>{
    if (selectedCategory !== 'All') {
      if(selectedCategory==='flowers'){if(servicePath(prov)[0].id!=='flowers')return false;}else if (selectedCategory.startsWith('group:')) {
        const grp = SERVICE_GROUPS_META.find((g) => `group:${g.id}` === selectedCategory);
        if (grp && !grp.categories.includes(prov.category)) return false;
      } else if (prov.category !== selectedCategory || (selectedCategory==='cleaning'&&servicePath(prov)[1].id!=='cleaning')) {
        return false;
      }
    }

    return true;
  };
  const nicheProviders=scopedProviders.filter(matchesProviderFilter);
  const nicheOffers=scopedOfferings.filter(matchesOfferingFilter);
  const nicheCars=['All','auto_rental','group:auto_rental'].includes(selectedCategory)?localCars:[];
  const serviceBrowse=useBrowse(JSON.stringify(['services',destinationId,profile?.userId]),[...nicheProviders,...nicheOffers,...nicheCars],quickDate,setQuickDate,today,true);
  const fleetSearch=selectedCategory==='auto_rental'||selectedCategory==='group:auto_rental'
  const monthlyPeriod=vehiclePeriod(quickDate,today,1,'months')
  const rentalWindows=fleetPeriod?[
    ...nicheCars.map(row=>({id:row.id,period:fleetPeriod})),
    ...nicheOffers.flatMap(row=>{
      if(!isVehicle(row))return offerKey(row)?[{id:row.id,period:fleetPeriod}]:[]
      const period=row.pricingUnit==='monthly'?monthlyPeriod:row.pricingUnit==='per_day'&&fleetSearch?fleetPeriod:null
      return period?[{id:row.id,period}]:[]
    }),
    ...nicheProviders.filter(row=>!!providerKey(row)).map(row=>({id:row.id,period:fleetPeriod}))
  ]:[]
  const checkedVehicles=new Set(rentalWindows.map(row=>row.id))
  const rentalAvailability=useVehicleRange(rentalWindows)
  const browse={...serviceBrowse,matches:(...args:Parameters<typeof serviceBrowse.matches>)=>
    serviceBrowse.matches(...args)&&(!checkedVehicles.has(args[0].id)||rentalAvailability.allows(args[0].id))}
  const areaMatchesText = (text: string, area: string) => {
    if (!area || area === 'All') return true;
    if (area === 'Phuket Airport') return /airport|hkt|аэропорт/i.test(text);
    // Laguna sits inside Bang Tao, so a Bang Tao guest should see its services too.
    const found = canonicalArea(text);
    return (area === 'Bangtao' ? ['Bangtao', 'Laguna'] : [area]).some((id) => found.includes(id));
  };
  const areaFilter=browse.near||'All';
  const directory=phuketScope(destinationId,selectedCategory);
  const rawLocalRows=localMatches(directory,{
    trail:browse.trail,query:q,billing:billingFilter,team:teamFilter,car:carCapacityFilter,
    maxTHB:browse.maxTHB,date:ready?quickDate:'',area:browse.near,order:sortBy,only:browse.only,ids:browse.ids,
    captions:path=>shelf.text('services',path),
  }).filter(r=>gear==='all'&&browse.accepts(r.path[0].id,r.path[1].id)&&areaMatchesText([r.ru,r.en,r.detailRu,r.detailEn].join(' '),serviceArea));
  const localRows=(sortBy==='featured'&&selectedCategory==='All'&&!browse.trail.length&&!q&&!serviceArea&&!browse.only)
    ?[...rawLocalRows].sort((a,b)=>{
      const rank=(leaf:string)=>leaf==='airport'?0:leaf==='bouquet'?1:leaf==='rental'?2:3;
      return rank(a.leaf)-rank(b.leaf);
    })
    :rawLocalRows;
  const paths=[...directory.map(s=>s.path),...nicheProviders.map(servicePath),...nicheOffers.map(offeringPath),...nicheCars.map(()=>carPath)];
  const effectiveAreaFilter=areaFilter;
  const filteredOfferings = sortPrices(scopedOfferings.filter((o) => {
    if(!vehicleMatches(offerKey(o),terms[offerKey(o)],o.capacity,carCapacityFilter,gear))return false;
    if(!browse.matches(o,offeringPath(o)))return false;
    if(serviceArea&&!areaMatchesText([o.area||'',o.title,o.titleRu||'',o.description].join(' '),serviceArea))return false;
    if (!matchesOfferingFilter(o)) return false;
    if (teamFilter === 'inhouse' && !o.managedByInHouseTeam) return false;
    if (teamFilter === 'partner' && o.managedByInHouseTeam) return false;
    if (billingFilter === 'monthly' && o.pricingUnit !== 'monthly') return false;
    if (billingFilter === 'one_off' && o.pricingUnit === 'monthly') return false;

    if (q) {
      const hay = `${shelf.text('services',offeringPath(o))} ${pathText(offeringPath(o))} ${o.title} ${o.titleRu || ''} ${o.descriptionRu || ''} ${o.highlightsRu?.join(' ') || ''} ${o.description} ${o.subcategory} ${o.area} ${o.highlights?.join(' ') || ''}`.toLowerCase();
      if (!matchesStorefront(hay, q,verticalById.get(o.verticalId))) return false;
    }
    return true;
  }),sortBy);


  // Recheck the open order against current data, not just the card that opened it.
  const currentDirect = direct && (direct.source === 'catalogOfferings' ? scopedOfferings : scopedProviders)
    .find(item => item.id === direct.listingId);
  const canSubmitDirect = !!(direct && currentDirect && isAuthenticated && direct.buyerId === profile?.userId &&
    directAllowed(currentDirect) && serviceTerms(currentDirect)===direct.terms && currentDirect.ownerId === direct.ownerId && currentDirect.priceAmount === direct.unitPrice && directLimit(currentDirect) === direct.limit);
  const platformItem = bookingForOffering ?? bookingForProvider;
  const currentPlatform = platformItem && (bookingForOffering ? scopedOfferings : scopedProviders)
    .find(item => item.id === platformItem.id);
  const canSubmitPlatform = !platformItem || !!(currentPlatform && (vehicle||options(currentPlatform).platform) &&
    (!bookingForOffering||('verticalId' in currentPlatform&&currentPlatform.verticalId===bookingForOffering.verticalId&&currentPlatform.pricingUnit===bookingForOffering.pricingUnit&&currentPlatform.capacity===bookingForOffering.capacity)) &&
    serviceTerms(currentPlatform)===serviceTerms(platformItem) && currentPlatform.priceAmount === platformItem.priceAmount && currentPlatform.ownerId === platformItem.ownerId);
  const platformAllowed = React.useRef(canSubmitPlatform);
  React.useLayoutEffect(() => {
    platformAllowed.current = canSubmitPlatform;
    if (direct && !canSubmitDirect) {
      setDirect(null);
      setPolicyNotice(true);
    }
    if (!canSubmitPlatform && !submittedReference && !submittingPayment) {
      setBookingForProvider(null);
      setBookingForOffering(null);
      setCheckoutReady(false);
      setPolicyNotice(true);
    }
  }, [direct, canSubmitDirect, canSubmitPlatform, submittedReference, submittingPayment]);

  const filteredProviders = sortPrices(scopedProviders.filter((prov) => {
    if(!vehicleMatches(providerKey(prov),terms[providerKey(prov)],undefined,carCapacityFilter,gear))return false;
    if(!browse.matches(prov,servicePath(prov)))return false;
    if (teamFilter === 'inhouse') return false;

    const isMonthlyProvider =
      /(?:^|[^\p{L}])(?:mo|months?|monthly|мес|месяц|ежемесячно)(?!\p{L})/iu.test(prov.priceRate || '');
    if (billingFilter === 'monthly' && !isMonthlyProvider) return false;
    if (billingFilter === 'one_off' && isMonthlyProvider) return false;

    if (!matchesProviderFilter(prov)) return false;

    if (q) {
      const catMeta = canonicalServiceCategories.find((c) => c.id === prov.category);
      const hay = `${shelf.text('services',servicePath(prov))} ${pathText(servicePath(prov))} ${prov.name} ${prov.area || ''} ${prov.nameRu || ''} ${prov.descriptionRu || ''} ${prov.description} ${enumLabel(prov.category, t)} ${catMeta?.labelRu || ''} ${catMeta?.labelEn || ''}`.toLowerCase();
      if (!matchesStorefront(hay, q)) return false;
    }
    return true;
  }),sortBy);


  const scopedCars = sortPrices(localCars.filter((c) => {
    if(!browse.matches(c,carPath))return false;
    if (c.destinationId !== destinationId || c.category !== 'car') return false;
    if (teamFilter === 'inhouse' || billingFilter === 'monthly') return false;
    if(!vehicleMatches(carKey(c.id),terms[carKey(c.id)],c.capacity,carCapacityFilter,gear))return false;
    if (q) {
      const hay = `${shelf.text('services',carPath)} ${pathText(carPath)} ${c.title} ${c.titleRu || ''} ${c.descriptionRu || ''} ${c.specs} ${c.specsRu || ''} ${c.description} ${c.area}`.toLowerCase();
      if (!matchesStorefront(hay, q)) return false;
    }
    return true;
  }),sortBy);

  const showCarsSection =
    selectedCategory === 'All' ||
    selectedCategory === 'group:auto_rental' ||
    selectedCategory === 'auto_rental';

  const supplierCount = filteredOfferings.length + filteredProviders.length + (showCarsSection ? scopedCars.length : 0);
  // Florists belong to the flower page and to any search across all services. Bouquets are made to order,
  // so a chosen date or district does not hide them; a price limit does apply.
  const flowerGuides = destinationId==='phuket' && (selectedCategory==='flowers' || selectedCategory==='All' && !!searchQuery.trim()) && !browse.narrowed &&
    teamFilter==='all' && billingFilter==='all'
    ? selectFlowers(findCards('flowers',searchQuery),'',browse.maxTHB?String(browse.maxTHB):'','').length : 0;
  const resultCount = localRows.length + supplierCount + flowerGuides;
  const results=useMarketResults(JSON.stringify(['services',destinationId,selectedCategory,profile?.userId]),{
    browse:browse.criteria,searchQuery,teamFilter,billingFilter,carCapacityFilter,gear,sortBy,quickDate,fleetDays,pickupClock,returnClock,
  },v=>{
    browse.restore(v.browse);setSearchQuery(v.searchQuery);setTeamFilter(v.teamFilter);
    setBillingFilter(v.billingFilter);setCarCapacityFilter(v.carCapacityFilter);setGear(v.gear||'all');setSortBy(v.sortBy);
    setPickupClock(v.pickupClock||'');setReturnClock(v.returnClock||'');setQuickDate(v.quickDate>=today?v.quickDate:'');setFleetDays(Number.isInteger(v.fleetDays)&&v.fleetDays>0&&v.fleetDays<=60?v.fleetDays:3);
  });
  const offers=results.visible('offers',filteredOfferings);
  const people=results.visible('providers',filteredProviders);
  const cars=results.visible('cars',scopedCars);
  const hasActiveFilters = Boolean(fleetDays!==3||quickDate||serviceArea||pickupClock||returnClock||browse.trail.length) || browse.count>0 || sortBy!=='featured' ||
    Boolean(q) ||
    teamFilter !== 'all' ||
    billingFilter !== 'all' ||
    effectiveAreaFilter !== 'All' ||
    carCapacityFilter !== 'all'||gear!=='all';

  const resetFilters = () => {
    browse.reset();setQuickDate('');setServiceArea('');setSortBy('featured');setFleetDays(3);setPickupClock('');setReturnClock('');
    setSearchQuery('');
    setTeamFilter('all');
    setBillingFilter('all');

    setCarCapacityFilter('all');setGear('all');
  };

  const handleOpenBooking = (provider: ServiceProvider) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setBookingForOffering(null);
    setBookingForCar(null);
    setTargetDate(quickDate || new Date(Date.parse(today)+3*86400000).toISOString().slice(0,10));
    setBookingForProvider(provider);
    resetInstructions();
    setPromoCode('');
    setCheckoutReady(false);
    setBookingError(null);
    setSubmittedReference(null);
  };

  const handleOpenOfferingBooking = (offering: CatalogOffering) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setBookingForProvider(null);
    setBookingForCar(null);
    setTargetDate(quickDate || new Date(Date.parse(today)+3*86400000).toISOString().slice(0,10));
    const daily=isVehicle(offering)&&offering.pricingUnit==='per_day'&&fleetSearch
    setUnits(daily?fleetDays:1);
    setBookingForOffering(offering);
    resetInstructions();
    if(daily&&timed){
      setTargetDate(quickDate)
      setPreferences({...emptyPreferences,time:pickupClock,returnTime:returnClock})
    }
    setPromoCode('');
    setCheckoutReady(false);
    setBookingError(null);
    setSubmittedReference(null);
  };

  const handleOpenCarBooking = (car: CharterListing) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setBookingForProvider(null);
    setBookingForOffering(null);
    setTargetDate(quickDate || new Date(Date.parse(today)+3*86400000).toISOString().slice(0,10));
    setBookingForCar(car);
    setCarRentalDays(fleetDays);
    resetInstructions();
    if(timed){
      setTargetDate(quickDate)
      setPreferences({...emptyPreferences,time:pickupClock,returnTime:returnClock})
    }
    setPromoCode('');
    setCheckoutReady(false);
    setBookingError(null);
    setSubmittedReference(null);
  };

  const handleOpenEnquiry = (
    topic?: string,
    serviceId?: string,
    targetOwnerId?: string,
    partnerId?: string,
    category:string=selectedCategory
  ) => {
    transferMode(undefined);setTransferBookingId('');setTransferOffer('');setTransferNote('');setGuestReply('');thread('');setKind(serviceKind(category));
    answer(serviceKind(category)==='vehicle'&&fleetSearch
      ? {start:pickupClock,end:returnClock,returnDate:fleetPeriod?.end||''}
      : {});
    setBrief({language:'',area:'',time:'',urgent:false});
    setEnquiryDate(quickDate && quickDate >= today ? quickDate : '');
    setEnquiryTopic((topic || destinationName).slice(0,160));
    setEnquiryServiceId(serviceId);
    setEnquiryTargetOwnerId(targetOwnerId);
    setEnquiryPartnerId(partnerId);
    setEnquiryMessage(serviceId?'':[searchQuery.trim(),effectiveAreaFilter!=='All'?effectiveAreaFilter:''].filter(Boolean).join(' · ').slice(0,1800));
    setEnquiryError(null);
    setEnquirySent(false);
    setShowEnquiryModal(true);
  };

  const handleOpenCreateModal = () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setCreateMsg(null);
    setCreateError(null);
    setShowCreateModal(true);
  };

  const confirmRentalPeriod=async(id:string)=>{
    if(!rentalPeriod)return false
    const available=await vehiclePeriodOpen(id,rentalPeriod).catch(()=>false)
    if(!available||targetDate<destinationDay(destinationId)||invalidServiceTime(targetDate,preferences.time,destinationId)){
      setBookingError(t('Не удалось подтвердить весь срок аренды. Проверьте даты и повторите попытку.','Could not verify the full rental period. Check the dates and try again.'))
      return false
    }
    return true
  }

  const handleConfirmBooking = async () => {
    setBookingError(null);
    if (unpricedTime || invalidServiceTime(targetDate,preferences.time,destinationId) || missingDelivery || tooLong || invalidRental || (vehicle&&!options(vehicle).platform) || closed || !canSubmitPlatform || checkoutLock.current || submittingPayment || !checkoutReady || loading) return;
    if (bookingForCar && !sameFleetQuote(bookingForCar,localCars)){
      setBookingError(t('Автомобиль или тариф изменился. Выберите автомобиль заново.','Availability or pricing changed. Select the vehicle again.'));
      return;
    }
    if (bookingForCar && (!Number.isInteger(carRentalDays) || carRentalDays < 1 || carRentalDays > 60)) {
      setBookingError(t('Укажите от 1 до 60 полных дней.', 'Enter 1 to 60 whole days.'));
      return;
    }
    if (!selectedServiceDate(targetDate,destinationDay(destinationId))) {
      setBookingError(t('Выберите дату оказания услуги.', 'Please select a preferred date.'));
      return;
    }
    const linkedBooking = activeLink;
    const promoPct = resolvePromoDiscountPct(promoCode, promotions);

    if (bookingForCar && onBookCharter) {
      const days = Math.max(1, carRentalDays);
      const overlap = findDateRangeOverlap({
        bookings: userBookings,
        targetId: bookingForCar.id,
        startDate: targetDate,
        daysOrNights: days,
      });
      if (overlap.hasConflict) {
        const datesText = overlap.conflictingDates.slice(0, 3).join(', ');
        setBookingError(
          t(
            `Транспорт занят в эти дни — ${datesText}. Выберите другие даты.`,
            `This vehicle already has a confirmed booking on: ${datesText}. Please select open dates.`
          )
        );
        return;
      }
      checkoutLock.current = true;
      setSubmittingPayment(true);
      try {
        if(!await confirmRentalPeriod(bookingForCar.id))return
        const gross = charterGrossUsd(bookingForCar, days);
        if (!gross) {
          setBookingError(t('Цена за этот срок не указана.', 'No price listed for this duration.'));
          return;
        }
        const payment = await verifyAndConfirmPayment({
          grossAmountUsd: gross,
          paymentMethod,
          itemTitle: bookingForCar.title,
          promoCode,
          promoDiscountPct: promoPct,
          customerEmail: profile?.email,
          referenceType: 'car_charter',
        });
        const receipt = await onBookCharter({
          charter: bookingForCar,
          durationDays: days,
          startDate: targetDate,
          notes: fullOrderNotes,
          ...(deliveryPoint ? {deliveryPoint} : {}),
          relatedBookingId: linkedBooking,
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.paymentReference,
          receiptNumber: payment.receiptNumber,
          ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
          ...(payment.discountUsd > 0 ? { discountAmount: payment.discountUsd } : {}),
        });
        setSubmittedReference(receipt ? receipt.paymentReference ?? '' : payment.paymentReference);
      } catch {
        setBookingError(t(
          'Не удалось проверить заказ. Войдите в личный кабинет и откройте список заказов. Если заказа нет, проверьте цену и промокод и попробуйте снова.',
          'Unable to verify the order. Check sign-in, price, promo code and order history before retrying.'
        ));
      } finally {
        checkoutLock.current = false;
        setSubmittingPayment(false);
      }
      return;
    }
    if (bookingForOffering && onBookOffering) {
      checkoutLock.current = true;
      setSubmittingPayment(true);
      try {
        if(vehicle&&periodRental&&!await confirmRentalPeriod(vehicle.id))return
        const vert = catalogVerticals.find((v) => v.id === bookingForOffering.verticalId);
        const payment = await verifyAndConfirmPayment({
          grossAmountUsd: bookingForOffering.priceAmount*qty,
          paymentMethod,
          itemTitle: bookingForOffering.title,
          promoCode,
          promoDiscountPct: promoPct,
          customerEmail: profile?.email,
          referenceType: vehicle?'experience_offering':'service_offering',
        });
        if (!platformAllowed.current) throw new Error('policy_changed');
        await onBookOffering({
          offering: bookingForOffering,
          vertical: vert,
          quantity: qty,
          scheduledDate: targetDate,
          notes: fullOrderNotes,
          ...(deliveryPoint ? {deliveryPoint} : {}),
          relatedBookingId: linkedBooking,
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.paymentReference,
          receiptNumber: payment.receiptNumber,
          ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
          ...(payment.discountUsd > 0 ? { discountAmount: payment.discountUsd } : {}),
        });
        setSubmittedReference(payment.paymentReference);
      } catch {
        setBookingError(t(
          'Не удалось проверить заказ. Войдите в личный кабинет и откройте список заказов. Если заказа нет, проверьте цену и промокод и попробуйте снова.',
          'Unable to verify the order. Check sign-in, price, promo code and order history before retrying.'
        ));
      } finally {
        checkoutLock.current = false;
        setSubmittingPayment(false);
      }
      return;
    }

    if (!bookingForProvider) return;
    checkoutLock.current = true;
    setSubmittingPayment(true);
    try {
      const payment = await verifyAndConfirmPayment({
        grossAmountUsd: bookingForProvider.priceAmount || 0,
        paymentMethod,
        itemTitle: bookingForProvider.name,
        promoCode,
        promoDiscountPct: promoPct,
        customerEmail: profile?.email,
        referenceType: 'service_order',
      });
      if (!platformAllowed.current) throw new Error('policy_changed');
      await onBookService({
        provider: bookingForProvider,
        dateScheduled: targetDate,
        notes: fullOrderNotes,
          ...(deliveryPoint ? {deliveryPoint} : {}),
        relatedBookingId: linkedBooking,
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        receiptNumber: payment.receiptNumber,
        ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
        ...(payment.discountUsd > 0 ? { discountAmount: payment.discountUsd } : {}),
      });
      setSubmittedReference(payment.paymentReference);
    } catch {
      setBookingError(t(
        'Не удалось проверить заказ. Войдите в личный кабинет и откройте список заказов. Если заказа нет, проверьте цену и промокод и попробуйте снова.',
        'Unable to verify the order. Check sign-in, price, promo code and order history before retrying.'
      ));
    } finally {
      checkoutLock.current = false;
      setSubmittingPayment(false);
    }
  };

  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnquiryError(null);
    if(enquiryLock.current)return;
    if(enquiryTopic.trim().length<2||(isAuthenticated&&!enquiryName.trim())||enquiryDate&&enquiryDate<today){
      setEnquiryError(t('Укажите тему и имя. Если выбираете дату, укажите сегодня или более поздний день.','Add your name and subject. If setting a date, choose today or later.'));
      return;
    }
    if (enquiryBody.length>1800 || (brief.time && (!enquiryDate||invalidServiceTime(enquiryDate,brief.time,destinationId)))) {
      setEnquiryError(enquiryBody.length>1800?t('Сократите запрос до 1 800 символов.','Shorten the request to 1,800 characters.'):t('Выберите дату и будущее время.','Choose a date and future local time.'));
      return;
    }
    if(requestKind==='vehicle'&&((answers.start&&invalidServiceTime(enquiryDate,answers.start,destinationId))||
       (answers.end&&invalidServiceTime(answers.returnDate||'',answers.end,destinationId)))){
      setEnquiryError(t('Для указанного времени выберите дату в будущем или более позднее время сегодня.','Choose a future local date and time for each specified time.'));return
    }
    if(requestKind==='vehicle'&&answers.returnDate&&(!enquiryDate||answers.returnDate<enquiryDate||(answers.returnDate===enquiryDate&&answers.start&&answers.end&&answers.end<=answers.start))){
      setEnquiryError(t('Выберите получение до возврата.','Choose pickup before return.'));return
    }
    if (!requestKind&&enquiryMessage.trim().length<2) {
      setEnquiryError(t('Опишите, какая услуга вам нужна.', 'Please describe the service you need.'));
      return;
    }
    if (guestTransfer && transferReview) {
      if (!guestForm.value) {
        setEnquiryError(t('Укажите имя и телефон с кодом страны.','Add your name and a phone number with the country code.'));
        return;
      }
      enquiryLock.current=true;
      setEnquirySending(true);
      try {
        const body=JSON.stringify({guest:guestForm.draft,title:enquiryTopic.trim(),message:enquiryBody,review:transferReview});
        // The same details reuse one id, so a retry after a lost answer cannot create a second request.
        if (guestAttempt.current?.body!==body) guestAttempt.current={body,id:crypto.randomUUID()};
        const response=await fetch('/api/guest/transfer',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...JSON.parse(body),requestId:guestAttempt.current.id}),signal:AbortSignal.timeout(20000)});
        if (response.status===409) {
          setEnquiryError(t('Не удалось подтвердить время или тариф. Вернитесь к поездке и обновите расчёт.','Time or fare could not be confirmed. Edit the trip and refresh the estimate.'));
          return;
        }
        if (response.status===429) {
          setEnquiryError(t('Слишком много заявок подряд. Напишите нам в WhatsApp.','Too many requests in a row. Please message us on WhatsApp.'));
          return;
        }
        if (!response.ok) throw Error(String(response.status));
        const {reference}=await response.json() as {reference:string};
        forgetSchedule('airport-hkt');
        setGuestReply(replyText(guestForm.value,t)+' · '+t('Заявка','Request')+' '+reference);
        setEnquirySent(true);
      } catch {
        setEnquiryError(t('Не удалось сохранить запрос. Напишите нам в WhatsApp или по электронной почте.','Could not save enquiry. You can message us directly via WhatsApp or Email below.'));
      } finally {
        enquiryLock.current=false;
        setEnquirySending(false);
      }
      return;
    }
    if (!canAsk) {
      void signIn.signIn();
      return;
    }
    if (!onCreateEnquiry) return setEnquiryError(t('Заявки временно недоступны. Свяжитесь с нами напрямую.','Enquiries are temporarily unavailable. Please contact us directly.'));
    enquiryLock.current=true;
    setEnquirySending(true);
    try {
      if(transferReview&&(destinationId!=='phuket'||enquiryDate!==transferReview.outbound.date||!await verifyTransferReview(transferReview))){
        if (!signIn.isCurrent()) return;
        setEnquiryError(t('Не удалось подтвердить время или тариф. Вернитесь к поездке и обновите расчёт.','Time or fare could not be confirmed. Edit the trip and refresh the estimate.'))
        return
      }
      if (!signIn.isCurrent()) return;
      const transferLink=transferReview?resolveTransferBooking(transferStaysRef.current,transferBookingId):undefined;
      if(transferLink?.kind==='invalid'){
        setEnquiryError(t('Не удалось проверить связь. Обновите брони и повторите попытку.','Could not verify the link. Refresh bookings and retry.'));
        return;
      }
      await onCreateEnquiry({
        enquiryType: 'service_enquiry',
        onCreated:id=>{if(signIn.isCurrent())thread(id)},
        ...(requestKind==='vehicle'&&answers.returnDate&&answers.returnDate>enquiryDate?{checkOutDate:answers.returnDate}:{}),
        ...(answers.adults?{guests:Number(answers.adults)+Number(answers.children||0)}:{}),
        subjectTitle: enquiryTopic.trim() || `${destinationName} Service Enquiry`,
        serviceId: enquiryServiceId,
        targetOwnerId: enquiryTargetOwnerId,
        partnerId: enquiryPartnerId,
        relatedBookingId: transferReview?(transferLink?.kind==='linked'?transferLink.id:undefined):personalStays.find(b=>b.id===preselectedBookingId)?.id,
        clientName: enquiryName.trim() || requestProfile?.name || 'Guest',
        clientEmail: enquiryEmail.trim() || requestProfile?.email || '',
        clientPhone: enquiryPhone.trim() || requestProfile?.phone || '',
        ...(transferReview?transferEnquiryFields(transferReview):{checkInDate:enquiryDate||undefined}),
        message: enquiryBody,
      });
      if (!signIn.isCurrent()) return;
      forgetSchedule(draftKey)
      if(transferReview)forgetSchedule('airport-hkt')
      if(!isAuthenticated)setGuestReply(t('Ответим по указанному контакту.','We will reply to the contact you gave.'));
      setEnquirySent(true);
    } catch (err) {
      if (!signIn.isCurrent()||guestCancelled(err)) return;
      console.error('ServicesMarketplace operation failed');
      setEnquiryError(
        t(
          'Не удалось сохранить запрос. Напишите нам в WhatsApp или по электронной почте.',
          'Could not save enquiry. You can message us directly via WhatsApp or Email below.'
        )
      );
    } finally {
      if (signIn.isCurrent()) {
        enquiryLock.current=false;
        setEnquirySending(false);
      }
    }
  };

  const handleSubmitProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if(!canCreateServiceCategory(newProv.category,canonicalServiceCategories,serviceCategoriesSource)){setCreateError(t('Категория услуги недоступна. Проверьте справочник.','Service category unavailable. Check the registry.'));return;}
    if (!newProv.name.trim() || !newProv.description.trim()) {
      setCreateError(t('Заполните название и описание услуги.', 'Please fill in service name and scope.'));
      return;
    }
    const tariff=providerTariff(newProv.priceAmount,newProv.priceRate);
    if(!tariff){
      setCreateError(t('Укажите цену от 1 до 100 000 USD целыми долларами и единицу расчёта без цены и валюты.', 'Enter a whole-dollar price from 1 to 100,000 USD and a billing unit without a price or currency.'));
      return;
    }
    setCreatingProvider(true);
    try {
      await onCreateProvider({
        destinationId,
        name: newProv.name.trim(),
        category: newProv.category,offerType:newProv.offerType,
        ...tariff,
        description: newProv.description.trim(),
      });
      setCreateMsg(
        isAdmin
          ? t('Услуга опубликована в каталоге.', 'Service published live to the marketplace.')
          : t('Карточка услуги отправлена на проверку.', 'Service submitted for review.')
      );
      setNewProv({offerType:'',
        name: '',
        category: 'visa',
        priceAmount: '',
        priceRate: '',
        description: '',
      });
      setTimeout(() => {
        setShowCreateModal(false);
        setCreateMsg(null);
      }, 1800);
    } catch (err) {
      console.error('ServicesMarketplace operation failed');
      setCreateError(t('Не удалось сохранить услугу. Попробуйте ещё раз.', 'Could not save service. Please retry.'));
    } finally {
      setCreatingProvider(false);
    }
  };

  const quoteRequest = t('Уточните, пожалуйста, доступность и итоговую стоимость.', 'Please confirm availability and the total price.');
  const contactSubject = [destinationName, enquiryTopic.trim() || t('Услуги', 'Services')].join(' · ');
  const contactText = [enquirySent&&threadId,contactSubject, enquiryDate, enquiryBody || quoteRequest].filter(Boolean).join('\n');
  const activeEnquiryWhatsappUrl = buildAdminWhatsAppUrl(contactText);
  const activeEnquiryMailtoUrl = buildAdminMailtoUrl(contactSubject, contactText);

  const bookedItemTitle = bookingForCar
    ? bookingForCar.title
    : bookingForOffering
      ? bookingForOffering.title
      : bookingForProvider?.name || 'Service';

  return (
    <div className="space-y-4">
      {browse.header(destinationName,selectedCategory==='flowers'?t('Цветы и подарки','Flowers and gifts'):selectedCategory==='auto_rental'?t('Аренда транспорта','Vehicle rental'):canonicalServiceCategories.find(c=>c.id===selectedCategory)?.[lang==='ru'?'labelRu':'labelEn']||SERVICE_GROUPS_META.find(g=>'group:'+g.id===selectedCategory)?.[lang==='ru'?'labelRu':'labelEn']||marketLabel(t,'services'))}
      {browseNav && selectedCategory !== 'All' && (
        <SectionChips
          label={t('Разделы услуг', 'Service sections')}
          all={{ active: false, open: () => { resetCategory?.(); setSelectedCategory('All'); } }}
          items={niches.filter((n) => n[0] === 'services').map((niche) => ({
            id: niche[1], title: t(niche[2], niche[3]), active: selectedCategory === niche[5], open: () => browseNav.open(niche),
          }))}
        />
      )}
      {isAdmin&&selectedCategory==='auto_rental'&&<MigrateVehicleTerms region={destinationId} registry={termRegistry} bindings={bindings}/>}

      {isAdmin&&destinationId==="phuket"&&selectedCategory==="transfer"&&<TransferTermsEditor/>}
      {destinationId==="phuket"&&selectedCategory==="transfer"&&<AirportTransfer searchDate={selectedServiceDate(quickDate,today)} submitted={!!transferReview&&enquirySent} today={today} request={(title,date,message,review,arrivalBookingId)=>{handleOpenEnquiry(title);transferMode(review);const offered=arrivalBookingId??preselectedBookingId??'';setTransferBookingId(offered);setTransferOffer(offered);setEnquiryDate(date);setEnquiryMessage(message)}}/>}
      {policyNotice && <p role="alert" className="rounded-card bg-ochre-50 p-3 text-sm text-ochre">{policyChanged}</p>}
      <div className="space-y-8">
        <div className="space-y-4">
          <>
          <StorefrontQuery
            value={searchQuery}
            setValue={setSearchQuery}
            label={t('Поиск услуг', 'Search services')}
            fieldLabel={t('Что нужно?', 'What do you need?')}
            placeholder={
              selectedCategory === 'flowers'
                ? t('Букет, цветы, район…', 'Bouquet, flowers, district…')
                : selectedCategory === 'auto_rental' || selectedCategory === 'group:auto_rental'
                  ? t('Марка, модель или район…', 'Make, model or district…')
                  : selectedCategory === 'All'
                    ? t('Трансфер, цветы или аренда авто', 'Transfer, flowers or car hire')
                    : t('Название услуги или район…', 'Service or district…')
            }
            fields={
              <>
                <label className="flex-1 min-w-[130px] flex items-center gap-2 px-3 py-1.5 rounded-ctl hover:bg-mist/80 text-left cursor-pointer">
                  <MapPin className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="hidden md:block text-xs font-semibold text-muted leading-tight">
                      {t('Где', 'Where')}
                    </span>
                    <select
                      aria-label={t('Район', 'Area')}
                      value={serviceArea}
                      onChange={(e) => setServiceArea(e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs sm:text-sm font-medium text-ink cursor-pointer"
                    >
                      <option value="">{t('Любой район', 'Any area')}</option>
{serviceDistricts.map((id) => <option key={id} value={id}>{areaLabel(id, t)}</option>)}
                    </select>
                  </span>
                </label>

                <div className="flex-1 min-w-[140px] flex items-center gap-1.5 px-3 py-1 rounded-ctl hover:bg-mist/80">
                  <Calendar className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <span className="hidden md:block text-xs font-semibold text-muted leading-tight">
                      {t('Когда', 'When')}
                    </span>
                    <BookingDate
                      aria-label={t('Дата услуги', 'Service date')}
                      type="date"
                      min={today}
                      value={quickDate}
                      onChange={(e) => setQuickDate(e.target.value)}
                    />
                  </div>
                  {quickDate && (
                    <button
                      type="button"
                      onClick={() => setQuickDate('')}
                      aria-label={t('Убрать дату', 'Remove date')}
                      className="min-h-8 min-w-8 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-mist cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </>
            }
          />
          {fleetSearch&&(nicheCars.length>0||nicheProviders.some(p=>!!providerKey(p))||nicheOffers.some(o=>!!offerKey(o)||isVehicle(o)&&o.pricingUnit==='per_day')||directory.length>0)&&<div className="market-vehicle-filter grid grid-cols-2 gap-2 text-sm">
            <label className="min-w-0">{t('Получение','Pickup date')}
              <BookingDate type="date" min={today} value={quickDate} className="min-h-11 w-full rounded-ctl border px-2" onChange={e=>setQuickDate(e.target.value)}/>
            </label>
            <label>{t('Срок аренды','Rental period')}
              <select className="w-full min-h-11 rounded-ctl border px-2 bg-white" value={fleetDays} onChange={e=>setFleetDays(Number(e.target.value))}>
                {Array.from({length:60},(_,i)=><option key={i} value={i+1}>{i+1} {t('сут.',i===0?'day':'days')}</option>)}
              </select>
            </label>
            <details className="col-span-2" open={timed||undefined}>
              <summary className="cursor-pointer min-h-11 py-3 font-medium text-brand">
                {t('Время получения и возврата','Pickup and return times')} · {destinationZone(destinationId)}
              </summary>
              <div className="grid grid-cols-2 gap-2">
                <label className="min-w-0">{t('Получение','Pickup')}
                  <input className="block min-h-11 w-full rounded-ctl border px-2 text-base" type="time" value={pickupClock} onChange={e=>setPickupClock(e.target.value)}/>
                </label>
                <label className="min-w-0">{t('Возврат','Return')} {fleetPeriod?.end}
                  <input className="block min-h-11 w-full rounded-ctl border px-2 text-base" type="time" value={returnClock} onChange={e=>setReturnClock(e.target.value)}/>
                </label>
              </div>
              {timed&&<button type="button" className="min-h-11 text-brand underline" onClick={()=>{setPickupClock('');setReturnClock('')}}>{t('Сбросить время','Clear times')}</button>}
            </details>
            {uncertainFare&&<p role="status" className="col-span-2 text-sm text-ochre">
              {!fleetPeriod?t('Выберите дату получения.','Choose a pickup date.'):invalidPickup?t('Выберите будущее время получения.','Choose a future pickup time.'):fleetTiming?.status==='quote'?t('При более позднем возврате итог подтвердит прокатчик.','The supplier will quote the total for a late return.'):t('Укажите оба времени или сбросьте их.','Enter both times or clear them.')}
            </p>}
          </div>}
          <MobileFilters
            quick={
              selectedCategory === 'All' ? (
                <>
                  {(
                    [
                      { id: 'travel', trail: ['travel'], ru: 'Трансферы', en: 'Transfers', iconKey: 'transfers' },
                      { id: 'cars', trail: ['cars'], ru: 'Авто', en: 'Cars', iconKey: 'cars' },
                      { id: 'flowers', trail: ['flowers'], ru: 'Цветы', en: 'Flowers', iconKey: 'flowers' },
                      { id: 'bikes', trail: ['bikes'], ru: 'Байки', en: 'Bikes', iconKey: 'bikes' },
                      { id: 'airport', trail: ['travel', 'airport'], ru: 'Fast Track', en: 'Fast Track', iconKey: 'fast_track' },
                      { id: 'law', trail: ['law'], ru: 'Юристы', en: 'Legal help', iconKey: 'legal' },
                    ] as const
                  ).map((chip) => {
                    const active =
                      chip.trail.length === 2
                        ? browse.trail[0] === 'travel' && browse.trail[1] === 'airport'
                        : browse.trail[0] === chip.trail[0] && browse.trail.length === 1;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          browse.choose(active ? [] : [...chip.trail]);
                          setCarCapacityFilter('all');
                          setGear('all');
                        }}
                        className={`shrink-0 inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-ocean-50 border-ocean text-ocean-ink font-semibold'
                            : 'bg-field border-line text-ink hover:border-ocean'
                        }`}
                      >
                        <PlatformIcon iconKey={chip.iconKey} category="sector" size="xs" />
                        <span>{t(chip.ru, chip.en)}</span>
                      </button>
                    );
                  })}
                </>
              ) : (
                browse.quick
              )
            }
            inventoryLabel={flowerGuides > 0}
            activeCount={
              browse.count +
              [
                timed,
                fleetDays !== 3,
                Boolean(searchQuery.trim()),
                Boolean(serviceArea),
                sortBy !== 'featured',
                teamFilter !== 'all',
                billingFilter !== 'all',
                carCapacityFilter !== 'all',
                gear !== 'all',
              ].filter(Boolean).length
            }
            resultCount={resultCount}
            onClear={resetFilters}
          >
          {/* Search & Structured Service Filters Bar */}
          <div className="[&_select]:min-w-0 [&_select]:max-w-full [&_select]:min-h-11 [&_button]:min-h-11 [&_label]:min-h-11 max-md:[&_select]:text-base max-md:[&_input]:text-base bg-field border border-line rounded-card p-3.5 shadow-card space-y-2.5 text-sm">
            {selectedCategory === 'All' && (
              <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-ink/[0.06]">
                {browse.quick}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">

              <select aria-label={t('Сортировка','Sort by')} value={sortBy}
                onChange={e=>setSortBy(e.target.value as ServiceSort)} className="min-w-0 rounded-ctl border px-3 py-2 bg-mist">
                <option value="featured">{t('По умолчанию','Recommended')}</option>
                <option value="price_asc">{t('Сначала дешевле','Lower prices first')}</option>
                <option value="price_desc">{t('Сначала дороже','Higher prices first')}</option>
              </select>
              <div className="flex items-center gap-1.5">
                <label className="min-w-0 flex-1 flex items-center gap-2 px-3 py-2 bg-mist rounded-ctl border">
                  <span className="whitespace-nowrap">{t('Дата услуги','Service date')}</span>
                  <BookingDate className="min-w-0 flex-1" type="date" min={today} value={quickDate}
                    onChange={e=>setQuickDate(e.target.value)}/>
                </label>
                {quickDate&&<button type="button" onClick={()=>setQuickDate('')} aria-label={t('Убрать дату','Remove date')}
                  className="min-h-11 min-w-11 rounded-ctl border border-line bg-mist font-semibold text-ink hover:border-brand">×</button>}
              </div>
              <select
                aria-label={t('Исполнитель', 'Execution team')}
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value as typeof teamFilter)}
                className="px-3 py-2 bg-mist border border-line rounded-ctl text-ink focus:border-brand cursor-pointer"
              >
                <option value="all">{t('Любой исполнитель', 'All teams & partners')}</option>
                <option value="inhouse">{t('Наша команда', 'In-house team')}</option>
                <option value="partner">{t('Партнёры', 'Verified Partners')}</option>
              </select>

              <select
                aria-label={t('Формат оплаты', 'Billing format')}
                value={billingFilter}
                onChange={(e) => setBillingFilter(e.target.value as typeof billingFilter)}
                className="px-3 py-2 bg-mist border border-line rounded-ctl text-ink focus:border-brand cursor-pointer"
              >
                <option value="all">{t('Любая периодичность', 'Any billing frequency')}</option>
                <option value="one_off">{t('Разовая услуга или пакет', 'One-off / Project')}</option>
                <option value="monthly">{t('Ежемесячное обслуживание', 'Monthly Retainer')}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-ink/[0.06]">
              <div className="flex flex-wrap items-center gap-2">
                {effectiveAreaFilter !== 'All' && nicheProviders.some(p => !p.area?.trim()) && (
                  <span>{t('Услуги без указанного района скрыты.', 'Services without a district are hidden.')}</span>
                )}
                {showCarsSection && (!browse.trail.length||['cars','bikes'].includes(browse.trail[0])) && (<>
                  <select className="min-h-11 rounded-ctl bg-mist border border-line px-2" aria-label={t('Коробка передач','Transmission')} value={gear} onChange={e=>setGear(e.target.value)}>
                  <option value="all">{t('Любая коробка','Any transmission')}</option><option value="auto">{t('Автомат','Automatic')}</option><option value="manual">{t('Механика','Manual')}</option></select>
                  <select
                    aria-label={t('Вместимость авто', 'Vehicle seats')}
                    value={carCapacityFilter}
                    onChange={(e) => setCarCapacityFilter(e.target.value as typeof carCapacityFilter)}
                    className="min-h-11 px-2.5 py-1 bg-mist border border-line rounded-ctl text-ink cursor-pointer"
                  >
                    <option value="all">{t('Любое число мест', 'Any seat count')}</option>
                    <option value="up_to_5">{t('До 5 мест', 'Up to 5 seats')}</option>
                    <option value="mpv_6_plus">{t('6 мест и больше', '6+ seats')}</option>
                  </select></>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-sm font-semibold text-brand hover:underline cursor-pointer"
                >
                  {t('Сбросить поиск и фильтры', 'Clear search and filters')}
                </button>
              )}
            </div>
          </div>

            {browse.facets(paths)}
        </MobileFilters>
          {browse.options}
          {flowerGuides > 0 && <section className="space-y-2">
            <BangGuide maxTHB={browse.maxTHB} pager={results} destinationId={destinationId} section="flowers" query={searchQuery}/>
          </section>}
          </>
          {!ready && (catalogState==='loading' || isAdmin) && <p role="status" aria-busy={catalogState==='loading'} className="rounded-card bg-mist p-3 text-sm">
            {catalogState==='loading'?t('Загружаем услуги…','Loading services…'):t('API поставщиков в оффлайн-режиме; показан справочник Пхукета.','Supplier API is offline; Phuket reference directory shown.')}
          </p>}
          {ready&&rentalAvailability.pending&&<div role="status" className="text-sm text-muted">
            {rentalAvailability.failed?t('Не удалось проверить календарь транспорта.','Could not check the vehicle calendar.'):t('Проверяем транспорт на весь срок аренды…','Checking the entire rental period…')}
            <button className="min-h-11 px-3 underline text-brand" type="button" onClick={rentalAvailability.retry}>{t('Повторить проверку','Retry')}</button>
          </div>}
          {ready&&<Picks service rows={[...offers,...people,...(showCarsSection?cars:[])]} ids={browse.ids} reviews={reviews}/>}
          <div className="flex flex-wrap gap-2">
          {!tickets.length&&isAuthenticated&&onGoToMyHub&&<button type="button" onClick={onGoToMyHub} className="min-h-11 text-sm text-brand px-3 underline">{t('Мои заказы','My orders')}</button>}
          {canPublish && (
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="min-h-11 px-4 py-2.5 bg-white border border-ink/[0.14] hover:border-brand text-ink hover:text-brand rounded-ctl text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAdmin ? t('Добавить сервис', 'Add Service') : t('Добавить услугу', 'Add a service')}</span>
          </button>
          )}</div>
          {!hasActiveFilters && (
            <MarketTree
              compact={selectedCategory !== 'All'}
              scope="services"
              paths={paths}
              roots={primaryServices.filter((r) => paths.some((p) => p[0].id === r.id))}
              trail={browse.trail}
              choose={(trail) => {
                browse.choose(trail);
                setCarCapacityFilter('all');
                setGear('all');
              }}
            />
          )}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
          <div className="min-w-0 space-y-4">
          <div className="space-y-4">
            {/* In-House 40+ Team & Vertical Property Care Offerings */}
            {ready&&offers.length>0&&<h2 className="text-lg font-semibold">{t('Предложения поставщиков','Supplier listings')}</h2>}
            {ready&&offers.map((off) => {
              const matchedVert = catalogVerticals.find((v) => v.id === off.verticalId);
              const subLabel =
                subcategoryLabel(off.subcategory, lang);
              const unitSuffix =
                lang === 'ru'
                  ? `/ ${PRICING_UNIT_RU[off.pricingUnit] || off.pricingUnit}`
                  : `/ ${off.pricingUnit.replace('per_', '')}`;

              return (
              <div
                key={off.id} data-offer-card="" id={'offer-'+off.id} tabIndex={-1}
                className="service-result bg-white border border-line p-4 md:p-6 rounded-card hover:border-brand/35 shadow-[0_2px_12px_rgba(20,23,26,0.03)] transition-colors flex flex-col md:flex-row justify-between gap-5 items-start md:items-center group"
              >
                  {browse.heart(off)}
                <div className="w-full shrink-0 self-start md:w-60"><MarketplaceMedia kind="service" listing={off} /></div>
                <div className="space-y-2.5 w-full max-w-xl min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-xs font-semibold text-brand">{[areaLabel(off.area,t),subLabel].filter(Boolean).join(' · ')}</p>
                  <h3 className="text-card text-ink group-hover:text-brand transition-colors">
                    {pickText(lang, off.title, off.titleRu)}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {publishedPrice(off.priceAmount) ? <InstantPriceConverter
                      usdAmount={off.priceAmount}
                      suffix={unitSuffix}
                      compact
                      tone="light"
                      priceClassName="font-mono font-bold tabular-nums text-ink text-xs"
                    /> : t('Цена по запросу','Price on request')}
                    <span>{off.durationLabel}</span>
                    {matchedVert && <span>{t(`Срок ответа — до ${matchedVert.slaMinutes} мин`, `Reply in ${matchedVert.slaMinutes} min`)}</span>}
                    {off.managedByInHouseTeam && (
                        <span className="inline-flex items-center gap-1 font-medium text-confirmed">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{t('Наша команда', 'In-house team')}</span>
                        </span>
                    )}
                  </div>

                  <p className="text-sm text-muted leading-relaxed">{pickText(lang, off.description, off.descriptionRu)}<LocalTranslation text={pickText(lang, off.description, off.descriptionRu)}/></p>

                  {vehicleCard(offerKey(off),off.capacity)}
                  {off.highlights && off.highlights.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-body">
                      {pickList(lang, off.highlights, off.highlightsRu).slice(0, 3).map((hl) => (
                        <span key={hl} className="inline-flex items-center gap-1.5">
                          <CheckCircle className="w-3.5 h-3.5 text-confirmed shrink-0" />
                          <span>{hl}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 self-stretch md:self-auto shrink-0">
                  {!isVehicle(off)&&kindFor(off)!=='vehicle'&&<CustomerSlots
                    ownerId={off.ownerId} listingId={off.id} source="catalogOfferings" kind={kindFor(off)==='flowers'?'flowers':'service'}
                    title={pickText(lang,off.title,off.titleRu)} destinationId={destinationId}
                    initialDate={quickDate} buyer={isAuthenticated?profile:null} onSignIn={onRequireAuth}/>}
                  {paymentActions(off, pickText(lang, off.title, off.titleRu), unitSuffix)}
                  <button
                    type="button"
                    onClick={() => handleOpenEnquiry(pickText(lang,off.title,off.titleRu), off.id, off.ownerId, off.partnerId,serviceKind(offeringPath(off)[0].id)?offeringPath(off)[0].id:off.verticalId)}
                    className="flex-1 min-h-11 px-4 py-2 bg-mist border border-line hover:border-brand text-ink hover:text-brand font-medium text-xs rounded-ctl transition-colors whitespace-nowrap text-center cursor-pointer"
                  >
                    {t('Проверить даты', 'Check dates')}
                  </button>
                </div>
              </div>
              );
            })}

            {ready&&results.more('offers',filteredOfferings.length)}
            {ready&&showCarsSection && scopedCars.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-brand inline-flex items-center gap-1.5">
                    <PlatformIcon iconKey="cars" category="sector" size="sm" />
                    <span>
                      {t('Аренда автомобилей', 'Car rentals')}
                    </span>
                  </span>
                  <span className="text-xs font-mono text-muted">
                    {scopedCars.length} {t('авто', 'vehicles')}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {cars.map((car) => (
                    <div
                      key={car.id} data-layout="vehicle" data-offer-card="" id={'fleet-'+car.id} tabIndex={-1}
                      className="relative bg-white border border-line rounded-card overflow-hidden hover:border-brand/35 shadow-[0_2px_12px_rgba(20,23,26,0.03)] flex flex-col justify-between group"
                    >
                      <div className="absolute right-2.5 top-2.5 z-10">{browse.heart(car)}</div>
                      <MarketplaceMedia kind="car" listing={car} />
                      <div className="p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                          <span className="text-ochre font-semibold">{areaLabel(car.area,t)}</span>
                          <div className="flex items-center gap-2.5">
                            <span className={`inline-flex items-center gap-1 font-medium ${publishedPrice(car.pricePerDay) ? 'text-confirmed' : 'text-brand'}`}>
                              <PlatformIcon iconKey={publishedPrice(car.pricePerDay) ? 'instant_book' : 'on_request'} category="mode" size="xs" />
                              <span>{publishedPrice(car.pricePerDay) ? t('Онлайн-бронь', 'Online booking') : t('По запросу', 'By request')}</span>
                            </span>
                            {!bindings[carKey(car.id)]&&<span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Users className="w-3.5 h-3.5" aria-hidden="true" /> {car.capacity} {t('мест', 'seats')}
                            </span>}
                          </div>
                        </div>
                        <h3 className="text-card text-ink">
                          {lang==='ru'&&car.titleRu||car.title}
                        </h3>
                        <p className="text-xs text-muted line-clamp-2"> {lang==='ru'&&car.specsRu||car.specs||car.description}</p>
                        {fleetSearch&&(()=>{
                          const estimate=vehiclePeriod(quickDate||today,today,fleetDays,'days',car)
                          return <p className="font-semibold text-brand text-sm">
                            {t('За выбранный срок','Rental estimate')} · {!uncertainFare&&estimate?.gross?formatPrice(estimate.gross):t('по запросу','on request')}
                            {quickDate&&estimate&&<span className="block text-xs font-normal">{t('Возврат','Return')} · {estimate.end}</span>}
                          </p>
                        })()}
                        {vehicleCard(carKey(car.id),car.capacity)}
                        {car.description&&car.specs&&<details className="text-xs text-muted"><summary className="cursor-pointer py-2">{t('Описание и условия','Details and terms')}</summary>{lang==='ru'&&car.descriptionRu||car.description}</details>}
                        {publishedPrice(car.pricePerWeek)&&<p className="text-xs text-muted">{t('От 7 дней','7+ days')} · {formatPrice(car.pricePerWeek)} {t('за неделю','per week')}</p>}
                        <div className="flex items-center justify-between pt-2 border-t border-ink/[0.06]">
                          {publishedPrice(car.pricePerDay) ? <InstantPriceConverter
                            usdAmount={car.pricePerDay}
                            suffix={t('/ сут', '/ day')}
                            compact
                            tone="light"
                            priceClassName="font-mono font-bold text-ink text-sm"
                          /> : t('Цена по запросу','Price on request')}
                          <button
                            type="button"
                            onClick={() => publishedPrice(car.pricePerDay)?handleOpenCarBooking(car):handleOpenEnquiry(car.title,car.id,car.ownerId,undefined,'cars')}
                            className="min-h-11 px-4 py-2 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-ctl cursor-pointer transition-colors"
                          >
                            {t('Проверить даты', 'Check dates')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {results.more('cars',scopedCars.length)}
              </div>
            )}

            {ready&&!rentalAvailability.pending&&resultCount===0&&!flowerGuides&&selectedCategory!=='transfer'&&(
              <div role="status" className="rounded-card bg-mist p-4 text-center text-sm">
                {hasActiveFilters?t('Нет совпадений. Измените условия поиска.','No matches. Try different filters.'):t('В этом разделе пока нет предложений.','No listings in this section yet.')}
                {(hasActiveFilters||selectedCategory!=='All')&&<button type="button" className="block mx-auto min-h-11 underline text-brand" onClick={()=>{
                  if(!hasActiveFilters){resetCategory?.();setSelectedCategory('All')}
                  resetFilters()
                }}>{hasActiveFilters?t('Сбросить поиск и фильтры','Clear search and filters'):t('Все услуги','All services')}</button>}
              </div>
            )}
            {ready&&people.length>0&&<h2 className="text-lg font-semibold">{t('Исполнители','Service providers')}</h2>}
            {ready&&(
              people.map((provider) => {
                const unitSuffix = provider.priceRate?.match(/\/\s*[^/$]+$/)?.[0] || t('/ услуга', '/ service');
                const provReviews = reviews.filter((r) => r.targetType === 'service' && r.targetId === provider.id);
                const avgReview =
                  provReviews.length > 0
                    ? (provReviews.reduce((acc, r) => acc + r.rating, 0) / provReviews.length).toFixed(1)
                    : null;
                return (
                <div
                  key={provider.id} data-offer-card="" id={'provider-'+provider.id} tabIndex={-1}
                  className="service-result bg-white border border-line p-4 md:p-6 rounded-card hover:border-brand/35 shadow-[0_2px_12px_rgba(20,23,26,0.03)] transition-colors flex flex-col md:flex-row justify-between gap-5 items-start md:items-center group"
                >
                  {browse.heart(provider)}
                  <div className="w-full shrink-0 self-start md:w-60"><MarketplaceMedia kind="service" listing={{
                      title: pickText(lang, provider.name, provider.nameRu), image: provider.image, area: provider.area || ''
                    }} /></div>
                <div className="space-y-2 w-full max-w-xl min-w-0 [overflow-wrap:anywhere]">
                    {vehicleCard(providerKey(provider))}
                    <p className="text-xs font-semibold text-brand">{[areaLabel(provider.area,t),label(servicePath(provider)[2],lang)].filter(Boolean).join(' · ')}</p>
                    <h3 className="text-card text-ink group-hover:text-brand transition-colors">
                      {pickText(lang, provider.name, provider.nameRu)}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      {publishedPrice(provider.priceAmount) ? <InstantPriceConverter
                        usdAmount={provider.priceAmount}
                        suffix={unitSuffix}
                        compact
                        tone="light"
                        priceClassName="font-mono font-bold tabular-nums text-ink text-xs"
                      /> : t('Цена по запросу','Price on request')}
                      {avgReview !== null && <span className="tabular-nums text-ink font-medium">
                        <span className="text-gold">★</span> {avgReview} ({provReviews.length})
                      </span>}
                      {provider.verifiedBadge && (
                        <>
                          <span className="inline-flex items-center gap-1 font-medium text-confirmed">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{t('Исполнитель проверен', 'Vetted by our team')}</span>
                          </span>
                        </>
                      )}
                      {provider.partnerConfirmationSlaHours && (
                        <>
                          <span className="text-brand font-medium">
                            {t(`Срок ответа — до ${provider.partnerConfirmationSlaHours} ч`, `Reply within ${provider.partnerConfirmationSlaHours}h`)}
                          </span>
                        </>
                      )}
                      {provider.approvalStatus !== 'approved' && (
                        <>
                          <span className="text-ochre font-medium capitalize">{provider.approvalStatus}</span>
                        </>
                      )}
                    </div>

                    <p className="text-sm text-muted leading-relaxed">{pickText(lang, provider.description, provider.descriptionRu)}<LocalTranslation text={pickText(lang, provider.description, provider.descriptionRu)}/></p>
                    {provReviews[0] && (
                      <p className="text-xs text-confirmed italic">
                        «{provReviews[0].comment}» — {provReviews[0].authorName}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 self-stretch md:self-auto shrink-0">
                    {provider.category!=='auto_rental'&&kindFor(provider)!=='vehicle'&&<CustomerSlots
                      ownerId={provider.ownerId} listingId={provider.id} source="serviceProviders" kind={kindFor(provider)==='flowers'?'flowers':'service'}
                      title={pickText(lang,provider.name,provider.nameRu)} destinationId={destinationId}
                      initialDate={quickDate} buyer={isAuthenticated?profile:null} onSignIn={onRequireAuth}/>}
                    {paymentActions(provider, pickText(lang, provider.name, provider.nameRu),
                      unitSuffix)}
                    <button
                      type="button"
                      onClick={() => handleOpenEnquiry(pickText(lang,provider.name,provider.nameRu), provider.id, provider.ownerId, provider.partnerId,serviceKind(servicePath(provider)[0].id)?servicePath(provider)[0].id:provider.category)}
                      className="flex-1 min-h-11 px-4 py-2 bg-mist border border-line hover:border-brand text-ink hover:text-brand font-medium text-xs rounded-ctl transition-colors whitespace-nowrap text-center cursor-pointer"
                    >
                      {t('Проверить даты', 'Check dates')}
                    </button>
                  </div>
                </div>
                );
              })
            )}
          </div>
          {ready&&results.more('providers',filteredProviders.length)}
          <PhuketServiceCards
            discovery={selectedCategory==='All'&&!hasActiveFilters}
            rows={results.visible('local',localRows)}
            total={localRows.length}
            ask={(title, id, cat) => handleOpenEnquiry(title, id, undefined, undefined, cat ?? selectedCategory)}
            ids={browse.ids}
            toggle={browse.toggle}
            headerAction={
              <select
                aria-label={t('Сортировка списка', 'Sort offers')}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ServiceSort)}
                className="min-h-10 rounded-full border border-line bg-white px-3.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="featured">{t('Рекомендуемые', 'Recommended')}</option>
                <option value="price_asc">{t('Сначала дешевле', 'Price: low to high')}</option>
                <option value="price_desc">{t('Сначала дороже', 'Price: high to low')}</option>
              </select>
            }
            helperStrip={
              <TeamHelperStrip
                title={t('Нужно что-то особенное?', 'Need something specific?')}
                description={t(
                  'Укажите место и время. Наша команда уточнит детали у местных исполнителей и подтвердит условия.',
                  'Tell us where and when. Our team can check local providers and confirm the details.'
                )}
                message={t(
                  'Здравствуйте. Подскажите, пожалуйста, по услугам на Пхукете.',
                  'Hello! I would like help arranging a service in Phuket.'
                )}
                secondaryAction={
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenEnquiry(
                        t(`Подбор услуги · ${destinationName}`, `Service request · ${destinationName}`)
                      )
                    }
                    className="min-h-11 px-4 rounded-ctl bg-white border border-line hover:border-brand text-ink hover:text-brand font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('Оставить заявку', 'Send enquiry')}</span>
                  </button>
                }
              />
            }
          />
          {results.more('local',localRows.length)}
          </div>
          <ConciergeRequestRail type="service_enquiry" destinationId={destinationId} authenticated={isAuthenticated} login={onRequireAuth} send={onCreateEnquiry}/>
          </div>
        </div>

        {/* Assistance and existing orders */}
        <div className="grid gap-4 items-start">
          {!localRows.length && (
            <TeamHelperStrip
              title={t('Не нашли нужную услугу?', 'Can’t find the service you need?')}
              description={t(
                'Опишите задачу. Менеджер проверит, кто может её выполнить.',
                'Describe your task. Our team will check availability with local providers.'
              )}
              message={t(
                `Здравствуйте. Мне нужна помощь с подбором услуги (${destinationName}).`,
                `Hello! I have a service enquiry in ${destinationName}.`
              )}
              secondaryAction={
                <button
                  type="button"
                  onClick={() =>
                    handleOpenEnquiry(
                      t(`Подбор услуги · ${destinationName}`, `Service request · ${destinationName}`)
                    )
                  }
                  className="min-h-11 px-4 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('Оставить заявку', 'Send enquiry')}</span>
                </button>
              }
            />
          )}

          {tickets.length>0 && <div className="bg-white border border-line p-6 rounded-card space-y-5">
            <div>
              <h3 className="text-card text-ink">
                {t('Мои заказы', 'My service orders')}
              </h3>
              {isAuthenticated && rails.directSupplier && onGoToMyHub && (
                <button type="button" className="text-sm text-brand underline py-2" onClick={onGoToMyHub}>
                  {t('Открыть в профиле заказы у поставщиков', 'Direct orders in profile')}
                </button>
              )}
              <p className="text-xs text-muted mt-1">
                {isAuthenticated
                  ? t(
                      'Здесь можно проверить статус заявки. Подтверждайте выполнение только после оказания услуги.',
                      'Review your active requests and confirm job completion once work is delivered.'
                    )
                  : t(
                      'Войдите через Google, чтобы заказывать услуги и следить за их выполнением.',
                      'Sign in with Google to view or request services.'
                    )}
              </p>
            </div>

            <div className="space-y-3">
              {tickets.map((ticket) => {
                  const isCompleted = ticket.status === 'completed';
                  return (
                    <div
                      key={ticket.id}
                      className={`p-4 rounded-card border text-left space-y-3 transition-colors ${
                        isCompleted
                          ? 'bg-wash/60 border-ink/[0.06] text-muted'
                          : 'bg-mist border-ink/[0.1] text-ink'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <span className="font-medium text-sm block text-ink truncate">
                            {ticket.providerName}
                          </span>
                          <span className="text-xs text-muted capitalize">
                            {enumLabel(ticket.category, t)} ·{' '}
                            <span className="font-mono tabular-nums">{ticket.dateScheduled}</span>
                          </span>
                        </div>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap shrink-0 capitalize ${
                            isCompleted
                              ? 'text-confirmed'
                              : ticket.status === 'in_progress'
                                ? 'text-ochre'
                                : 'text-brand'
                          }`}
                        >
                          {enumLabel(ticket.status, t)}
                        </span>
                      </div>

                      <DeliveryPointLink point={ticket.deliveryPoint}/>
                      {ticket.notes && (
                        <p className="text-xs text-muted leading-snug">{ticket.notes}</p>
                      )}

                      <div className="flex justify-between items-center text-xs pt-2 border-t border-line">
                        <span className="text-muted">{t('Итого', 'Total')}</span>
                        <span className="text-ink font-mono font-semibold tabular-nums">
                          {formatPrice(ticket.price)} {currency}
                        </span>
                      </div>

                      {!isCompleted && ticket.status !== 'cancelled' && (ledgerEnforced() ? (
                        <p className="text-xs text-muted">
                          {t('После оказания услуги подтвердите выполнение в личном кабинете.',
                             'Confirm completion in your profile after the service is delivered.')}
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onCompleteTicket(ticket)}
                          className="w-full py-2 px-3 bg-brand hover:bg-brand-hover text-white rounded-ctl font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileCheck className="w-3.5 h-3.5" />
                          <span>{t('Подтвердить выполнение', 'Confirm Job Completed')}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
            </div>
          </div>}
        </div>
      </div>

      {direct && profile && canSubmitDirect && (
        <DirectServiceOrderForm
          selection={direct}
          kind={kindFor(currentDirect)}
          destinationId={destinationId}
          buyerId={profile.userId}
          demo={rails.demo}
          onClose={() => setDirect(null)}
          onGoToMyHub={onGoToMyHub}
        />
      )}

      {/* Booking Dialog Modal */}
      <AnimatePresence>
        {(bookingForProvider || bookingForOffering || bookingForCar) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white text-ink border border-line rounded-card max-w-md w-full order-sheet max-h-[90dvh] overflow-y-auto shadow-2xl"
              role="dialog" aria-modal="true" aria-label={t('Заявка', 'Order request')}
            >
              <div className="px-6 py-4 bg-mist border-b border-line flex items-center justify-between">
                <span className="font-display font-semibold text-sm text-ink">
                  {bookingForCar||vehicle
                    ? t('Прокат транспорта', 'Request a vehicle')
                    : bookingForOffering
                      ? t('Заявка нашей команде', 'Request a service')
                      : t('Заказ услуги', 'Request a service')}
                </span>
                <button
                  type="button"
                  disabled={submittingPayment}
                  aria-label={t('Закрыть', 'Close')}
                  onClick={() => {
                    setBookingForProvider(null);
                    setBookingForOffering(null);
                    setBookingForCar(null);
                  }}
                  className="text-muted hover:text-ink transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {submittedReference ? (
                <div className="p-7 text-center space-y-4">
                  <div className="w-12 h-12 rounded-card bg-confirmed-50 border border-confirmed/30 text-confirmed flex items-center justify-center mx-auto">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <h4 className="text-subhead text-ink">
                    {t('Заявка отправлена', 'Request submitted')}
                  </h4>
                  <div role="status" className="text-sm text-muted leading-relaxed">
                    {t('Дождитесь подтверждения и проверьте статус счёта в личном кабинете. Не платите повторно.',
                       'Your request requires confirmation. Check your invoice in your account. Do not pay twice.')}
                    <code className="block mt-2 break-all select-all">{submittedReference}</code>
                  </div>
                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBookingForProvider(null);
                        setBookingForOffering(null);
                        setBookingForCar(null);
                        setSubmittedReference(null);
                      }}
                      className="w-full py-2 text-xs text-muted hover:text-ink cursor-pointer"
                    >
                      {t('Готово', 'Done')}
                    </button>
                  </div>
                </div>
              ) : (
                <fieldset disabled={submittingPayment} className="p-6 space-y-4 text-sm min-w-0">
                  <div>
                    <h4 className="text-subhead text-ink">
                      {bookedItemTitle}
                    </h4>
                    <p className="text-muted mt-0.5 text-xs capitalize">
                      {bookingForCar
                        ? `${areaLabel(bookingForCar.area,t)} · ${bookingForCar.specs}`
                        : bookingForOffering
                          ? `${bookingForOffering.subcategory} · ${bookingForOffering.durationLabel}`
                          : `${bookingForProvider?label(servicePath(bookingForProvider)[2],lang):''} · ${bookingForProvider?.priceRate}`}
                    </p>
                    {bookingForOffering?.highlights && bookingForOffering.highlights.length > 0 && (
                      <div className="mt-2.5 bg-mist border border-line rounded-card p-3 space-y-1 text-xs text-body">
                        <span className="text-xs font-semibold text-ink block mb-1">
                          {t('Что входит в услугу', 'Included in service')}
                        </span>
                        {bookingForOffering.highlights.map((hl) => (
                          <div key={hl} className="flex items-center gap-1.5">
                            <CheckCircle className="w-3.5 h-3.5 text-confirmed shrink-0" />
                            <span>{hl}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {bookingError && (
                    <div role="alert" className="p-2.5 rounded-ctl bg-danger-50 border border-danger/35 text-danger text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{bookingError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-brand" />
                        <span>{t('Дата начала', 'Preferred date')}</span>
                      </label>
                      <BookingDate
                        type="date"
                        min={today}
                        aria-label={t('Дата начала', 'Preferred date')}
                        value={targetDate}
                        onChange={(e) => setTargetDate(e.target.value)}
                        className="w-full p-2.5 border border-ink/[0.14] bg-mist text-ink rounded-card text-sm font-mono tabular-nums focus:border-brand [color-scheme:light]"
                      />
                      {closed && <p role="alert" className="text-danger">{t('Выбранные даты недоступны. Укажите другие.', 'Dates unavailable. Choose different dates.')}</p>}
                    </div>
                    {vehicle&&maxUnits>1&&<label className="text-xs">
                      {unit==='monthly'?t('Месяцев','Months'):unit==='per_person'?t('Пассажиров','Passengers'):unit==='per_hour'?t('Часов','Hours'):t('Количество дней','Rental days')}
                      <input className="block w-full rounded-ctl border p-3" type="number" min={1} max={maxUnits} value={units||''} onChange={e=>setUnits(Number(e.target.value))}/>
                      {invalidRental&&<span role="alert">{t('Допустимо от 1 до ','Enter 1 to ')}{maxUnits}</span>}
                    </label>}
                    {bookingForCar?vehicleCard(carKey(bookingForCar.id),bookingForCar.capacity):bookingForOffering?vehicleCard(offerKey(bookingForOffering),bookingForOffering.capacity):bookingForProvider?vehicleCard(providerKey(bookingForProvider)):null}
                    {bookingForCar && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted block">
                          {t('Количество дней', 'Rental days')}
                        </label>
                        <input
                          type="number"
                          aria-label={t('Количество дней', 'Rental days')}
                          min={1}
                          max={60}
                          value={carRentalDays||''}
                          onChange={(e) => setCarRentalDays(Number(e.target.value))}
                          className="w-full p-2.5 border border-ink/[0.14] bg-mist text-ink rounded-ctl text-sm font-mono tabular-nums focus:border-brand"
                        />
                      </div>
                    )}
                  </div>

                  {personalStays.length > 0 && (
                    <div>
                      <label className="text-xs font-medium text-muted block mb-1">
                        {t('Выберите бронирование жилья, если услуга с ним связана', 'Link to your stay booking (optional)')}
                      </label>
                      <select
                        value={activeLink||''}
                        onChange={(e) => setSelectedBookingId(e.target.value)}
                        className="w-full p-2.5 border border-ink/[0.14] bg-mist text-ink rounded-ctl text-xs focus:border-brand"
                      >
                        <option value="">{t('Без бронирования жилья', 'Standalone order')}</option>
                        {personalStays.map((bk) => (
                          <option key={bk.id} value={bk.id}>
                            {bk.stayTitle} ({bk.checkInDate})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-medium text-muted block mb-1">
                      {kind==='vehicle'?t('Место получения','Pickup location'):kind==='flowers'?t('Адрес доставки','Delivery address'):t('Адрес оказания услуги', 'Service address')}
                    </label>
                    <AddressPresets destinationId={destinationId} onChoose={(address,point)=>{setServiceAddress(address);setDeliveryPoint(point)}}/>
                    <GooglePlacesSearchInput
                      destinationId={destinationId}
                      value={serviceAddress}
                      onChange={(text)=>{setServiceAddress(text);setDeliveryPoint(undefined)}}
                      onSelectPlace={(place) => setServiceAddress(place.formattedAddress || place.name)}
                      onCoordinatesChange={setDeliveryPoint}
                      placeholder={t('Начните вводить адрес или название жилого комплекса', 'Villa, condo or address — Google Maps suggestions')}
                      inputClassName="w-full p-2.5 pl-9 border border-ink/[0.14] bg-mist text-ink rounded-card text-xs focus:outline-none focus:border-brand"
                    />
                  </div>
                  <DeliveryPointPicker value={deliveryPoint} onChange={setDeliveryPoint} destinationId={destinationId}/>
                   {invalidTime&&<p role="alert">{t('Выберите будущее время по местному часовому поясу.','Choose a future time at the destination.')}</p>}
                  <SupplierPreferences periodRental={!!periodRental} kind={kind} destinationId={destinationId} value={preferences} onChange={setPreferences}/>
                  {missingDelivery && <p role="status">{t('Укажите адрес доставки или отметьте точку на карте.', 'Enter a delivery address or select a pin.')}</p>}
                  {tooLong && <p role="alert">{t('Сократите адрес и пожелания. Вместе они не должны превышать 1 000 символов.', 'Shorten the address and instructions to 1,000 characters.')}</p>}
                  <div>
                    <label className="text-xs font-medium text-muted block mb-1">
                      {t('Комментарий (по желанию)', 'Details (optional)')}
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      placeholder={t(
                        'Не указывайте коды доступа и платёжные данные',
                        'Omit access codes and payment details'
                      )}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      className="w-full p-2.5 border border-ink/[0.14] bg-mist text-ink rounded-ctl text-xs focus:border-brand"
                    />
                  </div>

                  {periodRental&&<div className="space-y-2 rounded-card bg-mist p-3 text-sm text-ink">
                    {rentalPeriod?<p>{t('Возврат','Return')} · <strong>{new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(rentalPeriod.end+'T00:00:00Z'))}</strong>
                      {bookingForCar&&!unpricedTime&&<span className="block">{carRentalDays>=7?t('По недельному тарифу','Weekly rate applied'):t('По суточному тарифу','Daily rate applied')} · {t('до скидок','before discounts')} · <strong>{formatPrice(rentalPeriod.gross!)}</strong></span>}
                    </p>:<p role="alert">{t('Проверьте дату и срок аренды. Если тариф не указан, уточните его у поставщика.','Check pickup date and rental duration. Ask the supplier about missing rates.')}</p>}
                    <p className="text-xs text-muted">{t('До оплаты уточните время выдачи и возврата, категорию прав, залог, страховку, франшизу и лимит пробега.','Before paying, confirm pickup and return times, licence class, deposit, insurance, excess and mileage limits.')}</p>
                  </div>}
                  {vehicle&&!unpricedTime&&!invalidRental&&<output data-testid="rental-quote" className="block rounded-card bg-brand-50 p-3 text-sm text-ink">
                    {t('Аренда без учёта скидок','Rental before discounts')} · {formatPrice(vehicle.priceAmount)} × {qty} = <strong>{formatPrice(vehicle.priceAmount*qty)}</strong>
                  </output>}
                  {platformItem && !vehicle && <p className="rounded-card bg-brand-50 p-3 text-xs text-ink">
                    {t('Получатель оплаты — платформа. Не переводите деньги поставщику отдельно.',
                      'Pay the platform. Do not pay the supplier separately.')}
                  </p>}
                  {timing&&timing.status!=='incomplete'&&<p className="text-sm tabular-nums">
                    {timing.pickupLocal.replace('T',' ')} → {timing.returnLocal.replace('T',' ')} · {destinationZone(destinationId)}
                  </p>}
                  {timing?.status==='incomplete'?<p role="alert" className="text-sm">
                    {t('Укажите оба времени или оставьте оба поля пустыми.','Set both pickup and return times or leave both blank.')}
                  </p>:timing?.status==='quote'?<div className="rounded-card bg-mist p-3 space-y-2">
                    {lateFeeText&&<p className="font-semibold">{lateFeeText}</p>}
                    <p role="status">{t('Поздний возврат может изменить стоимость. Уточните условия и наличие у поставщика.',
                      'A later return may change the total. Ask the supplier to confirm availability and charges.')}</p>
                    <button type="button" className="min-h-11 rounded-ctl bg-brand text-white px-3 disabled:opacity-60"
                      disabled={invalidTime||invalidRental||tooLong||closed||loading||submittingPayment}
                      onClick={()=>{
                        const item=bookingForCar??vehicle;
                        if(!item)return;
                        handleOpenEnquiry(item.title,item.id,item.ownerId,vehicle?.partnerId,'auto_rental');
                        const draft=vehicleRequestDraft(timing,serviceAddress,preferences.detail,orderNotes);
                        answer(draft.answers);
                        setEnquiryDate(draft.date);
                        setEnquiryMessage([quoteRequest,draft.notes].filter(Boolean).join('\n'));
                        setBookingForCar(null);
                        setBookingForOffering(null);
                      }}>{t('Уточнить цену с поздним возвратом','Request a late-return quote')}</button>
                  </div>:<RentalCheckout
                    draftAction={bookingForCar && <AddToTrip pillar="services" close={()=>setBookingForCar(null)} disabled={!!(invalidTime||!targetDate||targetDate<today||invalidRental||closed||loading||submittingPayment||!canSubmitPlatform||tooLong||findDateRangeOverlap({bookings:userBookings,targetId:bookingForCar.id,startDate:targetDate,daysOrNights:carRentalDays}).hasConflict)} payload={{kind:"charter",charter:bookingForCar,bookingDate:targetDate,durationDays:carRentalDays,notes:fullOrderNotes,relatedBookingId:activeLink,deliveryPoint}}/>}
                    source={bookingForCar?'charters':vehicle?'mobility':undefined} item={bookingForCar??vehicle} durationUnit={unit==='monthly'?'months':'days'}
                    buyerId={profile?.userId} signedIn={isAuthenticated} onSignIn={onRequireAuth}
                    busy={submittingPayment || !!loading}
                    date={targetDate} quantity={vehicle?qty:carRentalDays} notes={fullOrderNotes} deliveryPoint={deliveryPoint}
                    amountUsd={vehicle?vehicle.priceAmount*qty:bookingForCar ? charterGrossUsd(bookingForCar, carRentalDays) : 0}
                    invalid={invalidTime||tooLong||missingDelivery||invalidRental||!canSubmitPlatform||closed || !!bookingForCar && carRentalDays > 0 && carRentalDays <= 60 && findDateRangeOverlap({
                      bookings: userBookings, targetId: bookingForCar.id, startDate: targetDate, daysOrNights: carRentalDays
                    }).hasConflict}
                  >
                  {bookingForOffering && !vehicle && <AddToTrip pillar="services" close={()=>setBookingForOffering(null)} disabled={!!(invalidTime||!targetDate||targetDate<today||missingDelivery||tooLong||invalidRental||closed||loading||submittingPayment||!canSubmitPlatform)} payload={{kind:"offering",offering:bookingForOffering,bookingDate:targetDate,participants:qty,notes:fullOrderNotes,linkedBookingId:activeLink,deliveryPoint}}/>}
                  <CheckoutSettlementPanel
                    tone="light"
                    grossAmountUsd={
                      bookingForCar
                        ? charterGrossUsd(bookingForCar, carRentalDays)
                        : bookingForOffering
                          ? bookingForOffering.priceAmount*qty
                          : bookingForProvider?.priceAmount || 0
                    }
                    paymentMethod={paymentMethod}
                    onReadyChange={setCheckoutReady}
                    onChangePaymentMethod={setPaymentMethod}
                    promoCode={promoCode}
                    onPromoChange={(code) => setPromoCode(code)}
                    promotions={promotions}
                  />

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBookingForProvider(null);
                        setBookingForOffering(null);
                        setBookingForCar(null);
                      }}
                      className="px-4 py-2.5 border border-ink/[0.14] hover:bg-mist rounded-ctl text-xs font-medium text-ink cursor-pointer"
                    >
                      {t('Отмена', 'Cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConfirmBooking()}
                      disabled={invalidTime || missingDelivery || tooLong || invalidRental || closed || loading || submittingPayment || !checkoutReady || !canSubmitPlatform}
                      className="px-4 py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold text-xs rounded-ctl cursor-pointer disabled:opacity-60"
                    >
                      {loading || submittingPayment
                        ? t('Отправляем…', 'Submitting…')
                        : t('Отправить заявку', 'Submit request')}
                    </button>
                  </div>
                  </RentalCheckout>}
                </fieldset>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Service Enquiry Modal -> pavel@ignatevestate.com & WhatsApp */}
      <AnimatePresence>
        {showEnquiryModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              role="dialog" aria-label={t('Заявка консьержу','Service Enquiry')}
              className="bg-white text-ink border border-line rounded-card max-w-md w-full order-sheet max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl"
            >
              <div className="px-6 py-4 bg-mist border-b border-line flex items-center justify-between">
                <span className="font-display font-semibold text-sm text-ink">
                  {requestKind==='vehicle'?t('Запрос аренды','Rental request'):requestKind==='flight'?t('Встреча в аэропорту','Airport assistance'):requestKind==='flowers'?t('Доставка цветов','Flower delivery'):t('Заявка консьержу', 'Service Enquiry')}
                </span>
                <button
                  type="button"
                  aria-label={t('Закрыть заявку','Close enquiry')} disabled={enquirySending}
                  onClick={() => setShowEnquiryModal(false)}
                  className="text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {enquirySent ? (
                <div className="p-6 text-center space-y-4">
                  <CheckCircle className="w-9 h-9 text-confirmed mx-auto" />
                  <div className="space-y-1">
                    <p className="font-display font-semibold text-base text-ink">
                      {t('Запрос отправлен', 'Enquiry Submitted')}
                    </p>
                    <p className="text-sm text-muted">{guestReply||t('Консьерж уточнит условия и ответит в переписке.','Your concierge will check the details and reply in Messages.')}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    {!guestReply&&<RequestReceipt destinationId={destinationId} id={threadId} title={enquiryTopic} detail={enquiryDate}/>}
                    <a
                      href={activeEnquiryWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-white border border-line hover:bg-mist text-brand font-semibold rounded-ctl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <a
                      href={activeEnquiryMailtoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-mist hover:bg-wash border border-ink/[0.14] text-ink font-semibold rounded-ctl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-brand" />
                      <span>{PUBLIC_CONTACT_EMAIL}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowEnquiryModal(false)}
                      className="w-full py-2 text-xs text-muted hover:text-ink cursor-pointer"
                    >
                      {t('Закрыть', 'Close')}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitEnquiry} className="p-4 space-y-3 text-sm [&_input]:text-base [&_textarea]:text-base">
                  <p>{t('Уточним стоимость и доступность. Заявка не требует оплаты и не означает подтверждение заказа.','We will check pricing and availability. This is not a paid or confirmed order.')}</p>
                  {transferReview&&(transferStays.length>0||transferOffer)&&<label className="block">
                    {t('Выберите бронирование жилья, если услуга с ним связана', 'Link to your stay booking (optional)')}
                    <select value={transferBookingId} onChange={e=>{setTransferBookingId(e.target.value);setEnquiryError(null)}} disabled={enquirySending||signIn.busy}
                      className="mt-1 block min-h-11 w-full min-w-0 rounded-ctl border border-line bg-mist px-3">
                      <option value="">{t('Без бронирования жилья', 'Standalone order')}</option>
                      {transferStays.map(b=><option key={b.id} value={b.id}>{b.stayTitle} ({b.checkInDate})</option>)}
                      {transferOffer&&!transferStays.some(b=>b.id===transferOffer)&&
                        <option value={transferOffer}>{t('Не удалось проверить связь. Обновите брони и повторите попытку.','Could not verify the link. Refresh bookings and retry.')}</option>}
                    </select>
                  </label>}
                  {requestKind&&enquiryServiceId&&!enquirySent&&<ScheduleDraft key={draftKey} id={draftKey} today={today} data={{...answers,date:enquiryDate}} apply={({date,...rest})=>{setEnquiryDate(date||'');answer({...answers,...rest})}}/>}
                  {enquiryError && (
                    <div className="p-2.5 rounded-ctl bg-danger-50 border border-danger/35 text-danger flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span role="alert">{enquiryError}</span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="service-enquiry-Topic" className="text-muted block mb-1">
                      {t('Тема запроса или название услуги *', 'Service topic *')}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      id="service-enquiry-Topic" value={enquiryTopic} readOnly={!!transferReview}
                      onChange={(e) => setEnquiryTopic(e.target.value)}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                    />
                  </div>

                  {guestTransfer&&<GuestContactFields contact={guestForm} id="transfer-guest" busy={enquirySending||signIn.busy} signIn={()=>void signIn.signIn()}/>}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className={guestTransfer?'hidden':undefined}>
                      <label htmlFor="service-enquiry-Name" className="text-muted block mb-1">
                        {t('Ваше имя', 'Your name')}
                      </label>
                      <input
                        type="text"
                        required={isAuthenticated}
                        maxLength={100}
                        id="service-enquiry-Name" value={enquiryName}
                        onChange={(e) => setEnquiryName(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                      />
                    </div>
                    <div>
                      <label htmlFor="service-enquiry-Date" className="text-muted block mb-1">
                        {transferReview?t('Дата поездки','Pickup date'):t('Желаемая дата, если известна', 'Preferred date (optional)')}
                      </label>
                      {transferReview?<input readOnly id="service-enquiry-Date" value={enquiryDate} className="w-full min-h-11 rounded-ctl bg-mist px-3"/>:<BookingDate
                        type="date"
                        min={today} id="service-enquiry-Date" value={enquiryDate}
                        onChange={(e) => setEnquiryDate(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono [color-scheme:light]"
                      />}
                    </div>
                  </div>

                  <div className={guestTransfer?'hidden':'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
                    <div>
                      <label htmlFor="service-enquiry-Email" className="text-muted block mb-1">Email</label>
                      <input
                        type="email"
                        required={isAuthenticated}
                        maxLength={160}
                        id="service-enquiry-Email" value={enquiryEmail}
                        onChange={(e) => setEnquiryEmail(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                      />
                    </div>
                    <div>
                      <label htmlFor="service-enquiry-Phone" className="text-muted block mb-1">
                        {t('Телефон или номер WhatsApp', 'Phone / WhatsApp')}
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        placeholder="+66 ..."
                        id="service-enquiry-Phone" value={enquiryPhone}
                        onChange={(e) => setEnquiryPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono focus:border-brand"
                      />
                    </div>
                  </div>

                  <div>
                    {requestKind&&<RequestFields kind={requestKind} data={answers} change={answer} min={enquiryDate||today}/>}
                    <details className="mb-3">
                      <summary className="min-h-11 cursor-pointer font-semibold">{t('Пожелания к услуге','Service preferences')}</summary>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(['area','language','time'] as const).filter(k=>(!requestKind&&!transferReview)||k==='language').map(key=><label key={key}>
                          {key==='area'?t('Район','Area'):key==='language'?t('Предпочитаемый язык','Preferred language'):t('Местное время','Local time')}
                          <input type={key==='time'?'time':'text'} maxLength={80} value={brief[key]} onChange={e=>setBrief({...brief,[key]:e.target.value})}
                            className="mt-1 block min-h-11 w-full min-w-0 rounded-ctl border bg-white px-3"/>
                        </label>)}
                        <label className="flex min-h-11 items-center gap-2">
                          <input type="checkbox" checked={brief.urgent} onChange={e=>setBrief({...brief,urgent:e.target.checked})}/>
                          {t('Нужен срочный ответ','Request an urgent reply')}
                        </label>
                      </div>
                      <p>{t('Поставщик подтвердит время и стоимость. Не вводите паспортные или платёжные данные.','Time and price require supplier confirmation. Omit passport and payment details.')}</p>
                    </details>
                    <label htmlFor="service-enquiry-Message"  className="text-muted block mb-1">
                      {transferReview?t('Маршрут и предварительный расчёт','Route and estimated fare'):requestKind?t('Пожелания','Preferences'):t('Детали запроса *', 'Details & requirements *')}
                    </label>
                    <textarea
                      required={!requestKind}
                      rows={3}
                      maxLength={1800}
                      placeholder={t(
                        'Что ещё важно учесть?',
                        'Anything else we should know?'
                      )}
                      id="service-enquiry-Message" readOnly={!!transferReview} value={enquiryMessage}
                      onChange={(e) => setEnquiryMessage(e.target.value)}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                    />
                    {transferReview&&<>
                      <button type="button" className="min-h-11 font-semibold underline text-brand" disabled={enquirySending || signIn.busy} onClick={()=>setShowEnquiryModal(false)}>{t('Изменить поездку и пересчитать','Edit trip and recalculate')}</button>
                      <label className="block">{t('Пожелания водителю','Driver instructions')}
                        <input className="block min-h-11 w-full rounded-ctl border px-3" maxLength={300} value={transferNote} onChange={e=>setTransferNote(e.target.value)}/>
                      </label>
                    </>}
                    {!requestKind&&!enquiryMessage.trim() && <button type="button"
                      className="min-h-11 text-left text-sm font-semibold text-brand underline"
                      onClick={() => setEnquiryMessage(quoteRequest)}>
                      {t('Вставить вопрос о цене и наличии', 'Ask about availability and price')}
                    </button>}
                  </div>

                  {!guestTransfer&&<RequestSignInNote authenticated={canAsk} review={signIn.review}/>}
                  <RequestReview title={enquiryTopic} body={[enquiryDate,enquiryBody].filter(Boolean).join('\n')}/>
                  {enquiryError&&<p className="text-danger">{enquiryError}</p>}
                  <button
                    type="submit"
                    disabled={enquirySending || signIn.busy}
                    className="sticky bottom-0 min-h-12 w-full py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-60"
                  >
                    {signIn.busy ? t('Входим…','Signing in…') : enquirySending
                      ? t('Отправляем…', 'Sending...')
                      : canAsk||guestTransfer
                        ? t('Отправить запрос', 'Submit Service Enquiry')
                        : t('Войти через Google, чтобы отправить запрос', 'Sign in with Google to Submit')}
                  </button>

                  <div className="pt-2 border-t border-line flex flex-wrap gap-2 items-center justify-between text-xs text-muted">
                    <span>{t('Другие способы связи', 'Or direct:')}</span>
                    <div className="flex items-center gap-3">
                      <a
                        href={activeEnquiryWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-confirmed font-medium hover:underline inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>{ADMIN_WHATSAPP_DISPLAY}</span>
                      </a>
                      <a
                        href={activeEnquiryMailtoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand font-medium hover:underline inline-flex items-center gap-1"
                      >
                        <Mail className="w-3 h-3" />
                        <span>{PUBLIC_CONTACT_EMAIL}</span>
                      </a>
                    </div>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Register Partner / Add Service Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              transition={{ duration: 0.16 }}
              role="dialog" aria-label={t('Добавить сервис', 'Publish listing')} className="overscroll-contain [&_input]:min-h-11 [&_select]:min-h-11 [&_button]:min-h-11 [&_input]:text-base [&_textarea]:text-base [&_select]:text-base bg-white text-ink border border-line rounded-card max-w-md w-full order-sheet max-h-[90dvh] overflow-y-auto shadow-2xl"
            >
              <div className="px-6 py-4 bg-mist border-b border-line flex items-center justify-between">
                <span className="font-display font-semibold text-sm text-ink">
                  {isAdmin
                    ? t(`Добавить услугу · ${destinationName}`, `Publish Service in ${destinationName}`)
                    : t(`Новая услуга · ${destinationName}`, `New service in ${destinationName}`)}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  aria-label={t('Закрыть форму', 'Close form')} className="grid place-items-center w-11 shrink-0 text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {createMsg ? (
                <div className="p-8 text-center space-y-3">
                  <CheckCircle className="w-8 h-8 text-confirmed mx-auto" />
                  <p className="font-display font-semibold text-base text-ink">
                    {t('Сохранено', 'Partner Saved')}
                  </p>
                  <p className="text-xs text-muted">{createMsg}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmitProvider} className="p-6 space-y-4 text-xs">
                  {createError && (
                    <div className="p-2.5 rounded-ctl bg-danger-50 border border-danger/35 text-danger flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{createError}</span>
                    </div>
                  )}

                  <div
                    className={`p-2.5 rounded-ctl border text-xs ${
                      isAdmin
                        ? 'bg-confirmed-50 border-confirmed/30 text-confirmed'
                        : 'bg-ochre-50 border-gold/35 text-ochre'
                    }`}
                  >
                    {isAdmin
                      ? t(
                          'Вы вошли как администратор. После публикации клиенты увидят услугу в каталоге.',
                          'Admin Mode: this service will publish live to the public marketplace immediately.'
                        )
                      : t(
                          'Администратор проверит карточку. После одобрения она появится в каталоге.',
                          'Partner Application: submitted for Admin verification before public listing.'
                        )}
                  </div>

                  <div>
                    <label className="text-muted block mb-1">
                      {t('Название компании или услуги *', 'Company / Specialist name *')}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      placeholder={t('Например, юридическая помощь при переезде', 'e.g. Andaman Relocation Legal')}
                      value={newProv.name}
                      onChange={(e) => setNewProv({ ...newProv, name: e.target.value })}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-muted block mb-1">{t('Категория', 'Category')}</label>
                      {serviceCategoriesSource!=='stored'&&<p>{serviceCategoriesSource==='unavailable'?t('Справочник недоступен. Обновите страницу.','Registry unavailable. Refresh this page.'):t('Справочник не заполнен; базовые коды.','Registry not initialized; base IDs.')}</p>}
                      {!canonicalServiceCategories.length&&<p>{t('Нет доступных категорий','No available categories')}</p>}
                      <select
                        required disabled={serviceCategoriesSource==='unavailable'} value={canCreateServiceCategory(newProv.category,canonicalServiceCategories,serviceCategoriesSource)?newProv.category:''}
                        onChange={(e) =>
                          setNewProv({
                            ...newProv,
                            category: e.target.value as ServiceProvider['category'],offerType:'',
                          })
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink"
                      >
                        <option value="" disabled>{t('Выберите категорию','Choose category')}</option>
                        {canonicalServiceCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {lang === 'ru' ? cat.labelRu : cat.labelEn}
                          </option>
                        ))}
                      </select><OfferType category={newProv.category} value={newProv.offerType} onChange={offerType=>setNewProv({...newProv,offerType})}/>
                    </div>
                    <div>
                      <label className="text-muted block mb-1">
                        {t('Цена в долларах США *', 'Price ($ USD) *')}
                      </label>
                      <input
                        type="number"
                        required
                        min={1} max={100000} step={1}
                        value={newProv.priceAmount}
                        onChange={e=>setNewProv({...newProv,priceAmount:e.target.value})}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl font-mono text-ink"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-muted block mb-1">
                      {t('Единица расчёта *', 'Billing unit *')}
                    </label>
                    <input
                      type="text"
                      required maxLength={54}
                      placeholder={t('Например, час, букет или поездка', 'e.g. hour, bouquet or ride')}
                      value={newProv.priceRate}
                      onChange={(e) => setNewProv({ ...newProv, priceRate: e.target.value })}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink"
                    />
                  </div>

                  <div>
                    <label className="text-muted block mb-1">
                      {t('Описание услуги *', 'Service scope *')}
                    </label>
                    <textarea
                      required
                      rows={3}
                      maxLength={1500}
                      placeholder={t(
                        'Что входит в услугу, сколько времени она займёт и на каких языках вы общаетесь',
                        'Describe deliverables, turnaround SLA, and languages supported...'
                      )}
                      value={newProv.description}
                      onChange={(e) => setNewProv({ ...newProv, description: e.target.value })}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="px-4 py-2 border border-ink/[0.14] hover:bg-mist rounded-ctl text-ink cursor-pointer"
                    >
                      {t('Отмена', 'Cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={creatingProvider}
                      className="px-5 py-2 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-60"
                    >
                      {creatingProvider
                        ? t('Сохраняем…', 'Saving...')
                        : isAdmin
                          ? t('Опубликовать', 'Publish Live')
                          : t('Отправить заявку', 'Submit Application')}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
