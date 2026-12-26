import { detectDistrictInQuery } from './searchIntent';
import { EMPTY_BUY_CRITERIA, type BuyCriteria } from './buySearch';

/** The four equal first steps of the Phuket home. */
export const heroIntents = ['stay', 'buy', 'ask', 'read'] as const;
export type HeroIntent = (typeof heroIntents)[number];
export const isHeroIntent = (value: unknown): value is HeroIntent =>
  heroIntents.includes(value as HeroIntent);

/** Purchase filters a buyer wrote in their own words. Undefined: nothing we can filter by. */
export function buyRequest(text: string): BuyCriteria | undefined {
  const area = detectDistrictInQuery(text);
  const homeTypes: BuyCriteria['homeTypes'] = [];
  if (/вилл|villa|таунхаус|townhouse/i.test(text)) homeTypes.push('villa');
  if (/квартир|кондо|апартамент|condo|apartment|\bflat\b/i.test(text)) homeTypes.push('condo');
  const kinds: BuyCriteria['kinds'] = [];
  if (/новостро|off.?plan|new.?(build|development)/i.test(text)) kinds.push('new_build');
  if (/вторич|resale/i.test(text)) kinds.push('resale');
  if (!area && !homeTypes.length && !kinds.length) return undefined;
  return { ...EMPTY_BUY_CRITERIA, areas: area ? [area] : [], homeTypes, kinds };
}
