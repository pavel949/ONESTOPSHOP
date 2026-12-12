import type { Invoice } from '../types';

// Only released invoices contribute to earnings. A payable is not a bank transfer.
export function financialSummary(invoices: readonly Pick<Invoice, 'status' | 'amount' | 'platformCommission' | 'providerPayout'>[]) {
  const totals = { paid: 0, escrow: 0, unpaid: 0, refunded: 0, commission: 0, payable: 0 };
  for (const invoice of invoices) {
    totals[invoice.status] += Math.round(invoice.amount * 100);
    if (invoice.status === 'paid') {
      totals.commission += Math.round(invoice.platformCommission * 100);
      totals.payable += Math.round(invoice.providerPayout * 100);
    }
  }
  for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] /= 100;
  return totals;
}
