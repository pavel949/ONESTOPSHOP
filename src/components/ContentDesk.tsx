import { useState } from 'react';
import { useLanguage } from '../i18n';
import { useGuides } from '../services/guidesLive';
import { GuideEditor } from './GuideEditor';
import { SiteTextEditor } from './SiteTextEditor';
import { SituationEditor } from './SituationEditor';
import { StorefrontEditor } from './Storefront';

const tabs = [
  ['guides', 'Гиды и статьи', 'Guides and articles'],
  ['situations', 'Ситуации', 'Situations'],
  ['texts', 'Тексты сайта', 'Site texts'],
] as const;

/** Everything written on the site, in one place. */
export default function ContentDesk() {
  const { t, lang } = useLanguage();
  const [tab, open] = useState<(typeof tabs)[number][0]>('guides');
  const { rows, offline } = useGuides();
  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label={t('Контент', 'Content')} className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-mist p-1 [scrollbar-width:none]">
          {tabs.map(([id, ru, en]) => (
            <button key={id} type="button" role="tab" id={'content-' + id} aria-selected={tab === id} aria-controls="content-panel" onClick={() => open(id)}
              className={'min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold ' + (tab === id ? 'bg-brand text-white' : 'text-muted hover:text-ink')}>{t(ru, en)}</button>
          ))}
        </div>
        <a className="inline-flex min-h-11 items-center text-sm font-semibold text-ocean hover:underline" href={'/lifestyle/editorial?destination=phuket&lang=' + lang}>{t('Журнал Lifestyle', 'Lifestyle magazine')} →</a>
      </div>
      {offline && tab === 'guides' && <p role="status" className="text-sm text-danger">{t('Нет связи с базой. Показан исходный текст гидов.', 'No connection to the database. Showing the original guide texts.')}</p>}
      <div role="tabpanel" id="content-panel" aria-labelledby={'content-' + tab}>
        {tab === 'guides' && <GuideEditor rows={rows} />}
        {tab === 'situations' && <SituationEditor />}
        {tab === 'texts' && <div className="space-y-6"><SiteTextEditor /><StorefrontEditor /></div>}
      </div>
    </div>
  );
}
