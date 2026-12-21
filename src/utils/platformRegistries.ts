import {splitUsd} from '../domain/commissionMoney';
import {
  CalendarOwnership,
  CanonicalCommissionsRegistry,
  CanonicalCurrencyEntry,
  CanonicalTaxonomiesRegistry,
  CommissionSource,
  CommissionVerticalKey,
  PartnerAccount,
  PlatformPromotion,
  PlatformRegistriesState,
} from '../types';
import { DEFAULT_CANONICAL_CURRENCIES } from '../currency';
import { getThbPerUsd } from '../domain/seasonRules';

export const DEFAULT_TAXONOMIES_REGISTRY: CanonicalTaxonomiesRegistry = {
  propertyClasses: [
    { id: 'villa', labelEn: 'Private Villa', labelRu: 'Приватная вилла' },
    { id: 'condo', labelEn: 'Condominium', labelRu: 'Кондоминиум' },
    { id: 'resort', labelEn: 'Resort Residence', labelRu: 'Резорт-резиденция' },
    { id: 'hotel', labelEn: 'Boutique Hotel', labelRu: 'Бутик-отель' },
    { id: 'serviced_apartment', labelEn: 'Serviced Apartment', labelRu: 'Апарт-отель' },
    { id: 'townhouse', labelEn: 'Townhouse', labelRu: 'Таунхаус' },
    { id: 'land', labelEn: 'Land Plot', labelRu: 'Земельный участок' },
  ],
  projectAmenities: [
    '24/7 Gated Security',
    'Infinity Pool',
    'Beach Club Shuttle',
    'Fitness & Sauna',
    'Co-Working Lounge',
    'Kids Club',
    'Concierge Reception',
    'Covered Parking & EV',
    'Tennis / Padel Court',
    'Onsite Restaurant & Spa',
  ],
  unitAmenities: [
    'Private Pool',
    'High-Speed Fiber Wi-Fi',
    'Dedicated Workspace',
    'Full Western Kitchen',
    'Washer & Dryer',
    'Smart Lock Check-In',
    'Sea View Terrace',
    'Blackout Curtains',
    'Water Filtration',
    'Pet Friendly',
  ],
  serviceCategories: [
    { id: 'cleaning', labelEn: 'Cleaning, Repairs & Pest', labelRu: 'Клининг, ремонт и дезинсекция' },
    { id: 'household', labelEn: 'Household, Nanny & Chef', labelRu: 'Персонал, няня и шеф-повар' },
    { id: 'auto_rental', labelEn: 'Car & motorbike rental', labelRu: 'Аренда авто и байков' },
    { id: 'transfer', labelEn: 'Airport & VIP Transfers', labelRu: 'Трансферы и аэропорт' },
    { id: 'fast_track', labelEn: 'VIP Airport Fast-Track', labelRu: 'VIP Fast-Track в аэропорту' },
    { id: 'driver', labelEn: 'Personal Chauffeur', labelRu: 'Личный водитель' },
    { id: 'legal', labelEn: 'Legal & Conveyancing', labelRu: 'Юристы и сделки с жильём' },
    { id: 'tax', labelEn: 'Tax Residency & Audit', labelRu: 'Налоговый консалтинг и отчётность' },
    { id: 'visa', labelEn: 'Visas & Immigration', labelRu: 'Визы, ВНЖ и иммиграция' },
    { id: 'business', labelEn: 'Business Incorporation & BOI', labelRu: 'Регистрация бизнеса и BOI' },
    { id: 'tutor', labelEn: 'Schools & Tutors', labelRu: 'Школы и образование' },
  ],
  protectionHighlights: [
    {
      titleEn: 'Card & QR payment',
      titleRu: 'Оплата картой и по QR',
      detailEn: 'Pay by card, Apple Pay or Thai PromptPay QR. We confirm every booking and send a receipt.',
      detailRu: 'Карта, Apple Pay или PromptPay QR. Мы подтверждаем каждую бронь и присылаем квитанцию.',
    },
    {
      titleEn: 'Best-Terms Parity Guarantee',
      titleRu: 'Честные условия',
      detailEn: 'Transparent bilingual agreements with zero hidden agency surcharges or surprise local fees.',
      detailRu: 'Договоры на двух языках, без скрытых комиссий и доплат.',
    },
    {
      titleEn: 'Verified Backup Alternative',
      titleRu: 'Замена объекта',
      detailEn: 'If an external partner cannot confirm within SLA, our team secures an equal-or-better verified alternative or full refund.',
      detailRu: 'Если владелец не подтвердит бронь вовремя, консьерж предложит равноценный вариант или вернёт деньги полностью.',
    },
  ],
};

export const DEFAULT_COMMISSIONS_REGISTRY: CanonicalCommissionsRegistry = {
  verticalDefaults: {
    short_term_rental: 15,
    long_term_rental: 8,
    property_sale: 3,
    local_service: 12,
    experience_charter: 18,
  },
  defaultPartnerSlaHours: 4,
  backupAlternativeGuaranteeHours: 6,
  escrowHoldPolicyEn:
    'External partner calendars carry an SLA confirmation deadline; if the owner does not confirm in time, the concierge proposes an equivalent unit. Refund terms follow the listing booking policy.',
  escrowHoldPolicyRu:
    'Если даты подтверждает владелец, мы следим за сроком ответа и при необходимости предложим равноценную замену. Условия возврата — в правилах бронирования объекта.',
};

export function buildDefaultPlatformRegistries(): PlatformRegistriesState {
  const liveThb = getThbPerUsd();
  return {
    currencies: DEFAULT_CANONICAL_CURRENCIES.map((c) =>
      c.code === 'THB' ? { ...c, ratePerUsd: liveThb } : { ...c },
    ),
    taxonomies: {
      propertyClasses: DEFAULT_TAXONOMIES_REGISTRY.propertyClasses.map((x) => ({ ...x })),
      projectAmenities: [...DEFAULT_TAXONOMIES_REGISTRY.projectAmenities],
      unitAmenities: [...DEFAULT_TAXONOMIES_REGISTRY.unitAmenities],
      serviceCategories: DEFAULT_TAXONOMIES_REGISTRY.serviceCategories.map((x) => ({ ...x })),
      protectionHighlights: DEFAULT_TAXONOMIES_REGISTRY.protectionHighlights.map((x) => ({ ...x })),
    },
    commissions: {
      ...DEFAULT_COMMISSIONS_REGISTRY,
      verticalDefaults: { ...DEFAULT_COMMISSIONS_REGISTRY.verticalDefaults },
    },
  };
}

export function buildSeedPromotions(): PlatformPromotion[] {
  return [
    {
      id: 'promo_phuket_hero_laguna',
      destinationId: 'phuket',
      placement: 'hero_spotlight',
      targetType: 'property',
      targetId: 'prop_phuket_laguna_residences',
      targetTitle: 'Laguna Lakelands Residences',
      title: 'Direct Developer Terms & 12% Early-Season Villa Privilege',
      titleRu: 'Прямые условия застройщика и −12% на раннее бронирование вилл',
      subtitleRu: 'Резиденции в Бангтао под нашим управлением: мгновенная бронь и быстрый проход в аэропорту.',
      subtitle:
        'Platform-managed Bang Tao residences with instant canonical calendar booking, and airport fast-track.',
      badgeLabel: 'Hero Spotlight · -12%',
      discountPct: 12,
      promoCode: 'PHUKET12',
      ctaLabel: 'Inspect Residences',
      priority: 100,
      startDate: '2025-01-01',
      endDate: '2027-12-31',
      isActive: true,
    },
    {
      id: 'promo_phuket_featured_yacht',
      destinationId: 'phuket',
      placement: 'special_deal',
      targetType: 'experience',
      targetId: 'off_phuket_catamaran_racha',
      targetTitle: 'Private 52ft Catamaran — Racha & Coral Islands',
      title: 'Complimentary Sunset Champagne & Transfer',
      titleRu: 'Шампанское на закате и трансфер в подарок',
      subtitleRu: 'Скидка 10% на любую дневную аренду яхты на Пхукете.',
      subtitle: 'Book any full-day Phuket yacht charter with 10% platform member privilege.',
      badgeLabel: 'Member Deal · -10%',
      discountPct: 10,
      promoCode: 'YACHT10',
      ctaLabel: 'View Sea Charter',
      priority: 80,
      startDate: '2025-01-01',
      endDate: '2027-12-31',
      isActive: true,
    },
    {
      id: 'promo_bali_hero_uluwatu',
      destinationId: 'bali',
      placement: 'hero_spotlight',
      targetType: 'property',
      targetId: 'prop_bali_canggu_sanctuary',
      targetTitle: 'Canggu & Uluwatu Managed Villa Collection',
      title: 'Zero-Agency-Fee Winter Stays',
      titleRu: 'Виллы на зиму без агентской комиссии',
      subtitleRu: 'Проверенные виллы с бассейном на Бали: подтверждение сразу или в течение 4 часов, а если не сложится — замена.',
      subtitle:
        'Hand-verified Bali pool villas with instant confirmation or 4-hour partner SLA and guaranteed backup replacement.',
      badgeLabel: 'Bali Spotlight · -10%',
      discountPct: 10,
      promoCode: 'BALI10',
      ctaLabel: 'Explore Bali Villas',
      priority: 95,
      startDate: '2025-01-01',
      endDate: '2027-12-31',
      isActive: true,
    },
  ];
}

export interface ResolvedCommission {
  ratePct: number; // e.g., 15 for 15%
  rateDecimal: number; // e.g., 0.15
  source: CommissionSource;
  verticalKey: CommissionVerticalKey;
  platformCommissionAmount: number;
  providerPayoutAmount: number;
}

export function resolveCommission(params: {
  grossAmount: number;
  verticalKey: CommissionVerticalKey;
  listingOverridePct?: number | null;
  partnerAccount?: PartnerAccount | null;
  commissionsRegistry?: CanonicalCommissionsRegistry | null;
}): ResolvedCommission {
  const registry = params.commissionsRegistry || DEFAULT_COMMISSIONS_REGISTRY;
  let ratePct = registry.verticalDefaults[params.verticalKey] ?? 12;
  let source: CommissionSource = 'vertical_default';

  if (
    typeof params.partnerAccount?.commissionOverridePct === 'number' &&
    Number.isFinite(params.partnerAccount.commissionOverridePct) &&
    params.partnerAccount.commissionOverridePct >= 0
  ) {
    ratePct = params.partnerAccount.commissionOverridePct;
    source = 'partner_override';
  }

  if (
    typeof params.listingOverridePct === 'number' &&
    Number.isFinite(params.listingOverridePct) &&
    params.listingOverridePct >= 0
  ) {
    ratePct = params.listingOverridePct;
    source = 'listing_override';
  }

  const clampedPct = Math.min(50, Math.max(0, Number(ratePct.toFixed(2))));
  const rateDecimal = clampedPct / 100;
  const gross = Math.max(0, params.grossAmount);
  const {platformCommission:platformCommissionAmount,providerPayout:providerPayoutAmount}=splitUsd(gross,clampedPct);

  return {
    ratePct: clampedPct,
    rateDecimal,
    source,
    verticalKey: params.verticalKey,
    platformCommissionAmount,
    providerPayoutAmount,
  };
}

export function isPromoActiveNow(promo: PlatformPromotion, nowIsoDate?: string): boolean {
  if (!promo.isActive) return false;
  const today = nowIsoDate || new Date().toISOString().slice(0, 10);
  if (promo.startDate && today < promo.startDate) return false;
  if (promo.endDate && today > promo.endDate) return false;
  return true;
}

export function getActivePromosForDestination(
  promotions: PlatformPromotion[],
  destinationId: string
): PlatformPromotion[] {
  return promotions
    .filter(
      (p) =>
        isPromoActiveNow(p) &&
        (p.destinationId === destinationId || p.destinationId === 'all')
    )
    .sort((a, b) => b.priority - a.priority);
}

export function getBestPromoForTarget(
  promotions: PlatformPromotion[],
  targetId: string,
  destinationId?: string
): PlatformPromotion | undefined {
  return promotions
    .filter(
      (p) =>
        isPromoActiveNow(p) &&
        p.targetId === targetId &&
        (!destinationId || p.destinationId === destinationId || p.destinationId === 'all')
    )
    .sort((a, b) => (b.discountPct || 0) - (a.discountPct || 0) || b.priority - a.priority)[0];
}

export function getEffectiveCalendarOwnership(item: {
  calendarOwnership?: CalendarOwnership;
  managedByTeam?: boolean;
  managedByInHouseTeam?: boolean;
  rateCard?: { instantBook?: boolean };
}): CalendarOwnership {
  if (item.calendarOwnership === 'platform_owned' || item.calendarOwnership === 'partner_external') {
    return item.calendarOwnership;
  }
  if (item.managedByTeam || item.managedByInHouseTeam || item.rateCard?.instantBook) {
    return 'platform_owned';
  }
  return 'partner_external';
}

export function normalizeCanonicalCurrencies(
  entries?: CanonicalCurrencyEntry[]
): CanonicalCurrencyEntry[] {
  if (!entries || entries.length === 0) return DEFAULT_CANONICAL_CURRENCIES;
  const seen = new Set<string>();
  const valid: CanonicalCurrencyEntry[] = [];
  for (const item of entries) {
    const code = (item.code || '').trim().toUpperCase();
    if (!code || seen.has(code) || !Number.isFinite(item.ratePerUsd) || item.ratePerUsd <= 0) {
      continue;
    }
    seen.add(code);
    valid.push({
      ...item,
      code,
      symbol: (item.symbol || code).trim(),
      labelEn: (item.labelEn || code).trim(),
      labelRu: (item.labelRu || item.labelEn || code).trim(),
      locale: item.locale || 'en-US',
      roundStep: Number.isFinite(item.roundStep) && item.roundStep >= 1 ? item.roundStep : 1,
      active: item.active !== false,
    });
  }
  return valid.length > 0 ? valid : DEFAULT_CANONICAL_CURRENCIES;
}

export interface ServiceGroupMeta {
  id: 'home_care' | 'auto_rental' | 'legal_tax' | 'business';
  labelRu: string;
  labelEn: string;
  subtitleRu: string;
  subtitleEn: string;
  categories: string[];
  verticalIds: string[];
}

export const SERVICE_GROUPS_META: ServiceGroupMeta[] = [
  {
    id: 'home_care',
    labelRu: 'Дом и быт',
    labelEn: 'Home & Property Care',
    subtitleRu: 'Уборка, ремонт и кондиционеры, дезинсекция, уход за виллой, няни и шеф-повар',
    subtitleEn: 'Deep cleaning, AC & MEP repairs, pest control, turnkey care, nanny & private chef',
    categories: ['cleaning', 'household', 'tutor'],
    verticalIds: ['property_care'],
  },
  {
    id: 'auto_rental',
    labelRu: 'Авто, байки и трансфер',
    labelEn: 'Cars, motorbikes & transfers',
    subtitleRu: 'Авто и байки с доставкой, Fast Track в аэропорту и трансферы',
    subtitleEn: 'Cars and motorbikes, VIP airport fast-track, and private chauffeur transfers',
    categories: ['auto_rental', 'transfer', 'driver', 'fast_track'],
    verticalIds: ['arrival_concierge'],
  },
  {
    id: 'legal_tax',
    labelRu: 'Юридические и налоговые услуги',
    labelEn: 'Legal, Tax & Visas',
    subtitleRu: 'Проверка права собственности и договоров, налоги, визы DTV и LTR, TM30',
    subtitleEn: 'Title & lease due diligence, tax residency advisory, DTV/LTR visas, and TM30',
    categories: ['legal', 'tax', 'visa'],
    verticalIds: [],
  },
  {
    id: 'business',
    labelRu: 'Услуги для бизнеса',
    labelEn: 'Business Services',
    subtitleRu: 'Открытие компаний (Co. Ltd / PMA / BOI), корпоративные счета, ВНЖ и бухгалтерия',
    subtitleEn: 'Company incorporation (Co. Ltd / PMA / BOI), corporate banking, work permits & accounting',
    categories: ['business'],
    verticalIds: ['business_services'],
  },
];

function resolveServiceGroup(categoryOrVerticalId: string): ServiceGroupMeta['id'] {
  const clean = (categoryOrVerticalId || '').toLowerCase();
  for (const grp of SERVICE_GROUPS_META) {
    if (grp.categories.includes(clean) || grp.verticalIds.includes(clean)) {
      return grp.id;
    }
  }
  if (clean.includes('clean') || clean.includes('repair') || clean.includes('pest') || clean.includes('household')) {
    return 'home_care';
  }
  if (clean.includes('car') || clean.includes('auto') || clean.includes('transfer') || clean.includes('fast') || clean.includes('driver')) {
    return 'auto_rental';
  }
  if (clean.includes('business') || clean.includes('boi') || clean.includes('company') || clean.includes('pma')) {
    return 'business';
  }
  return 'legal_tax';
}

