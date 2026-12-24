import type {CatalogOffering} from '../types';
import {cuisines} from './localMarkets';

// Every subcategory a catalogue vertical may use, with its Russian name. Cards, filters and the
// partner form read this one list; tests/taxonomy.test.ts fails when a vertical goes beyond it.
export const subcategoryRu:Record<string,string>={
  ...cuisines,
  All:'Все',Featured:'Избранное',
  'Private Yachts':'Частные яхты','Sailing Catamarans':'Парусные катамараны',Speedboats:'Скоростные катера',
  'Island Excursions':'Экскурсии на острова','Fishing Charters':'Морская рыбалка','Diving & Snorkeling':'Дайвинг и снорклинг',
  'Cultural Shows':'Культурные шоу','Muay Thai VIP':'Тайский бокс, VIP-места','Beach Club Cabanas':'Пляжные клубы',Waterparks:'Аквапарки',
  'Private Villa Chef':'Ужин с шеф-поваром на вилле','Culinary Tours':'Гастротуры','Cooking Classes':'Кулинарные мастер-классы',
  'Sunset Dinner Cruise':'Ужин на закате на воде','Wine & Tasting':'Вино и дегустации',
  'In-Villa Spa & Longevity':'Спа и детокс на вилле','Traditional Massage':'Тайский массаж','Yoga & Retreats':'Йога и ретриты',
  'Muay Thai & Fitness':'Муай-тай и фитнес','Ice Bath & Recovery':'Ледяные ванны и восстановление','Golf Tee Times':'Гольф и бронирование времени игры',
  'Ethical Sanctuaries':'Заповедники и слоны','Jungle & Waterfall':'Джунгли и водопады',
  'Island Hopping':'Поездки по островам','Temples & Culture':'Храмы и культура','Jungle & Adventure':'Джунгли и приключения','Eco & Elephants':'Экотуры и слоны',
  Cleaning:'Уборка','Deep Cleaning':'Генеральная уборка','Engineering & AC Repair':'Электрика, сантехника и ремонт кондиционеров',
  'Pest Control':'Дезинсекция и защита от термитов','Pool & Garden':'Бассейн и сад','Turnkey Care':'Ежемесячный уход за домом',Nanny:'Няня',
  'Airport Fast-Track':'Fast Track в аэропорту','Airport Transfer':'Трансфер из аэропорта','Executive Transfers':'Трансферы с водителем',Chauffeur:'Личный водитель',
  'Car & Motorbike Rental':'Аренда авто и байков','Boat & Yacht Transfers':'Трансферы на катере и яхте','Visa & Legal Filing':'Визы и юридическое сопровождение',
  Cars:'Автомобили',SUVs:'Внедорожники',Scooters:'Скутеры',Motorbikes:'Мотоциклы',
  'Bouquet delivery':'Букеты с доставкой','Flower basket':'Цветочные корзины',
  'Company Registration (Co. Ltd / PMA)':'Регистрация компании (Co. Ltd / PMA)','BOI & Work Permits':'Поддержка BOI и разрешения на работу',
  'Corporate Accounting & Tax':'Бухгалтерия и налоговое резидентство',
};
export const subcategoryLabel=(sub:string,lang:string)=>lang==='ru'?subcategoryRu[sub]||sub:sub;

// Names saved before the list above was fixed. The stored document is left as it is;
// the storefront shows the offer under the current subcategory.
export const renamed:Record<string,string>={
  'sea_programs/Superyachts':'Private Yachts','tours_excursions/Island Excursions':'Island Hopping','tours_excursions/Sea Canoeing':'Island Hopping',
  'tours_excursions/Food Walks':'Temples & Culture','tours_excursions/Sightseeing':'Temples & Culture',
  'wellness_nature/Thai Spa':'Traditional Massage','wellness_nature/Spa':'Traditional Massage','shows_events/Cabaret':'Cultural Shows',
  'arrival_concierge/Day Driver':'Chauffeur','fast_track/Immigration':'Airport Fast-Track','fast_track/VIP Corridor':'Airport Fast-Track',
  'fast_track/Fast Track + Transfer':'Airport Fast-Track','fast_track/Family':'Airport Fast-Track',
  'flowers/Peonies':'Bouquet delivery','flowers/Tropical':'Bouquet delivery','flowers/Roses':'Bouquet delivery','flowers/Mixed':'Bouquet delivery',
  'property_care/Deep Clean':'Deep Cleaning','property_care/Family Care':'Nanny','property_care/Garden & Pool':'Pool & Garden','property_care/Maintenance':'Engineering & AC Repair',
};
export const canonicalSubcategory=(vertical:string,sub:string)=>renamed[vertical+'/'+(sub??'').trim()]||sub;
export function withCanonicalSubcategories(rows:CatalogOffering[]){
  let changed=false;
  const next=rows.map(row=>{
    const subcategory=canonicalSubcategory(row.verticalId,row.subcategory);
    if(subcategory===row.subcategory)return row;
    changed=true;
    return {...row,subcategory};
  });
  return changed?next:rows;
}
