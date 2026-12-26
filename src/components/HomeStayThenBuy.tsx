import { useContext } from 'react';
import { areaLabel } from '../domain/areaNames';
import { availableResales } from '../domain/managedResales';
import { stayThenBuy } from '../domain/homeStays';
import { thb } from '../domain/thb';
import { useLanguage } from '../i18n';
import type { PropertyComplex } from '../types';
import { CardImage } from './CardImage';
import { GuideContact } from './GuideContact';
import { useProjects } from './ProjectDirectory';
import { responsive } from '../utils/responsiveImage';

/** One home that is for rent and for sale: stay first, decide later. Shown only while such a home is available. */
export function HomeStayThenBuy({ projects, rent, all }: {
  projects: PropertyComplex[];
  rent: (project: string) => void;
  all: () => void;
}) {
  const { t, locale } = useLanguage();
  const contact = useContext(GuideContact);
  const directory = useProjects('phuket', projects);
  const home = stayThenBuy(availableResales(directory), directory)[0];
  if (!home || !contact?.openBuyerProject) return null;
  const area = areaLabel(home.home.area || 'Bangtao', t);
  const km = home.beach && new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(home.beach / 1000);
  const facts = [
    home.sqm && [t('Площадь', 'Size'), home.sqm + t(' м²', ' m²')],
    home.floor && [t('Этаж', 'Floor'), String(home.floor)],
    km && [t('До пляжа', 'Beach'), km + t(' км', ' km')],
  ].filter((x): x is string[] => !!x);
  const name = [home.home.name, home.label].filter(Boolean).join(' · ');
  const button = 'inline-flex min-h-13 items-center justify-center rounded-full px-6 text-base font-semibold cursor-pointer transition-colors ';
  return (
    <section data-stay-then-buy={home.id} aria-labelledby="stay-then-buy" className="home-bleed bg-navy-surface text-navy-ink">
      <div className="mx-auto grid max-w-[1360px] items-center gap-8 px-4 py-12 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:py-20">
        <CardImage
          {...responsive(home.images[0], '(min-width: 1024px) 620px, 100vw')}
          alt={name}
          aspectClass="h-[380px] lg:h-[580px]"
          containerClassName="rounded-sheet"
          className="object-[center_45%]"
        />
        <div className="flex flex-col gap-6">
          <h2 id="stay-then-buy" className="text-statement text-navy-ink text-balance">
            {t('Поживите здесь неделю. Потом решите, ваше ли это.', 'Live in it for a week. Then decide if it’s yours.')}
          </h2>
          <p className="max-w-[34em] text-base text-navy-muted sm:text-lg">
            <strong className="font-semibold text-navy-ink">{name}, {area}.</strong>{' '}
            {t(
              'Эта квартира сдаётся и продаётся. Поживите, присмотритесь к дому и району и спросите нас обо всём, что касается покупки.',
              'This apartment is for rent and for sale. Stay, get to know the building and the area, and ask us anything about owning it.'
            )}
          </p>
          {facts.length > 0 && (
            <dl className="grid grid-cols-3 gap-4 border-y border-white/25 py-5">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-navy-muted">{label}</dt>
                  <dd className="text-panel tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => rent(home.project)} className={button + 'bg-white text-navy-surface hover:bg-ocean-50'}>
              {t('Выбрать даты', 'Pick dates')}
            </button>
            <button type="button" onClick={() => contact.openBuyerProject!(home.project)} className={button + 'border border-white text-white hover:bg-navy-panel'}>
              {t('Купить за ', 'Buy for ')}{thb(home.salePriceTHB)}
            </button>
          </div>
          <p className="text-sm text-navy-muted">
            {t('Leasehold. Даты, цену и условия подтверждает команда.', 'Leasehold. The team confirms dates, price and terms.')}
          </p>
          <button type="button" data-all-sales onClick={all} className="min-h-11 w-fit text-base font-semibold text-navy-ink underline underline-offset-4 cursor-pointer">
            {t('Всё жильё на продажу', 'All homes for sale')}
          </button>
        </div>
      </div>
    </section>
  );
}
