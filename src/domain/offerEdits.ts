// Admin edits to the cards that ship with the site: trips, services, projects, restaurants,
// flowers and resale asking prices.
// The bundle keeps the reviewed defaults for prerendering and offline use; an edit stored in
// Firestore `offerEdits/{cardId}` replaces only the fields it names. No supplier data lives here.
//
// Enquiry cards are deliberately not catalogOfferings/serviceProviders. Those are bookable
// products (USD checkout, commission, calendar); these are THB references that end in an
// enquiry, with payment to the partner. Tours stay enquiry-only until myUNO holds a TAT
// tour-operator licence. A card that becomes bookable is created as a catalog listing and
// moderated in SupplierPublications; the card is then hidden here, not converted.

export interface OfferEdit {
  titleRu?: string;
  titleEn?: string;
  textRu?: string;
  textEn?: string;
  /** Public price in THB. null means "price on request". */
  priceThb?: number | null;
  /** https image replacing the bundled photo. */
  image?: string;
  hidden?: boolean;
}

export interface EditableCard {
  id: string;
  ru: string;
  en: string;
  detailRu: string;
  detailEn: string;
  price: number | null;
  image?: string;
  hidden?: boolean;
}

export const offerEditLimits = { title: 160, text: 2000, price: 1_000_000, salePrice: 500_000_000, image: 500 } as const;
const cardId = /^(hkt_(trip|ref)_[a-z0-9_-]{1,60}|(site|sale)_[A-Za-z0-9-]{1,80})$/;
/** Projects, restaurants and flowers; the asking price of one resale home. */
export const siteEditId = (id: string) => 'site_' + id;
export const saleEditId = (id: string) => 'sale_' + id;

export function isEditableCardId(id: string) {
  return cardId.test(id);
}

/** Validated edit or a list of problems. Empty strings drop the override and keep the default. */
export function cleanOfferEdit(raw: Record<string, unknown>, id = ''): { edit: OfferEdit; errors: string[] } {
  const edit: OfferEdit = {};
  const errors: string[] = [];
  const text = (key: 'titleRu' | 'titleEn' | 'textRu' | 'textEn', max: number) => {
    const v = raw[key];
    if (v === undefined || v === null) return;
    if (typeof v !== 'string') return void errors.push(key);
    const s = v.trim();
    if (!s) return;
    if (s.length > max || (max === offerEditLimits.title && s.length < 2)) return void errors.push(key);
    edit[key] = s;
  };
  text('titleRu', offerEditLimits.title);
  text('titleEn', offerEditLimits.title);
  text('textRu', offerEditLimits.text);
  text('textEn', offerEditLimits.text);
  if ('priceThb' in raw && raw.priceThb !== undefined && raw.priceThb !== '') {
    const p = raw.priceThb;
    if (p === null) edit.priceThb = null;
    else {
      const n = typeof p === 'string' ? Number(p.replace(/[\s,]/g, '')) : p;
      if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > (id.startsWith('sale_') ? offerEditLimits.salePrice : offerEditLimits.price)) errors.push('priceThb');
      else edit.priceThb = Math.round(n);
    }
  }
  if (typeof raw.image === 'string' && raw.image.trim()) {
    const img = raw.image.trim();
    if (img.length > offerEditLimits.image || !/^https:\/\/[^\s"'<>]+$/.test(img)) errors.push('image');
    else edit.image = img;
  }
  if (raw.hidden === true) edit.hidden = true;
  return { edit, errors };
}

/** Applies stored edits to bundled cards. Unknown fields are ignored; hidden cards stay in the list flagged. */
export function applyOfferEdits<T extends EditableCard>(rows: readonly T[], edits: Record<string, OfferEdit>): T[] {
  return rows.map((row) => {
    const e = edits[row.id];
    if (!e) return row;
    const { edit } = cleanOfferEdit(e as Record<string, unknown>);
    return {
      ...row,
      ru: edit.titleRu ?? row.ru,
      en: edit.titleEn ?? row.en,
      detailRu: edit.textRu ?? row.detailRu,
      detailEn: edit.textEn ?? row.detailEn,
      price: 'priceThb' in edit ? (edit.priceThb ?? null) : row.price,
      image: edit.image ?? row.image,
      hidden: edit.hidden === true,
    };
  });
}

export const visibleCards = <T extends { hidden?: boolean }>(rows: readonly T[]) => rows.filter((r) => !r.hidden);
