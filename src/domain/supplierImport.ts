import {supportedServiceCategories} from './serviceCategoryRegistry';
import {catalogIdentity, privateCatalogText} from './catalogValidation';
import type { CatalogVertical, OfferingPricingUnit, ServiceProvider, ServiceProviderCategory } from '../types';
import { availableExperiences, buildExperience, experienceCategories } from './supplierExperience';
import type { SupplierListing } from '../services/supplierPublication';
import { parseDelimited } from './unitImport';

export const supplierHeaders = {
  service: 'title,category,usd,pricingUnit,description',
  experience: 'title,verticalId,subcategory,area,usd,pricingUnit,duration,capacity,description',
  prices: 'kind,id,currentUsd,newUsd',
};
export const serviceAreaHeader = supplierHeaders.service + ',area';
export type ImportMode = keyof typeof supplierHeaders;
export const serviceCategories = supportedServiceCategories;
export const serviceUnits = ['per_visit','monthly','per_hour'] as const;
export const maxSupplierRows = 100;
const maxPreviewRows = 1000;
export const maxPreviewBytes = 2 * 1024 * 1024;
const maxSupplierBytes = 512 * 1024;
export type SupplierScope = {
  uid: string;
  destinationId: string;
  listings: SupplierListing[];
  verticals: CatalogVertical[];
  serviceCategoryIds?: readonly string[];
};
type Failure = 'format' | 'limits' | 'duplicate' | 'price' | 'service' | 'experience' | 'missing' | 'rate' | 'private';
type PlannedRow = {
  line: number;
  listing: SupplierListing;
  previous?: SupplierListing;
};
export type SupplierPlan = {
  uid: string;
  destinationId: string;
  rows: PlannedRow[];
  matched?: number[];
  errors: { line: number; reason: Failure }[];
};

export function eligiblePrices(scope: SupplierScope) {
  return scope.listings.filter(item => item.ownerId === scope.uid && item.destinationId === scope.destinationId &&
    (item.approvalStatus === 'pending' || item.approvalStatus === 'rejected') && item.updatedAt &&
    /^[A-Za-z0-9_][A-Za-z0-9_-]{0,127}$/.test(item.id));
}

export const supplierTitle = (item: SupplierListing) => 'name' in item ? item.name : item.title;
const kind = (item: SupplierListing) => 'name' in item ? 'service' : 'experience';
const identity = (mode: ImportMode, title: string) => mode + ':' + catalogIdentity(title);

export function supplierTemplate(mode: ImportMode, scope: SupplierScope) {
  if (mode !== 'prices') return (mode === 'service' ? serviceAreaHeader : supplierHeaders[mode]) + '\n';
  const lines = eligiblePrices(scope).map(item => [kind(item), item.id, item.priceAmount, item.priceAmount].join(','));
  return [supplierHeaders.prices,...lines].join('\n');
}

async function uniqueId(scope: SupplierScope, key: string) {
  const bytes = new TextEncoder().encode(JSON.stringify([scope.uid, scope.destinationId, key]));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return 'bulk_' + Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

// Preserve original Thai copy and identifiers. Normalize numeric inputs only.
const thaiDigits = (text:string) => text.replace(/[๐-๙]/g,d=>String(d.charCodeAt(0)-0x0e50));
const amount = (text: string) => /^\d{1,7}$/.test(text) ? Number(text) : NaN;

export async function planSupplierImport(mode: ImportMode, raw: string, scope: SupplierScope, multiBatch = false, resume = false): Promise<SupplierPlan> {
  const { uid, destinationId } = scope;
  const result: SupplierPlan = { uid, destinationId, rows: [], errors: [] };
  const fail = (line: number, reason: Failure) => {
    result.errors.push({line,reason});
    return result;
  };
  if (!uid || !destinationId || new TextEncoder().encode(raw).length > (multiBatch ? maxPreviewBytes : maxSupplierBytes)) return fail(1,'limits');
  let table: string[][];
  try { table = parseDelimited(raw); } catch { return fail(1,'format'); }
  const header = table.shift();
  const expected = mode === 'service' && header?.length === 6 ? serviceAreaHeader : supplierHeaders[mode];
  if (!header || !table.length || header.join(',') !== expected ||
      header.length !== expected.split(',').length) return fail(1,'format');
  if (table.length > (multiBatch ? maxPreviewRows : maxSupplierRows)) return fail(1,'limits');
  const seen = new Set<string>();
  const own = scope.listings.filter(item => item.ownerId === uid && item.destinationId === destinationId);
  const existing = new Set(own.flatMap(item => [identity(kind(item), supplierTitle(item)), item.id]));
  const stored = new Map(own.map(item => [kind(item) + ':' + item.id, item]));
  const byId = new Map(eligiblePrices(scope).map(item => [kind(item) + ':' + item.id, item]));
  for (const [index, cells] of table.entries()) {
    const line = index + 2;
    if (cells.length !== header.length) { fail(line,'format'); continue; }
    const numeric = mode==='prices'?[2,3]:mode==='service'?[2]:[4,7];
    for(const i of numeric)cells[i]=thaiDigits(cells[i]);
    const key = mode === 'prices' ? cells[0]+':'+cells[1] : identity(mode,cells[0]);
    if (seen.has(key)) { fail(line,'duplicate'); continue; }
    seen.add(key);
    if (mode === 'prices') {
      const applied = stored.get(key);
      if (resume && applied && applied.updatedAt && String(applied.priceAmount) === cells[3] &&
          amount(cells[2]) > 0 && cells[2] !== cells[3] && amount(cells[3]) > 0) {
        (result.matched ??= []).push(line);
        continue;
      }
      const previous = byId.get(key);
      if (!previous || String(previous.priceAmount) !== cells[2]) { fail(line,'missing'); continue; }
      const priceAmount = amount(cells[3]);
      if (!(priceAmount >= 1 && priceAmount <= ('name' in previous ? 100000 : 1000000))) {
        fail(line,'price'); continue;
      }
      if (priceAmount === previous.priceAmount) continue;
      const listing = {...previous, priceAmount};
      if ('name' in listing) {
        const priceRate = listing.priceRate.replace(/^\$\s*\d[\d,]*(?:\.\d+)?(?=\s*(?:\/|$))/, () => '$' + priceAmount);
        if (priceRate === listing.priceRate || priceRate.length > 64) { fail(line,'rate'); continue; }
        listing.priceRate = priceRate;
      }
      result.rows.push({line,previous,listing});
      continue;
    }
    const visible = mode === 'service' ? [cells[0],cells[4],cells[5] || ''] : [cells[0],cells[2],cells[3],cells[6],cells[8]];
    if (visible.some(value=>privateCatalogText(thaiDigits(value)))) { fail(line,'private'); continue; }
    if (catalogIdentity(cells[0]).length < 2 || /^[=+@-]/.test(catalogIdentity(cells[0]))) {
      fail(line,mode); continue;
    }
    const id = await uniqueId(scope, key);
    const applied = resume ? stored.get(mode + ':' + id) : undefined;
    if ((existing.has(key) || existing.has(id)) && !applied) { fail(line,'duplicate'); continue; }
    const base = {id, destinationId, ownerId:uid, approvalStatus:'pending' as const};
    if (mode === 'service') {
      const [name,category,usd,unit,description,area=''] = cells;
      const priceAmount = amount(usd);
      const labels: Record<typeof serviceUnits[number],string> = {per_visit:'Visit', monthly:'Month', per_hour:'Hour'};
      if (!(priceAmount >= 1 && priceAmount <= 100000)) { fail(line,'price'); continue; }
      if (area.length > 80 || name.length < 2 || name.length > 160 || !description || description.length > 1500 ||
          !serviceCategories.some(c=>c===category) || !(scope.serviceCategoryIds??serviceCategories).includes(category) || !serviceUnits.some(u=>u===unit)) {
        fail(line,'service'); continue;
      }
      const listing: ServiceProvider = {...base,...(area ? {area} : {}),name,description,category:category as ServiceProviderCategory,
        priceAmount,priceRate:'$'+priceAmount+' / '+labels[unit as typeof serviceUnits[number]],rating:0,verifiedBadge:false};
      result.rows.push({line,listing});
    } else {
      const [title,verticalId,subcategory,area,usd,unit,durationLabel,capacity,description] = cells;
      const input = buildExperience({title,verticalId,subcategory,area,priceAmount:amount(usd),
        pricingUnit:unit as OfferingPricingUnit,durationLabel,capacity:amount(capacity),description},
        scope.verticals,destinationId,false,'catalog');
      if (!input) { fail(line,'experience'); continue; }
      result.rows.push({line,listing:{...base,...input,image:'local://'+id}});
    }
    if (applied) {
      // Only compare values controlled by the source file. Moderation state, usage
      // counters and images can change independently and must never be overwritten.
      const planned = result.rows.pop()!.listing;
      const same = applied.updatedAt && (applied.area || '') === (planned.area || '') &&
        applied.priceAmount === planned.priceAmount && applied.description === planned.description &&
        ('name' in planned
          ? 'name' in applied && applied.name === planned.name && applied.category === planned.category &&
            applied.priceRate === planned.priceRate
          : 'title' in applied && applied.title === planned.title && applied.verticalId === planned.verticalId &&
            applied.subcategory === planned.subcategory && applied.capacity === planned.capacity &&
            applied.pricingUnit === planned.pricingUnit && applied.durationLabel === planned.durationLabel);
      if (same) (result.matched ??= []).push(line);
      else fail(line,'duplicate');
    }
  }
  return result;
}

export function validExperiencePath(listing: SupplierListing, vertical: CatalogVertical | undefined) {
  return 'verticalId' in listing && !!vertical && vertical.id === listing.verticalId &&
    availableExperiences([vertical]).length === 1 && experienceCategories(vertical).includes(listing.subcategory);
}


// Retain a single validation scope for the whole file. Never commit a prefix of
// a file with a duplicate or invalid row, even when the error is on the last page.
export function supplierBatch(plan: SupplierPlan): SupplierPlan {
  if (plan.errors.length) throw Error('unvalidated');
  return {...plan, rows: plan.rows.slice(0,maxSupplierRows)};
}
