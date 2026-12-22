import type { CalendarOwnership } from '../types';
import { isSupplyLane, type SupplyLane } from './supplyIntent';

export interface PartnerDraft {
  lane: SupplyLane;
  destinationId: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  districts: string[];
  count: number;
  calendarPreference: CalendarOwnership;
  summary: string;
}

const prefix = 'oss:partner:draft:1:';
const day = 24 * 60 * 60 * 1000;

function parseDraft(value: unknown): PartnerDraft | undefined {
  if (!value || typeof value !== 'object') return;
  const row = value as Record<string, unknown>;
  const {lane, destinationId, companyName, contactName, phone, email,
    districts, count, calendarPreference, summary} = row;
  if (!isSupplyLane(lane) || typeof destinationId !== 'string' || !destinationId ||
    typeof companyName !== 'string' || companyName.length > 160 ||
    typeof contactName !== 'string' || contactName.length > 120 ||
    typeof phone !== 'string' || phone.length > 60 ||
    typeof email !== 'string' || email.length > 160 ||
    typeof count !== 'number' || !Number.isSafeInteger(count) || count < 1 || count > 5000 ||
    (calendarPreference !== 'platform_owned' && calendarPreference !== 'partner_external') ||
    !Array.isArray(districts) || districts.length > 15 ||
    districts.some(d => typeof d !== 'string' || !d || d.length > 60) ||
    typeof summary !== 'string' || summary.length > 1500) return;
  // Never clone an account, auth token, admin note or unrelated profile into storage.
  return {lane, destinationId, companyName, contactName, phone, email,
    districts: [...new Set<string>(districts)], count, calendarPreference, summary};
}

// One explicit draft per authenticated account. No autosave for shared devices.
export function savePartnerDraft(uid: string, draft: PartnerDraft) {
  const fields = parseDraft(draft);
  if (!uid || !fields) return false;
  try {
    sessionStorage.setItem(prefix + uid, JSON.stringify({fields, expires: Date.now() + day}));
    return true;
  } catch {
    return false;
  }
}

export function discardPartnerDraft(uid: string) {
  try { sessionStorage.removeItem(prefix + uid); } catch { /* embedded storage disabled */ }
}

export function readPartnerDraft(uid: string): PartnerDraft | undefined {
  if (!uid) return;
  try {
    const row = JSON.parse(sessionStorage.getItem(prefix + uid) || 'null');
    const now = Date.now();
    if (row?.expires > now && row.expires <= now + day) {
      const fields = parseDraft(row.fields);
      if (fields) return fields;
    }
  } catch { /* corrupt or expired data */ }
  discardPartnerDraft(uid);
}

export function clearPartnerDrafts() {
  try {
    Object.keys(sessionStorage).filter(key => key.startsWith(prefix)).forEach(key => sessionStorage.removeItem(key));
  } catch { /* embedded storage disabled */ }
}
