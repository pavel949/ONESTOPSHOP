import { shownServices, type PhuketService } from '../data/phuketServices';
import { under, pathText, type Path } from './marketTree';
import { SERVICE_GROUPS_META } from '../utils/platformRegistries';
import { matchesStorefront, type ServiceSort } from './storefrontSearch';
export type LocalService = PhuketService;
export function phuketScope(destination: string, category: string) {
  return destination !== 'phuket'
    ? []
    : shownServices().filter((s) => {
        if (category === 'All') return true;
        if (category === 'flowers' || s.path[0].id === 'flowers')
          return category === s.path[0].id;
        if (category.startsWith('group:'))
          return SERVICE_GROUPS_META.some(
            (g) =>
              'group:' + g.id === category && g.categories.includes(s.category),
          );
        return (
          category === s.category &&
          (category !== 'cleaning' || s.path[1].id === 'cleaning')
        );
      });
}
export function localMatches(
  rows: LocalService[],
  filters: {
    trail: string[];
    query: string;
    billing: string;
    team: string;
    car: string;
    maxTHB?: number;
    date: string;
    area: string;
    order: ServiceSort;
    only: boolean;
    ids: string[];
    captions: (path: Path) => string;
  },
) {
  const f = filters;
  // Only live inventory can answer date, district and verified-operator filters.
  if (f.team !== 'all' || f.date || f.area) return [];
  const result = rows.filter((r) => {
    if (!under(r.path, f.trail)) return false;
    if (f.only && !f.ids.includes(r.id)) return false;
    if (
      f.maxTHB !== undefined &&
      (r.price === null || r.price > f.maxTHB + 1e-6)
    )
      return false;
    if (f.billing !== 'all' && r.monthly !== (f.billing === 'monthly'))
      return false;
    if (f.car !== 'all' && !(f.car === 'up_to_5' && r.leaf === 'rental'))
      return false;
    return (
      !f.query ||
      matchesStorefront(
        [
          pathText(r.path),
          f.captions(r.path),
          r.ru,
          r.en,
          r.detailRu,
          r.detailEn,
          'Phuket Пхукет',
        ].join(' '),
        f.query,
      )
    );
  });
  if (f.order !== 'featured')
    result.sort((a, b) =>
      a.price === null
        ? Number(b.price !== null)
        : b.price === null
          ? -1
          : (a.price - b.price) * (f.order === 'price_asc' ? 1 : -1),
    );
  return result;
}
