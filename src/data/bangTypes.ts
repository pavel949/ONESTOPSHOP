// Source records are editorial only. They have no inventory, owner, payout or booking IDs.
export interface BangCard {
  area?: string;
  /** Extra discovery filters only. Never change the address, map pin or delivery district. */
  searchAreas?: string[];
  id: string;
  name: string;
  address: string;
  description: string;
  en: string;
  tags: string[];
  tagsEn: string[];
  images: string[];
  source: string;
  sources?: string[];
  lat?: number;
  lng?: number;
  priceTHB?: number;
  supplier?: string;
  supplierId?: string;
  website?: string;
  currency?: 'THB';
  productType?: 'bouquet' | 'box' | 'basket';
  composition?: string[];
  cuisine?: string[];
  businessPhone?: string;
  openingHours?: string;
  deliveryTerms?: string;
  deliveryTermsEn?: string;
  menuUrl?: string;
  project?: ProjectFacts;
}
export interface ProjectFacts {
  details?: { ru: string; en: string }[];
  propertyClass?: 'villa' | 'condo';
  developerRole?: 'operator' | 'brand';
  developerId: string;
  developerOrBrand: string;
  developerWebsite: string;
  developerDescription: string;
  developerDescriptionEn: string;
  specifications: Required<
    Pick<
      import('../types').ProjectSpecifications,
      'totalUnits' | 'buildings' | 'floors'
    >
  >;
  buildingLabels?: string[];
  minAreaSqm: number;
  maxAreaSqm: number;
  bedroomRange: [number, number];
  amenities: string[];
  amenitiesEn: string[];
  nearby: string[];
  nearbyEn: string[];
  sources: string[];
}
