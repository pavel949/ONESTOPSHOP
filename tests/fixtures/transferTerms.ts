import type {TransferTerms} from '../../src/domain/transferTerms'

// Synthetic terms for tests only. Not a real supplier, net or markup: real values live in the
// staff-only commercialTerms document and are entered in the admin.
// Nets rise by 40 THB per zone so every guest fare at 25% is a whole number.
export const transferTermsFixture: TransferTerms = {
  supplier: 'Test transfer supplier',
  source: 'Synthetic fixture',
  verifiedAt: '2030-01-01',
  markupPercent: 25,
  zones: Array.from({length: 13}, (_, zone) => ({sedan: 400 + 40 * zone, van: zone === 5 ? null : 600 + 40 * zone})),
  nightNet: {sedan: 2000, van: 3200},
  childSeatNet: {min: 100, max: 160},
  tariffs: [],
}
