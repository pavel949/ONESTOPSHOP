export const photos: Record<string, string> = {
  restaurants: 'c10',
  cars: 'p00',
  bikes: 'p04',
  flowers: 'p12',
  bouquets: 'p14',
  baskets: 'p15',
  scooters: 'p07',
  motorbikes: 'p06',
  travel: 'c01',
  airport: 'c24',
  visas: 'c02',
  home: 'c03',
  law: 'c04',
  repairs: 'c05',
  business: 'c06',
  family: 'c07',
  sea_programs: 'p08',
  islands: 'c08',
  shows_events: 'c09',
  food_culture: 'c10',
  wellness_nature: 'c11',
  nature: 'c12',
  golf: 'c13',
  diving: 'c14',
  rent_short: 'c15',
  rent_long: 'c16',
  buy: 'c17',
  all: 'c15',
  new_builds: 'c17',
  developers: 'c18',
  resale: 'c16',
  food: 'c19',
  garden: 'c20',
  education: 'c21',
  'Private Yachts': 'p09',
  'Sailing Catamarans': 'p08',
  'Island Excursions': 'p11',
  'Diving & Snorkeling': 'c14',
  'Private Villa Chef': 'c19',
  'Cooking Classes': 'c10',
  'Golf Tee Times': 'c13',
  'Ethical Sanctuaries': 'c12',
  'Jungle & Waterfall': 'c08',
  'Beach Club Cabanas': 'c22',
  Waterparks: 'c08',
};
export const photoCodes = ['c', 'p'].flatMap((prefix) =>
  Array.from(
    { length: prefix === 'c' ? 25 : 16 },
    (_, i) => prefix + String(i).padStart(2, '0'),
  ),
);
export const photoFor = (id: string, parent: string) =>
  Object.hasOwn(photos, id)
    ? id
    : Object.hasOwn(photos, parent)
      ? parent
      : 'islands';
