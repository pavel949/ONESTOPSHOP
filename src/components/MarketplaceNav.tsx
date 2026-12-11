import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Car,
  Compass,
  ConciergeBell,
  Flower2,
  HeartPulse,
  KeyRound,
  Map as MapIcon,
  Menu,
  Sailboat,
  Scale,
  Ticket,
  UtensilsCrossed,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  SECONDARY_DESTINATIONS,
  VERTICALS,
  subPath,
  type SubMarketplace,
  type Vertical,
  type VerticalId,
} from '../config/navigation';

/**
 * Every link in the header, mega-menu, mobile drawer, footer and breadcrumbs is generated from
 * src/config/navigation.ts, so a menu entry can never point to a page that does not exist.
 */

const ICONS: Record<string, LucideIcon> = {
  KeyRound,
  Building2,
  Compass,
  ConciergeBell,
  Sailboat,
  Map: MapIcon,
  Ticket,
  UtensilsCrossed,
  Flower2,
  Car,
  Scale,
  Wrench,
  HeartPulse,
};
export const navIcon = (name: string): LucideIcon => ICONS[name] ?? Compass;

type TFn = (ru: string, en: string) => string;

const isUnder = (currentPath: string | null, base: string) =>
  Boolean(currentPath && (currentPath === base || currentPath.startsWith(`${base}/`)));

interface DesktopNavProps {
  currentPath: string | null;
  open: VerticalId | null;
  setOpen: (id: VerticalId | null) => void;
  onGo: (path: string) => void;
  t: TFn;
}

export function DesktopNav({ currentPath, open, setOpen, onGo, t }: DesktopNavProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open, setOpen]);

  return (
    <nav ref={ref} className="hidden lg:flex items-center gap-6" aria-label={t('Основная навигация', 'Primary navigation')}>
      {VERTICALS.map((v) => {
        const active = isUnder(currentPath, v.path);
        const mega = v.nav === 'mega';
        const isOpen = mega && open === v.id;
        return (
          <div
            key={v.id}
            className="relative flex items-center"
            onMouseEnter={() => mega && setOpen(v.id)}
            onMouseLeave={() => mega && setOpen(null)}
          >
            <a
              href={v.path}
              aria-haspopup={mega ? 'true' : undefined}
              aria-expanded={mega ? isOpen : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
                e.preventDefault();
                onGo(v.path);
              }}
              className={`relative py-6 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                active ? 'text-[#0F4C4C] font-semibold' : 'text-[#5E666E] hover:text-[#14171A]'
              }`}
            >
              <span>{t(v.title.ru, v.title.en)}</span>
              {mega && (
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180 text-[#0F4C4C]' : 'opacity-65'}`}
                  strokeWidth={1.75}
                />
              )}
              <span
                className={`absolute inset-x-0 bottom-0 h-[2px] bg-[#0F4C4C] transition-transform duration-200 origin-left ${
                  active ? 'scale-x-100' : 'scale-x-0'
                }`}
              />
            </a>

            <AnimatePresence>
              {mega && isOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute top-full -mt-1 left-0 w-[560px] bg-white border border-[#14171A]/[0.1] rounded-2xl shadow-[0_20px_48px_rgba(20,23,26,0.14)] p-3 z-50 text-xs"
                >
                  <div className="grid grid-cols-2 gap-1">
                    {v.children.map((c) => (
                      <React.Fragment key={c.slug}>
                        <MegaItem v={v} c={c} active={currentPath === subPath(v, c)} onGo={onGo} t={t} />
                      </React.Fragment>
                    ))}
                  </div>
                  <div className="h-px bg-[#14171A]/[0.07] my-2" />
                  <a
                    href={v.path}
                    onClick={(e) => {
                      e.preventDefault();
                      onGo(v.path);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl font-semibold text-[#0F4C4C] hover:bg-[#0F4C4C]/[0.06] transition-colors cursor-pointer"
                  >
                    <span>{t(`Смотреть всё: ${v.title.ru}`, `Explore All ${v.title.en}`)}</span>
                    <span aria-hidden>→</span>
                  </a>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </nav>
  );
}

interface MegaItemProps {
  v: Vertical;
  c: SubMarketplace;
  active: boolean;
  onGo: (p: string) => void;
  t: TFn;
}

function MegaItem({ v, c, active, onGo, t }: MegaItemProps) {
  const Icon = navIcon(c.icon);
  const path = subPath(v, c);
  return (
    <a
      href={path}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
        e.preventDefault();
        onGo(path);
      }}
      className={`flex items-start gap-3 px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
        active ? 'bg-[#0F4C4C]/[0.07]' : 'hover:bg-[#FAF8F4]'
      }`}
    >
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F4C4C]/[0.08] text-[#0F4C4C]">
        <Icon className="w-4 h-4" strokeWidth={1.75} />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-[#14171A]">{t(c.title.ru, c.title.en)}</span>
        <span className="block text-[11px] leading-snug text-[#5E666E]">{t(c.description.ru, c.description.en)}</span>
      </span>
    </a>
  );
}

interface MobileNavProps {
  currentPath: string | null;
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  onGo: (path: string) => void;
  onOpenPartner: () => void;
  t: TFn;
}

/** 4 vertical tabs + a "Menu" button that opens the full drawer. All targets are >= 44px. */
export function MobileNav({ currentPath, drawerOpen, setDrawerOpen, onGo, onOpenPartner, t }: MobileNavProps) {
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onEsc);
    };
  }, [drawerOpen, setDrawerOpen]);

  const go = (path: string) => {
    setDrawerOpen(false);
    onGo(path);
  };

  return (
    <>
      <nav className="grid lg:hidden grid-cols-5 gap-1 px-2 pb-1 border-t border-[#14171A]/[0.06]" aria-label={t('Мобильная навигация', 'Mobile navigation')}>
        {VERTICALS.map((v) => {
          const active = isUnder(currentPath, v.path);
          return (
            <a
              key={v.id}
              href={v.path}
              onClick={(e) => {
                e.preventDefault();
                onGo(v.path);
              }}
              className={`flex min-h-[44px] items-center justify-center px-0.5 text-center text-[10.5px] tracking-tight leading-tight font-medium border-b-2 transition-colors cursor-pointer ${
                active ? 'border-[#0F4C4C] text-[#0F4C4C] font-semibold' : 'border-transparent text-[#5E666E] hover:text-[#14171A]'
              }`}
            >
              {t(v.title.ru, v.title.en)}
            </a>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          className="flex min-h-[44px] items-center justify-center gap-1 px-1 text-[11px] font-medium text-[#5E666E] border-b-2 border-transparent cursor-pointer"
        >
          <Menu className="w-3.5 h-3.5" strokeWidth={1.75} />
          {t('Меню', 'Menu')}
        </button>
      </nav>

      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            className="fixed inset-0 z-50 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={t('Меню', 'Menu')}
          >
            <button type="button" aria-label={t('Закрыть', 'Close')} className="absolute inset-0 bg-[#14171A]/40" onClick={() => setDrawerOpen(false)} />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="absolute right-0 top-0 h-full w-[88%] max-w-sm overflow-y-auto bg-[#FAF8F4] p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="font-display font-extrabold text-base">One-Stop Abroad</span>
                <button type="button" onClick={() => setDrawerOpen(false)} aria-label={t('Закрыть', 'Close')} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {VERTICALS.map((v) => {
                const Icon = navIcon(v.icon);
                return (
                  <section key={v.id} className="mb-3 rounded-2xl bg-white border border-[#14171A]/[0.08] p-2">
                    <button
                      type="button"
                      onClick={() => go(v.path)}
                      className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-2 text-left cursor-pointer hover:bg-[#FAF8F4]"
                    >
                      <Icon className="w-5 h-5 text-[#0F4C4C]" strokeWidth={1.75} />
                      <span className="flex-1">
                        <span className="block text-sm font-semibold text-[#14171A]">{t(v.title.ru, v.title.en)}</span>
                        <span className="block text-[11px] text-[#5E666E]">{t(v.description.ru, v.description.en)}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#5E666E]" />
                    </button>
                    {v.children.length > 0 && (
                      <ul className="mt-1 border-t border-[#14171A]/[0.06] pt-1">
                        {v.children.map((c) => {
                          const CI = navIcon(c.icon);
                          const p = subPath(v, c);
                          return (
                            <li key={c.slug}>
                              <button
                                type="button"
                                onClick={() => go(p)}
                                className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-2 text-left text-[13px] cursor-pointer ${
                                  currentPath === p ? 'bg-[#0F4C4C]/[0.07] font-semibold text-[#0F4C4C]' : 'text-[#14171A] hover:bg-[#FAF8F4]'
                                }`}
                              >
                                <CI className="w-4 h-4 text-[#0F4C4C]" strokeWidth={1.75} />
                                {t(c.title.ru, c.title.en)}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}

              <div className="rounded-2xl bg-white border border-[#14171A]/[0.08] p-2">
                {SECONDARY_DESTINATIONS.map((d) => (
                  <button key={d.id} type="button" onClick={() => go(d.path)} className="flex w-full min-h-[44px] items-center rounded-xl px-2 text-left text-[13px] text-[#14171A] hover:bg-[#FAF8F4] cursor-pointer">
                    {t(d.title.ru, d.title.en)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenPartner();
                  }}
                  className="flex w-full min-h-[44px] items-center rounded-xl px-2 text-left text-[13px] text-[#14171A] hover:bg-[#FAF8F4] cursor-pointer"
                >
                  {t('Стать партнёром', 'Become a partner')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** Breadcrumbs for hub and sub-marketplace pages: Home / Vertical / Sub-marketplace. */
export function Breadcrumbs({ currentPath, onGo, t }: { currentPath: string | null; onGo: (p: string) => void; t: TFn }) {
  if (!currentPath) return null;
  const crumbs: { label: string; path: string | null }[] = [{ label: t('Главная', 'Home'), path: '/' }];
  const sec = SECONDARY_DESTINATIONS.find((d) => d.path === currentPath);
  if (sec) crumbs.push({ label: t(sec.title.ru, sec.title.en), path: null });
  for (const v of VERTICALS) {
    if (!isUnder(currentPath, v.path)) continue;
    const sub = v.children.find((c) => subPath(v, c) === currentPath);
    crumbs.push({ label: t(v.title.ru, v.title.en), path: sub ? v.path : null });
    if (sub) crumbs.push({ label: t(sub.title.ru, sub.title.en), path: null });
  }
  if (crumbs.length < 2) return null;
  return (
    <nav aria-label={t('Навигационная цепочка', 'Breadcrumb')} className="max-w-7xl mx-auto px-6 pt-4 text-xs text-[#5E666E]">
      <ol className="flex flex-wrap items-center gap-1.5">
        {crumbs.map((c, i) => (
          <li key={`${c.label}-${i}`} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="w-3 h-3 opacity-60" aria-hidden />}
            {c.path ? (
              <a
                href={c.path}
                onClick={(e) => {
                  e.preventDefault();
                  onGo(c.path as string);
                }}
                className="hover:text-[#0F4C4C] hover:underline cursor-pointer"
              >
                {c.label}
              </a>
            ) : (
              <span aria-current="page" className="font-medium text-[#14171A]">
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Sticky horizontal switcher between the sub-marketplaces of one vertical. */
export function CategorySwitcher({ vertical, currentPath, onGo, t }: { vertical: VerticalId; currentPath: string | null; onGo: (p: string) => void; t: TFn }) {
  const v = VERTICALS.find((x) => x.id === vertical);
  if (!v || v.children.length === 0) return null;
  return (
    <div className="sticky top-[72px] z-30 bg-[#FAF8F4]/95 backdrop-blur border-b border-[#14171A]/[0.06]">
      <div className="max-w-7xl mx-auto px-6">
        <nav aria-label={t(v.title.ru, v.title.en)} className="flex items-center gap-2 overflow-x-auto py-2 [scrollbar-width:none]">
          {[{ path: v.path, icon: v.icon, ru: 'Все', en: 'All' }, ...v.children.map((c) => ({ path: subPath(v, c), icon: c.icon, ru: c.title.ru, en: c.title.en }))].map((item) => {
            const Icon = navIcon(item.icon);
            const active = currentPath === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onGo(item.path);
                }}
                className={`inline-flex shrink-0 min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  active ? 'border-[#0F4C4C] bg-[#0F4C4C] text-white' : 'border-[#14171A]/[0.12] bg-white text-[#14171A] hover:border-[#0F4C4C]/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                {t(item.ru, item.en)}
              </a>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
