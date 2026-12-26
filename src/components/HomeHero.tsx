import type { FormEventHandler, FocusEventHandler, ReactNode, Ref } from 'react';
import heroBeach800 from '../assets/images/hero_phuket_beach_800.webp';
import heroBeach1200 from '../assets/images/hero_phuket_beach_1200.webp';
import { HERO_PHOTO_CREDIT } from '../assets/media';
import { heroIntents, type HeroIntent } from '../domain/homeHero';
import { useLanguage } from '../i18n';
import { responsive } from '../utils/responsiveImage';

/** First screen of the Phuket home: four equal steps, one question at a time. */
export function HomeHero({ intent, choose, query, setQuery, hint, formRef, onSubmit, onFocus, onBlur, onArrowDown, scope, dates, recent }: {
  intent: HeroIntent;
  choose: (next: HeroIntent) => void;
  query: string;
  setQuery: (value: string) => void;
  hint: boolean;
  formRef: Ref<HTMLFormElement>;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onFocus: FocusEventHandler<HTMLFormElement>;
  onBlur: FocusEventHandler<HTMLFormElement>;
  onArrowDown: () => boolean;
  scope: ReactNode;
  dates: ReactNode;
  recent: ReactNode;
}) {
  const { t } = useLanguage();
  const steps: Record<HeroIntent, { label: string; title: string; ask: string; hint: string; go: string; photo?: string; position: string }> = {
    stay: {
      label: t('Снять жильё', 'Book a stay'),
      title: t('Где вы проснётесь на Пхукете?', 'Where will you wake up in Phuket?'),
      ask: t('Район или название', 'Area or name'),
      hint: t('Весь Пхукет', 'Anywhere in Phuket'),
      go: t('Показать жильё', 'Show homes'),
      position: 'object-[62%_center]',
    },
    buy: {
      label: t('Купить жильё', 'Buy a home'),
      title: t('Найдите дом, из которого не захочется уезжать', 'Find the one you won’t want to leave'),
      ask: t('Что вы ищете?', 'What are you looking for?'),
      hint: t('Квартира в Бангтао', 'Condo in Bang Tao'),
      go: t('Показать жильё на продажу', 'Show homes for sale'),
      photo: '/bang/layantara/2gd-1.jpg',
      position: 'object-center',
    },
    ask: {
      label: t('Спросить команду', 'Ask the team'),
      title: t('Расскажите, что нужно. Мы всё организуем.', 'Tell us the plan. We’ll arrange it.'),
      ask: t('Что вам нужно?', 'What do you need?'),
      hint: t('Трансфер на 5 человек с детским креслом', 'Airport pickup for 5 with a child seat'),
      go: t('Отправить в WhatsApp', 'Send on WhatsApp'),
      photo: '/guides/rawai.webp',
      position: 'object-[70%_center]',
    },
    read: {
      label: t('Читать журнал', 'Read the journal'),
      title: t('Узнайте остров до прилёта', 'Know the island before you land'),
      ask: t('О чём хотите узнать?', 'What would you like to know?'),
      hint: t('Камала', 'Kamala'),
      go: t('Найти в журнале', 'Search the journal'),
      photo: '/guides/oldtown.webp',
      position: 'object-center',
    },
  };
  const step = steps[intent];
  return (
    <div className="home-hero home-bleed relative isolate flex flex-col justify-end bg-navy-surface text-white">
      {/* Same files and srcset as the preload in index.html and the server shell: one download, no swap. */}
      <img
        src={heroBeach1200}
        srcSet={`${heroBeach800} 800w, ${heroBeach1200} 1200w`}
        sizes="100vw"
        alt=""
        fetchPriority="high"
        decoding="async"
        className={'absolute inset-0 -z-30 h-full w-full object-cover ' + steps.stay.position}
      />
      {step.photo && (
        <img
          key={step.photo}
          {...responsive(step.photo, '100vw')}
          alt=""
          decoding="async"
          className={'home-hero-photo absolute inset-0 -z-20 h-full w-full object-cover ' + step.position}
        />
      )}
      <span aria-hidden="true" className="home-hero-scrim absolute inset-0 -z-10" />
      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-5 px-4 sm:gap-7 sm:px-8">
        <div className="space-y-3">
          <h1 className="max-w-[13em] text-hero text-white text-balance">{step.title}</h1>
          <p className="text-base text-navy-muted sm:text-lg">
            {t('Виллы и жильё на Пхукете с местной командой', 'Villas and stays in Phuket, backed by a local team')}
          </p>
        </div>
        <div role="group" aria-label={t('С чего начнём?', 'Where shall we start?')} className="grid grid-cols-2 gap-2 sm:flex">
          {heroIntents.map((id) => (
            <button
              key={id}
              type="button"
              data-hero-intent={id}
              aria-pressed={id === intent}
              onClick={() => choose(id)}
              className={'min-h-12 rounded-full border px-3 text-sm font-semibold cursor-pointer transition-colors sm:px-6 sm:text-base ' +
                (id === intent ? 'border-white bg-white text-navy-surface' : 'border-white/75 bg-navy-surface/45 text-white hover:bg-navy-surface/75')}
            >
              {steps[id].label}
            </button>
          ))}
        </div>
        {/* One height for every step: the four buttons stay under the finger that pressed them. */}
        <div className="flex min-h-[225px] flex-col gap-5 sm:min-h-[194px] sm:gap-7 lg:min-h-28">
          <form
            id="hero-marketplace-search"
            ref={formRef}
            onSubmit={onSubmit}
            onFocus={onFocus}
            onBlur={onBlur}
            className="intro-search w-full max-w-[960px] rounded-sheet bg-field p-2 text-ink"
          >
            <div className={'grid gap-2 ' + (dates ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_auto]' : 'sm:grid-cols-[minmax(0,1fr)_auto]')}>
              <div className="intro-query flex min-w-0 items-center gap-2 px-2 py-1">
                {scope}
                <div className="min-w-0 flex-1">
                  <label htmlFor="hero-search-query" className="block text-xs font-medium text-muted">{step.ask}</label>
                  {hint && (
                    <p id="hero-query-hint" role="status" className="text-xs text-brand sm:text-sm">
                      {t('Введите хотя бы два символа.', 'Enter at least two characters.')}
                    </p>
                  )}
                  <input
                    type="search"
                    id="hero-search-query"
                    enterKeyHint={intent === 'ask' ? 'send' : 'search'}
                    aria-describedby={hint ? 'hero-query-hint' : undefined}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setQuery('');
                      if (e.key === 'ArrowDown' && onArrowDown()) e.preventDefault();
                    }}
                    placeholder={step.hint}
                    className="min-h-7 w-full min-w-0 rounded bg-transparent text-base font-medium text-ink placeholder:text-muted"
                  />
                </div>
              </div>
              {dates}
              <button
                type="submit"
                className="min-h-13 rounded-full bg-navy-surface px-6 text-base font-semibold text-navy-ink cursor-pointer hover:bg-navy-panel active:translate-y-px"
              >
                {step.go}
              </button>
            </div>
            {recent}
          </form>
          {intent === 'stay' && (
            <a
              href={HERO_PHOTO_CREDIT.url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit text-xs text-white/75 hover:text-white"
            >
              {t('Пляж Сурин', 'Surin Beach')} · {HERO_PHOTO_CREDIT.author}, {HERO_PHOTO_CREDIT.license}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
