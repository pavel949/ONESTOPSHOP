export const photos: Record<string, string> = {
  clean:'c03', deep:'c16', cleaning:'c03',
  // Scenes for offers that name a model: no other model is recognisable in them.
  // Unsplash: Trương Tuyết Ly (p18), Sergio Aguirre (p19), Sergei Bezzubov (p20), Rhodi Lopez (p21).
  rental:'p18', scooter:'p19', motorbike:'p20', basket:'p21',
  bouquet:'p12', nanny:'c07', ac_repair:'c05',
  ac_clean:'c05', ac_install:'c05', pest:'c15', care:'c17', chef:'c19',
  tutor:'c21', transfer:'p02', driver:'p02', fast:'c24', border:'c02', visa:'c02', dtv:'c02',
  legal:'c04', contract:'c04', tax:'c06', accounts:'c06', company:'c06', boi:'c06',
  restaurants: 'c10',
  cars: 'p18',
  bikes: 'p19',
  flowers: 'p12',
  bouquets: 'p14',
  baskets: 'p21',
  scooters: 'p19',
  motorbikes: 'p20',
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
    { length: prefix === 'c' ? 25 : 22 },
    (_, i) => prefix + String(i).padStart(2, '0'),
  ),
);
export const photoFor = (id: string, parent: string) =>
  Object.hasOwn(photos, id)
    ? id
    : Object.hasOwn(photos, parent)
      ? parent
      : id;
