import {publishedPrice} from './catalogPresentation';
import type { CatalogOffering, CatalogVertical, CharterListing } from '../types';
import { matchesBilingualQuery } from '../i18n';
import { branch, serviceNode, servicePath, tourRoot, type Path } from './marketTree';

export function verticalBranch(v:CatalogVertical) {
  return branch(v.id, v.titleRu?.trim() || v.title, v.title);
}

export function catalogServicePath(o:CatalogOffering, vertical?:CatalogVertical):Path {
  if (serviceNode(o) || !vertical) return servicePath(o);
  if(vertical.group==='mobility'){
    const sub=o.subcategory.trim();
    const bike=/scooter|motorbike|motorcycle|байк|скутер|мотоцикл|\bbikes?\b/i.test(sub);
    const car=/\bcars?\b|suv|sedan|авто|машин/i.test(sub);
    const root=bike?branch('bikes','Байки','Motorbikes'):car?branch('cars','Авто','Cars'):verticalBranch(vertical);
    return [root,branch(sub,sub,sub),branch(o.pricingUnit,'Прокат','Rental')];
  }
  return [{...verticalBranch(vertical), id:'catalog:'+vertical.id},
    branch(o.subcategory,o.subcategory,o.subcategory),branch('service','Услуга','Service')];
}

// Preserve the more specific legacy branches (islands, diving, etc.) while
// honouring an admin rename of the parent vertical in both languages.
export function catalogTourRoot(o:CatalogOffering,v:CatalogVertical) {
  const configured=verticalBranch(v);
  const root=tourRoot(o.verticalId,o.subcategory,configured);
  return root.id===v.id?configured:root;
}

const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е')
  .replace(/[\p{P}\s]+/gu,' ').trim()
  .replace(/bang tao/g,'bangtao').replace(/пхи пхи/g,'phi phi')
  .replace(/фаст ?трек|fasttrack/g,'fast track')
  .replace(/(^| )ката(?= |$)/g,'$1kata');

export function matchesStorefront(haystack:string,query:string,v?:CatalogVertical) {
  const hay=normalize([haystack,v?.title,v?.titleRu].filter(Boolean).join(' '));
  const q=normalize(query);
  // A mixed RU/EN query can contain a translated district and a literal title.
  return matchesBilingualQuery(hay,q) || q.split(' ').every(token=>matchesBilingualQuery(hay,token));
}

export function activeFleet(rows:CharterListing[],destination:string,category:CharterListing['category']) {
  return rows.filter(c=>c.destinationId===destination && c.category===category && c.approvalStatus==='approved');
}

export function sameFleetQuote(booking:CharterListing,rows:CharterListing[]) {
  return rows.some(c=>c.id===booking.id && c.ownerId===booking.ownerId && c.pricePerDay===booking.pricePerDay &&
    c.pricePerWeek===booking.pricePerWeek && c.capacity===booking.capacity);
}

export function groupMinimum(requested:number,filter:'all'|'1-2'|'3-6'|'7-12'|'12+') {
  return requested || ({all:0,'1-2':2,'3-6':3,'7-12':7,'12+':12})[filter];
}

export type ServiceSort='featured'|'price_asc'|'price_desc';
export function sortPrices<T extends {pricePerDay:number}|{priceAmount:number}>(rows:T[],order:ServiceSort) {
  if(order==='featured')return rows;
  const price=(row:T)=>'pricePerDay' in row?row.pricePerDay:row.priceAmount;
  return [...rows].sort((a,b)=>{
    const left=price(a), right=price(b);
    if (!publishedPrice(left)||!publishedPrice(right)) return Number(publishedPrice(right))-Number(publishedPrice(left));
    return (order==='price_asc'?1:-1)*(left-right);
  });
}

// A parent category can advertise several kinds of vessel. A specific hull type
// must come from the offer itself, including for custom or translated categories.
export function matchesVesselType(
  query: string,
  row: CatalogOffering | CharterListing,
) {
  const catamaran = /catamaran|катамаран/iu;
  if (!catamaran.test(query)) return true;
  const details = 'subcategory' in row
    ? [row.subcategory, row.highlights?.join(' '), row.highlightsRu?.join(' ')]
    : [row.specs, row.specsRu];
  return catamaran.test([
    row.title, row.titleRu, row.description, row.descriptionRu, ...details,
  ].join(' '));
}
