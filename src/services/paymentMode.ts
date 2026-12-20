import type { PaymentMethodId } from '../types';

/** Payments settled outside the card flow; escrow is released manually once funds arrive. */
export function offlinePayment(method?: PaymentMethodId): boolean {
  return method === 'bank_wire' || method === 'manager_invoice';
}
