import { facts } from './bangFacts';
import { homes as residences } from './bangHomes';
import { dining } from './bangDining';
import { flowers } from './bangFlowers';
import type { BangCard } from './bangTypes';
export const homes = residences.map((row) => ({
  ...row,
  project: facts[row.id],
}));
export const bangGuide = { homes, dining, flowers };
export type Section = keyof typeof bangGuide;
export const reviewedOn = '2026-12-13';
export function findCards(section: Section, query = '') {
  const words = query
    .toLowerCase()
    .normalize('NFKC')
    .split(/[\s,.-]+/)
    .filter(Boolean);
  return bangGuide[section].filter((r) => {
    const content = [
      'Phuket Пхукет Банг Тао Bang Tao Bangtao Бангтао',
      r.name,
      r.address,
      r.supplier,
      r.project?.developerOrBrand,
      r.openingHours,
      ...(r.cuisine || []),
      ...(r.composition || []),
      ...(r.project?.amenities || []),
      ...(r.project?.amenitiesEn || []),
      ...(r.project?.nearby || []),
      ...(r.project?.nearbyEn || []),
      r.description,
      r.en,
      ...r.tags,
      ...r.tagsEn,
    ]
      .join(' ')
      .toLowerCase()
      .normalize('NFKC');
    return words.every((w) => content.includes(w));
  });
}
export function addressOf(r: BangCard) {
  const name = r.supplier || r.name;
  return r.address.toLowerCase().includes(name.toLowerCase())
    ? r.address
    : name + ', ' + r.address;
}
export function directions(r: BangCard) {
  const query =
    r.lat != null && r.lng != null ? `${r.lat},${r.lng}` : addressOf(r);
  return (
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent(query)
  );
}
