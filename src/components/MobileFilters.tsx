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
        <span role="status" className="ml-auto">{!ready&&resultCount===0?t('Наличие уточняется','Availability pending'): <>{inventoryLabel?t('В каталоге','Catalogue'):t('Найдено', 'Results')}: {resultCount}</>}</span>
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
