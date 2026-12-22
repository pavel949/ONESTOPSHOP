import {useContext} from 'react'
import {CatalogState} from '../domain/catalogState'
import {HousingFilterPanel} from './HousingFilterPanel';
import { useId, useRef, useState, type ReactNode } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useLanguage } from '../i18n';

type Props = {
  inventoryLabel?:boolean;
  quick?:ReactNode;
  activeCount: number;
  resultCount: number;
  onClear: () => void;
  children: ReactNode;
};

export function MobileFilters({ activeCount, resultCount, onClear, quick, inventoryLabel, children }: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const id = useId();
  const ready=useContext(CatalogState)==='ready';
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className="space-y-2">
      <div className={"flex items-center gap-2 text-xs "+(quick?"market-quick":"md:hidden")}>
        {quick && (
          <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] py-0.5 [&>*]:shrink-0">
            {quick}
          </div>
        )}
        <button type="button" ref={trigger} aria-expanded={open} aria-controls={id}
          className={`shrink-0 min-h-11 px-3.5 rounded-full border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            open || activeCount > 0
              ? 'border-brand bg-brand-50 text-brand'
              : 'border-line bg-white text-ink hover:border-brand/40'
          } ${!quick ? 'ml-auto' : ''}`}
          onClick={() => setOpen(!open)}>
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span>{t('Фильтры', 'Filters')}{activeCount > 0 && ` (${activeCount})`}</span>
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span role="status" className="tabular-nums">
          {!ready && resultCount === 0
            ? t('Наличие уточняется', 'Availability pending')
            : <>{inventoryLabel ? t('В каталоге', 'Catalogue') : t('Найдено', 'Results')}: {resultCount}</>}
        </span>
        {activeCount > 0 && (
          <button type="button" className="min-h-9 text-brand font-semibold hover:underline cursor-pointer" onClick={() => {
            onClear();
            trigger.current?.focus();
          }}>{t('Сбросить поиск и фильтры', 'Clear search and filters')}</button>
        )}
      </div>
      <HousingFilterPanel id={id} open={open} close={close} reset={onClear} total={resultCount}>
      <div className={open ? 'space-y-3' : quick ? 'hidden' : 'hidden md:block md:space-y-3'}
        onKeyDown={event => {
          if (event.key === 'Escape' && open && trigger.current?.offsetWidth) close();
        }}>
        {children}
        <button type="button" className={"hidden sm:block min-h-11 w-full rounded-ctl bg-brand text-white text-sm "+(quick?"":"md:hidden")} onClick={close}>
          {t('К результатам', 'View results')} ({resultCount})
        </button>
      </div>
      </HousingFilterPanel>
    </div>
  );
}
