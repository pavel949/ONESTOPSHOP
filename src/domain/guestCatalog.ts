import type {CatalogOffering} from '../types';
import {withCanonicalSubcategories} from './catalogTaxonomy';

export function guestCatalogOfferings(rows: CatalogOffering[], allowSample = false) {
  return withCanonicalSubcategories(allowSample ? rows : rows.filter(row => row.sample !== true));
}
