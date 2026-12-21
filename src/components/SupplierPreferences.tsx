import React from 'react';
import { useLanguage } from '../i18n';
import { destinationZone } from '../domain/destinationClock';
import type {
  Fulfilment,
  emptyPreferences,
} from '../domain/serviceFulfilment';

export default function SupplierPreferences({
  kind,
  destinationId,
  value,
  onChange,
  periodRental=false,
}: {
  kind: Fulfilment;
  periodRental?: boolean;
  destinationId?: string;
  value: typeof emptyPreferences;
  onChange: (value: typeof emptyPreferences) => void;
}) {
  const { t } = useLanguage();
  if (kind === 'service') return null;
  const vehicle = kind === 'vehicle';
  return (
    <div className="space-y-2 rounded-card bg-brand-50 p-3 text-xs text-ink">
      <label className="block">
        {vehicle
          ? t('Желаемое время получения', 'Preferred pickup time')
          : kind==='delivery'?t('Желаемое время','Preferred time'): t('Желаемое время доставки', 'Preferred delivery time')}{' '}
        · {destinationZone(destinationId)}
        <input
          type="time"
          value={value.time}
          onChange={(e) => onChange({ ...value, time: e.target.value })}
          className="mt-1 block min-h-11 w-full min-w-0 rounded-ctl border bg-white px-3"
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
          className="mt-1 block min-h-11 w-full rounded-ctl border bg-white px-3"
        />
      </label>}
      {vehicle && periodRental && <label className="block">
        {t('Желаемое время возврата','Preferred return time')} · {destinationZone(destinationId)}
        <input type="time" value={value.returnTime??''} onChange={e=>onChange({...value,returnTime:e.target.value})}
          className="mt-1 block min-h-11 w-full min-w-0 rounded-ctl border bg-white px-3"/>
      </label>}
      {kind==='flowers' && <>
        <label className="block">{t('Повод','Occasion')}
          <input maxLength={80} value={value.occasion??''} onChange={e=>onChange({...value,occasion:e.target.value})}
            className="mt-1 block min-h-11 w-full rounded-ctl border bg-white px-3"/>
        </label>
        <label className="block">{t('Если цветов нет в наличии','If flowers are unavailable')}
          <select value={value.substitution??'contact'} onChange={e=>onChange({...value,substitution:e.target.value==='none'?'none':'contact'})}
            className="mt-1 block min-h-11 w-full rounded-ctl border bg-white px-2">
            <option value="contact">{t('Согласовать замену','Ask before substituting')}</option>
            <option value="none">{t('Без замен','No substitutions')}</option>
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={!!value.photoRequested} onChange={e=>onChange({...value,photoRequested:e.target.checked})}/>
          {t('Запросить фото букета перед отправкой','Request a bouquet photo before dispatch')}
        </label>
      </>}
      <p>
        {t(
          'Поля необязательны. Возможность и стоимость уточнит поставщик.',
          'Optional requests. Your supplier will confirm availability and cost.',
        )}
      </p>
    </div>
  );
}
