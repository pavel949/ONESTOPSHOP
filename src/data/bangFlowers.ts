import type { BangCard } from './bangTypes';

// Editorial preview only. Prices refer to the arrangement at review time.
// Original vendors and product links are stored separately for administrators.
const delivery = {
  currency: 'THB' as const,
  source: '',
  address: 'Bang Tao, Phuket',
};
const handTied = {
  ...delivery,
  deliveryTerms:
    'Открытка входит в стоимость. Укажите текст, адрес и удобное время. Подтвердим сезонный состав букета и цену с доставкой до оформления заказа.',
  deliveryTermsEn:
    'A message card is included. Send your note, address and preferred time. We will confirm seasonal flowers, delivery and the total before you order.',
};
const localDelivery = {
  ...delivery,
  deliveryTerms:
    'Можно забрать заказ самостоятельно в Бангтао. Для доставки укажите адрес и удобное время. До оформления уточним стоимость и доступный интервал.',
  deliveryTermsEn:
    'Pickup is available in Bang Tao. For delivery, provide an address and preferred time. We will check the fee and available window before you order.',
};
const largeArrangement = {
  ...delivery,
  deliveryTerms:
    'По условиям магазина первая доставка по одному адресу в Бангтао с 09:00 до 21:00 бесплатна при заказе свыше 5 000 ฿, кроме праздничных периодов. Подтвердим условия на выбранную дату.',
  deliveryTermsEn:
    'For orders over ฿5,000, the first delivery to one Bang Tao address is free between 9 am and 9 pm outside holiday periods. We will confirm the terms for your date.',
};
export const flowers: BangCard[] = [
  {
    ...handTied,
    id: 'flowers-sensational-love',
    name: 'Sensational Love',
    priceTHB: 2000,
    productType: 'bouquet',
    composition: ['Pink roses', 'Purple flowers', 'Greenery'],
    description:
      'Розовые розы и мелкие сиреневые цветы с зеленью. Светлая упаковка и атласная лента оттенка шампанского подчёркивают нежные тона букета.',
    en: 'Pink roses, small purple flowers and greenery in champagne-coloured wrapping with a satin ribbon.',
    tags: ['Букет', 'Розовые розы', 'Сиреневые цветы', 'Свидание'],
    tagsEn: ['Bouquet', 'Pink roses', 'Purple flowers', 'Date night'],
    images: ['/bang/flowers/sensational-love.webp'],
  },
  {
    ...handTied,
    id: 'flowers-papaya-pop',
    name: 'Papaya Pop',
    priceTHB: 2200,
    productType: 'bouquet',
    composition: ['Coral roses', 'Peach roses', 'Greenery'],
    description:
      'Коралловые и персиковые розы с ярко-оранжевыми цветами и зеленью. Букет в оливковой упаковке с розовой лентой подойдёт для поздравления с днём рождения.',
    en: 'Coral and peach roses, orange flowers and greenery in olive wrapping with a pink ribbon for a birthday gift.',
    tags: ['Букет', 'Персиковые розы', 'Коралловые розы', 'День рождения'],
    tagsEn: ['Bouquet', 'Peach roses', 'Coral roses', 'Birthday'],
    images: ['/bang/flowers/papaya-pop.webp'],
  },
  {
    ...handTied,
    id: 'flowers-pacific-dream',
    name: 'Pacific Dream',
    priceTHB: 3000,
    productType: 'bouquet',
    composition: ['Hot pink blooms', 'Lilac-coloured blooms', 'Purple blooms'],
    description:
      'Ярко-розовые цветы в центре букета обрамляют сиреневые и фиолетовые соцветия. Голубая упаковка перевязана широкой розовой лентой.',
    en: 'Hot pink, lilac and purple blooms in blue wrapping tied with pink ribbon.',
    tags: ['Букет', 'Розовые цветы', 'Фиолетовые цветы'],
    tagsEn: ['Bouquet', 'Pink flowers', 'Purple flowers'],
    images: ['/bang/flowers/pacific-dream.webp'],
  },
  {
    ...localDelivery,
    id: 'flowers-andromeda',
    name: 'Flower Box “Andromeda”',
    priceTHB: 3200,
    productType: 'box',
    composition: ['25 carnations', '1 hydrangea', '3 eucalyptus stems'],
    description:
      '25 гвоздик, одна гортензия и три веточки эвкалипта в круглой коробке диаметром 20–25 см. Композицию можно поставить на стол без вазы.',
    en: 'A round box measuring 20–25 cm across holds 25 carnations, one hydrangea and three eucalyptus stems. No vase needed.',
    tags: ['Цветы в коробке', 'Гвоздики', 'Гортензия', 'Эвкалипт'],
    tagsEn: ['Flower box', 'Carnations', 'Hydrangea', 'Eucalyptus'],
    images: ['/bang/flowers/andromeda.webp', '/bang/flowers/andromeda-2.webp'],
  },
  {
    ...largeArrangement,
    id: 'flowers-white-101',
    name: '101 White Roses',
    priceTHB: 11550,
    productType: 'bouquet',
    composition: ['101 white roses'],
    description:
      '101 белая роза в светлой упаковке с лентой. Крупный круглый букет для свадьбы или годовщины.',
    en: 'A large, round bouquet of 101 white roses in pale wrapping with ribbon for a wedding or anniversary.',
    tags: ['Букет', 'Белые розы', '101 роза', 'Свадьба', 'Годовщина'],
    tagsEn: ['Bouquet', 'White roses', '101 roses', 'Wedding', 'Anniversary'],
    images: ['/bang/flowers/white-101.webp', '/bang/flowers/white-101-2.webp'],
  },
  {
    ...largeArrangement,
    id: 'flowers-duet',
    name: 'Duet',
    priceTHB: 12900,
    productType: 'basket',
    composition: ['101 stems of spray roses', 'Carnations'],
    description:
      'В большой корзине размера L собраны гвоздики и 101 ветка кустовой розы. Стебли закреплены во флористической губке. Корзина украшена атласной лентой.',
    en: 'A size L basket of 101 spray rose stems and carnations arranged in floral foam and finished with satin ribbon.',
    tags: ['Корзина', 'Кустовые розы', 'Гвоздики'],
    tagsEn: ['Basket', 'Spray roses', 'Carnations'],
    images: ['/bang/flowers/duet.webp', '/bang/flowers/duet-2.webp'],
  },
];

// Concierge design briefs. Sizes describe the requested style, never verified stock.
const inspirations = [
  ['crimson','Crimson Velvet','M','Красные розы','Red roses','Свидание','Date night'],
  ['ivory','Ivory Veil','L','Белые пионы','White peonies','Свадьба','Wedding'],
  ['lemon','Lemon Light','S','Жёлтые тюльпаны','Yellow tulips','Благодарность','Thank you'],
  ['spring','Spring Blush','M','Розовые тюльпаны','Pink tulips','День рождения','Birthday'],
  ['lilac','Lilac Mist','L','Сиреневая гортензия','Lilac hydrangea','Годовщина','Anniversary'],
  ['daisy','Meadow','S','Белые ромашки','White daisies','Без повода','Just because'],
  ['sunset','Sunset','M','Подсолнухи','Sunflowers','День рождения','Birthday'],
  ['lace','Peach Lace','S','Персиковые гвоздики','Peach carnations','Благодарность','Thank you'],
  ['orchid','Orchid Silk','L','Розовые орхидеи','Pink orchids','Свадьба','Wedding'],
  ['garden','Garden Rose','M','Кремовые розы','Cream roses','Годовщина','Anniversary'],
] as const

for(const [slug,name,size,ru,en,occasion,occasionEn] of inspirations){
  flowers.push({
    id:'flowers-style-'+slug, name, source:'', address:'Phuket', currency:'THB',
    bouquetSize:size, productType:'bouquet', composition:[en],
    tags:[ru,'Размер '+size,occasion,'Букет'],tagsEn:[en,'Size '+size,occasionEn,'Bouquet'],
    images:['/bang/flowers/style-'+slug+'.svg'],
    description:ru+'. Эскиз букета, размер '+size+'. Уточним сезонную доступность, состав, цену и доставку у флориста.',
    en:en+'. Bouquet illustration, size '+size+'. We will check seasonal availability, stems, price and delivery with a florist.',
  })
}
