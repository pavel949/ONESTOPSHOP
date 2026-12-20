// src/services/firestoreService.ts is ~130 KB of write and query code that the first screen never
// runs before Firebase itself has loaded. Modules on the first-paint graph call it through these
// wrappers, so it downloads with the Firebase SDK instead of inside the entry chunk. Every wrapped
// function is async in the service, so callers see the same promise-returning signature.
import type * as Service from './firestoreService';

export type { ListingAssignment } from './firestoreService';
export { offlinePayment } from './paymentMode';

type Api = typeof Service;
let loading: Promise<Api> | undefined;

export function firestoreService(): Promise<Api> {
  loading ??= import('./firestoreService').catch(error => {
    loading = undefined; // a failed chunk download (offline, new deploy) may be retried
    throw error;
  });
  return loading;
}

const lazy = <K extends keyof Api>(name: K): Api[K] =>
  ((...args: unknown[]) => firestoreService().then(api => (api[name] as (...a: unknown[]) => unknown)(...args))) as Api[K];

export const getAllPages = lazy('getAllPages');
export const checkCatalogSeeded = lazy('checkCatalogSeeded');
export const seedProductionCatalog = lazy('seedProductionCatalog');
export const ensureUserAccount = lazy('ensureUserAccount');
export const fetchDestinations = lazy('fetchDestinations');
export const fetchStays = lazy('fetchStays');
export const fetchServiceProviders = lazy('fetchServiceProviders');
export const fetchInvestmentProperties = lazy('fetchInvestmentProperties');
export const fetchCharters = lazy('fetchCharters');
export const fetchOperationalRecords = lazy('fetchOperationalRecords');
export const createStayBooking = lazy('createStayBooking');
export const createCharterBooking = lazy('createCharterBooking');
export const createServiceOrder = lazy('createServiceOrder');
export const completeServiceOrderAndReleaseEscrow = lazy('completeServiceOrderAndReleaseEscrow');
export const releaseBookingEscrow = lazy('releaseBookingEscrow');
export const settleUnpaidInvoice = lazy('settleUnpaidInvoice');
export const cancelBookingAndProcessRefund = lazy('cancelBookingAndProcessRefund');
export const issueInvoiceRefundOrRelease = lazy('issueInvoiceRefundOrRelease');
export const createInvestmentInquiry = lazy('createInvestmentInquiry');
export const updateInvestmentInquiryStatus = lazy('updateInvestmentInquiryStatus');
export const createStayListing = lazy('createStayListing');
export const updateStayOtaSync = lazy('updateStayOtaSync');
export const createServiceProviderListing = lazy('createServiceProviderListing');
export const createInvestmentPropertyListing = lazy('createInvestmentPropertyListing');
export const moderateListing = lazy('moderateListing');
export const createWorkOrder = lazy('createWorkOrder');
export const completeWorkOrder = lazy('completeWorkOrder');
export const updateUserIdentityProfile = lazy('updateUserIdentityProfile');
export const updateUserPreferences = lazy('updateUserPreferences');
export const switchUserActiveRole = lazy('switchUserActiveRole');
export const toggleProfileRole = lazy('toggleProfileRole');
export const uploadKycDoc = lazy('uploadKycDoc');
export const reviewKycUpload = lazy('reviewKycUpload');
export const fetchPendingKycUsers = lazy('fetchPendingKycUsers');
export const toggleUserRelocationTask = lazy('toggleUserRelocationTask');
export const addUserRelocationTask = lazy('addUserRelocationTask');
export const updateCrmLeadPipelineStage = lazy('updateCrmLeadPipelineStage');
export const saveDestinationPreset = lazy('saveDestinationPreset');
export const fetchPropertyComplexes = lazy('fetchPropertyComplexes');
export const createPropertyComplex = lazy('createPropertyComplex');
export const updatePropertyComplex = lazy('updatePropertyComplex');
export const bookPropertyUnitRental = lazy('bookPropertyUnitRental');
export const createPropertyPurchaseInquiry = lazy('createPropertyPurchaseInquiry');
export const fetchCatalogVerticals = lazy('fetchCatalogVerticals');
export const upsertCatalogVertical = lazy('upsertCatalogVertical');
export const fetchCatalogOfferings = lazy('fetchCatalogOfferings');
export const createCatalogOffering = lazy('createCatalogOffering');
export const bookCatalogOffering = lazy('bookCatalogOffering');
export const fetchStaffRoster = lazy('fetchStaffRoster');
export const updateStaffShiftStatus = lazy('updateStaffShiftStatus');
export const createEmergencyRequest = lazy('createEmergencyRequest');
export const dispatchEmergencyRequest = lazy('dispatchEmergencyRequest');
export const cancelOwnEmergencyRequest = lazy('cancelOwnEmergencyRequest');
export const createCustomerEnquiry = lazy('createCustomerEnquiry');
export const replyToCustomerEnquiry = lazy('replyToCustomerEnquiry');
export const appendEnquiryMessage = lazy('appendEnquiryMessage');
export const fetchPlatformRegistries = lazy('fetchPlatformRegistries');
export const saveCanonicalCurrenciesRegistry = lazy('saveCanonicalCurrenciesRegistry');
export const saveCanonicalTaxonomiesRegistry = lazy('saveCanonicalTaxonomiesRegistry');
export const saveCanonicalCommissionsRegistry = lazy('saveCanonicalCommissionsRegistry');
export const submitPartnerApplication = lazy('submitPartnerApplication');
export const updatePartnerAccountAdmin = lazy('updatePartnerAccountAdmin');
export const fetchPromotions = lazy('fetchPromotions');
export const upsertPromotion = lazy('upsertPromotion');
export const deletePromotion = lazy('deletePromotion');
export const confirmPartnerCalendarBooking = lazy('confirmPartnerCalendarBooking');
export const fetchReviews = lazy('fetchReviews');
export const createVerifiedReview = lazy('createVerifiedReview');
