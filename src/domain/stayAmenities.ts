/** Amenity groups a guest can filter by. Listings keep free tags; every group recognises its spellings. */
export const STAY_AMENITIES = [
  { id: 'pool', ru: 'Бассейн', en: 'Pool', match: /бассейн|\bpool\b/i, not: /без бассейна|no pool|fence|защита/i },
  { id: 'beach', ru: 'Выход к пляжу', en: 'Beach access', match: /beachfront|beach (club )?access|private beach|выход на пляж|у пляжа/i },
  { id: 'sea', ru: 'Вид на море', en: 'Sea view', match: /sea view|ocean view|sea \/|вид на море/i },
  { id: 'wifi', ru: 'Wi-Fi', en: 'Wi-Fi', match: /wi-?fi|fiber|интернет/i },
  { id: 'kitchen', ru: 'Кухня', en: 'Kitchen', match: /kitchen|кухня/i },
  { id: 'washer', ru: 'Стиральная машина', en: 'Washer', match: /washer|laundry|стиральн|прачечн/i },
  { id: 'ac', ru: 'Кондиционер', en: 'Air conditioning', match: /air condition|кондиционер/i },
  { id: 'desk', ru: 'Рабочее место', en: 'Workspace', match: /work ?desk|workspace|co-?working|рабоч|коворкинг/i },
  { id: 'gym', ru: 'Спортзал', en: 'Gym', match: /\bgym\b|fitness|спортзал|фитнес|тренажёр/i },
  { id: 'parking', ru: 'Парковка', en: 'Parking', match: /parking|парковк/i },
  { id: 'kids', ru: 'Для детей', en: 'For children', match: /kids|child|playground|детск/i },
  { id: 'pets', ru: 'Можно с питомцем', en: 'Pets allowed', match: /pet friendly|pets allowed|с питомц|с животн/i },
] as const;
export type StayAmenity = (typeof STAY_AMENITIES)[number]['id'];

const rule = (id: string) => STAY_AMENITIES.find((a) => a.id === id);

export function hasAmenity(tags: readonly string[], id: string) {
  const a = rule(id);
  return !!a && tags.some((tag) => a.match.test(tag) && !('not' in a && a.not.test(tag)));
}
/** Every chosen amenity must be present: each choice narrows the list, as on other booking sites. */
export const hasAmenities = (tags: readonly string[], ids: readonly string[]) => ids.every((id) => hasAmenity(tags, id));

export const readAmenities = (raw: string | null | undefined): StayAmenity[] =>
  [...new Set((raw || '').split(','))].filter((id): id is StayAmenity => !!rule(id));
