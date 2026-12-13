import type { BangCard } from './bangTypes';

// Per-file originals are indexed in public/bang/homes/sources.json.
// Coordinates come from each developer's linked Google Maps place pin, not the viewport centre.
// No prices or availability are implied by project-level reference material.
function gallery(project: 'heritage' | 'legendary' | 'base') {
  return Array.from(
    { length: 8 },
    (_, i) => `/bang/homes/${project}-${i + 1}.webp`,
  );
}

export const homes: BangCard[] = [
  {
    area:'Bangtao',
    id: 'the-title-heritage-bang-tao',
    name: 'The Title Heritage Bang-Tao',
    address: 'Boat Avenue area, Choeng Thale, Thalang, Phuket 83110',
    lat: 7.9924942,
    lng: 98.3063553,
    description:
      'Рядом с магазинами и ресторанами Boat Avenue — семь семиэтажных корпусов. В них 789 квартир с одной, двумя или тремя спальнями. В проекте есть коворкинг, бассейн с дорожками и бассейн на крыше. В галерее — визуализации застройщика.',
    en: 'Close to the shops and restaurants of Boat Avenue, seven buildings of seven storeys each house 789 apartments with one to three bedrooms. Plans include a coworking lounge, a lap pool and a rooftop pool. The gallery shows developer renderings.',
    tags: [
      '32–174 м²',
      '1–3 спальни',
      'Бассейн на крыше',
      'Коворкинг',
      'Фитнес',
      'Онсэн',
    ],
    tagsEn: [
      '32–174 m²',
      '1–3 bedrooms',
      'Rooftop pool',
      'Coworking',
      'Gym',
      'Onsen',
    ],
    images: gallery('heritage'),
    source: 'https://thetitleresidence.com/condominium/heritagebang-tao/',
    sources: [
      'https://maps.app.goo.gl/ZnqE7Dto92mNYX1r9',
      'https://www.terrabkk.com/en/projects/show/36946',
      'https://www.ddproperty.com/%E0%B9%82%E0%B8%84%E0%B8%A3%E0%B8%87%E0%B8%81%E0%B8%B2%E0%B8%A3/11985-the-title-heritage-bangtao',
    ],
  },
  {
    area:'Bangtao',
    id: 'the-title-legendary-bang-tao',
    name: 'The Title Legendary Bang-Tao',
    address: '154 Soi Cherngtalay 14, Choeng Thale, Thalang, Phuket 83110',
    lat: 7.9897149,
    lng: 98.2953286,
    description:
      'От комплекса до пляжа Банг-Тао около 700 м по данным застройщика. В девяти семиэтажных корпусах 637 квартир — студии и квартиры с одной или двумя спальнями. Есть детский клуб, фитнес-зал и зал для бокса. В галерее — визуализации и фотографии демонстрационных квартир.',
    en: 'The developer places the project about 700 m from Bang Tao Beach. Nine seven-storey buildings contain 637 homes ranging from studios to two-bedroom apartments. Amenities include a kids’ club, fitness centre and boxing gym. Gallery images include renderings and show apartments.',
    tags: [
      '31–94 м²',
      'Студии и квартиры с 1–2 спальнями',
      'Бассейн',
      'Детский клуб',
      'Зал для бокса',
      'Онсэн',
    ],
    tagsEn: [
      '31–94 m²',
      'Studio to 2 bedrooms',
      'Pool',
      'Kids’ club',
      'Boxing gym',
      'Onsen',
    ],
    images: gallery('legendary'),
    source: 'https://thetitleresidence.com/condominium/legendarybang-tao/',
    sources: [
      'https://maps.app.goo.gl/18UuAN3DX3LBHJkx5',
      'https://phuket.pro/en/project/the-title-legendary/',
      'https://finethailiving.com/property/the-title-legendary-bang-tao/',
    ],
  },
  {
    area:'Bangtao',
    id: 'the-base-cherngtalay',
    name: 'THE BASE Cherngtalay',
    address: '310 Bandon-Cherngtalay Road, Choeng Thale, Thalang, Phuket 83110',
    lat: 7.9965626,
    lng: 98.309385,
    description:
      'В двух восьмиэтажных корпусах Sansiri — 341 квартира с одной или двумя спальнями. До Boat Avenue около 700 м, до пляжа Банг-Тао — 2,6 км. На территории есть площадка для питомцев. Если едете с животным, заранее согласуйте это с собственником квартиры. В галерее — материалы застройщика.',
    en: 'Sansiri’s two eight-storey buildings have 341 one- and two-bedroom apartments. Boat Avenue is about 700 m away and Bang Tao Beach is 2.6 km away. The complex has a pet park. Check the individual owner’s pet policy before renting. The gallery uses developer imagery.',
    tags: [
      '27–63 м²',
      '1–2 спальни',
      'Площадка для питомцев',
      'Бассейн',
      'Коворкинг',
      'Онсэн',
    ],
    tagsEn: [
      '27–63 m²',
      '1–2 bedrooms',
      'Pet park',
      'Pool',
      'Coworking',
      'Onsen',
    ],
    images: gallery('base'),
    source: 'https://www.sansiri.com/condominium/thebase-cherng-talay/en',
    sources: [
      'https://maps.app.goo.gl/LfArQawJmUZh7ZF4A',
      'https://www.9asset.com/en/condo-project/the-base-cherngtalay-470328',
      'https://phuket.pro/th/project/the-base-cherngtalay/',
    ],
  },
];
