import type { BangCard } from '../data/bangTypes';

export const flowerFacets=[
 ['roses','Розы','Roses',/\broses?\b/i],
 ['carnations','Гвоздики','Carnations',/\bcarnations?\b/i],
 ['hydrangea','Гортензия','Hydrangea',/\bhydrangea\b/i],
 ['peonies','Пионы','Peonies',/\bpeonies\b/i],
 ['orchids','Орхидеи','Orchids',/\borchids?\b/i],
 ['tulips','Тюльпаны','Tulips',/\btulips?\b/i],
 ['sunflowers','Подсолнухи','Sunflowers',/\bsunflowers?\b/i],
 ['daisies','Ромашки','Daisies',/\bdaisies\b/i],
 ['thanks','Благодарность','Thank you',/\bthank you\b/i],
 ['just','Без повода','Just because',/\bjust because\b/i],
 ['birthday','День рождения','Birthday',/\bbirthday\b/i],
 ['wedding','Свадьба','Wedding',/\bwedding\b/i],
 ['anniversary','Годовщина','Anniversary',/\banniversary\b/i],
 ['date','Свидание','Date night',/\bdate night\b/i],
] as const

export const occasions = new Set(['birthday','wedding','anniversary','date','just','thanks']);
export function selectFlowers(rows: BangCard[], type: string, ceiling: string, order: string, facets:string[]=[]) {
  const sizes = facets.filter(key=>key.startsWith('size-'));
  const chosen = flowerFacets.filter(([key]) => facets.includes(key));
  const groups = [chosen.filter(([key]) => !occasions.has(key)), chosen.filter(([key]) => occasions.has(key))];
  const selected = rows.filter(row =>
    (!sizes.length || (!!row.bouquetSize && sizes.includes('size-'+row.bouquetSize))) &&
    (!facets.length || ((chosen.length > 0 || sizes.length>0) && groups.every(group => !group.length ||
      group.some(([,,,regex]) => regex.test([...row.tagsEn,...(row.composition||[])].join(' ')))))) &&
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
