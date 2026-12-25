import { useLanguage } from '../i18n';
import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { followUpFilters, inFollowUp, type FollowUp } from '../domain/crmQueue';
import { type Opportunity } from '../domain/crm';
import type { CustomerEnquiry } from '../types';
export type CrmEntry = 'Новые' | 'Все' | FollowUp;
export function CrmOverview({
  destination,
  rows,
  today,
  open,
}: {
  destination: string;
  rows: CustomerEnquiry[];
  today: string;
  open: (entry: CrmEntry) => void;
}) {
  const { t } = useLanguage();
  const labels: Record<FollowUp,string> = {
    'На сегодня': t('На сегодня','Due today'), 'Просрочены': t('Просрочены','Overdue'),
    'Без следующего шага': t('Без следующего шага','No next step'),
    'Без менеджера': t('Без менеджера','Unassigned'), 'Шаг без срока': t('Шаг без срока','No due date'),
    'Истёк срок поставщика': t('Истёк срок поставщика','Supplier overdue')
  };
  const [deals, set] = useState<{
    region: string;
    items: Array<Opportunity & { id: string }>;
  } | null>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    fail(false);
    return onSnapshot(
      query(
        collection(db, 'crmOpportunities'),
        where('destinationId', '==', destination),
      ),
      { includeMetadataChanges: true },
      (s) =>
        set(
          s.metadata.fromCache || s.metadata.hasPendingWrites
            ? null
            : {
                region: destination,
                items: s.docs.map((d) => ({
                  ...(d.data() as Opportunity),
                  id: d.id,
                })),
              },
        ),
      () => {
        set(null);
        fail(true);
      },
    );
  }, [destination]);
  if (error)
    return <p role="alert">{t('Сделки CRM недоступны. Проверьте доступ.','CRM deals unavailable. Check access.')}</p>;
  if (deals?.region !== destination)
    return <p role="status">{t('Сверяем сделки с сервером…','Checking deals with the server…')}</p>;
  const ids = new Set(
    rows.filter((r) => r.destinationId === destination).map((r) => r.id),
  );
  const items = deals.items.filter((d) => d.contactId || ids.has(d.id));
  const cards: Array<[CrmEntry, string, number]> = [
    ['Все', t('Все сделки','All deals'), items.length],
    ...followUpFilters.map((filter): [FollowUp, string, number] => [
      filter, labels[filter], items.filter(d => inFollowUp(d, filter, today)).length,
    ]),
  ];
  // A zero asks for nothing, and neither does a total. Every filter stays in the section itself.
  const shown = cards.filter(([entry, , count]) => count > 0 && entry !== 'Все' && entry !== 'Без менеджера');
  if (!shown.length && items.length === deals.items.length) return null;
  return (
    <section aria-label={t('Сводка CRM','CRM overview')}>
      <h3 className="font-semibold mb-2">{t('Сделки CRM','CRM deals')}</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {shown.map(([filter, title, count]) => (
          <button type="button"
            key={filter}
            onClick={() => open(filter)}
            className="rounded-ctl border border-line bg-white p-3 text-left hover:border-brand"
          >
            <span className="block text-muted">{title}</span>
            <strong className="text-xl">{count}</strong>
          </button>
        ))}
      </div>
      {items.length !== deals.items.length && (
        <p role="alert">
          {t('Есть сделки без доступного обращения. Они исключены из сводки.','Some deals have no accessible enquiry and are left out.')}
        </p>
      )}
    </section>
  );
}
