import type { DestinationConfig, PartnerEcosystemConfig, PaymentMethodConfig } from '../types';

// destinations/{id} is publicly listable. Only these keys may be stored per entry; firestore.rules
// enforces the same lists. Commission, payout and contract terms live in commercialTerms.
export const PUBLIC_PARTNER_KEYS = ['id', 'name', 'category', 'slaResponseMin'] as const;
export const PUBLIC_PAYMENT_KEYS = ['id', 'name', 'type', 'provider', 'settlementTime'] as const;
/** Payment types a destination may list. There is no escrow type: the platform collects as an agent, it does not hold escrow. */
export const PUBLIC_PAYMENT_TYPES = ['qr', 'bank_transfer', 'card', 'crypto'] as const;

export function publicPartner(p: PartnerEcosystemConfig): PartnerEcosystemConfig {
  return { id: p.id, name: p.name, category: p.category, slaResponseMin: p.slaResponseMin };
}
export function publicPaymentMethod(m: PaymentMethodConfig): PaymentMethodConfig {
  return { id: m.id, name: m.name, type: m.type, provider: m.provider, settlementTime: m.settlementTime };
}

/** Public reference data. Never put credentials or bank details in a destination. */
export interface DestinationPolicy {
  version: 1;
  visaSource: string;
  str: {
    status: 'review' | 'licensed' | 'restricted' | 'prohibited';
    minimumNights: number | null;
    requirements: string;
    source: string;
  };
  payments: {
    localCurrency: string;
    presentment: string[];
    settlement: 'USD';
  };
}

export function defaultPolicy(id: string, currency = 'USD'): DestinationPolicy {
  const phuket = id === 'phuket';
  const localCurrency = phuket ? 'THB' : currency;
  return {
    version: 1,
    visaSource: phuket ? 'https://www.thaievisa.go.th/' : '',
    str: {
      status: 'review', minimumNights: null, source: '',
      requirements: phuket ? 'Verify accommodation licence or exemption, building restrictions and guest reporting obligations with local authorities.' : '',
    },
    payments: { localCurrency, presentment: [...new Set([localCurrency, 'USD'])], settlement: 'USD' },
  };
}

function reference(value: string) {
  if (value === '') return true;
  try {
    const url = new URL(value);
    return value.length <= 500 && url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

export function validPolicy(policy: DestinationPolicy): boolean {
  const str = policy?.str, payments = policy?.payments;
  if (policy?.version !== 1 || !str || !payments || !reference(policy.visaSource) || !reference(str.source)) return false;
  const codes = payments.presentment;
  return ['review','licensed','restricted','prohibited'].includes(str.status)
    && typeof str.requirements === 'string' && str.requirements.length <= 1000
    && (str.status === 'review' || Boolean(str.source && str.requirements.trim()))
    && (str.minimumNights === null || (Number.isSafeInteger(str.minimumNights) && str.minimumNights >= 1 && str.minimumNights <= 365))
    && payments.settlement === 'USD' && Array.isArray(codes) && codes.length <= 12
    && codes.includes(payments.localCurrency) && codes.includes('USD')
    && new Set(codes).size === codes.length
    && codes.every(code => typeof code === 'string' && /^[A-Z]{3}$/.test(code));
}

export function policyFor(dest: DestinationConfig) {
  return dest.policy && validPolicy(dest.policy) ? dest.policy : defaultPolicy(dest.id, dest.currencyCode);
}

export function validTimeZone(zone: string) {
  if (!zone || zone.length > 64 || !/^[A-Za-z_]+(?:\/[A-Za-z_+\-0-9]+)*$/.test(zone)) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: zone }); return true; } catch { return false; }
}
export function validateDestination(dest: DestinationConfig) {
  if (dest.public !== undefined && typeof dest.public !== 'boolean') throw Error('Invalid destination visibility');
  if (dest.timeZone !== undefined && !validTimeZone(dest.timeZone)) throw Error('Invalid destination timezone');
  const partners = dest.partners ?? [], visas = dest.visas ?? [];
  if (dest.policy !== undefined && !validPolicy(dest.policy)) throw Error('Invalid destination policy');
  if (partners.length > 30 || new Set(partners.map(p => p.id.trim())).size !== partners.length ||
      partners.some(p => !p.id.trim() || !p.name.trim() || !Number.isSafeInteger(p.slaResponseMin) || p.slaResponseMin < 0))
    throw Error('Invalid regional partner');
  const payments = dest.paymentMethods ?? [];
  if (payments.some(m => !(PUBLIC_PAYMENT_TYPES as readonly string[]).includes(m.type))) throw Error('Invalid payment method type');
  if (visas.length > 20 || visas.some(v => !v.label.trim() || !v.duration.trim() ||
      !Number.isFinite(v.costUsd) || v.costUsd < 0)) throw Error('Invalid visa rule');
}

// Preserve every enabled currency and the user's selection. Never create exchange rates here.
export function regionalCurrencies<T extends {code:string}>(items: readonly T[], dest?: DestinationConfig): T[] {
  const preferred = dest ? policyFor(dest).payments.presentment : [];
  const rank = (item: T) => {
    const index = preferred.indexOf(item.code);
    return index < 0 ? preferred.length : index;
  };
  return [...items].sort((a,b)=>rank(a)-rank(b));
}
