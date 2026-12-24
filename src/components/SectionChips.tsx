import {useEffect, useRef} from 'react';
import {useLanguage} from '../i18n';
import {MARKET_CHIP_CLASS} from './UnifiedMarketCard';

/** Sibling sections of one market. The open one is scrolled into view: on a phone the row is wider than the screen. */
export function SectionChips({label, all, items}: {
  label: string;
  all: {active: boolean; open: () => void};
  items: {id: string; title: string; active: boolean; open: () => void}[];
}) {
  const {t} = useLanguage();
  const row = useRef<HTMLElement>(null);
  const active = items.find((item) => item.active)?.id;
  useEffect(() => {
    const nav = row.current;
    const chip = nav?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (nav && chip) nav.scrollLeft += chip.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - chip.offsetWidth) / 2;
  }, [active]);
  return (
    <nav ref={row} aria-label={label} className="flex gap-2 overflow-x-auto pb-1">
      {[{id: 'all', title: t('Все', 'All'), ...all}, ...items].map((item) => (
        <button key={item.id} type="button" aria-pressed={item.active} onClick={item.open} className={MARKET_CHIP_CLASS}>
          {item.title}
        </button>
      ))}
    </nav>
  );
}
