import { title } from './bangFacts';
import type { BangCard, ProjectFacts } from './bangTypes';
const gallery = (name: string, n = 8) =>
  Array.from(
    { length: n },
    (_, i) => '/bang/homes/' + name + '-' + (i + 1) + '.webp',
  );
const capri =
  'https://capri-residence.com/uploads/images/2024-04/Capri-Residence_brochure.pdf';
const serenity =
  'https://thetitleresidence.com/wp-content/uploads/2024/02/The-Tital-E-Brochure-Serenity-2024.pdf';
const lay = 'https://layantararesort.com/';
const ocean = 'https://www.mbkg.co.th/en/condos/62/oceanstone-condominium';
export const phuketHomes: (BangCard & { project: ProjectFacts })[] = [
  {
    id: 'capri-residence-bang-tao',
    name: 'Capri Residence Bang Tao',
    area: 'Bangtao',
    address: 'Soi Bangtao 4/2, Choeng Thale, Thalang, Phuket 83110',
    lat: 7.983717,
    lng: 98.297771,
    description:
      'Три восьмиэтажных корпуса окружают зелёный двор с длинным бассейном. По данным застройщика, до пляжа Банг-Тао около 850 м. По дороге к пляжу есть магазины. В галерее — визуализации проекта.',
    en: 'Three eight-storey wings face a landscaped courtyard and a long swimming pool. The project puts Bang Tao Beach about 850 m away. Shops line the road towards the beach. The gallery shows project renderings.',
    tags: ['35–75 м²', '1–2 спальни', 'Бассейн 1 798 м²', 'Банг-Тао'],
    tagsEn: ['35–75 m²', '1–2 bedrooms', '1,798 m² pool', 'Bang Tao'],
    images: gallery('capri'),
    source: capri,
    project: {
      developerId: 'fantasea-plus',
      developerOrBrand: 'Fantasea Plus',
      developerWebsite: 'https://capri-residence.com/',
      developerDescription:
        'В брошюре Capri застройщиком указана Fantasea Plus. У компании также есть жилые проекты в Камале.',
      developerDescriptionEn:
        'The Capri brochure identifies Fantasea Plus as developer. Its residential portfolio also includes projects in Kamala.',
      specifications: { totalUnits: 231, buildings: 3, floors: 8 },
      buildingLabels: ['A', 'B', 'C'],
      minAreaSqm: 35,
      maxAreaSqm: 75,
      bedroomRange: [1, 2],
      amenities: [
        'Бассейн во дворе',
        'Фитнес-зал',
        'Детская зона',
        'Лобби и стойка регистрации',
        'Парковка на 75 машин',
        'Охрана и видеонаблюдение',
      ],
      amenitiesEn: [
        'Courtyard pool',
        'Fitness room',
        'Children’s area',
        'Lobby and reception',
        '75 parking spaces',
        'Security and CCTV',
      ],
      nearby: ['Пляж Банг-Тао', 'Сурин', 'Boat Avenue', 'Porto de Phuket'],
      nearbyEn: ['Bang Tao Beach', 'Surin', 'Boat Avenue', 'Porto de Phuket'],
      details: [
        {
          ru: 'У корпуса и планировки могут быть одинаковые обозначения. В комплексе три секции — A, B и C. Уточните секцию по документам квартиры. Планировка C — квартира с одной спальней площадью 35 м². Планировки B и A — квартиры с двумя спальнями площадью 70 м² и 75 м² соответственно. В квартирах с двумя спальнями есть кухня, обеденная зона и место для стирки.',
          en: 'Project materials identify sections A, B and C. Check the section against the unit documents. Type C has one bedroom and 35 m². Types B and A have two bedrooms at 70 and 75 m² respectively, with a kitchen, dining and laundry areas.',
        },
        {
          ru: 'Площадь участка — 6 497 м². Застройщик отвёл 7 038 м² под общие зоны. Площадь бассейна — 1 798 м².',
          en: 'The site covers 6,497 m². The brochure lists 7,038 m² of common areas and 1,798 m² of pool space.',
        },
      ],
      sources: [
        capri,
        'https://capri-residence.com/',
        'https://novasia.estate/en/projects/capri-residences/',
        'https://capri-residences.com/',
      ],
    },
  },
  {
    id: 'the-title-serenity-naiyang',
    name: 'The Title Serenity Naiyang',
    area: 'Nai Yang',
    address: 'Soi Naiyang 2, Sakhu, Thalang, Phuket 83110',
    lat: 8.092638,
    lng: 98.302548,
    description:
      'Комплекс в Най-Янге на северо-западе Пхукета. Шесть жилых корпусов окружают двор с бассейнами. Клубный дом и многоуровневая парковка расположены в отдельных зданиях. В галерее — визуализации, а в конце — генплан и карта района.',
    en: 'A condominium in Nai Yang in north-west Phuket. Six residential blocks surround a pool courtyard, with a separate clubhouse and parking structure. Renderings are followed by a master plan and an area view.',
    tags: ['Най-Янг', '26–123 м²', '1–3 спальни', 'Коворкинг'],
    tagsEn: ['Nai Yang', '26–123 m²', '1–3 bedrooms', 'Coworking'],
    images: gallery('serenity'),
    source: 'https://thetitleresidence.com/condominium/serenity-naiyang/',
    project: {
      ...title,
      specifications: { totalUnits: 814, buildings: 6, floors: 7 },
      buildingLabels: ['A', 'B', 'C', 'D', 'E', 'F'],
      minAreaSqm: 26,
      maxAreaSqm: 123,
      bedroomRange: [1, 3],
      amenities: [
        'Бассейн с дорожками',
        'Неглубокий бассейн',
        'Джакузи и гидротерапия',
        'Бар у бассейна',
        'Бассейн на крыше',
        'Зона барбекю',
        'Лужайка для йоги',
        'Игровая площадка и скалодром',
        'Кинотеатр и караоке',
        'Коворкинг и бизнес-гостиная',
        'Прачечная',
        'Отдельная парковка',
      ],
      amenitiesEn: [
        'Lap pool',
        'Shallow pool',
        'Jacuzzi and hydrotherapy',
        'Pool bar',
        'Sky pool',
        'BBQ area',
        'Yoga lawn',
        'Playground and climbing wall',
        'Theatre and karaoke',
        'Coworking and business lounge',
        'Laundry',
        'Separate parking structure',
      ],
      nearby: [
        'Пляж Най-Янг',
        'Национальный парк Сиринат',
        'Международный аэропорт Пхукета',
      ],
      nearbyEn: [
        'Nai Yang Beach',
        'Sirinat National Park',
        'Phuket International Airport',
      ],
      details: [
        {
          ru: 'Площадь квартир с одной спальней — 26–39 м², с двумя — 56–65 м², с тремя — 112–123 м². Из 22 053 м² участка больше 3 750 м² отведено под зелёные зоны.',
          en: 'One bedroom spans 26–39 m², two bedrooms 56–65 m² and three bedrooms 112–123 m². The 22,053 m² site includes over 3,750 m² of green space.',
        },
      ],
      sources: [
        serenity,
        'https://maps.app.goo.gl/J2hhbxqrqR785YVH7',
        'https://investor.rhombho.co.th/en/corporate-info/general-information',
      ],
    },
  },
  {
    id: 'oceanstone-laguna',
    name: 'Oceanstone Phuket',
    area: 'Bangtao',
    address: 'Soi Cherngtalay 16, Choeng Thale, Thalang, Phuket 83110',
    lat: 7.9968838,
    lng: 98.2996683,
    description:
      'Семиэтажный комплекс у въезда в Laguna Phuket построили в 2017 году. Один бассейн находится во дворе, второй — на крыше рядом с открытой террасой. До магазинов и ресторанов Boat Avenue можно дойти пешком.',
    en: 'Completed in 2017, this seven-storey condominium stands at the entrance to Laguna Phuket. There is a courtyard pool at ground level and a second pool with a rooftop terrace. Boat Avenue shops and restaurants are nearby.',
    tags: ['Лагуна', '2017', 'Два бассейна', 'Фитнес'],
    tagsEn: ['Laguna', '2017', 'Two pools', 'Gym'],
    images: gallery('oceanstone', 6),
    source: ocean,
    project: {
      developerId: 'millstone',
      developerOrBrand: 'Millstone Co., Ltd.',
      developerWebsite: ocean,
      developerDescription:
        'В реестре MBK Guarantee и каталоге BKK Finder указана компания Millstone. В других описаниях встречается бренд X2 Resorts. Перед сделкой проверьте по документам, с кем вы заключаете договор.',
      developerDescriptionEn:
        'MBK Guarantee and BKK Finder list Millstone. Some descriptions also mention the X2 Resorts brand. Verify the contractual entity against the unit documents.',
      specifications: { totalUnits: 84, buildings: 1, floors: 7 },
      minAreaSqm: 40,
      maxAreaSqm: 87,
      bedroomRange: [1, 2],
      amenities: [
        'Бассейн во дворе',
        'Панорамный бассейн и терраса',
        'Фитнес-зал',
        'Парковка',
        'Лифт',
        'Охрана',
      ],
      amenitiesEn: [
        'Courtyard pool',
        'Rooftop pool and deck',
        'Gym',
        'Parking',
        'Lift',
        'Security',
      ],
      nearby: [
        'Boat Avenue',
        'Canal Village',
        'Лагуна Пхукет',
        'Пляж Банг-Тао',
      ],
      nearbyEn: [
        'Boat Avenue',
        'Canal Village',
        'Laguna Phuket',
        'Bang Tao Beach',
      ],
      details: [
        {
          ru: 'Среди опубликованных планировок есть квартиры с одной спальней площадью 40–45 м² и с двумя спальнями площадью 74–87 м². Это отдельные примеры. Площадь конкретной квартиры уточните у собственника.',
          en: 'Published examples include one-bedroom layouts of 40–45 m² and two-bedroom layouts of 74–87 m². These are examples, not a complete schedule.',
        },
      ],
      sources: [
        ocean,
        'https://www.bkkfinder.com/en/project/t8eipwz/oceanstone-phuket',
        'https://phuket.pro/en/project/oceanstone-condo-laguna/',
        'https://resavarealestate.com/properties/oceanstone-2-bedroom-4/',
      ],
    },
  },
  {
    id: 'layantara-villa-resort',
    name: 'Layantara Villa Resort',
    area: 'Thep Krasattri',
    address: '215 Moo 4, Thep Krasattri, Thalang, Phuket 83110',
    lat: 8.019282,
    lng: 98.317673,
    description:
      'Одноэтажные виллы в Таланге, в глубине острова со стороны пляжа Лаян. У каждой виллы свой огороженный сад и бассейн. Для отдыха с семьёй или друзьями есть общая гостиная и отдельные спальни.',
    en: 'Single-storey villas in Thalang, inland from Layan Beach. Each villa has an enclosed garden and private pool. Separate bedrooms open onto shared living areas designed for families or friends travelling together.',
    tags: ['Лаян', '2–3 спальни', 'Частный бассейн', '125–320 м²'],
    tagsEn: ['Layan', '2–3 bedrooms', 'Private pool', '125–320 m²'],
    images: gallery('layantara'),
    source: lay,
    project: {
      propertyClass: 'villa',
      developerRole: 'operator',
      developerId: 'layantara-resort',
      developerOrBrand: 'Layantara Resort',
      developerWebsite: lay,
      developerDescription:
        'На сайте курорта есть виллы категорий Standard, Superior и Grand Deluxe с двумя или тремя спальнями. Подтвердить, кто построил комплекс, пока не удалось.',
      developerDescriptionEn:
        'The resort lists Standard, Superior and Grand Deluxe villas with two or three bedrooms. The original developer has not been verified.',
      specifications: { totalUnits: 25, buildings: 25, floors: 1 },
      minAreaSqm: 125,
      maxAreaSqm: 320,
      bedroomRange: [2, 3],
      amenities: [
        'Частный бассейн',
        'Закрытый сад',
        'Лежаки',
        'Кухня и обеденная зона',
        'Гостиная',
        'Парковка',
        'Круглосуточная охрана',
      ],
      amenitiesEn: [
        'Private pool',
        'Enclosed garden',
        'Sun loungers',
        'Kitchen and dining areas',
        'Living room',
        'Parking',
        '24-hour security',
      ],
      nearby: ['Пляж Лаян', 'Лагуна Пхукет', 'Банг-Тао'],
      nearbyEn: ['Layan Beach', 'Laguna Phuket', 'Bang Tao'],
      details: [
        {
          ru: 'По данным курорта, площадь виллы Standard с двумя спальнями — 125 м², из них 30 м² занимает гостиная. У виллы Grand Deluxe с тремя спальнями общая площадь — 320 м², гостиная — 60 м².',
          en: 'The two-bedroom Standard offers 125 m² including a 30 m² lounge. The three-bedroom Grand Deluxe offers 320 m² with a 60 m² lounge, according to the resort.',
        },
      ],
      sources: [
        lay,
        lay + 'standard-2-bedroom-villa/',
        lay + 'grand-delux-3-bedroom-villa/',
        'https://propertyscout.co.th/en/phuket/villa/layantara-resorts/',
        'https://exa.ai/library/place/ft8wjd75kpm',
      ],
    },
  },
];
