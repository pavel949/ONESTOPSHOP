import {areaKey} from './areaNames'
import {marketPath,niches,type Niche} from './marketHubs'

const aliases:Record<string,string[]>={
 'flowers':['букет','букеты','доставка цветов','розы','bouquet','roses','flower delivery'],
 'car-rental':['аренда авто','аренда автомобиля','автомобили','байк','скутер','motorbike','scooter','rent a car'],
 events:['афиша','афиша событий','мероприятия','события','сегодня','выходные','events','weekend','today'],
 yachts:['яхта','аренда яхты','катамаран','boat rental','charter'],
 tours:['туры','экскурсия','поездка','excursions'],
 shows:['шоу','билеты','концерты','shows','tickets','concerts'],
 family:['с детьми','семейный досуг','для детей','детям','family','kids','children'],
 sports:['спорт','активный отдых','гольф','дайвинг','серфинг','йога','sports','active','golf','diving','surfing'],
 restaurants:['ужин','столик','гастрономия','кафе','dining','gastronomy'],
 wellness:['спа','велнес','массаж','spa','wellness','massage'],
 attractions:['развлечения','достопримечательности','аквапарк','смотровые','attractions','sights','landmarks'],
 'new-developments':['новостройка','первичка','new builds'],
 resale:['вторичка','вторичный рынок'],
 rentals:['жилье','виллы','кондо','stays'],
 transfers:['такси','трансфер из аэропорта','airport transfer']
}
export function heroDestinations(query:string,translate?:(ru:string,en:string)=>string){
 const term=areaKey(query).replaceAll('ё','е')
 if(term.length<2)return []
 return niches.filter(n=>[n[1],n[2],n[3],translate?.(n[2],n[3])||'',...(aliases[n[1]]||[])].some(label=>areaKey(label).replaceAll('ё','е').includes(term))).slice(0,4)
}
export function heroDestinationUrl(n:Niche,dest:string,lang:string){
 const params=new URLSearchParams({tab:n[0],dest,lang,[n[4]]:n[5]})
 return marketPath(params)+'?'+params
}
