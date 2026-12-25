export const photos: Record<string, string> = {
  clean:'c03', deep:'c16', cleaning:'c03', 
  bouquet:'p12', nanny:'c07', ac_repair:'c05',
  ac_clean:'c05', ac_install:'c05', pest:'c15', care:'c17', chef:'c19',
  tutor:'c21', transfer:'p02', driver:'p02', fast:'c24', border:'c02', visa:'c02', dtv:'c02',
  legal:'c04', contract:'c04', tax:'c06', accounts:'c06', company:'c06', boi:'c06',
  restaurants: 'c10',
  cars: 'p00',
  bikes: 'p04',
  flowers: 'p12',
  bouquets: 'p14',
  baskets: 'p15',
  scooters: 'p07',
  motorbikes: 'p06',
  travel: 'c01',
  airport: 'c01',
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

  'Beach Club Cabanas': 'c15',

};
export const photoCodes = ['c', 'p'].flatMap((prefix) =>
  Array.from(
    { length: prefix === 'c' ? 25 : 18 },
    (_, i) => prefix + String(i).padStart(2, '0'),
  ),
);
/** Offers that name a model or an exact arrangement. A stock photo of another one would mislead, so they lead with a drawing until the supplier sends a real photo. */
export const NAMED = new Set(['rental', 'scooter', 'motorbike', 'basket']);
export const photoFor = (id: string, parent: string) =>
  NAMED.has(id) || Object.hasOwn(photos, id)
    ? id
    : Object.hasOwn(photos, parent)
      ? parent
      : id;
