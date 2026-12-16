import {destinationDay} from './destinationClock';

// Only an explicit itinerary travels with a story. Never copy arbitrary URL parameters,
// account state, free text, attribution or required availability into a booking.
export function editionTrip(search:URLSearchParams, destination:string, target:'edition'|'stays'|'experiences'='edition') {
  const params=new URLSearchParams();
  const today=destinationDay(destination);
  const valid=(day:string)=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&day>=today&&Number.isFinite(Date.parse(day))
    && new Date(day).toISOString().slice(0,10)===day;
  const start=search.get('arrival')||'', end=search.get('departure')||'', date=search.get('date')||'';
  if(target!=='experiences'&&valid(start)&&valid(end)&&end>start&&Date.parse(end)-Date.parse(start)<=180*86400000){
    params.set('arrival',start);
    params.set('departure',end);
  }
  if(target!=='stays'&&valid(date))params.set('date',date);
  const guests=search.get('guests')||'', party=search.get('party')||'';
  if(target!=='experiences'&&/^[1-9]\d?$/.test(guests)&&Number(guests)<=30)params.set('guests',guests);
  if(target!=='stays'&&/^[1-9]\d{0,2}$/.test(party)&&Number(party)<=100)params.set('party',party);
  return params;
}
export function withEditionTrip(path:string, trip:URLSearchParams) {
  if(!trip.size)return path;
  const url=new URL(path,'https://local.invalid');
  trip.forEach((v,k)=>url.searchParams.set(k,v));
  return url.pathname+url.search+url.hash;
}
