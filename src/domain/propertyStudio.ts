import { validPoint } from './catalogPresentation';

// Empty numeric inputs are NaN, restored draft values may be null.
export function studioLocation(lat: number, lng: number) {
  const blank = (n: number) => n == null || Number.isNaN(n);
  if (blank(lat) && blank(lng)) return undefined;
  const point = {lat, lng};
  return validPoint(point) ? point : null;
}

export function checkedCoordinates(point: {lat: number; lng: number}) {
  if (!validPoint(point)) throw new Error('Invalid property coordinates');
  return {lat: point.lat, lng: point.lng};
}

import type { StudioUnitDraft } from '../components/AdminPropertyStudioModal';

export function propertyDraftKey(uid: string | undefined, destination: string, admin: boolean) {
  return uid && destination ? JSON.stringify(['property-studio-v1', uid, destination, admin]) : '';
}

export function isListingPhoto(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

// Deleting a row leaves gaps in the original numbering. Never reuse a surviving
// home's code, including the 32-character limit applied by propertyBodies.
export function nextStudioCode(units: Pick<StudioUnitDraft,'unitCode'>[], source?: string) {
  const used = new Set(units.map(unit=>unit.unitCode?.trim().toLowerCase()));
  for (let n = units.length + 1; ; n++) {
    const suffix = '-' + n;
    const code = (source?.trim() || 'U').slice(0, 32 - suffix.length) + suffix;
    if (!used.has(code.toLowerCase())) return code;
  }
}

export type StudioUnitProblem = 'code' | 'duplicate' | 'name' | 'area' | 'count' | 'nightly' | 'monthly' | 'bedrooms' | 'bathrooms' | 'guests' | 'sale';

/** The first unit that cannot be saved and the exact field to fix. */
export function studioUnitProblem(units: StudioUnitDraft[], nightly: boolean, monthly: boolean, sale: boolean, allowRentalOnly = false): {index: number; field: StudioUnitProblem} | null {
  const seen = new Set<string>();
  const validPrice = (n: number, max: number) => Number.isFinite(n) && n > 0 && n <= max;
  const whole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  for (const [index, u] of units.entries()) {
    const bad = (field: StudioUnitProblem) => ({index, field});
    if ((u.unitCode?.length ?? 0)>32 || (u.building?.length ?? 0)>64) return bad('code');
    const code = u.unitCode?.trim().toLowerCase();
    if (code) {
      const key = JSON.stringify([u.building?.trim().toLowerCase() || '', code]);
      if (seen.has(key)) return bad('duplicate');
      seen.add(key);
    }
    if (u.name.trim().length < 2 || u.name.trim().length > 120) return bad('name');
    if (!Number.isFinite(u.areaSqm) || u.areaSqm < 1 || u.areaSqm > 100000) return bad('area');
    if (!whole(u.availableCount ?? 1, 0, 5000)) return bad('count');
    if (!whole(u.bedrooms, 0, 50)) return bad('bedrooms');
    if (!whole(u.bathrooms, 1, 50)) return bad('bathrooms');
    if (u.maxGuests !== undefined && !whole(u.maxGuests, 1, 100)) return bad('guests');
    if (nightly && !validPrice(u.pricePerNight, 250000)) return bad('nightly');
    if (monthly && !validPrice(u.pricePerMonth, 2000000)) return bad('monthly');
    if (sale && !(allowRentalOnly && (nightly || monthly) && u.salePrice === 0) && !validPrice(u.salePrice, 500000000)) return bad('sale');
  }
  return null;
}

export function invalidStudioUnit(...args: Parameters<typeof studioUnitProblem>) {
  return studioUnitProblem(...args)?.index ?? -1;
}

/** New units use positional identifiers until Firestore assigns permanent ones. */
export function removeCalendarUnit<T extends object>(
  units: Pick<StudioUnitDraft, 'id'>[], index: number,
  overrides: (T & {unitId?:string;parentId?:string})[],
) {
  const removed = units[index].id || `unit_${index}`;
  const shifted = new Map<string,string>();
  units.forEach((u, i) => {
    if (i > index && !u.id) shifted.set(`unit_${i}`, `unit_${i - 1}`);
  });
  return overrides.filter(o => o.unitId !== removed).map(o => {
    const row = {...o, ...(o.unitId && shifted.has(o.unitId) ? {unitId: shifted.get(o.unitId)} : {})};
    if (row.parentId === removed) delete row.parentId;
    else if (row.parentId && shifted.has(row.parentId)) row.parentId = shifted.get(row.parentId);
    return row;
  });
}

import { areaKey, areaLabel, districts } from './areaNames';

/** Use the destination's editable district registry. Phuket also has a shared canonical dictionary. */
export function propertyDistrictChoices(destinationId: string, configured: readonly string[]) {
  const known = destinationId === 'phuket' ? districts.filter(d => d.id !== 'Island-wide') : [];
  const rows = [...configured, ...known.map(d => d.id)];
  const unique = new Map<string,string>();
  for (const raw of rows) {
    const value = raw.trim(); if (!value) continue;
    const canonical = known.find(d => areaKey(d.id) === areaKey(value))?.id ?? value;
    const key = areaKey(canonical);
    if (!unique.has(key)) unique.set(key, canonical);
  }
  return [...unique.values()];
}
export function propertyDistrict(value: string, choices: readonly string[], legacy?: string) {
  return choices.find(d => areaKey(d) === areaKey(value)) ?? (legacy && value === legacy ? legacy : '');
}
export const displayPropertyDistrict = areaLabel;
export function eligiblePropertyParent(project: {destinationId: string; approvalStatus: string; listingScope?: string}, destinationId: string) {
  return project.destinationId === destinationId && project.approvalStatus === 'approved' &&
    project.listingScope !== 'standalone';
}
export function duplicatePropertyIdentity(projects: readonly {id:string;destinationId:string;propertyCode?:string;title:string;area:string;listingScope?:string}[], destinationId:string, code:string,title:string,area:string,scope:string,editingId?:string) {
  const norm = (s: string) => s.trim().normalize('NFKC').toLowerCase();
  return projects.find(p => p.destinationId===destinationId && p.id!==editingId &&
    ((p.propertyCode && norm(p.propertyCode)===norm(code)) ||
      (!editingId && scope!=='standalone' && p.listingScope!=='standalone' && norm(p.title)===norm(title) && areaKey(p.area)===areaKey(area))));
}

/** An explicitly empty registry is not a request to restore removed defaults.
 * Existing selections remain editable even after the dictionary changes. */
export function propertyAmenityChoices(configured: readonly string[] | undefined, defaults: readonly string[], selected: readonly string[]) {
 return [...new Set([...(configured ?? defaults), ...selected])];
}
type PropertyClassChoice = {id:string;labelEn:string;labelRu:string};
const structuralClasses: PropertyClassChoice[] = [
 {id:'hotel',labelEn:'Hotel',labelRu:'Отель'},
 {id:'condo',labelEn:'Condominium',labelRu:'Кондоминиум'},
 {id:'villa',labelEn:'Private Villa',labelRu:'Вилла'},
 {id:'resort',labelEn:'Resort Complex',labelRu:'Курортный комплекс'},
];
const optionalClasses: PropertyClassChoice[] = [
 {id:'serviced_apartment',labelEn:'Serviced Residence',labelRu:'Сервисные апартаменты'},
 {id:'townhouse',labelEn:'Townhouse',labelRu:'Таунхаус'},
 {id:'land',labelEn:'Land Plot',labelRu:'Земельный участок'},
];
export function propertyClassChoices(configured: readonly PropertyClassChoice[] | undefined, selected: string) {
 const byId=new Map<string,PropertyClassChoice>();
 for(const row of [...(configured??[...structuralClasses,...optionalClasses]),...structuralClasses]) if(!byId.has(row.id))byId.set(row.id,row);
 if(selected&&!byId.has(selected))byId.set(selected,{id:selected,labelEn:selected,labelRu:selected});
 return [...byId.values()];
}
