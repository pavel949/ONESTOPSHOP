import type { BookingRecord, CatalogOffering, CharterListing, Invoice, PropertyComplex, ServiceProvider, ServiceTicket } from '../types';
import { financialSummary, invoiceReportingStatus, reportableInvoice } from './financialSummary';

type Fields = 'id' | 'destinationId' | 'ownerId' | 'approvalStatus';
type OrderFields = 'id' | 'destinationId' | 'userId' | 'status' | 'paymentReference';

export interface SupplierData {
  uid: string | null;
  destinationId: string;
  propertyComplexes: readonly Pick<PropertyComplex, Fields | 'title'>[];
  providers: readonly Pick<ServiceProvider, Fields | 'name'>[];
  catalogOfferings: readonly Pick<CatalogOffering, Fields | 'title'>[];
  charters: readonly Pick<CharterListing, Fields | 'title' | 'category'>[];
  bookings: readonly Pick<BookingRecord, OrderFields | 'stayId' | 'stayOwnerId' | 'totalAmount' | 'currencyCode' | 'directOrderId'>[];
  tickets: readonly Pick<ServiceTicket, OrderFields | 'providerId' | 'providerOwnerId' | 'price'>[];
  invoices: readonly Invoice[];
}

export function supplierMetrics(data: SupplierData, selected = '') {
  const { uid, destinationId } = data;
  const mine = (owner: string, destination: string) =>
    Boolean(uid && destinationId && uid === owner && destination === destinationId);
  const listings: { key: string; title: string; status: string }[] = [];
  // The same ID can occur in different collections. Never attribute an ambiguous order.
  const index = new Map<string, string | null>();
  function add(row: Pick<PropertyComplex, Fields>, kind: string, title: string, types: string[]) {
    if (!row.id || !mine(row.ownerId, row.destinationId)) return;
    const key = kind + ':' + row.id;
    listings.push({ key, title, status: row.approvalStatus });
    for (const type of types) {
      const link = type + ':' + row.id;
      index.set(link, index.has(link) ? null : key);
    }
  }
  data.propertyComplexes.forEach(r => add(r, 'property', r.title, ['rental']));
  data.providers.forEach(r => add(r, 'service', r.name, ['service']));
  data.catalogOfferings.forEach(r => add(r, 'catalog', r.title, ['rental', 'service']));
  data.charters.forEach(r => add(r, r.category, r.title, ['rental']));
  const active = listings.some(l => l.key === selected) ? selected : '';
  const visible = listings.filter(l => !active || l.key === active);
  const lines = new Map<string, Invoice[]>();
  for (const i of data.invoices) {
    if (!mine(i.payeeId, i.destinationId) || invoiceReportingStatus(i) === 'cancelled') continue;
    const key = i.billingType + ':' + i.referenceId;
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key)!.push(i);
  }
  const orders = { completed: 0, open: 0, cancelled: 0, unreconciled: 0 };
  const ledger: Invoice[] = [];
  function count(type: string, id: string, row: SupplierData['bookings'][number] | SupplierData['tickets'][number], amount: number, currency = 'USD') {
    const key = index.get(type + ':' + id);
    if (!key || (active && active !== key)) return;
    if (row.status === 'completed') orders.completed++;
    else if (row.status === 'cancelled') orders.cancelled++;
    else orders.open++;
    const matches = lines.get(type + ':' + row.id) ?? [];
    if (row.status === 'cancelled' && !matches.length) return;
    const i = matches[0];
    if (matches.length !== 1 || !row.id || !row.userId || !i.id || i.reviewRequired ||
        i.userId !== row.userId || currency !== 'USD' || i.paymentReference !== row.paymentReference ||
        i.amount !== amount || !reportableInvoice(i) ||
        (row.status === 'cancelled' && i.status !== 'refunded')) {
      orders.unreconciled++;
      return;
    }
    ledger.push(i);
  }
  for (const b of data.bookings) {
    if (mine(b.stayOwnerId, b.destinationId) && !b.directOrderId) count('rental', b.stayId, b, b.totalAmount, b.currencyCode);
  }
  for (const t of data.tickets) {
    if (mine(t.providerOwnerId, t.destinationId)) count('service', t.providerId, t, t.price);
  }
  return { listings, active, approved: visible.filter(l => l.status === 'approved').length,
    pending: visible.filter(l => l.status === 'pending').length,
    rejected: visible.filter(l => l.status === 'rejected').length, ...orders, ...financialSummary(ledger) };
}
