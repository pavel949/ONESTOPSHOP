import type { AppLang } from '../i18n';
import type { DistanceCategory } from '../types';

export type IconCategory =
  | 'surrounding'
  | 'rule'
  | 'facility'
  | 'sector'
  | 'mode'
  | 'status'
  | 'generic';

export type CanonicalIconName =
  | 'Waves'
  | 'Plane'
  | 'GraduationCap'
  | 'ShoppingBag'
  | 'Stethoscope'
  | 'Utensils'
  | 'TrainFront'
  | 'Anchor'
  | 'MapPin'
  | 'Clock'
  | 'Calendar'
  | 'PawPrint'
  | 'Ban'
  | 'VolumeX'
  | 'ShieldCheck'
  | 'KeyRound'
  | 'Wallet'
  | 'FileCheck'
  | 'Scale'
  | 'Users'
  | 'Car'
  | 'Building2'
  | 'Home'
  | 'Compass'
  | 'Sparkles'
  | 'Zap'
  | 'MessageSquare'
  | 'Wifi'
  | 'Dumbbell'
  | 'ParkingSquare'
  | 'Bus'
  | 'Layers'
  | 'CheckCircle'
  | 'Info'
  | 'CircleDot'
  | 'Flower2'
  | 'Bike'
  | 'PlaneLanding';

export interface PlatformIconSpec {
  icon: CanonicalIconName;
  toneClass: string;
}

const EXACT_TOKEN_MAP: Record<string, PlatformIconSpec> = {
  // Surroundings & Location
  beach: { icon: 'Waves', toneClass: 'text-[#1D5FA8]' },
  sea: { icon: 'Waves', toneClass: 'text-[#1D5FA8]' },
  coast: { icon: 'Waves', toneClass: 'text-[#1D5FA8]' },
  airport: { icon: 'Plane', toneClass: 'text-indigo-500' },
  flight: { icon: 'Plane', toneClass: 'text-indigo-500' },
  school: { icon: 'GraduationCap', toneClass: 'text-confirmed' },
  education: { icon: 'GraduationCap', toneClass: 'text-confirmed' },
  shopping: { icon: 'ShoppingBag', toneClass: 'text-ochre' },
  mall: { icon: 'ShoppingBag', toneClass: 'text-ochre' },
  market: { icon: 'ShoppingBag', toneClass: 'text-ochre' },
  hospital: { icon: 'Stethoscope', toneClass: 'text-danger' },
  clinic: { icon: 'Stethoscope', toneClass: 'text-danger' },
  medical: { icon: 'Stethoscope', toneClass: 'text-danger' },
  dining: { icon: 'Utensils', toneClass: 'text-orange-500' },
  restaurant: { icon: 'Utensils', toneClass: 'text-orange-500' },
  restaurants: { icon: 'Utensils', toneClass: 'text-orange-500' },
  transit: { icon: 'TrainFront', toneClass: 'text-brand' },
  pier: { icon: 'Anchor', toneClass: 'text-brand' },
  marina: { icon: 'Anchor', toneClass: 'text-brand' },
  location: { icon: 'MapPin', toneClass: 'text-brand' },
  map_pin: { icon: 'MapPin', toneClass: 'text-brand' },

  // Rules & Policies
  stay_duration: { icon: 'Calendar', toneClass: 'text-brand' },
  min_stay: { icon: 'Calendar', toneClass: 'text-brand' },
  check_in: { icon: 'Clock', toneClass: 'text-brand' },
  check_out: { icon: 'Clock', toneClass: 'text-brand' },
  quiet_hours: { icon: 'VolumeX', toneClass: 'text-brand' },
  pet_policy: { icon: 'PawPrint', toneClass: 'text-brand' },
  pets: { icon: 'PawPrint', toneClass: 'text-brand' },
  no_smoking: { icon: 'Ban', toneClass: 'text-ochre' },
  restriction: { icon: 'Ban', toneClass: 'text-ochre' },
  deposit: { icon: 'Wallet', toneClass: 'text-brand' },
  cancellation: { icon: 'FileCheck', toneClass: 'text-brand' },
  licensing: { icon: 'Scale', toneClass: 'text-brand' },
  conduct: { icon: 'ShieldCheck', toneClass: 'text-brand' },
  access: { icon: 'KeyRound', toneClass: 'text-brand' },
  rule_default: { icon: 'FileCheck', toneClass: 'text-brand' },

  // Facilities & Amenities
  pool: { icon: 'Waves', toneClass: 'text-brand' },
  wifi: { icon: 'Wifi', toneClass: 'text-brand' },
  gym: { icon: 'Dumbbell', toneClass: 'text-brand' },
  fitness: { icon: 'Dumbbell', toneClass: 'text-brand' },
  parking: { icon: 'ParkingSquare', toneClass: 'text-brand' },
  shuttle: { icon: 'Bus', toneClass: 'text-brand' },
  security: { icon: 'ShieldCheck', toneClass: 'text-confirmed' },
  facility_default: { icon: 'CheckCircle', toneClass: 'text-confirmed' },

  // Second-Level Sectors
  yacht: { icon: 'Anchor', toneClass: 'text-brand' },
  yachts: { icon: 'Anchor', toneClass: 'text-brand' },
  sea_programs: { icon: 'Anchor', toneClass: 'text-brand' },
  car: { icon: 'Car', toneClass: 'text-brand' },
  cars: { icon: 'Car', toneClass: 'text-brand' },
  auto_rental: { icon: 'Car', toneClass: 'text-brand' },
  transfers: { icon: 'Car', toneClass: 'text-brand' },
  travel: { icon: 'Car', toneClass: 'text-brand' },
  flowers: { icon: 'Flower2', toneClass: 'text-brand' },
  bikes: { icon: 'Bike', toneClass: 'text-brand' },
  fast_track: { icon: 'PlaneLanding', toneClass: 'text-brand' },
  legal: { icon: 'Scale', toneClass: 'text-brand' },
  law: { icon: 'Scale', toneClass: 'text-brand' },
  stay: { icon: 'Building2', toneClass: 'text-brand' },
  condo: { icon: 'Building2', toneClass: 'text-brand' },
  villa: { icon: 'Home', toneClass: 'text-brand' },
  tour: { icon: 'Compass', toneClass: 'text-brand' },
  tours: { icon: 'Compass', toneClass: 'text-brand' },
  culture: { icon: 'Compass', toneClass: 'text-brand' },
  food_culture: { icon: 'Compass', toneClass: 'text-brand' },
  kids: { icon: 'Users', toneClass: 'text-brand' },
  family: { icon: 'Users', toneClass: 'text-brand' },
  service: { icon: 'Sparkles', toneClass: 'text-brand' },
  sector_default: { icon: 'Compass', toneClass: 'text-brand' },

  // Modes & Status (Marketplace vs Showcase)
  instant_book: { icon: 'Zap', toneClass: 'text-confirmed' },
  marketplace: { icon: 'Zap', toneClass: 'text-confirmed' },
  on_request: { icon: 'MessageSquare', toneClass: 'text-brand' },
  showcase: { icon: 'MessageSquare', toneClass: 'text-brand' },
  mode_default: { icon: 'Layers', toneClass: 'text-brand' },
  status_default: { icon: 'Info', toneClass: 'text-muted' },

  // Terminal fallback
  fallback: { icon: 'CircleDot', toneClass: 'text-muted' },
};

const CATEGORY_DEFAULT_KEY: Record<IconCategory, string> = {
  surrounding: 'location',
  rule: 'rule_default',
  facility: 'facility_default',
  sector: 'sector_default',
  mode: 'mode_default',
  status: 'status_default',
  generic: 'fallback',
};

function normalizeTokenKey(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

/**
 * Deterministic 3-tier icon resolution:
 * 1. Exact iconKey match
 * 2. Category default icon
 * 3. Neutral terminal fallback glyph (CircleDot)
 */
export function resolveIconSpec(
  iconKey?: string | null,
  category: IconCategory = 'generic'
): PlatformIconSpec & { resolvedKey: string; tier: 1 | 2 | 3 } {
  const normalized = normalizeTokenKey(iconKey);
  if (normalized && Object.hasOwn(EXACT_TOKEN_MAP, normalized)) {
    return { ...EXACT_TOKEN_MAP[normalized], resolvedKey: normalized, tier: 1 };
  }
  const catDefaultKey = CATEGORY_DEFAULT_KEY[category] || 'fallback';
  if (catDefaultKey !== 'fallback' && Object.hasOwn(EXACT_TOKEN_MAP, catDefaultKey)) {
    return { ...EXACT_TOKEN_MAP[catDefaultKey], resolvedKey: catDefaultKey, tier: 2 };
  }
  return { ...EXACT_TOKEN_MAP.fallback, resolvedKey: 'fallback', tier: 3 };
}

export function inferRuleIconKey(ruleText: string): string {
  const lower = (ruleText || '').toLowerCase();
  if (/pet|dog|cat|живот|питом/.test(lower)) return 'pet_policy';
  if (/smok|vape|курен|сигарет/.test(lower)) return 'no_smoking';
  if (/quiet|noise|party|music|тих|шум|вечерин/.test(lower)) return 'quiet_hours';
  if (/check[- ]?in|check[- ]?out|arrival|заезд|выезд/.test(lower)) return 'check_in';
  if (/deposit|damage|депозит|залог/.test(lower)) return 'deposit';
  if (/cancel|refund|отмен|возврат/.test(lower)) return 'cancellation';
  if (/min(imum)?[\s\d]*(stay|night|month)|минимум|ноч|месяц/.test(lower)) return 'stay_duration';
  if (/passport|tm30|id\b|license|паспорт|регистрац/.test(lower)) return 'licensing';
  if (/access|key|gate|охран|доступ|ключ/.test(lower)) return 'access';
  return 'rule_default';
}

export function inferSurroundingMeta(
  category: DistanceCategory | string,
  lang: AppLang
): { label: string; color: string; iconKey: string } {
  const labels: Record<string, { ru: string; en: string; color: string }> = {
    beach: { ru: 'Пляж и море', en: 'Beach & Coast', color: 'text-[#1D5FA8]' },
    airport: { ru: 'Аэропорт', en: 'Airport', color: 'text-indigo-500' },
    school: { ru: 'Международная школа', en: 'International School', color: 'text-confirmed' },
    shopping: { ru: 'Торговые центры и супермаркеты', en: 'Shopping & Groceries', color: 'text-ochre' },
    hospital: { ru: 'Клиники и больницы', en: 'Hospital & Clinic', color: 'text-danger' },
    dining: { ru: 'Рестораны и клубы', en: 'Dining & Lifestyle', color: 'text-orange-500' },
  };
  const key = normalizeTokenKey(category);
  const entry = labels[key];
  return {
    label: entry ? (lang === 'ru' ? entry.ru : entry.en) : category || (lang === 'ru' ? 'Локация' : 'Location'),
    color: entry?.color || 'text-brand',
    iconKey: key || 'location',
  };
}
