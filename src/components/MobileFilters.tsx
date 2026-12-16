import {useContext} from 'react'
import {CatalogState} from '../domain/catalogState'
import {HousingFilterPanel} from './HousingFilterPanel';
import { useId, useRef, useState, type ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { useLanguage } from '../i18n';

/** A quick choice in the single row under search. Vertical owns the meaning. */
export type QuickChip = { key: string; label: string; icon?: ReactNode; pressed: boolean; onToggle: () => void };

type Props = {
  inventoryLabel?:boolean;
  quick?:ReactNode;
  /** Unified rail: three to six quick choices, then one Filters trigger. */
  chips?: QuickChip[];
  /** Filters in force, each removable from the results rail without opening the drawer. */
  active?: { key: string; label: string; onRemove: () => void }[];
  /** Stable id for the filter panel (tests and deep links); generated when omitted. */
  panelId?: string;
  activeCount: number;
  resultCount: number;
  onClear: () => void;
  children: ReactNode;
};

export function MobileFilters({ activeCount, resultCount, onClear, quick, chips, active, panelId, inventoryLabel, children }: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const generated = useId();
  const id = panelId || generated;
  const ready=useContext(CatalogState)==='ready';
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  const status = !ready&&resultCount===0?t('Наличие уточняется','Availability pending'): <>{inventoryLabel?t('В каталоге','Catalogue'):t('Найдено', 'Results')}: {resultCount}</>;

  if (chips) {
    const pressed = chips.filter(c => c.pressed);
    return (
      <div data-market-rail>
        <div className="mk-rail">
          <div className="mk-chips" role="group" aria-label={t('Быстрый выбор','Quick choices')}>
            {chips.map(c => <button key={c.key} type="button" className="mk-chip" aria-pressed={c.pressed} onClick={c.onToggle}>{c.icon}{c.label}</button>)}
            {quick}
          </div>
          <button type="button" ref={trigger} aria-expanded={open} aria-controls={id} className="mk-filter" data-active={activeCount>0}
            aria-label={t('Фильтры','Filters')+(activeCount?` (${activeCount})`:'')} onClick={() => setOpen(!open)}>
            <SlidersHorizontal size={19} aria-hidden />
            <span>{t('Фильтры', 'Filters')}{activeCount > 0 && ` (${activeCount})`}</span>
          </button>
        </div>
        <span role="status" className="sr-only">{status}</span>
        {(activeCount > 0) && !open && <div className="mk-refine">
          {active?.length
            ?active.map(a=><button type="button" key={a.key} className="mk-active" aria-label={t('Убрать ','Remove ')+a.label} onClick={a.onRemove}>{a.label}<X aria-hidden size={14}/></button>)
            :pressed.length>0&&<span>{pressed.map(c=>c.label).join(' · ')}</span>}
          <button type="button" onClick={() => { onClear(); trigger.current?.focus(); }}>{t('Сбросить всё', 'Clear all')}</button>
        </div>}
        <HousingFilterPanel id={id} open={open} close={close} reset={onClear} total={resultCount}>
          <div className={open ? 'space-y-3 mt-3 sm:rounded-2xl sm:border sm:border-line sm:p-4' : 'hidden'}
            onKeyDown={event => { if (event.key === 'Escape' && open) close(); }}>
            {children}
            <button type="button" className="hidden sm:block min-h-11 w-full rounded-xl bg-brand text-white text-sm" onClick={close}>
              {t('К результатам', 'View results')} ({resultCount})
            </button>
          </div>
        </HousingFilterPanel>
      </div>
    );
  }

  return (
    <div className="space-y-3 md:space-y-0">

      <div className={"flex items-center flex-wrap gap-1 text-xs "+(quick?"market-quick":"md:hidden")}>{quick}
        <button type="button" ref={trigger} aria-expanded={open} aria-controls={id}
          className="min-h-11 inline-flex items-center gap-2 rounded-xl border px-2 text-brand font-semibold"
          onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={16} aria-hidden />
          {t('Фильтры', 'Filters')}{activeCount > 0 && ` (${activeCount})`}
        </button>
        {!open && activeCount > 0 && (
          <button type="button" className="min-h-11 px-2 underline" onClick={() => {
            onClear();
            trigger.current?.focus();
          }}>{t('Сбросить поиск и фильтры', 'Clear search and filters')}</button>
        )}
        <span role="status" className="ml-auto">{status}</span>
      </div>
      <HousingFilterPanel id={id} open={open} close={close} reset={onClear} total={resultCount}>
      <div className={open ? 'space-y-3' : quick ? 'hidden' : 'hidden md:block md:space-y-3'}
        onKeyDown={event => {
          if (event.key === 'Escape' && open && trigger.current?.offsetWidth) close();
        }}>
        {children}
        <button type="button" className={"hidden sm:block min-h-11 w-full rounded-xl bg-brand text-white text-sm "+(quick?"":"md:hidden")} onClick={close}>
          {t('К результатам', 'View results')} ({resultCount})
        </button>
      </div>
      </HousingFilterPanel>
    </div>
  );
}
