import type { WriteBatch } from 'firebase/firestore';
import { fingerprint } from './intent';
export interface BundleLine {
  batch: WriteBatch;
  key: string;
  stage: (value: number) => void;
  locks: Set<string>;
}
// Whole-dollar invoices, never discount an item below one dollar.
export function splitDiscount(prices: number[], discount: number) {
  if (
    !prices.length ||
    prices.some((x) => !Number.isSafeInteger(x) || x < 1) ||
    !Number.isSafeInteger(discount) ||
    discount < 0
  )
    throw Error('Invalid price');
  let total = prices.reduce((a, b) => a + b, 0);
  if (discount > total - prices.length)
    throw Error('Bundle discount exceeds billable total');
  return prices.map((p, i) => {
    const rest = total - p;
    const share = Math.max(
      discount - rest + (prices.length - i - 1),
      Math.min(p - 1, Math.round((p * discount) / total)),
    );
    discount -= share;
    total = rest;
    return share;
  });
}
export async function bundleInvoiceId(uid: string, id: string) {
  return 'inv_trip_' + (await fingerprint([uid, id]));
}
export async function stageBundle(
  batch: WriteBatch,
  uid: string,
  items: { id: string; grossUsd: number }[],
  discount: number,
  send: (index: number, line: BundleLine, share: number) => Promise<void>,
) {
  const prices = items.map((i) => Math.round(i.grossUsd));
  const parts = splitDiscount(prices, discount);
  const locks = new Set<string>();
  const ids = new Set<string>();
  for (const [i, item] of items.entries()) {
    if (!item.id || ids.has(item.id)) throw Error('Duplicate bundle item');
    ids.add(item.id);
    let staged = false;
    // Stable across reload, quote renewal and concurrent tabs. Existing server
    // invoices cannot be overwritten by a client under the Firestore rules.
    const key = (await bundleInvoiceId(uid, item.id)).slice('inv_'.length);
    await send(
      i,
      {
        batch,
        key,
        locks,
        stage(value) {
          if (staged || value !== prices[i] - parts[i])
            throw Error('Bundle price changed');
          staged = true;
        },
      },
      parts[i],
    );
    if (!staged) throw Error('Missing invoice');
  }
}
// No dates, names, IDs, addresses, free-form notes or amounts are sent to the model.
export function tripQuestion(
  items: { destinationId: string; payload: { kind: string } }[],
  destination: string,
  ru: boolean,
) {
  const labels: Record<string, string> = ru
    ? {
        stay: 'жильё',
        complex_unit: 'квартира',
        offering: 'предложение каталога',
        charter: 'транспорт или яхта',
        service: 'услуга',
      }
    : {
        stay: 'housing',
        complex_unit: 'apartment',
        offering: 'catalog item',
        charter: 'vehicle or yacht',
        service: 'service',
      };
  const kinds = Array.from(
    new Set(
      items
        .filter((x) => x.destinationId === destination)
        .map((x) => labels[x.payload.kind])
        .filter(Boolean),
    ),
  );
  if (!kinds.length) return '';
  return ru
    ? 'В моём маршруте есть ' +
        kinds.join(', ') +
        '. Помоги составить порядок действий перед приездом. Какие даты и условия нужно уточнить у исполнителей? Не подтверждай бронирования.'
    : 'My trip includes ' +
        kinds.join(', ') +
        '. Suggest a pre-arrival checklist and questions about dates and terms for each supplier. Do not confirm any booking.';
}

// Always available without network access. No personal data or inferred availability.
export function tripChecklist(
  items: { destinationId: string; payload: { kind: string } }[],
  destination: string,
  ru: boolean,
) {
  const kinds = new Set(
    items
      .filter((item) => item.destinationId === destination)
      .map((item) => item.payload.kind),
  );
  const entries: string[] = [];
  if (kinds.has('complex_unit') || kinds.has('stay'))
    entries.push(
      ru
        ? 'Жильё. Уточните время заезда, передачу ключей и порядок возврата залога.'
        : 'Housing. Confirm check-in, key collection and deposit return terms.',
    );
  if (kinds.has('charter'))
    entries.push(
      ru
        ? 'Транспорт или яхта. Проверьте место встречи, время возврата, страховку и условия переноса.'
        : 'Vehicle or yacht. Check the meeting point, return time, insurance and rescheduling terms.',
    );
  if (kinds.has('service'))
    entries.push(
      ru
        ? 'Услуги. Согласуйте адрес, время и состав работ с исполнителем.'
        : 'Services. Agree on the address, time and scope with the provider.',
    );
  if (kinds.has('offering'))
    entries.push(
      ru
        ? 'Предложения каталога. Проверьте дату, количество участников и условия отмены.'
        : 'Catalog items. Review the date, participant count and cancellation terms.',
    );
  return entries;
}
