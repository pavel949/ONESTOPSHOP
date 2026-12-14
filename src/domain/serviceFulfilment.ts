import { destinationDay, destinationZone } from './destinationClock';

export type Fulfilment = 'vehicle' | 'flowers' | 'service' | 'delivery';
export const fulfilmentKind = (root?: string): Fulfilment =>
  root === 'cars' || root === 'bikes'
    ? 'vehicle'
    : root === 'flowers'
      ? 'flowers'
      : 'service';

export type Instructions = {
  time: string;
  detail: string;
  returnTime?: string;
  occasion?: string;
  substitution?: 'none' | 'contact';
  photoRequested?: boolean;
};

export function invalidServiceTime(day:string,time:string,destinationId?:string,now=new Date()){
  if (!time) return false;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return true;
  const here=destinationDay(destinationId,now);
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:destinationZone(destinationId),hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
  return day<here || (day===here && time<=clock);
}

export const emptyPreferences: Instructions = { time: '', detail: '' };

// Preferences are optional supplier instructions, never availability, charges or a confirmed slot.
export function supplierNotes(
  kind: Fulfilment,
  destinationId: string | undefined,
  address: string,
  { time, detail, returnTime, occasion, substitution, photoRequested }: typeof emptyPreferences,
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
    kind==='vehicle' && returnTime && `${t('Желаемое время возврата','Preferred return time')}: ${returnTime} (${destinationZone(destinationId)})`,
    kind==='flowers' && occasion?.trim() && `${t('Повод','Occasion')}: ${occasion.trim()}`,
    kind==='flowers' && substitution==='none' && t('Без замен','No substitutions'),
    kind==='flowers' && substitution==='contact' && t('Замена только после согласования','Substitutions require prior approval'),
    kind==='flowers' && photoRequested && t('Прошу фото букета перед отправкой','Please send a bouquet photo before dispatch'),
    note.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
  return { text, tooLong: text.length > 1000 };
}
