import type { BangCard } from './bangTypes';

// Editorial preview only. Prices refer to the arrangement at review time.
// Image source URLs appear above each record in gallery order.
const masha = {
  supplier: 'MashaFlower',
  supplierId: 'mashaflower-phuket',
  website: 'https://mashaflower.com/en',
  currency: 'THB' as const,
  businessPhone: '+66994019653',
  deliveryTerms:
    'Магазин требует полную предоплату. В Банг-Тао, Камале, Сурине и Лагуне доставка заказа свыше 5 000 ฿ бесплатна с 09:00 до 21:00, кроме праздников. Повторная доставка на тот же адрес платная.',
  deliveryTermsEn:
    'The shop requires full prepayment. Delivery in Bang Tao, Kamala, Surin and Laguna is free for orders over ฿5,000 from 09:00 to 21:00 except on holidays. Repeat deliveries to the same address incur a fee.',
  address: '28, Bangtao 5 Alley, Soi 9, Choeng Thale, Thalang, Phuket 83110',
  sources: ['https://mashaflower.com/en'],
};
const house = {
  supplier: 'The Flower House',
  supplierId: 'the-flower-house-phuket',
  website: 'https://www.theflowerhousephuket.com/',
  currency: 'THB' as const,
  businessPhone: '+66961747658',
  // Product pages and storefront banners disagree on hours and the free delivery threshold.
  deliveryTerms:
    'В заказ входит открытка с вашим текстом. Магазин предлагает ускоренную доставку за 60 минут. Уточните время и стоимость у флориста.',
  deliveryTermsEn:
    'A personalised message card is included. The shop offers a premium 60-minute delivery option. Confirm the time and fee with the florist.',
  address:
    '49/1 Boat Avenue, Choeng Thale–Ban Don Road, Choeng Thale, Thalang, Phuket 83110',
  sources: ['https://www.theflowerhousephuket.com/'],
};
export const flowers: BangCard[] = [
  // https://static.wixstatic.com/media/188b9f_3ec02a1f9ec846d48057317e40248451~mv2.png/v1/fit/w_500,h_500,q_90/file.png
  {
    ...house,
    id: 'flowers-sensational-love',
    name: 'Sensational Love',
    priceTHB: 2000,
    productType: 'bouquet',
    composition: ['Pink roses', 'Purple flowers', 'Greenery'],
    description:
      'Букет из розовых роз, сиреневых цветов и зелени в упаковке оттенка шампанского.',
    en: 'Pink roses, purple flowers and greenery in champagne-coloured wrapping.',
    tags: ['Букет', 'Розовые розы', 'Сиреневые цветы'],
    tagsEn: ['Bouquet', 'Pink roses', 'Purple flowers'],
    images: ['/bang/flowers/sensational-love.webp'],
    source:
      'https://www.theflowerhousephuket.com/product-page/sensational-love',
  },
  // https://static.wixstatic.com/media/188b9f_502b25e1cff54ffabb9e9917b4425213~mv2.png/v1/fit/w_500,h_500,q_90/file.png
  {
    ...house,
    id: 'flowers-papaya-pop',
    name: 'Papaya Pop',
    priceTHB: 2200,
    productType: 'bouquet',
    composition: ['Coral roses', 'Peach roses', 'Greenery'],
    description:
      'Коралловые и персиковые розы с яркими оранжевыми акцентами и зеленью. Упаковка оливкового цвета.',
    en: 'Coral and peach roses with orange accents and greenery in olive wrapping.',
    tags: ['Букет', 'Персиковые розы', 'Коралловые розы'],
    tagsEn: ['Bouquet', 'Peach roses', 'Coral roses'],
    images: ['/bang/flowers/papaya-pop.webp'],
    source: 'https://www.theflowerhousephuket.com/product-page/papaya-pop',
  },
  // https://static.wixstatic.com/media/188b9f_7c7dde6a76154410a39115196adab399~mv2.png/v1/fit/w_500,h_500,q_90/file.png
  {
    ...house,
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
    source: 'https://www.theflowerhousephuket.com/product-page/pacific-dream',
  },
  // https://mashaflower.com/storage/app/uploads/public/686/7f5/b2d/thumb_91_700_900_0_0_crop.webp
  // https://mashaflower.com/storage/app/uploads/public/686/7f5/b2d/thumb_90_700_900_0_0_crop.webp
  {
    ...masha,
    id: 'flowers-andromeda',
    name: 'Flower Box “Andromeda”',
    priceTHB: 3200,
    productType: 'box',
    composition: ['25 carnations', '1 hydrangea', '3 eucalyptus stems'],
    description:
      'В коробке диаметром 20–25 см собраны 25 гвоздик, одна гортензия и три веточки эвкалипта.',
    en: 'A 20–25 cm flower box with 25 carnations, one hydrangea and three eucalyptus stems.',
    tags: ['Цветы в коробке', 'Гвоздики', 'Гортензия'],
    tagsEn: ['Flower box', 'Carnations', 'Hydrangea'],
    images: ['/bang/flowers/andromeda.webp', '/bang/flowers/andromeda-2.webp'],
    source:
      'https://mashaflower.com/en/catalog/bukety/korobka-s-cvetami-andromeda',
  },
  // https://mashaflower.com/storage/app/uploads/public/686/d1e/388/thumb_163_700_900_0_0_crop.webp
  // https://mashaflower.com/storage/app/uploads/public/686/d1e/388/thumb_162_700_900_0_0_crop.webp
  {
    ...masha,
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
    source: 'https://mashaflower.com/en/catalog/bukety/buket-101-belaia-roza',
  },
  // https://mashaflower.com/storage/app/uploads/public/6b0/a33/644/thumb_857_700_900_0_0_crop.webp
  // https://mashaflower.com/storage/app/uploads/public/6b0/a33/644/thumb_858_700_900_0_0_crop.webp
  {
    ...masha,
    id: 'flowers-duet',
    name: 'Duet',
    priceTHB: 12900,
    productType: 'basket',
    composition: ['101 stems of spray roses', 'Carnations'],
    description:
      'Корзина размера L со 101 веткой кустовой розы. Композицию дополняют гвоздики и атласная лента.',
    en: 'A large basket with 101 stems of spray roses, carnations and satin ribbon.',
    tags: ['Корзина', 'Кустовые розы', 'Гвоздики'],
    tagsEn: ['Basket', 'Spray roses', 'Carnations'],
    images: ['/bang/flowers/duet.webp', '/bang/flowers/duet-2.webp'],
    source: 'https://mashaflower.com/en/catalog/bukety/korzina-s-cvetami-duet',
  },
];
