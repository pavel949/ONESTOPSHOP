import type { emptyExperience } from './supplierExperience';

type Base = { priceAmount: number | ''; description: string };
type Service = Base & { name: string };
type Tour = typeof emptyExperience;
type Step = {
  id: string;
  ru: string;
  en: string;
  done: boolean;
  target: string;
};
const valid = (s: string, min: number, max: number) =>
  s.trim().length >= min && s.trim().length <= max;
const number = (n: number | '', min: number, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;

export function listingSteps(
  draft: Service | Tour,
  direction = true,
  subcategories: string[] = [],
) {
  const result: Step[] = [];
  const add = (
    id: string,
    ru: string,
    en: string,
    done: boolean,
    target = id,
  ) => result.push({ id, ru, en, done, target });
  if ('name' in draft) {
    add('service-name', 'Название', 'Name', valid(draft.name, 2, 160));
    add('service-category', 'Категория', 'Category', direction);
    add(
      'service-price',
      'Цена',
      'Price',
      number(draft.priceAmount, 10, 100000),
    );
    add(
      'service-description',
      'Что входит',
      'Included',
      valid(draft.description, 1, 1500),
    );
  } else {
    add('quick-title', 'Название', 'Title', valid(draft.title, 2, 160));
    add(
      'quick-direction',
      'Направление',
      'Category',
      direction && !!draft.verticalId,
    );
    add('quick-area', 'Район', 'Area', valid(draft.area, 1, 80));
    add(
      'quick-sub',
      'Подкатегория',
      'Subcategory',
      direction && subcategories.includes(draft.subcategory),
      direction ? 'quick-sub' : 'quick-direction',
    );
    const fixed =
      draft.verticalId === 'restaurants'
        ? 'per_person'
        : draft.verticalId === 'flowers'
          ? 'per_visit'
          : '';
    add(
      'quick-unit',
      'Единица цены',
      'Pricing unit',
      fixed ? draft.pricingUnit === fixed : !!draft.pricingUnit,
      fixed ? 'quick-direction' : 'quick-unit',
    );
    add(
      'quick-priceAmount',
      'Цена',
      'Price',
      number(draft.priceAmount, 10, 1000000),
    );
    add(
      'quick-durationLabel',
      'Длительность',
      'Duration',
      valid(draft.durationLabel, 1, 60),
    );
    add(
      'quick-capacity',
      'Вместимость',
      'Capacity',
      number(draft.capacity, 1, 80),
    );
    add(
      'quick-description',
      'Что входит',
      'Included',
      valid(draft.description, 1, 2000),
    );
  }
  return result;
}
