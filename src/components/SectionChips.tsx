import {useEffect, useRef} from 'react';
import {useLanguage} from '../i18n';
import {MARKET_CHIP_CLASS} from './UnifiedMarketCard';

/** Keeps the chosen chip in sight: on a phone the row is wider than the screen. */
export function useChosenInView(chosen?: string) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = row.current;
    const chip = nav?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (nav && chip) nav.scrollLeft += chip.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - chip.offsetWidth) / 2;
  }, [chosen]);
  return row;
}

/** Sibling sections of one market. */
export function SectionChips({label, all, items}: {
  label: string;
  all: {active: boolean; open: () => void};
  items: {id: string; title: string; active: boolean; open: () => void}[];
}) {
  const {t} = useLanguage();
  const row = useChosenInView(items.find((item) => item.active)?.id);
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
