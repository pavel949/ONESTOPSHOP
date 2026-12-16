import { collection, doc, documentId, endAt, getDocFromServer, getDocsFromServer, limit, orderBy, query, startAt } from 'firebase/firestore';
import { db } from '../firebase';
import { inventoryResourceId } from '../services/inventory';
import { destinationDay } from '../domain/destinationClock';
import { sameFleetQuote } from '../domain/storefrontSearch';
import { parseTerms,routeSelection,type YachtTerms } from '../domain/yachtOptions';
import type { CatalogOffering,CharterListing } from '../types';

// This preflight never reserves inventory. The order transaction still owns the final conflict check.
async function clearPeriod(id:string,dest:string,date:string,days:number) {
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<destinationDay(dest)||!Number.isFinite(Date.parse(date))||
    !Number.isInteger(days)||days<1||days>480)return false;
  const prefix=inventoryResourceId(id)+'__';
  const last=new Date(Date.parse(date)+(days-1)*86400000).toISOString().slice(0,10);
  const locks=await getDocsFromServer(query(collection(db,'inventoryLocks'),orderBy(documentId()),
    startAt(prefix+date),endAt(prefix+last),limit(1)));
  return locks.empty;
}

export async function freshOffer(off:CatalogOffering,date:string,days=1){
  const [snap,clear]=await Promise.all([
    getDocFromServer(doc(db,'catalogOfferings',off.id)),clearPeriod(off.id,off.destinationId,date,days)
  ]);
  const live=snap.data();
  return clear&&live?.approvalStatus==='approved'&&live.destinationId===off.destinationId&&
    live.ownerId===off.ownerId&&live.verticalId===off.verticalId&&live.partnerId===off.partnerId&&
    live.priceAmount===off.priceAmount&&live.pricingUnit===off.pricingUnit&&live.capacity===off.capacity;
}

export async function freshYacht(boat:CharterListing,date:string,days:number,terms:YachtTerms|undefined,route:string,extras:string[]){
  const [snap,registry,clear]=await Promise.all([
    getDocFromServer(doc(db,'charters',boat.id)),
    getDocFromServer(doc(db,'platformRegistries','yachts_'+boat.destinationId)),
    clearPeriod(boat.id,boat.destinationId,date,days)
  ]);
  const live=snap.data() as CharterListing|undefined;
  if(!clear||live?.approvalStatus!=='approved'||live.destinationId!==boat.destinationId||
      live.category!=='yacht'||live.area!==boat.area||!sameFleetQuote(boat,[live]))return false;
  const raw=registry.data()?.payload?.boats?.[boat.id];
  const latest=parseTerms(raw);
  if(raw!==undefined&&!latest)return false;
  const mode=routeSelection(latest,route,days,extras);
  return mode!=='invalid'&&mode!=='withdrawn'&&mode===routeSelection(terms,route,days,extras)&&
    latest?.rates?.[route]===terms?.rates?.[route]&&latest?.crew===terms?.crew&&
    latest?.fuel===terms?.fuel&&latest?.conditions===terms?.conditions;
}
