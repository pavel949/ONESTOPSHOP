// Admin edits to the bundled enquiry cards (experiences and local services).
// The bundle keeps the reviewed defaults for prerendering and offline use; an edit stored in
// Firestore `offerEdits/{cardId}` replaces only the fields it names. No supplier data lives here.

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

export const offerEditLimits = { title: 160, text: 2000, price: 1_000_000, image: 500 } as const;
const cardId = /^hkt_(trip|ref)_[a-z0-9-]{1,60}$/;

export function isEditableCardId(id: string) {
  return cardId.test(id);
}

/** Validated edit or a list of problems. Empty strings drop the override and keep the default. */
export function cleanOfferEdit(raw: Record<string, unknown>): { edit: OfferEdit; errors: string[] } {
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
      if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > offerEditLimits.price) errors.push('priceThb');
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

// --- Firestore listings -------------------------------------------------------------------

export type ListingKind = 'catalogOfferings' | 'serviceProviders' | 'charters' | 'stays';
export type ListingStatus = 'pending' | 'approved' | 'rejected';

/** The fields an admin edits, in one shape for every listing kind. */
export interface ListingForm {
  title: string;
  titleRu: string;
  description: string;
  descriptionRu: string;
  /** Main price: USD per unit for offerings and services, per night for stays, per day for charters. */
  price: string;
  /** Second price: per month for stays, per week for charters. */
  price2: string;
  /** Pricing unit for offerings, price label for services. */
  unit: string;
  durationLabel: string;
  capacity: string;
  image: string;
  approvalStatus: ListingStatus;
  featuredPriority: string;
}

const units = ['per_trip', 'per_day', 'per_hour', 'per_person', 'per_visit', 'monthly'];
// Limits mirror the Firestore validators for each collection.
const limits: Record<ListingKind, { text: number; price: number; price2?: number; capacity?: number }> = {
  catalogOfferings: { text: 2000, price: 1_000_000, capacity: 500 },
  serviceProviders: { text: 1500, price: 100_000 },
  charters: { text: 2000, price: 250_000, price2: 2_000_000, capacity: 200 },
  stays: { text: 2000, price: 100_000, price2: 1_000_000 },
};

const num = (s: string) => Number(String(s).replace(/[\s,]/g, ''));

/** Builds the Firestore patch for one listing, or explains what is wrong. */
export function listingPatch(kind: ListingKind, f: ListingForm): { patch: Record<string, unknown>; errors: string[] } {
  const lim = limits[kind];
  const errors: string[] = [];
  const patch: Record<string, unknown> = {};
  const title = f.title.trim();
  if (title.length < 2 || title.length > 160) errors.push('title');
  patch[kind === 'serviceProviders' ? 'name' : 'title'] = title;
  const description = f.description.trim();
  if (!description || description.length > lim.text) errors.push('description');
  patch.description = description;
  if (kind !== 'stays') {
    const titleRu = f.titleRu.trim();
    if (titleRu.length > 160) errors.push('titleRu');
    patch[kind === 'serviceProviders' ? 'nameRu' : 'titleRu'] = titleRu;
    const descriptionRu = f.descriptionRu.trim();
    if (descriptionRu.length > lim.text) errors.push('descriptionRu');
    patch.descriptionRu = descriptionRu;
  }
  const price = num(f.price);
  const min = kind === 'stays' ? 0 : Number.MIN_VALUE;
  if (!Number.isFinite(price) || price < min || price > lim.price) errors.push('price');
  patch[{ catalogOfferings: 'priceAmount', serviceProviders: 'priceAmount', charters: 'pricePerDay', stays: 'pricePerNight' }[kind]] = price;
  if (lim.price2) {
    const p2 = num(f.price2);
    if (!Number.isFinite(p2) || p2 <= 0 || p2 > lim.price2) errors.push('price2');
    patch[kind === 'charters' ? 'pricePerWeek' : 'pricePerMonth'] = p2;
  }
  if (kind === 'catalogOfferings') {
    if (!units.includes(f.unit)) errors.push('unit');
    patch.pricingUnit = f.unit;
    const d = f.durationLabel.trim();
    if (!d || d.length > 60) errors.push('durationLabel');
    patch.durationLabel = d;
  }
  if (kind === 'serviceProviders') {
    const u = f.unit.trim();
    if (!u || u.length > 64) errors.push('unit');
    patch.priceRate = u;
  }
  if (lim.capacity) {
    const c = num(f.capacity);
    if (!Number.isInteger(c) || c < 1 || c > lim.capacity) errors.push('capacity');
    patch.capacity = c;
  }
  const image = f.image.trim();
  if (image.length > 500 || (image && !/^(https:\/\/|\/)[^\s"'<>]+$/.test(image))) errors.push('image');
  if (kind === 'serviceProviders') {
    if (image) {
      if (!image.startsWith('https://')) errors.push('image');
      patch.image = image;
    }
  } else patch.image = image;
  if (!['pending', 'approved', 'rejected'].includes(f.approvalStatus)) errors.push('approvalStatus');
  patch.approvalStatus = f.approvalStatus;
  if (kind === 'catalogOfferings' || kind === 'serviceProviders') {
    if (f.featuredPriority.trim()) {
      const fp = num(f.featuredPriority);
      if (!Number.isInteger(fp) || fp < 0 || fp > 999) errors.push('featuredPriority');
      patch.featuredPriority = fp;
    }
  }
  return { patch, errors };
}

/** Form defaults from a stored listing. */
export function listingForm(kind: ListingKind, d: Record<string, unknown>): ListingForm {
  const s = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : typeof d[k] === 'number' ? String(d[k]) : '');
  return {
    title: s(kind === 'serviceProviders' ? 'name' : 'title'),
    titleRu: s(kind === 'serviceProviders' ? 'nameRu' : 'titleRu'),
    description: s('description'),
    descriptionRu: s('descriptionRu'),
    price: s({ catalogOfferings: 'priceAmount', serviceProviders: 'priceAmount', charters: 'pricePerDay', stays: 'pricePerNight' }[kind]),
    price2: s(kind === 'charters' ? 'pricePerWeek' : 'pricePerMonth'),
    unit: s(kind === 'catalogOfferings' ? 'pricingUnit' : 'priceRate'),
    durationLabel: s('durationLabel'),
    capacity: s('capacity'),
    image: s('image'),
    approvalStatus: (['pending', 'approved', 'rejected'].includes(d.approvalStatus as string) ? d.approvalStatus : 'pending') as ListingStatus,
    featuredPriority: s('featuredPriority'),
  };
}
