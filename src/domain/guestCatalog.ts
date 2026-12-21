import type {CatalogOffering} from '../types';

export function guestCatalogOfferings(rows: CatalogOffering[], allowSample = false) {
  return allowSample ? rows : rows.filter(row => row.sample !== true);
}
