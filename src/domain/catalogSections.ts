import type {CatalogVertical} from '../types';
import {localMarkets} from './localMarkets';

// Existing stable catalogue IDs and definitions. Demo callers retain historical terms;
// live initialization always replaces those terms with dormant, unconfigured values.
export function buildSeedCatalogVerticals(): CatalogVertical[] {
  return [
    ...localMarkets,
    {
      id: 'sea_programs',
      slug: 'sea_programs',
      title: 'Sea Programs, Yachts & Catamarans',
      titleRu: 'Морские прогулки, яхты и катамараны',
      group: 'experiences',
      description: 'Private yacht charters, sailing catamarans, Phi Phi & Similan routes, and island hopping.',
      descriptionRu: 'Приватные чартеры, парусные катамараны, маршруты на Пхи-Пхи, Симиланы и острова.',
      commissionRate: 0.15,
      slaMinutes: 20,
      subcategories: ['Private Yachts', 'Sailing Catamarans', 'Speedboats', 'Island Excursions', 'Fishing Charters', 'Diving & Snorkeling'],
      attributeSchema: [
        { key: 'marinaPier', label: 'Departure Pier / Marina', type: 'text', placeholder: 'Ao Po Grand Marina' },
        { key: 'vesselLengthFt', label: 'Vessel Length (ft)', type: 'number', placeholder: '55' },
        { key: 'captainIncluded', label: 'Captain & Crew Included', type: 'boolean' },
      ],
      isActive: true,
      sortOrder: 1,
    },
    {
      id: 'shows_events',
      slug: 'shows_events',
      title: 'Shows, Tickets & Beach Clubs',
      titleRu: 'Шоу, билеты и пляжные клубы',
      group: 'experiences',
      description: 'VIP seating for cultural spectacles, Siam Niramit, Carnival Magic, Muay Thai & beach club cabanas.',
      descriptionRu: 'VIP-ложи на шоу, Сиам Нирамит, Carnival Magic, Muay Thai и кабаны в пляжных клубах.',
      commissionRate: 0.12,
      slaMinutes: 15,
      subcategories: ['Cultural Shows', 'Muay Thai VIP', 'Beach Club Cabanas', 'Waterparks'],
      attributeSchema: [
        { key: 'venueName', label: 'Venue Name', type: 'text', placeholder: 'Kamala Cultural Park' },
        { key: 'transferIncluded', label: 'Roundtrip Hotel Transfer', type: 'boolean' },
      ],
      isActive: true,
      sortOrder: 2,
    },
    {
      id: 'food_culture',
      slug: 'food_culture',
      title: 'Food, Private Chefs & Culture',
      titleRu: 'Гастрономия, шеф-повар на виллу и культура',
      group: 'experiences',
      description: 'In-villa Michelin-trained chefs, Phuket Old Town culinary walks, and private mixology sessions.',
      descriptionRu: 'Выездной шеф-повар на виллу, гастро-туры по Старому городу и дегустации.',
      commissionRate: 0.12,
      slaMinutes: 30,
      subcategories: ['Private Villa Chef', 'Culinary Tours', 'Cooking Classes', 'Sunset Dinner Cruise', 'Wine & Tasting'],
      attributeSchema: [
        { key: 'cuisineStyle', label: 'Cuisine & Dietary Scope', type: 'text', placeholder: 'Southern Thai & Seafood' },
        { key: 'coursesCount', label: 'Courses Included', type: 'number', placeholder: '5' },
      ],
      isActive: true,
      sortOrder: 3,
    },
    {
      id: 'wellness_nature',
      slug: 'wellness_nature',
      title: 'Wellness, Golf & Nature Outdoors',
      titleRu: 'Велнес, гольф и заповедная природа',
      group: 'experiences',
      description: 'Ethical elephant sanctuaries, championship golf tee times, in-villa spa, and longevity retreats.',
      descriptionRu: 'Этичные слоновьи заповедники, гольф-клубы, выездной SPA и ретриты.',
      commissionRate: 0.12,
      slaMinutes: 30,
      subcategories: ['In-Villa Spa & Longevity', 'Traditional Massage', 'Yoga & Retreats', 'Muay Thai & Fitness', 'Ice Bath & Recovery', 'Golf Tee Times', 'Ethical Sanctuaries', 'Jungle & Waterfall'],
      attributeSchema: [
        { key: 'locationZone', label: 'Club / Sanctuary Zone', type: 'text', placeholder: 'Laguna / Blue Canyon' },
        { key: 'equipmentIncluded', label: 'Gear & Caddie Included', type: 'boolean' },
      ],
      isActive: true,
      sortOrder: 4,
    },
    {
      id: 'property_care',
      slug: 'property_care',
      title: 'Cleaning, Repairs & Pest Control',
      group: 'services',
      description: 'On-island maintenance crews for housekeeping, AC & MEP engineering, pool care, and pest control.',
      commissionRate: 0.1,
      slaMinutes: 45,
      subcategories: ['Cleaning', 'Deep Cleaning', 'Engineering & AC Repair', 'Pest Control', 'Pool & Garden', 'Turnkey Care', 'Nanny'],
      attributeSchema: [
        { key: 'serviceFrequency', label: 'Frequency / Warranty', type: 'text', placeholder: 'One-off or Monthly SLA' },
        { key: 'inHouseCrew', label: 'Phuket Crew Dispatched', type: 'boolean' },
      ],
      isActive: true,
      sortOrder: 5,
    },
    {
      id: 'arrival_concierge',
      slug: 'arrival_concierge',
      title: 'VIP Fast-Track, Transfers & Relocation',
      group: 'services',
      description: 'HKT meet and assist, border entry consultations, airport transfers, visas, TM30 and school tours.',
      commissionRate: 0.1,
      slaMinutes: 15,
      subcategories: ['Airport Fast-Track', 'Airport Transfer', 'Executive Transfers', 'Chauffeur', 'Car & Motorbike Rental', 'Boat & Yacht Transfers', 'Visa & Legal Filing'],
      attributeSchema: [
        { key: 'terminalOrZone', label: 'Terminal / Coverage Zone', type: 'text', placeholder: 'HKT International' },
        { key: 'bilingualEscort', label: 'EN / RU / TH Escort', type: 'boolean' },
      ],
      isActive: true,
      sortOrder: 6,
    },
    {
      id: 'business_services',
      slug: 'business_services',
      title: 'Business Incorporation, BOI & Tax Advisory',
      group: 'services',
      description: 'Turnkey Thai Co. Ltd. / BOI / Bali PT PMA company setup, corporate banking, Non-B work permits, and tax residency structuring.',
      commissionRate: 0.12,
      slaMinutes: 30,
      subcategories: ['Company Registration (Co. Ltd / PMA)', 'BOI & Work Permits', 'Corporate Accounting & Tax'],
      attributeSchema: [
        { key: 'jurisdiction', label: 'Jurisdiction / Board', type: 'text', placeholder: 'Thailand BOI / DBD / Indonesia OSS' },
        { key: 'bilingualCounsel', label: 'EN / RU Corporate Lawyer', type: 'boolean' },
      ],
      isActive: true,
      sortOrder: 7,
    },
    {
      id: 'tours_excursions',
      slug: 'tours_excursions',
      title: 'Tours & Excursions',
      titleRu: 'Туры и экскурсии',
      group: 'experiences',
      description: 'Island hopping, temples and Old Town, jungle adventures and ethical elephant sanctuaries with licensed guides.',
      descriptionRu: 'Острова, храмы и Старый город, джунгли и этичные приюты для слонов с лицензированными гидами.',
      commissionRate: 0.15,
      slaMinutes: 20,
      subcategories: ['Island Hopping', 'Temples & Culture', 'Jungle & Adventure', 'Eco & Elephants'],
      attributeSchema: [
        { key: 'guideLanguages', label: 'Guide Languages', type: 'text', placeholder: 'RU / EN' },
        { key: 'privateOption', label: 'Private Option Available', type: 'boolean' },
      ],
      isActive: true,
      sortOrder: 8,
    },
  ];
}

export const showcaseVerticals: CatalogVertical[] = [
  { id: 'auto_rental', slug: 'auto_rental', title: 'Cars, SUVs & Scooters', titleRu: 'Авто, внедорожники и байки', group: 'services',
    description: 'Self-drive cars and scooters with hotel or airport delivery.', descriptionRu: 'Прокат авто и байков с подачей к отелю или в аэропорт.',
    commissionRate: 0.1, slaMinutes: 15, subcategories: ['Cars', 'SUVs', 'Scooters', 'Motorbikes'], attributeSchema: [], isActive: true, sortOrder: 20 },
  { id: 'fast_track', slug: 'fast_track', title: 'Fast Track', titleRu: 'Fast Track в аэропорту', group: 'services',
    description: 'Priority immigration service at Phuket Airport.', descriptionRu: 'Ускоренное прохождение паспортного контроля в аэропорту Пхукета.',
    commissionRate: 0.1, slaMinutes: 15, subcategories: ['Airport Fast-Track'], attributeSchema: [], isActive: true, sortOrder: 21 },
];


export function dormantCatalogSections(): CatalogVertical[] {
  return [...buildSeedCatalogVerticals(), ...showcaseVerticals].map(v=>({...v,isActive:false,commissionRate:0,slaMinutes:30}));
}
