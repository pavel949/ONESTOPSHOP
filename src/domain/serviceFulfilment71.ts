import { destinationZone } from './destinationClock';

export type Fulfilment = 'vehicle' | 'flowers' | 'service' | 'delivery';
export const fulfilmentKind = (root?: string): Fulfilment =>
  root === 'cars' || root === 'bikes'
    ? 'vehicle'
    : root === 'flowers'
      ? 'flowers'
      : 'service';

export const emptyPreferences = { time: '', detail: '' };

// Preferences are optional supplier instructions, never availability, charges or a confirmed slot.
export function supplierNotes(
  kind: Fulfilment,
  destinationId: string | undefined,
  address: string,
  { time, detail }: typeof emptyPreferences,
  note: string,
  t: (ru: string, en: string) => string,
) {
  const location =
    kind === 'vehicle'
      ? t('Получение', 'Pickup')
      : kind === 'flowers'
        ? t('Доставка', 'Delivery')
        : t('Адрес', 'Address');
  const extra =
    kind === 'vehicle'
      ? t('Место возврата', 'Return location')
      : t('Открытка', 'Gift card');
  const text = [
    address.trim() && `${location}: ${address.trim()}`,
    kind !== 'service' &&
      time &&
      `${t('Желаемое время', 'Preferred time')}: ${time} (${destinationZone(destinationId)})`,
    kind !== 'service' && kind !== 'delivery' && detail.trim() && `${extra}: ${detail.trim()}`,
    note.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
  return { text, tooLong: text.length > 1000 };
}
