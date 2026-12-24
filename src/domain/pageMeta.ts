import { aboutCopy, type AboutId } from './about';
import {marketNames, salesName} from './marketCopy';
import type { AppLang } from '../i18n';

export type MetaTab =
  | 'about' | 'home' | 'stays' | 'experiences' | 'services' | 'situations' | 'sos' | 'relocation'
  | 'investments' | 'become-partner' | 'consoles' | 'crm-profile' | 'destination-config' | 'drive';

const SITE = 'myUNO';

/** Design-and-voice §12 item 21: "Страница · Место | myUNO". A [page, place] pair names the page and the place; a string is a page-only title. */
type TitleEntry = [string, string];
function titleOf(ruTitle: TitleEntry, enTitle: string | undefined, place: string, lang: AppLang) {
  return lang === 'ru' ? `${ruTitle[0]} · ${place} | ${SITE}` : `${enTitle ?? ruTitle[1]} · ${place} | ${SITE}`;
}

/** Browser-tab title and description, in the language of the interface and named like the menu item. */
export function pageMeta(
  tab: MetaTab,
  lang: AppLang,
  place: string,
  country: string,
  projectTitle?: string,
  aboutId: AboutId = 'about',
  situation?: string
): { title: string; description: string } {
  if (tab === 'about') {
    const { title, description } = aboutCopy[lang][aboutId];
    return { title, description };
  }
  const ru = lang === 'ru';
  if (projectTitle && tab === 'stays') {
    return {
      title: `${projectTitle} · ${ru ? 'жилой комплекс' : 'residential project'} · ${place} | ${SITE}`,
      description: ru
        ? `${projectTitle}: статус стройки, планировки, наличие квартир и связь с командой. ${place}, ${country}.`
        : `${projectTitle}: build status, floor plans, availability and direct contact with our team. ${place}, ${country}.`,
    };
  }
  if (situation && tab === 'situations')
    return {
      title: `${situation} · ${place} | ${SITE}`,
      description: ru
        ? `${situation}: что сделать, какие гиды прочитать и кто поможет. ${place}, ${country}.`
        : `${situation}: what to do, which guides to read and who can help. ${place}, ${country}.`,
    };
  // [page title, place prefix in English]; the place name is appended after "·".
  const titles: Record<Exclude<MetaTab, 'about'>, [TitleEntry, string?]> = {
    home: [['Жильё, досуг и услуги', 'Stays, activities and services']],
    stays: [[marketNames.stays.ru, marketNames.stays.en]],
    experiences: [[marketNames.experiences.ru, marketNames.experiences.en]],
    services: [[marketNames.services.ru, marketNames.services.en]],
    situations: [[marketNames.situations.ru, marketNames.situations.en]],
    sos: [['Экстренная помощь', 'Emergency help']],
    relocation: [['Мой план', 'My plan'], ''],
    investments: [[salesName.ru, salesName.en]],
    'become-partner': [['Стать партнёром', 'Become a partner'], ''],
    consoles: [['Кабинет партнёра', 'Partner console']],
    'crm-profile': [['Мой кабинет', 'My hub'], ''],
    'destination-config': [['Настройки направления', 'Destination settings']],
    drive: [['Google Диск — документы', 'Google Drive — files'], ''],
  };
  const [entry, pageOnly] = titles[tab];
  const title = pageOnly === '' ? `${lang === 'ru' ? entry[0] : entry[1]} | ${SITE}` : titleOf(entry, entry[1], place, lang);
  return {
    title,
    description: ru
      ? `Жильё, яхты, сервисы, визы и помощь на месте: ${place}, ${country}. Проверьте условия и доступность перед заказом.`
      : `Stays, yachts, services, visas and on-the-ground help in ${place}, ${country}. Check terms and availability before booking.`,
  };
}
