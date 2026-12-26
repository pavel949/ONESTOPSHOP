import type { ProjectRow } from './projectShowcase';
import managedHomes from '../data/managedHomes.json';
import type { ManagedResale } from './managedResales';

/** A residence guests can rent today: published, open for rent, with a home of ours or a listing in it. */
export const rentable = (row: ProjectRow, region: string) =>
  !!row.visible &&
  row.setting?.rent !== false &&
  !!(row.rent || row.rental || (region === 'phuket' && managedHomes.some((u) => u.project === row.id)));

/** Homes we both rent out and sell: the guest can live in one before deciding to buy it. */
export function stayThenBuy(sales: ManagedResale[], rows: ProjectRow[]) {
  return sales.flatMap((sale) => {
    const home = managedHomes.find((u) => u.id === sale.id && u.project === sale.project);
    const row = rows.find((r) => r.id === sale.project);
    return home && row && rentable(row, 'phuket') ? [{ ...sale, beach: home.beach ?? undefined }] : [];
  });
}
