import { useLanguage } from '../i18n';
import {
  beforeText,
  afterText,
  type GuestMessageSettings,
} from '../domain/guestMessages';

export default function GuestMessageSettingsEditor({
  value,
  onChange,
}: {
  value?: GuestMessageSettings;
  onChange: (next: GuestMessageSettings) => void;
}) {
  const { t } = useLanguage();
  const settings = value ?? { beforeDays: 0, afterDeparture: false };
  return (
    <fieldset className="rounded-card border border-line p-4 text-sm space-y-3">
      <legend className="font-semibold px-1">
        {t('Сообщения гостям', 'Guest messages')}
      </legend>
      <p>
        {t(
          'Уведомления в личном кабинете для подтверждённых броней. Время местное.',
          'In-app notifications for confirmed reservations. All times are local.',
        )}
      </p>
      <label className="grid gap-1">
        {t('Напомнить о заезде', 'Arrival reminder')}
        <select
          className="w-full rounded-ctl border p-2"
          value={settings.beforeDays}
          onChange={(e) =>
            onChange({
              ...settings,
              beforeDays: Number(
                e.target.value,
              ) as GuestMessageSettings['beforeDays'],
            })
          }
        >
          <option value={0}>{t('Не отправлять', 'Off')}</option>
          <option value={1}>
            {t('За день, с 09:00', 'One day before, from 09:00')}
          </option>
          <option value={3}>
            {t('За три дня, с 09:00', 'Three days before, from 09:00')}
          </option>
        </select>
      </label>
      {!!settings.beforeDays && (
        <p className="text-xs text-muted">{t(beforeText.ru, beforeText.en)}</p>
      )}
      <label className="flex gap-2 items-center">
        <input
          type="checkbox"
          checked={settings.afterDeparture}
          onChange={(e) =>
            onChange({ ...settings, afterDeparture: e.target.checked })
          }
        />
        {t(
          'Поблагодарить после подтверждённого выезда',
          'Send thanks after confirmed checkout',
        )}
      </label>
      {settings.afterDeparture && (
        <p className="text-xs text-muted">{t(afterText.ru, afterText.en)}</p>
      )}
    </fieldset>
  );
}
