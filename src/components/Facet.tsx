import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import { ChevronDown } from 'lucide-react';

export function Facet({
  title,
  items,
  values,
  change,
  hideSingle = false,
}: {
  hideSingle?: boolean;
  title: string;
  items: [string, string][];
  values: string[];
  change: (next: string[]) => void;
}) {
  const { t } = useLanguage();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [alignEnd, setAlignEnd] = useState(false);
  const options = new Map(items);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const el = detailsRef.current;
      if (!el || !el.open) return;
      if (e.target instanceof Node && !el.contains(e.target)) {
        el.open = false;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const el = detailsRef.current;
      if (!el || !el.open || e.key !== 'Escape') return;
      if (e.target instanceof Node && el.contains(e.target)) {
        e.stopPropagation();
        el.open = false;
        el.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!options.size && !values.length) return null;

  return (
    <details
      ref={detailsRef}
      className="catalog-facet"
      onToggle={() => {
        const el = detailsRef.current;
        const menu = menuRef.current;
        if (!el || !el.open || !menu || window.innerWidth < 640) {
          setAlignEnd(false);
          return;
        }
        const rect = el.getBoundingClientRect();
        setAlignEnd(rect.left + 288 > window.innerWidth - 16 && rect.right > 288);
      }}
    >
      <summary>
        <span>{title}</span>
        {values.length > (hideSingle ? 1 : 0) && <strong className="tabular-nums">{values.length}</strong>}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div ref={menuRef} className="catalog-facet-menu" data-align={alignEnd ? 'end' : undefined}>
        <div role="group" aria-label={title}>
          {[...options].map(([id, label]) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={values.includes(id)}
                onChange={(e) =>
                  change(e.target.checked ? [...values, id] : values.filter((v) => v !== id))
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <div className="catalog-facet-actions">
          <button type="button" disabled={!values.length} onClick={() => change([])}>
            {t('Сбросить', 'Reset')}
          </button>
          <button
            type="button"
            onClick={(e) => {
              const el = e.currentTarget.closest('details')!;
              el.open = false;
              el.querySelector('summary')?.focus();
            }}
          >
            {t('Готово', 'Done')}
          </button>
        </div>
      </div>
    </details>
  );
}
