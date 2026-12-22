import type { CatalogVertical } from '../types';
import { destinationDay, destinationZone } from './destinationClock';

export const cuisines: Record<string, string> = {
  'Thai cuisine': 'Тайская кухня',
  Seafood: 'Морепродукты',
  Italian: 'Итальянская кухня',
  Japanese: 'Японская кухня',
  International: 'Международная кухня',
  Vegetarian: 'Вегетарианская кухня',
};
export const localMarkets: CatalogVertical[] = [
  {
    id: 'restaurants',
    slug: 'restaurants',
    group: 'experiences',
    title: 'Restaurants',
    titleRu: 'Рестораны',
    description: 'Table requests only. Pay the restaurant directly.',
    descriptionRu: 'Запрос столика. Оплата в ресторане.',
    subcategories: Object.keys(cuisines),
    commissionRate: 0,
    slaMinutes: 30,
    sortOrder: 5,
    isActive: true,
    attributeSchema: [],
  },
  {
    id: 'flowers',
    slug: 'flowers',
    group: 'services',
    title: 'Flowers',
    titleRu: 'Цветы',
    description: 'Bouquets and baskets with local delivery',
    descriptionRu: 'Букеты и корзины с доставкой',
    subcategories: ['Bouquet delivery', 'Flower basket'],
    commissionRate: 0,
    slaMinutes: 30,
    sortOrder: 6,
    isActive: true,
    attributeSchema: [],
  },
];

export function tableRequest(
  destination: string,
  date: string,
  time: string,
  count: number,
  capacity: number,
  now = new Date(),
) {
  const today = destinationDay(destination, now);
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: destinationZone(destination),
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    date < today ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    (date === today && time <= clock) ||
    !Number.isInteger(count) ||
    count < 1 ||
    !Number.isInteger(capacity) ||
    count > Math.min(100, capacity)
  )
    return null;
  return {
    checkInDate: date,
    guests: count,
    message:
      'Table request · ' +
      date +
      ' ' +
      time +
      ' (' +
      destinationZone(destination) +
      ') · ' +
      count +
      ' guests',
  };
}
