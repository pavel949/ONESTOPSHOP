import type { BangCard } from '../data/bangTypes';

export function selectFlowers(rows: BangCard[], type: string, ceiling: string, order: string) {
  const selected = rows.filter(row =>
    (!type || row.productType === type) &&
    (!ceiling || (row.priceTHB != null && row.priceTHB <= Number(ceiling))));
  if (order) selected.sort((a,b) => {
    if (a.priceTHB == null) return b.priceTHB == null ? 0 : 1;
    if (b.priceTHB == null) return -1;
    return (order === 'desc' ? -1 : 1) * (a.priceTHB - b.priceTHB);
  });
  return selected;
}

export function validFlowerRequest(date: string, area: string, today: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today &&
    new Date(date+'T00:00:00Z').toJSON()?.slice(0,10) === date && area.trim().length >= 2;
}
