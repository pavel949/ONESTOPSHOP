import {areaKey} from '../domain/areaNames';
import {matchesStayType} from '../domain/residenceOffers'
import { facts } from './bangFacts';
import { homes as residences } from './bangHomes';
import { dining } from './bangDining';
import { flowers } from './bangFlowers';
import type { BangCard } from './bangTypes';
import { phuketHomes } from './phuketHomes';
import { developments } from './developments';
import { commonAreas } from './commonAreas';
export const homes = [
  ...residences.map((row) => ({
    ...row,
    project: facts[row.id],
  })),
  ...phuketHomes,
  ...developments,
].map(card => {
  const images = commonAreas(card.id);
  return images.length ? { ...card, images } : card;
});
export const bangGuide = { homes, dining, flowers };
export type Section = keyof typeof bangGuide;
export const reviewedOn = '2026-12-13';
export function includesDistrict(card: BangCard, district: string) {
  return district === 'all' || [card.area ?? 'Bangtao', ...(card.searchAreas ?? [])].some(area => areaKey(area) === areaKey(district));
}

export function districtKeywords(card: BangCard) {
  return [
    card.area,
    ...(card.searchAreas ?? []),
    includesDistrict(card, 'Bangtao') ? 'Банг Тао Банг-Тао Bang Tao Bangtao Бангтао Лаян Layan' : '',
  ].filter(Boolean).join(' ');
}

export function findCards(
  section: Section,
  query = '',
  district = 'all',
  kind = 'all',
) {
  const words = query
    .toLowerCase()
    .normalize('NFKC')
    .split(/[\s,.\/-]+/)
    .filter(Boolean);
  return bangGuide[section].filter((r: BangCard) => {
    if (r.hidden) return false;
    if (!includesDistrict(r, district)) return false;
    if (kind !== 'all' && !matchesStayType(kind.split(','),r.project?.propertyClass ?? 'condo',r.id))
      return false;
    const content = [
      r.id,
      r.project?.developerId,
      ...(r.project?.buildingLabels ?? []),
      'Phuket Пхукет',
      districtKeywords(r),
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
