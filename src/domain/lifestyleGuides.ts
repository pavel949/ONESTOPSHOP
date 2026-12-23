import { phuketAreas } from '../data/phuketAreas'
import { phuketOutings } from '../data/phuketOutings'
import { phuketPlaybooks } from '../data/phuketPlaybooks'

export interface LifestyleGuide {
  id: string
  title: string
  summary: string
  area: string
  section: 'today' | 'food' | 'things' | 'areas' | 'living'
  image: string
  alt: string
  href: string
}

type Copy = [ru: string, en: string]
type Setting = { name: Copy, alt: Copy }
const districts: Record<string, Setting> = {
  bang: { name:['Бангтао', 'Bang Tao'], alt:['Парусная лодка у пляжа Бангтао', 'A sailing boat on Bang Tao Beach'] },
  kamala: { name:['Камала', 'Kamala'], alt:['Дома на склоне у бухты Камала', 'Hillside homes by Kamala Bay'] },
  surin: { name:['Сурин', 'Surin'], alt:['Берег у пляжа Сурин', 'The shore at Surin Beach'] },
  nai: { name:['Найянг', 'Nai Yang'], alt:['Пляж Найянг', 'Nai Yang Beach'] },
  rawai: { name:['Раваи', 'Rawai'], alt:['Лодки на мелководье у Раваи', 'Boats in the shallows off Rawai'] },
  patong: { name:['Патонг', 'Patong'], alt:['Побережье Патонга', 'The Patong coastline'] },
  kata: { name:['Ката', 'Kata'], alt:['Волны у песчаного пляжа Ката', 'Waves breaking on Kata Beach'] },
  karon: { name:['Карон', 'Karon'], alt:['Пляж Карон', 'Karon Beach'] },
  chalong: { name:['Чалонг', 'Chalong'], alt:['Чалонг на юге Пхукета', 'Chalong in southern Phuket'] },
  oldtown: { name:['Старый город', 'Phuket Old Town'], alt:['Цветные фасады и фонари в Сой Роммани', 'Colourful façades and lanterns on Soi Rommanee'] }
}
const livingPhotos: Record<string, {image:string, alt:Copy}> = {
  'phuket-school-shortlist': {
    image:'/bang/common/the-title-heritage-bang-tao/324.webp',
    alt:['Дорожка между жилыми корпусами в Бангтао', 'A walkway between residential buildings in Bang Tao']
  },
  'phuket-neighbourhood-trial': {
    image:'/bang/common/the-title-heritage-bang-tao/320.webp',
    alt:['Двор с бассейном в Бангтао', 'A residential courtyard with a pool in Bang Tao']
  },
  'phuket-rental-handover': {
    image:'/bang/apartments/100.webp',
    alt:['Спальня в квартире на Пхукете', 'A bedroom in a Phuket apartment']
  },
  'phuket-business-before-lease': {image:'/guides/oldtown.webp', alt:districts.oldtown.alt},
  'phuket-home-bills': {
    image:'/bang/common/the-title-heritage-bang-tao/320.webp',
    alt:['Жилые корпуса в Бангтао', 'Apartment buildings in Bang Tao']
  },
  'phuket-car-rental-return': {image:'/guides/nai.webp', alt:districts.nai.alt}
}

// The cards link to the same checklists as the knowledge library. They are
// evergreen reading suggestions and carry no publication, event or booking status.
export function lifestyleGuides(lang:'ru'|'en'): LifestyleGuide[] {
  const i = lang === 'ru' ? 0 : 1
  const guides = [...phuketOutings, ...phuketAreas, ...phuketPlaybooks]
  return guides.map(article => {
    const {id, title, intro} = article
    const district = 'district' in article ? article.district : 'area' in article ? id : ''
    const setting = districts[district]
    const photo = setting ? {image:'/guides/'+district+'.webp',alt:setting.alt} : livingPhotos[id]
    return {
      id, title:title[i], summary:intro[i],
      area:setting?.name[i] ?? (i ? 'Phuket' : 'Пхукет'),
      section:'district' in article ? article.category : 'area' in article ? 'areas' : 'living',
      image:photo?.image ?? '', alt:photo?.alt[i] ?? '',
      href:'/lifestyle/phuket?' + new URLSearchParams({lang,read:id}) + '#lifestyle-library'
    }
  })
}
