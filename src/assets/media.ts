export { heroPhuketVilla, resortHotelPhuket, experienceSeaCatamaran, charterCarSuv, stayLagunaCondo, experienceWellnessCulinary };
import heroPhuketVilla from './images/hero_phuket_villa_1796782388258.webp';
import stayLagunaCondo from './images/stay_laguna_condo_1796782389166.webp';
import stayRawaiApartment from './images/stay_rawai_apartment_1796782390571.webp';
import stayBaliVilla from './images/stay_bali_villa_1796782389139.webp';
import stayChiangMaiStudio from './images/stay_chiang_mai_studio_1796782389497.webp';
import charterYachtPhuket from './images/charter_yacht_phuket_1796784005672.webp';
import charterCarSuv from './images/charter_car_suv_1796784005386.webp';
import resortHotelPhuket from './images/resort_hotel_phuket_1796785059075.webp';
import experienceSeaCatamaran from './images/experience_sea_catamaran_1796785057326.webp';
import experienceWellnessCulinary from './images/experience_wellness_culinary_1796785060099.webp';
import floorplan1BrCondo from './images/floorplan_1br_condo_1796788396200.webp';
import floorplan2BrResort from './images/floorplan_2br_resort_1796788396618.webp';
import floorplan3BrVilla from './images/floorplan_3br_villa_1796788399321.webp';

export const DESTINATION_HERO_MEDIA: Record<string, string> = {
  phuket: heroPhuketVilla,
  bali: stayBaliVilla,
  chiang_mai: stayChiangMaiStudio,
};

export const FLOORPLAN_PRESETS: { id: string; label: string; src: string }[] = [
  { id: 'preset://floorplan_1br', label: '1BR Architectural Suite Blueprint (58 sqm)', src: floorplan1BrCondo },
  { id: 'preset://floorplan_2br', label: '2BR Oceanfront Residence Blueprint (115 sqm)', src: floorplan2BrResort },
  { id: 'preset://floorplan_3br', label: '3–4BR Pool Villa Estate Blueprint (340 sqm)', src: floorplan3BrVilla },
];

export const CURATED_PHOTO_PRESETS: { id: string; label: string; src: string }[] = [
  { id: 'preset://phuket_villa', label: 'Phuket Oceanfront Pool Villa', src: heroPhuketVilla },
  { id: 'preset://resort_hotel', label: 'Beachfront Luxury Resort Suite', src: resortHotelPhuket },
  { id: 'preset://laguna_condo', label: 'Modern Lagoon Condominium', src: stayLagunaCondo },
  { id: 'preset://rawai_apartment', label: 'Tropical Garden Residence', src: stayRawaiApartment },
  { id: 'preset://bali_villa', label: 'Cliffside Infinity Villa', src: stayBaliVilla },
  { id: 'preset://chiangmai_loft', label: 'Heritage Corner Loft', src: stayChiangMaiStudio },
  { id: 'preset://dining_wellness', label: 'In-Villa Dining & Spa Suite', src: experienceWellnessCulinary },
  { id: 'preset://sea_panorama', label: 'Andaman Sea Horizon', src: experienceSeaCatamaran },
];

const PRESET_SRC_BY_ID: Record<string, string> = Object.fromEntries([
  ...CURATED_PHOTO_PRESETS.map((p) => [p.id, p.src]),
  ...FLOORPLAN_PRESETS.map((p) => [p.id, p.src]),
]);

const LISTING_MEDIA_MAP: Record<string, string> = {
  stay_1: heroPhuketVilla,
  stay_2: stayLagunaCondo,
  stay_3: stayRawaiApartment,
  stay_4: heroPhuketVilla,
  stay_bal_1: stayBaliVilla,
  stay_bal_2: stayLagunaCondo,
  stay_bal_3: stayBaliVilla,
  stay_cm_1: stayChiangMaiStudio,
  stay_cm_2: stayBaliVilla,
  prop_phuket_resort_1: resortHotelPhuket,
  prop_phuket_newbuild_1: stayLagunaCondo,
  prop_phuket_villa_resale: heroPhuketVilla,
  prop_phuket_condo_layan: stayRawaiApartment,
  prop_phuket_hotel_kamala: resortHotelPhuket,
  prop_bali_resort_1: stayBaliVilla,
  prop_cm_condo_1: stayChiangMaiStudio,
  inv_1: stayLagunaCondo,
  inv_2: heroPhuketVilla,
  inv_3: stayRawaiApartment,
  inv_4: heroPhuketVilla,
  inv_bal_1: stayBaliVilla,
  inv_bal_2: heroPhuketVilla,
  inv_cm_1: stayChiangMaiStudio,
  ch_yacht_1: charterYachtPhuket,
  ch_yacht_2: charterYachtPhuket,
  ch_yacht_bal_1: charterYachtPhuket,
  ch_car_1: charterCarSuv,
  ch_car_2: charterCarSuv,
  ch_car_bal_1: charterCarSuv,
  ch_car_cm_1: charterCarSuv,
  off_sea_catamaran_phuket: experienceSeaCatamaran,
  off_sea_yacht_phuket: charterYachtPhuket,
  off_show_carnival_phuket: '/demo/c09.webp',
  off_food_chef_phuket: experienceWellnessCulinary,
  off_wellness_villa_phuket: experienceWellnessCulinary,
  off_nature_golf_phuket: '/demo/c13.webp',
  off_sea_bali_penida: experienceSeaCatamaran,
  off_wellness_ubud: experienceWellnessCulinary,
};

export function resolveFloorplanImage(floorplanImage?: string, bedrooms = 1): string {
  if (floorplanImage) {
    if (PRESET_SRC_BY_ID[floorplanImage]) return PRESET_SRC_BY_ID[floorplanImage];
    if (
      floorplanImage.startsWith('https://') ||
      floorplanImage.startsWith('http://') ||
      floorplanImage.startsWith('data:')
    ) {
      return floorplanImage;
    }
  }
  if (bedrooms >= 3) return floorplan3BrVilla;
  if (bedrooms === 2) return floorplan2BrResort;
  return floorplan1BrCondo;
}

export function resolveListingImage(id: string, area?: string, destinationId?: string): string {
  if (id.startsWith('https://catalog-preview.invalid/')) {
    id = id.slice('https://catalog-preview.invalid/'.length);
  }
  // A gallery can pass an already-resolved Vite asset back to PropertyMedia.
  if (id.startsWith('/') && !id.startsWith('//')) return id;
  if (PRESET_SRC_BY_ID[id]) {
    return PRESET_SRC_BY_ID[id];
  }
  if (id.startsWith('https://') || id.startsWith('http://') || id.startsWith('data:')) {
    return id;
  }
  if (LISTING_MEDIA_MAP[id]) {
    return LISTING_MEDIA_MAP[id];
  }
  const normalizedId = id.toLowerCase();
  if (normalizedId.includes('catamaran') || normalizedId.includes('sea') || normalizedId.includes('island')) {
    return experienceSeaCatamaran;
  }
  if (normalizedId.includes('chef') || normalizedId.includes('food') || normalizedId.includes('wellness') || normalizedId.includes('spa')) {
    return experienceWellnessCulinary;
  }
  if (normalizedId.includes('resort') || normalizedId.includes('hotel')) {
    return resortHotelPhuket;
  }
  if (normalizedId.includes('yacht')) {
    return charterYachtPhuket;
  }
  if (normalizedId.includes('car') || normalizedId.includes('auto') || normalizedId.includes('suv')) {
    return charterCarSuv;
  }
  const normalizedArea = (area || '').toLowerCase();
  if (normalizedArea.includes('marina') || normalizedArea.includes('ao po') || normalizedArea.includes('benoa') || normalizedArea.includes('pier')) {
    return experienceSeaCatamaran;
  }
  if (normalizedArea.includes('kamala') || normalizedArea.includes('patong') || normalizedArea.includes('karon')) {
    return resortHotelPhuket;
  }
  if (normalizedArea.includes('canggu') || normalizedArea.includes('ubud') || normalizedArea.includes('uluwatu')) {
    return stayBaliVilla;
  }
  if (normalizedArea.includes('nimman') || normalizedArea.includes('mae rim')) {
    return stayChiangMaiStudio;
  }
  if (normalizedArea.includes('rawai') || normalizedArea.includes('kata') || normalizedArea.includes('layan')) {
    return stayRawaiApartment;
  }
  if (normalizedArea.includes('cherngtalay') || normalizedArea.includes('laguna')) {
    return stayLagunaCondo;
  }
  if (destinationId && DESTINATION_HERO_MEDIA[destinationId]) {
    return DESTINATION_HERO_MEDIA[destinationId];
  }
  return heroPhuketVilla;
}

export function resolvePropertyGallery(
  id: string,
  area?: string,
  destinationId?: string,
  customGallery?: string[]
): string[] {
  const customResolved = (customGallery || [])
    .map((item) => resolveListingImage(item, area, destinationId))
    .filter(Boolean);

  const primary = customResolved[0] || resolveListingImage(id, area, destinationId);
  const pool =
    destinationId === 'bali'
      ? [stayBaliVilla, resortHotelPhuket, experienceWellnessCulinary, stayRawaiApartment, experienceSeaCatamaran]
      : destinationId === 'chiang_mai'
        ? [stayChiangMaiStudio, stayLagunaCondo, stayRawaiApartment, experienceWellnessCulinary, heroPhuketVilla]
        : [heroPhuketVilla, resortHotelPhuket, stayLagunaCondo, stayRawaiApartment, experienceWellnessCulinary];

  const merged = [...customResolved, primary, ...pool];
  const unique: string[] = [];
  for (const src of merged) {
    if (!unique.includes(src)) {
      unique.push(src);
    }
    if (unique.length >= 5) break;
  }
  while (unique.length < 5) {
    unique.push(pool[unique.length % pool.length]);
  }
  return unique;
}

// Resolve only explicit bundled references on sample rows. Never substitute a generic photo for live inventory.
export function withPreviewMedia<T extends {id: string; image?: string}>(row: T): T {
  const prefix = row.image?.startsWith('https://catalog-preview.invalid/') ? 'https://catalog-preview.invalid/' : 'local://';
  if (!row.image?.startsWith(prefix)) return row;
  if (row.id === 'off_care_clean_phuket') return {...row, image: '/demo/c03.webp'};
  if (row.id === 'off_care_repair_phuket') return {...row, image: '/demo/c05.webp'};
  const id = row.image.slice(prefix.length);
  return Object.hasOwn(LISTING_MEDIA_MAP, id) ? {...row, image: LISTING_MEDIA_MAP[id]} : row;
}

/** Home hero: Surin Beach, Phuket. Wikimedia Commons, CC BY-SA 4.0; resized and re-encoded. */
export const HERO_PHOTO_CREDIT = {
  author: 'Jpatokal',
  license: 'CC BY-SA 4.0',
  url: 'https://commons.wikimedia.org/wiki/File:Surin_Beach.JPG',
} as const;
