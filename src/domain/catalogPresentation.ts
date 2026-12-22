import { formatThb } from './seasonRules';
import type {
  CatalogOffering,
  PropertyComplex,
  ProjectDistanceItem,
} from '../types';

export function publishedPrice(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

export function recommendationShelf(
  rows: CatalogOffering[],
  savedIds: string[],
  region: string,
) {
  const eligible = rows.filter(
    (o) =>
      o.destinationId === region &&
      o.approvalStatus === 'approved' &&
      publishedPrice(o.priceAmount) &&
      /^(https:\/\/|\/(?!\/))/.test(o.image),
  );
  const saved = new Set(savedIds);
  const interests = new Set(
    eligible.filter((o) => saved.has('offer-' + o.id)).map((o) => o.verticalId),
  );
  const ranked = eligible
    .filter((o) => !saved.has('offer-' + o.id))
    .sort(
      (a, b) =>
        Number(interests.has(b.verticalId)) -
          Number(interests.has(a.verticalId)) ||
        (b.featuredPriority || 0) - (a.featuredPriority || 0),
    );
  // Up to six cards, at most two per vertical, so the rail stays varied but
  // still fills a 390 px phone with a scrolling shelf of real offers.
  const perVertical = new Map<string, number>();
  const picks = ranked
    .filter((o) => {
      const n = perVertical.get(o.verticalId) || 0;
      perVertical.set(o.verticalId, n + 1);
      return n < 2;
    })
    .slice(0, 6);
  return { picks, interests };
}

export function publicReviews<T extends {sample?: boolean}>(reviews: T[]): T[] {
  return reviews.filter(review => review.sample !== true);
}

/** Average rating and review count per listing, keyed `targetType:targetId`. */
export function ratingIndex(
  reviews: { targetType: string; targetId: string; rating: number; sample?: boolean }[],
) {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const r of publicReviews(reviews)) {
    if (!Number.isFinite(r.rating) || r.rating <= 0) continue;
    const key = `${r.targetType}:${r.targetId}`;
    const prior = totals.get(key) ?? { sum: 0, count: 0 };
    totals.set(key, { sum: prior.sum + r.rating, count: prior.count + 1 });
  }
  const index = new Map<string, { avg: number; count: number }>();
  for (const [key, v] of totals) index.set(key, { avg: v.sum / v.count, count: v.count });
  return index;
}

export function validPoint(
  p?: { lat?: number; lng?: number } | null,
): p is { lat: number; lng: number } {
  return (
    !!p &&
    typeof p.lat === 'number' &&
    typeof p.lng === 'number' &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180 &&
    (p.lat !== 0 || p.lng !== 0)
  );
}

export function mapRoute(
  project: Pick<PropertyComplex, 'coordinates' | 'googleMapsUri'>,
) {
  if (validPoint(project.coordinates))
    return (
      'https://www.google.com/maps/dir/?api=1&destination=' +
      encodeURIComponent(
        project.coordinates.lat + ',' + project.coordinates.lng,
      )
    );
  if (!project.googleMapsUri) return;
  try {
    const u = new URL(project.googleMapsUri);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return;
    if (
      u.hostname === 'maps.app.goo.gl' ||
      u.hostname === 'maps.google.com' ||
      (['www.google.com', 'google.com', 'www.google.co.th'].includes(
        u.hostname,
      ) &&
        /^\/maps(\/|$)/.test(u.pathname))
    )
      return u.href;
  } catch {}
}

export function landmarkDetails(d: ProjectDistanceItem, ru: boolean) {
  const distance =
    Number.isFinite(d.distanceKm) && d.distanceKm >= 0
      ? d.distanceKm + (ru ? ' км' : ' km')
      : '';
  const minutes = publishedPrice(d.walkMinutes)
    ? d.walkMinutes + (ru ? ' мин пешком' : ' min walk')
    : publishedPrice(d.driveMinutes)
      ? d.driveMinutes + (ru ? ' мин на машине' : ' min drive')
      : '';
  return [distance, minutes].filter(Boolean).join(' · ');
}

export function stayDisplayPrice(
  quote: { totalUsd: number; totalThb?: number },
  currency: string,
  formatUsd: (value: number) => string,
) {
  return currency === 'THB' && publishedPrice(quote.totalThb)
    ? formatThb(quote.totalThb)
    : formatUsd(quote.totalUsd);
}
