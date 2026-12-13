import type { CharterListing } from '../types';

export type FleetDraft = Pick<CharterListing, 'category' | 'title' | 'area' | 'description' | 'specs' | 'image'> &
  Record<'pricePerDay' | 'pricePerWeek' | 'capacity', string>;

export function newFleetDraft(row?: CharterListing): FleetDraft {
  return {
    category: row?.category ?? 'car',
    title: row?.title ?? '',
    area: row?.area ?? '',
    description: row?.description ?? '',
    specs: row?.specs ?? '',
    image: row?.image?.startsWith('local://') ? '' : row?.image ?? '',
    pricePerDay: row ? String(row.pricePerDay) : '',
    pricePerWeek: row ? String(row.pricePerWeek) : '',
    capacity: row ? String(row.capacity) : '',
  };
}

export function fleetKey(uid: string, destinationId: string, id?: string) {
  return 'fleet-draft-v1:' + JSON.stringify([uid, destinationId, id ?? null]);
}

export function parseFleetDraft(raw: string | null): FleetDraft | null {
  if (!raw || raw.length > 20000) return null;
  try {
    const data = JSON.parse(raw);
    if (data?.category !== 'car' && data?.category !== 'yacht') return null;
    const draft = newFleetDraft();
    for (const key of Object.keys(draft) as (keyof FleetDraft)[]) {
      if (typeof data[key] !== 'string') return null;
      Object.assign(draft, { [key]: data[key] });
    }
    return draft;
  } catch {
    return null;
  }
}

export function validFleetImage(value: string) {
  if (!value) return true;
  if (value.length > 500 || !/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && !/\s/.test(value);
  } catch {
    return false;
  }
}

export function fleetDetailsValid(draft: FleetDraft) {
  const { category, title, area, specs, description } = draft;
  return (category === 'car' || category === 'yacht') &&
    title.trim().length >= 2 && title.trim().length <= 160 &&
    area.trim().length > 0 && area.trim().length <= 80 &&
    specs.trim().length > 0 && specs.trim().length <= 200 &&
    description.trim().length > 0 && description.trim().length <= 2000;
}

export function buildFleetListing(draft: FleetDraft, destinationId: string) {
  const whole = (n: string, max: number) => /^\d+$/.test(n) && Number(n) > 0 && Number(n) <= max;
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(destinationId) || !fleetDetailsValid(draft) ||
      !whole(draft.capacity, 200) || !whole(draft.pricePerDay, 250000) ||
      !whole(draft.pricePerWeek, 2000000) || !validFleetImage(draft.image.trim())) return null;
  return {
    destinationId,
    category: draft.category,
    title: draft.title.trim(),
    area: draft.area.trim(),
    specs: draft.specs.trim(),
    description: draft.description.trim(),
    image: draft.image.trim(),
    capacity: Number(draft.capacity),
    pricePerDay: Number(draft.pricePerDay),
    pricePerWeek: Number(draft.pricePerWeek),
  };
}
