import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  financialSummary,
  invoiceUsd,
  reportableInvoice,
} from '../domain/financialSummary';
import { displayStatus } from '../domain/ownerCustomers';
import type { BookingRecord, ServiceTicket, Invoice } from '../types';

export function CrmOrders({
  id,
  region,
  uid,
  actor,
  bookings,
  tickets,
  invoices,
  showBooking,
  suggested,
}: {
  id: string;
  region: string;
  uid: string;
  actor: string;
  bookings: BookingRecord[];
  tickets: ServiceTicket[];
  invoices: Invoice[];
  showBooking: (id: string) => void;
  suggested?: string;
}) {
  const [links, set] = useState<Map<string, string> | null>(null),
    [problem, say] = useState(''),
    [busy, wait] = useState(false);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(db, 'crmOrderLinks'),
          where('destinationId', '==', region),
        ),
        { includeMetadataChanges: true },
        (s) => {
          set(
            s.metadata.fromCache
              ? null
              : new Map(s.docs.map((d) => [d.id, d.get('deal')])),
          );
        },
        () => {
          set(null);
          say('Не удалось получить связи с заказами.');
        },
      ),
    [region],
  );
  const mine = (x: { userId: string; destinationId: string }) =>
    x.userId === uid && x.destinationId === region;
  const orders = [
    ...bookings
      .filter(mine)
      .map((b) => ({
        key: 'bookings_' + b.id,
        kind: 'bookings',
        order: b.id,
        owner: b.stayOwnerId,
        label: b.stayTitle,
        status: b.status,
        billing: 'rental',
      })),
    ...tickets
      .filter(mine)
      .map((t) => ({
        key: 'serviceTickets_' + t.id,
        kind: 'serviceTickets',
        order: t.id,
        owner: t.providerOwnerId,
        label: t.providerName,
        status: t.status,
        billing: 'service',
      })),
  ];
  if (!links)
    return <p role="status">{problem || 'Загружаем связи с заказами…'}</p>;
  const selected = orders.filter((o) => links.get(o.key) === id);
  const missing =
    [...links.values()].filter((v) => v === id).length !== selected.length;
  const bills = invoices.filter(
    (i) =>
      mine(i) &&
      selected.some(
        (o) =>
          o.order === i.referenceId &&
          o.owner === i.payeeId &&
          i.billingType === o.billing,
      ),
  );
  const cash = financialSummary(bills);
  async function toggle(o: (typeof orders)[number], remove: boolean) {
    wait(true);
    say('');
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'crmOrderLinks', o.key),
          old = await tx.get(ref);
        if (remove) {
          if (old.get('deal') !== id) throw Error();
          tx.delete(ref);
        } else {
          if (old.exists()) throw Error();
          tx.set(ref, {
            deal: id,
            kind: o.kind,
            order: o.order,
            destinationId: region,
            editor: actor,
            updated: serverTimestamp(),
          });
        }
      });
      say(remove ? 'Связь снята. Заказ сохранён.' : 'Заказ связан со сделкой.');
    } catch {
      say(
        'Не удалось изменить связь. Проверьте, не связан ли заказ с другой сделкой.',
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="space-y-3">
      <h4 className="font-semibold">Заказы и расчёты · {selected.length}</h4>
      <p>Привязка сохраняется сразу. Отвязка не отменяет заказ.</p>
      <p role="status">{problem}</p>
      {orders.map((o) => (
        <div className="bg-white p-3 rounded-xl" key={o.key}>
          <strong>
            {o.label} · {displayStatus(o.status)}
          </strong>
          <p>
            {o.order} · Исполнитель {o.owner}
          </p>
          {o.order === suggested && o.kind === 'bookings' && (
            <p>Указано в обращении</p>
          )}
          {o.kind === 'bookings' && (
            <button
              type="button"
              className="underline min-h-11 mr-4"
              onClick={() => showBooking(o.order)}
            >
              Открыть бронь
            </button>
          )}
          {links.has(o.key) && links.get(o.key) !== id ? (
            'В другой сделке'
          ) : (
            <button
              type="button"
              className="text-teal-800 min-h-11"
              disabled={busy}
              onClick={() => toggle(o, links.has(o.key))}
            >
              {links.has(o.key) ? 'Отвязать' : 'Привязать'}
            </button>
          )}
        </div>
      ))}
      {!orders.length && <p>Нет доступных заказов этого клиента в регионе.</p>}
      {missing || !bills.every(reportableInvoice) ? (
        <p>Часть данных недоступна. Итог скрыт.</p>
      ) : bills.length ? (
        <>
          <p>По связанным счетам · {bills.length}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              ['Получено после возвратов', cash.paid],
              ['В резерве', cash.escrow],
              ['К оплате', cash.unpaid],
              ['Возвраты', cash.refunded],
              ['Комиссия', cash.commission],
              ['Исполнителям начислено', cash.payable],
            ].map(([label, v]) => (
              <p key={label}>
                {label} · {invoiceUsd(Number(v))}
              </p>
            ))}
          </div>
          {bills.map((i) => (
            <p key={i.id}>
              Счёт {i.id} ·{' '}
              {i.cancelledAt ? 'Отменён' : displayStatus(i.status)} ·{' '}
              {invoiceUsd(i.amount)}
            </p>
          ))}
        </>
      ) : (
        <p>Связанных счетов пока нет.</p>
      )}
    </section>
  );
}
