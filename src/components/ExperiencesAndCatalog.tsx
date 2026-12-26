import {areaLabel} from '../domain/areaNames';
import {GuestRequests, guestCancelled} from './GuestRequest';
import { CardDetails, MARKET_CTA_CLASS, MARKET_GRID_CLASS, MarketHeartButton, UnifiedMarketCard } from './UnifiedMarketCard';
import { ConciergeRequestRail } from './ConciergeRequestRail';
import { marketLabel } from '../domain/marketCopy';
import type { BookingCheckoutReceipt } from '../types';
import {experienceEstimate,sameProgramTerms,charterEstimate,scheduledParty, validDeparturePreference, validExperienceDate} from '../domain/experiencePreferences'
import {intlLocale} from '../locales'
import {DiningFacets,diningChipLabel} from './DiningFacets'
import {anyDining,directoryVenue,liveVenue,fitsDining,readDining} from '../domain/diningDiscovery'
import {RequestReceipt} from './RequestFields'
import {SearchDate, SearchSelect, StorefrontQuery} from './StorefrontQuery';
import {FilterChecks, FilterOptions} from './FilterOptions';
import {MarketBar, useSortOptions, type BarChip} from './MarketBar';
import {BrowseContext} from './Discover';
import {EventsAgendaShowcase} from './EventsAgendaShowcase';
import {matchOfferingToExperienceShowcase} from '../domain/dailyCollections';
import {niches} from '../domain/marketHubs';
import {freshOffer,freshYacht} from './experienceRecheck'
import {BookingDate} from './RequestFields'
import {useTourPool} from '../services/useTourPool'
import {usePaymentRails} from '../services/paymentRails'
import {exactRouteUsd,routeSelection} from '../domain/yachtOptions'
import {BoatFilters,BoatDetail,useBoatTerms} from './YachtTerms'
import {anyBoat,yachtMatches} from '../domain/yachtOptions'
import {offersChildFare,requestSessions,parseTickets,ticketQuote,departureTimes,childTotal,tourTotal,variants} from '../domain/tourPrograms'
import {latestProgram,TourProgramEditor,useTourPrograms} from './TourPrograms'
import {diningCounts} from '../domain/diningSearch';
import {LocalTranslation} from './LocalTranslation';
import {publishedPrice} from '../domain/catalogPresentation';
import {useMarketResults} from './MarketResults';
import {Discover} from './Discover';
import {AddToTrip} from '../tripBundle';
import {AddToRequest} from '../conciergeList';
import { findTrips, tripDuration } from '../data/phuketTrips';
import { useOfferEdits } from '../services/offerEditsLive';
import {SearchAssistance} from './SearchAssistance';
import {customerStays} from '../domain/customerStay';
import {findCards} from '../data/bangGuide';
import {BangGuide,AddressPresets} from './BangGuide';
import DeliveryPointPicker from './DeliveryPointPicker';
import type { DeliveryPoint } from '../domain/deliveryPoint';
import CustomerSlots from './CustomerSlots';
import {HotelVenueCards,useHotelVenues} from './HotelVenues';
import {openRules} from '../domain/hotelCard';
import {subcategoryLabel} from '../domain/catalogTaxonomy';
import {destinationDay,destinationZone} from '../domain/destinationClock';
import {useShelf} from './Shelf';
import {sortPrices,activeFleet,catalogTourRoot,groupMinimum,matchesVesselType,matchesStorefront,sameFleetQuote,verticalBranch} from '../domain/storefrontSearch';
import {useListingClosed} from '../services/useListingClosed';
import {OfferType, Picks, useBrowse} from './Browse';
import {branch, tourRoots, type Branch, experienceFormat, pathText, privateYacht, yachtPath, type Path} from '../domain/marketTree';
import { charterGrossUsd } from '../domain/checkoutPrice';
import RentalCheckout from './RentalCheckout';
import { buildExperience, emptyExperience, experienceCategories } from '../domain/supplierExperience';
import { experienceVertical } from '../domain/market';
import { watchResourcesLockedOn, inventoryResourceId } from '../services/inventory';
import React, { useState, useMemo, useEffect } from 'react';
import { useUrlFilters, oneOf } from '../hooks/useUrlFilters';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Plus,
  X,
  CheckCircle,
  Calendar,
  Users,
  MessageCircle,
  Mail,
  AlertCircle,
} from 'lucide-react';
import {
  BookingRecord,
  UnifiedUserProfile,
  CatalogVertical,
  CatalogOffering,
  CharterListing,
  OfferingPricingUnit,
  EnquiryType,
  PaymentMethodId,
  PlatformPromotion,
  ReviewRecord,
} from '../types';
import MarketplaceMedia from './MarketplaceMedia';
import { useCurrency } from '../currency';
import { pickText, pickList } from '../domain/localize';
import { useLanguage } from '../i18n';
import GooglePlacesSearchInput from './GooglePlacesSearchInput';
import CurrencyConverterWidget, { InstantPriceConverter } from './CurrencyConverterWidget';
import {
  CheckoutSettlementPanel,
  resolvePromoDiscountPct,
  verifyAndConfirmPayment,
} from './CheckoutSettlementPanel';
import { findDateRangeOverlap } from '../utils/pricingCalendar';
import {
  PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';

const PlaceRequestForm=React.lazy(()=>import('./PlaceRequestForm'));

interface ExperiencesAndCatalogProps {
  externalSearchQuery?: { query: string; timestamp: number; date?: string; guests?: number } | null;
  verticals: CatalogVertical[];
  offerings: CatalogOffering[];
  charters: CharterListing[];
  userBookings?: BookingRecord[];
  preselectedBookingId?: string | null;
  reviews?: ReviewRecord[];
  promotions?: PlatformPromotion[];
  destinationId: string;
  destinationName: string;
  destinationAreas?: string[];
  isAuthenticated: boolean;
  profile?: UnifiedUserProfile | null;
  isAdmin: boolean;
  canPublish?: boolean;
  onRequireAuth: () => void;
  onBookOffering: (params: {
    childrenCount?:number; childUsd?:number; childMaxAge?:number;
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
  onCreateOffering: (
    input: Omit<CatalogOffering, 'id' | 'ownerId' | 'approvalStatus' | 'image'>
  ) => Promise<void>;
  onBookCharter: (params: {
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
  }) => Promise<BookingCheckoutReceipt | void>;
  onCreateEnquiry?: (params: {
    onCreated?:(id:string)=>void;
    experienceParty?: { children: number; departure: string };
    enquiryType: EnquiryType;
    subjectTitle: string;
    serviceId?: string;
    targetOwnerId?: string;
    partnerId?: string;
    relatedBookingId?: string;
    checkInDate?: string;
    guests?:number;
    message: string;
  }) => Promise<void>;
  initialVerticalId?: string;
  resetVertical?:()=>void;
  bookingLoading: string | null;
}

const PRICING_LABELS_EN: Record<OfferingPricingUnit, string> = {
  per_trip: 'trip',
  per_day: 'day',
  per_hour: 'hr',
  per_person: 'guest',
  per_visit: 'visit',
  monthly: 'mo',
};

const PRICING_LABELS_RU: Record<OfferingPricingUnit, string> = {
  per_trip: 'за рейс',
  per_day: 'в день',
  per_hour: 'в час',
  per_person: 'за гостя',
  per_visit: 'за визит',
  monthly: 'в мес.',
};

const VERTICAL_RU_TITLES: Record<string, string> = {
  sea_programs: 'Морские прогулки и яхты',
  shows_events: 'Шоу, билеты и пляжные клубы',
  restaurants:'Рестораны',
  food_culture: 'Шеф-повара и гастрономия',
  wellness_nature: 'Спа, гольф и природа',
};

function parseDurationHours(label: string): number {
  const lower = (label || '').toLowerCase();
  if (lower.includes('18 holes')) return 4.5;
  const match = lower.match(/(\d+(?:[.,]\d+)?)\s*(minutes?|mins?|мин[а-я]*|hours?|hrs?|h|час[а-я]*|ч)(?!\p{L})/u);
  if (!match) return NaN;
  const value = Number(match[1].replace(',', '.'));
  if (/^(min|мин)/.test(match[2])) return value / 60;
  const rest = lower.slice((match.index ?? 0) + match[0].length);
  const minutes = rest.match(/^\s*(\d+)\s*(?:minutes?|mins?|мин[а-я]*)(?!\p{L})/u);
  return value + Number(minutes?.[1] || 0) / 60;
}

/** Public names for the extra fields a guest can use. Other keys are internal and stay hidden. */
const ATTRIBUTE_LABELS: Record<string, [ru: string, en: string]> = {
  marinaPier: ['Причал', 'Pier'],
  vesselLengthFt: ['Длина судна, футов', 'Vessel length, ft'],
  captainIncluded: ['Капитан включён', 'Captain included'],
  transferIncluded: ['Трансфер включён', 'Transfer included'],
  equipmentIncluded: ['Снаряжение включено', 'Equipment included'],
  venueName: ['Площадка', 'Venue'],
  instructor: ['Инструктор', 'Instructor'],
  cuisineStyle: ['Кухня', 'Cuisine'],
  coursesCount: ['Подач в меню', 'Courses'],
};

function hasIncludedTransfer(off: CatalogOffering): boolean {
  const included = off.customAttributes?.transferIncluded;
  if (included != null) return included === true || included === 'true';
  // Older listings lack a structured flag. Require an explicit inclusion claim.
  const fields = [...(off.highlights || []), ...(off.highlightsRu || []), off.description, off.descriptionRu];
  const clauses = fields.flatMap(value => (value || '').toLowerCase().split(/[.!?;\n]/))
    .filter(text => /\b(?:transfers?|pick[- ]?up)\b|трансфер/.test(text));
  const excluded = /\b(?:no|not|without|optional|extra|bank|fee|excluded)\b|не\s+включ|без\s+|отдельно|за доп/;
  if (clauses.some(text => excluded.test(text))) return false;
  const positive = /\b(?:transfer|pickup|pick[- ]up)s?\s+(?:is |are )?included\b|\b(?:includes?|complimentary|free)\s+(?:(?:hotel|airport|return|roundtrip|private)\s+)*(?:transfers?|pick[- ]?up)\b|трансфер\s+включ[её]н|(?:включ[её]н|бесплатный)\s+трансфер/;
  return clauses.some(text => positive.test(text));
}

export default function ExperiencesAndCatalog({
  verticals,
  offerings,
  charters,
  userBookings = [],
  preselectedBookingId = null,
  reviews = [],
  promotions = [],
  destinationId,
  destinationName,
  destinationAreas,
  isAuthenticated,
  profile,
  isAdmin,
  canPublish = false,
  onRequireAuth,
  onBookOffering,
  onCreateOffering,
  onBookCharter,
  onCreateEnquiry,
  initialVerticalId = 'all',resetVertical,
  bookingLoading,
  externalSearchQuery,
}: ExperiencesAndCatalogProps) {
  useOfferEdits();
  const { currency, formatPrice, ratesPerUsd } = useCurrency();
  const { lang, t, locale } = useLanguage();
  const PRICING_LABELS = lang === 'ru' ? PRICING_LABELS_RU : PRICING_LABELS_EN;

  const shelf=useShelf();
  const getVerticalTitle = (vert: CatalogVertical) => {
    const ru=vert.titleRu||VERTICAL_RU_TITLES[vert.id]||vert.title;
    const saved=shelf.find('experiences',0,branch(vert.id,ru,vert.title));
    return saved?t(saved.ru,saved.en):t(ru,vert.title);
  };
  const getSubcategoryLabel = (sub: string) => {
    const saved=shelf.find('experiences',1,branch(sub,subcategoryLabel(sub,'ru'),sub));
    return saved?t(saved.ru,saved.en):subcategoryLabel(sub,lang);
  };

  const experienceVerticals = useMemo(
    () =>
      verticals.filter(
        experienceVertical
      ),
    [verticals]
  );

  const [selectedVerticalId, setSelectedVerticalId] = useState<string>(initialVerticalId || 'all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!externalSearchQuery) return;
    setSearchQuery(externalSearchQuery.query || '');
    setDateFilter(validExperienceDate(externalSearchQuery.date||'',destinationId)?externalSearchQuery.date||'':'');
    setMinGuests(externalSearchQuery.guests ?? 0);
    setCapacityFilter('all');
    if (externalSearchQuery.date) setScheduledDate(externalSearchQuery.date);
  }, [externalSearchQuery]);

  // "Free on this date": yachts with a night already booked that day are hidden.
  const [dateFilter, setDateFilter] = useState('');
  const [availability, setAvailability] = useState<{date: string; busy: Set<string> | null}>();
  const busyOnDate = availability?.date === dateFilter ? availability.busy : undefined;
  useEffect(() => {
    setAvailability(undefined);
    if (!dateFilter) return;
    return watchResourcesLockedOn(dateFilter, busy => setAvailability({ date: dateFilter, busy }));
  }, [dateFilter]);

  const [minGuests, setMinGuests] = useState(0);
  const [capacityFilter, setCapacityFilter] = useState<'all' | '1-2' | '3-6' | '7-12' | '12+'>('all');
  const [pricingScopeFilter, setPricingScopeFilter] = useState<'all' | 'private_group' | 'per_guest'>('all');
  const [durationFilter, setDurationFilter] = useState<'all' | 'short' | 'half_day' | 'full_day'>('all');
  const [transferOnly, setTransferOnly] = useState(false);
  const [inHouseOnly, setInHouseOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'capacity_desc'>('featured');
  // Filters live in the address bar so a filtered view can be shared and Back/Forward restores it.
  useUrlFilters(
    {
      cat: selectedSubcategory, cap: capacityFilter, scope: pricingScopeFilter, dur: durationFilter, sort: sortBy,
      q: searchQuery.trim(), date: dateFilter, transfer: transferOnly ? '1' : '', inhouse: inHouseOnly ? '1' : '',
    },
    { cat: 'All', cap: 'all', scope: 'all', dur: 'all', sort: 'featured', q: '', date: '', transfer: '', inhouse: '' },
    (get, initial) => {
      setSelectedSubcategory((get('cat') || 'All').slice(0, 80));
      setCapacityFilter(oneOf(get('cap'), ['all', '1-2', '3-6', '7-12', '12+'] as const, 'all'));
      setPricingScopeFilter(oneOf(get('scope'), ['all', 'private_group', 'per_guest'] as const, 'all'));
      setDurationFilter(oneOf(get('dur'), ['all', 'short', 'half_day', 'full_day'] as const, 'all'));
      setSortBy(oneOf(get('sort'), ['featured', 'price_asc', 'price_desc', 'capacity_desc'] as const, 'featured'));
      if (get('q') !== null || !initial) setSearchQuery((get('q') || '').slice(0, 80));
      if (get('date') !== null || !initial) setDateFilter(validExperienceDate(get('date') || '',destinationId) ? get('date')! : '');
      setTransferOnly(get('transfer') === '1');
      setInHouseOnly(get('inhouse') === '1');
    }
  );

  useEffect(() => {
    if(initialVerticalId!==selectedVerticalId){
      setSelectedVerticalId(initialVerticalId || 'all');
      if(initialVerticalId==='restaurants')setInHouseOnly(false);
      browse.choose([]);
      filterBoat(anyBoat);setWithKids(false);setFreeCancel(false);setGuideLang('');
      setTransferOnly(false);
      setDurationFilter('all');
      setPricingScopeFilter('all');
      setSelectedSubcategory('All');
      setCapacityFilter('all');setSearchQuery('');setSortBy('featured');setInHouseOnly(false);
    }
  }, [initialVerticalId]);

  // Offering booking modal
  const [bookingOffering, setBookingOffering] = useState<CatalogOffering | null>(null);
  // Restaurants have their own short form with one page for the answer.
  const [tableAt,askTable]=useState<CatalogOffering|null>(null);
  const [ticketKey,pickTicket]=useState('')
  const [tripTime,setTripTime]=useState('');
  const [preferredGuide,setPreferredGuide]=useState('')
  const requestLock=React.useRef(false)
  const [childAges,setChildAges]=useState('')
  const [kids,setKids]=useState(0)
  const [quantity, setQuantity] = useState(1);
  const [scheduledDate, setScheduledDate] = useState(
    new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState('');
  const [deliveryPoint,setDeliveryPoint]=useState<DeliveryPoint>();
  const [pickupAddress, setPickupAddress] = useState('');
  const [tripGuests,setTripGuests]=useState(0)
  const fullNotes = [tripGuests&&bookingOffering?.pricingUnit==='per_trip'&&t('Гостей','Guests')+' · '+tripGuests,pickupAddress.trim() && `${t('Адрес', 'Address')}: ${pickupAddress.trim()}`, notes.trim()]
    .filter(Boolean)
    .join(' · ');
  const [selectedBookingId, setSelectedBookingId] = useState<string>(preselectedBookingId || '');
  const personalStays=customerStays(userBookings,isAuthenticated?profile?.userId:undefined,destinationId);
  const activeLink=personalStays.find(b=>b.id===selectedBookingId)?.id;
  const [submittingBook, setSubmittingBook] = useState(false);
  const [receiptId,setReceiptId]=useState('')
  const [bookSuccess, setBookSuccess] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);
  const [offeringActionMode, setOfferingActionMode] = useState<'book' | 'ask'>('book');
  const [questionText, setQuestionText] = useState('');

  useEffect(() => {
    if (preselectedBookingId) {
      setSelectedBookingId(preselectedBookingId);
    }
  }, [preselectedBookingId]);

  // Charter booking modal
  const [bookingCharter, setBookingCharter] = useState<CharterListing | null>(null);
  const boatTerms=useBoatTerms(destinationId)
  const [boatFilter,filterBoat]=useState(anyBoat)
  const [chosenRoute,pickRoute]=useState('')
  const [party,setParty] = useState(1);
  const [departure,setDeparture] = useState('');
  const [extras,setExtras]=useState<string[]>([]);
  const [routeRequest,setRouteRequest] = useState('');

  const canAsk = React.useContext(GuestRequests) || isAuthenticated;
  const requestScope = useMemo(() => ({}), [destinationId, isAuthenticated, profile?.userId]);
  const activeScope = React.useRef(requestScope);
  React.useLayoutEffect(() => {
    activeScope.current = requestScope;
    setBookingOffering(null);
    setBookingCharter(null);
    setReceiptId('');
    setBookSuccess(false);
    setCharterSuccess(false);
    setQuestionText('');
    setPickupAddress('');
    setDeliveryPoint(undefined);
    setChildAges('');
    setRouteRequest('');
    setNotes('');
  }, [requestScope]);
  const partyLimit = Math.min(100,bookingCharter?.capacity ?? 0);
  const partyValid = Number.isInteger(party) && party >= 1 && party <= partyLimit;
  const charterNotes = [
    'Guests: ' + party, chosenRoute && 'Route: '+chosenRoute,
    departure && 'Preferred departure: ' + departure + ' (' + destinationZone(destinationId) + ')',
    extras.length>0&&'Optional extras requested (price pending): '+extras.join(' · '),
    routeRequest.trim() && 'Route request: ' + routeRequest.trim(),
  ].filter(Boolean).join(' · ');
  const [charterDays, setCharterDays] = useState(1);
  const [charterSuccess, setCharterSuccess] = useState(false);
  const [charterError, setCharterError] = useState<string | null>(null);
  const [submittingCharter, setSubmittingCharter] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('card');
  const [promoCode, setPromoCode] = useState('');

  // Publish new offering modal (Schema-Driven)
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishMsg, setPublishMsg] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [newOff, setNewOff] = useState<typeof emptyExperience & {offerType:string;
    customAttributes: Record<string, string | number | boolean>;
  }>({ ...emptyExperience,offerType:'', customAttributes: {} });

  const activeVertical = experienceVerticals.find((v) => v.id === selectedVerticalId);
  const modalVertical =
    experienceVerticals.find((v) => v.id === newOff.verticalId);

  const today=destinationDay(destinationId);
  const defaultDate=new Date(Date.parse(today)+2*86400000).toISOString().slice(0,10);
  const guests=groupMinimum(minGuests,capacityFilter);
  const verticalById=new Map<string,CatalogVertical>(experienceVerticals.map((v:CatalogVertical)=>[v.id,v] as const));
  const scopedOfferings = offerings.filter(
    (o) =>
      o.destinationId === destinationId &&
      o.approvalStatus==='approved' && verticalById.has(o.verticalId)
  );

  // Use one pool for results, area choices, and taxonomy. A tree click must never expand the niche.
  const nicheOfferings = scopedOfferings.filter((o) => {
    if (selectedVerticalId === 'all') return true;
    if (selectedVerticalId === 'events') return o.verticalId === 'shows_events';
    if (selectedVerticalId === 'restaurants') return o.verticalId === 'restaurants' || o.verticalId === 'food_culture';
    if (selectedVerticalId === 'wellness_nature') {
      return ['wellness_nature', 'golf', 'diving', 'nature'].includes(o.verticalId);
    }
    if (['hub:family', 'hub:sports', 'hub:attractions'].includes(selectedVerticalId)) {
      return matchOfferingToExperienceShowcase(o, selectedVerticalId);
    }
    if (selectedVerticalId !== 'hub:yachts' && selectedVerticalId !== 'hub:tours')
      return o.verticalId === selectedVerticalId;
    const marine = o.verticalId === 'sea_programs';
    const yacht = marine && (privateYacht(o.subcategory) || /catamaran|катамаран|yacht|яхт/i.test(o.subcategory));
    if (selectedVerticalId === 'hub:yachts') return yacht;
    if (yacht || o.verticalId === 'restaurants' || o.verticalId === 'shows_events') return false;
    const nature = o.verticalId === 'wellness_nature' && ['Ethical Sanctuaries','Jungle & Waterfall'].includes(o.subcategory);
    return marine || nature || o.verticalId === 'tours' || o.verticalId === 'tours_excursions' || /tour|excursion|экскурси/i.test(o.subcategory);
  });
  const toursOnly=selectedVerticalId==='hub:tours'
  const programs=useTourPrograms(destinationId)
  const [guideLang,setGuideLang]=useState('')
  const [withKids,setWithKids]=useState(false)
  const [freeCancel,setFreeCancel]=useState(false)
  const [diningFilters,setDiningFilters]=useState(anyDining)
  const diningCount=Object.values<string[]>(diningFilters).reduce((n,a)=>n+a.length,0)
  useUrlFilters({
    diningFilters:selectedVerticalId==='restaurants'&&diningCount?JSON.stringify(diningFilters):'',
    party:minGuests?String(minGuests):'',marina:boatFilter.marina,boatRoute:boatFilter.route,
    crew:boatFilter.crew?'1':'',fuel:boatFilter.fuel?'1':'',guideLanguage:guideLang,withKids:withKids?'1':'',freeCancel:freeCancel?'1':''
  },{},(get,initial)=>{
    setDiningFilters(readDining(get('diningFilters')))
    const party=Number(get('party'))
    if(!initial||get('party'))setMinGuests(Number.isInteger(party)&&party>0&&party<=100?party:0)
    filterBoat({marina:(get('marina')||'').slice(0,100),route:(get('boatRoute')||'').slice(0,100),crew:get('crew')==='1',fuel:get('fuel')==='1'})
    setGuideLang((get('guideLanguage')||'').slice(0,60));setWithKids(get('withKids')==='1');setFreeCancel(get('freeCancel')==='1')
  })
  const tourFilter=toursOnly&&!!(guideLang||freeCancel)
  const guideChoices=[...new Set(nicheOfferings.flatMap(o=>programs[o.id]?.languages||[]))]
  const fleetNiche = ['all','hub:yachts','sea_programs'].includes(selectedVerticalId);
  const localYachts=fleetNiche?activeFleet(charters,destinationId,'yacht'):[];
  const eventsAgenda = selectedVerticalId === 'events';
  const restaurantNiche = selectedVerticalId==='restaurants';
  const showsNiche = selectedVerticalId==='shows_events';
  const familyNiche = selectedVerticalId==='hub:family';
  const sportsNiche = selectedVerticalId==='hub:sports';
  const attractionsNiche = selectedVerticalId==='hub:attractions';
  const wellnessNiche = selectedVerticalId==='wellness_nature';
  const yachting=selectedVerticalId==='hub:yachts';
  const focused=eventsAgenda||showsNiche||yachting||restaurantNiche||toursOnly||wellnessNiche||familyNiche||sportsNiche||attractionsNiche;
  const heading=eventsAgenda
    ? t('Афиша событий', 'Events')
    : showsNiche
      ? t('Шоу и билеты', 'Shows & tickets')
      : restaurantNiche
        ? t('Рестораны и гастрономия', 'Restaurants & dining')
        : yachting
          ? t('Яхты и катамараны', 'Yachts & catamarans')
          : toursOnly
            ? t('Экскурсии', 'Tours')
            : familyNiche
              ? t('Семейный досуг', 'Family leisure')
              : sportsNiche
                ? t('Спорт и активный отдых', 'Sports & active')
                : attractionsNiche
                  ? t('Развлечения и достопримечательности', 'Attractions & sights')
                  : wellnessNiche
                    ? t('Спа и велнес', 'Spa & wellness')
                    : activeVertical
                      ? getVerticalTitle(activeVertical)
                      : marketLabel(t,'experiences');

  const searchHint = restaurantNiche ? t('Кухня, ресторан, шеф или район','Cuisine, restaurant, chef or district')
    : selectedVerticalId==='hub:yachts' ? t('Яхта, катамаран или причал','Yacht, catamaran or marina')
    : selectedVerticalId==='hub:tours' ? t('Остров, заповедник или маршрут','Island, sanctuary or route')
    : selectedVerticalId==='shows_events' ? t('Шоу, площадка или район','Show, venue or district')
    : familyNiche ? t('Парк, аквапарк, прогулка с детьми или район','Park, family outing or district')
    : sportsNiche ? t('Гольф, дайвинг, серфинг, каяки или район','Golf, diving, surfing, kayaks or district')
    : attractionsNiche ? t('Достопримечательность, шоу, парк или район','Landmark, show, park or district')
    : wellnessNiche ? t('Спа, массаж, велнес или район','Spa, massage, wellness or district')
    : activeVertical ? getVerticalTitle(activeVertical)
    : t('Афиша, экскурсия, яхта, ресторан, спорт или спа','Events, tours, yachts, dining, sports or spa');
  const fleetPath:Path=[verticalById.has('sea_programs')?verticalBranch(verticalById.get('sea_programs')!):yachtPath[0],yachtPath[1],yachtPath[2]];
  const browse=useBrowse(JSON.stringify(['experiences',destinationId,profile?.userId]),[...nicheOfferings,...localYachts],dateFilter,setDateFilter,today);
  const browseNav = React.useContext(BrowseContext);
  const configured=[...experienceVerticals].sort((a,b)=>a.sortOrder-b.sortOrder).map(verticalBranch).map(row=>tourRoots.find(root=>root.id===row.id)??row);
  const tourPath=(o:CatalogOffering):Path=>[
    catalogTourRoot(o,verticalById.get(o.verticalId)!),
    privateYacht(o.subcategory)?yachtPath[1]:branch(o.subcategory,getSubcategoryLabel(o.subcategory),o.subcategory),
    experienceFormat(o)];

  const directoryPaths=findTrips({destination:destinationId,niche:selectedVerticalId,query:'',sub:'All',
    trail:[],duration:'all',pricing:'all',order:'featured',transfer:false,blocked:false})
    .map((r):[Branch,Branch]=>[tourRoots.find(n=>n.id===r.root)??branch(r.root,r.root,r.root),
      branch(r.sub,getSubcategoryLabel(r.sub),r.sub)]);
  const paths=[...nicheOfferings.map(tourPath),...localYachts.map(()=>fleetPath),...directoryPaths];
  const roots=configured.filter(r=>paths.some(p=>p[0].id===r.id));
  const boatOnly=selectedVerticalId==='hub:yachts'&&Object.values(boatFilter).some(Boolean);
  const filteredOfferings: CatalogOffering[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = nicheOfferings.filter((o) => {
      if(boatOnly)return false;
      if(restaurantNiche&&!fitsDining(liveVenue(o,ratesPerUsd.THB),diningFilters))return false;
      if(dateFilter&&programs[o.id]?.departures&&!requestSessions(programs[o.id],destinationId,dateFilter,guests||1).length)return false;
      if(toursOnly&&withKids&&!offersChildFare(o.pricingUnit,programs[o.id]))return false;
      if(toursOnly&&((guideLang&&!programs[o.id]?.languages.includes(guideLang))||(freeCancel&&!programs[o.id]?.cancelHours)||(guests>60&&o.pricingUnit==='per_person')))return false
      if(!browse.matches(o,tourPath(o)))return false;
      if (selectedSubcategory !== 'All' && o.subcategory !== selectedSubcategory) return false;
      if (inHouseOnly && !o.managedByInHouseTeam) return false;
      if (transferOnly && !hasIncludedTransfer(o)) return false;

      if (pricingScopeFilter === 'per_guest' && o.pricingUnit !== 'per_person') return false;
      if (pricingScopeFilter === 'private_group' && o.pricingUnit === 'per_person') return false;

      if (dateFilter && (!busyOnDate || busyOnDate.has(inventoryResourceId(o.id)))) return false;
      if (o.capacity < guests) return false;

      if (durationFilter !== 'all') {
        const hrs = parseDurationHours(o.durationLabel);
        if (!Number.isFinite(hrs) || hrs <= 0) return false;
        if (durationFilter === 'short' && hrs > 3) return false;
        if (durationFilter === 'half_day' && (hrs <= 3 || hrs >= 6)) return false;
        if (durationFilter === 'full_day' && hrs < 6) return false;
      }

      if (q) {
        const hay = `${shelf.text('experiences',tourPath(o))} ${pathText(tourPath(o))} ${o.title} ${o.titleRu || ''} ${o.descriptionRu || ''} ${o.highlightsRu?.join(' ') || ''} ${o.description} ${o.subcategory} ${o.area} ${o.highlights?.join(' ') || ''}`.toLowerCase();
        if (!matchesVesselType(q,o) || !matchesStorefront(hay,q,verticalById.get(o.verticalId))) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc'||sortBy==='price_desc') return sortPrices(list,sortBy);
    if (sortBy === 'capacity_desc') return [...list].sort((a, b) => b.capacity - a.capacity);
    return list;
  }, [
    restaurantNiche,diningFilters,ratesPerUsd.THB,boatOnly,browse, nicheOfferings, dateFilter, busyOnDate, programs,guideLang,freeCancel,withKids,toursOnly,
    selectedVerticalId,
    selectedSubcategory,
    inHouseOnly,
    transferOnly,
    pricingScopeFilter,
    capacityFilter, minGuests,
    durationFilter,
    searchQuery,
    sortBy,
  ]);

  // Keep Experiences fleet strictly marine (yachts); everyday & chauffeur cars live exclusively in Services -> Аренда авто.
  const scopedCharters: CharterListing[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    // Fleet records lack guided-tour subcategories, operator and inclusion flags.
    if ((selectedSubcategory !== 'All' && !privateYacht(selectedSubcategory)) || inHouseOnly || transferOnly ||
        (durationFilter !== 'all' && durationFilter !== 'full_day')) return [];
    const fleet = localYachts.filter((c) => {
      if(boatOnly&&!yachtMatches(c.area,boatTerms[c.id],boatFilter))return false;
      if(!browse.matches(c,fleetPath))return false;
      if (c.destinationId !== destinationId || c.category !== 'yacht') return false;
      if (c.capacity < guests) return false;
      if (pricingScopeFilter === 'per_guest') return false;
      if (dateFilter && (!busyOnDate || busyOnDate.has(inventoryResourceId(c.id)))) return false;
      if (q) {
        const hay = `${shelf.text('experiences',fleetPath)} ${pathText(fleetPath)} ${c.title} ${c.titleRu || ''} ${c.descriptionRu || ''} ${c.area} ${c.specs} ${c.specsRu || ''} ${c.description}`.toLowerCase();
        if (!matchesVesselType(q,c) || !matchesStorefront(hay,q)) return false;
      }
      return true;
    });
    if (sortBy === 'price_asc'||sortBy==='price_desc') return sortPrices(fleet,sortBy);
    if (sortBy === 'capacity_desc') return fleet.sort((a, b) => b.capacity - a.capacity);
    return fleet;
  }, [boatFilter,boatTerms,boatOnly,browse,charters, sortBy, destinationId, capacityFilter, minGuests, pricingScopeFilter, searchQuery, dateFilter,
    busyOnDate, selectedSubcategory, inHouseOnly, transferOnly, durationFilter]);

  const activeCriteria = [
    browse.touched, boatOnly, withKids, freeCancel, guideLang, dateFilter, guests, pricingScopeFilter !== 'all', durationFilter !== 'all',
    transferOnly, inHouseOnly, selectedSubcategory !== 'All', searchQuery.trim(),
  ].filter(Boolean).length;
  // The landing page names the 6 canonical sections of Experiences in exact menu order.
  const sectionChips=():BarChip[]=>{
    const own=browse.chips(paths,roots);
    if(selectedVerticalId!=='all'||!browseNav||browse.trail.length)return own;
    const pages=([
      ['events',t('Афиша событий','Events')],
      ['tours',t('Экскурсии','Tours')],
      ['yachts',t('Яхты и катамараны','Yachts & catamarans')],
      ['restaurants',t('Рестораны и гастрономия','Restaurants & dining')],
      ['shows',t('Шоу и билеты','Shows & tickets')],
      ['wellness',t('Спа, велнес и отдых','Spa, wellness & leisure')],
    ] as const).flatMap(([slug,title])=>{
      const page=niches.find(n=>n[0]==='experiences'&&n[1]===slug);
      return page?[{id:slug,title,active:false,open:()=>browseNav.open(page)}]:[];
    });
    const covered=['events','restaurants','food_culture','sea_programs','islands','diving','nature','golf','wellness_nature','shows_events','tours','tours_excursions'];
    return [{id:'all',title:t('Все','All'),active:true,open:()=>{}},...pages,...own.filter(chip=>chip.id!=='all'&&!covered.includes(chip.id))];
  };
  const sortOptions = useSortOptions();
  const directory=restaurantNiche&&destinationId==='phuket'?findCards('dining',''):[]
  const venues=restaurantNiche?[...directory.map(directoryVenue),...nicheOfferings.map(o=>liveVenue(o,ratesPerUsd.THB))]:[]
  const diningChips=restaurantNiche?[
    {id:'all',title:t('Все','All'),active:!diningCount,open:()=>setDiningFilters(anyDining)},
    ...([['occasion',['Dinner','Sunset','Beachfront','Breakfast']],['cuisine',['Thai','Seafood','Italian']],['place',['Bangtao','Laguna']]] as const).flatMap(([group,ids])=>
      ids.filter(id=>venues.some(v=>v[group].includes(id))).map(id=>{
        const active=diningFilters[group].includes(id);
        return {id:group+id,title:diningChipLabel(group,id,t),active,open:()=>setDiningFilters({...diningFilters,[group]:active?diningFilters[group].filter(x=>x!==id):[...diningFilters[group],id]})};
      })),
  ]:[];
  const guideIds=new Set(directory.length?findCards('dining',searchQuery).filter(c=>fitsDining(directoryVenue(c),diningFilters)).map(c=>c.id):[])
  // Directory venues remain visible when date/party/sort are set; availability is confirmed via concierge.
  const diningResults=diningCounts(filteredOfferings.length,guideIds.size,false)
  const tripCards=findTrips({destination:destinationId,niche:selectedVerticalId,query:searchQuery,sub:selectedSubcategory,
    trail:browse.trail,duration:durationFilter,pricing:pricingScopeFilter,limit:browse.maxTHB,order:sortBy,transfer:transferOnly,
    withKids,blocked:boatOnly||tourFilter || capacityFilter!=='all' || inHouseOnly || !!browse.near}).filter(r=>browse.accepts(r.root,r.sub)&&(r.id!=='hkt_trip_sailing'||guests<=15)&&(!browse.only||browse.ids.includes('trip-'+r.id)));
  // Facets describe catalogue restaurants, so hotel places appear while no facet is chosen.
  const hotelVenues=useHotelVenues(destinationId,restaurantNiche?diningCount?null:'table':selectedVerticalId==='wellness_nature'?'time':null,searchQuery)
  const resultCount = restaurantNiche?diningResults.total+hotelVenues.length:hotelVenues.length+tripCards.length + filteredOfferings.length + (fleetNiche ? scopedCharters.length : 0);
  const results=useMarketResults(JSON.stringify(['experiences',destinationId,selectedVerticalId,profile?.userId]),{
    diningFilters,browse:browse.criteria,boatFilter,guideLang,freeCancel,withKids,searchQuery,selectedSubcategory,dateFilter,minGuests,
    capacityFilter,pricingScopeFilter,durationFilter,transferOnly,inHouseOnly,sortBy,
  },v=>{
    setDiningFilters(v.diningFilters||anyDining);filterBoat(v.boatFilter||anyBoat);setGuideLang(v.guideLang||"");setWithKids(!!v.withKids);setFreeCancel(!!v.freeCancel);browse.restore(v.browse);setSearchQuery(v.searchQuery);setSelectedSubcategory(v.selectedSubcategory);
    setDateFilter(validExperienceDate(v.dateFilter,destinationId)?v.dateFilter:'');setMinGuests(v.minGuests);
    setCapacityFilter(v.capacityFilter);setPricingScopeFilter(v.pricingScopeFilter);setDurationFilter(v.durationFilter);
    setTransferOnly(v.transferOnly);setInHouseOnly(v.inHouseOnly);setSortBy(v.sortBy);
  });
  const offers=results.visible('offers',filteredOfferings);
  const boats=results.visible('boats',scopedCharters);
  const emptyNiche = !directory.length && paths.length===0;

  const resetAllFilters = (leaveNiche = true) => {
    setGuideLang("");setWithKids(false);setFreeCancel(false)
    setDiningFilters(anyDining);filterBoat(anyBoat);browse.reset();
    if(leaveNiche){resetVertical?.();setSelectedVerticalId('all');}
    setSelectedSubcategory('All');
    setSearchQuery('');
    setMinGuests(0);
    setCapacityFilter('all');
    setDateFilter('');
    setPricingScopeFilter('all');
    setDurationFilter('all');
    setTransferOnly(false);
    setInHouseOnly(false);
    setSortBy('featured');
  };

  const mobility = !!bookingOffering && verticals.some(v => v.id === bookingOffering.verticalId && v.group === 'mobility');
  const mobilityLimit = bookingOffering?.pricingUnit === 'per_person' ? Math.min(60, bookingOffering.capacity)
    : bookingOffering?.pricingUnit === 'per_day' ? 60
    : bookingOffering?.pricingUnit === 'monthly' ? 12
    : bookingOffering?.pricingUnit === 'per_hour' ? 24 : 1;

  const currentOffer=bookingOffering && scopedOfferings.find(o=>o.id===bookingOffering.id);
  const quoteValid=!!(currentOffer && bookingOffering && currentOffer.ownerId===bookingOffering.ownerId &&
    currentOffer.priceAmount===bookingOffering.priceAmount && currentOffer.pricingUnit===bookingOffering.pricingUnit &&
    currentOffer.capacity===bookingOffering.capacity && currentOffer.verticalId===bookingOffering.verticalId);
  const wholeBoat=bookingOffering?.verticalId==='sea_programs' && bookingOffering.pricingUnit==='per_trip';
  const limit=wholeBoat?1:mobility || bookingOffering?.pricingUnit==='per_person'?mobilityLimit:40;
  const closed=useListingClosed(bookingCharter?.id || bookingOffering?.id,scheduledDate,
    bookingCharter?charterDays:mobility && bookingOffering?.pricingUnit==='per_day'?quantity:1);
  const family=bookingOffering&&!mobility&&bookingOffering.pricingUnit==='per_person'?programs[bookingOffering.id]:undefined
  const kidsQuote=kids&&bookingOffering?childTotal(bookingOffering,quantity,kids,family):undefined
  const bookingGross=kidsQuote??(bookingOffering?.priceAmount??0)*quantity
  const seatsRemaining=useTourPool(!mobility&&bookingOffering?.pricingUnit==='per_person'&&isAuthenticated?bookingOffering.id:undefined,scheduledDate)
  const insufficient=seatsRemaining!==null&&seatsRemaining<quantity
  const trip=bookingOffering&&!mobility?programs[bookingOffering.id]:undefined
  const scheduled=!!trip?.departures
  const tourRequest=!mobility&&!!bookingOffering&&(scheduled||offeringActionMode==='ask')
  const requestGuests=scheduled||bookingOffering?.pricingUnit==='per_person'?quantity:tripGuests
  const familyRequest=tourRequest&&!trip?.tickets&&bookingOffering
    ?scheduledParty(bookingOffering,requestGuests,kids,childAges,trip):undefined
  const estimate=familyRequest&&bookingOffering?experienceEstimate(bookingOffering,requestGuests,kids,familyRequest.estimate):undefined
  /** Section owners name their own fields; anything without a name is internal. */
  const attributeLabel=(key:string)=>ATTRIBUTE_LABELS[key]?t(...ATTRIBUTE_LABELS[key])
    :verticals.find(v=>v.id===bookingOffering?.verticalId)?.attributeSchema?.find(f=>f.key===key)?.label
  const estimateText=estimate?estimate.usd+' USD · '+(estimate.unit==='group'?t('за группу','per group'):
    estimate.unit==='family'?t('семейный тариф','family rate'):requestGuests+' × '+bookingOffering?.priceAmount+' USD'):''
  const guideAvailable=!preferredGuide||!!trip?.languages.includes(preferredGuide)
  const showPickup=bookingOffering&&tourRequest&&hasIncludedTransfer(bookingOffering)
  const performance=scheduledDate+' '+tripTime
  const ticketOptions=parseTickets(trip?.tickets,trip?.departures)?.filter(x=>x.performance===performance)||[]
  const ticket=ticketQuote(trip,performance,ticketKey,quantity)
  const needsClass=!!trip?.tickets
  const times=!scheduledDate?[]:needsClass
    ?requestSessions(trip,destinationId,scheduledDate,Math.max(1,quantity)).map(session=>session.slice(11))
    :departureTimes(trip,destinationId,scheduledDate)
  const invalidOffer=scheduled||insufficient||(kids>0&&kidsQuote===undefined)||closed || !quoteValid || !Number.isInteger(quantity) || quantity<1 || quantity>limit || !scheduledDate || scheduledDate<today;
  const charterRails=usePaymentRails()
  const routeMode=routeSelection(boatTerms[bookingCharter?.id||''],chosenRoute,charterDays,extras,charterRails.thbPerUsd)
  const routeDaily=boatTerms[bookingCharter?.id||'']?.rates?.[chosenRoute]
  const routeTotal=routeDaily?routeDaily*charterDays:0
  const yachtRoute=routeTotal?{name:chosenRoute,quotedThb:routeTotal}:undefined
  const yachtGross=yachtRoute?exactRouteUsd(yachtRoute,charterRails.thbPerUsd):bookingCharter?charterGrossUsd(bookingCharter,charterDays):0
  const currentDeparture=()=>validDeparturePreference(scheduledDate,departure,destinationId)
  const boatQuote=charterEstimate(chosenRoute,routeTotal,bookingCharter?charterGrossUsd(bookingCharter,charterDays):0,extras)
  const invalidCharterRequest=!currentDeparture()||routeMode==='withdrawn'||!Number.isInteger(charterDays)||charterDays<1||charterDays>60||!!(chosenRoute&&!boatTerms[bookingCharter?.id||'']?.routes.includes(chosenRoute))||!partyValid || closed || !scheduledDate || scheduledDate<today || !bookingCharter || !sameFleetQuote(bookingCharter,localYachts);
  const invalidYacht=invalidCharterRequest||!yachtGross||routeMode==='request';
  const bookingHint=closed?t('Даты заняты. Выберите другие даты.','Dates unavailable. Choose different dates.'):
    t('Проверьте дату, тариф и количество. Если условия изменились, откройте предложение заново.','Check date, price and quantity. Reopen the listing if it changed.');
  const handleConfirmOfferingBooking = async () => {
    if (!bookingOffering || invalidOffer || submittingBook) return;
    if (!isAuthenticated) return onRequireAuth();
    setBookError(null);
    if (!scheduledDate) {
      setBookError(t('Выберите дату.', 'Please pick a date.'));
      return;
    }
    setSubmittingBook(true);
    try {
      const vert = verticals.find((v) => v.id === bookingOffering.verticalId);
      if(!await freshOffer(bookingOffering,scheduledDate,mobility&&bookingOffering.pricingUnit==='per_day'?quantity:1).catch(()=>false)){
        setBookError(bookingHint);return
      }
      const gross = bookingGross;
      const promoPct = resolvePromoDiscountPct(promoCode, promotions);
      const payment = await verifyAndConfirmPayment({
        grossAmountUsd: gross,
        paymentMethod,
        itemTitle: bookingOffering.title,
        promoCode,
        promoDiscountPct: promoPct,
        referenceType: 'experience_offering',
      });
      await onBookOffering({
        offering: bookingOffering,
        ...(kids?{childrenCount:kids,childUsd:family?.childUsd,childMaxAge:family?.maxAge}:{}),
        vertical: vert,
        quantity,
        scheduledDate,
        notes: fullNotes,
          ...(deliveryPoint ? {deliveryPoint} : {}),
        relatedBookingId: activeLink,
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        receiptNumber: payment.receiptNumber,
        ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
        ...(payment.discountUsd > 0 ? { discountAmount: payment.discountUsd } : {}),
      });
      if (activeScope.current !== requestScope) return;
      setBookSuccess(true);
    } catch (err) {
      console.error('ExperiencesAndCatalog operation failed');
      setBookError(
        err instanceof Error
          ? err.message
          : t('Не удалось завершить бронирование. Проверьте его статус в личном кабинете, прежде чем повторить попытку.', 'Could not complete reservation. Please try again.')
      );
    } finally {
      setSubmittingBook(false);
    }
  };

  const handleAskExperienceQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requestLock.current || submittingBook || !bookingOffering || !onCreateEnquiry) return;
    setBookError(null);
    if(tourRequest&&(!validExperienceDate(scheduledDate,destinationId)||!guideAvailable||(!needsClass&&!familyRequest))){
      setBookError(t('Проверьте дату, состав группы и язык гида.','Check the date, party and guide language.'));return
    }
    if (!tourRequest && !questionText.trim()) {
      setBookError(t('Введите ваш вопрос.', 'Please enter your question.'));
      return;
    }
    requestLock.current=true;setSubmittingBook(true);
    try {
      if(tourRequest&&!await freshOffer(bookingOffering,scheduledDate).catch(()=>false)){
        setBookError(bookingHint);return
      }
      if(tourRequest){
        const latest=await latestProgram(destinationId,bookingOffering.id)
        if(!sameProgramTerms(trip,latest,preferredGuide,kids)||!validExperienceDate(scheduledDate,destinationId)){
          setBookError(t('Условия программы изменились. Проверьте предложение заново.','Program terms changed. Review the offer again.'))
          return
        }
        if(!needsClass&&!familyRequest){
          setBookError(t('Проверьте число гостей, возраст детей и актуальный детский тариф.','Check the party size, child ages and current child fare.'))
          return
        }
        if((needsClass||latest.tickets)&&(!ticket||!ticketQuote(latest,performance,ticketKey,quantity))){
          setBookError(t('Проверьте категорию билета и количество мест.','Check ticket class and party size.'))
          return
        }
        if(scheduled&&(!quoteValid||closed||!Number.isInteger(quantity)||quantity<1||quantity>Math.min(100,bookingOffering.capacity)||
          !times.includes(tripTime)||!departureTimes(latest,destinationId,scheduledDate).includes(tripTime))){
          setBookError(t('Проверьте выезд и число гостей.','Check departure and party size.'))
          return
        }
      }
      const message=tourRequest?[
        ticket?'Ticket request '+ticket.name+' · '+quantity+' × '+ticket.usd+' USD = '+ticket.total+' USD':
        scheduled?'Departure request':'Experience request',
        scheduledDate,tripTime,destinationZone(destinationId),familyRequest?.summary??requestGuests+' guests',
        estimateText&&'Estimate: '+estimateText,preferredGuide&&'Guide: '+preferredGuide,
        showPickup&&pickupAddress.trim()&&'Requested pickup: '+pickupAddress.trim(),
        questionText.trim()||'Please confirm availability and final price.'
      ].filter(Boolean).join(' · '):questionText.trim()
      if(message.length>2000){setBookError(t('Сократите пожелания и адрес встречи.','Shorten the requests and pickup address.'));return}
      if (activeScope.current !== requestScope) return;
      await onCreateEnquiry({
        onCreated: id => { if (activeScope.current === requestScope) setReceiptId(id); },
        enquiryType: 'experience_enquiry',
        subjectTitle: ticket?'Ticket request · '+bookingOffering.title:scheduled?'Departure request · '+bookingOffering.title: `Experience Question: ${bookingOffering.title}`,
        serviceId: bookingOffering.id,
        targetOwnerId: bookingOffering.ownerId,
        partnerId: bookingOffering.partnerId,
        relatedBookingId: activeLink,
        checkInDate: scheduledDate,
        message,
        ...(familyRequest && bookingOffering.pricingUnit === 'per_person' && bookingOffering.ownerId
          ? {experienceParty:{children:familyRequest.children, departure:scheduled ? tripTime : ''}} : {}),
        ...(tourRequest?{guests:requestGuests}:minGuests?{guests:minGuests}:{}),
      });
      if (activeScope.current !== requestScope) return;
      setBookSuccess(true);
      setQuestionText('');
    } catch (err) {
      if (guestCancelled(err)) return;
      console.error('ExperiencesAndCatalog operation failed');
      setBookError(t('Отправка не подтверждена. Перед повтором проверьте сообщения.','Submission unconfirmed. Check Messages before retrying.'));
    } finally {
      requestLock.current=false;setSubmittingBook(false);
    }
  };

  const handleConfirmCharterBooking = async (requestOnly=false) => {
    if (!bookingCharter || requestLock.current || submittingCharter || (requestOnly?invalidCharterRequest:invalidYacht)) return;
    if (!requestOnly && !isAuthenticated) return onRequireAuth();
    setCharterError(null);
    if (!scheduledDate) {
      setCharterError(t('Выберите дату начала.', 'Please select a start date.'));
      return;
    }
    const overlap = findDateRangeOverlap({
      bookings: userBookings,
      targetId: bookingCharter.id,
      startDate: scheduledDate,
      daysOrNights: charterDays,
    });
    if (overlap.hasConflict) {
      const datesText = overlap.conflictingDates.slice(0, 3).join(', ');
      setCharterError(
        t(
          `Яхта занята в эти дни — ${datesText}. Выберите другие дни.`,
          `This fleet asset is already booked on: ${datesText}. Please pick open dates.`
        )
      );
      return;
    }
    requestLock.current=true;setSubmittingCharter(true);
    try {
      const verified=await freshYacht(bookingCharter,scheduledDate,charterDays,boatTerms[bookingCharter.id],chosenRoute,extras).catch(()=>false)
      if(!currentDeparture()){
        setCharterError(t('Время выхода прошло. Выберите другую дату или время.','Departure has passed. Choose a later date or time.'));return
      }
      if(!verified){
        setCharterError(t('Не удалось подтвердить даты и условия. Обновите предложение перед отправкой.','Dates or terms could not be verified. Refresh the offer before continuing.'));return
      }
      if(requestOnly){
        if(!onCreateEnquiry)throw Error(t('Заявки недоступны','Requests unavailable'))
        if (activeScope.current !== requestScope) return;
        await onCreateEnquiry({
        onCreated: id => { if (activeScope.current === requestScope) setReceiptId(id); },
          enquiryType:'experience_enquiry',serviceId:bookingCharter.id,targetOwnerId:bookingCharter.ownerId,
          subjectTitle:t('Аренда яхты','Charter')+' · '+bookingCharter.title,
          checkInDate:scheduledDate, guests:party, relatedBookingId:activeLink,
          message:[charterNotes,scheduledDate,'Duration (days): '+charterDays,
            boatQuote?'Vessel estimate: '+boatQuote.amount+' '+boatQuote.currency:'Vessel rate to confirm',
            t('Уточните наличие и стоимость','Please confirm availability and price')].join('\n')
        })
        if (activeScope.current !== requestScope) return;
        setCharterSuccess(true)
        return
      }
      const gross =
        yachtGross;
      const promoPct = resolvePromoDiscountPct(promoCode, promotions);
      const payment = await verifyAndConfirmPayment({
        grossAmountUsd: gross,
        paymentMethod,
        itemTitle: bookingCharter.title,
        promoCode,
        promoDiscountPct: promoPct,
        referenceType: 'charter_booking',
      });
      await onBookCharter({
        charter: bookingCharter,yachtRoute,
        guestsCount:party,
        durationDays: charterDays,
        startDate: scheduledDate,
        notes: charterNotes,
          ...(deliveryPoint ? {deliveryPoint} : {}),
        relatedBookingId: activeLink,
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        receiptNumber: payment.receiptNumber,
        ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
        ...(payment.discountUsd > 0 ? { discountAmount: payment.discountUsd } : {}),
      });
      if (activeScope.current !== requestScope) return;
      setCharterSuccess(true);
    } catch (err) {
      if (guestCancelled(err)) return;
      console.error('ExperiencesAndCatalog operation failed');
      setCharterError(
        err instanceof Error
          ? err.message
          : t('Не удалось забронировать яхту. Перед повторной попыткой проверьте статус заявки в личном кабинете.', 'Failed to reserve fleet asset. Please retry.')
      );
    } finally {
      requestLock.current=false;setSubmittingCharter(false);
    }
  };

  const handleSubmitNewOffering = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError(null);
    if (publishing) return;
    const input = buildExperience(newOff, experienceVerticals, destinationId, isAdmin, 'catalog');
    const keys = Object.keys(newOff.customAttributes);
    if (!input || keys.length > 12 || keys.some(key => !modalVertical?.attributeSchema.some(field => field.key === key))) {
      setPublishError(t('Проверьте направление, подкатегорию и обязательные поля.',
        'Check the category, subcategory and required fields.'));
      return;
    }
    setPublishing(true);
    try {
      await onCreateOffering({ ...input,offerType:newOff.offerType, customAttributes: newOff.customAttributes });
      setNewOff({ ...emptyExperience,offerType:'', customAttributes: {} });
      setPublishMsg(
        isAdmin
          ? t('Предложение опубликовано в каталоге.', 'Experience published live to catalog.')
          : t('Заявка отправлена администратору на проверку.', 'Submitted for Admin approval.')
      );
      setTimeout(() => {
        setShowPublishModal(false);
        setPublishMsg(null);
      }, 1700);
    } catch (err) {
      console.error('ExperiencesAndCatalog operation failed');
      setPublishError(t('Не удалось сохранить. Попробуйте ещё раз.', 'Failed to save offering. Please try again.'));
    } finally {
      setPublishing(false);
    }
  };

  function chooseCharter(ch:CharterListing){
                      if (!canAsk) {
                        onRequireAuth();
                        return;
                      }
                      setScheduledDate(dateFilter||defaultDate);
                      setDeliveryPoint(undefined); setBookingCharter(ch);
                      setParty(Math.max(1,guests));
                      setDeparture('');
                      setExtras([]);setRouteRequest('');pickRoute(boatOnly?boatFilter.route:'');
                      setCharterError(null);
                      setPromoCode('');
                      setCharterDays(1);
                      setReceiptId('');setCharterSuccess(false);
  }
  function chooseExperience(off:CatalogOffering,session?:string){
                      if(off.verticalId==='restaurants')return askTable(off);
                      if (!canAsk) {
                        onRequireAuth();
                        return;
                      }
                      setPreferredGuide(programs[off.id]?.languages.includes(guideLang)?guideLang:''); setChildAges(''); setKids(0); setTripGuests(Math.max(1,guests)); setBookingOffering(off);
                      setDeliveryPoint(undefined); setPickupAddress('');
                      setPromoCode('');
                      pickTicket('');setTripTime(session?.slice(11)||'');setOfferingActionMode(!isAuthenticated||programs[off.id]?.departures?'ask':'book');
                      setQuantity(programs[off.id]?.departures?guests||(session||programs[off.id]?.tickets?1:Math.min(2,off.capacity)):off.pricingUnit === 'per_person' ? Math.max(1, guests) : 1);
                      const plan=programs[off.id]
                      const firstDeparture=requestSessions(plan,destinationId,'',guests||1)[0]
                      setScheduledDate(session?.slice(0,10)||dateFilter||firstDeparture?.slice(0,10)||defaultDate);
                      setNotes('');
                      setQuestionText('');
                      setBookError(null);
                      setReceiptId('');setBookSuccess(false);
  }
  const showsNicheEntry = niches.find((n) => n[0] === 'experiences' && n[1] === 'shows');
  const experienceHubStrip = browseNav ? (
    <nav
      aria-label={t('Подразделы впечатлений', 'Experience sections')}
      className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
    >
      {niches
        .filter((n) => n[0] === 'experiences')
        .map((n) => {
          const active = selectedVerticalId === n[5];
          return (
            <button
              key={n[1]}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => browseNav.open(n)}
              className={`min-h-11 px-3.5 rounded-ctl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                active
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-field text-ink hover:border-ocean hover:text-ocean'
              }`}
            >
              {t(n[2], n[3])}
            </button>
          );
        })}
    </nav>
  ) : null;

  return (
    <section className="space-y-4 text-ink" aria-label={marketLabel(t, 'experiences')}>
      {browse.header(destinationName,heading)}
      {experienceHubStrip}
      {eventsAgenda ? (
        <EventsAgendaShowcase
          destinationId={destinationId}
          destinationName={destinationName}
          today={today}
          catalogShows={nicheOfferings}
          allOfferings={scopedOfferings}
          charters={charters}
          onOpenOffering={chooseExperience}
          onOpenShows={() => {
            if (browseNav && showsNicheEntry) browseNav.open(showsNicheEntry);
            else setSelectedVerticalId('shows_events');
          }}
        />
      ) : (
      <>
      <StorefrontQuery
        value={searchQuery}
        setValue={setSearchQuery}
        label={t('Поиск впечатлений', 'Search experiences')}
        placeholder={searchHint}
        fields={restaurantNiche || wellnessNiche ? (
          <SearchDate icon={<Calendar/>} label={t('Выбрать дату', 'Choose date')} empty={t('Любой день','Any day')} min={today} value={dateFilter} change={setDateFilter}/>
        ) : <>
          <SearchDate icon={<Calendar/>} label={t('Выбрать дату', 'Choose date')} empty={t('Любой день','Any day')} min={today} value={dateFilter} change={setDateFilter}/>
          <SearchSelect icon={<Users/>} label={t('Размер группы', 'Group size')} value={guests} change={n=>{setMinGuests(Number(n));setCapacityFilter('all')}}
            options={[...new Set([0,1,2,3,4,6,8,10,12,15,20,guests])].sort((a,b)=>a-b).map(n=>[n,!n?t('Любая группа','Any group'):n===1?t('1 гость','1 guest'):n<5?t(n+' гостя',n+' guests'):t(n+' гостей',n+' guests')] as const)}/>
        </>}
      />
      <MarketBar
        label={restaurantNiche?t('Повод, кухня и место','Occasion, cuisine and place'):t('Категории впечатлений','Experience categories')}
        chips={restaurantNiche?diningChips:sectionChips()}
        count={restaurantNiche?diningCount:browse.count+[boatFilter.marina,boatFilter.route,boatFilter.crew,boatFilter.fuel,withKids,freeCancel,guideLang,pricingScopeFilter!=='all',durationFilter!=='all',transferOnly,inHouseOnly].filter(Boolean).length}
        total={resultCount}
        reset={activeCriteria>0||diningCount>0?()=>resetAllFilters(false):undefined}
        sort={restaurantNiche?undefined:{value:sortBy,options:yachting?[...sortOptions,['capacity_desc',t('Сначала вместительные','Largest first')]]:sortOptions,change:value=>setSortBy(value as typeof sortBy)}}
      >
        {restaurantNiche?<DiningFacets value={diningFilters} change={setDiningFilters} venues={venues}/>:<>
          {browse.questions(paths,roots)}
          {yachting?<BoatFilters boats={localYachts} items={boatTerms} f={boatFilter} change={filterBoat}/>:
            <FilterOptions title={t('Длительность','Duration')} single any={t('Любая','Any')} items={[['short',t('До 3 часов','Up to 3 hours')],['half_day',t('3–6 часов','3–6 hours')],['full_day',t('От 6 часов','6 hours or more')]] as const}
              values={durationFilter==='all'?[]:[durationFilter]} change={([v])=>setDurationFilter(v??'all')}/>}
          {!yachting&&<FilterChecks title={t('Важно','Must have')} items={[
            [t('С детьми','With kids'),withKids,setWithKids],
            [t('Трансфер включён','Transfer included'),transferOnly,setTransferOnly],
            toursOnly&&(freeCancel||nicheOfferings.some(o=>programs[o.id]?.cancelHours))&&[t('Бесплатная отмена','Free cancellation'),freeCancel,setFreeCancel],
            [t('С нашей командой','With our team'),inHouseOnly,setInHouseOnly],
          ]}/>}
          {toursOnly&&<FilterOptions title={t('Язык гида','Guide language')} single any={t('Любой','Any')} items={guideChoices.map(x=>[x,x] as const)} values={guideLang?[guideLang]:[]} change={([v])=>setGuideLang(v??'')}/>}
          <FilterOptions title={t('Цена указана','Priced')} single any={t('Не важно','Either way')} items={[['private_group',t('За группу','Per group')],['per_guest',t('За человека','Per person')]] as const}
            values={pricingScopeFilter==='all'?[]:[pricingScopeFilter]} change={([v])=>setPricingScopeFilter(v??'all')}/>
        </>}
      </MarketBar>
      {browse.notice}
      <Picks rows={[...offers,...(fleetNiche?boats:[])]} ids={browse.ids} reviews={reviews}/>
      {canPublish && (
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                onRequireAuth();
              } else {
                setPublishError(null);
                if (!newOff.verticalId && activeVertical) {
                  setNewOff(prev => ({ ...prev, verticalId: activeVertical.id, pricingUnit:activeVertical.id==='restaurants'?'per_person':prev.pricingUnit }));
                }
                setShowPublishModal(true);
              }
            }}
            className="min-h-11 px-4 py-2.5 bg-white border border-ink/[0.14] hover:border-brand text-ink hover:text-brand rounded-card text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{restaurantNiche?t('Добавить ресторан','Add restaurant'):t('Добавить предложение', 'Add experience')}</span>
          </button>
          )}
      {/* Empty State when filters return 0 results */}
      {dateFilter && !busyOnDate && (nicheOfferings.length>0||localYachts.length>0) ? (
        <p role="status">{busyOnDate === null
          ? t('Не удалось проверить доступность. Выберите дату заново.', 'Availability unavailable. Select the date again.')
          : t('Проверяем доступность…', 'Checking availability…')}</p>
      ) : resultCount === 0 && (
        <div className="bg-white border border-dashed border-ink/[0.15] rounded-card p-3 sm:p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">
            {restaurantNiche&&destinationId==='phuket'?t('Ресторанов по вашему запросу не найдено. Попробуйте изменить фильтры.','No restaurants match your search. Try changing the filters.'):emptyNiche?t('В этом разделе пока нет опубликованных предложений.','There are no published listings in this section yet.'):t(
              `В регионе «${destinationName}» нет предложений по вашему запросу. Попробуйте изменить фильтры.`,
              `No curated experiences matched those filters in ${destinationName}.`
            )}
          </p>
          <button
            type="button"
            onClick={()=>resetAllFilters(emptyNiche)}
            className="min-h-11 px-4 py-2 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-ctl cursor-pointer"
          >
            {emptyNiche?t('Все впечатления','All experiences'):t('Сбросить все фильтры', 'Clear all filters')}
          </button>

          {!focused&&<Discover initial="dining" related={[
            ...localYachts.filter(()=>(yachting||!focused)&&(!browse.trail.length||browse.trail[0]===fleetPath[0].id)).map(listing=>({listing,open:()=>chooseCharter(listing)})),
            ...nicheOfferings.filter(o=>!browse.trail.length||browse.trail[0]===tourPath(o)[0].id).map(listing=>({listing,open:()=>chooseExperience(listing)}))
          ]}/>}
          <SearchAssistance initialGuests={minGuests} destinationId={destinationId} key={JSON.stringify([destinationId, selectedVerticalId,dateFilter,guests,searchQuery])} type="experience_enquiry" topic={t('Подбор впечатлений','Experience request')+' · '+destinationName}
            initialDate={dateFilter} kind={restaurantNiche?'dining':yachting?'yacht':'tour'}
            criteria={[activeVertical?getVerticalTitle(activeVertical):restaurantNiche?t('Рестораны и гастрономия','Restaurants & dining'):selectedVerticalId==='hub:yachts'?t('Яхты и катамараны','Yachts & catamarans'):wellnessNiche?t('Спа, велнес и отдых','Spa, wellness & leisure'):'',searchQuery.trim()]}
            authenticated={isAuthenticated} login={onRequireAuth} send={onCreateEnquiry}/>
        </div>
      )}

      <div className={restaurantNiche?'space-y-4':'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] items-start'}>
      {/* Every source of offers fills one grid, so no row is left half empty. */}
      <div className={'min-w-0 '+MARKET_GRID_CLASS}>
      <HotelVenueCards inGrid rows={hotelVenues} destinationId={destinationId} start={{date:dateFilter,guests:guests||2}}/>
      {/* Unified Experiences Grid */}
      {filteredOfferings.length > 0 && restaurantNiche && (
          <div className="contents">
            {offers.map((off) => {
              const venueReviews = reviews.filter((r) =>
                r.targetType === 'experience' && r.targetId === off.id
              );
              const avgRating = venueReviews.length > 0
                ? (venueReviews.reduce((acc, r) => acc + r.rating, 0) / venueReviews.length).toFixed(1)
                : null;
              const openVenue = () => chooseExperience(off);
              const eyebrow = [areaLabel(off.area, t), getSubcategoryLabel(off.subcategory)].filter(Boolean).join(' · ');
              const facts = [
                t('Запрос столика', 'Table request'),
                off.capacity > 0 && t('до ', 'up to ') + off.capacity + t(' гост.', ' guests'),
              ].filter(Boolean).join(' · ');
              return (
                <UnifiedMarketCard
                  key={off.id}
                  id={'offer-' + off.id}
                  tabIndex={-1}
                  onCardClick={openVenue}
                  media={<MarketplaceMedia kind="experience" listing={off} />}
                  heart={browse.heart(off)}
                  eyebrow={eyebrow}
                  rating={avgRating}
                  title={pickText(lang, off.title, off.titleRu)}
                  onTitleClick={(e) => {
                    e.stopPropagation();
                    openVenue();
                  }}
                  facts={facts}
                  price={
                    publishedPrice(off.priceAmount) ? (
                      <InstantPriceConverter
                        usdAmount={off.priceAmount}
                        suffix={`/ ${PRICING_LABELS[off.pricingUnit]}`}
                        compact
                        priceClassName="font-bold text-sm text-ink font-mono tabular-nums"
                      />
                    ) : undefined
                  }
                  action={
                    <button
                      type="button"
                      data-offer-action=""
                      onClick={(e) => {
                        e.stopPropagation();
                        openVenue();
                      }}
                      className={MARKET_CTA_CLASS}
                    >
                      {t('Запросить стол', 'Request a table')}
                    </button>
                  }
                />
              );
            })}
          </div>
      )}
      {filteredOfferings.length > 0 && !restaurantNiche && (
        <div className="contents">
          {offers.map((off) => {
            const info=programs[off.id]
            const priced=publishedPrice(off.priceAmount)
            const sessions=info?.departures&&priced?requestSessions(info,destinationId,dateFilter,guests||1).slice(0,6):[]
            const otherTours=toursOnly?variants(off,filteredOfferings,programs):[]
            const total=tourTotal(off,guests)
            const unavailable=!!info?.departures&&priced&&!sessions.length
            const isPerGuest = off.pricingUnit === 'per_person';
            const table = off.verticalId === 'restaurants';
            const vert = verticals.find((v) => v.id === off.verticalId);
            const offReviews = reviews.filter((r) =>
              r.targetType === (vert?.group === 'services' ? 'service' : 'experience') && r.targetId === off.id
            );
            const title = pickText(lang, off.title, off.titleRu);
            return (
              <UnifiedMarketCard
                key={off.id} id={'offer-'+off.id} tabIndex={-1}
                media={<MarketplaceMedia kind="experience" listing={off} />}
                heart={browse.heart(off)}
                eyebrow={[areaLabel(off.area,t), getSubcategoryLabel(off.subcategory)].filter(Boolean).join(' · ')}
                rating={offReviews.length ? (offReviews.reduce((acc, r) => acc + r.rating, 0) / offReviews.length).toFixed(1) : null}
                title={title}
                facts={[off.durationLabel, off.capacity>0&&t('до ','up to ')+off.capacity+t(' гостей',' guests'), toursOnly&&offersChildFare(off.pricingUnit,info)&&t('детский тариф','child fare')].filter(Boolean).join(' · ')}
                price={info?.tickets?<span className="text-sm font-medium">{t('Цена зависит от билета','Price depends on the ticket')}</span>:priced?<>
                  <InstantPriceConverter usdAmount={off.priceAmount} suffix={`/ ${PRICING_LABELS[off.pricingUnit]}`} compact priceClassName="font-bold text-base text-ink tabular-nums"/>
                  {toursOnly&&total!==undefined&&!(withKids&&isPerGuest)&&<span className="block text-sm font-medium text-muted">{info?.childUsd!==undefined?t('Если все гости взрослые','If all guests are adults'):t('За группу','Group total')} ({guests}) · {formatPrice(total)}</span>}
                </>:undefined}
                action={unavailable?<span role="status" className="text-sm text-muted">{t('Нет подходящих сеансов','No matching times')}</span>:priced||table?<button
                  type="button" data-offer-action="" onClick={()=>chooseExperience(off)} className={MARKET_CTA_CLASS}
                >{table?t('Запросить стол','Request a table'):info?.departures?t('Выбрать время','Choose time'):t('Проверить даты', 'Check dates')}</button>:<SearchAssistance key={JSON.stringify([dateFilter,minGuests])} initialGuests={minGuests} specific destinationId={destinationId} initialDate={dateFilter}
                  type="experience_enquiry" serviceId={off.id} owner={off.ownerId} partner={off.partnerId} topic={title}
                  kind="tour" criteria={[destinationName]} authenticated={isAuthenticated}
                  login={onRequireAuth} send={onCreateEnquiry}/>}
              >
                {sessions.length>0&&<div className="flex flex-wrap gap-2">
                  <p className="w-full">{t('Время по запросу · местное время','Request a time · local time')}</p>
                  {sessions.map(session=><button key={session} type="button" className="min-h-11 rounded-ctl px-3 border border-line text-brand hover:border-brand cursor-pointer"
                    onClick={()=>chooseExperience(off,session)}>
                    {new Date(session.slice(0,10)+'T12:00:00').toLocaleDateString(intlLocale(locale),{day:'numeric',month:'short'})} · {session.slice(11)}
                  </button>)}
                </div>}
                {table&&<div className="contents" key={JSON.stringify([off.id,dateFilter,guests])}><CustomerSlots
                  requestWaitlist={onCreateEnquiry?(date,party,message)=>onCreateEnquiry({
                    enquiryType:'experience_enquiry',subjectTitle:'Waitlist · '+off.title,serviceId:off.id,
                    targetOwnerId:off.ownerId,partnerId:off.partnerId,checkInDate:date,guests:party,message
                  }):undefined}
                  ownerId={off.ownerId} listingId={off.id} source="catalogOfferings" kind="restaurant" title={title}
                  destinationId={destinationId} guests={guests} initialDate={dateFilter}
                  buyer={isAuthenticated?profile:null} onSignIn={onRequireAuth}/></div>}
                {otherTours.length>0&&<details>
                  <summary className="min-h-11 cursor-pointer py-3 font-semibold text-brand">{t('Другие варианты программы','Other packages')} ({otherTours.length})</summary>
                  {otherTours.map(x=><button key={x.id} type="button" disabled={!publishedPrice(x.priceAmount)} onClick={()=>chooseExperience(x)} className="block w-full min-h-11 text-left border-t border-line py-2">
                   {pickText(lang,x.title,x.titleRu)} · {x.durationLabel} · {publishedPrice(x.priceAmount)?formatPrice(x.priceAmount)+' / '+PRICING_LABELS[x.pricingUnit]:t('По запросу','On request')}
                   {tourTotal(x,guests)!==undefined&&<strong className="block">{t('За группу','Group total')} · {formatPrice(tourTotal(x,guests)!)}</strong>}
                  </button>)}
                </details>}
                {(off.description||off.descriptionRu||!!off.highlights?.length||!!info)&&<CardDetails>
                  <p className="whitespace-pre-line">{pickText(lang, off.description, off.descriptionRu)}<LocalTranslation text={pickText(lang, off.description, off.descriptionRu)}/></p>
                  {!!off.highlights?.length&&<ul className="list-disc space-y-1 pl-4">{pickList(lang, off.highlights, off.highlightsRu).map(hl=><li key={hl}>{hl}</li>)}</ul>}
                  {off.managedByInHouseTeam&&<p>{t('С сопровождением нашей команды', 'On-island crew')}</p>}
                  {!!info?.languages.length&&<p>{t('Язык гида','Guide language')} · {info.languages.join(', ')}</p>}
                  {info?.cancelHours&&<p>{t('Бесплатная отмена минимум за ','Free cancellation at least ')}{info.cancelHours}{t(' ч до начала',' h before start')}</p>}
                  {isPerGuest&&info?.childUsd!==undefined&&<p>{t('Дети до ','Children up to ')}{info.maxAge}{t(' лет включительно',' years inclusive')} · {formatPrice(info.childUsd)}</p>}
                </CardDetails>}
                {isAdmin&&(toursOnly||off.verticalId==='shows_events')&&<TourProgramEditor perPerson={isPerGuest} id={off.id} dest={destinationId} info={info}/>}
              </UnifiedMarketCard>
            );
          })}
        </div>
      )}

      {diningResults.guides>0&&
        <div className="contents" key={JSON.stringify([destinationId,dateFilter,minGuests])}><BangGuide embedded pager={results} destinationId={destinationId} section="dining" query={searchQuery} diningPrefs={{ids:guideIds,day:dateFilter,party:minGuests}}/></div>}
      {/* Integrated Marine Yacht Fleet (Cars live strictly in Services -> Auto Rental) */}
      {fleetNiche && scopedCharters.length > 0 && (
        <div className="contents">
          {boats.map((ch) => {
            const title=pickText(lang, ch.title, ch.titleRu), priced=publishedPrice(ch.pricePerDay);
            return <UnifiedMarketCard
              key={ch.id} id={'fleet-'+ch.id} tabIndex={-1}
              media={<MarketplaceMedia kind="yacht" listing={ch} />}
              heart={browse.heart(ch)}
              eyebrow={[areaLabel(ch.area,t), t('Яхта','Yacht')].filter(Boolean).join(' · ')}
              title={title}
              facts={[t('до ','up to ')+ch.capacity+t(' гостей',' guests'), pickText(lang, ch.specs, ch.specsRu)].filter(Boolean).join(' · ')}
              price={priced?<InstantPriceConverter usdAmount={ch.pricePerDay} suffix={t('/ день', '/ day')} compact priceClassName="font-bold text-base text-ink tabular-nums"/>:undefined}
              action={priced?<button type="button" data-offer-action="" onClick={()=>chooseCharter(ch)} className={MARKET_CTA_CLASS}>{t('Проверить даты', 'Check dates')}</button>
                :<SearchAssistance key={JSON.stringify([dateFilter,minGuests])} initialGuests={minGuests} specific destinationId={destinationId} initialDate={dateFilter}
                  type="experience_enquiry" serviceId={ch.id} owner={ch.ownerId} topic={title}
                  kind="yacht" criteria={[destinationName]} authenticated={isAuthenticated}
                  login={onRequireAuth} send={onCreateEnquiry}/>}
            >
              {(isAdmin||boatTerms[ch.id]||ch.description||ch.descriptionRu)&&<CardDetails>
                <p className="whitespace-pre-line">{pickText(lang,ch.description,ch.descriptionRu)}</p>
                {priced && publishedPrice(ch.pricePerWeek) && <p>{t('От 7 дней','7+ days')} · {formatPrice(charterGrossUsd(ch,7))} {t('за неделю','per week')}</p>}
                <BoatDetail boat={ch} terms={boatTerms[ch.id]} admin={isAdmin}/>
              </CardDetails>}
            </UnifiedMarketCard>;
          })}
        </div>
      )}

      {tripCards.length>0 && <div data-trip-directory="" className="contents">
          {results.visible('trips',tripCards).map(r=>{
            const saved=browse.ids.includes('trip-'+r.id), title=t(r.ru,r.en), sailing=r.sub==='Sailing Catamarans';
            const unit=sailing?t('за чартер','per charter')
              :r.id==='hkt_trip_golf'?t('за игрока','per player')
              :r.id==='hkt_trip_massage'||r.id==='hkt_trip_villa-massage'?t('за 60 мин','per 60 min')
              :r.id==='hkt_trip_elephant-care'?t('за взрослого','per adult'):t('за гостя','per guest');
            const length=r.hours?r.hours+t(' ч',' h'):tripDuration(r)==='full_day'?t('Весь день','Full day'):'';
            return <UnifiedMarketCard
              key={r.id} dataAttrs={{'data-trip':r.id}}
              media={<img src={r.image??'/demo/'+r.photo+'.webp'} loading="lazy" alt="" className="size-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]"/>}
              mediaOverlays={destinationId==='phuket'&&<AddToRequest item={{id:r.id,ru:r.ru,en:r.en,priceThb:r.price??undefined}}/>}
              heart={<MarketHeartButton saved={saved} label={(saved?t('Убрать из избранного','Remove from saved'):t('В избранное','Save'))+' · '+title} onClick={()=>browse.toggle('trip-'+r.id)}/>}
              eyebrow={[sailing?areaLabel('Chalong',t):destinationName,getSubcategoryLabel(r.sub)].join(' · ')}
              title={title}
              facts={[length,t(r.detailRu,r.detailEn)].filter(Boolean).join(' · ')}
              price={r.price&&ratesPerUsd.THB>0?<>{t('от ','from ')}{formatPrice(r.price/ratesPerUsd.THB)} <span className="text-sm font-normal text-muted">{unit}</span></>:undefined}
              action={<SearchAssistance initialGuests={minGuests} destinationId={destinationId} key={JSON.stringify([r.id,dateFilter,minGuests])} serviceId={r.id} initialDate={dateFilter} kind={sailing?'yacht':'tour'}
                type="experience_enquiry" topic={title} criteria={[destinationName]}
                specific authenticated={isAuthenticated} login={onRequireAuth} send={onCreateEnquiry}/>}
            />;
          })}
      </div>}
      <div className="col-span-full space-y-3 empty:hidden">
        {results.more('offers',filteredOfferings.length)}
        {fleetNiche&&results.more('boats',scopedCharters.length)}
        {results.more('trips',tripCards.length)}
      </div>
      </div>
      {!restaurantNiche&&<ConciergeRequestRail type="experience_enquiry" destinationId={destinationId} initialDate={dateFilter} initialGuests={minGuests}
        authenticated={isAuthenticated} login={onRequireAuth} send={onCreateEnquiry}/>}
      </div>
      </>
      )}

      {tableAt&&<React.Suspense fallback={null}><PlaceRequestForm close={()=>askTable(null)} start={{date:dateFilter,guests:guests||2}}
        venue={{id:'catalog:'+tableAt.id,kind:'table',destinationId,name:pickText(lang,tableAt.title,tableAt.titleRu),photo:tableAt.image,note:areaLabel(tableAt.area,t),
          rules:{...openRules,max:Math.min(100,tableAt.capacity)}}}/></React.Suspense>}
      {/* Offering Escrow Booking Modal */}
      <AnimatePresence>
        {bookingOffering && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              role="dialog" aria-label={bookingOffering.title}
              className="bg-white text-ink border border-line rounded-card max-w-md w-full order-sheet max-h-[90dvh] overflow-y-auto overscroll-contain p-6 space-y-4 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h3 className="text-card text-ink">
                  {pickText(lang,bookingOffering.title,bookingOffering.titleRu)}
                </h3>
                <button
                  type="button"
                  aria-label={t('Закрыть предложение','Close offer')}
                  disabled={submittingBook}
                  onClick={() => setBookingOffering(null)}
                  className="text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {bookSuccess ? (
                <div className="py-5 text-center space-y-3">
                  <CheckCircle className="w-8 h-8 text-confirmed mx-auto" />
                  <p className="text-sm font-semibold text-ink">
                    {scheduled || offeringActionMode === 'ask'
                      ? scheduled?t('Заявка отправлена. Дождитесь подтверждения организатора.','Request sent. Await operator confirmation.'):t('Вопрос отправлен', 'Question Sent')
                      : t('Заявка на бронирование отправлена', 'Booking request sent')}
                  </p>
                  <RequestReceipt trips={!receiptId&&isAuthenticated} id={receiptId} title={bookingOffering.title} detail={tourRequest?[scheduledDate,tripTime,t('Гостей','Guests')+' '+(tourRequest?requestGuests:quantity),preferredGuide,ticket?.name,estimateText,tourRequest&&kids>0&&familyRequest?t('Взрослые / дети','Adults / children')+' '+familyRequest.adults+' / '+kids:''].filter(Boolean).join(' · '):undefined}/>
                  <div className="flex flex-col gap-2 pt-1">
                    <a
                      href={buildAdminWhatsAppUrl(
                        [receiptId,bookingOffering.title,scheduledDate,scheduled?tripTime:'',t('Количество','Quantity')+' '+(tourRequest?requestGuests:quantity),tourRequest?preferredGuide:fullNotes].filter(Boolean).join(' · ')
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-white border border-line hover:bg-mist text-brand font-semibold rounded-ctl inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <a
                      href={buildAdminMailtoUrl(
                        `Experience Booking: ${bookingOffering.title}`,
                        `Experience: ${bookingOffering.title}\nDate: ${scheduledDate}\nUnits: ${quantity}\nNotes: ${notes || 'none'}`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-mist border border-line hover:border-brand text-ink font-medium rounded-ctl inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-brand" />
                      <span>{PUBLIC_CONTACT_EMAIL}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setBookingOffering(null);
                        setReceiptId('');setBookSuccess(false);
                      }}
                      className="w-full py-1.5 text-muted hover:text-ink cursor-pointer font-medium"
                    >
                      {t('Закрыть', 'Done')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {((bookingOffering.highlights && bookingOffering.highlights.length > 0) ||
                    Object.keys(bookingOffering.customAttributes || {}).some((k) => attributeLabel(k))) && (
                    <div className="bg-mist border border-line rounded-card p-3 space-y-2">
                      {bookingOffering.highlights && bookingOffering.highlights.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-xs font-semibold text-ink block">
                            {t('Что включено в программу', "What's Included")}
                          </span>
                          <div className="grid grid-cols-1 gap-1 text-xs text-body">
                            {pickList(lang, bookingOffering.highlights, bookingOffering.highlightsRu).map((hl) => (
                              <span key={hl} className="inline-flex items-start gap-1.5">
                                <CheckCircle className="w-3 h-3 text-confirmed shrink-0 mt-0.5" />
                                <span>{hl}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {Object.keys(bookingOffering.customAttributes || {}).some((k) => attributeLabel(k)) && (
                        <div className="pt-1.5 border-t border-ink/[0.06] flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                          {Object.entries(bookingOffering.customAttributes).filter(([k]) => attributeLabel(k)).map(([k, v]) => (
                            <span key={k}>
                              <span className="text-subtle">{attributeLabel(k)}:</span>{' '}
                              <span className="text-ink font-medium">
                                {typeof v === 'boolean' ? (v ? t('Да', 'Yes') : t('Нет', 'No')) : String(v)}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {!scheduled && onCreateEnquiry && (
                    <div className="grid grid-cols-2 gap-1 bg-wash p-1 rounded-card border border-line">
                      <button
                        type="button"
                        onClick={() => {
                          if(!isAuthenticated)return onRequireAuth();
                          setOfferingActionMode('book');
                          setBookError(null);
                        }}
                        className={`py-1.5 rounded-ctl font-semibold cursor-pointer transition-colors ${
                          offeringActionMode === 'book'
                            ? 'bg-brand text-white shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {t('Забронировать', 'Book Now')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOfferingActionMode('ask');
                          setBookError(null);
                        }}
                        className={`py-1.5 rounded-ctl font-semibold cursor-pointer transition-colors ${
                          offeringActionMode === 'ask'
                            ? 'bg-brand text-white shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {t('Запрос без оплаты', 'Request without payment')}
                      </button>
                    </div>
                  )}

                  {bookError && (
                    <div className="p-2.5 rounded-card bg-danger-50 border border-danger/25 text-danger flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{bookError}</span>
                    </div>
                  )}

                  {scheduled || offeringActionMode === 'ask' ? (
                    <form onSubmit={handleAskExperienceQuestion} className="space-y-3">
                      <fieldset disabled={submittingBook} className="min-w-0 space-y-3">
                      <div>
                        <label className="text-muted font-medium block mb-1">
                          {t('Желаемая дата', 'Preferred date')}
                        </label>
                        <BookingDate
                          type="date" min={today}
                          value={scheduledDate}
                          onChange={(e) => {pickTicket('');setTripTime('');setScheduledDate(e.target.value)}}
                          className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono [color-scheme:light] focus:border-brand"
                        />
                      </div>
                      {scheduled&&<>
                        <p>{t('Организатор подтвердит время и цену. Заявка не резервирует места.','The operator will confirm the time and price. Requests do not reserve seats.')} · {destinationZone(destinationId)}</p>
                        <label>{t('Время начала','Start time')}
                          <select required className="block w-full min-h-11 border rounded-ctl" value={times.includes(tripTime)?tripTime:''} onChange={e=>{pickTicket('');setTripTime(e.target.value)}}>
                            <option value="">{times.length?t('Выберите время','Choose a time'):t('Нет сеансов. Измените дату','No times. Change date')}</option>
                            {times.map(time=><option key={time}>{time}</option>)}
                          </select>
                        </label>
                        {needsClass&&<label>{t('Категория билета','Ticket class')}
                          <select required value={ticket?ticketKey:''} onChange={e=>pickTicket(e.target.value)} className="block w-full min-h-11 border rounded-ctl">
                            <option value="">{!tripTime?t('Сначала выберите время','Select time first'):ticketOptions.length?t('Выберите категорию','Select class'):t('Нет билетов','No tickets')}</option>
                            {ticketOptions.map(c=><option key={c.name} value={JSON.stringify(c)} disabled={quantity>c.limit||!c.limit}>{c.name} · {formatPrice(c.usd)} · {c.limit?t('до ','up to ')+c.limit:t('Распродано','Sold out')}</option>)}
                          </select>
                          {ticket&&<strong>{quantity} × {ticket.usd} USD = {ticket.total} USD · {formatPrice(ticket.total)}</strong>}
                        </label>}
                      </>}
                      {tourRequest&&<>
                        {!scheduled&&<p>{t('Без предоплаты. Организатор подтвердит наличие мест и цену.','No advance payment. The operator will confirm availability and price.')}</p>}
                        <label>{t('Число гостей','Party size')}<input required className="block w-full min-h-11 border rounded-ctl px-3" type="number" min="1" max={Math.min(100,bookingOffering.capacity)} value={requestGuests||''} onChange={e=>{
                          const n=Number(e.target.value)
                          if(scheduled||bookingOffering.pricingUnit==='per_person')setQuantity(n)
                          else setTripGuests(n)
                          if(kids>=n){setKids(0);setChildAges('')}
                        }}/></label>
                        {(preferredGuide||!!trip?.languages.length)&&<label className="block">{t('Язык гида','Guide language')}
                          <select className="block w-full min-h-11 border rounded-ctl px-3" value={preferredGuide} onChange={e=>setPreferredGuide(e.target.value)}>
                            <option value="">{t('Без предпочтений','No preference')}</option>
                            {!guideAvailable&&<option value={preferredGuide} disabled>{t('Язык недоступен. Выберите другой','Unavailable. Select another language')}</option>}
                            {trip?.languages.map(language=><option key={language}>{language}</option>)}
                          </select>
                        </label>}
                        {showPickup&&<label className="block">{t('Отель или точка встречи для трансфера','Transfer hotel or meeting point')}
                          <input className="block w-full min-h-11 border rounded-ctl px-3" value={pickupAddress} maxLength={160} onChange={e=>setPickupAddress(e.target.value)}/>
                        </label>}
                        {!needsClass&&<>
                          <label className="block">{t('Из них детей','Children included in party')}
                            <input type="number" inputMode="numeric" className="block w-full min-h-11 border rounded-ctl px-3" min={0}
                              max={Math.max(0,requestGuests-1)} value={kids||''} placeholder="0"
                              onChange={e=>{setKids(Number(e.target.value));setChildAges('')}}/>
                          </label>
                          {kids>0&&<label className="block">{t('Возраст каждого ребёнка через запятую (необязательно)','Child ages separated by commas (optional)')}
                            <input className="block w-full min-h-11 border rounded-ctl px-3" maxLength={396} placeholder="5, 8"
                              value={childAges} onChange={e=>setChildAges(e.target.value)}/>
                          </label>}
                          <p role="status" className="text-sm font-medium">{familyRequest?
                            <>{t('Взрослые','Adults')} · {familyRequest.adults} · {t('Дети','Children')} · {kids}
                              <span className="block">{estimate?t('Ориентир за группу','Estimated group total')+' · '+formatPrice(estimate.usd):t('Итоговую цену уточним у организатора.','The operator will confirm the final price.')}</span></>:
                            t('Нужен минимум один взрослый. Проверьте число детей и указанные возрасты.','Include at least one adult. Check child count and ages.')}</p>
                        </>}
                      </>}
                      <div>
                        <label className="text-muted font-medium block mb-1">
                          {tourRequest?t('Пожелания','Special requests'):t('Ваш вопрос *', 'Your question *')}
                        </label>
                        <textarea
                          rows={3}
                          required={!tourRequest} maxLength={1500}
                          value={questionText}
                          onChange={(e) => setQuestionText(e.target.value)}
                          placeholder={t(
                            'Уточните маршрут, условия трансфера, детское меню или время встречи',
                            'Ask about route options, transfers, menu, or custom timing...'
                          )}
                          className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink placeholder:text-subtle focus:border-brand"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submittingBook}
                        className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-60 transition-colors"
                      >
                        {submittingBook
                          ? t('Отправляем…', 'Sending...')
                          : needsClass?t('Запросить билеты','Request tickets'):scheduled?t('Запросить выезд','Request departure'):tourRequest?t('Запросить наличие и цену','Request availability and price'):t('Отправить вопрос консьержу', 'Send Question to Concierge')}
                      </button>
                      </fieldset>
                    </form>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-muted font-medium block mb-1 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-brand" /> {t('Дата', 'Date')}
                          </label>
                          <BookingDate
                            type="date" min={today}
                            value={scheduledDate}
                            onChange={(e) => setScheduledDate(e.target.value)}
                            className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono [color-scheme:light] focus:border-brand"
                          />
                        </div>
                        <div>
                          <label className="text-muted font-medium block mb-1">
                            {family?.childUsd!==undefined?t('Всего участников, включая детей','Guests including children'):t('Количество', 'Units')} ({PRICING_LABELS[bookingOffering.pricingUnit]})
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={limit} readOnly={wholeBoat}
                            value={quantity}
                            onChange={(e) => {const q=Math.max(1,Number(e.target.value)||1);setQuantity(q);setKids(Math.min(kids,Math.floor(q)-1))}}
                            className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono focus:border-brand"
                          />
                        </div>
                      </div>
                      {!!tripGuests&&bookingOffering.pricingUnit==='per_trip'&&<p>{t('Гостей','Guests')} · {tripGuests}</p>}
                      {family?.childUsd!==undefined&&<label className="block">{t('Из них детей до ','Children up to ')}{family.maxAge}{t(' лет включительно',' years inclusive')} · {formatPrice(family.childUsd)}
                        <select disabled={submittingBook} value={kids} className="block w-full min-h-11 rounded-ctl border" onChange={e=>setKids(Number(e.target.value))}>
                         {Array.from({length:Math.min(60,Math.floor(quantity))},(_,i)=><option key={i}>{i}</option>)}
                        </select>
                        <span>{t('Взрослые','Adults')} · {quantity-kids} × {formatPrice(bookingOffering.priceAmount)} + {kids} × {formatPrice(family.childUsd)}</span>
                       </label>}
                      {personalStays.length > 0 && (
                        <div>
                          <label className="text-muted font-medium block mb-1">
                            {t('Выберите бронирование жилья, если услуга с ним связана', 'Link to your stay booking (optional)')}
                          </label>
                          <select
                            value={activeLink||''}
                            onChange={(e) => setSelectedBookingId(e.target.value)}
                            className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                          >
                            <option value="">{t('Без бронирования жилья', 'Standalone booking')}</option>
                            {personalStays.map((bk) => (
                              <option key={bk.id} value={bk.id}>
                                {bk.stayTitle} ({bk.checkInDate})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="text-muted font-medium block mb-1">
                          {t('Откуда вас забрать', 'Pickup hotel, villa or address')}
                        </label>
                        <AddressPresets destinationId={destinationId} onChoose={(address,point)=>{setPickupAddress(address);setDeliveryPoint(point)}}/>
                        <GooglePlacesSearchInput
                          destinationId={destinationId}
                          value={pickupAddress}
                          onChange={(text)=>{setPickupAddress(text);setDeliveryPoint(undefined)}}
                          onSelectPlace={(place) => setPickupAddress(place.formattedAddress || place.name)}
                          onCoordinatesChange={setDeliveryPoint}
                          placeholder={t('Начните вводить адрес или название отеля', 'Start typing an address or hotel')}
                          inputClassName="w-full px-3 py-2 pl-9 bg-mist border border-ink/[0.14] rounded-card text-ink placeholder:text-subtle focus:border-brand outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-muted font-medium block mb-1">
                          {t('Пожелания', 'Preferences')}
                        </label>
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder={t(
                            'Питание, детские кресла, время',
                            'Dietary needs, child seats, timing...'
                          )}
                          className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink placeholder:text-subtle focus:border-brand"
                        />
                      </div>
                       {seatsRemaining!==null&&<p role="status">{seatsRemaining===-1?t('Проверяем места…','Checking seats…'):seatsRemaining<0?t('Наличие не подтверждено. Повторим проверку через 30 секунд.','Availability unconfirmed. Retrying in 30 seconds.'):t('Свободных мест на дату','Seats left on this date')+' · '+seatsRemaining}</p>}
                      {invalidOffer&&!insufficient&&<p role="status">{bookingHint}</p>}
                      <DeliveryPointPicker value={deliveryPoint} onChange={setDeliveryPoint} destinationId={destinationId}/>
                  <RentalCheckout
                        source={mobility ? 'mobility' : undefined} item={bookingOffering}
                        buyerId={profile?.userId} signedIn={isAuthenticated} onSignIn={onRequireAuth}
                        busy={submittingBook} date={scheduledDate} quantity={quantity} notes={fullNotes} deliveryPoint={deliveryPoint}
                        durationUnit={bookingOffering.pricingUnit === 'monthly' ? 'months' : 'days'}
                        amountUsd={Math.round(bookingGross)}
                        invalid={invalidOffer}
                      >
                      {!mobility && !kids && <AddToTrip pillar="experiences" close={()=>setBookingOffering(null)} disabled={invalidOffer||submittingBook} payload={{kind:"offering",offering:bookingOffering,bookingDate:scheduledDate,participants:quantity,notes:fullNotes,linkedBookingId:activeLink,deliveryPoint}}/>}
                      <CheckoutSettlementPanel
                        tone="light"
                        grossAmountUsd={bookingGross}
                        paymentMethod={paymentMethod}
                        onChangePaymentMethod={setPaymentMethod}
                        promoCode={promoCode}
                        onPromoChange={(code) => setPromoCode(code)}
                        promotions={promotions}
                      />
                      <CurrencyConverterWidget
                        compact
                        showRateHint
                        usdReferenceAmount={bookingGross}
                      />
                      <div className="flex items-center justify-between pt-2 border-t border-line">
                        <span className="font-mono font-bold text-base text-brand tabular-nums">
                          {formatPrice(bookingGross)} {currency}
                        </span>
                        <button
                          type="button"
                          disabled={submittingBook||invalidOffer}
                          onClick={() => void handleConfirmOfferingBooking()}
                          className="px-4 py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer transition-colors disabled:opacity-60"
                        >
                          {submittingBook
                            ? t('Проверяем оплату…', 'Processing Checkout...')
                            : paymentMethod === 'manager_invoice'
                              ? t('Забронировать по счёту', 'Reserve & Issue Invoice')
                              : t('Оплатить и забронировать', 'Pay & Book')}
                        </button>
                      </div>
                      </RentalCheckout>
                    </>
                  )}
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Charter Escrow Booking Modal */}
      <AnimatePresence>
        {bookingCharter && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              role="dialog" aria-label={bookingCharter.title}
              className="bg-white text-ink border border-line rounded-card max-w-md w-full order-sheet max-h-[90dvh] overflow-y-auto overscroll-contain p-6 space-y-4 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h3 className="text-card text-ink">
                  {bookingCharter.title}
                </h3>
                <button
                  type="button"
                  aria-label={t('Закрыть чартер','Close charter')}
                  disabled={submittingCharter}
                  onClick={() => setBookingCharter(null)}
                  className="text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {charterSuccess ? (
                <div className="py-5 text-center space-y-3">
                  <CheckCircle className="w-8 h-8 text-confirmed mx-auto" />
                  <p className="text-sm font-semibold text-ink">
                    {t('Заявка на аренду яхты отправлена', 'Charter request sent')}
                  </p>
                  <RequestReceipt trips={!receiptId&&isAuthenticated} id={receiptId} title={bookingCharter.title} detail={[scheduledDate,departure,chosenRoute,t('Гостей','Guests')+' '+party,boatQuote&&boatQuote.amount+' '+boatQuote.currency].filter(Boolean).join(' · ')}/>
                  <div className="flex flex-col gap-2 pt-1">
                    <a
                      href={buildAdminWhatsAppUrl(
                        [receiptId,bookingCharter.title,scheduledDate,t('Дней','Days')+' '+charterDays,t('Гостей','Guests')+' '+party].filter(Boolean).join(' · ')
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-white border border-line hover:bg-mist text-brand font-semibold rounded-ctl inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setBookingCharter(null);
                        setReceiptId('');setCharterSuccess(false);
                      }}
                      className="w-full py-1.5 text-muted hover:text-ink cursor-pointer font-medium"
                    >
                      {t('Готово', 'Done')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {charterError && (
                    <div className="p-2.5 rounded-card bg-danger-50 border border-danger/25 text-danger flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{charterError}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-[minmax(0,1fr)_5rem] sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="charter-start" className="text-muted font-medium block mb-1">
                        {t('Дата начала', 'Start Date')}
                      </label>
                      <BookingDate
                        id="charter-start" type="date" min={today}
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono [color-scheme:light] focus:border-brand"
                      />
                    </div>
                    <div>
                      <label htmlFor="charter-days" className="text-muted font-medium block mb-1">{t('Дней', 'Days')}</label>
                      <input
                        id="charter-days" type="number"
                        min={1}
                        max={60}
                        value={charterDays}
                        onChange={(e) =>
                          setCharterDays(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink font-mono focus:border-brand"
                      />
                    </div>
                  </div>
                  <fieldset disabled={submittingCharter} className="space-y-3 min-w-0">
                    <label className="block">{t('Гостей на борту','Guests aboard')}
                      <input type="number" min={1} max={partyLimit} value={party || ''}
                        onChange={e=>setParty(Number(e.target.value))}
                        className="block w-full rounded-ctl border p-3" />
                    </label>
                    {!partyValid && <p role="alert">{t(`Допустимо от 1 до ${partyLimit} гостей.`,`Enter 1 to ${partyLimit} guests.`)}</p>}
                    <label className="block">{t('Желаемое время выхода','Preferred departure')} ({destinationZone(destinationId)})
                      <input type="time" value={departure} aria-invalid={!!scheduledDate&&!currentDeparture()} onChange={e=>setDeparture(e.target.value)}
                        className="block w-full rounded-ctl border p-3" />
                    </label>
                    {scheduledDate&&!currentDeparture()&&<p role="alert">{t('Выберите дату и время в будущем.','Choose a future date and time.')}</p>}
                    <BoatDetail boat={bookingCharter} terms={boatTerms[bookingCharter.id]} admin={false}/>
                    {(chosenRoute||!!boatTerms[bookingCharter.id]?.routes.length)&&<label>{t('Маршрут','Route')}
                      <select className="w-full p-2 border rounded-ctl" value={chosenRoute} onChange={e=>pickRoute(e.target.value)}>
                       <option value="">{t('Согласовать отдельно','Discuss separately')}</option>
                       {boatTerms[bookingCharter.id]?.routes.map((x:string)=><option key={x}>{x}</option>)}
                      </select></label>}
                    {(!!boatTerms[bookingCharter.id]?.extras?.length||extras.length>0)&&<fieldset>
                      <legend>{t('Дополнительные услуги по запросу','Optional extras on request')}</legend>
                      {boatTerms[bookingCharter.id]?.extras?.map(x=><label key={x} className="flex items-center gap-2 min-h-11 break-all">
                        <input type="checkbox" checked={extras.includes(x)} onChange={e=>setExtras(e.target.checked?[...extras,x]:extras.filter(v=>v!==x))}/>{x}
                      </label>)}
                      {extras.length>0&&<button type="button" className="underline min-h-11" onClick={()=>setExtras([])}>{t('Убрать допуслуги','Clear extras')}</button>}
                    </fieldset>}
                    <label className="block">{t('Пожелания по маршруту','Route preferences')}
                      <textarea maxLength={600} rows={2} value={routeRequest} onChange={e=>setRouteRequest(e.target.value)}
                        className="block w-full rounded-ctl border p-3" />
                    </label>
                    <p>{t('Цена указана за всю яхту. Согласуйте время выхода и маршрут с экипажем.','Price for the entire yacht. The crew will confirm the time and route.')}</p>
                  </fieldset>
                  {invalidCharterRequest&&partyValid&&<p role="status">{bookingHint}</p>}
                  <DeliveryPointPicker value={deliveryPoint} onChange={setDeliveryPoint} destinationId={destinationId}/>
                   {routeMode==='base'&&onCreateEnquiry&&<div className="space-y-2 p-3 rounded-card bg-mist">
                    <p>{boatQuote?t('Ориентир за судно','Vessel estimate')+' · '+boatQuote.amount+' USD':t('Стоимость за весь срок уточним у оператора.','The operator will quote the full period.')}</p>
                    <button type="button" className="rounded-ctl bg-brand text-white min-h-11 px-4" disabled={invalidCharterRequest||submittingCharter} onClick={()=>void handleConfirmCharterBooking(true)}>{t('Запросить яхту без оплаты','Request charter without payment')}</button>
                  </div>}
                  {routeMode==='request'&&<div className="space-y-3 p-3 rounded-card bg-mist">
                    {routeTotal>0&&<strong>{routeDaily} ฿ × {charterDays} = {routeTotal} ฿</strong>}
                    {extras.length>0?<p role="status">{t('Стоимость дополнительных услуг и итоговую цену подтвердит специалист.','The manager will confirm extra charges and the final price.')}</p>:routeTotal>0?<p role="status">{t('Запросите подтверждение тарифа в батах и свободной даты. Оплата сейчас не требуется.','Request confirmation of the baht fare and available date. No payment is required now.')}</p>:<p role="status">{t('Цена маршрута по запросу. Дождитесь подтверждения стоимости и даты.','Route price on request. Wait for price and date confirmation.')}</p>}
                    <button type="button" className="rounded-ctl bg-brand text-white min-h-11 px-4" disabled={invalidCharterRequest||submittingCharter||!onCreateEnquiry} onClick={()=>void handleConfirmCharterBooking(true)}>{extras.length?t('Запросить общую стоимость','Request total quote'):t('Запросить стоимость маршрута','Request route price')}</button>
                  </div>}
                  {routeMode==='priced'&&<div className="space-y-3 p-3 rounded-card bg-mist">
                    <strong>{routeDaily} ฿ × {charterDays} = {routeTotal} ฿</strong>
                    <p>{t('Расчёт в долларах США. Можно сначала запросить подтверждение без оплаты.','Platform payments are in USD. You can request confirmation first without paying.')}</p>
                    <button type="button" className="rounded-ctl bg-brand text-white min-h-11 px-4" disabled={invalidCharterRequest||submittingCharter||!onCreateEnquiry} onClick={()=>void handleConfirmCharterBooking(true)}>{t('Запросить маршрут','Request route')}</button>
                  </div>}
                  {!!yachtGross&&(routeMode==='base'||routeMode==='priced')&&<RentalCheckout platformRoute={!!routeTotal}
                    draftAction={!routeTotal&&<AddToTrip pillar="experiences" close={()=>setBookingCharter(null)} disabled={invalidYacht||submittingCharter||bookingLoading===bookingCharter.id||findDateRangeOverlap({bookings:userBookings,targetId:bookingCharter.id,startDate:scheduledDate,daysOrNights:charterDays}).hasConflict} payload={{kind:"charter",guestsCount:party,charter:bookingCharter,bookingDate:scheduledDate,durationDays:charterDays,notes:charterNotes,relatedBookingId:activeLink,deliveryPoint}}/>}
                    source="charters" item={bookingCharter}
                    buyerId={profile?.userId} signedIn={isAuthenticated} onSignIn={onRequireAuth}
                    busy={submittingCharter || bookingLoading === bookingCharter.id}
                    date={scheduledDate} quantity={charterDays} guestsCount={party} notes={charterNotes} deliveryPoint={deliveryPoint}
                    amountUsd={yachtGross}
                    invalid={invalidYacht || (!!scheduledDate && charterDays > 0 && findDateRangeOverlap({
                      bookings: userBookings, targetId: bookingCharter.id, startDate: scheduledDate, daysOrNights: charterDays
                    }).hasConflict)}
                  >
                  <CheckoutSettlementPanel
                    tone="light"
                    grossAmountUsd={
                      yachtGross
                    }
                    paymentMethod={paymentMethod}
                    onChangePaymentMethod={setPaymentMethod}
                    promoCode={promoCode}
                    onPromoChange={(code) => setPromoCode(code)}
                    promotions={promotions}
                  />
                  <CurrencyConverterWidget
                    compact
                    showRateHint
                    usdReferenceAmount={
                      yachtGross
                    }
                  />
                  <div className="flex items-center justify-between pt-2 border-t border-line">
                    <span className="font-mono font-bold text-base text-brand tabular-nums">
                      {formatPrice(
                        yachtGross
                      )}{' '}
                      {currency}
                    </span>
                    <button
                      type="button"
                      disabled={invalidYacht || submittingCharter || bookingLoading === bookingCharter.id}
                      onClick={() => void handleConfirmCharterBooking()}
                      className="px-4 py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer transition-colors disabled:opacity-60"
                    >
                      {submittingCharter || bookingLoading === bookingCharter.id
                        ? t('Проверяем оплату…', 'Processing Checkout...')
                        : paymentMethod === 'manager_invoice'
                          ? t('Оформить аренду яхты по счёту', 'Reserve Charter Invoice')
                          : t('Оплатить и забронировать', 'Pay & Reserve')}
                    </button>
                  </div>
                  </RentalCheckout>}
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Schema-Driven Publish Experience / Custom Vertical Offering Modal */}
      <AnimatePresence>
        {showPublishModal && (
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
              role="dialog" aria-label={t('Добавить программу или яхту', 'Publish listing')} className="overscroll-contain [&_input]:min-h-11 [&_select]:min-h-11 [&_button]:min-h-11 [&_input]:text-base [&_textarea]:text-base [&_select]:text-base bg-white text-ink border border-line rounded-card max-w-lg w-full order-sheet max-h-[90dvh] overflow-y-auto my-6 shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-line bg-mist flex items-center justify-between">
                <span className="font-display font-semibold text-sm text-ink inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-ochre" />
                  <span>{t('Добавить программу или яхту', 'Add Experience or Vertical Offering')}</span>
                </span>
                <button
                  type="button"
                  disabled={publishing} onClick={() => setShowPublishModal(false)}
                  aria-label={t('Закрыть форму', 'Close form')} className="grid place-items-center w-11 shrink-0 text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {publishMsg ? (
                <div className="p-8 text-center space-y-2">
                  <CheckCircle className="w-8 h-8 text-confirmed mx-auto" />
                  <p className="text-sm font-semibold text-ink">{publishMsg}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmitNewOffering} className="p-6 space-y-4 text-xs">
                  {publishError && (
                    <div className="p-2.5 rounded-card bg-danger-50 border border-danger/25 text-danger flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span role="alert">{publishError}</span>
                    </div>
                  )}
                  <div
                    className={`p-3 rounded-card border text-xs font-medium ${
                      isAdmin
                        ? 'bg-confirmed-50 border-confirmed/25 text-confirmed'
                        : 'bg-ochre-50 border-gold/35 text-ochre'
                    }`}
                  >
                    {isAdmin
                      ? t(
                          'Вы вошли как администратор. После публикации клиенты увидят предложение в каталоге.',
                          'Admin Mode: this offering publishes live to the public catalog immediately.'
                        )
                      : t(
                          'Администратор проверит карточку. После одобрения она появится в каталоге.',
                          'Partner Submission: reviewed by Admin before appearing in the public catalog.'
                        )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      {modalVertical?.id==='restaurants'&&<p>{t('Укажите средний чек на человека и максимальное число гостей за столом. Добавьте в описание адрес, часы работы и меню.','Enter average spend and party limit. Include address, hours and menu in the description.')}</p>}
                      <label className="text-muted font-medium block mb-1">
                        {t('Раздел каталога', 'Catalog Vertical')}
                      </label>
                      <select
                        required value={modalVertical?.id ?? ''}
                        onChange={(e) => {
                          setNewOff({
                            ...newOff,
                            verticalId: e.target.value,
                            pricingUnit:e.target.value==='restaurants'?'per_person':'',
                            subcategory: '',
                            customAttributes: {},
                          });
                        }}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                      >
                        <option value="" disabled>{experienceVerticals.length ? t('Выберите', 'Choose') : t('Нет направлений', 'No categories')}</option>
                        {experienceVerticals.map((v) => (
                          <option key={v.id} value={v.id} className="bg-white text-ink">
                            {getVerticalTitle(v)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-muted font-medium block mb-1">
                        {t('Подкатегория', 'Subcategory')}
                      </label>
                      <select
                        required value={experienceCategories(modalVertical).includes(newOff.subcategory) ? newOff.subcategory : ''}
                        onChange={(e) => setNewOff({ ...newOff, subcategory: e.target.value })}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                      >
                        <option value="" disabled>{t('Выберите', 'Choose')}</option>
                        {experienceCategories(modalVertical).map((sub) => (
                          <option key={sub} value={sub} className="bg-white text-ink">
                            {getSubcategoryLabel(sub)}
                          </option>
                        ))}
                      </select>{newOff.verticalId!=='restaurants'&&<OfferType value={newOff.offerType} onChange={offerType=>setNewOff({...newOff,offerType})}/>}
                    </div>
                  </div>

                  <div>
                    <label className="text-muted font-medium block mb-1">
                      {t('Название предложения *', 'Title *')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={t(
                        'Например, прогулка на катамаране к Коралловому острову на закате',
                        'e.g. 60ft Catamaran Sunset Charter to Coral Island'
                      )}
                      minLength={2} maxLength={160} value={newOff.title}
                      onChange={(e) => setNewOff({ ...newOff, title: e.target.value })}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink placeholder:text-subtle focus:border-brand"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-muted font-medium block mb-1">
                        {t('Район или яхтенный порт', 'Area / Marina')}
                      </label>
                      <GooglePlacesSearchInput
                        destinationId={destinationId}
                        curatedAreas={destinationAreas}
                        required
                        ariaLabel={t('Район / марина', 'Area / Marina')} value={newOff.area}
                        onChange={(v) => setNewOff({ ...newOff, area: v })}
                        onSelectPlace={(place) => setNewOff({ ...newOff, area: place.area || place.name })}
                        inputClassName="w-full px-3 py-2 pl-9 bg-mist border border-ink/[0.14] rounded-card text-ink focus:border-brand outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-muted font-medium block mb-1">
                        {t('Цена в долларах США', 'Price ($ USD)')}
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        max={1000000} step={1} value={newOff.priceAmount}
                        onChange={(e) =>
                          setNewOff({ ...newOff, priceAmount: e.target.value === '' ? '' : Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl font-mono text-ink focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="text-muted font-medium block mb-1">
                        {t('Единица тарифа', 'Unit')}
                      </label>
                      <select
                        aria-label={t('Единица тарифа', 'Unit')} disabled={newOff.verticalId==='restaurants'} required value={newOff.pricingUnit}
                        onChange={(e) =>
                          setNewOff({
                            ...newOff,
                            pricingUnit: e.target.value as OfferingPricingUnit,
                          })
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                      >
                        <option value="" disabled>{t('Выберите', 'Choose')}</option>
                        <option value="per_trip" className="bg-white text-ink">
                          {t('За весь рейс или группу', 'Per Trip / Group')}
                        </option>
                        <option value="per_person" className="bg-white text-ink">
                          {t('За одного гостя', 'Per Guest')}
                        </option>
                        <option value="per_day" className="bg-white text-ink">
                          {t('За день', 'Per Day')}
                        </option>
                        <option value="per_visit" className="bg-white text-ink">
                          {t('За визит', 'Per Visit')}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label>{t('Длительность', 'Duration')}
                      <input type="text" required maxLength={60} value={newOff.durationLabel}
                        onChange={e => setNewOff({ ...newOff, durationLabel: e.target.value })}
                        className="block mt-1 w-full rounded-ctl border bg-mist p-2" />
                    </label>
                    <label>{t('Максимальное число гостей', 'Max guests')}
                      <input type="number" required min={1} max={500} step={1} value={newOff.capacity}
                        onChange={e => setNewOff({ ...newOff, capacity: e.target.value === '' ? '' : Number(e.target.value) })}
                        className="block mt-1 w-full rounded-ctl border bg-mist p-2" />
                    </label>
                  </div>

                  {/* Dynamic Attribute Fields from Selected Vertical Schema */}
                  {modalVertical && modalVertical.attributeSchema.length > 0 && (
                    <div className="border-t border-line pt-3 space-y-2.5">
                      <span className="text-brand font-semibold block">
                        {t('Дополнительные сведения', 'Vertical-Specific Parameters')}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {modalVertical.attributeSchema.map((field) => (
                          <div key={field.key}>
                            {field.type === 'boolean' ? (
                              <label className="inline-flex items-center gap-2 pt-4 text-ink cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(newOff.customAttributes[field.key])}
                                  onChange={(e) =>
                                    setNewOff({
                                      ...newOff,
                                      customAttributes: {
                                        ...newOff.customAttributes,
                                        [field.key]: e.target.checked,
                                      },
                                    })
                                  }
                                  className="accent-brand"
                                />
                                <span>{field.label}</span>
                              </label>
                            ) : (
                              <>
                                <label className="text-muted font-medium block mb-1">{field.label}</label>
                                <input
                                  type={field.type === 'number' ? 'number' : 'text'}
                                  placeholder={field.placeholder || ''}
                                  value={String(newOff.customAttributes[field.key] ?? '')}
                                  onChange={(e) =>
                                    setNewOff({
                                      ...newOff,
                                      customAttributes: {
                                        ...newOff.customAttributes,
                                        [field.key]:
                                          field.type === 'number'
                                            ? Number(e.target.value)
                                            : e.target.value,
                                      },
                                    })
                                  }
                                  className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink focus:border-brand"
                                />
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-muted font-medium block mb-1">
                      {t('Описание предложения *', 'Description *')}
                    </label>
                    <textarea
                      required
                      rows={2}
                      maxLength={2000} value={newOff.description}
                      onChange={(e) => setNewOff({ ...newOff, description: e.target.value })}
                      placeholder={t(
                        'Укажите маршрут, что входит в стоимость, есть ли трансфер и на каких языках говорит команда',
                        'Itinerary highlights, included transfers, crew languages...'
                      )}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-ctl text-ink placeholder:text-subtle focus:border-brand"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-1">
                    <button
                      type="button"
                      disabled={publishing} onClick={() => setShowPublishModal(false)}
                      className="px-4 py-2 border border-ink/[0.14] hover:border-brand rounded-ctl text-ink cursor-pointer font-medium transition-colors"
                    >
                      {t('Отмена', 'Cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={publishing || !experienceVerticals.length}
                      className="px-5 py-2 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl cursor-pointer transition-colors"
                    >
                      {publishing
                        ? t('Сохраняем…', 'Saving...')
                        : isAdmin
                          ? t('Опубликовать', 'Publish Offering')
                          : t('Отправить на проверку', 'Submit for Review')}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
