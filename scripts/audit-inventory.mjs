/**
 * Read-only inventory diagnostics. Never initializes Firebase, writes data or
 * guesses that an omitted collection is empty. See docs/inventory-audit/README.md.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const modelMap = {
  Stay: 'StayListing', InvestmentProperty: 'InvestmentProperty',
  PropertyComplex: 'PropertyComplex', PropertyUnit: 'PropertyUnit',
  ServiceProvider: 'ServiceProvider', CharterListing: 'CharterListing',
  CatalogVertical: 'CatalogVertical', CatalogOffering: 'CatalogOffering',
};
const setDiff = (a, b) => [...a].filter(x => !b.has(x)).sort();
export function schemaDrift(types, blueprint) {
  return Object.entries(modelMap).map(([entity, name]) => {
    const body = types.match(new RegExp('export interface '+name+' \\{([\\s\\S]+?)\\n\\}'))?.[1];
    if (!body || !blueprint.entities?.[entity]) throw Error('Missing model: '+name);
    const members = [...body.matchAll(/^  (\w+)(\?)?:/gm)].filter(m => !['handoverConfirmed','updatedAt'].includes(m[1]));
    const fields = new Set([...members.map(m=>m[1]),'createdAt','updatedAt']);
    const required = new Set([...members.filter(m=>!m[2]).map(m=>m[1]),'createdAt','updatedAt']);
    const schema = blueprint.entities[entity];
    const documented = new Set(Object.keys(schema.properties));
    const documentedRequired = new Set(schema.required);
    return { entity, name, missingFromBlueprint:setDiff(fields,documented),
      missingFromType:setDiff(documented,fields), requiredOnlyInBlueprint:setDiff(documentedRequired,required),
      requiredOnlyInType:setDiff(required,documentedRequired) };
  });
}

const codes = s => typeof s === 'string' ? s.normalize('NFKC').trim().toUpperCase().replace(/\s+/g,'') : '';
const text = s => typeof s==='string' && s.trim().length>0;
const object = x => x !== null && typeof x==='object' && !Array.isArray(x);
const number = n => typeof n==='number' && Number.isFinite(n);
const positive = n => number(n) && n>0;
const integer = n => Number.isSafeInteger(n);
const validDate = s => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
const modes = new Set(['rent_short','rent_long','buy_new','buy_resale','buy_assignment']);
const units = new Set(['per_trip','per_day','per_hour','per_person','per_visit','monthly']);
const categories = new Set(['legal','tax','visa','cleaning','driver','tutor','fast_track','transfer','household','business','auto_rental']);
const tenures = new Set(['freehold','leasehold_30','thai_company']);
const rootCollections = ['destinations','properties','stays','investmentProperties','developers','catalogVerticals','catalogOfferings','serviceProviders','charters','partnerAccounts','platformRegistries'];
const listingCollections = new Set(['properties','stays','investmentProperties','catalogOfferings','serviceProviders','charters']);
const childCollections = ['unitTypes','units','listings','phases','buildings'];
export function auditSnapshot(snapshot) {
  if (!object(snapshot) || !object(snapshot.documents) || !Array.isArray(snapshot.completeCollections) ||
      snapshot.completeCollections.some(x=>typeof x!=='string')) throw Error('Expected {documents: {path: document}, completeCollections: string[]}');
  const docs=new Map(Object.entries(snapshot.documents));
  const complete=new Set(snapshot.completeCollections);
  const findings=[];
  const add=(severity,code,path,detail) => findings.push({severity,code,path,detail});
  const missing=(path, target, code) => {
    if (docs.has(target)) return docs.get(target);
    const col=target.slice(0,target.lastIndexOf('/'));
    if (complete.has(col)) add('error',code,path,'Missing '+target);
    else add('unknown','UNVERIFIED_REFERENCE',path,'Collection not supplied as complete: '+col);
  };
  const identities=new Map(), publicIds=new Map();
  let documentsInspected=0;
  const unsupportedPaths=[];
  const expectAmount=(path,name,value,min=0)=> {
    if (!number(value)||value<min) add('error','INVALID_AMOUNT',path,name+' must be a finite number >= '+min);
  };
  for (const [path,d] of docs) {
    const p=path.split('/'), col=p[0], child=p[2], id=p.at(-1);
    if (p.length%2!==0 || !object(d)) {add('error','INVALID_DOCUMENT',path,'Expected a document path and object');continue;}
    const root=p.length===2 && listingCollections.has(col);
    const propertyChild=col==='properties'&&p.length===4&&childCollections.includes(child);
    if(!root&&!propertyChild&&!(p.length===2&&['catalogVerticals','partnerAccounts','developers','destinations'].includes(col))){unsupportedPaths.push(path);continue;}
    documentsInspected++;
    if(d.id!==id) add('error','ID_MISMATCH',path,'Document id and body id differ');
    if (root) {
      if(!text(d.ownerId)||!text(d.destinationId))add('error','MISSING_SCOPE',path,'ownerId/destinationId required');
      if(text(d.destinationId))missing(path,'destinations/'+d.destinationId,'UNKNOWN_DESTINATION');
      if(!['pending','approved','rejected'].includes(d.approvalStatus))add('error','INVALID_APPROVAL',path,'Unknown moderation state');
      if(!text(d.title??d.name))add('error','MISSING_TITLE',path,'Title/name required');
      if(d.approvalStatus==='approved'){
        if(!text(d.image)||!/^(https:\/\/)/.test(d.image))add('warning','PUBLIC_MEDIA_REVIEW',path,'Cover missing or not HTTPS; check licensed public asset');
        const same=publicIds.get(id);
        if(same)add('warning','BARE_ID_COLLISION',path,'Same public id appears in '+same+'; source must be part of identity');
        else publicIds.set(id,path);
      }
      if(text(d.partnerId)) {
        const partner=missing(path,'partnerAccounts/'+d.partnerId,'MISSING_PARTNER');
        if(object(partner)){
          if(partner.userId!==d.ownerId||partner.destinationId!==d.destinationId)add('error','PARTNER_SCOPE',path,'Partner owner or destination differs');
          if(d.approvalStatus==='approved'&&partner.status!=='approved')add('error','PARTNER_INACTIVE',path,'Approved listing with inactive partner');
          const group=docs.get('catalogVerticals/'+d.verticalId)?.group;
          const track=col==='properties'?'property_owner':col==='charters'?(d.category==='yacht'?'experience_operator':'service_provider'):
            col==='serviceProviders'?'service_provider':col==='catalogOfferings'&&group?(['experiences','custom'].includes(group)?'experience_operator':'service_provider'):null;
          if(track&&track!==partner.track)add('error','PARTNER_TRACK',path,'Partner track differs from listing');
        }
      }
      if(col==='catalogOfferings'){
        const v=missing(path,'catalogVerticals/'+d.verticalId,'UNKNOWN_VERTICAL');
        if(object(v)){
          if(d.approvalStatus==='approved'&&!v.isActive)add('error','INACTIVE_VERTICAL',path,'Published offering in inactive vertical');
          const allowed=Array.isArray(v.subcategories)&&v.subcategories.length?v.subcategories:['Featured'];
          if(!allowed.includes(d.subcategory))add('error','UNKNOWN_SUBCATEGORY',path,'Subcategory does not belong to vertical');
          const fields=Array.isArray(v.attributeSchema)?v.attributeSchema:[];
          if(object(d.customAttributes))for(const [key,val] of Object.entries(d.customAttributes)){
            const field=fields.find(f=>f?.key===key);
            if(field&&typeof val!==(field.type==='text'?'string':field.type))add('error','ATTRIBUTE_TYPE',path,'Wrong type for '+key);
            if(!field)add('warning','UNDECLARED_ATTRIBUTE',path,'Attribute not registered: '+key);
          }
        }
        if(!units.has(d.pricingUnit)||(d.verticalId==='restaurants'&&d.pricingUnit!=='per_person')||(d.verticalId==='flowers'&&d.pricingUnit!=='per_visit'))add('error','PRICING_UNIT',path,'Pricing unit incompatible with offering');
        expectAmount(path,'priceAmount',d.priceAmount,1);
        if(!integer(d.capacity)||d.capacity<1||d.capacity>500)add('error','CAPACITY',path,'Capacity must be integer 1–500');
      }
      if(col==='serviceProviders'){
        if(!categories.has(d.category))add('error','UNKNOWN_CATEGORY',path,'Invalid service category');
        expectAmount(path,'priceAmount',d.priceAmount,1);
        const rate=typeof d.priceRate==='string'?d.priceRate.match(/^\$\s*([\d,]+(?:\.\d+)?)(?:\s*\/|$)/):null;
        if(rate&&Number(rate[1].replaceAll(',',''))!==d.priceAmount)add('error','RATE_LABEL_MISMATCH',path,'Displayed USD label differs from amount');
        if(!rate)add('warning','UNSTRUCTURED_RATE',path,'Price label lacks parseable USD amount; review pricing semantics');
      }
      if(col==='charters'){
        if(!['car','yacht'].includes(d.category))add('error','UNKNOWN_CATEGORY',path,'Invalid fleet category');
        if(!integer(d.capacity)||d.capacity<1||d.capacity>200)add('error','CAPACITY',path,'Capacity must be integer 1–200');
        for(const k of ['pricePerDay','pricePerWeek'])expectAmount(path,k,d[k],1);
      }
      if(col==='stays')for(const k of ['pricePerNight','pricePerMonth'])expectAmount(path,k,d[k]);
      if(col==='investmentProperties')for(const k of ['purchasePrice','annualRevenue','maintenanceCost'])expectAmount(path,k,d[k],k==='purchasePrice'?1:0);
      if(col==='properties'){
        if(!Array.isArray(d.dealModes)||!d.dealModes.length||d.dealModes.length>5||new Set(d.dealModes).size!==d.dealModes.length||d.dealModes.some(m=>!modes.has(m)))add('error','DEAL_MODES',path,'Invalid/duplicate deal mode');
        if(d.dealModes?.length===5)add('warning','RULE_LIMIT',path,'Type allows five distinct modes, rules allow four');
        if(d.developerId)missing(path,'developers/'+d.developerId,'UNKNOWN_DEVELOPER');
        if(d.coordinates&&(!number(d.coordinates.lat)||Math.abs(d.coordinates.lat)>90||!number(d.coordinates.lng)||Math.abs(d.coordinates.lng)>180))add('error','COORDINATES',path,'Invalid latitude/longitude');
        for(const k of ['minPricePerNight','minPricePerMonth','minSalePrice'])expectAmount(path,k,d[k]);
        if(Array.isArray(d.unitSummaries)){
          const seen=new Set();
          for(const s of d.unitSummaries){
            if(!object(s)||!text(s.unitId)||!integer(s.availableCount)||s.availableCount<0){add('error','INVALID_SUMMARY',path,'Malformed summary');continue;}
            if(seen.has(s.unitId))add('error','DUPLICATE_SUMMARY',path,'Repeated unit summary '+s.unitId);
            seen.add(s.unitId);
          }
        }else add('error','INVALID_SUMMARY',path,'unitSummaries is not an array');
      }
    }
    if(propertyChild){
      const pid=p[1], parent=missing(path,'properties/'+pid,'MISSING_PROPERTY');
      if(d.propertyId!==pid)add('error','PROPERTY_SCOPE',path,'propertyId differs from path');
      if(object(parent)&&child!=='listings'&&d.ownerId!==parent.ownerId)add('error','PROPERTY_OWNER',path,'Child owner differs from parent');
      if(d.phaseId)missing(path,'properties/'+pid+'/phases/'+d.phaseId,'MISSING_PHASE');
      if(d.buildingId) {
        const b=missing(path,'properties/'+pid+'/buildings/'+d.buildingId,'MISSING_BUILDING');
        if(object(b)&&b.phaseId&&d.phaseId&&b.phaseId!==d.phaseId)add('error','BUILDING_PHASE',path,'Building belongs to a different phase');
      }
      if(d.typeId)missing(path,'properties/'+pid+'/unitTypes/'+d.typeId,'MISSING_UNIT_TYPE');
      if(child==='units'){
        const key=JSON.stringify([pid,d.buildingId??'',codes(d.unitCode)]);
        if(!codes(d.unitCode))add('error','UNIT_CODE',path,'Missing physical unit code');
        else if(identities.has(key))add('error','DUPLICATE_PHYSICAL_UNIT',path,'Same physical address as '+identities.get(key));
        else identities.set(key,path);
        if(d.syncedAt&&!validDate(d.syncedAt))add('error','SYNC_DATE',path,'syncedAt is not an actual ISO date');
      }
      if(child==='listings'&&d.approvalStatus==='approved'){
        if(!d.physicalUnitId)add('error','UNBOUND_LISTING',path,'Approved seller listing has no physical unit link');
        else {
          const u=missing(path,'properties/'+pid+'/units/'+d.physicalUnitId,'MISSING_PHYSICAL_UNIT');
          if(object(u)&&(codes(u.unitCode)!==codes(d.unitCode)||(u.buildingId??'')!==(d.buildingId??'')))add('error','PHYSICAL_IDENTITY',path,'Seller listing and unit have different address');
          if(object(u)&&d.status==='available'&&u.status!=='available')add('warning','LISTING_STATUS',path,'Available seller listing linked to unavailable physical unit');
        }
      }
      if(['units','listings','unitTypes'].includes(child)){
        if(child==='unitTypes'){
          if(!integer(d.availableCount)||d.availableCount<0)add('error','AVAILABLE_COUNT',path,'Invalid unit type count');
          if(d.availabilityStatus!=='available'&&d.availableCount>0)add('warning','COUNT_STATUS',path,'Unavailable type with positive count');
        }
        if(!Array.isArray(d.offers)){
          if(child!=='unitTypes'||d.offers!==undefined)add('error','INVALID_OFFERS',path,'Offers must be an array');
        }else{
          const rent=[];
          for(const [i,o] of d.offers.entries()){
            if(!object(o)){add('error','INVALID_OFFER',path,'Malformed offer '+i);continue;}
            if(o.mode==='sale'){
              if(!['new','resale','assignment'].includes(o.kind)||!positive(o.price)||!Array.isArray(o.tenures)||!o.tenures.length||o.tenures.some(t=>!tenures.has(t)))add('error','INVALID_SALE_OFFER',path,'Invalid sale offer '+i);
            }else if(o.mode==='rent'){
              if(!integer(o.minStayDays)||o.minStayDays<1||(o.maxStayDays!==undefined&&(!integer(o.maxStayDays)||o.maxStayDays<o.minStayDays)))add('error','INVALID_RENT_RANGE',path,'Invalid stay bounds for offer '+i);
              else rent.push(o.minStayDays);
              const rates=[o.pricePerNight,o.pricePerMonth,o.pricePerYear].filter(v=>v!==undefined);
              if(!rates.length||rates.some(r=>!positive(r)))add('error','INVALID_RENT_PRICE',path,'Invalid rental rate for offer '+i);
            }else add('error','UNKNOWN_OFFER_MODE',path,'Unknown offer mode '+i);
          }
          if(rent.length&&d.minRentStayDays!==Math.min(...rent))add('error','RENT_MIN_MISMATCH',path,'minRentStayDays must equal minimum actual rent offer');
          if(rent.some(n=>n<30)&&parent?.destinationId==='phuket'&&!(parent?.legal?.rentalLicense==='hotel_licensed'&&validDate(parent.legal.reviewedAt)))add('error','SHORT_STAY_REVIEW',path,'Short-rental offer without verified licence in Phuket model');
        }
      }
    }
  }
  const expected=[...rootCollections];
  for(const path of docs.keys())if(/^properties\/[^/]+$/.test(path))for(const c of childCollections)expected.push(path+'/'+c);
  const uncheckedCollections=expected.filter(c=>!complete.has(c)).sort();
  return {documentsSupplied:docs.size, documentsInspected, unsupportedPaths, completeCollections:[...complete].sort(), uncheckedCollections,
    counts:Object.fromEntries(['error','warning','unknown'].map(s=>[s,findings.filter(f=>f.severity===s).length])), findings};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const snapshot=process.argv[2];
  const report=snapshot?auditSnapshot(JSON.parse(readFileSync(snapshot,'utf8'))):
    schemaDrift(readFileSync(new URL('../src/types.ts',import.meta.url),'utf8'),JSON.parse(readFileSync(new URL('../firebase-blueprint.json',import.meta.url),'utf8')));
  console.log(JSON.stringify(report,null,2));
  if(snapshot&&report.counts.error)process.exitCode=1;
}
