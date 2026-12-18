import list from '../data/managedHomes.json';
import { homes } from '../data/bangGuide';
import type { Stock } from './managedStock';

export const managed = list.map((unit) => ({
  ...unit,
  item: homes.find((h) => h.id === unit.project)!,
}));

export type ManagedHome = (typeof managed)[number];

export function configuredHomes(stock: Stock) {
  return managed.map((unit) => {
    const p = stock[unit.id]?.profile;
    if (!p) return unit;
    return {
      ...unit,
      ...p,
      images: p.cover != null ? [p.cover, ...unit.images.filter((n) => n !== p.cover)] : unit.images,
    } as typeof unit;
  });
}
