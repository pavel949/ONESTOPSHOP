import { aboutCopy, type AboutId } from './about';
import {marketNames} from './marketCopy';
import type { AppLang } from '../i18n';

export type MetaTab =
  | 'about' | 'home' | 'stays' | 'experiences' | 'services' | 'situations' | 'sos' | 'relocation'
  | 'investments' | 'become-partner' | 'consoles' | 'crm-profile' | 'destination-config' | 'drive';

const SITE = 'myUNO';

/** Browser-tab title and description, in the language of the interface and named like the menu item. */
export function pageMeta(
  tab: MetaTab,
  lang: AppLang,
  place: string,
  country: string,
  projectTitle?: string,
  aboutId: AboutId = 'about'
): { title: string; description: string } {
  if (tab === 'about') {
    const { title, description } = aboutCopy[lang][aboutId];
    return { title, description };
  }
  const ru = lang === 'ru';
  if (projectTitle && tab === 'stays') {
    return {
      title: `${projectTitle} — ${ru ? 'жилой комплекс' : 'residential project'} | ${SITE}`,
      description: ru
        ? `${projectTitle}: статус стройки, планировки, наличие квартир и связь с командой. ${place}, ${country}.`
        : `${projectTitle}: build status, floor plans, availability and direct contact with our team. ${place}, ${country}.`,
    };
  }
  const titles: Record<Exclude<MetaTab, 'about'>, [string, string]> = {
    home: [`${place}: жильё, впечатления и сервисы`, `${place}: stays, experiences and services`],
    stays: [`Аренда жилья — ${place}`, `Stays in ${place}`],
    experiences: [`Впечатления — ${place}`, `Experiences in ${place}`],
    services: [`Услуги — ${place}`, `Services in ${place}`],
    situations: [`${marketNames.situations.ru} — ${place}`, `${marketNames.situations.en} — ${place}`],
    sos: [`Экстренная помощь SOS — ${place}`, `Emergency SOS & Team Dispatch — ${place}`],
    relocation: [`Переезд и визы — ${place}`, `Visas & relocation — ${place}`],
    investments: [`Покупка недвижимости — ${place}`, `Property for sale — ${place}`],
    'become-partner': ['Стать партнёром', 'Become a partner'],
    consoles: [`Кабинет партнёра — ${place}`, `Partner console — ${place}`],
    'crm-profile': ['Мой кабинет', 'My hub'],
    'destination-config': [`Настройки направления — ${place}`, `Destination settings — ${place}`],
    drive: ['Google Диск — документы', 'Google Drive — Files'],
  };
  const [ruTitle, enTitle] = titles[tab];
  return {
    title: `${ru ? ruTitle : enTitle} | ${SITE}`,
    description: ru
      ? `Жильё, яхты, сервисы, визы и помощь на месте: ${place}, ${country}. Проверьте условия и доступность перед заказом.`
      : `Stays, yachts, services, visas and on-the-ground help in ${place}, ${country}. Check terms and availability before booking.`,
  };
}
