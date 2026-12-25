import { askConfirm } from './ConfirmDialog';
import { useState } from 'react';
import type { CatalogVertical } from '../types';
import { localMarkets } from '../domain/localMarkets';
import { useLanguage } from '../i18n';
export function LocalMarkets({
  rows,
  save,
}: {
  rows: CatalogVertical[];
  save: (v: CatalogVertical) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [busy, set] = useState(false);
  const [notice, report] = useState('');
  return (
    <div className="space-y-2">
      {localMarkets
        .filter((v) => !rows.some((r) => r.id === v.id || r.slug === v.slug))
        .map((v) => (
          <form
            key={v.id}
            className="rounded-card border p-3 grid gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const commissionRate =
                Number(new FormData(e.currentTarget).get('rate')) / 100;
              if (busy || commissionRate < 0 || commissionRate > 0.5) return;
              set(true);
              report('');
              try {
                await save({ ...v, commissionRate });
                report(t('Витрина подключена', 'Storefront enabled'));
              } catch {
                report(
                  t(
                    'Не удалось подключить. Обновите данные.',
                    'Activation failed. Refresh data.',
                  ),
                );
              } finally {
                set(false);
              }
            }}
          >
            <strong>{t(v.titleRu!, v.title)}</strong>
            <p>{t(v.descriptionRu!, v.description)}</p>
            {v.id === 'flowers' ? (
              <label>
                {t('Комиссия, %', 'Commission, %')}{' '}
                <input
                  className="border w-20"
                  required
                  type="number"
                  name="rate"
                  step="0.1"
                  min="0"
                  max="50"
                />
              </label>
            ) : (
              <p>
                {t(
                  'Ориентир цены за гостя. Без списания и комиссии.',
                  'Indicative price per guest. No charge or commission.',
                )}
              </p>
            )}
            <button
              disabled={busy}
              className="rounded-ctl p-3 bg-brand text-white"
            >
              {t('Подключить', 'Enable')} · {t(v.titleRu!, v.title)}
            </button>
          </form>
        ))}
      <output>{notice}</output>
    </div>
  );
}

import type { CustomerEnquiry } from '../types';
import { OpenPlaceRequest } from './OpenPlaceRequest';
export function TableDecision({
  item,
  reply,
  open,
}: {
  item: CustomerEnquiry;
  open?: () => void;
  reply?: (params: {
    enquiryId: string;
    text: string;
    nextStatus: CustomerEnquiry['status'];
  }) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [busy, set] = useState(false);
  const [failed, fail] = useState(false);
  if (item.request) return <OpenPlaceRequest id={item.id} open={open}/>;
  if(item.id.startsWith('slot_') && item.status==='scheduled') return (
    <p className="text-xs text-brand">{t('Время забронировано. Для отмены откройте расписание предложения.','Time reserved. Cancel from the listing schedule.')}</p>
  );
  if (
    !reply ||
    item.enquiryType !== 'experience_enquiry' ||
    !item.subjectTitle.startsWith('Table request · ') ||
    !item.message.startsWith('Table request · ') ||
    item.status === 'closed'
  )
    return null;
  const scheduled = item.status === 'scheduled';
  async function decide(accept: boolean) {
    const text = accept
      ? t('Столик подтверждён', 'Table confirmed')
      : scheduled
        ? t('Бронь столика отменена', 'Table cancelled')
        : t('Ресторан не смог подтвердить столик', 'Table unavailable');
    const slot = item.message.split('\n')[0];
    if (!reply || busy || !(await askConfirm(text + '?\n' + slot))) return;
    set(true);
    fail(false);
    try {
      await reply({
        enquiryId: item.id,
        text: text + ' · ' + slot,
        nextStatus: accept ? 'scheduled' : 'closed',
      });
    } catch {
      fail(true);
    } finally {
      set(false);
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {!scheduled && (
        <button
          type="button"
          className="rounded-ctl p-3 bg-brand text-white"
          disabled={busy}
          onClick={() => decide(true)}
        >
          {t('Подтвердить столик', 'Confirm table')}
        </button>
      )}
      <button
        type="button"
        className="rounded-ctl p-3 border text-danger"
        disabled={busy}
        onClick={() => decide(false)}
      >
        {scheduled
          ? t('Отменить бронь столика', 'Cancel table')
          : t('Нет столиков', 'No tables')}
      </button>
      {failed && (
        <p role="alert">
          {t(
            'Если настроено расписание, попросите гостя выбрать столик в нём. Иначе обновите переписку и проверьте статус.',
            'If a schedule is configured, ask the guest to book there. Otherwise refresh the thread and check status.',
          )}
        </p>
      )}
    </div>
  );
}
