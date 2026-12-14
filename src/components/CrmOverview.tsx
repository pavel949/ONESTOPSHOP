import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { active, type Opportunity } from '../domain/crm106';
import type { CustomerEnquiry } from '../types';
export type CrmEntry =
  'Новые' | 'Все' | 'Просрочены' | 'На сегодня' | 'Без следующего шага';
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
    return <p role="alert">Сделки CRM недоступны. Проверьте доступ.</p>;
  if (deals?.region !== destination)
    return <p role="status">Сверяем сделки с сервером…</p>;
  const ids = new Set(
    rows.filter((r) => r.destinationId === destination).map((r) => r.id),
  );
  const items = deals.items.filter((d) => d.contactId || ids.has(d.id));
  const working = items.filter((d) => active(d.stage));
  const cards: Array<[CrmEntry, string, number]> = [
    ['Все', 'Все сделки', items.length],
    ['На сегодня', 'На сегодня', working.filter((d) => d.due === today).length],
    [
      'Просрочены',
      'Просрочены',
      working.filter((d) => d.due && d.due < today).length,
    ],
    [
      'Без следующего шага',
      'Без следующего шага',
      working.filter((d) => !d.action.trim()).length,
    ],
  ];
  return (
    <section aria-label="Сводка CRM">
      <h3 className="font-semibold mb-2">Сделки CRM</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {cards.map(([filter, title, count]) => (
          <button type="button"
            key={filter}
            onClick={() => open(filter)}
            className="rounded-xl border border-line bg-white p-3 text-left hover:border-brand"
          >
            <span className="block text-muted">{title}</span>
            <strong className="text-xl">{count}</strong>
          </button>
        ))}
      </div>
      {items.length !== deals.items.length && (
        <p role="alert">
          Есть сделки без доступного обращения. Они исключены из сводки.
        </p>
      )}
    </section>
  );
}
