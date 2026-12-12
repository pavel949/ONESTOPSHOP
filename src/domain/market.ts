import type { CatalogOffering, CatalogVertical, PropertyComplex, ServiceProvider } from '../types';
import { isForSale } from './buySearch';

export const saleProject = (c: PropertyComplex) => c.minSalePrice > 0 || isForSale(c.dealModes);
export const experienceVertical = (v: CatalogVertical) =>
  v.isActive && (v.group === 'experiences' || v.group === 'mobility' || v.group === 'custom');

export function serviceOfferings(rows: CatalogOffering[], verticals: CatalogVertical[], destination: string) {
  const services = new Set(verticals.filter(v => v.group === 'services' && v.isActive).map(v => v.id));
  const defaults = ['property_care', 'arrival_concierge', 'business_services'];
  return rows.filter(o => o.destinationId === destination &&
    (services.size ? services.has(o.verticalId) : defaults.includes(o.verticalId)));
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
  const ids = new Set(offerings.map(o => o.id));
  return providers.filter(p => p.destinationId === destination && !ids.has(SEED_PROVIDER_DEDUP_MAP[p.id]));
}
