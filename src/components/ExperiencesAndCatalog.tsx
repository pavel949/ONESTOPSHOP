import { fetchResourcesLockedOn, inventoryResourceId } from '../services/inventory';
import React, { useState, useMemo, useEffect } from 'react';
import { VERTICALS } from '../config/navigation';
import MarketplacePageHeader from './MarketplacePageHeader';
import { motion, AnimatePresence } from 'motion/react';
import {
  Anchor,
  Sparkles,
  Plus,
  X,
  CheckCircle,
  Calendar,
  Users,
  Shield,
  Clock,
  MessageCircle,
  Mail,
  AlertCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BookingRecord,
  CatalogVertical,
  CatalogOffering,
  CharterListing,
  OfferingPricingUnit,
  EnquiryType,
  PaymentMethodId,
  PlatformPromotion,
  ReviewRecord,
} from '../types';
import PropertyMedia from './PropertyMedia';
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
  ADMIN_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';

interface ExperiencesAndCatalogProps {
  externalSearchQuery?: { query: string; timestamp: number; date?: string } | null;
  verticals: CatalogVertical[];
  offerings: CatalogOffering[];
  charters: CharterListing[];
  userBookings?: BookingRecord[];
  preselectedBookingId?: string | null;
  reviews?: ReviewRecord[];
  promotions?: PlatformPromotion[];
  destinationId: string;
  destinationName: string;
  isAuthenticated: boolean;
  isAdmin: boolean;
  canPublish?: boolean;
  onRequireAuth: () => void;
  onBookOffering: (params: {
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
  }) => Promise<void>;
  onCreateOffering: (
    input: Omit<CatalogOffering, 'id' | 'ownerId' | 'approvalStatus' | 'image'>
  ) => Promise<void>;
  onBookCharter: (params: {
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
  }) => Promise<void>;
  onCreateEnquiry?: (params: {
    enquiryType: EnquiryType;
    subjectTitle: string;
    serviceId?: string;
    targetOwnerId?: string;
    partnerId?: string;
    relatedBookingId?: string;
    checkInDate?: string;
    message: string;
  }) => Promise<void>;
  initialVerticalId?: string;
  /** The page-level CategorySwitcher replaces the in-page vertical pills. */
  hideVerticalSwitcher?: boolean;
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
  sea_programs: 'Морские программы и яхты',
  shows_events: 'Шоу, билеты и пляжные клубы',
  food_culture: 'Шеф-повара и гастрономия',
  wellness_nature: 'Спа, гольф и природа',
};

const SUBCATEGORY_RU_TITLES: Record<string, string> = {
  All: 'Все',
  'Private Yachts': 'Частные яхты',
  'Sailing Catamarans': 'Парусные катамараны',
  'Island Excursions': 'Островные туры',
  'Diving & Snorkeling': 'Дайвинг и снорклинг',
  'Cultural Shows': 'Культурные шоу',
  'Muay Thai VIP': 'Тайский бокс VIP',
  'Beach Club Cabanas': 'Пляжные клубы',
  Waterparks: 'Аквапарки',
  'Private Villa Chef': 'Шеф-повар на виллу',
  'Culinary Tours': 'Гастротуры',
  'Cooking Classes': 'Кулинарные классы',
  'In-Villa Spa & Longevity': 'Спа и детокс на вилле',
  'Golf Tee Times': 'Гольф и ти-таймы',
  'Ethical Sanctuaries': 'Заповедники и слоны',
  'Jungle & Waterfall': 'Джунгли и водопады',
  Featured: 'Избранное',
};

function parseDurationHours(label: string): number {
  const lower = (label || '').toLowerCase();
  if (lower.includes('18 holes')) return 4.5;
  const match = lower.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 4;
  return parseFloat(match[1]);
}

function hasIncludedTransfer(off: CatalogOffering): boolean {
  if (off.customAttributes?.transferIncluded) return true;
  const text = `${off.highlights?.join(' ') || ''} ${off.description}`.toLowerCase();
  return (
    text.includes('transfer') ||
    text.includes('pickup') ||
    text.includes('alphard') ||
    text.includes('трансфер')
  );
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
  isAuthenticated,
  isAdmin,
  canPublish = false,
  onRequireAuth,
  onBookOffering,
  onCreateOffering,
  onBookCharter,
  onCreateEnquiry,
  initialVerticalId = 'all',
  hideVerticalSwitcher = false,
  bookingLoading,
  externalSearchQuery,
}: ExperiencesAndCatalogProps) {
  const { currency, formatPrice } = useCurrency();
  const { lang, t } = useLanguage();
  const PRICING_LABELS = lang === 'ru' ? PRICING_LABELS_RU : PRICING_LABELS_EN;

  const getVerticalTitle = (vert: CatalogVertical) =>
    lang === 'ru' ? vert.titleRu || VERTICAL_RU_TITLES[vert.id] || vert.title : vert.title;

  // Labels come from the navigation config first, so a new sub-category needs no second translation table.
  const getSubcategoryLabel = (sub: string) => {
    const fromNav = VERTICALS.flatMap((v) => v.children)
      .flatMap((c) => c.categories ?? [])
      .find((c) => c.value === sub);
    if (fromNav) return lang === 'ru' ? fromNav.ru : fromNav.en;
    return lang === 'ru' ? SUBCATEGORY_RU_TITLES[sub] || sub : sub;
  };


  const experienceVerticals = useMemo(
    () =>
      verticals.filter(
        (v) => v.isActive && (v.group === 'experiences' || v.group === 'mobility' || v.group === 'custom')
      ),
    [verticals]
  );

  const [selectedVerticalId, setSelectedVerticalId] = useState<string>(initialVerticalId || 'all');
  // The sub-marketplace the page is currently on (null on the Experiences hub).
  const currentSub = VERTICALS.find((v) => v.id === 'experiences')?.children.find((c) =>
    c.verticalIds?.includes(selectedVerticalId)
  );
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All');
  const [includeFleet, setIncludeFleet] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!externalSearchQuery) return;
    setSearchQuery(externalSearchQuery.query || '');
    setDateFilter(externalSearchQuery.date || '');
  }, [externalSearchQuery]);

  // "Free on this date": yachts with a night already booked that day are hidden.
  const [dateFilter, setDateFilter] = useState('');
  const [busyOnDate, setBusyOnDate] = useState<Set<string>>(new Set());
  useEffect(() => {
    let live = true;
    if (!dateFilter) {
      setBusyOnDate(new Set());
      return;
    }
    fetchResourcesLockedOn(dateFilter)
      .then((set) => live && setBusyOnDate(set))
      .catch(() => live && setBusyOnDate(new Set()));
    return () => {
      live = false;
    };
  }, [dateFilter]);
  const [capacityFilter, setCapacityFilter] = useState<'all' | '1-2' | '3-6' | '7-12' | '12+'>('all');
  const [pricingScopeFilter, setPricingScopeFilter] = useState<'all' | 'private_group' | 'per_guest'>('all');
  const [durationFilter, setDurationFilter] = useState<'all' | 'short' | 'half_day' | 'full_day'>('all');
  const [transferOnly, setTransferOnly] = useState(false);
  const [inHouseOnly, setInHouseOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'capacity_desc'>('featured');

  // Filters live in the URL (?cat=&cap=&scope=&dur=&sort=&q=&date=&transfer=&inhouse=) so a filtered view can be shared
  // and Back/Forward restores it. Switching to another sub-marketplace clears them.
  const FILTER_KEYS = ['cat', 'cap', 'scope', 'dur', 'sort', 'q', 'date', 'transfer', 'inhouse'];
  const readFiltersFromUrl = () => {
    const p = new URLSearchParams(window.location.search);
    const pick = <V extends string>(k: string, allowed: readonly V[], fallback: V): V => {
      const v = p.get(k);
      return v && (allowed as readonly string[]).includes(v) ? (v as V) : fallback;
    };
    setSelectedSubcategory(p.get('cat') || 'All');
    setCapacityFilter(pick('cap', ['all', '1-2', '3-6', '7-12', '12+'] as const, 'all'));
    setPricingScopeFilter(pick('scope', ['all', 'private_group', 'per_guest'] as const, 'all'));
    setDurationFilter(pick('dur', ['all', 'short', 'half_day', 'full_day'] as const, 'all'));
    setSortBy(pick('sort', ['featured', 'price_asc', 'price_desc', 'capacity_desc'] as const, 'featured'));
    setSearchQuery((p.get('q') || '').slice(0, 80));
    setDateFilter(/^\d{4}-\d{2}-\d{2}$/.test(p.get('date') || '') ? (p.get('date') as string) : '');
    setTransferOnly(p.get('transfer') === '1');
    setInHouseOnly(p.get('inhouse') === '1');
  };
  const firstVerticalRun = React.useRef(true);
  useEffect(() => {
    setSelectedVerticalId(initialVerticalId || 'all');
    if (firstVerticalRun.current) {
      firstVerticalRun.current = false;
      readFiltersFromUrl();
      return;
    }
    // New page: drop the previous page's filters from the state and the address bar.
    const p = new URLSearchParams(window.location.search);
    if (FILTER_KEYS.some((k) => p.has(k))) {
      FILTER_KEYS.forEach((k) => p.delete(k));
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${p.toString() ? `?${p}` : ''}`);
    }
    readFiltersFromUrl();
  }, [initialVerticalId]);

  useEffect(() => {
    const onPop = () => readFiltersFromUrl();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const set = (k: string, v: string, def: string) => (v && v !== def ? p.set(k, v) : p.delete(k));
    set('cat', selectedSubcategory, 'All');
    set('cap', capacityFilter, 'all');
    set('scope', pricingScopeFilter, 'all');
    set('dur', durationFilter, 'all');
    set('sort', sortBy, 'featured');
    set('q', searchQuery.trim(), '');
    set('date', dateFilter, '');
    set('transfer', transferOnly ? '1' : '', '');
    set('inhouse', inHouseOnly ? '1' : '', '');
    const next = `${window.location.pathname}${p.toString() ? `?${p}` : ''}`;
    if (next !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(window.history.state, '', next);
    }
  }, [selectedSubcategory, capacityFilter, pricingScopeFilter, durationFilter, sortBy, searchQuery, dateFilter, transferOnly, inHouseOnly]);


  // Offering booking modal
  const [bookingOffering, setBookingOffering] = useState<CatalogOffering | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [scheduledDate, setScheduledDate] = useState(
    new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const fullNotes = [pickupAddress.trim() && `${t('Адрес', 'Address')}: ${pickupAddress.trim()}`, notes.trim()]
    .filter(Boolean)
    .join(' · ');
  const [selectedBookingId, setSelectedBookingId] = useState<string>(preselectedBookingId || '');
  const [submittingBook, setSubmittingBook] = useState(false);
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
  const defaultVert = experienceVerticals[0]?.id || 'sea_programs';
  const [newOff, setNewOff] = useState<{
    verticalId: string;
    subcategory: string;
    title: string;
    area: string;
    pricingUnit: OfferingPricingUnit;
    priceAmount: number;
    durationLabel: string;
    capacity: number;
    description: string;
    customAttributes: Record<string, string | number | boolean>;
  }>({
    verticalId: defaultVert,
    subcategory: experienceVerticals[0]?.subcategories?.[0] || 'Island Excursions',
    title: '',
    area: 'Ao Po Grand Marina',
    pricingUnit: 'per_trip',
    priceAmount: 950,
    durationLabel: '6 Hours',
    capacity: 12,
    description: '',
    customAttributes: {},
  });

  const activeVertical = experienceVerticals.find((v) => v.id === selectedVerticalId);
  const modalVertical =
    experienceVerticals.find((v) => v.id === newOff.verticalId) || experienceVerticals[0];

  const scopedOfferings = offerings.filter(
    (o) =>
      o.destinationId === destinationId &&
      experienceVerticals.some((v) => v.id === o.verticalId)
  );

  const filteredOfferings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scopedOfferings.filter((o) => {
      if (selectedVerticalId !== 'all' && o.verticalId !== selectedVerticalId) return false;
      if (selectedSubcategory !== 'All' && o.subcategory !== selectedSubcategory) return false;
      if (inHouseOnly && !o.managedByInHouseTeam) return false;
      if (transferOnly && !hasIncludedTransfer(o)) return false;

      if (pricingScopeFilter === 'per_guest' && o.pricingUnit !== 'per_person') return false;
      if (pricingScopeFilter === 'private_group' && o.pricingUnit === 'per_person') return false;

      if (capacityFilter === '1-2' && o.capacity < 1) return false;
      if (capacityFilter === '3-6' && o.capacity < 3) return false;
      if (capacityFilter === '7-12' && o.capacity < 7) return false;
      if (capacityFilter === '12+' && o.capacity < 12) return false;

      if (durationFilter !== 'all') {
        const hrs = parseDurationHours(o.durationLabel);
        if (durationFilter === 'short' && hrs > 3) return false;
        if (durationFilter === 'half_day' && (hrs <= 3 || hrs > 5.5)) return false;
        if (durationFilter === 'full_day' && hrs <= 5.5) return false;
      }

      if (q) {
        const hay = `${o.title} ${o.description} ${o.subcategory} ${o.area} ${o.highlights?.join(' ') || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.priceAmount - b.priceAmount);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.priceAmount - a.priceAmount);
    if (sortBy === 'capacity_desc') return [...list].sort((a, b) => b.capacity - a.capacity);
    return list;
  }, [
    scopedOfferings,
    selectedVerticalId,
    selectedSubcategory,
    inHouseOnly,
    transferOnly,
    pricingScopeFilter,
    capacityFilter,
    durationFilter,
    searchQuery,
    sortBy,
  ]);

  // Keep Experiences fleet strictly marine (yachts); everyday & chauffeur cars live exclusively in Services -> Аренда авто.
  const scopedCharters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return charters.filter((c) => {
      if (c.destinationId !== destinationId || c.category !== 'yacht') return false;
      if (capacityFilter === '3-6' && c.capacity < 3) return false;
      if (capacityFilter === '7-12' && c.capacity < 7) return false;
      if (capacityFilter === '12+' && c.capacity < 12) return false;
      if (pricingScopeFilter === 'per_guest') return false;
      if (dateFilter && busyOnDate.has(inventoryResourceId(c.id))) return false;
      if (q) {
        const hay = `${c.title} ${c.area} ${c.specs} ${c.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [charters, destinationId, capacityFilter, pricingScopeFilter, searchQuery, dateFilter, busyOnDate]);

  const showChartersSection =
    includeFleet &&
    (selectedVerticalId === 'all' || selectedVerticalId === 'sea_programs');

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    capacityFilter !== 'all' ||
    pricingScopeFilter !== 'all' ||
    durationFilter !== 'all' ||
    transferOnly ||
    inHouseOnly ||
    sortBy !== 'featured' ||
    selectedSubcategory !== 'All';

  const resetAllFilters = () => {
    setSelectedSubcategory('All');
    setSearchQuery('');
    setCapacityFilter('all');
    setPricingScopeFilter('all');
    setDurationFilter('all');
    setTransferOnly(false);
    setInHouseOnly(false);
    setSortBy('featured');
    setDateFilter('');
  };

  const handleConfirmOfferingBooking = async () => {
    if (!bookingOffering) return;
    setBookError(null);
    if (!scheduledDate) {
      setBookError(t('Выберите дату.', 'Please pick a date.'));
      return;
    }
    setSubmittingBook(true);
    try {
      const vert = verticals.find((v) => v.id === bookingOffering.verticalId);
      const gross = bookingOffering.priceAmount * quantity;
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
        vertical: vert,
        quantity,
        scheduledDate,
        notes: fullNotes,
        relatedBookingId: selectedBookingId || undefined,
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        receiptNumber: payment.receiptNumber,
        ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
        ...(payment.discountUsd > 0 ? { discountAmount: payment.discountUsd } : {}),
      });
      setBookSuccess(true);
    } catch (err) {
      console.error(err);
      setBookError(
        err instanceof Error
          ? err.message
          : t('Не удалось завершить бронирование. Попробуйте ещё раз.', 'Could not complete reservation. Please try again.')
      );
    } finally {
      setSubmittingBook(false);
    }
  };

  const handleAskExperienceQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingOffering || !onCreateEnquiry) return;
    setBookError(null);
    if (!questionText.trim()) {
      setBookError(t('Введите ваш вопрос.', 'Please enter your question.'));
      return;
    }
    setSubmittingBook(true);
    try {
      await onCreateEnquiry({
        enquiryType: 'service_enquiry',
        subjectTitle: `Experience Question: ${bookingOffering.title}`,
        serviceId: bookingOffering.id,
        targetOwnerId: bookingOffering.ownerId,
        partnerId: bookingOffering.partnerId,
        relatedBookingId: selectedBookingId || undefined,
        checkInDate: scheduledDate,
        message: questionText.trim(),
      });
      setBookSuccess(true);
      setQuestionText('');
    } catch (err) {
      console.error(err);
      setBookError(t('Не удалось отправить вопрос. Повторите попытку.', 'Could not send question. Please try again.'));
    } finally {
      setSubmittingBook(false);
    }
  };

  const handleConfirmCharterBooking = async () => {
    if (!bookingCharter) return;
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
          `Эта яхта уже занята на даты: ${datesText}. Выберите другие дни.`,
          `This fleet asset is already booked on: ${datesText}. Please pick open dates.`
        )
      );
      return;
    }
    setSubmittingCharter(true);
    try {
      const gross =
        charterDays >= 7
          ? Math.round((bookingCharter.pricePerWeek / 7) * charterDays)
          : bookingCharter.pricePerDay * charterDays;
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
        charter: bookingCharter,
        durationDays: charterDays,
        startDate: scheduledDate,
        notes: fullNotes,
        relatedBookingId: selectedBookingId || undefined,
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        receiptNumber: payment.receiptNumber,
        ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
        ...(payment.discountUsd > 0 ? { discountAmount: payment.discountUsd } : {}),
      });
      setCharterSuccess(true);
    } catch (err) {
      console.error(err);
      setCharterError(
        err instanceof Error
          ? err.message
          : t('Не удалось забронировать чартер. Повторите попытку.', 'Failed to reserve fleet asset. Please retry.')
      );
    } finally {
      setSubmittingCharter(false);
    }
  };

  const handleSubmitNewOffering = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError(null);
    if (!newOff.title.trim() || !newOff.description.trim()) {
      setPublishError(t('Заполните название и описание.', 'Please fill in title and description.'));
      return;
    }
    setPublishing(true);
    try {
      await onCreateOffering({
        destinationId,
        verticalId: newOff.verticalId,
        subcategory: newOff.subcategory || 'Featured',
        title: newOff.title.trim(),
        area: newOff.area.trim() || destinationName,
        pricingUnit: newOff.pricingUnit,
        priceAmount: Number(newOff.priceAmount) || 150,
        durationLabel: newOff.durationLabel.trim() || '3 Hours',
        capacity: Number(newOff.capacity) || 6,
        highlights: ['Island support', 'Instant Booking'],
        customAttributes: newOff.customAttributes,
        managedByInHouseTeam: isAdmin,
        description: newOff.description.trim(),
      });
      setPublishMsg(
        isAdmin
          ? t('Впечатление опубликовано в каталоге.', 'Experience published live to catalog.')
          : t('Заявка отправлена на проверку администратору.', 'Submitted for Admin approval.')
      );
      setTimeout(() => {
        setShowPublishModal(false);
        setPublishMsg(null);
      }, 1700);
    } catch (err) {
      console.error(err);
      setPublishError(t('Не удалось сохранить. Попробуйте ещё раз.', 'Failed to save offering. Please try again.'));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section className="space-y-8 text-[#14171A]" aria-label={t('Подборка впечатлений и чартеров', 'Curated Experiences and Charters')}>
      <MarketplacePageHeader
        eyebrow={<>{destinationName} · {t('Впечатления и яхты', 'Experiences & Yacht Fleet')}</>}
        title={<>{currentSub ? t(currentSub.title.ru, currentSub.title.en) : t(
              'Морские программы, яхты, шоу, гастрономия и велнес',
              'Sea Programs, Yachts, Shows, Culinary & Wellness'
            )}</>}
        description={currentSub ? <>{t(currentSub.description.ru, currentSub.description.en)}</> : <>{t(
              'Катамараны и яхты, лучшие места на шоу, шеф-повар на виллу, гольф и спа. Всё организует наша команда на месте.',
              'Reserve private catamarans, flybridge yachts, Royal Box show tickets, in-villa chefs, golf, and spa rituals—coordinated directly by our local island team.'
            )}</>}
        actions={<>{canPublish && (
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                onRequireAuth();
              } else {
                setNewOff((prev) => ({
                  ...prev,
                  verticalId:
                    selectedVerticalId !== 'all'
                      ? selectedVerticalId
                      : experienceVerticals[0]?.id || 'sea_programs',
                }));
                setShowPublishModal(true);
              }
            }}
            className="px-4 py-2.5 bg-white border border-[#14171A]/[0.14] hover:border-[#0F4C4C] text-[#14171A] hover:text-[#0F4C4C] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('Добавить программу / яхту', 'Add Experience / Yacht')}</span>
          </button>
          )}</>}
      />

      {/* Dynamic Vertical Track Switcher & Rich Filter Bar */}
      <div className="space-y-3">
        <div className="bg-[#F2EFE9] border border-[#14171A]/[0.08] p-1.5 rounded-2xl flex flex-wrap items-center justify-between gap-2">
          {!hideVerticalSwitcher && (
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => {
                setSelectedVerticalId('all');
                setSelectedSubcategory('All');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                selectedVerticalId === 'all'
                  ? 'bg-[#0F4C4C] text-white font-semibold shadow-xs'
                  : 'text-[#5E666E] hover:text-[#14171A]'
              }`}
            >
              {t('Все направления', 'All Tracks')} ({scopedOfferings.length})
            </button>

            {experienceVerticals.map((vert) => (
              <button
                key={vert.id}
                type="button"
                onClick={() => {
                  setSelectedVerticalId(vert.id);
                  setSelectedSubcategory('All');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  selectedVerticalId === vert.id
                    ? 'bg-white text-[#14171A] font-semibold shadow-xs border border-[#14171A]/[0.08]'
                    : 'text-[#5E666E] hover:text-[#14171A]'
                }`}
              >
                {getVerticalTitle(vert)}
              </button>
            ))}
          </div>
          )}

          <div className="flex flex-wrap items-center gap-3 px-2">
            {(selectedVerticalId === 'all' || selectedVerticalId === 'sea_programs') && (
            <label className="inline-flex items-center gap-2 py-1.5 text-xs text-[#5E666E] cursor-pointer whitespace-nowrap font-medium">
              <input
                type="checkbox"
                checked={includeFleet}
                onChange={(e) => setIncludeFleet(e.target.checked)}
                className="accent-[#0F4C4C]"
              />
              <span>{t('Показать частные яхты', 'Show Private Yacht Fleet')}</span>
            </label>
            )}
          </div>
        </div>

        {/* Subcategories within active vertical */}
        {activeVertical && activeVertical.subcategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#5E666E] mr-1">{t('Подкатегория:', 'Subcategory:')}</span>
            {['All', ...activeVertical.subcategories].map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSubcategory(sub)}
                className={`px-3 py-1 rounded-lg border transition-colors cursor-pointer ${
                  selectedSubcategory === sub
                    ? 'border-[#0F4C4C] text-[#0F4C4C] bg-[#0F4C4C]/10 font-semibold'
                    : 'bg-white border-[#14171A]/[0.1] text-[#5E666E] hover:text-[#14171A] hover:border-[#0F4C4C]/35'
                }`}
              >
                {getSubcategoryLabel(sub)}
              </button>
            ))}
          </div>
        )}

        {/* Experience Catalog Filters & Sort Bar */}
        <div className="bg-white border border-[#14171A]/[0.08] rounded-2xl p-3.5 shadow-[0_2px_12px_rgba(20,23,26,0.03)] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            <div className="relative lg:col-span-2">
              <Search className="w-3.5 h-3.5 text-[#8A929A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(
                  'Катамаран, гольф, шеф-повар, Пхи-Пхи…',
                  'Search: catamaran, golf, chef, Phi Phi, marina...'
                )}
                className="w-full pl-8 pr-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-[#14171A] placeholder-[#8A929A] focus:outline-none focus:border-[#0F4C4C]"
              />
            </div>

            <label className="flex items-center gap-2 px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-[#14171A]">
              <span className="text-[#5E666E] whitespace-nowrap">{t('Свободно в дату', 'Free on')}</span>
              <input
                type="date"
                aria-label={t('Свободно в дату', 'Free on date')}
                value={dateFilter}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDateFilter(e.target.value)}
                className="bg-transparent font-mono outline-none min-w-0 flex-1"
              />
              {dateFilter && (
                <button type="button" onClick={() => setDateFilter('')} className="text-[#8A929A] hover:text-[#14171A] cursor-pointer" aria-label={t('Сбросить дату', 'Clear date')}>×</button>
              )}
            </label>

            <select
              aria-label={t('Размер группы', 'Group size')}
              value={capacityFilter}
              onChange={(e) => setCapacityFilter(e.target.value as typeof capacityFilter)}
              className="px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-[#14171A] focus:outline-none focus:border-[#0F4C4C] cursor-pointer"
            >
              <option value="all">{t('Любая группа', 'Any group size')}</option>
              <option value="1-2">{t('1–2 гостя (пара)', '1–2 guests')}</option>
              <option value="3-6">{t('От 3 гостей (семья)', '3+ guests')}</option>
              <option value="7-12">{t('От 7 гостей (компания)', '7+ guests')}</option>
              <option value="12+">{t('От 12 гостей (большая яхта)', '12+ guests')}</option>
            </select>

            <select
              aria-label={t('Формат оплаты', 'Pricing format')}
              value={pricingScopeFilter}
              onChange={(e) => setPricingScopeFilter(e.target.value as typeof pricingScopeFilter)}
              className="px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-[#14171A] focus:outline-none focus:border-[#0F4C4C] cursor-pointer"
            >
              <option value="all">{t('Любой формат цены', 'Any pricing format')}</option>
              <option value="private_group">{t('Весь борт / приватная группа', 'Private charter / group')}</option>
              <option value="per_guest">{t('Билет за 1 гостя', 'Per guest ticket')}</option>
            </select>

            <select
              aria-label={t('Сортировка', 'Sort by')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-[#14171A] focus:outline-none focus:border-[#0F4C4C] cursor-pointer"
            >
              <option value="featured">{t('Сначала рекомендуемые', 'Recommended')}</option>
              <option value="price_asc">{t('Сначала дешевле', 'Price: Low to High')}</option>
              <option value="price_desc">{t('Сначала дороже', 'Price: High to Low')}</option>
              <option value="capacity_desc">{t('По вместимости', 'Largest capacity')}</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#14171A]/[0.06] text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-[#5E666E] font-medium">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#0F4C4C]" />
                <span>{t('Длительность:', 'Duration:')}</span>
              </span>
              {(
                [
                  { id: 'all', ru: 'Любая', en: 'Any' },
                  { id: 'short', ru: 'До 3 ч', en: '≤ 3h' },
                  { id: 'half_day', ru: '3–5 ч', en: '3–5h' },
                  { id: 'full_day', ru: 'Весь день (6+ ч)', en: 'Full day (6h+)' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDurationFilter(d.id)}
                  className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                    durationFilter === d.id
                      ? 'border-[#0F4C4C] bg-[#0F4C4C]/10 text-[#0F4C4C] font-semibold'
                      : 'border-[#14171A]/[0.09] text-[#5E666E] hover:text-[#14171A]'
                  }`}
                >
                  {t(d.ru, d.en)}
                </button>
              ))}

              <label className="inline-flex items-center gap-1.5 text-[#5E666E] cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={transferOnly}
                  onChange={(e) => setTransferOnly(e.target.checked)}
                  className="accent-[#0F4C4C]"
                />
                <span>{t('Трансфер от виллы включён', 'Villa transfer included')}</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[#5E666E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={inHouseOnly}
                  onChange={(e) => setInHouseOnly(e.target.checked)}
                  className="accent-[#0F4C4C]"
                />
                <span>{t('С нашей командой на месте', 'Local team operated')}</span>
              </label>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-semibold text-[#0F4C4C] hover:underline cursor-pointer"
              >
                {t('Сбросить фильтры', 'Reset filters')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Active filter chips + Reset all */}
      {(() => {
        const chips: { key: string; label: string; clear: () => void }[] = [];
        if (selectedSubcategory !== 'All') chips.push({ key: 'cat', label: getSubcategoryLabel(selectedSubcategory), clear: () => setSelectedSubcategory('All') });
        if (capacityFilter !== 'all') chips.push({ key: 'cap', label: t(`Гостей: ${capacityFilter}`, `Guests: ${capacityFilter}`), clear: () => setCapacityFilter('all') });
        if (pricingScopeFilter !== 'all') chips.push({ key: 'scope', label: pricingScopeFilter === 'private_group' ? t('Приватно', 'Private') : t('За человека', 'Per guest'), clear: () => setPricingScopeFilter('all') });
        if (durationFilter !== 'all') chips.push({ key: 'dur', label: durationFilter === 'short' ? t('Короткие', 'Short') : durationFilter === 'half_day' ? t('Полдня', 'Half day') : t('Весь день', 'Full day'), clear: () => setDurationFilter('all') });
        if (dateFilter) chips.push({ key: 'date', label: dateFilter, clear: () => setDateFilter('') });
        if (searchQuery.trim()) chips.push({ key: 'q', label: `“${searchQuery.trim()}”`, clear: () => setSearchQuery('') });
        if (transferOnly) chips.push({ key: 'transfer', label: t('С трансфером', 'Transfer included'), clear: () => setTransferOnly(false) });
        if (inHouseOnly) chips.push({ key: 'inhouse', label: t('Наша команда', 'Our team'), clear: () => setInHouseOnly(false) });
        if (chips.length === 0) return null;
        return (
          <div className="flex flex-wrap items-center gap-2 text-xs" aria-label={t('Активные фильтры', 'Active filters')}>
            {chips.map((c) => (
              <button key={c.key} type="button" onClick={c.clear} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[#0F4C4C]/10 px-3 font-medium text-[#0F4C4C] hover:bg-[#0F4C4C]/15 cursor-pointer">
                {c.label}
                <span aria-hidden>×</span>
                <span className="sr-only">{t('Убрать фильтр', 'Remove filter')}</span>
              </button>
            ))}
            <button type="button" onClick={resetAllFilters} className="min-h-[32px] px-2 font-semibold text-[#5E666E] underline hover:text-[#14171A] cursor-pointer">
              {t('Сбросить всё', 'Reset all')}
            </button>
          </div>
        );
      })()}

      {/* Empty State when filters return 0 results */}
      {filteredOfferings.length === 0 && !(showChartersSection && scopedCharters.length > 0) && (
        <div className="bg-white border border-dashed border-[#14171A]/[0.15] rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#14171A]">
            {t(
              `В локации ${destinationName} по этим фильтрам ничего не нашлось. Попробуйте их ослабить.`,
              `No curated experiences matched those filters in ${destinationName}.`
            )}
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            {t('Сбросить все фильтры', 'Clear all filters')}
          </button>
        </div>
      )}

      {/* Unified Experiences Grid */}
      {filteredOfferings.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredOfferings.map((off) => {
            const vert = verticals.find((v) => v.id === off.verticalId);
            const isPerGuest = off.pricingUnit === 'per_person';
            return (
              <article
                key={off.id}
                className="bg-white border border-[#14171A]/[0.08] hover:border-[#0F4C4C]/35 rounded-2xl overflow-visible flex flex-col justify-between transition-all shadow-[0_2px_12px_rgba(20,23,26,0.03)] hover:shadow-[0_10px_28px_rgba(20,23,26,0.07)] group"
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-[#F2EFE9] overflow-hidden rounded-t-2xl">
                    <PropertyMedia
                      id={off.id}
                      title={off.title}
                      area={off.area}
                      destinationId={off.destinationId}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5E666E]">
                      <span className="text-[#A57A22] font-semibold">
                        {getSubcategoryLabel(off.subcategory)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{off.area}</span>
                      {off.managedByInHouseTeam && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#157F56] font-medium">
                            {t('С нашей командой на месте', 'On-island crew')}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-card text-[#14171A] group-hover:text-[#0F4C4C] transition-colors">
                      {pickText(lang, off.title, off.titleRu)}
                    </h3>
                    <p className="text-xs text-[#5E666E] leading-relaxed line-clamp-2">
                      {pickText(lang, off.description, off.descriptionRu)}
                    </p>
                    {off.highlights && off.highlights.length > 0 && (
                      <ul className="space-y-1 pt-0.5 text-[11px] text-[#424950]">
                        {pickList(lang, off.highlights, off.highlightsRu).slice(0, 3).map((hl) => (
                          <li key={hl} className="flex items-start gap-1.5">
                            <CheckCircle className="w-3 h-3 text-[#157F56] shrink-0 mt-0.5" />
                            <span className="line-clamp-1">{hl}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-[#5E666E] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#A57A22]" />
                        {off.durationLabel}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#A57A22]" />
                        {t('До', 'Up to')} {off.capacity}
                      </span>
                      {vert && (
                        <span className="text-[#0F4C4C] font-medium">
                          {t(`Подтверждение за ${vert.slaMinutes} мин`, `Confirm in ${vert.slaMinutes} min`)}
                        </span>
                      )}
                      {(() => {
                        const offReviews = reviews.filter((r) => r.targetId === off.id);
                        if (offReviews.length === 0) return null;
                        const avg = (
                          offReviews.reduce((acc, r) => acc + r.rating, 0) / offReviews.length
                        ).toFixed(1);
                        return (
                          <span className="font-semibold text-[#14171A] tabular-nums">
                            ★ {avg} ({offReviews.length})
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-4 bg-[#FAF8F4] border-t border-[#14171A]/[0.08] rounded-b-2xl flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-[#5E666E] block mb-0.5">
                      {isPerGuest
                        ? t('За 1 гостя · от', 'Per guest · from')
                        : t('За всю яхту или группу · от', 'Private group · from')}
                    </span>
                    <InstantPriceConverter
                      usdAmount={off.priceAmount}
                      suffix={`/ ${PRICING_LABELS[off.pricingUnit]}`}
                      compact
                      priceClassName="font-display font-bold text-base text-[#14171A] font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        onRequireAuth();
                        return;
                      }
                      setBookingOffering(off);
                      setOfferingActionMode('book');
                      setQuantity(1);
                      setNotes('');
                      setQuestionText('');
                      setBookError(null);
                      setBookSuccess(false);
                    }}
                    className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer shrink-0"
                  >
                    {t('Забронировать', 'Book Experience')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Integrated Marine Yacht Fleet (Cars live strictly in Services -> Auto Rental) */}
      {showChartersSection && scopedCharters.length > 0 && (
        <div className="space-y-4 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#14171A]/[0.08] pb-3">
            <div>
              <h2 className="text-panel text-[#14171A]">
                {t(
                  `Частные яхты: ${destinationName}`,
                  `Private Yacht Fleet in ${destinationName}`
                )}
              </h2>
              <span className="text-xs text-[#5E666E] tabular-nums">
                {t(
                  `Яхт с капитаном и экипажем: ${scopedCharters.length}`,
                  `${scopedCharters.length} crewed yachts available`
                )}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {scopedCharters.map((ch) => (
              <article
                key={ch.id}
                className="bg-white border border-[#14171A]/[0.08] hover:border-[#0F4C4C]/35 rounded-2xl overflow-visible flex flex-col justify-between transition-all shadow-[0_2px_12px_rgba(20,23,26,0.03)] hover:shadow-[0_10px_28px_rgba(20,23,26,0.07)] group"
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-[#F2EFE9] overflow-hidden rounded-t-2xl">
                    <PropertyMedia
                      id={ch.id}
                      title={ch.title}
                      area={ch.area}
                      destinationId={ch.destinationId}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-[#5E666E]">
                      <span className="text-[#A57A22] font-semibold inline-flex items-center gap-1">
                        <Anchor className="w-3.5 h-3.5" />
                        {t('Частная яхта с экипажем', 'Crewed Private Yacht')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ch.area}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {ch.capacity} {t('гост.', 'pax')}
                      </span>
                    </div>
                    <h3 className="text-card text-[#14171A] group-hover:text-[#0F4C4C] transition-colors">
                      {pickText(lang, ch.title, ch.titleRu)}
                    </h3>
                    <p className="text-xs text-[#5E666E] line-clamp-2">{pickText(lang, ch.specs, ch.specsRu)}</p>
                  </div>
                </div>
                <div className="px-5 py-4 bg-[#FAF8F4] border-t border-[#14171A]/[0.08] rounded-b-2xl flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-[#5E666E] block mb-0.5">
                      {t('Аренда яхты на день', 'Private Day Charter')}
                    </span>
                    <InstantPriceConverter
                      usdAmount={ch.pricePerDay}
                      suffix={t('/ день', '/ day')}
                      compact
                      priceClassName="font-display font-bold text-base text-[#14171A] font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        onRequireAuth();
                        return;
                      }
                      setBookingCharter(ch);
                      setCharterDays(1);
                      setCharterSuccess(false);
                    }}
                    className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer shrink-0"
                  >
                    {t('Забронировать', 'Reserve Yacht')}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Offering Escrow Booking Modal */}
      <AnimatePresence>
        {bookingOffering && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#14171A]/55 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              className="bg-white text-[#14171A] border border-[#14171A]/[0.12] rounded-2xl max-w-md w-full overflow-hidden p-6 space-y-4 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#14171A]/[0.08] pb-3">
                <h3 className="text-card text-[#14171A]">
                  {bookingOffering.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setBookingOffering(null)}
                  className="text-[#5E666E] hover:text-[#14171A] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {bookSuccess ? (
                <div className="py-5 text-center space-y-3">
                  <CheckCircle className="w-8 h-8 text-[#157F56] mx-auto" />
                  <p className="text-sm font-semibold text-[#14171A]">
                    {offeringActionMode === 'ask'
                      ? t('Вопрос отправлен', 'Question Sent')
                      : t('Бронирование подтверждено', 'Experience Confirmed')}
                  </p>
                  <p className="text-[#5E666E]">
                    {t(
                      'Заявка сохранена в личном кабинете. Если хотите обсудить детали сразу, напишите консьержу:',
                      'Saved to your dashboard. You can also connect with our concierge directly:'
                    )}
                  </p>
                  <div className="flex flex-col gap-2 pt-1">
                    <a
                      href={buildAdminWhatsAppUrl(
                        `Experience: ${bookingOffering.title} (${scheduledDate}, qty: ${quantity}). ${fullNotes}`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-[#157F56] hover:bg-[#116847] text-white font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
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
                      className="w-full py-2.5 px-3 bg-[#FAF8F4] border border-[#14171A]/[0.12] hover:border-[#0F4C4C] text-[#14171A] font-medium rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#0F4C4C]" />
                      <span>{ADMIN_CONTACT_EMAIL}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setBookingOffering(null);
                        setBookSuccess(false);
                      }}
                      className="w-full py-1.5 text-[#5E666E] hover:text-[#14171A] cursor-pointer font-medium"
                    >
                      {t('Закрыть', 'Done')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {((bookingOffering.highlights && bookingOffering.highlights.length > 0) ||
                    Object.keys(bookingOffering.customAttributes || {}).length > 0) && (
                    <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-3 space-y-2">
                      {bookingOffering.highlights && bookingOffering.highlights.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-[#14171A] block">
                            {t('Что включено в программу', "What's Included")}
                          </span>
                          <div className="grid grid-cols-1 gap-1 text-[11px] text-[#424950]">
                            {bookingOffering.highlights.map((hl) => (
                              <span key={hl} className="inline-flex items-start gap-1.5">
                                <CheckCircle className="w-3 h-3 text-[#157F56] shrink-0 mt-0.5" />
                                <span>{hl}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {Object.keys(bookingOffering.customAttributes || {}).length > 0 && (
                        <div className="pt-1.5 border-t border-[#14171A]/[0.06] flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#5E666E]">
                          {Object.entries(bookingOffering.customAttributes).map(([k, v]) => (
                            <span key={k} className="font-mono">
                              <span className="text-[#8A929A]">{k.replace(/_/g, ' ')}:</span>{' '}
                              <span className="text-[#14171A] font-medium">
                                {typeof v === 'boolean' ? (v ? t('Да', 'Yes') : t('Нет', 'No')) : String(v)}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {onCreateEnquiry && (
                    <div className="grid grid-cols-2 gap-1 bg-[#F2EFE9] p-1 rounded-xl border border-[#14171A]/[0.08]">
                      <button
                        type="button"
                        onClick={() => {
                          setOfferingActionMode('book');
                          setBookError(null);
                        }}
                        className={`py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                          offeringActionMode === 'book'
                            ? 'bg-[#0F4C4C] text-white shadow-xs'
                            : 'text-[#5E666E] hover:text-[#14171A]'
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
                        className={`py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                          offeringActionMode === 'ask'
                            ? 'bg-[#0F4C4C] text-white shadow-xs'
                            : 'text-[#5E666E] hover:text-[#14171A]'
                        }`}
                      >
                        {t('Задать вопрос', 'Ask Question')}
                      </button>
                    </div>
                  )}

                  {bookError && (
                    <div className="p-2.5 rounded-xl bg-[#FDECEC] border border-[#C53030]/25 text-[#C53030] flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{bookError}</span>
                    </div>
                  )}

                  {offeringActionMode === 'ask' ? (
                    <form onSubmit={handleAskExperienceQuestion} className="space-y-3">
                      <div>
                        <label className="text-[#5E666E] font-medium block mb-1">
                          {t('Желаемая дата', 'Preferred date')}
                        </label>
                        <input
                          type="date"
                          value={scheduledDate}
                          onChange={(e) => setScheduledDate(e.target.value)}
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono [color-scheme:light] focus:border-[#0F4C4C] outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[#5E666E] font-medium block mb-1">
                          {t('Ваш вопрос *', 'Your question *')}
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={questionText}
                          onChange={(e) => setQuestionText(e.target.value)}
                          placeholder={t(
                            'Спросите про маршрут, трансфер, детское меню или удобное время',
                            'Ask about route options, transfers, menu, or custom timing...'
                          )}
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submittingBook}
                        className="w-full py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60 transition-colors"
                      >
                        {submittingBook
                          ? t('Отправляем…', 'Sending...')
                          : t('Отправить вопрос консьержу', 'Send Question to Concierge')}
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[#5E666E] font-medium block mb-1 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-[#0F4C4C]" /> {t('Дата', 'Date')}
                          </label>
                          <input
                            type="date"
                            value={scheduledDate}
                            onChange={(e) => setScheduledDate(e.target.value)}
                            className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono [color-scheme:light] focus:border-[#0F4C4C] outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[#5E666E] font-medium block mb-1">
                            {t('Количество', 'Units')} ({PRICING_LABELS[bookingOffering.pricingUnit]})
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={40}
                            value={quantity}
                            onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                            className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono focus:border-[#0F4C4C] outline-none"
                          />
                        </div>
                      </div>
                      {userBookings.length > 0 && (
                        <div>
                          <label className="text-[#5E666E] font-medium block mb-1">
                            {t('Связать с бронью жилья (по желанию)', 'Link to your stay booking (optional)')}
                          </label>
                          <select
                            value={selectedBookingId}
                            onChange={(e) => setSelectedBookingId(e.target.value)}
                            className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] focus:border-[#0F4C4C] outline-none"
                          >
                            <option value="">{t('Без привязки к брони', 'Standalone booking')}</option>
                            {userBookings.map((bk) => (
                              <option key={bk.id} value={bk.id}>
                                {bk.stayTitle} ({bk.checkInDate})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="text-[#5E666E] font-medium block mb-1">
                          {t('Откуда забрать (отель, вилла, адрес)', 'Pickup hotel, villa or address')}
                        </label>
                        <GooglePlacesSearchInput
                          destinationId={destinationId}
                          value={pickupAddress}
                          onChange={setPickupAddress}
                          onSelectPlace={(place) => setPickupAddress(place.formattedAddress || place.name)}
                          enableGps
                          placeholder={t('Начните вводить адрес или название отеля', 'Start typing an address or hotel')}
                          inputClassName="w-full px-3 py-2 pl-9 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[#5E666E] font-medium block mb-1">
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
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
                        />
                      </div>
                      <CheckoutSettlementPanel
                        tone="light"
                        grossAmountUsd={bookingOffering.priceAmount * quantity}
                        paymentMethod={paymentMethod}
                        onChangePaymentMethod={setPaymentMethod}
                        promoCode={promoCode}
                        onPromoChange={(code) => setPromoCode(code)}
                        promotions={promotions}
                      />
                      <CurrencyConverterWidget
                        compact
                        showRateHint
                        usdReferenceAmount={bookingOffering.priceAmount * quantity}
                      />
                      <div className="flex items-center justify-between pt-2 border-t border-[#14171A]/[0.08]">
                        <span className="font-mono font-bold text-base text-[#0F4C4C] tabular-nums">
                          {formatPrice(bookingOffering.priceAmount * quantity)} {currency}
                        </span>
                        <button
                          type="button"
                          disabled={submittingBook}
                          onClick={() => void handleConfirmOfferingBooking()}
                          className="px-4 py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-xl cursor-pointer transition-colors disabled:opacity-60"
                        >
                          {submittingBook
                            ? t('Проверяем оплату…', 'Processing Checkout...')
                            : paymentMethod === 'manager_invoice'
                              ? t('Забронировать по счёту', 'Reserve & Issue Invoice')
                              : t('Оплатить и забронировать', 'Pay & Book')}
                        </button>
                      </div>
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
            className="fixed inset-0 bg-[#14171A]/55 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              className="bg-white text-[#14171A] border border-[#14171A]/[0.12] rounded-2xl max-w-md w-full overflow-hidden p-6 space-y-4 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#14171A]/[0.08] pb-3">
                <h3 className="text-card text-[#14171A]">
                  {bookingCharter.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setBookingCharter(null)}
                  className="text-[#5E666E] hover:text-[#14171A] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {charterSuccess ? (
                <div className="py-5 text-center space-y-3">
                  <CheckCircle className="w-8 h-8 text-[#157F56] mx-auto" />
                  <p className="text-sm font-semibold text-[#14171A]">
                    {t('Чартер забронирован', 'Charter Reserved')}
                  </p>
                  <div className="flex flex-col gap-2 pt-1">
                    <a
                      href={buildAdminWhatsAppUrl(
                        `Charter Reservation: ${bookingCharter.title} (${scheduledDate}, ${charterDays} day(s))`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-[#157F56] hover:bg-[#116847] text-white font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setBookingCharter(null);
                        setCharterSuccess(false);
                      }}
                      className="w-full py-1.5 text-[#5E666E] hover:text-[#14171A] cursor-pointer font-medium"
                    >
                      {t('Готово', 'Done')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {charterError && (
                    <div className="p-2.5 rounded-xl bg-[#FDECEC] border border-[#C53030]/25 text-[#C53030] flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{charterError}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[#5E666E] font-medium block mb-1">
                        {t('Дата начала', 'Start Date')}
                      </label>
                      <input
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono [color-scheme:light] focus:border-[#0F4C4C] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[#5E666E] font-medium block mb-1">{t('Дней', 'Days')}</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={charterDays}
                        onChange={(e) =>
                          setCharterDays(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono focus:border-[#0F4C4C] outline-none"
                      />
                    </div>
                  </div>
                  <CheckoutSettlementPanel
                    tone="light"
                    grossAmountUsd={
                      charterDays >= 7
                        ? Math.round((bookingCharter.pricePerWeek / 7) * charterDays)
                        : bookingCharter.pricePerDay * charterDays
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
                      charterDays >= 7
                        ? Math.round((bookingCharter.pricePerWeek / 7) * charterDays)
                        : bookingCharter.pricePerDay * charterDays
                    }
                  />
                  <div className="flex items-center justify-between pt-2 border-t border-[#14171A]/[0.08]">
                    <span className="font-mono font-bold text-base text-[#0F4C4C] tabular-nums">
                      {formatPrice(
                        charterDays >= 7
                          ? Math.round((bookingCharter.pricePerWeek / 7) * charterDays)
                          : bookingCharter.pricePerDay * charterDays
                      )}{' '}
                      {currency}
                    </span>
                    <button
                      type="button"
                      disabled={submittingCharter || bookingLoading === bookingCharter.id}
                      onClick={() => void handleConfirmCharterBooking()}
                      className="px-4 py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-xl cursor-pointer transition-colors disabled:opacity-60"
                    >
                      {submittingCharter || bookingLoading === bookingCharter.id
                        ? t('Проверяем оплату…', 'Processing Checkout...')
                        : paymentMethod === 'manager_invoice'
                          ? t('Оформить чартер по счёту', 'Reserve Charter Invoice')
                          : t('Оплатить и забронировать', 'Pay & Reserve')}
                    </button>
                  </div>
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
            className="fixed inset-0 bg-[#14171A]/55 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              className="bg-white text-[#14171A] border border-[#14171A]/[0.12] rounded-2xl max-w-lg w-full overflow-hidden my-6 shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-[#14171A]/[0.08] bg-[#FAF8F4] flex items-center justify-between">
                <span className="font-display font-semibold text-sm text-[#14171A] inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#A57A22]" />
                  <span>{t('Добавить программу или яхту', 'Add Experience or Vertical Offering')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowPublishModal(false)}
                  className="text-[#5E666E] hover:text-[#14171A] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {publishMsg ? (
                <div className="p-8 text-center space-y-2">
                  <CheckCircle className="w-8 h-8 text-[#157F56] mx-auto" />
                  <p className="text-sm font-semibold text-[#14171A]">{publishMsg}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmitNewOffering} className="p-6 space-y-4 text-xs">
                  {publishError && (
                    <div className="p-2.5 rounded-xl bg-[#FDECEC] border border-[#C53030]/25 text-[#C53030] flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{publishError}</span>
                    </div>
                  )}
                  <div
                    className={`p-3 rounded-xl border text-[11px] font-medium ${
                      isAdmin
                        ? 'bg-[#ECF7F2] border-[#157F56]/25 text-[#157F56]'
                        : 'bg-[#FDF6E9] border-[#C89B3C]/35 text-[#9A6B17]'
                    }`}
                  >
                    {isAdmin
                      ? t(
                          'Режим администратора: программа сразу появится в публичном каталоге.',
                          'Admin Mode: this offering publishes live to the public catalog immediately.'
                        )
                      : t(
                          'Заявка партнёра: после отправки администратор проверит и опубликует карточку.',
                          'Partner Submission: reviewed by Admin before appearing in the public catalog.'
                        )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[#5E666E] font-medium block mb-1">
                        {t('Направление каталога', 'Catalog Vertical')}
                      </label>
                      <select
                        value={newOff.verticalId}
                        onChange={(e) => {
                          const v = experienceVerticals.find((x) => x.id === e.target.value);
                          setNewOff({
                            ...newOff,
                            verticalId: e.target.value,
                            subcategory: v?.subcategories?.[0] || 'Featured',
                            customAttributes: {},
                          });
                        }}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] focus:border-[#0F4C4C] outline-none"
                      >
                        {experienceVerticals.map((v) => (
                          <option key={v.id} value={v.id} className="bg-white text-[#14171A]">
                            {getVerticalTitle(v)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[#5E666E] font-medium block mb-1">
                        {t('Подкатегория', 'Subcategory')}
                      </label>
                      <select
                        value={newOff.subcategory}
                        onChange={(e) => setNewOff({ ...newOff, subcategory: e.target.value })}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] focus:border-[#0F4C4C] outline-none"
                      >
                        {(modalVertical?.subcategories || ['Featured']).map((sub) => (
                          <option key={sub} value={sub} className="bg-white text-[#14171A]">
                            {getSubcategoryLabel(sub)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[#5E666E] font-medium block mb-1">
                      {t('Название программы или яхты *', 'Title *')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={t(
                        'Например: Катамаран 60 фт на закат к Коралловому острову',
                        'e.g. 60ft Catamaran Sunset Charter to Coral Island'
                      )}
                      value={newOff.title}
                      onChange={(e) => setNewOff({ ...newOff, title: e.target.value })}
                      className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-[#5E666E] font-medium block mb-1">
                        {t('Район / Марина', 'Area / Marina')}
                      </label>
                      <GooglePlacesSearchInput
                        destinationId={destinationId}
                        required
                        value={newOff.area}
                        onChange={(v) => setNewOff({ ...newOff, area: v })}
                        onSelectPlace={(place) => setNewOff({ ...newOff, area: place.area || place.name })}
                        inputClassName="w-full px-3 py-2 pl-9 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] focus:border-[#0F4C4C] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[#5E666E] font-medium block mb-1">
                        {t('Цена ($ USD)', 'Price ($ USD)')}
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={newOff.priceAmount}
                        onChange={(e) =>
                          setNewOff({ ...newOff, priceAmount: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl font-mono text-[#14171A] focus:border-[#0F4C4C] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[#5E666E] font-medium block mb-1">
                        {t('Единица тарифа', 'Unit')}
                      </label>
                      <select
                        value={newOff.pricingUnit}
                        onChange={(e) =>
                          setNewOff({
                            ...newOff,
                            pricingUnit: e.target.value as OfferingPricingUnit,
                          })
                        }
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] focus:border-[#0F4C4C] outline-none"
                      >
                        <option value="per_trip" className="bg-white text-[#14171A]">
                          {t('За весь рейс / группу', 'Per Trip / Group')}
                        </option>
                        <option value="per_person" className="bg-white text-[#14171A]">
                          {t('За 1 гостя', 'Per Guest')}
                        </option>
                        <option value="per_day" className="bg-white text-[#14171A]">
                          {t('За день', 'Per Day')}
                        </option>
                        <option value="per_visit" className="bg-white text-[#14171A]">
                          {t('За визит', 'Per Visit')}
                        </option>
                      </select>
                    </div>
                  </div>

                  {/* Dynamic Attribute Fields from Selected Vertical Schema */}
                  {modalVertical && modalVertical.attributeSchema.length > 0 && (
                    <div className="border-t border-[#14171A]/[0.08] pt-3 space-y-2.5">
                      <span className="text-[#0F4C4C] font-semibold block">
                        {t('Дополнительные параметры направления', 'Vertical-Specific Parameters')}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {modalVertical.attributeSchema.map((field) => (
                          <div key={field.key}>
                            {field.type === 'boolean' ? (
                              <label className="inline-flex items-center gap-2 pt-4 text-[#14171A] cursor-pointer">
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
                                  className="accent-[#0F4C4C]"
                                />
                                <span>{field.label}</span>
                              </label>
                            ) : (
                              <>
                                <label className="text-[#5E666E] font-medium block mb-1">{field.label}</label>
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
                                  className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] focus:border-[#0F4C4C] outline-none"
                                />
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[#5E666E] font-medium block mb-1">
                      {t('Описание программы *', 'Description *')}
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={newOff.description}
                      onChange={(e) => setNewOff({ ...newOff, description: e.target.value })}
                      placeholder={t(
                        'Маршрут, что включено, трансфер, на каких языках говорит команда',
                        'Itinerary highlights, included transfers, crew languages...'
                      )}
                      className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowPublishModal(false)}
                      className="px-4 py-2 border border-[#14171A]/[0.14] hover:border-[#0F4C4C] rounded-xl text-[#14171A] cursor-pointer font-medium transition-colors"
                    >
                      {t('Отмена', 'Cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={publishing}
                      className="px-5 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-xl cursor-pointer transition-colors"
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
