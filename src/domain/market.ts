import type { CatalogOffering, CatalogVertical, PropertyComplex, ServiceProvider } from '../types';
import { isForSale } from './buySearch';

export const saleProject = (c: PropertyComplex) => isForSale(c.dealModes ?? []) && (
  !c.unitSummaries?.length || c.unitSummaries.some(u=>Number.isFinite(u.salePrice)&&u.salePrice>0&&(u.availableCount===undefined||u.availableCount>0))
);
export const experienceVertical = (v: CatalogVertical) =>
  v.isActive && (v.group === 'experiences' || v.group === 'custom');

export function serviceOfferings(rows: CatalogOffering[], verticals: CatalogVertical[], destination: string) {
  const services = new Set(verticals.filter(v => (v.group === 'services'||v.group==='mobility') && v.isActive).map(v => v.id));
  return rows.filter(o => o.approvalStatus === 'approved' && o.destinationId === destination && services.has(o.verticalId));
}

const SEED_PROVIDER_DEDUP_MAP: Record<string, string> = {
  prov_3: 'off_care_clean_phuket',
  prov_fasttrack_phuket: 'off_concierge_fasttrack_phuket',
  prov_transfer_phuket: 'off_concierge_transfer_phuket',
  prov_business_phuket: 'off_biz_company_phuket',
  prov_tax_phuket: 'off_biz_tax_phuket',
  prov_business_bali: 'off_biz_pma_bali',
};

export function uniqueProviders(providers: ServiceProvider[], offerings: CatalogOffering[], destination: string) {
  const ids = new Set(offerings.filter(o => o.approvalStatus === 'approved' && o.destinationId === destination).map(o => o.id));
  return providers.filter(p => p.approvalStatus === 'approved' && p.destinationId === destination && !ids.has(SEED_PROVIDER_DEDUP_MAP[p.id]));
}
