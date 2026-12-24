import type {CatalogOffering, ServiceProvider, ServiceProviderCategory} from '../types';
import {areaChoices,areaKey,areaParts,inDistricts,isWholeIsland} from './areaNames';

export type Branch = {id:string;ru:string;en:string};
export type Path = [Branch,Branch,Branch];
export const branch=(id:string,ru:string,en:string):Branch=>({id,ru,en});
export const label=(item:Branch,lang:string)=>lang==='ru'?item.ru:item.en;
export const pathText=(path:Path)=>path.map(n=>n.ru+' '+n.en).join(' ');
export const under=(path:Path,trail:string[])=>trail.every((id,i)=>path[i]?.id===id);

const home=branch('home','Уборка и быт','Home care');
const repairs=branch('repairs','Ремонт','Repairs');
const travel=branch('travel','Трансфер','Transfers');
const bikes=branch('bikes','Байки','Motorbikes');
const cars=branch('cars','Аренда авто','Car rental');
const law=branch('law','Юристы и налоги','Legal & tax');
const visas=branch('visas','Визы','Visas');
const business=branch('business','Бизнес','Business');
const family=branch('family','Семья и обучение','Family & education');
const flowers=branch('flowers','Цветы','Flowers');
export const primaryServices=[cars,bikes,flowers,travel,visas,home,law,repairs,business,family];
const cleaning=branch('cleaning','Уборка','Cleaning');
const ac=branch('ac','Кондиционеры','Air conditioning');
const transfer=branch('transfer','Трансфер','Transfer');
const legal=branch('legal','Юридическая помощь','Legal services');
const tax=branch('tax','Налоги','Tax');
const visa=branch('visa','Визы и ВНЖ','Visas & residency');
const rental=branch('auto_rental','Автомобили','Cars');
const registration=branch('business','Регистрация бизнеса','Company setup');

// category retains the existing settlement and ordering contract. The leaf identifies the public path.
export const services: {category:ServiceProviderCategory;path:Path;aliases:string[]}[]=[];
function add(category:ServiceProviderCategory,group:Branch,sub:Branch,id:string,ru:string,en:string,...aliases:string[]){
  services.push({category,path:[group,sub,branch(id,ru,en)],aliases:[ru,en,...aliases]});
}
add('cleaning',home,cleaning,'clean','Уборка помещений','Cleaning','Уборка');
add('cleaning',home,cleaning,'deep','Генеральная уборка','Deep Cleaning');
add('cleaning',repairs,ac,'ac_repair','Ремонт кондиционеров','AC Repair','Engineering & AC Repair','Ремонт кондиционера');
add('cleaning',repairs,ac,'ac_clean','Чистка кондиционеров','AC Cleaning');
add('cleaning',repairs,ac,'ac_install','Установка кондиционеров','AC Installation');
add('cleaning',home,branch('pest','Борьба с вредителями','Pest management'),'pest','Дезинсекция','Pest Control');
add('household',home,branch('care','Уход за жильём','Property care'),'care','Обслуживание жилья','Turnkey Care');
add('household',home,branch('garden','Участок','Grounds'),'garden','Бассейн и сад','Pool & Garden');
add('household',family,branch('child','Уход за детьми','Childcare'),'nanny','Няня','Nanny','Nannies & Pet Care');
add('household',home,branch('food','Питание','Meals'),'chef','Повар на дому','Private Chef');
add('tutor',family,branch('education','Образование','Education'),'tutor','Репетитор','Tutor');
add('household',flowers,branch('bouquets','Букеты','Bouquets'),'bouquet','Доставка букета','Bouquet delivery');
add('household',flowers,branch('baskets','Корзины','Baskets'),'basket','Цветочная корзина','Flower basket');
add('auto_rental',cars,rental,'rental','Прокат','Car Rental','Car & Motorbike Rental','Cars','SUVs');
add('auto_rental',bikes,branch('scooters','Скутеры','Scooters'),'scooter','Прокат скутера','Scooter rental','Scooters','Аренда скутера','Скутеры');
add('auto_rental',bikes,branch('motorbikes','Мотоциклы','Motorcycles'),'motorbike','Аренда байка','Motorbike rental','Bike rental','Motorbike','Motorbikes','Motorcycles','Байки','Аренда байков');
add('transfer',travel,transfer,'transfer','Трансфер','Transfer','Transfers','Executive Transfers','Boat & Yacht Transfers','Трансферы');
add('transfer',travel,transfer,'airport','Трансфер из аэропорта','Airport Transfer');
add('driver',travel,branch('driver','Водитель','Driver'),'driver','Личный водитель','Chauffeur','Driver');
const airport=branch('airport','Аэропорт','Airport');
add('fast_track',travel,airport,'fast','Встреча и сопровождение','Airport Fast-Track','Fast Track','Fast-Track','Приоритетный проход');
add('fast_track',travel,airport,'border','Консультация по прохождению границы','Border entry consultation','Прохождение границы','Помощь на границе','Border entry assistance');
add('visa',visas,visa,'visa','Оформление визы','Visa','Виза','Визы','Visa & Legal Filing');
add('visa',visas,visa,'dtv','Виза DTV','DTV Visa');
add('legal',law,legal,'legal','Консультация юриста','Legal','Юристы','Юридические услуги');
add('legal',law,legal,'contract','Проверка договора','Contract review');
add('tax',law,tax,'tax','Налоговая консультация','Tax','Налоги');
add('tax',law,tax,'accounts','Бухгалтерия','Accounting','Corporate Accounting & Tax');
add('business',business,registration,'company','Открытие компании','Company Registration','Company Registration (Co. Ltd / PMA)');
add('business',business,registration,'boi','BOI и разрешения на работу','BOI & Work Permits');

const aliases=new Map(services.flatMap(item=>item.aliases.map(a=>[a.toLowerCase(),item] as const)));
type Row=ServiceProvider|CatalogOffering;
// Published catalogue rows use supplier wording ("Roses", "Immigration") that only makes sense
// inside its vertical. Without this map they fall out of the Flowers, Fast Track and care pages.
export const inVertical:Record<string,Record<string,string>>={
  auto_rental:{'cars':'rental','suvs':'rental','motorbikes':'motorbike'},
  fast_track:{'immigration':'fast','vip corridor':'fast','fast track + transfer':'fast','family':'fast'},
  flowers:{'roses':'bouquet','peonies':'bouquet','tropical':'bouquet','mixed':'bouquet'},
  arrival_concierge:{'day driver':'driver'},
  property_care:{'deep clean':'deep','family care':'nanny','garden & pool':'garden','maintenance':'ac_repair'},
};
const leaves=new Map(services.map(item=>[item.path[2].id,item]));
export function serviceNode(row:Row) {
  if ('subcategory' in row) {
    // The combined "Car & Motorbike Rental" category holds both; the title says which one this is.
    if (row.subcategory==='Car & Motorbike Rental' && /scooter|motorbike|motorcycle|скутер|байк|мотоцикл/i.test(row.title+' '+(row.titleRu||'')))
      return aliases.get('scooters');
    const name=row.subcategory.trim().toLowerCase();
    return aliases.get(name)??leaves.get(inVertical[row.verticalId]?.[name]??'');
  }
  return services.find(s=>s.category===row.category && s.path[2].id===row.offerType)
    ?? services.find(s=>s.category===row.category);
}
export function servicePath(row:Row):Path {
  const node=serviceNode(row);
  if(node) return node.path;
  const name='subcategory' in row?row.subcategory:row.category;
  return [branch('other','Другие услуги','Other services'),branch(name,name,name),branch('other','Услуга','Service')];
}
export const carPath:Path=[cars,rental,branch('fleet','Выбор модели','Select a vehicle')];
export const yachtPath:Path=[branch('sea_programs','Море и яхты','Sea & yachts'),branch('Private Yachts','Частные яхты','Private Yachts'),branch('charter','Аренда яхты','Yacht rental')];
export const formats=[branch('private','Индивидуальная программа','Private experience'),branch('group','Групповая программа','Group experience'),branch('ticket','Входной билет','Admission ticket'),branch('lesson','Мастер-класс','Workshop')];
export function experienceFormat(o:CatalogOffering) {
  if(o.verticalId==='restaurants')return branch('table','Столик','Table');
  return formats.find(f=>f.id===o.offerType) ?? branch('standard','Программа','Experience');
}
export const privateYacht=(sub:string)=>['private yachts','частные яхты'].includes(sub.trim().toLowerCase());

// Split broad legacy tracks without reassigning the supplier's stored vertical.
export const tourRoots=[
  branch('restaurants','Рестораны','Restaurants'),
  yachtPath[0],branch('islands','Морские экскурсии','Island tours'),branch('shows_events','Шоу и билеты','Shows & tickets'),
  branch('food_culture','Гастрономия','Food'),branch('wellness_nature','Спа и велнес','Spa & wellness'),branch('nature','Природа','Nature'),
  branch('golf','Гольф','Golf'),branch('diving','Дайвинг','Diving'),
  branch('tours_excursions','Экскурсии','Tours'),
];
export const tourSplit:Record<string,string>={
    'sea_programs/Island Excursions':'islands','tours_excursions/Island Hopping':'islands','tours_excursions/Island Excursions':'islands','tours_excursions/Sea Canoeing':'islands',
    'shows_events/Golf':'golf','tours_excursions/Eco & Elephants':'nature','tours_excursions/Jungle & Adventure':'nature',
    'sea_programs/Diving & Snorkeling':'diving',
    'wellness_nature/Golf Tee Times':'golf','wellness_nature/Ethical Sanctuaries':'nature','wellness_nature/Jungle & Waterfall':'nature',
};
export function tourRoot(vertical:string,sub:string,configured:Branch){
  return tourRoots.find(r=>r.id===(tourSplit[vertical+'/'+sub]||vertical))??configured;
}

// Options keep the first stored spelling, but "Bang Tao" and "Бангтао" are one choice and one match.
export function districtFilter(rows: {area?:string}[], selected:string[]){
  const options=areaChoices(rows.flatMap(row=>areaParts(row.area)).filter(area=>!isWholeIsland(area)))
    .map(([,name])=>name).sort()
  const known=new Set(options.map(areaKey))
  const active=areaChoices(selected).map(([,name])=>name).filter(area=>known.has(areaKey(area)))
  return {options,active,matches:(row:{area?:string})=>inDistricts(row.area,active)}
}
