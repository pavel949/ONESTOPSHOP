import type { CatalogOffering, CatalogVertical, OfferingPricingUnit } from '../types';

type Category = Pick<CatalogVertical, 'id' | 'group' | 'isActive' | 'subcategories'>;
type Draft = Pick<CatalogOffering, 'verticalId' | 'subcategory' | 'title' | 'area' | 'durationLabel' | 'description'> & {
  pricingUnit: OfferingPricingUnit | '';
  priceAmount: number | '';
  capacity: number | '';
};

export const emptyExperience: Draft = {
  title: '', verticalId: '', subcategory: '', area: '', durationLabel: '', description: '',
  pricingUnit: '', priceAmount: '', capacity: '',
};

// Keep quick publishing aligned with App.activeExperienceVerticals and the public category filters.
export function availableExperiences<T extends Category>(rows: T[]) {
  return rows.filter(row => row.isActive && ['experiences', 'custom'].includes(row.group));
}

export function experienceCategories(row?: Category): string[] {
  if (!row) return [];
  return row.subcategories?.length ? row.subcategories : ['Featured'];
}

export function buildExperience(draft: Draft, rows: Category[], destinationId: string, isAdmin: boolean, form: 'quick' | 'catalog' = 'quick', channel:'experiences'|'services'='experiences'):
  Omit<CatalogOffering, 'id' | 'ownerId' | 'approvalStatus' | 'image'> | null {
  const { verticalId, subcategory, pricingUnit, priceAmount, capacity } = draft;
  const category = (channel==='services'?rows.filter(v=>v.isActive&&(v.group==='services'||v.group==='mobility')):availableExperiences(rows)).find(row => row.id === verticalId);
  const title = draft.title.trim();
  const area = draft.area.trim();
  const durationLabel = draft.durationLabel.trim();
  const description = draft.description.trim();
  if (!destinationId || !category || !experienceCategories(category).includes(subcategory) ||
      (verticalId==='restaurants'&&pricingUnit!=='per_person')||(verticalId==='flowers'&&pricingUnit!=='per_visit')||
      !subcategory.trim() || subcategory.length > 80 || !pricingUnit ||
      !['per_trip', 'per_day', 'per_person', 'per_hour', 'per_visit', 'monthly'].includes(pricingUnit) ||
      priceAmount === '' || !Number.isInteger(priceAmount) || priceAmount < (form === 'quick' ? 10 : 1) || priceAmount > 1000000 ||
      capacity === '' || !Number.isInteger(capacity) || capacity < 1 || capacity > (form === 'quick' ? 80 : 500) ||
      title.length < 2 || title.length > 160 || !area || area.length > 80 ||
      !durationLabel || durationLabel.length > 60 || !description || description.length > 2000) return null;

  return { destinationId, verticalId, subcategory, title, area, durationLabel, description, priceAmount,
    capacity, pricingUnit, highlights: [], customAttributes: {}, managedByInHouseTeam: isAdmin };
}
