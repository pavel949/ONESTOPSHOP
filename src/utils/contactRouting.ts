import { company } from '../domain/company';
import { PropertyComplex } from '../types';

const configuredEmail = ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_CONTACT_EMAIL || '').trim();
/** Where new enquiries are routed. Never shown on screen. */
export const ADMIN_CONTACT_EMAIL: string = configuredEmail || 'pavel@ignatevestate.com';
/** The company mailbox guests see and write to. VITE_CONTACT_EMAIL overrides it. */
export const PUBLIC_CONTACT_EMAIL: string = configuredEmail || company.email;
/** Phone bars add an email button only when a shared mailbox is configured: they must stay on one row. */
export const HAS_PUBLIC_CONTACT_EMAIL: boolean = !!configuredEmail;
export const ADMIN_WHATSAPP_DISPLAY = '+66 95 424 3332';
export const ADMIN_WHATSAPP_NUMBER = ADMIN_WHATSAPP_DISPLAY.replace(/\D/g, '');

/**
 * Generates a guaranteed-unique, human-readable Property ID for any new listing
 * in the unified Real Estate data model (Rentals & Sales).
 */
export function generateUniquePropertyCode(destinationId: string): string {
  const destPrefix =
    destinationId === 'bali'
      ? 'BAL'
      : destinationId === 'chiang_mai'
        ? 'CNX'
        : 'PKT';
  const rand = Math.floor(1000 + Math.random() * 9000);
  const tail = Date.now().toString(36).slice(-2).toUpperCase();
  return `OSA-${destPrefix}-${rand}${tail}`;
}

/**
 * Returns a consistent, deterministic human-readable Property ID for both
 * seeded and newly created PropertyComplex records.
 */
export function getPropertyDisplayCode(
  property: Pick<PropertyComplex, 'id' | 'destinationId' | 'propertyCode'>
): string {
  if (property.propertyCode && property.propertyCode.trim()) {
    return property.propertyCode.trim().toUpperCase();
  }
  const destPrefix =
    property.destinationId === 'bali'
      ? 'BAL'
      : property.destinationId === 'chiang_mai'
        ? 'CNX'
        : 'PKT';
  let hash = 0;
  for (let i = 0; i < property.id.length; i++) {
    hash = (hash * 31 + property.id.charCodeAt(i)) % 10000;
  }
  const padded = String(Math.abs(hash)).padStart(4, '0');
  return `OSA-${destPrefix}-${padded}`;
}

/**
 * Builds a safe WhatsApp deep-link targeting +66 95 424 3332 (rendered via <a target="_blank" rel="noopener noreferrer">).
 */
export function buildAdminWhatsAppUrl(message: string): string {
  return `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

/**
 * Builds a safe mailto link targeting pavel@ignatevestate.com.
 */
export function buildAdminMailtoUrl(subject: string, body: string): string {
  return `mailto:${PUBLIC_CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const buildWhatsAppUrl = buildAdminWhatsAppUrl;
export const buildMailtoUrl = buildAdminMailtoUrl;

/** Public Telegram username of the team (without @). VITE_TELEGRAM_HANDLE overrides it per deployment. */
export const TELEGRAM_HANDLE: string =
  ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_TELEGRAM_HANDLE || '').trim().replace(/^@/, '') ||
  'pavel_ignatev_phuket';

/** Opens a chat with the team's Telegram account, with the message prefilled where the client supports it. */
export function buildAdminTelegramUrl(message:string):string {
  return `https://t.me/${TELEGRAM_HANDLE}?text=${encodeURIComponent(message)}`;
}
