import type {CanonicalTaxonomiesRegistry,ServiceProviderCategory} from '../types';
import {DEFAULT_TAXONOMIES_REGISTRY} from '../utils/platformRegistries';
export type ServiceCategorySource='stored'|'missing'|'unavailable';
export const supportedServiceCategories=DEFAULT_TAXONOMIES_REGISTRY.serviceCategories.map(row=>row.id as ServiceProviderCategory);
export function isSupportedServiceCategory(id:string):id is ServiceProviderCategory {
  return supportedServiceCategories.some(category=>category===id);
}
// Storage may contain legacy or unsupported IDs. Do not delete them, but never offer
// IDs the ServiceProvider schema, rules and settlement engine cannot represent.
export function serviceCategoryOptions(value:unknown=undefined):CanonicalTaxonomiesRegistry['serviceCategories'] {
  const rows=value===undefined?DEFAULT_TAXONOMIES_REGISTRY.serviceCategories:value;
  if(!Array.isArray(rows))return [];
  const seen=new Set<string>();
  return rows.filter((row):row is CanonicalTaxonomiesRegistry['serviceCategories'][number]=>{
    if(!row||typeof row.id!=='string'||!isSupportedServiceCategory(row.id)||seen.has(row.id)||typeof row.labelRu!=='string'||typeof row.labelEn!=='string')return false;
    seen.add(row.id);return true;
  });
}
export const serviceCategoriesFromPayload=(payload:unknown):{categories:ReturnType<typeof serviceCategoryOptions>;source:ServiceCategorySource}=>{
  if(payload==null||typeof payload!=='object'||!Object.prototype.hasOwnProperty.call(payload,'serviceCategories'))
    return {categories:serviceCategoryOptions(),source:'missing'};
  return {categories:serviceCategoryOptions((payload as {serviceCategories:unknown}).serviceCategories),source:'stored'};
};
export function canCreateServiceCategory(category:string,rows:unknown,source?:ServiceCategorySource){
  return source!=='unavailable'&&serviceCategoryOptions(rows).some(row=>row.id===category);
}
