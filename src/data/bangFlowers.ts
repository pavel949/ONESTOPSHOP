import type { BangCard } from './bangTypes';

// Editorial preview only. Prices refer to the arrangement at review time.
// Original vendors and product links are stored separately for administrators.
const delivery = {
  currency: 'THB' as const,
  source: '',
  address: 'Bang Tao, Phuket',
  deliveryTerms:
    'Перед заказом уточните у команды состав композиции, итоговую цену и время доставки.',
  deliveryTermsEn:
    'Our team will confirm the arrangement, total and delivery window before ordering.',
};
export const flowers: BangCard[] = [
  {
    ...delivery,
    id: 'flowers-sensational-love',
    name: 'Sensational Love',
    priceTHB: 2000,
    productType: 'bouquet',
    composition: ['Pink roses', 'Purple flowers', 'Greenery'],
    description:
      'Розовые розы, сиреневые цветы и зелень в упаковке цвета шампанского.',
    en: 'Pink roses, purple flowers and greenery in champagne-coloured wrapping.',
    tags: ['Букет', 'Розовые розы', 'Сиреневые цветы'],
    tagsEn: ['Bouquet', 'Pink roses', 'Purple flowers'],
    images: ['/bang/flowers/sensational-love.webp'],
  },
  {
    ...delivery,
    id: 'flowers-papaya-pop',
    name: 'Papaya Pop',
    priceTHB: 2200,
    productType: 'bouquet',
    composition: ['Coral roses', 'Peach roses', 'Greenery'],
    description:
      'Букет из коралловых и персиковых роз с зеленью и ярко-оранжевыми акцентами. Упаковка оливкового цвета.',
    en: 'Coral and peach roses with orange accents and greenery in olive wrapping.',
    tags: ['Букет', 'Персиковые розы', 'Коралловые розы'],
    tagsEn: ['Bouquet', 'Peach roses', 'Coral roses'],
    images: ['/bang/flowers/papaya-pop.webp'],
  },
  {
    ...delivery,
    id: 'flowers-pacific-dream',
    name: 'Pacific Dream',
    priceTHB: 3000,
    productType: 'bouquet',
    composition: ['Hot pink blooms', 'Lilac-coloured blooms', 'Purple blooms'],
    description:
      'Ярко-розовые, сиреневые и фиолетовые цветы в голубой упаковке с розовой лентой.',
    en: 'Hot pink, lilac and purple blooms in blue wrapping tied with pink ribbon.',
    tags: ['Букет', 'Розовые цветы', 'Фиолетовые цветы'],
    tagsEn: ['Bouquet', 'Pink flowers', 'Purple flowers'],
    images: ['/bang/flowers/pacific-dream.webp'],
  },
  {
    ...delivery,
    id: 'flowers-andromeda',
    name: 'Flower Box “Andromeda”',
    priceTHB: 3200,
    productType: 'box',
    composition: ['25 carnations', '1 hydrangea', '3 eucalyptus stems'],
    description:
      '25 гвоздик, одна гортензия и три веточки эвкалипта в коробке диаметром 20–25 см.',
    en: 'A 20–25 cm flower box with 25 carnations, one hydrangea and three eucalyptus stems.',
    tags: ['Цветы в коробке', 'Гвоздики', 'Гортензия'],
    tagsEn: ['Flower box', 'Carnations', 'Hydrangea'],
    images: ['/bang/flowers/andromeda.webp', '/bang/flowers/andromeda-2.webp'],
  },
  {
    ...delivery,
    id: 'flowers-white-101',
    name: '101 White Roses',
    priceTHB: 11550,
    productType: 'bouquet',
    composition: ['101 white roses'],
    description: 'Букет из 101 белой розы в светлой упаковке с лентой.',
    en: 'A bouquet of 101 white roses in pale wrapping, finished with ribbon.',
    tags: ['Букет', 'Белые розы', '101 роза'],
    tagsEn: ['Bouquet', 'White roses', '101 roses'],
    images: ['/bang/flowers/white-101.webp', '/bang/flowers/white-101-2.webp'],
  },
  {
    ...delivery,
    id: 'flowers-duet',
    name: 'Duet',
    priceTHB: 12900,
    productType: 'basket',
    composition: ['101 stems of spray roses', 'Carnations'],
    description:
      'В корзине размера L — 101 ветка кустовой розы и гвоздики. Корзина украшена атласной лентой.',
    en: 'A large basket with 101 stems of spray roses, carnations and satin ribbon.',
    tags: ['Корзина', 'Кустовые розы', 'Гвоздики'],
    tagsEn: ['Basket', 'Spray roses', 'Carnations'],
    images: ['/bang/flowers/duet.webp', '/bang/flowers/duet-2.webp'],
  },
];
