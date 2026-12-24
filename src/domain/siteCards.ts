import {bangGuide} from '../data/bangGuide'
import {portfolioSales} from '../data/managedPortfolio'
import {trips} from '../data/phuketTrips'
import {phuketServices} from '../data/phuketServices'
import {managedResales} from './managedResales'
import {cleanOfferEdit, isEditableCardId, saleEditId, siteEditId, type OfferEdit} from './offerEdits'

/** What the operator may change on one card, and the reviewed text behind an empty field. */
export type SiteCard = {
  kind: 'offer' | 'project' | 'place' | 'sale'
  ru: string, en: string, detailRu: string, detailEn: string, price: number | null
}
const defaults = new Map<string, SiteCard>()
for (const c of [...trips, ...phuketServices]) defaults.set(c.id, {kind: 'offer', ru: c.ru, en: c.en, detailRu: c.detailRu, detailEn: c.detailEn, price: c.price})
const places = [
  ...bangGuide.homes.map(card => ({card, kind: 'project' as const})),
  ...[...bangGuide.dining, ...bangGuide.flowers].map(card => ({card, kind: 'place' as const})),
].map(p => ({...p, images: p.card.images}))
for (const {card: c, kind} of places) defaults.set(siteEditId(c.id), {kind, ru: c.name, en: c.name, detailRu: c.description, detailEn: c.en, price: c.priceTHB ?? null})
for (const s of managedResales) defaults.set(saleEditId(s.id), {kind: 'sale', ru: s.home.name, en: s.home.name, detailRu: '', detailEn: '', price: s.salePriceTHB})

const sharedGallery = managedResales.filter(s => s.images === s.home.images)

export const siteCard = (editId: string) => defaults.get(editId)

/** Copy only existing editable fields; media and calendar identities stay where
 * they are. Never create a paid listing from an enquiry card. */
export function siteCardRecord(id: string): OfferEdit | undefined {
  const base = defaults.get(id)
  if (!base || !isEditableCardId(id)) return
  const raw: OfferEdit = base.kind === 'sale'
    ? {priceThb: base.price}
    : {
        ...(base.kind === 'offer' ? {titleRu: base.ru, priceThb: base.price} : {}),
        titleEn: base.en, textRu: base.detailRu, textEn: base.detailEn,
        ...(base.kind === 'place' && base.price !== null ? {priceThb: base.price} : {}),
      }
  const {edit, errors} = cleanOfferEdit(raw as Record<string, unknown>, id)
  // Do not truncate or normalize reviewed catalogue values during migration.
  if (errors.length || Object.entries(raw).some(([key, value]) =>
      value !== '' && edit[key as keyof OfferEdit] !== value)) return
  return edit
}

/**
 * Writes the stored edits into the shared records themselves. Every page, filter, search and
 * the admin read these same objects, so one edit cannot leave two versions of a card.
 */
export function applySiteEdits(edits: Record<string, OfferEdit>) {
  for (const {card, images} of places) {
    const id = siteEditId(card.id), base = defaults.get(id)!, {edit} = cleanOfferEdit((edits[id] ?? {}) as Record<string, unknown>)
    card.name = edit.titleEn ?? base.en
    card.description = edit.textRu ?? base.detailRu
    card.en = edit.textEn ?? base.detailEn
    card.images = edit.image ? [edit.image, ...images] : images
    if (base.price !== null) card.priceTHB = edit.priceThb ?? base.price
    if (base.kind === 'place') card.hidden = edit.hidden === true
  }
  for (const sale of [...portfolioSales, ...managedResales]) {
    const id = saleEditId(sale.id), {edit} = cleanOfferEdit((edits[id] ?? {}) as Record<string, unknown>, id)
    sale.salePriceTHB = edit.priceThb ?? defaults.get(id)?.price ?? sale.salePriceTHB
  }
  for (const sale of sharedGallery) sale.images = sale.home.images
}
