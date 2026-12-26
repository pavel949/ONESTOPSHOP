import {useEffect, useRef, useState, type ComponentType, type ReactNode} from 'react'
import {ChevronDown, ChevronRight, UserRound, X} from 'lucide-react'
import {useLanguage} from '../i18n'

type Icon = ComponentType<{className?: string; strokeWidth?: number}>
export type MenuItem<T extends string> = {id: T; label: string; badge?: number; icon: Icon}
export type MenuGroup<T extends string> = {title: string; icon?: Icon; items: MenuItem<T>[]}
export type MenuExtra = {label: string; icon: Icon; run?: () => void; href?: string}

const Badge = ({value}: {value?: number}) => value ? <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold tabular-nums text-white">{value}</span> : null

/** One menu entry for a whole group: it opens the first section and shows what is waiting in all of them. */
export const groupButton = <T extends string>({title, icon, items}: MenuGroup<T>): MenuItem<T> =>
  ({id: items[0].id, label: title, icon: icon ?? items[0].icon, badge: items.reduce((sum, i) => sum + (i.badge ?? 0), 0)})

/** Sections of the open group. Tools lead to a window or a page of their own. */
export function SectionTabs<T extends string>({items, tools, active, go, label}: {
  items: MenuItem<T>[]; tools: MenuExtra[]; active: T; go: (id: T) => void; label: string
}) {
  const row = useRef<HTMLElement>(null)
  // On a phone the row scrolls sideways; the open section must not stay out of sight.
  useEffect(() => {
    const box = row.current, tab = box?.querySelector<HTMLElement>('[aria-current]')
    if (box && tab) box.scrollLeft = tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2
  }, [active, items.map(i => i.badge ?? 0).join()])
  if (items.length + tools.length < 2) return null
  const look = 'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 text-sm font-medium '
  return <nav ref={row} data-console-tabs aria-label={label} className="relative flex gap-x-5 overflow-x-auto border-b border-line [scrollbar-width:none] lg:flex-wrap">
    {items.map(({id, label: name, badge}) => <button key={id} type="button" data-section={id} aria-current={id === active ? 'page' : undefined} onClick={() => go(id)}
      className={look + (id === active ? 'border-brand font-semibold text-brand' : 'border-transparent text-muted hover:text-ink')}>{name}<Badge value={badge}/></button>)}
    {tools.map(({label: name, run, href}) => href ? <a key={name} href={href} className={look + 'border-transparent text-muted hover:text-ink'}>{name}</a>
      : <button key={name} type="button" onClick={run} className={look + 'border-transparent text-muted hover:text-ink'}>{name}</button>)}
  </nav>
}

/** Phone and tablet navigation of the console: the current section, a drawer with every section, and (for an operator) the six groups at the bottom. */
export default function ConsoleMenu<T extends string>({groups, active, go, place, title, person, extras, bar}: {
  groups: MenuGroup<T>[]
  active: T
  go: (id: T) => void
  place: string
  /** Name of the open group; without groups the section itself is named. */
  title?: string
  person?: {name: string; open: () => void}
  extras: MenuExtra[]
  bar?: (MenuItem<T> & {on: boolean})[]
}) {
  const {t} = useLanguage()
  const drawer = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const all = groups.flatMap(g => g.items)
  const current = all.find(i => i.id === active)
  const waiting = all.reduce((sum, i) => sum + (i.badge ?? 0), 0)
  const word = query.trim().toLocaleLowerCase()
  const shown = groups.map(g => ({...g, items: g.items.filter(i => (g.title + ' ' + i.label).toLocaleLowerCase().includes(word))})).filter(g => g.items.length)
  const open = () => { setQuery(''); if (!drawer.current?.open) drawer.current?.showModal() }
  const close = () => drawer.current?.close()

  // The drawer belongs to small screens: rotating or resizing to the sidebar layout must not leave the page blocked.
  useEffect(() => {
    const wide = matchMedia('(min-width: 1024px)')
    const leave = () => { if (wide.matches) close() }
    wide.addEventListener('change', leave)
    return () => wide.removeEventListener('change', leave)
  }, [])

  const row = 'flex min-h-12 w-full items-center gap-3 rounded-ctl px-3 text-left text-base'
  const extra = ({label, icon: Icon, run, href}: MenuExtra) => {
    const inside: ReactNode = <><Icon className="size-5 shrink-0 text-muted" strokeWidth={1.7}/><span className="min-w-0 flex-1 break-words">{label}</span></>
    return href ? <a key={label} href={href} className={row}>{inside}</a>
      : <button key={label} type="button" className={row} onClick={() => { close(); run?.() }}>{inside}</button>
  }
  return <>
    <button type="button" aria-haspopup="dialog" onClick={open} data-console-section={active}
      className="flex min-h-14 w-full items-center gap-3 rounded-card border border-line bg-mist px-4 text-left lg:hidden">
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-muted">{t('Раздел', 'Section')} · {place}</span>
        <span className="block break-words text-base font-semibold text-ink">{title ?? current?.label}</span>
      </span>
      {!bar && <Badge value={waiting}/>}
      <ChevronDown className="size-5 shrink-0 text-brand" aria-hidden/>
    </button>

    <dialog ref={drawer} aria-label={t('Разделы консоли', 'Console sections')} data-console-drawer
      onClick={e => { if (e.target === e.currentTarget) close() }}
      className="m-0 ml-auto h-dvh max-h-dvh w-[min(22rem,88vw)] max-w-none overflow-hidden rounded-l-sheet bg-white p-0 text-ink shadow-xl backdrop:bg-ink/45 lg:hidden">
      <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 border-b border-line-soft p-3">
          {person ? <button type="button" onClick={() => { close(); person.open() }} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-ctl px-1 text-left">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand"><UserRound className="size-5" aria-hidden/></span>
            <span className="min-w-0"><span className="block truncate font-semibold">{person.name}</span><span className="block text-sm text-brand">{t('Мой профиль', 'My profile')}</span></span>
            <ChevronRight className="ml-auto size-4 shrink-0 text-muted" aria-hidden/>
          </button> : <strong className="flex-1 px-1">{t('Разделы', 'Sections')}</strong>}
          <button type="button" onClick={close} aria-label={t('Закрыть меню', 'Close menu')} className="grid size-11 shrink-0 place-items-center rounded-ctl text-muted"><X className="size-5" aria-hidden/></button>
        </div>
        {all.length > 6 && <div className="px-3 pt-3">
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label={t('Найти раздел', 'Search sections')} placeholder={t('Найти раздел', 'Search sections')}
            className="min-h-11 w-full rounded-ctl border border-line bg-white px-3 text-base"/>
        </div>}
        <nav aria-label={t('Разделы консоли', 'Console sections')} className="flex-1 overflow-y-auto overscroll-contain p-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {!shown.length && <p role="status" className="p-3 text-sm text-muted">{t('Раздел не найден. Измените запрос.', 'No section found. Try another name.')}</p>}
          {shown.map(g => <div key={g.title} className="mb-3">
            {g.title && <p className="px-3 pb-1 text-sm font-semibold text-muted">{g.title}</p>}
            {g.items.map(({id, label, badge, icon: Icon}) => <button key={id} type="button" data-section={id} aria-current={id === active ? 'page' : undefined}
              onClick={() => { close(); go(id) }} className={row + (id === active ? ' bg-brand-50 font-semibold text-brand' : '')}>
              <Icon className={'size-5 shrink-0 ' + (id === active ? 'text-brand' : 'text-muted')} strokeWidth={1.7}/>
              <span className="min-w-0 flex-1 break-words">{label}</span><Badge value={badge}/>
            </button>)}
          </div>)}
          {!word && extras.length > 0 && <div className="border-t border-line-soft pt-3">{extras.map(extra)}</div>}
        </nav>
      </div>
    </dialog>

    {bar && <nav data-console-bar aria-label={t('Быстрые разделы', 'Quick sections')}
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      {bar.map(({id, label, icon: Icon, badge, on}) =>
        <button key={id} type="button" data-section={id} onClick={() => { go(id); window.scrollTo(0, 0) }} aria-current={on ? 'page' : undefined}
          className={'relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 text-xs font-medium ' + (on ? 'text-brand' : 'text-muted')}>
          <Icon className="size-5" strokeWidth={1.8}/><span className="max-w-full truncate">{label}</span>
          {!!badge && <span className="absolute left-1/2 top-1.5 ml-1.5 rounded-full bg-danger px-1.5 text-xs font-semibold leading-4 tabular-nums text-white">{badge > 99 ? '99+' : badge}</span>}
        </button>)}
    </nav>}
  </>
}
