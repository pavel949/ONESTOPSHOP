import type { BookingRecord } from '../types';

export function savedCancellation(terms: BookingRecord['rentalTerms'], ru: boolean): string {
  if (!terms) return '';
  const labels: Record<string, string> = {
    flexible: ru ? 'Гибкая' : 'Flexible',
    moderate: ru ? 'Умеренная' : 'Moderate',
    strict: ru ? 'Строгая' : 'Strict',
    non_refundable: ru ? 'Без возврата' : 'Non-refundable',
  };
  const key = terms.cancellation;
  const label = typeof key === 'string' && Object.hasOwn(labels, key)
    ? labels[key]
    : ru ? 'Уточните по договору' : 'Check the agreement';
  const details = typeof terms.cancellationDetails === 'string'
    ? terms.cancellationDetails.trim() : '';
  return [ru ? 'Отмена на момент бронирования' : 'Cancellation at booking', label, details]
    .filter(Boolean).join(' · ');
}
