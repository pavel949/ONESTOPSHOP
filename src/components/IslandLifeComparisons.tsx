import React from 'react';
import { Clock, GraduationCap, MapPin, Phone, Plane, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../i18n';
import { ADMIN_WHATSAPP_DISPLAY, buildAdminWhatsAppUrl } from '../utils/contactRouting';

const NEIGHBOURHOODS = [
  {
    id: 'bang-tao',
    nameRu: 'Банг Тао и Лагуна',
    nameEn: 'Bang Tao & Laguna',
    vibeRu: 'Пляжные клубы, семейные виллы, вся инфраструктура пешком',
    vibeEn: 'Beach clubs, family villas, walkable Boat Avenue dining',
    airportMin: '25 min',
    schoolMin: '15 min',
    schoolName: 'UWC / HeadStart',
  },
  {
    id: 'layan',
    nameRu: 'Лаян и Таланг',
    nameEn: 'Layan & Thalang',
    vibeRu: 'Тихие резиденции с видом на море и национальный парк',
    vibeEn: 'Quiet sea-view villas beside national park coastline',
    airportMin: '20 min',
    schoolMin: '12 min',
    schoolName: 'UWC Thailand',
  },
  {
    id: 'cherngtalay',
    nameRu: 'Ченгталай',
    nameEn: 'Cherngtalay',
    vibeRu: 'Кафе, супермаркеты, коворкинги и удобный выезд к пляжам',
    vibeEn: 'Cafes, groceries, coworking hubs, central west-coast base',
    airportMin: '25 min',
    schoolMin: '10 min',
    schoolName: 'HeadStart North',
  },
  {
    id: 'rawai',
    nameRu: 'Раваи и Най Харн',
    nameEn: 'Rawai & Nai Harn',
    vibeRu: 'Южное побережье, спокойная лагуна и развитое комьюнити',
    vibeEn: 'South coast calm bay, long-stay expat community, seafood pier',
    airportMin: '65 min',
    schoolMin: '15 min',
    schoolName: 'ISP / BCIS',
  },
] as const;

const EMERGENCY_LINES = [
  {
    code: '1155',
    ru: 'Туристическая полиция',
    en: 'Tourist Police',
    href: 'tel:1155',
    noteRu: '24/7, английский',
    noteEn: '24/7 · English',
  },
  {
    code: '1669',
    ru: 'Скорая помощь',
    en: 'Medical Ambulance',
    href: 'tel:1669',
    noteRu: 'Экстренный вызов',
    noteEn: 'Emergency dispatch',
  },
  {
    code: '1719',
    ru: 'Bangkok Hospital Phuket',
    en: 'Bangkok Hospital Phuket',
    href: 'tel:1719',
    noteRu: 'Дежурное отделение',
    noteEn: '24/7 ER line',
  },
] as const;

interface IslandLifeComparisonsProps {
  /** Compact mode omits neighbourhood grid when only emergency numbers are needed */
  showNeighbourhoods?: boolean;
  showEmergency?: boolean;
}

export const IslandLifeComparisons: React.FC<IslandLifeComparisonsProps> = ({
  showNeighbourhoods = true,
  showEmergency = true,
}) => {
  const { t } = useLanguage();
  const deskHref = buildAdminWhatsAppUrl(
    t('Здравствуйте, нужна срочная помощь на Пхукете.', 'Hello, I need local support in Phuket.')
  );

  return (
    <div className="space-y-6">
      {showNeighbourhoods && (
        <section className="space-y-3" aria-label={t('Сравнение районов Пхукета', 'Phuket neighbourhood comparison')}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-section text-ink">
              {t('Районы и время в пути', 'Neighbourhoods & commute times')}
            </h2>
            <span className="text-xs font-medium text-muted">
              {t('Ориентир в спокойный трафик', 'Typical drive times, off-peak')}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {NEIGHBOURHOODS.map((area) => (
              <article
                key={area.id}
                className="flex flex-col rounded-card border border-line bg-field p-4 shadow-card space-y-3"
              >
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-ocean">
                    <MapPin className="size-4 shrink-0" aria-hidden="true" />
                    <h3 className="font-display text-base font-semibold text-ink">
                      {t(area.nameRu, area.nameEn)}
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-muted">
                    {t(area.vibeRu, area.vibeEn)}
                  </p>
                </div>

                <dl className="mt-auto pt-3 border-t border-line-soft space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="inline-flex items-center gap-1.5 text-muted">
                      <Plane className="size-3.5 text-ocean" aria-hidden="true" />
                      <span>{t('Аэропорт HKT', 'HKT Airport')}</span>
                    </dt>
                    <dd className="font-mono font-semibold text-ink tabular-nums">
                      {area.airportMin}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="inline-flex items-center gap-1.5 text-muted truncate">
                      <GraduationCap className="size-3.5 text-ocean shrink-0" aria-hidden="true" />
                      <span className="truncate">{area.schoolName}</span>
                    </dt>
                    <dd className="font-mono font-semibold text-ink tabular-nums shrink-0">
                      {area.schoolMin}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </section>
      )}

      {showEmergency && (
        <section
          aria-label={t('Экстренные номера Пхукета 24/7', '24/7 Phuket emergency numbers')}
          className="rounded-card bg-navy-surface p-5 sm:p-6 text-navy-ink shadow-card space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-navy-muted">
                <ShieldAlert className="size-4 text-ocean" aria-hidden="true" />
                <span>{t('Всегда под рукой · 24/7', 'Offline-ready · 24/7')}</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-white">
                {t('Экстренные контакты Пхукета', 'Phuket emergency contacts')}
              </h2>
            </div>
            <a
              href={deskHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 inline-flex items-center gap-2 rounded-full bg-confirmed hover:bg-confirmed-hover px-4 text-xs sm:text-sm font-semibold text-white transition-colors"
            >
              <Phone className="size-4" aria-hidden="true" />
              <span>myUNO Desk · {ADMIN_WHATSAPP_DISPLAY}</span>
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {EMERGENCY_LINES.map((line) => (
              <a
                key={line.code}
                href={line.href}
                className="flex items-center justify-between gap-3 rounded-ctl bg-navy-panel px-4 py-3 hover:bg-ocean/30 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {t(line.ru, line.en)}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs text-navy-muted">
                    <Clock className="size-3 shrink-0" aria-hidden="true" />
                    <span>{t(line.noteRu, line.noteEn)}</span>
                  </p>
                </div>
                <span className="font-mono text-xl font-bold text-white tabular-nums shrink-0">
                  {line.code}
                </span>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
