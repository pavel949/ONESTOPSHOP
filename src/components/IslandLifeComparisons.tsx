import { GraduationCap, MapPin, Plane } from 'lucide-react';
import { useLanguage } from '../i18n';

const NEIGHBOURHOODS = [
  {
    id: 'bang-tao',
    nameRu: 'Бангтао и Лагуна',
    nameEn: 'Bang Tao & Laguna',
    vibeRu: 'Пляжные клубы, семейные виллы, кафе и магазины рядом',
    vibeEn: 'Beach clubs, family villas, walkable Boat Avenue dining',
    airportMin: 25,
    schoolMin: 15,
    schoolName: 'HeadStart Cherngtalay',
  },
  {
    id: 'layan',
    nameRu: 'Лаян и Таланг',
    nameEn: 'Layan & Thalang',
    vibeRu: 'Тихие резиденции с видом на море и национальный парк',
    vibeEn: 'Quiet sea-view villas beside national park coastline',
    airportMin: 20,
    schoolMin: 12,
    schoolName: 'UWC Thailand',
  },
  {
    id: 'cherngtalay',
    nameRu: 'Чернгталай',
    nameEn: 'Cherngtalay',
    vibeRu: 'Кафе, супермаркеты, коворкинги и удобный выезд к пляжам',
    vibeEn: 'Cafes, groceries, coworking hubs, central west-coast base',
    airportMin: 25,
    schoolMin: 10,
    schoolName: 'HeadStart Cherngtalay',
  },
  {
    id: 'rawai',
    nameRu: 'Раваи и Най Харн',
    nameEn: 'Rawai & Nai Harn',
    vibeRu: 'Южное побережье, спокойная лагуна и развитое комьюнити',
    vibeEn: 'South coast calm bay, long-stay expat community, seafood pier',
    airportMin: 65,
    schoolMin: 15,
    schoolName: 'BCIS',
  },
] as const;

export function IslandLifeComparisons() {
  const { t } = useLanguage();

  return (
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
                      {t(`≈ ${area.airportMin} мин`, `≈ ${area.airportMin} min`)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="inline-flex items-center gap-1.5 text-muted truncate">
                      <GraduationCap className="size-3.5 text-ocean shrink-0" aria-hidden="true" />
                      <span className="truncate">{area.schoolName}</span>
                    </dt>
                    <dd className="font-mono font-semibold text-ink tabular-nums shrink-0">
                      {t(`≈ ${area.schoolMin} мин`, `≈ ${area.schoolMin} min`)}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </section>
  );
}
