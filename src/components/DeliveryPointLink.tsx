import { MapPin } from 'lucide-react';
import { useLanguage } from '../i18n';
import {
  type DeliveryPoint,
  isDeliveryPoint,
  mapUrl,
} from '../domain/deliveryPoint';

export function DeliveryPointLink({ point }: { point?: DeliveryPoint }) {
  const { t } = useLanguage();
  if (!isDeliveryPoint(point)) return null;
  return (
    <a
      href={mapUrl(point)}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 underline underline-offset-2"
    >
      <MapPin size={16} className="shrink-0" aria-hidden="true" />
      <span>
        {t('Открыть точку в Google Maps', 'Open pin in Google Maps')}
        <br />
        {point.lat.toFixed(6)}, {point.lng.toFixed(6)}
      </span>
    </a>
  );
}
