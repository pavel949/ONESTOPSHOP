import {lazy, Suspense, useEffect, useState} from 'react'
import {areaLabel} from '../domain/areaNames'
import {thb} from '../domain/thb'
import {wording, type HotelPlace} from '../domain/hotelCard'
import {useLanguage} from '../i18n'
import {responsive} from '../utils/responsiveImage'
import {MARKET_CTA_CLASS, MARKET_GRID_CLASS, UnifiedMarketCard} from './UnifiedMarketCard'
import type {When} from './PlaceRequestForm'

const PlaceRequestForm = lazy(() => import('./PlaceRequestForm'))
export type HotelVenue = {venue: string; hotelId: string; hotel: string; area: string; place: HotelPlace}

/** Restaurants and spas of hotels that also take outside guests. Filled in once, in the hotel card. */
export function useHotelVenues(destinationId: string, action: 'table' | 'time' | null, query = ''): HotelVenue[] {
  const [loaded, set] = useState<{key: string; rows: HotelVenue[]}>()
  const wanted = action !== null
  useEffect(() => {
    if (!wanted) return
    const stop = new AbortController()
    fetch('/api/places?dest=' + encodeURIComponent(destinationId), {signal: stop.signal}).then(r => r.ok ? r.json() : null)
      .then(answer => { if (Array.isArray(answer?.places)) set({key: destinationId, rows: answer.places}) }).catch(() => {})
    return () => stop.abort()
  }, [destinationId, wanted])
  if (!wanted || loaded?.key !== destinationId) return []
  const words = query.toLowerCase().trim()
  return loaded.rows.filter(x => x.place.action === action && (!words || [x.hotel, x.area, x.place.name, x.place.nameEn, x.place.about, x.place.aboutEn].join(' ').toLowerCase().includes(words)))
}

/** `inGrid`: the cards join the grid they stand in instead of opening their own. */
export function HotelVenueCards({rows, destinationId, start, inGrid}: {rows: HotelVenue[]; destinationId: string; start?: Partial<When>; inGrid?: boolean}) {
  const {t, lang} = useLanguage()
  const [open, setOpen] = useState<HotelVenue>()
  if (!rows.length) return null
  return <>
    <div className={inGrid ? 'contents' : MARKET_GRID_CLASS}>{rows.map(row => {
      const {place} = row, table = place.action === 'table', name = wording(place.name, place.nameEn, lang)
      const prices = (place.treatments ?? []).flatMap(x => x.thb ?? [])
      return <UnifiedMarketCard key={row.venue} onCardClick={() => setOpen(row)} title={name}
        media={place.photo ? <img {...responsive(place.photo, '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')} className="h-full w-full object-cover" loading="lazy" alt={name}/> : undefined}
        eyebrow={[t('В отеле', 'At') + ' ' + row.hotel, row.area && areaLabel(row.area, t)].filter(Boolean).join(' · ')}
        facts={[wording(place.about, place.aboutEn, lang), place.hours].filter(Boolean).join(' · ')}
        price={prices.length ? <span className="tabular-nums">{t('от', 'from')} {thb(Math.min(...prices))}</span> : undefined}
        action={<button type="button" data-offer-action="" className={MARKET_CTA_CLASS} onClick={e => { e.stopPropagation(); setOpen(row) }}>{table ? t('Запросить стол', 'Request a table') : t('Запросить время', 'Request a time')}</button>}/>
    })}</div>
    {open && <Suspense fallback={null}><PlaceRequestForm close={() => setOpen(undefined)} start={start} venue={{id: open.venue, kind: open.place.action === 'table' ? 'table' : 'time', destinationId,
      name: wording(open.place.name, open.place.nameEn, lang), hotel: open.hotel, photo: open.place.photo, note: open.place.hours, rules: open.place.booking, treatments: open.place.treatments}}/></Suspense>}
  </>
}
