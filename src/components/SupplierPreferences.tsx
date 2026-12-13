import React from 'react';
import { useLanguage } from '../i18n';
import { destinationZone } from '../domain/destinationClock';
import type {
  Fulfilment,
  emptyPreferences,
} from '../domain/serviceFulfilment71';

export default function SupplierPreferences({
  kind,
  destinationId,
  value,
  onChange,
}: {
  kind: Fulfilment;
  destinationId?: string;
  value: typeof emptyPreferences;
  onChange: (value: typeof emptyPreferences) => void;
}) {
  const { t } = useLanguage();
  if (kind === 'service') return null;
  const vehicle = kind === 'vehicle';
  return (
    <div className="space-y-2 rounded-xl bg-teal-50 p-3 text-xs text-teal-950">
      <label className="block">
        {vehicle
          ? t('Желаемое время получения', 'Preferred pickup time')
          : kind==='delivery'?t('Желаемое время','Preferred time'): t('Желаемое время доставки', 'Preferred delivery time')}{' '}
        · {destinationZone(destinationId)}
        <input
          type="time"
          value={value.time}
          onChange={(e) => onChange({ ...value, time: e.target.value })}
          className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border bg-white px-3"
        />
      </label>
      {kind!=='delivery' && <label className="block">
        {vehicle
          ? t('Место возврата', 'Return location')
          : t('Текст открытки', 'Gift card message')}
        <input
          type="text"
          maxLength={180}
          value={value.detail}
          onChange={(e) => onChange({ ...value, detail: e.target.value })}
          className="mt-1 block min-h-11 w-full rounded-xl border bg-white px-3"
        />
      </label>}
      <p>
        {t(
          'Поля необязательны. Возможность и стоимость уточнит поставщик.',
          'Optional requests. Your supplier will confirm availability and cost.',
        )}
      </p>
    </div>
  );
}
