/**
 * Canonical, versioned commerce contract with source-aware legacy adapters.
 * Persisted v1 documents remain readable. A canonical view is NOT a second
 * writable catalog, and it must never be used to mutate historical orders.
 */
import type { CatalogOffering, CatalogVertical, CharterListing, ServiceProvider, PartnerAccount, UnitOffer, LegalProfile, DealMode } from '../types';
import { catalogTrack, charterTrack } from './partnerScope';
import { verifiedReview } from './realEstate';

export const INVENTORY_SCHEMA_VERSION = 1 as const;
export const DEAL_MODES = ['rent_short','rent_long','buy_new','buy_resale','buy_assignment'] as const;
export const PRICING_UNITS = ['per_trip','per_day','per_hour','per_person','per_visit','monthly'] as const;
const SERVICE_CATEGORIES = ['legal','tax','visa','cleaning','driver','tutor','fast_track','transfer','household','business','auto_rental'] as const;
const TENURES = ['freehold','leasehold_30','thai_company'] as const;
export type InventoryCurrency = 'USD' | 'THB';
export type Source = 'properties'|'propertyUnit'|'physicalUnit'|'sellerListing'|'stays'|'investmentProperties'|'catalogOfferings'|'serviceProviders'|'charters';
export type Money = Readonly<{ currency: InventoryCurrency; amountMinor: number }>;
export type RateBasis = typeof PRICING_UNITS[number] | 'night'|'month'|'year'|'sale'|'week'|'session'|'custom';
export type CommercialPrice =
  | {kind:'fixed'|'from'; rates:ReadonlyArray<{money:Money;unit:RateBasis}>}
  | {kind:'quote'|'venue_pay'; indicative?:Money};
export type Availability =
  | {kind:'calendar';capacity?:number}
  | {kind:'pooled'|'appointment'|'departure';capacity:number}
  | {kind:'request'|'stock'|'sale'};
export type OfferKind =
  | 'accommodation'|'lease'|'new_sale'|'resale'|'assignment'
  | 'property_care'|'professional_service'|'transfer'|'vehicle_rental'|'private_charter'
  | 'shared_departure'|'event_ticket'|'table_request'|'food_culture'|'wellness'|'flower_product'|'custom_request';
export type OfferRef = Readonly<{source:Source;id:string;destinationId:string;parentId?:string;offerKey?:string}>;
export type CanonicalOffer = Readonly<{
  schemaVersion:typeof INVENTORY_SCHEMA_VERSION;
  ref:OfferRef;
  supplier: {ownerId:string;partnerId?:string};
  kind:OfferKind;
  price:CommercialPrice;
  availability:Availability;
  publication:'pending'|'approved'|'rejected';
  terms:{category?:string;subcategory?:string;durationLabel?:string;attributes?:Record<string,string|number|boolean>;offerType?:string;tenures?:readonly string[];minStayDays?:number;maxStayDays?:number};
}>;
export type ContractIssue = {code:string;field:string};
const goodText = (x:unknown,min=1,max=Infinity):x is string => typeof x==='string'&&x.trim().length>=min&&x.length<=max;
const obj = (x:unknown):x is Record<string,unknown> => !!x&&typeof x==='object'&&!Array.isArray(x);
export const finiteAmount = (x:unknown,max=Infinity):x is number => typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=max&&Number.isSafeInteger(Math.round(x*100))&&Math.abs(x*100-Math.round(x*100))<1e-5;
const capacity = (x:unknown, max:number):x is number => Number.isSafeInteger(x)&&Number(x)>0&&Number(x)<=max;
const member = <T extends string>(x:unknown, set:readonly T[]):x is T => typeof x==='string'&&set.includes(x as T);
export function money(amount:unknown,currency:InventoryCurrency):Money {
  if(!finiteAmount(amount))throw Error('invalid-money');
  return {amountMinor:Math.round(amount*100),currency};
}
export function offerRefKey(ref:OfferRef) {
  // Include the collection and parent; doc IDs alone are not global.
  return JSON.stringify([ref.destinationId,ref.source,ref.parentId??'',ref.id,ref.offerKey??'']);
}
export function validDealModes(value:unknown):value is DealMode[]{
  return Array.isArray(value)&&value.length>0&&value.length<=DEAL_MODES.length&&new Set(value).size===value.length&&value.every(v=>member(v,DEAL_MODES));
}
export function unitOfferCurrency(offer:UnitOffer,source:'sellerListing'|'physicalUnit'|'propertyUnit'):InventoryCurrency {
  // Historical source contract: seller form is THB, developer/studio/import is USD.
  // Explicit values take precedence. New writes carry the currency.
  return offer.currency??(source==='sellerListing'?'THB':'USD');
}
export function offerAmountUsd(amount:number,offer:UnitOffer,source:'sellerListing'|'physicalUnit'|'propertyUnit',thbPerUsd:number){
  if(!finiteAmount(amount))throw Error('invalid-money');
  if(unitOfferCurrency(offer,source)==='USD')return amount;
  if(!finiteAmount(thbPerUsd))throw Error('invalid-fx');
  return amount/thbPerUsd; // display estimate only; never a settlement conversion
}

/** All nested offers, not merely first element. Empty physical records are valid
 * (resource may exist without an offer). The legacy maximum supported by the
 * write UI is 3: short rent, long rent, one commercial sale. */
export function unitOfferIssues(offers:unknown,minStay:unknown,legal:LegalProfile|undefined,source:'sellerListing'|'physicalUnit'|'propertyUnit'):ContractIssue[]{
  const issues:ContractIssue[]=[];
  const add=(code:string,field:string)=>issues.push({code,field});
  if(!Array.isArray(offers)||offers.length>3){add('offer_list','offers');return issues;}
  const mins:number[]=[];
  for(const [i,raw] of offers.entries()){
    const field='offers.'+i;
    if(!obj(raw)){add('offer_shape',field);continue;}
    if(raw.currency!==undefined&&raw.currency!==(source==='sellerListing'?'THB':'USD'))add('offer_currency',field+'.currency');
    if(raw.mode==='sale'){
      if(!member(raw.kind,['new','resale','assignment'])||!finiteAmount(raw.price,500000000)
        ||!Array.isArray(raw.tenures)||!raw.tenures.length||raw.tenures.length>3||new Set(raw.tenures).size!==raw.tenures.length||!raw.tenures.every(t=>member(t,TENURES)))add('sale_offer',field);
      if(Object.keys(raw).some(k=>!['mode','kind','price','tenures','currency'].includes(k)))add('offer_fields',field);
    }else if(raw.mode==='rent'){
      if(!capacity(raw.minStayDays,3650)){add('rent_min',field+'.minStayDays');}
      else mins.push(raw.minStayDays);
      if(raw.maxStayDays!==undefined&&(!capacity(raw.maxStayDays,3650)||Number(raw.maxStayDays)<Number(raw.minStayDays)))add('rent_range',field);
      const rates=[raw.pricePerNight,raw.pricePerMonth,raw.pricePerYear].filter(x=>x!==undefined);
      if(!rates.length||rates.some(x=>!finiteAmount(x,500000000)))add('rent_price',field);
      if(Number(raw.minStayDays)<30&&!(legal?.rentalLicense==='hotel_licensed'&&verifiedReview(legal.reviewedAt)))add('rental_license',field);
      if(Object.keys(raw).some(k=>!['mode','minStayDays','maxStayDays','pricePerNight','pricePerMonth','pricePerYear','currency'].includes(k)))add('offer_fields',field);
    }else add('offer_mode',field+'.mode');
  }
  if(mins.length?minStay!==Math.min(...mins):minStay!==undefined)add('rent_min_projection','minRentStayDays');
  return issues;
}
export function requireValid(issues:ContractIssue[]){
  if(issues.length)throw Error('Inventory contract: '+issues.map(x=>x.code+':'+x.field).join(', '));
}
type CatalogShape=Pick<CatalogOffering,'verticalId'|'subcategory'|'title'|'pricingUnit'|'priceAmount'|'capacity'|'durationLabel'|'customAttributes'|'area'|'description'>;
export function catalogIssues(row:CatalogShape,vertical:CatalogVertical|undefined):ContractIssue[]{
  const issues:ContractIssue[]=[];
  const add=(code:string,field:string)=>issues.push({code,field});
  if(!vertical||vertical.id!==row.verticalId||!vertical.isActive)add('vertical','verticalId');
  else if(!(vertical.subcategories?.length?vertical.subcategories:['Featured']).includes(row.subcategory))add('subcategory','subcategory');
  if(!member(row.pricingUnit,PRICING_UNITS)||(row.verticalId==='restaurants'&&row.pricingUnit!=='per_person')||(row.verticalId==='flowers'&&row.pricingUnit!=='per_visit'))add('pricing_unit','pricingUnit');
  if(!finiteAmount(row.priceAmount,1000000))add('price','priceAmount');
  if(!capacity(row.capacity,500))add('capacity','capacity');
  for(const [k,min,max] of [['title',2,160],['area',1,80],['description',1,2000],['durationLabel',1,60]] as const)
    if(!goodText(row[k],min,max))add('text',k);
  if(!obj(row.customAttributes)||Object.keys(row.customAttributes).length>12)add('attributes','customAttributes');
  else for(const [key,value] of Object.entries(row.customAttributes)){
    const def=vertical?.attributeSchema?.find(f=>f.key===key);
    if(!def||typeof value!==(def.type==='text'?'string':def.type)||(typeof value==='number'&&!Number.isFinite(value))||(typeof value==='string'&&!goodText(value,1,500)))add('attribute','customAttributes.'+key);
  }
  return issues;
}
type ProviderShape=Pick<ServiceProvider,'category'|'name'|'priceRate'|'priceAmount'|'description'>;
export function providerIssues(row:ProviderShape):ContractIssue[]{
  const issues:ContractIssue[]=[];
  if(!member(row.category,SERVICE_CATEGORIES))issues.push({code:'category',field:'category'});
  if(!finiteAmount(row.priceAmount,100000))issues.push({code:'price',field:'priceAmount'});
  const parsed=typeof row.priceRate==='string'?row.priceRate.match(/^\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:\/\s*(.+))?$/):null;
  if(!parsed||Number(parsed[1].replaceAll(',',''))!==row.priceAmount||!parsed[2]?.trim())issues.push({code:'rate_label',field:'priceRate'});
  if(!goodText(row.name,2,160)||!goodText(row.description,1,1500))issues.push({code:'text',field:'name/description'});
  return issues;
}
type CharterShape=Pick<CharterListing,'category'|'pricePerDay'|'pricePerWeek'|'capacity'|'title'|'area'|'description'|'specs'>;
export function charterIssues(row:CharterShape):ContractIssue[]{
  const issues:ContractIssue[]=[];
  if(!member(row.category,['car','yacht']))issues.push({code:'category',field:'category'});
  if(!finiteAmount(row.pricePerDay,250000)||!finiteAmount(row.pricePerWeek,2000000))issues.push({code:'price',field:'pricePerDay/pricePerWeek'});
  if(!capacity(row.capacity,200))issues.push({code:'capacity',field:'capacity'});
  if(!goodText(row.title,2,160)||!goodText(row.area,1,80)||!goodText(row.description,1,2000)||!goodText(row.specs,1,200))issues.push({code:'text',field:'title/area/description/specs'});
  return issues;
}
export function partnerIssues(row:{ownerId:string;destinationId:string;partnerId?:string},partner:PartnerAccount|undefined,track:PartnerAccount['track']|undefined):ContractIssue[]{
  if(!row.partnerId)return [];
  return !partner||partner.id!==row.partnerId||partner.status!=='approved'||partner.userId!==row.ownerId||partner.destinationId!==row.destinationId||partner.track!==track?
    [{code:'partner_scope',field:'partnerId'}]:[];
}

export function kindForCatalog(row:CatalogOffering,vertical:CatalogVertical):OfferKind {
  switch(row.verticalId){
    case 'restaurants':return 'table_request';
    case 'flowers':return 'flower_product';
    case 'property_care':return 'property_care';
    case 'business_services':return 'professional_service';
    case 'arrival_concierge':return /car|motorbike|rental/i.test(row.subcategory)?'vehicle_rental':'transfer';
    case 'sea_programs':return row.pricingUnit==='per_trip'?'private_charter':'shared_departure';
    case 'tours_excursions':return 'shared_departure';
    case 'shows_events':return 'event_ticket';
    case 'food_culture':return 'food_culture';
    case 'wellness_nature':return 'wellness';
    default:return vertical.group==='mobility'?'vehicle_rental':'custom_request';
  }
}
const basisForProvider=(label:string):RateBasis=>{
  const unit=label.split('/').at(-1)?.trim().toLowerCase();
  return ({visit:'per_visit',month:'monthly',hour:'per_hour',day:'per_day',trip:'per_trip',person:'per_person',session:'session'} as Record<string,RateBasis>)[unit??'']??'custom';
};
function base(row:{id:string;destinationId:string;ownerId:string;partnerId?:string;approvalStatus:CanonicalOffer['publication']},source:Source):Pick<CanonicalOffer,'schemaVersion'|'ref'|'supplier'|'publication'> {
  return {schemaVersion:INVENTORY_SCHEMA_VERSION,ref:{source,id:row.id,destinationId:row.destinationId},supplier:{ownerId:row.ownerId,...(row.partnerId?{partnerId:row.partnerId}:{})},publication:row.approvalStatus};
}
export function canonicalCatalog(row:CatalogOffering,vertical:CatalogVertical,partner?:PartnerAccount):CanonicalOffer{
  requireValid([...catalogIssues(row,vertical),...partnerIssues(row,partner,catalogTrack(vertical.group))]);
  const kind=kindForCatalog(row,vertical), price=money(row.priceAmount,'USD');
  const quote=kind==='table_request'||kind==='custom_request'||(kind==='vehicle_rental'&&vertical.group!=='mobility');
  const availability:Availability=quote?{kind:'request'}:kind==='private_charter'||kind==='vehicle_rental'?{kind:'calendar',capacity:row.capacity}:
    kind==='flower_product'?{kind:'stock'}:kind==='shared_departure'||kind==='event_ticket'?{kind:'departure',capacity:row.capacity}:
    kind==='wellness'||row.pricingUnit==='per_hour'?{kind:'appointment',capacity:row.capacity}:row.pricingUnit==='per_person'?{kind:'pooled',capacity:row.capacity}:{kind:'request'};
  return {...base(row,'catalogOfferings'),kind,price:quote?{kind:kind==='table_request'?'venue_pay':'quote',indicative:price}:{kind:'fixed',rates:[{money:price,unit:row.pricingUnit}]},availability,
    terms:{subcategory:row.subcategory,durationLabel:row.durationLabel,attributes:row.customAttributes,...(row.offerType?{offerType:row.offerType}:{})}};
}
export function canonicalProvider(row:ServiceProvider,partner?:PartnerAccount):CanonicalOffer{
  requireValid([...providerIssues(row),...partnerIssues(row,partner,'service_provider')]);
  const kind:OfferKind=row.category==='auto_rental'?'vehicle_rental':row.category==='transfer'||row.category==='fast_track'||row.category==='driver'?'transfer':row.category==='cleaning'||row.category==='household'?'property_care':'professional_service';
  const price=money(row.priceAmount,'USD');
  return {...base(row,'serviceProviders'),kind,price:kind==='vehicle_rental'?{kind:'quote',indicative:price}:{kind:'fixed',rates:[{money:price,unit:basisForProvider(row.priceRate)}]},availability:{kind:'request'},terms:{category:row.category,...(row.offerType?{offerType:row.offerType}:{})}};
}
export function canonicalCharter(row:CharterListing,partner?:PartnerAccount):CanonicalOffer{
  requireValid([...charterIssues(row),...partnerIssues(row,partner,charterTrack(row.category))]);
  return {...base(row,'charters'),kind:row.category==='yacht'?'private_charter':'vehicle_rental',
    price:{kind:'fixed',rates:[{money:money(row.pricePerDay,'USD'),unit:'per_day'},{money:money(row.pricePerWeek,'USD'),unit:'week'}]},
    availability:{kind:'calendar',capacity:row.capacity},terms:{category:row.category}};
}
export function canonicalUnitOffer(input:{id:string;propertyId:string;destinationId:string;ownerId:string;publication:CanonicalOffer['publication'];source:'sellerListing'|'physicalUnit'|'propertyUnit';offer:UnitOffer}):CanonicalOffer {
  const {offer,source}=input,currency=unitOfferCurrency(offer,source);
  const price:CommercialPrice=offer.mode==='sale'?{kind:'fixed',rates:[{money:money(offer.price,currency),unit:'sale'}]}:
    {kind:'fixed',rates:([['night',offer.pricePerNight],['month',offer.pricePerMonth],['year',offer.pricePerYear]] as const).flatMap(([unit,amount])=>amount===undefined?[]:[{unit,money:money(amount,currency)}])};
  const kind:OfferKind=offer.mode==='sale'?offer.kind==='new'?'new_sale':offer.kind:offer.minStayDays<30?'accommodation':'lease';
  return {schemaVersion:INVENTORY_SCHEMA_VERSION,ref:{source,id:input.id,parentId:input.propertyId,destinationId:input.destinationId,offerKey:offer.mode==='sale'?'sale:'+offer.kind:'rent:'+offer.minStayDays+':'+(offer.maxStayDays??'')},supplier:{ownerId:input.ownerId},publication:input.publication,kind,price,availability:{kind:offer.mode==='sale'?'sale':'calendar'},terms:offer.mode==='sale'?{tenures:offer.tenures}:{minStayDays:offer.minStayDays,...(offer.maxStayDays===undefined?{}:{maxStayDays:offer.maxStayDays})}};
}
