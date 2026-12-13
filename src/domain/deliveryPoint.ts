/** Precise, user-selected coordinates only. Do not infer a destination from a map viewport. */
export interface DeliveryPoint {
  lat: number;
  lng: number;
}
export function isDeliveryPoint(value: unknown): value is DeliveryPoint {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { lat, lng } = value as DeliveryPoint;
  return (
    Object.keys(value).length === 2 &&
    Object.hasOwn(value, 'lat') &&
    Object.hasOwn(value, 'lng') &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}
const number = '[+-]?(?:[0-9]+(?:\\.[0-9]+)?|\\.[0-9]+)';
const pair = new RegExp('^(' + number + ')\\s*[,;]\\s*(' + number + ')$');
const pin = new RegExp('!3d(' + number + ')!4d(' + number + ')(?=!|$)');
export function parseDeliveryPoint(text: string): DeliveryPoint | undefined {
  if (text.length > 4096) return;
  let value = text.trim();
  let match = pair.exec(value);
  if (!match) {
    try {
      const url = new URL(value);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.port ||
        !/^(?:(?:www|maps)\.)?google\.(?:com|co\.th|co\.uk|co\.id|ru|de|fr|es|it|com\.au)$/.test(
          url.hostname,
        ) ||
        !(
          url.hostname.startsWith('maps.') ||
          /^\/maps(?:\/|$)/.test(url.pathname)
        )
      )
        return;
      const path = decodeURIComponent(url.pathname);
      if (url.searchParams.has('destination'))
        value = url.searchParams.get('destination')!;
      else if (url.searchParams.has('query'))
        value = url.searchParams.get('query')!;
      else if (url.searchParams.has('q')) value = url.searchParams.get('q')!;
      else {
        const location = pin.exec(path);
        value = location
          ? location[1] + ',' + location[2]
          : (path.match(/^\/maps\/(?:place|search)\/([^/]+)/)?.[1] ?? '');
      }
      match = pair.exec(value.trim());
    } catch {
      return;
    }
  }
  if (!match) return;
  const point = { lat: Number(match[1]), lng: Number(match[2]) };
  return isDeliveryPoint(point) ? point : undefined;
}
export function mapUrl(point: DeliveryPoint): string {
  if (!isDeliveryPoint(point)) throw new TypeError('Invalid delivery point');
  return (
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent(point.lat + ',' + point.lng)
  );
}
