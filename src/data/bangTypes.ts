// Source records are editorial only. They have no inventory, owner, payout or booking IDs.
export interface BangCard {
  area?: string;
  /** Extra discovery filters only. Never change the address, map pin or delivery district. */
  /** Neighbouring districts this home is also searched under. */
  searchAreas?: string[];
  id: string;
  name: string;
  address: string;
  description: string;
  en: string;
  tags: string[];
  tagsEn: string[];
  images: string[];
  /** Set by an operator edit. */
  hidden?: boolean;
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
  bouquetSize?: 'S' | 'M' | 'L';
  composition?: string[];
  cuisine?: string[];
  diningPlaces?: string[];
  diningOccasions?: string[];
  businessPhone?: string;
  openingHours?: string;
  deliveryTerms?: string;
  deliveryTermsEn?: string;
  menuUrl?: string;
  project?: ProjectFacts;
  /** Reference material only. Never used to reserve or sell a unit. */
  development?: DevelopmentKit;
  sourceDefaults?: import("../domain/developerSources").DeveloperSources;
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

export interface DevelopmentKit {
  clubImage:string
  areaMap:string
  interiors:string[]
  masterplan:string
  phase:number
  siteSqm:number
  completionMonth:string
  handoverQuarter:string
  termsDate:string
  tenures:string[]
  reservationTHB:number
  maintenanceTHBPerSqmMonth:number
  sinkingFundTHBPerSqm:number
  feesDate:string
  paymentSchedule:number[]
  extendedLeaseSchedule?:number[]
  permit:string
  eia:string
  parking:number
  plans: {block:string;name:string;area:number;bedrooms:number;id:string;image:string}[]
  docs: Record<string,string>
  videos: {name:string;id:string}[]
  tours: {name:string;url:string}[]
  asOf: string
  pricing: string
  ranges: {beds:number;low:number;high:number;price:number}[]
  units: {code:string;beds:number;sqm:number;price:number;furniture:number;houseware:number}[]
}
