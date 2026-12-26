import {serviceCategoriesFromPayload} from '../domain/serviceCategoryRegistry';
import {experienceCategories} from '../domain/supplierExperience';
import { rangeAvailability } from './inventoryAvailability';
import { isBootstrappedAdmin } from '../firebaseErrors';
import { publicReviews } from '../domain/catalogPresentation';
import { offlinePayment } from './paymentMode';
import {enquiryTarget} from '../domain/guestThread';
import {purchaseIntent,samePurchase} from '../domain/purchaseIntent';
import {channelMinimums,unitPrices} from '../domain/listingChannels'
import {isListingPhoto,invalidStudioUnit} from '../domain/propertyStudio'
import {childTotal} from '../domain/tourPrograms'
import {routeUsd} from '../domain/yachtOptions'
import {guestCount as charterGuests} from '../domain/yachtOptions'
import { checkedCoordinates } from '../domain/propertyStudio';
import {stayRange} from '../domain/realEstate';
import { categoryCommissionPct, rentalVertical } from '../domain/pricing';
import {bookingNotice,rentalSnapshot} from '../domain/residenceTerms';
import { profilePhone } from '../domain/profilePhone';
import {attribution} from '../domain/attribution';
import { isDeliveryPoint, type DeliveryPoint } from '../domain/deliveryPoint';
import {rentalProblem} from '../domain/rentalGuard';
import {resolveCalendarUnits} from '../domain/calendarUnits';
import { validateDestination, publicPartner, publicPaymentMethod } from '../domain/destinationPolicy';
import { isDemoDocument } from '../data/demoIds';
import { commitCrmReply } from './crmThread';
import { conversationStatus } from '../domain/crmThread';
import { fingerprint, operation } from '../domain/intent';
import { track } from '../utils/analytics';
import type { QueryConstraint, QueryDocumentSnapshot } from 'firebase/firestore';

import { OperationType, handleFirestoreError } from '../firebaseErrors';
import { buildDealBody } from '../domain/deals';
import {
  DestinationConfig,
  StayListing,
  ServiceProvider,
  InvestmentProperty,
  ServiceTicket,
  BookingRecord,
  BookingCheckoutReceipt,
  InvestmentInquiry,
  WorkOrder,
  Invoice,
  CrmLead,
  UnifiedUserProfile,
  KycDocument,
  RelocationTask,
  PlatformRole,
  CharterListing,
  PropertyComplex,
  PropertyUnit,
  CatalogVertical,
  CatalogOffering,
  StaffMember,
  EmergencyRequest,
  UserPreferences,
  CustomerEnquiry,
  EnquiryType,
  EnquiryMessage,
  PlatformRegistriesState,
  CanonicalCurrencyEntry,
  CanonicalTaxonomiesRegistry,
  CanonicalCommissionsRegistry,
  PartnerAccount,
  PlatformPromotion,
  ReviewRecord,
  AdminKycReviewItem,
  PaymentMethodId,
} from '../types';
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  generateUniquePropertyCode,
} from '../utils/contactRouting';
import {
  buildDefaultPlatformRegistries,
  getEffectiveCalendarOwnership,
  normalizeCanonicalCurrencies,
  resolveCommission,
} from '../utils/platformRegistries';
import { SEED_DESTINATIONS } from '../data/seedDestinations';
import { authHeaders, loadLedgerMode, ledgerEnforced, payWithStripe, settleEscrowOnServer, settleWithLedger } from './ledgerClient';
import { inventoryResourceId, nightsFor, releaseInventoryLocks, stageInventoryLocks } from './inventory';
import {
  cleanLegal,
  fetchPropertyStructure,
  stageResaleUnits,
  stageStructure,
  unitExtrasFor,
  type PropertyStructureInput,
} from './propertyStructure';

import type { User } from 'firebase/auth';
import { firebase, type FirestoreSdk, type Sdk } from '../firebaseLazy';
// Firebase SDK bindings, filled on first use so this module stays out of the first-paint bundle.
let collection!: FirestoreSdk['collection'];
let doc!: FirestoreSdk['doc'];
let getDoc!: FirestoreSdk['getDoc'];
let getDocFromServer!: FirestoreSdk['getDocFromServer'];
let getDocs!: FirestoreSdk['getDocs'];
let getDocsFromServer!: FirestoreSdk['getDocsFromServer'];
let setDoc!: FirestoreSdk['setDoc'];
let updateDoc!: FirestoreSdk['updateDoc'];
let deleteDoc!: FirestoreSdk['deleteDoc'];
let deleteField!: FirestoreSdk['deleteField'];
let query!: FirestoreSdk['query'];
let where!: FirestoreSdk['where'];
let limit!: FirestoreSdk['limit'];
let writeBatch!: FirestoreSdk['writeBatch'];
let runTransaction!: FirestoreSdk['runTransaction'];
let serverTimestamp!: FirestoreSdk['serverTimestamp'];
let increment!: FirestoreSdk['increment'];
let orderBy!: FirestoreSdk['orderBy'];
let startAfter!: FirestoreSdk['startAfter'];
let documentId!: FirestoreSdk['documentId'];
let db!: Sdk['db'];
let auth!: Sdk['auth'];
async function sdk() {
  const s = await firebase();
  ({ collection, doc, getDoc, getDocFromServer, getDocs, getDocsFromServer, setDoc, updateDoc, deleteDoc, deleteField, query, where, limit, writeBatch, runTransaction, serverTimestamp, increment, orderBy, startAfter, documentId } = s.fs);
  db = s.db;
  auth = s.auth;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function clampStr(val: string | undefined, max: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  return s.slice(0, max);
}

// 1. Check whether initial catalog has been seeded in Firestore
/** Asks the server to create the owner's admin record, then confirms it from the database. */
async function bootstrapOwnerAdmin(user: User): Promise<boolean> {
  try {
    const r = await fetch('/api/admin/bootstrap-owner', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + (await user.getIdToken()) },
      cache: 'no-store',
    });
    if (!r.ok) return false;
    const snap = await getDocFromServer(doc(db, 'admins', user.uid));
    return snap.exists() && snap.get('active') !== false;
  } catch {
    return false;
  }
}

export async function checkCatalogSeeded(fromServer = false): Promise<boolean> {
  await sdk();
  const path = 'appMeta/seedState';
  try {
    const snap = await (fromServer ? getDocFromServer : getDoc)(doc(db, 'appMeta', 'seedState'));
    return snap.exists() && snap.data()?.seeded === true;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

// 2. One-time Admin Catalog Seeding (Idempotent, bounded batch)
export async function seedProductionCatalog(adminUid: string): Promise<void> {
  await sdk();
  if (!import.meta.env.DEV || import.meta.env.VITE_CATALOG_PREVIEW !== 'true') {
    throw new Error('Demo catalog writes are disabled');
  }
  const path = 'appMeta/seedState';
  // The ~110 kB demo catalog is loaded only for this development-only write, never for live traffic.
  const {
    buildSeedStays, buildSeedProviders, buildSeedInvestments, buildSeedCharters, buildSeedProperties,
    buildSeedStructure, buildSeedCatalogVerticals, buildSeedCatalogOfferings, buildSeedStaffRoster,
  } = await import('../data/seedCatalog');
  try {
    const batch = writeBatch(db);

    for (const dest of SEED_DESTINATIONS) {
      batch.set(doc(db, 'destinations', dest.id), {
        ...dest,
        partners: dest.partners.map(publicPartner),
        paymentMethods: dest.paymentMethods.map(publicPaymentMethod),
        entrySchema: 2,
        updatedAt: serverTimestamp(),
      });
    }

    for (const stay of buildSeedStays(adminUid)) {
      batch.set(doc(db, 'stays', stay.id), {
        ...stay,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const prov of buildSeedProviders(adminUid)) {
      batch.set(doc(db, 'serviceProviders', prov.id), {
        ...prov,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const inv of buildSeedInvestments(adminUid)) {
      batch.set(doc(db, 'investmentProperties', inv.id), {
        ...inv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const ch of buildSeedCharters(adminUid)) {
      batch.set(doc(db, 'charters', ch.id), {
        ...ch,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const prop of buildSeedProperties(adminUid)) {
      batch.set(doc(db, 'properties', prop.id), {
        ...prop,
        // Reserved preview origin. The demo resolver maps it to the bundled asset.
        image: prop.image.replace(/^local:\/\//, 'https://catalog-preview.invalid/'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const structure = buildSeedStructure(adminUid);
    for (const unit of structure.unitTypes) {
      batch.set(doc(db, 'properties', unit.propertyId, 'unitTypes', unit.id), {
        ...Object.fromEntries(Object.entries(unit).filter(([, value]) => value !== undefined)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const phase of structure.phases) {
      batch.set(doc(db, 'properties', phase.propertyId, 'phases', phase.id), {
        ...phase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const building of structure.buildings) {
      batch.set(doc(db, 'properties', building.propertyId, 'buildings', building.id), {
        ...building,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const unit of structure.units) {
      batch.set(doc(db, 'properties', unit.propertyId, 'units', unit.id), {
        ...Object.fromEntries(Object.entries(unit).filter(([, value]) => value !== undefined)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Purge preserves taxonomy. Do not overwrite an operator's settings or
    // the immutable creation time on a subsequent demo installation.
    const verticals = buildSeedCatalogVerticals();
    const existingVerticals = await Promise.all(
      verticals.map((vertical) => getDocFromServer(doc(db, 'catalogVerticals', vertical.id)))
    );
    for (const [index, vertical] of verticals.entries()) {
      if (existingVerticals[index].exists()) continue;
      batch.set(doc(db, 'catalogVerticals', vertical.id), {
        ...vertical,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const offering of buildSeedCatalogOfferings(adminUid)) {
      batch.set(doc(db, 'catalogOfferings', offering.id), {
        ...offering,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const staff of buildSeedStaffRoster()) {
      batch.set(doc(db, 'staffRoster', staff.id), {
        ...staff,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'appMeta', 'seedState'), {
      seeded: true,
      seededAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// 3. Ensure Authenticated User Account, Private Profile, KYC Slots & Relocation Tasks Exist
export async function ensureUserAccount(
  user: User,
  activeDestinationId: string,
  activeDestinationName: string
): Promise<{
  profile: UnifiedUserProfile;
  kycDocuments: KycDocument[];
  relocationTasks: RelocationTask[];
  isAdmin: boolean;
}> {
  await sdk();
  const uid = sanitizeId(user.uid);
  const cleanDestId = sanitizeId(activeDestinationId);
  const publicRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'profile');

  try {
    const [
      publicSnap,
      privateSnap,
      adminSnap,
      kycSnap,
      tasksSnap,
      bookingsSnap,
      ticketsSnap,
      ownedInvSnap,
    ] = await Promise.all([
      getDoc(publicRef),
      getDoc(privateRef),
      getDocFromServer(doc(db, 'admins', uid)).catch(() => null),
      getDocs(query(collection(db, 'users', uid, 'kycDocuments'), where('userId', '==', uid), limit(25))),
      getDocs(query(collection(db, 'users', uid, 'relocationTasks'), where('userId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'bookings'), where('userId', '==', uid))),
      getDocs(query(collection(db, 'serviceTickets'), where('userId', '==', uid))),
      getDocs(query(collection(db, 'investmentProperties'), where('ownerId', '==', uid), limit(25))),
    ]);

    let verifiedAdmin = Boolean(user.emailVerified && adminSnap?.exists() && adminSnap.get('active') !== false);
    // The platform owner's admin record is created by the server on first sign-in.
    if (!verifiedAdmin && adminSnap && !adminSnap.exists() && isBootstrappedAdmin(user)) {
      verifiedAdmin = await bootstrapOwnerAdmin(user);
    }
    let pData: Record<string, any> | undefined = privateSnap.exists() ? (privateSnap.data() as Record<string, any>) : undefined;
    let kycDocuments = kycSnap.docs.map((d) => d.data() as KycDocument);
    const relocationTasks = tasksSnap.docs.map((d) => d.data() as RelocationTask);

    const needsProfileInit = !publicSnap.exists() || !privateSnap.exists();
    if (needsProfileInit) {
      const displayName = clampStr(
        user.displayName || user.email?.split('@')[0] || 'Member',
        120
      );
      const email = clampStr(user.email || 'user@example.com', 160);
      const defaultRole: PlatformRole = verifiedAdmin ? 'admin' : 'tourist';
      const defaultRoles: PlatformRole[] = verifiedAdmin
        ? ['tourist', 'expat', 'investor', 'owner', 'admin']
        : ['tourist', 'expat'];

      const batch = writeBatch(db);

      if (!publicSnap.exists()) {
        batch.set(publicRef, {
          uid,
          displayName,
          currentRole: defaultRole,
          kycStatus: 'unverified',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (!privateSnap.exists()) {
        const initialPrivate = {
          id: 'profile',
          userId: uid,
          name: displayName,
          email,
          phone: '',
          nationality: '',
          preferredLanguages: ['English'],
          kycStatus: 'unverified' as const,
          activeRoles: defaultRoles,
          currentRole: defaultRole,
          lifecycleStagePerRole: {
            tourist: 'New Member',
            expat: 'Initial Inquiry',
            investor: 'Scouting',
            owner: 'Unlisted',
          },
          lifetimeValue: 0,
          spend: 0,
          escrowLocked: 0,
          releasedPayouts: 0,
          segmentationTags: [verifiedAdmin ? 'Platform Admin' : 'Verified Google Account'],
        };
        batch.set(privateRef, {
          ...initialPrivate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pData = initialPrivate;
      }

      if (needsProfileInit && kycDocuments.length === 0) {
        const defaultDocs: Array<{ id: string; type: string; name: string }> = [
          { id: 'doc_passport', type: 'passport', name: 'International_Passport_Pending.pdf' },
          { id: 'doc_proof_of_funds', type: 'proof_of_funds', name: 'Proof_of_Funds_Pending.pdf' },
          { id: 'doc_contract', type: 'contract', name: 'Lease_or_Purchase_Agreement_Pending.pdf' },
        ];
        const createdKyc: KycDocument[] = [];
        for (const d of defaultDocs) {
          const item: KycDocument = {
            id: d.id,
            userId: uid,
            name: d.name,
            type: d.type as KycDocument['type'],
            status: 'missing',
            uploadedAt: '',
            fileSize: '',
          };
          batch.set(doc(db, 'users', uid, 'kycDocuments', d.id), {
            ...item,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          createdKyc.push(item);
        }
        kycDocuments = createdKyc;
      }

      if (needsProfileInit) {
        const leadId = sanitizeId(`lead_${uid}`);
        batch.set(doc(db, 'crmLeads', leadId), {
          id: leadId,
          userId: uid,
          destinationId: cleanDestId,
          name: displayName,
          email,
          nationality: 'Unspecified',
          role: 'tourist',
          lifecycleStage: 'new_tourist',
          segmentTag: 'Active Sign-Up',
          pipelineStage: 'lead',
          dealSize: 0,
          tasksCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    }

    const bookings = bookingsSnap.docs.map((d) => {
      const b = d.data() as BookingRecord;
      return {
        id: b.id,
        stayTitle: b.stayTitle,
        date: b.checkInDate,
        amount: b.totalAmount,
        status: b.status,
      };
    });
    const servicesUsed = ticketsSnap.docs.map((d) => {
      const t = d.data() as ServiceTicket;
      return {
        id: t.id,
        serviceName: t.providerName,
        category: t.category,
        date: t.dateScheduled,
        price: t.price,
        status: t.status,
      };
    });
    const propertiesOwned = ownedInvSnap.docs.map((d) => {
      const inv = d.data() as InvestmentProperty;
      return {
        id: inv.id,
        title: inv.title,
        purchasePrice: inv.purchasePrice,
        area: inv.area,
      };
    });

    const p = pData || {};
    const allowed = (role: PlatformRole) => verifiedAdmin || !['admin', 'finance', 'crm'].includes(role);
    const profile: UnifiedUserProfile = {
      id: p.id || 'profile',
      userId: p.userId || uid,
      name: p.name || '',
      email: p.email || '',
      phone: p.phone || '',
      nationality: p.nationality || '',
      preferredLanguages: p.preferredLanguages || ['English'],
      kycStatus: p.kycStatus || 'unverified',
      kycDocuments,
      activeRoles: (p.activeRoles || ['tourist']).filter(allowed),
      currentRole: p.currentRole && allowed(p.currentRole) ? p.currentRole : 'tourist',
      lifecycleStagePerRole: p.lifecycleStagePerRole || {},
      bookings,
      servicesUsed,
      propertiesOwned,
      lifetimeValue: p.lifetimeValue || 0,
      spend: p.spend || 0,
      escrowLocked: p.escrowLocked || 0,
      releasedPayouts: p.releasedPayouts || 0,
      segmentationTags: p.segmentationTags || [],
      preferences: p.preferences || undefined,
    };

    return { profile, kycDocuments, relocationTasks, isAdmin: verifiedAdmin };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

// 4. Fetch Catalogs (ABAC-compliant: public approved + owner's own + all for admin)
export async function fetchDestinations(): Promise<DestinationConfig[]> {
  await sdk();
  try {
    return (await getAllPages<DestinationConfig>('destinations')).map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'destinations');
  }
}

// Catalog pagination. Firestore returns at most `limit` documents, and a fixed limit(100) silently
// hides every listing past the hundredth. Pages are walked by document id (served by the built-in
// index, so no composite index is needed) until the last page.
const CATALOG_PAGE_SIZE = 200;

export async function getAllPages<T extends { id?: string }>(
  col: string,
  ...constraints: QueryConstraint[]
): Promise<Array<{ id: string; data: T }>> {
  await sdk();
  const out: Array<{ id: string; data: T }> = [];
  let cursor: QueryDocumentSnapshot | undefined;
  while (true) {
    const snap = await getDocs(
      query(
        collection(db, col),
        ...constraints,
        orderBy(documentId()),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(CATALOG_PAGE_SIZE)
      )
    );
    if (snap.metadata.fromCache) throw new Error('Catalog unavailable offline');
    snap.docs.forEach((d) => out.push({ id: d.id, data: d.data() as T }));
    if (snap.docs.length < CATALOG_PAGE_SIZE) return out;
    cursor = snap.docs[snap.docs.length - 1];
  }
}

/** Admin: everything. Others: approved listings plus their own (any status). */
async function fetchListed<T extends { id?: string }>(col: string, uid?: string, isAdmin = false): Promise<T[]> {
  await sdk();
  const preview = import.meta.env?.DEV && import.meta.env?.VITE_CATALOG_PREVIEW === 'true';
  const merged = new Map<string, T>();
  const add = ({id, data}: {id: string; data: T}) => {
    if (!preview && (isDemoDocument(col, id) || (data.id && isDemoDocument(col, data.id)))) return;
    merged.set(id, data);
  };
  if (isAdmin) {
    (await getAllPages<T>(col)).forEach(add);
  } else {
    const pages = await Promise.all([
      getAllPages<T>(col, where('approvalStatus', '==', 'approved')),
      uid ? getAllPages<T>(col, where('ownerId', '==', uid)) : Promise.resolve([]),
    ]);
    pages.forEach((rows) => rows.forEach(add));
  }
  return Array.from(merged.values());
}

export async function fetchStays(
  uid?: string,
  isAdmin = false
): Promise<StayListing[]> {
  await sdk();
  try {
    return await fetchListed<StayListing>('stays', uid, isAdmin);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'stays');
  }
}

export async function fetchServiceProviders(
  uid?: string,
  isAdmin = false
): Promise<ServiceProvider[]> {
  await sdk();
  try {
    return await fetchListed<ServiceProvider>('serviceProviders', uid, isAdmin);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'serviceProviders');
  }
}

export async function fetchInvestmentProperties(
  uid?: string,
  isAdmin = false
): Promise<InvestmentProperty[]> {
  await sdk();
  try {
    return await fetchListed<InvestmentProperty>('investmentProperties', uid, isAdmin);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'investmentProperties');
  }
}

export async function fetchCharters(
  uid?: string,
  isAdmin = false
): Promise<CharterListing[]> {
  await sdk();
  try {
    return await fetchListed<CharterListing>('charters', uid, isAdmin);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'charters');
  }
}

/** Lists an operator needs only inside one section, so signing in does not read them whole. */
export type DeskRecords = 'investmentInquiries' | 'workOrders' | 'crmLeads';
export async function fetchDeskRecords(kind: DeskRecords): Promise<unknown[]> {
  await sdk();
  try {
    return (await getAllPages(kind)).map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, kind);
  }
}

// 5. Fetch Scoped Operational Records. An administrator's section lists come from fetchDeskRecords.
export async function fetchOperationalRecords(uid: string, isAdmin: boolean, liveQueues = false) {
  await sdk();
  try {
    const [
      bookingsUser,
      bookingsOwner,
      ticketsUser,
      ticketsOwner,
      inquiriesUser,
      inquiriesOwner,
      invoicesUser,
      invoicesPayee,
      workOrdersSnap,
      leadsSnap,
    ] = await Promise.all([
      liveQueues ? null : isAdmin
        ? getDocs(query(collection(db, 'bookings')))
        : getDocs(query(collection(db, 'bookings'), where('userId', '==', uid))),
      liveQueues ? null : isAdmin
        ? Promise.resolve(null)
        : getDocs(query(collection(db, 'bookings'), where('stayOwnerId', '==', uid))),
      liveQueues ? null : isAdmin
        ? getDocs(query(collection(db, 'serviceTickets')))
        : getDocs(query(collection(db, 'serviceTickets'), where('userId', '==', uid))),
      liveQueues ? null : isAdmin
        ? Promise.resolve(null)
        : getDocs(
            query(collection(db, 'serviceTickets'), where('providerOwnerId', '==', uid))
          ),
      getDocs(query(collection(db, 'investmentInquiries'), where('userId', '==', uid))),
      isAdmin
        ? Promise.resolve(null)
        : getDocs(
            query(
              collection(db, 'investmentInquiries'),
              where('propertyOwnerId', '==', uid),
              limit(50)
            )
          ),
      liveQueues ? null : isAdmin
        ? getDocs(query(collection(db, 'invoices')))
        : getDocs(query(collection(db, 'invoices'), where('userId', '==', uid))),
      liveQueues ? null : isAdmin
        ? Promise.resolve(null)
        : getDocs(query(collection(db, 'invoices'), where('payeeId', '==', uid))),
      isAdmin
        ? null
        : getDocs(query(collection(db, 'workOrders'), where('ownerId', '==', uid))),
      isAdmin
        ? null
        : getDocs(query(collection(db, 'crmLeads'), where('userId', '==', uid))),
    ]);

    const mergeMap = <T extends { id: string }>(
      a: { docs: Array<{ data: () => unknown }> } | null,
      b: { docs: Array<{ data: () => unknown }> } | null
    ): T[] => {
      const m = new Map<string, T>();
      a?.docs.forEach((d) => {
        const val = d.data() as T;
        m.set(val.id, val);
      });
      b?.docs.forEach((d) => {
        const val = d.data() as T;
        m.set(val.id, val);
      });
      return Array.from(m.values());
    };

    return {
      bookings: mergeMap<BookingRecord>(bookingsUser, bookingsOwner),
      serviceTickets: mergeMap<ServiceTicket>(ticketsUser, ticketsOwner),
      investmentInquiries: mergeMap<InvestmentInquiry>(inquiriesUser, inquiriesOwner),
      invoices: mergeMap<Invoice>(invoicesUser, invoicesPayee),
      workOrders: workOrdersSnap?.docs.map((d) => d.data() as WorkOrder) ?? [],
      crmLeads: leadsSnap?.docs.map((d) => d.data() as CrmLead) ?? [],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'operationalRecords');
  }
}

// Read only the buyer's own records. A scoped query can return an empty result
// when a previous write did not commit, without relaxing rules for document reads.
async function savedBookingCheckout(uid: string, bookingId: string, invoiceId: string) {
  const owned = (path: string, id: string) => getDocsFromServer(query(
    collection(db, path), where('userId', '==', uid), where(documentId(), '==', id),
  ));
  const booking = (await owned('bookings', bookingId)).docs[0]?.data() as BookingRecord | undefined;
  if (!booking) return;
  const invoice = (await owned('invoices', invoiceId)).docs[0]?.data() as Invoice | undefined;
  if (!invoice || invoice.referenceId !== bookingId || invoice.paymentReference !== booking.paymentReference) {
    throw new Error('Booking saved. Check your account for the associated invoice.');
  }
  return { booking, invoice };
}

async function acknowledgeBooking({ id, status, paymentReference, receiptNumber }: BookingCheckoutReceipt): Promise<BookingCheckoutReceipt> {
  if (status === 'unpaid') await settleWithLedger(paymentReference);
  return { id, status, paymentReference, receiptNumber };
}

async function bookingCheckoutIds(uid: string, prefix: string, key: string, bundleKey?: string) {
  const toIds = (id: string) => ({
    bookingId: sanitizeId(`${prefix}_${id}`),
    invoiceId: sanitizeId(`inv_${id}`),
  });
  if (bundleKey !== undefined) return { ...toIds(bundleKey), existing: undefined };
  const attempt = operation(key);
  const ids = toIds(attempt.id);
  const saved = attempt.reused ? await savedBookingCheckout(uid, ids.bookingId, ids.invoiceId) : undefined;
  if (saved?.booking.status === 'cancelled') {
    return { ...toIds(operation(key, true).id), existing: undefined };
  }
  return { ...ids, existing: saved?.invoice };
}

async function recoverBookingWrite(uid: string, bookingId: string, invoiceId: string) {
  const saved = await savedBookingCheckout(uid, bookingId, invoiceId).catch(() => undefined);
  if (saved && saved.booking.status !== 'cancelled') return acknowledgeBooking(saved.invoice);
}

// 6. Real Stay Booking & Escrow Flow
export async function createStayBooking(params: {
  bundleLine?: import('../domain/bundle').BundleLine;
  stay: StayListing;
  durationMonths: number;
  durationUnit?: 'days' | 'months';
  checkInDate: string;
  notes?: string;
  profile: UnifiedUserProfile;
  userId: string;
  totalAmountOverride?: number;
  paymentMethod?: PaymentMethodId;
  paymentReference?: string;
  receiptNumber?: string;
  promoCode?: string;
  discountAmount?: number;
}): Promise<BookingCheckoutReceipt | void> {
  await sdk();
  const {
    stay,
    durationMonths,
    durationUnit = 'months',
    checkInDate,
    notes,
    profile,
    userId,
    totalAmountOverride,
    paymentMethod = 'card',
    paymentReference,
    receiptNumber,
    promoCode,
    discountAmount = 0,
  } = params;
  const uid = sanitizeId(userId);
  const key = `stay:${uid}:${stay.id}:${checkInDate}:${durationMonths}${durationUnit === 'days' ? ':days' : ''}`;
  const { bookingId, invoiceId, existing } = await bookingCheckoutIds(uid, 'bk', key, params.bundleLine?.key);
  if (existing) return acknowledgeBooking(existing);
  const rate = durationUnit === 'days' ? stay.pricePerNight : stay.pricePerMonth;
  const grossAmount =
    typeof totalAmountOverride === 'number' && totalAmountOverride > 0
      ? Math.round(totalAmountOverride)
      : durationUnit === 'days' ? Math.round(rate * durationMonths) : rate * durationMonths;
  const safeDiscount = Math.min(Math.max(0, Math.round(discountAmount)), Math.max(0, grossAmount - 1));
  const totalAmount = Math.max(1, grossAmount - safeDiscount);
  const resolved = resolveCommission({ grossAmount: totalAmount, verticalKey: rentalVertical(durationUnit, durationMonths) });
  const commission = resolved.platformCommissionAmount;
  const providerPayout = resolved.providerPayoutAmount;
  const today = new Date().toISOString().split('T')[0];
  const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
  // The browser only creates reservations. Server settlement is the sole escrow writer.
  const invoiceStatus: Invoice['status'] = 'unpaid';

  try {
    const batch = params.bundleLine?.batch ?? writeBatch(db);

    batch.set(doc(db, 'bookings', bookingId), { ...attribution(),
      id: bookingId,
      userId: uid,
      stayId: stay.id,
      stayTitle: clampStr(stay.title, 160),
      stayOwnerId: stay.ownerId,
      destinationId: stay.destinationId,
      clientName: clampStr(profile.name, 120, 'Member'),
      clientEmail: clampStr(profile.email, 160, 'member@example.com'),
      durationMonths,
      durationUnit,
      monthlyRate: rate,
      totalAmount,
      status: 'pending',
      checkInDate: clampStr(checkInDate || today, 32),
      notes: clampStr(notes, 1000),
      appliedCommissionPct: resolved.ratePct,
      commissionSource: resolved.source,
      verticalKey: resolved.verticalKey,
      platformCommission: commission,
      providerPayout,
      currencyCode: 'USD',
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      ...(safeDiscount > 0 ? { promoDiscountAmount: safeDiscount } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'invoices', invoiceId), {
      id: invoiceId,
      userId: uid,
      payeeId: stay.ownerId,
      clientName: clampStr(profile.name, 120, 'Member'),
      destinationId: stay.destinationId,
      amount: totalAmount,
      platformCommission: commission,
      providerPayout,
      appliedCommissionPct: resolved.ratePct,
      commissionSource: resolved.source,
      verticalKey: resolved.verticalKey,
      status: invoiceStatus,
      billingType: 'rental',
      referenceId: bookingId,
      dateCreated: today,
      dueDate,
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      ...(safeDiscount > 0 ? { discountAmount: safeDiscount } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid, 'private', 'profile'), {
      spend: increment(0),
      lifetimeValue: increment(0),
      escrowLocked: increment(0),
      lifecycleStagePerRole: {
        ...profile.lifecycleStagePerRole,
        ...(durationUnit === 'months' ? { expat: 'Active Long-Stay Lessee' } : {}),
      },
      updatedAt: serverTimestamp(),
    });

    const leaseTaskId = sanitizeId(durationUnit === 'days' ? `rel_tm30_${bookingId}` : `rel_lease_${stay.destinationId}`);
    batch.set(doc(db, 'users', uid, 'relocationTasks', leaseTaskId), {
      id: leaseTaskId,
      userId: uid,
      destinationId: stay.destinationId,
      title: clampStr(`${durationUnit === 'days' ? 'TM30' : 'TM30 & Registered Lease'}: ${stay.title}`, 200),
      category: 'housing',
      // Filing TM30 / registered lease happens after staff confirmation, not at booking creation.
      status: 'pending',
      dueDate: today,
      details: `Booking ${bookingId} (${invoiceStatus}, ${durationMonths} ${durationUnit}). Fill after staff confirms the booking.`,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const leadId = sanitizeId(`lead_${uid}`);
    batch.update(doc(db, 'crmLeads', leadId), {
      ...(durationUnit === 'months' ? { role: 'expat', lifecycleStage: 'engaged_long_stayer' } : {}),
      dealSize: increment(totalAmount),
      updatedAt: serverTimestamp(),
    });

    await stageInventoryLocks({
      reserved:params.bundleLine?.locks,
      batch,
      base: inventoryResourceId(stay.id),
      nights: nightsFor(checkInDate || today, durationMonths, durationUnit),
      bookingId,
      userId: uid,
    });
    if (params.bundleLine) return params.bundleLine.stage(totalAmount);
    await batch.commit();
  } catch (err) {
    if (!params.bundleLine) {
      const saved = await recoverBookingWrite(uid, bookingId, invoiceId);
      if (saved) return saved;
    }
    handleFirestoreError(err, OperationType.WRITE, `bookings/${bookingId}`);
  }
  return acknowledgeBooking({ id: invoiceId, status: invoiceStatus, paymentReference, receiptNumber });
}

// 6b. High-Ticket Yacht & Automotive Charter Booking (Atomic Escrow)
// Snapshot only on the private operational record, never on invoices or public inventory locks.
function deliveryFields(point?: DeliveryPoint) {
  if (point === undefined) return {};
  if (!isDeliveryPoint(point)) throw new Error('Invalid delivery coordinates');
  return { deliveryPoint: { lat: point.lat, lng: point.lng } };
}

export async function createCharterBooking(params: {
  bundleLine?: import('../domain/bundle').BundleLine;
  charter: CharterListing;
    yachtRoute?: {name:string;quotedThb:number};
    guestsCount?: number;
  durationDays: number;
  startDate: string;
  notes?: string;
  deliveryPoint?: DeliveryPoint;
  relatedBookingId?: string;
  profile: UnifiedUserProfile;
  userId: string;
  paymentMethod?: PaymentMethodId;
  paymentReference?: string;
  receiptNumber?: string;
  promoCode?: string;
  discountAmount?: number;
}): Promise<BookingCheckoutReceipt | void> {
  await sdk();
  const {
    charter,
    durationDays,
    startDate,
    notes,
    relatedBookingId,
    profile,
    userId,
    paymentMethod = 'card',
    paymentReference,
    receiptNumber,
    promoCode,
    discountAmount = 0,
  } = params;
  const delivery = deliveryFields(params.deliveryPoint);
  const uid = sanitizeId(userId);
  const key = `charter:${uid}:${charter.id}:${startDate}:${durationDays}:${params.guestsCount ?? 1}`;
  const { bookingId, invoiceId, existing } = await bookingCheckoutIds(uid, 'chbk', key, params.bundleLine?.key);
  if (existing) return acknowledgeBooking(existing);
  const days = Math.max(1, Math.min(60, Math.round(durationDays)));
  const grossAmount = params.yachtRoute ? routeUsd(params.yachtRoute) :
    days >= 7 ? Math.round((charter.pricePerWeek/7)*days) : Math.round(charter.pricePerDay*days);
  if(params.yachtRoute&&(!grossAmount||charter.category!=='yacht'||days!==durationDays))throw Error('Invalid route')
  const safeDiscount = Math.min(Math.max(0, Math.round(discountAmount)), Math.max(0, grossAmount - 1));
  const totalAmount = Math.max(1, grossAmount - safeDiscount);
  const resolved = resolveCommission({ grossAmount: totalAmount, verticalKey: 'experience_charter' });
  const commission = resolved.platformCommissionAmount;
  const providerPayout = resolved.providerPayoutAmount;
  const today = new Date().toISOString().split('T')[0];
  // The browser only creates reservations. Server settlement is the sole escrow writer.
  const invoiceStatus: Invoice['status'] = 'unpaid';

  try {
    const batch = params.bundleLine?.batch ?? writeBatch(db);

    batch.set(doc(db, 'bookings', bookingId), { ...attribution(),
      id: bookingId,
      userId: uid,
      stayId: charter.id,
      ...(params.yachtRoute?{yachtRoute:params.yachtRoute}:{}),
      ...(params.guestsCount!==undefined?{guestsCount:charterGuests(params.guestsCount,charter.capacity)}:{}),
      stayTitle: clampStr(charter.title, 160),
      stayOwnerId: charter.ownerId,
      destinationId: charter.destinationId,
      clientName: clampStr(profile.name, 120, 'Member'),
      clientEmail: clampStr(profile.email, 160, 'member@example.com'),
      durationMonths: days,
      durationUnit: 'days',
      monthlyRate: charter.pricePerDay,
      totalAmount,
      status: 'pending',
      checkInDate: clampStr(startDate || today, 32),
      ...delivery,
      notes: clampStr(notes, 1000),
      appliedCommissionPct: resolved.ratePct,
      commissionSource: resolved.source,
      verticalKey: resolved.verticalKey,
      platformCommission: commission,
      providerPayout,
      currencyCode: 'USD',
      ...(relatedBookingId ? { relatedBookingId: sanitizeId(relatedBookingId) } : {}),
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      ...(safeDiscount > 0 ? { promoDiscountAmount: safeDiscount } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'invoices', invoiceId), {
      id: invoiceId,
      userId: uid,
      payeeId: charter.ownerId,
      clientName: clampStr(profile.name, 120, 'Member'),
      destinationId: charter.destinationId,
      amount: totalAmount,
      platformCommission: commission,
      providerPayout,
      appliedCommissionPct: resolved.ratePct,
      commissionSource: resolved.source,
      verticalKey: resolved.verticalKey,
      status: invoiceStatus,
      billingType: 'rental',
      referenceId: bookingId,
      dateCreated: today,
      dueDate: clampStr(startDate || today, 32),
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      ...(safeDiscount > 0 ? { discountAmount: safeDiscount } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid, 'private', 'profile'), {
      spend: increment(0),
      lifetimeValue: increment(0),
      escrowLocked: increment(0),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'crmLeads', sanitizeId(`lead_${uid}`)), {
      dealSize: increment(totalAmount),
      updatedAt: serverTimestamp(),
    });

    await stageInventoryLocks({
      reserved:params.bundleLine?.locks,
      batch,
      base: inventoryResourceId(charter.id),
      nights: nightsFor(startDate, days, 'days'),
      bookingId,
      userId: uid,
    });
    if (params.bundleLine) return params.bundleLine.stage(totalAmount);
    await batch.commit();
  } catch (err) {
    if (!params.bundleLine) {
      const saved = await recoverBookingWrite(uid, bookingId, invoiceId);
      if (saved) return saved;
    }
    handleFirestoreError(err, OperationType.WRITE, `bookings/${bookingId}`);
  }
  return acknowledgeBooking({ id: invoiceId, status: invoiceStatus, paymentReference, receiptNumber });
}

// 7. Real Service Order & Escrow Release
export { offlinePayment };

// One immutable ticket/invoice pair per service line and checkout session.
// A retry targets the same documents. Firestore rejects replacement of createdAt.
async function serviceLineKey(uid: string, kind: string, listing: string, owner: string,
  method: PaymentMethodId, reference?: string): Promise<string> {
  await sdk();
  if (!owner?.trim() || !listing?.trim()) throw new Error('Missing service provider');
  if (!reference && !offlinePayment(method) && !(await loadLedgerMode())) return crypto.randomUUID();
  if (!reference || !/^chk_[a-zA-Z0-9_]{6,60}$/.test(reference)) throw new Error('Missing verified checkout session');
  return fingerprint([uid, reference, kind, listing]);
}

export async function createServiceOrder(params: {
  bundleLine?: import('../domain/bundle').BundleLine;
  provider: ServiceProvider;
  dateScheduled: string;
  notes?: string;
  deliveryPoint?: DeliveryPoint;
  relatedBookingId?: string;
  profile: UnifiedUserProfile;
  userId: string;
  commissionsRegistry?: CanonicalCommissionsRegistry;
  partnerAccount?: PartnerAccount | null;
  paymentMethod?: PaymentMethodId;
  paymentReference?: string;
  receiptNumber?: string;
  promoCode?: string;
  discountAmount?: number;
}): Promise<void> {
  await sdk();
  const {
    provider,
    dateScheduled,
    notes,
    relatedBookingId,
    profile,
    userId,
    commissionsRegistry,
    partnerAccount,
    paymentMethod = 'card',
    paymentReference,
    receiptNumber,
    promoCode,
    discountAmount = 0,
  } = params;
  const delivery = deliveryFields(params.deliveryPoint);
  const uid = sanitizeId(userId);
  await checkSupplierAvailability(provider.id, dateScheduled || new Date().toISOString().slice(0, 10));
  const key = params.bundleLine?.key ?? await serviceLineKey(uid, 'provider', provider.id, provider.ownerId, paymentMethod, paymentReference);
  const ticketId = `tix_${key}`;
  const invoiceId = `inv_${key}`;
  // Match the whole-USD checkout quote and the server's price verification.
  const grossAmount = Math.round(provider.priceAmount);
  if (!Number.isFinite(provider.priceAmount) || provider.priceAmount < 1) throw new Error('Invalid service price');
  const safeDiscount = Math.min(Math.max(0, Math.round(discountAmount)), Math.max(0, grossAmount - 1));
  const amount = Math.max(1, grossAmount - safeDiscount);
  const resolved = resolveCommission({
    grossAmount: amount,
    verticalKey: 'local_service',
    listingOverridePct: provider.commissionOverridePct,
    partnerAccount,
    commissionsRegistry,
  });
  const commission = resolved.platformCommissionAmount;
  const providerPayout = resolved.providerPayoutAmount;
  const today = new Date().toISOString().split('T')[0];
  // The browser only creates reservations. Server settlement is the sole escrow writer.
  const invoiceStatus: Invoice['status'] = 'unpaid';

  try {
    const batch = params.bundleLine?.batch ?? writeBatch(db);

    batch.set(doc(db, 'serviceTickets', ticketId), { ...attribution(),
      id: ticketId,
      userId: uid,
      providerId: provider.id,
      quantity: 1,
      providerOwnerId: provider.ownerId,
      providerName: clampStr(provider.name, 160),
      destinationId: provider.destinationId,
      category: clampStr(provider.category, 40),
      clientName: clampStr(profile.name, 120, 'Member'),
      status: 'pending',
      dateScheduled: clampStr(dateScheduled || today, 32),
      price: amount,
      ...delivery,
      notes: clampStr(notes, 1000),
      ...(relatedBookingId ? { relatedBookingId: sanitizeId(relatedBookingId) } : {}),
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      ...(safeDiscount > 0 ? { discountAmount: safeDiscount } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'invoices', invoiceId), {
      id: invoiceId,
      userId: uid,
      payeeId: provider.ownerId,
      clientName: clampStr(profile.name, 120, 'Member'),
      destinationId: provider.destinationId,
      amount,
      platformCommission: commission,
      providerPayout,
      appliedCommissionPct: resolved.ratePct,
      commissionSource: resolved.source,
      verticalKey: resolved.verticalKey,
      ...(provider.partnerId ? { partnerId: sanitizeId(provider.partnerId) } : {}),
      status: invoiceStatus,
      billingType: 'service',
      referenceId: ticketId,
      dateCreated: today,
      dueDate: clampStr(dateScheduled || today, 32),
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      ...(safeDiscount > 0 ? { discountAmount: safeDiscount } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });


    if (params.bundleLine) return params.bundleLine.stage(amount);
    await batch.commit();
    await settleWithLedger(paymentReference);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `serviceTickets/${ticketId}`);
  }
}

export async function completeServiceOrderAndReleaseEscrow(params: {
  ticket: ServiceTicket;
  invoice?: Invoice;
  actingUid: string;
  isAdmin?: boolean;
}): Promise<void> {
  await sdk();
  const { ticket, invoice, actingUid, isAdmin = false } = params;
  if (invoice?.paymentReference?.startsWith('chk_') || offlinePayment(invoice?.paymentMethod) || await loadLedgerMode()) {
    if (!invoice || invoice.referenceId !== ticket.id || ticket.status !== 'completed') {
      throw new Error('The supplier must complete the service before release');
    }
    return issueInvoiceRefundOrRelease({ invoice, actingUid, isAdmin, nextStatus: 'paid' });
  }
  const paidAtText = new Date().toISOString().split('T')[0];
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'serviceTickets', ticket.id), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });

    if (invoice && invoice.status === 'escrow' && (isAdmin || invoice.userId === actingUid)) {
      batch.update(doc(db, 'invoices', invoice.id), {
        status: 'paid',
        paidAtText,
        updatedAt: serverTimestamp(),
      });

      if (isAdmin || ticket.userId === actingUid) {
        batch.update(doc(db, 'users', ticket.userId, 'private', 'profile'), {
          escrowLocked: increment(-ticket.price),
          releasedPayouts: increment(invoice.providerPayout),
          spend: increment(ticket.price),
          lifetimeValue: increment(ticket.price),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `serviceTickets/${ticket.id}`);
  }
}

export async function releaseBookingEscrow(
  booking: BookingRecord,
  invoice?: Invoice,
  actingUid?: string,
  isAdmin = false
): Promise<void> {
  await sdk();
  if (invoice?.paymentReference?.startsWith('chk_') || offlinePayment(invoice?.paymentMethod) || await loadLedgerMode()) {
    if (!invoice || invoice.referenceId !== booking.id || !actingUid) throw new Error('Missing booking invoice');
    return issueInvoiceRefundOrRelease({ invoice, actingUid, isAdmin, nextStatus: 'paid' });
  }
  const paidAtText = new Date().toISOString().split('T')[0];
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    if (
      invoice &&
      invoice.status === 'escrow' &&
      (isAdmin || invoice.userId === actingUid || invoice.payeeId === actingUid)
    ) {
      batch.update(doc(db, 'invoices', invoice.id), {
        status: 'paid',
        paidAtText,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function settleUnpaidInvoice(params: {
  invoice: Invoice;
  paymentMethod: PaymentMethodId;
  paymentReference: string;
  receiptNumber: string;
  actingUid: string;
}): Promise<void> {
  await sdk();
  const { invoice, paymentMethod, paymentReference, receiptNumber, actingUid } = params;
  if (invoice.status !== 'unpaid' || invoice.cancelledAt) throw new Error('Invoice is not payable');
  if (offlinePayment(invoice.paymentMethod) || offlinePayment(paymentMethod) || invoice.paymentReference?.startsWith('chk_') || await loadLedgerMode()) {
    // The original reservation session carries the server-held quote for this invoice.
    const sessionId = invoice.paymentReference;
    if (!sessionId?.startsWith('chk_')) throw new Error('Missing original checkout session');
    const result = await settleWithLedger(sessionId);
    if (result.state === 'awaiting_payment' && !offlinePayment(invoice.paymentMethod)) return payWithStripe(sessionId);
    if (result.state !== 'escrow') throw new Error('Payment is not confirmed. Check your invoice.');
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invoices', invoice.id), {
      status: 'escrow',
      paymentMethod,
      paymentReference: clampStr(paymentReference, 128),
      receiptNumber: clampStr(receiptNumber, 64),
      updatedAt: serverTimestamp(),
    });
    if (invoice.userId === actingUid) {
      batch.update(doc(db, 'users', invoice.userId, 'private', 'profile'), {
        escrowLocked: increment(invoice.amount),
        spend: increment(invoice.billingType === 'rental' ? invoice.amount : 0),
        lifetimeValue: increment(invoice.billingType === 'rental' ? invoice.amount : 0),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoice.id}`);
  }
}

export async function cancelBookingAndProcessRefund(params: {
  booking: BookingRecord;
  invoice?: Invoice;
  reason?: string;
  actingUid: string;
  isAdmin?: boolean;
  refundReference?: string;
}): Promise<void> {
  await sdk();
  const { booking, invoice, reason, actingUid, isAdmin = false } = params;
  if (invoice?.paymentReference?.startsWith('chk_') || offlinePayment(invoice?.paymentMethod) || await loadLedgerMode()) {
    if (!invoice || invoice.referenceId !== booking.id) throw new Error('Missing booking invoice');
    return issueInvoiceRefundOrRelease({ invoice, actingUid, isAdmin, nextStatus: 'refunded', refundReference: params.refundReference });
  }
  const refundedAtText = new Date().toISOString().split('T')[0];
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      status: 'cancelled',
      cancellationReason: clampStr(reason || 'Cancelled by member', 300),
      updatedAt: serverTimestamp(),
    });

    if (
      invoice &&
      (invoice.status === 'unpaid' || invoice.status === 'escrow') &&
      (isAdmin || invoice.userId === actingUid || invoice.payeeId === actingUid) &&
      // Under the server ledger a client cannot refund escrow to itself; ops refunds it.
      (!ledgerEnforced() || isAdmin || invoice.status === 'unpaid' || invoice.payeeId === actingUid)
    ) {
      const wasEscrowed = invoice.status === 'escrow';
      batch.update(doc(db, 'invoices', invoice.id), {
        status: 'refunded',
        refundedAtText,
        updatedAt: serverTimestamp(),
      });

      if (wasEscrowed && (isAdmin || booking.userId === actingUid)) {
        batch.update(doc(db, 'users', booking.userId, 'private', 'profile'), {
          escrowLocked: increment(-invoice.amount),
          spend: increment(-invoice.amount),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    await releaseInventoryLocks(booking.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function issueInvoiceRefundOrRelease(params: {
  invoice: Invoice;
  nextStatus: 'paid' | 'refunded';
  actingUid: string;
  isAdmin?: boolean;
  refundReference?: string;
}): Promise<void> {
  await sdk();
  const { invoice, nextStatus, actingUid, isAdmin = false } = params;
  const dateText = new Date().toISOString().split('T')[0];
  if (!isAdmin && invoice.userId !== actingUid && invoice.payeeId !== actingUid) throw new Error('Invoice access denied');
  if (invoice.paymentReference?.startsWith('chk_') || offlinePayment(invoice.paymentMethod) || await loadLedgerMode()) {
    if (!isAdmin && invoice.userId !== actingUid) throw new Error('Only the payer or administrator may proceed');
    if (invoice.status === 'unpaid' && nextStatus === 'refunded') return settleEscrowOnServer(invoice.id, 'cancel-unpaid');
    if (invoice.status !== 'escrow') throw new Error('Payment is not in escrow');
    if (nextStatus === 'refunded' && offlinePayment(invoice.paymentMethod) && (!isAdmin || !params.refundReference)) {
      throw new Error('A verified refund reference from an administrator is required');
    }
    return settleEscrowOnServer(invoice.id, nextStatus === 'paid' ? 'release' : 'refund', params.refundReference);
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invoices', invoice.id), {
      status: nextStatus,
      ...(nextStatus === 'paid' ? { paidAtText: dateText } : { refundedAtText: dateText }),
      updatedAt: serverTimestamp(),
    });
    if (isAdmin || invoice.userId === actingUid) {
      if (invoice.status === 'escrow') {
        batch.update(doc(db, 'users', invoice.userId, 'private', 'profile'), {
          escrowLocked: increment(-invoice.amount),
          ...(nextStatus === 'paid'
            ? { releasedPayouts: increment(invoice.providerPayout) }
            : { spend: increment(-invoice.amount) }),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoice.id}`);
  }
}

// 8. Real Investment Inquiry & Reservation Flow
export async function createInvestmentInquiry(params: {
  property: InvestmentProperty;
  customBudget: number;
  occupancyProjection: number;
  adrProjection: number;
  projectedNetYield?: number;
  notes?: string;
  profile: UnifiedUserProfile;
  userId: string;
}): Promise<void> {
  await sdk();
  const {
    property,
    customBudget,
    occupancyProjection,
    adrProjection,
    projectedNetYield,
    notes,
    profile,
    userId,
  } = params;
  const uid = sanitizeId(userId);
  const inquiryId = sanitizeId(`inq_${Date.now()}`);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'investmentInquiries', inquiryId), { ...attribution(),
      id: inquiryId,
      userId: uid,
      propertyId: property.id,
      propertyTitle: clampStr(property.title, 160),
      propertyOwnerId: property.ownerId,
      destinationId: property.destinationId,
      clientName: clampStr(profile.name, 120, 'Investor'),
      clientEmail: clampStr(profile.email, 160, 'investor@example.com'),
      customBudget,
      occupancyProjection,
      adrProjection,
      ...(projectedNetYield != null ? {projectedNetYield} : {}),
      status: 'new',
      notes: clampStr(notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'crmLeads', sanitizeId(`lead_${uid}`)), {
      role: 'investor',
      lifecycleStage: 'prospect_investor',
      dealSize: increment(customBudget),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    track('enquiry_submit', { kind: 'investment' });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `investmentInquiries/${inquiryId}`);
  }
}

export async function updateInvestmentInquiryStatus(
  inquiryId: string,
  status: InvestmentInquiry['status'],
  propertyId?: string
): Promise<void> {
  await sdk();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'investmentInquiries', inquiryId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (propertyId && status === 'reserved') {
      batch.update(doc(db, 'investmentProperties', propertyId), {
        status: 'reserved',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `investmentInquiries/${inquiryId}`);
  }
}

// 9. Real Marketplace Publishing (Stays, Service Providers, Investment Assets)
export async function createStayListing(
  input: Omit<StayListing, 'id' | 'ownerId' | 'approvalStatus' | 'rating' | 'image'>,
  userId: string,
  isAdmin: boolean
): Promise<string> {
  await sdk();
  const pricePerNight = input.pricePerNight ?? 0;
  const pricePerMonth = input.pricePerMonth ?? 1000;
  if (!Number.isFinite(pricePerNight) || pricePerNight < 0 || pricePerNight > 100000 ||
      !Number.isFinite(pricePerMonth) || pricePerMonth <= 0 || pricePerMonth > 1000000) {
    throw Error('invalid-price');
  }
  const stayId = `stay_${doc(collection(db, 'stays')).id}`;
  const uid = sanitizeId(userId);
  try {
    await setDoc(doc(db, 'stays', stayId), {
      id: stayId,
      destinationId: sanitizeId(input.destinationId),
      title: clampStr(input.title, 160),
      type: input.type,
      area: clampStr(input.area, 80),
      pricePerNight,
      pricePerMonth,
      rating: 0,
      image: `local://${stayId}`,
      amenities: (input.amenities || []).slice(0, 20).map((a) => clampStr(a, 60)),
      occupancyRate: Math.min(100, Math.max(0, Number(input.occupancyRate ?? 0))),
      adr: Math.max(0, Number(input.adr ?? 0)),
      description: clampStr(input.description, 2000),
      ownerId: uid,
      approvalStatus: isAdmin ? 'approved' : 'pending',
      otaSync: input.otaSync || { airbnb: true, booking: false, expedia: false },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return stayId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `stays/${stayId}`);
  }
}

export async function updateStayOtaSync(
  stayId: string,
  otaSync: { airbnb: boolean; booking: boolean; expedia: boolean }
): Promise<void> {
  await sdk();
  try {
    await updateDoc(doc(db, 'stays', stayId), {
      otaSync,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `stays/${stayId}`);
  }
}

function listingImage(value?: string) {
  if (!value) return '';
  if (value.length > 500 || new URL(value).protocol !== 'https:') throw Error('invalid-listing-image');
  return value;
}

export async function createServiceProviderListing(
  input: Omit<ServiceProvider, 'id' | 'ownerId' | 'approvalStatus' | 'verifiedBadge' | 'rating'>,
  userId: string,
  isAdmin: boolean,
  reviewOnly = false
): Promise<string> {
  await sdk();
  const providerId = `prov_${doc(collection(db, 'serviceProviders')).id}`;
  const uid = sanitizeId(userId);
  const priceAmount = Number(input.priceAmount);
  if (!(priceAmount > 0 && priceAmount <= 100000)) throw Error('invalid-price');
  try {
    await runTransaction(db,async tx=>{
      const registry=await tx.get(doc(db,'platformRegistries','taxonomies'));
      if(!serviceCategoriesFromPayload(registry.data()?.payload).categories.some(row=>row.id===input.category))throw Error('inactive-service-category');
      tx.set(doc(db, 'serviceProviders', providerId), {
      ...(input.area?.trim() ? {area: clampStr(input.area,80)} : {}),
      ...(input.image ? {image: listingImage(input.image)} : {}),
      ...(input.offerType ? {offerType:input.offerType} : {}),
      id: providerId,
      destinationId: sanitizeId(input.destinationId),
      name: clampStr(input.name, 160),
      category: input.category,
      rating: 0,
      priceRate: clampStr(input.priceRate || `$${priceAmount} / Session`, 64),
      priceAmount,
      verifiedBadge: isAdmin && !reviewOnly,
      description: clampStr(input.description, 1500),
      ownerId: uid,
      approvalStatus: isAdmin && !reviewOnly ? 'approved' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      });
    });
    return providerId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `serviceProviders/${providerId}`);
  }
}

export async function createInvestmentPropertyListing(
  input: Omit<InvestmentProperty, 'id' | 'ownerId' | 'approvalStatus' | 'image' | 'status'>,
  userId: string,
  isAdmin: boolean
): Promise<string> {
  await sdk();
  const purchasePrice = input.purchasePrice ?? 200000;
  if (!Number.isFinite(purchasePrice) || purchasePrice <= 0 || purchasePrice > 100000000) {
    throw Error('invalid-price');
  }
  const propertyId = `inv_${doc(collection(db, 'investmentProperties')).id}`;
  const uid = sanitizeId(userId);
  try {
    await setDoc(doc(db, 'investmentProperties', propertyId), {
      id: propertyId,
      destinationId: sanitizeId(input.destinationId),
      title: clampStr(input.title, 160),
      area: clampStr(input.area, 80),
      purchasePrice,
      ...(input.projectedYield != null ? {projectedYield:Math.min(100, Math.max(0,Number(input.projectedYield)))} : {}),
      occupancyRate: Math.min(100, Math.max(0, Number(input.occupancyRate ?? 0))),
      adr: Math.max(0, Number(input.adr ?? 0)),
      annualRevenue: Math.max(0, Number(input.annualRevenue ?? 20000)),
      maintenanceCost: Math.max(0, Number(input.maintenanceCost ?? 2500)),
      image: `local://${propertyId}`,
      description: clampStr(input.description, 2000),
      status: 'available',
      ownerId: uid,
      approvalStatus: isAdmin ? 'approved' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return propertyId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `investmentProperties/${propertyId}`);
  }
}

export async function createCharterListing(
  input: Omit<CharterListing, 'id' | 'ownerId' | 'approvalStatus' | 'image'> & { image?: string },
  userId: string,
  isAdmin: boolean
): Promise<string> {
  await sdk();
  const prefix = input.category === 'yacht' ? 'ch_yacht' : 'ch_car';
  const charterId = `${prefix}_${doc(collection(db, 'charters')).id}`;
  const uid = sanitizeId(userId);
  try {
    await setDoc(doc(db, 'charters', charterId), {
      id: charterId,
      destinationId: sanitizeId(input.destinationId),
      title: clampStr(input.title, 160),
      category: input.category,
      area: clampStr(input.area, 80),
      pricePerDay: input.pricePerDay,
      pricePerWeek: input.pricePerWeek,
      capacity: input.capacity,
      specs: clampStr(input.specs, 200),
      image: listingImage(input.image) || `local://${charterId}`,
      description: clampStr(input.description, 2000),
      ownerId: uid,
      approvalStatus: isAdmin ? 'approved' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return charterId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `charters/${charterId}`);
  }
}

export type ModerationCollection = 'stays' | 'serviceProviders' | 'investmentProperties' | 'charters' | 'properties' | 'catalogOfferings';
export type ModerationSnapshot = {
  id: string;
  destinationId: string;
  ownerId?: string;
  updatedAt?: import('firebase/firestore').Timestamp;
};

export async function moderateListing(
  collectionName: ModerationCollection,
  docId: string,
  approvalStatus: 'approved' | 'rejected',
  reviewed?: ModerationSnapshot
): Promise<void> {
  await sdk();
  const ref = doc(db, collectionName, docId);
  await runTransaction(db, async transaction => {
    const current = await transaction.get(ref);
    const updatedAt = current.get('updatedAt') as ModerationSnapshot['updatedAt'];
    if (current.get('approvalStatus') !== 'pending' ||
        (reviewed && (current.get('id') !== reviewed.id || current.get('destinationId') !== reviewed.destinationId ||
          current.get('ownerId') !== reviewed.ownerId ||
          (reviewed.updatedAt ? !updatedAt?.isEqual(reviewed.updatedAt) : updatedAt !== undefined)))) {
      throw Error('stale-publication');
    }
    if (approvalStatus === 'approved' && collectionName === 'catalogOfferings') {
      const category = await transaction.get(doc(db, 'catalogVerticals', current.get('verticalId')));
      if (!category.exists() || category.get('isActive') !== true) throw Error('inactive-category');
    }
    transaction.update(ref, {
      approvalStatus,
      updatedAt: serverTimestamp(),
      ...(collectionName === 'serviceProviders' ? { verifiedBadge: approvalStatus === 'approved' } : {}),
    });
  });
}

// 10. Work Orders (Persisted in Firestore)
export async function createWorkOrder(params: {
  stayId: string;
  propertyTitle: string;
  destinationId: string;
  task: string;
  priority: WorkOrder['priority'];
  ownerId: string;
}): Promise<void> {
  await sdk();
  const workOrderId = `wo_${doc(collection(db, 'workOrders')).id}`;
  try {
    await setDoc(doc(db, 'workOrders', workOrderId), {
      id: workOrderId,
      ownerId: sanitizeId(params.ownerId),
      stayId: sanitizeId(params.stayId),
      propertyTitle: clampStr(params.propertyTitle, 160),
      destinationId: sanitizeId(params.destinationId),
      task: clampStr(params.task, 300),
      priority: params.priority,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workOrders/${workOrderId}`);
  }
}

export async function completeWorkOrder(workOrderId: string): Promise<void> {
  await sdk();
  try {
    await updateDoc(doc(db, 'workOrders', workOrderId), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workOrders/${workOrderId}`);
  }
}

// 11. Profile, Roles, KYC, Relocation Tasks & Destinations
export async function updateUserIdentityProfile(
  uid: string,
  fields: {
    name: string;
    email: string;
    phone: string;
    nationality: string;
    preferredLanguages: string[];
  }
): Promise<void> {
  await sdk();
  const phone = profilePhone(fields.phone);
  if (phone === null) throw new Error('Invalid international phone number');
  const cleanUid = sanitizeId(uid);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', cleanUid), {
      displayName: clampStr(fields.name, 120, 'Member'),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', cleanUid, 'private', 'profile'), {
      name: clampStr(fields.name, 120, 'Member'),
      email: clampStr(fields.email, 160, 'member@example.com'),
      phone,
      nationality: clampStr(fields.nationality, 80),
      preferredLanguages: fields.preferredLanguages.slice(0, 10).map((l) => clampStr(l, 40)),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'crmLeads', sanitizeId(`lead_${cleanUid}`)), {
      name: clampStr(fields.name, 120, 'Member'),
      email: clampStr(fields.email, 160, 'member@example.com'),
      nationality: clampStr(fields.nationality || 'Unspecified', 80),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${cleanUid}/private/profile`);
  }
}

export async function updateUserPreferences(
  uid: string,
  preferences: UserPreferences
): Promise<void> {
  await sdk();
  const cleanUid = sanitizeId(uid);
  const safePrefs: UserPreferences = {
    preferredCurrency: preferences.preferredCurrency || 'USD',
    stayPurpose: preferences.stayPurpose || 'long_stay',
    preferredDistricts: (preferences.preferredDistricts || [])
      .map((a) => clampStr(a, 60))
      .filter(Boolean)
      .slice(0, 12),
    bedroomsMin: Math.max(0, Math.min(20, Number.isFinite(preferences.bedroomsMin) ? preferences.bedroomsMin : 1)),
    monthlyBudgetUsd: Math.max(0, Math.min(500000, Number.isFinite(preferences.monthlyBudgetUsd) ? preferences.monthlyBudgetUsd : 3500)),
    petFriendly: Boolean(preferences.petFriendly),
    nearBeach: Boolean(preferences.nearBeach),
    nearSchools: Boolean(preferences.nearSchools),
    workspaceNeeded: Boolean(preferences.workspaceNeeded),
    privatePool: Boolean(preferences.privatePool),
    contactChannel: preferences.contactChannel || 'whatsapp',
    telegramHandle: clampStr(preferences.telegramHandle || '', 80),
  };
  try {
    await updateDoc(doc(db, 'users', cleanUid, 'private', 'profile'), {
      preferences: safePrefs,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${cleanUid}/private/profile`);
  }
}

export async function switchUserActiveRole(
  uid: string,
  role: PlatformRole,
  currentActiveRoles: PlatformRole[],
  isAdmin: boolean
): Promise<void> {
  await sdk();
  const cleanUid = sanitizeId(uid);
  const safeRole: PlatformRole =
    !isAdmin && (role === 'admin' || role === 'finance') ? 'tourist' : role;
  const nextRoles = currentActiveRoles.includes(safeRole)
    ? currentActiveRoles
    : [...currentActiveRoles, safeRole].slice(0, 8);
  const safeRoles = isAdmin
    ? nextRoles
    : nextRoles.filter((r) => r !== 'admin' && r !== 'finance');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', cleanUid), {
      currentRole: safeRole,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', cleanUid, 'private', 'profile'), {
      currentRole: safeRole,
      activeRoles: safeRoles,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${cleanUid}`);
  }
}

export async function toggleProfileRole(
  uid: string,
  role: PlatformRole,
  currentActiveRoles: PlatformRole[],
  isAdmin: boolean
): Promise<void> {
  await sdk();
  if (!isAdmin && (role === 'admin' || role === 'finance')) return;
  const cleanUid = sanitizeId(uid);
  const remove = currentActiveRoles.includes(role);
  try {
    const profile = doc(db, 'users', cleanUid, 'private', 'profile');
    await runTransaction(db, async (tx) => {
      const snapshot = await tx.get(profile);
      if (!snapshot.exists()) throw new Error('Profile missing');
      const { currentRole, activeRoles } = snapshot.data() as UnifiedUserProfile;
      const next = new Set(activeRoles);
      if (remove) next.delete(role);
      else next.add(role);
      if (!next.size) next.add('tourist');
      if (next.size > 8) throw new Error('Role limit reached');
      const nextRoles = [...next];
      const selected = next.has(currentRole) ? currentRole : nextRoles[0];
      if (selected !== currentRole) {
        tx.update(doc(db, 'users', cleanUid), { currentRole: selected, updatedAt: serverTimestamp() });
      }
      tx.update(profile, { currentRole: selected, activeRoles: nextRoles, updatedAt: serverTimestamp() });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${cleanUid}/private/profile`);
  }
}

export async function uploadKycDoc(
  uid: string,
  docType: string,
  fileName: string,
  fileSize: string,
  notes?: string,
  file?: { storagePath: string; downloadUrl: string; contentType: string }
): Promise<void> {
  await sdk();
  const cleanUid = sanitizeId(uid);
  const fileFields = file
    ? {
        storagePath: clampStr(file.storagePath, 300),
        downloadUrl: clampStr(file.downloadUrl, 1000),
        contentType: clampStr(file.contentType, 80),
      }
    : {};
  const standardId =
    docType === 'passport' || docType === 'proof_of_funds' || docType === 'contract'
      ? `doc_${docType}`
      : sanitizeId(`doc_${Date.now()}`);
  const today = new Date().toISOString().split('T')[0];

  try {
    const docRef = doc(db, 'users', cleanUid, 'kycDocuments', standardId);
    const existingSnap = await getDoc(docRef);
    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      batch.update(docRef, {
        name: clampStr(fileName, 160),
        type: clampStr(docType, 40),
        status: 'uploaded',
        uploadedAt: today,
        fileSize: clampStr(fileSize || '1.2 MB', 32),
        notes: clampStr(notes, 500),
        ...(file ? fileFields : { storagePath: deleteField(), downloadUrl: deleteField(), contentType: deleteField() }),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(docRef, {
        id: standardId,
        userId: cleanUid,
        name: clampStr(fileName, 160),
        type: clampStr(docType, 40),
        status: 'uploaded',
        uploadedAt: today,
        fileSize: clampStr(fileSize || '1.2 MB', 32),
        notes: clampStr(notes, 500),
        ...fileFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'users', cleanUid), {
      kycStatus: 'pending',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', cleanUid, 'private', 'profile'), {
      kycStatus: 'pending',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${cleanUid}/kycDocuments/${standardId}`);
  }
}

export async function reviewKycUpload(
  uid: string, id: string, version: string, method:'reject'|'attachment'|'original', notes=''
): Promise<void> {
  await sdk();
  const response=await fetch('/api/admin/kyc',{
    method:'POST',
    headers:{...await authHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify({uid,id,version,method,attested:method!=='reject',notes}),
  });
  if(!response.ok) throw new Error('KYC review not recorded');
}

export async function fetchPendingKycUsers(): Promise<AdminKycReviewItem[]> {
  await sdk();
  try {
    const usersSnap = await getDocs(
      query(collection(db, 'users'), where('kycStatus', 'in', ['pending', 'verified']))
    );
    const results: AdminKycReviewItem[] = [];

    await Promise.all(
      usersSnap.docs.map(async (uDoc) => {
        const meta = uDoc.data() as {
          uid?: string;
          displayName?: string;
          kycStatus?: 'unverified' | 'pending' | 'verified';
        };
        const targetUid = sanitizeId(meta.uid || uDoc.id);
        const [privSnap, docsSnap] = await Promise.all([
          getDoc(doc(db, 'users', targetUid, 'private', 'profile')),
          getDocs(
            query(
              collection(db, 'users', targetUid, 'kycDocuments'),
              where('userId', '==', targetUid)
            )
          ),
        ]);
        const priv = privSnap.exists() ? (privSnap.data() as UnifiedUserProfile) : null;
        const documents = docsSnap.docs.map((d) => d.data() as KycDocument);
        const hasUploaded = documents.some((d) => d.status === 'uploaded');
        const hasVerified = documents.some((d) => d.status === 'verified');
        if (hasUploaded || hasVerified || meta.kycStatus === 'pending' || meta.kycStatus === 'verified') {
          results.push({
            uid: targetUid,
            name: priv?.name || meta.displayName || 'Member',
            email: priv?.email || 'hidden',
            nationality: priv?.nationality || 'International',
            kycStatus: priv?.kycStatus || meta.kycStatus || 'unverified',
            activeRoles: priv?.activeRoles || ['tourist'],
            documents,
          });
        }
      })
    );

    return results.sort((a, b) => {
      const aHasPending = a.documents.some((d) => d.status === 'uploaded') ? 0 : 1;
      const bHasPending = b.documents.some((d) => d.status === 'uploaded') ? 0 : 1;
      return aHasPending - bHasPending;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function toggleUserRelocationTask(
  uid: string,
  task: RelocationTask
): Promise<void> {
  await sdk();
  const cleanUid = sanitizeId(uid);
  const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
  try {
    await updateDoc(doc(db, 'users', cleanUid, 'relocationTasks', task.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${cleanUid}/relocationTasks/${task.id}`);
  }
}

export async function addUserRelocationTasks(
  uid: string,
  inputs: Omit<RelocationTask, 'id' | 'userId' | 'status'>[]
): Promise<void> {
  await sdk();
  const cleanUid = sanitizeId(uid);
  const batch = writeBatch(db);
  for (const input of inputs) {
    const taskId = `rel_custom_${doc(collection(db, 'users', cleanUid, 'relocationTasks')).id}`;
    batch.set(doc(db, 'users', cleanUid, 'relocationTasks', taskId), {
      id: taskId,
      userId: cleanUid,
      destinationId: sanitizeId(input.destinationId),
      title: clampStr(input.title, 200),
      category: input.category,
      status: 'pending',
      dueDate: clampStr(input.dueDate, 32),
      details: clampStr(input.details, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${cleanUid}/relocationTasks`);
  }
}

/** The trip plan is one record of the private checklist. Its id is fixed, so two devices edit the same plan. */
export async function saveUserTrip(uid: string, destinationId: string, taskId: string, details: string): Promise<void> {
  await sdk();
  const cleanUid = sanitizeId(uid), id = sanitizeId(taskId);
  const ref = doc(db, 'users', cleanUid, 'relocationTasks', id);
  try {
    if ((await getDoc(ref)).exists()) await updateDoc(ref, { details: clampStr(details, 1000), updatedAt: serverTimestamp() });
    else await setDoc(ref, {
      id, userId: cleanUid, destinationId: sanitizeId(destinationId), title: 'Trip plan', category: 'arrival',
      status: 'pending', dueDate: '', details: clampStr(details, 1000), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${cleanUid}/relocationTasks/${id}`);
  }
}

export async function removeUserRelocationTasks(uid: string, ids: string[]): Promise<void> {
  await sdk();
  const cleanUid = sanitizeId(uid);
  const batch = writeBatch(db);
  for (const id of ids) batch.delete(doc(db, 'users', cleanUid, 'relocationTasks', sanitizeId(id)));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${cleanUid}/relocationTasks`);
  }
}

export async function updateCrmLeadPipelineStage(
  leadId: string,
  pipelineStage: CrmLead['pipelineStage']
): Promise<void> {
  await sdk();
  try {
    await updateDoc(doc(db, 'crmLeads', leadId), {
      pipelineStage,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `crmLeads/${leadId}`);
  }
}

export async function saveDestinationPreset(config: DestinationConfig): Promise<void> {
  await sdk();
  validateDestination(config);
  const destId = sanitizeId(config.id);
  try {
    await setDoc(doc(db, 'destinations', destId), {
      id: destId,
      name: clampStr(config.name, 100),
      country: clampStr(config.country, 100),
      currencyCode: clampStr(config.currencyCode || 'USD', 10),
      currencySymbol: clampStr(config.currencySymbol || '$', 8),
      flagUrl: clampStr(config.flagUrl || '', 32),
      ...(config.policy ? { policy: config.policy } : {}),
      ...(config.public ? { public: true } : {}),
      ...(config.timeZone ? { timeZone: config.timeZone } : {}),
      visas: (config.visas || []).slice(0, 20),
      ownershipRules: (config.ownershipRules || []).slice(0, 10),
      // Public document: store only allow-listed keys so no rate or contract term can leak.
      paymentMethods: (config.paymentMethods || []).slice(0, 15).map(publicPaymentMethod),
      neighborhoods: (config.neighborhoods || []).slice(0, 30),
      pointsOfInterest: (config.pointsOfInterest || []).slice(0, 30),
      languages: (config.languages || ['English']).slice(0, 15),
      // No destination-specific tax default: a missing value stays "review required" until staff set it.
      localizationKeys: config.localizationKeys || {
        taxLabel: 'Tax review required',
        taxRate: 0,
        disclaimerText: 'Subject to local property regulations.',
      },
      partners: (config.partners || []).slice(0, 30).map(publicPartner),
      // Required by firestore.rules: marks a writer that stores only allow-listed partner and payment keys.
      entrySchema: 2,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `destinations/${destId}`);
  }
}

export async function deleteListing(
  collectionName:
    | 'stays'
    | 'serviceProviders'
    | 'investmentProperties'
    | 'charters'
    | 'properties'
    | 'catalogOfferings',
  docId: string
): Promise<void> {
  await sdk();
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

// --- 12. HIERARCHICAL REAL ESTATE (Property Complexes & Unit Types) ---
export async function fetchPropertyComplexes(
  uid?: string,
  isAdmin = false
): Promise<PropertyComplex[]> {
  await sdk();
  try {
    return await fetchListed<PropertyComplex>('properties', uid, isAdmin);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'properties');
  }
}

export async function fetchPropertyUnits(propertyId: string): Promise<PropertyUnit[]> {
  await sdk();
  const cleanId = sanitizeId(propertyId);
  try {
    return (await getAllPages<PropertyUnit>(`properties/${cleanId}/unitTypes`)).map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${cleanId}/unitTypes`);
  }
}

export async function createPropertyComplex(params: {
  complex: Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'image' | 'rating'>;
  initialUnit?: Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>;
  units?: Array<Omit<PropertyUnit, 'id' | 'propertyId' | 'ownerId' | 'availabilityStatus'>>;
  structure?: PropertyStructureInput;
  userId: string;
  isAdmin: boolean;
}): Promise<string> {
  await sdk();
  const { complex, initialUnit, units, userId, isAdmin } = params;
  const structure: PropertyStructureInput = params.structure ?? { phases: [], buildings: [] };
  const legalClean = complex.legal ? cleanLegal(complex.legal, isAdmin) : undefined;
  const uid = sanitizeId(userId);
  const stamp = doc(collection(db, 'properties')).id;
  const propertyId = `prop_${stamp}`;

  if(units && units.length>20)throw Error('Use import for more than 20 units');
  const rawUnits =
    units && units.length > 0
      ? units.slice(0, 20)
      : initialUnit
        ? [initialUnit]
        : [];

  if(!complex.galleryImages?.length || !complex.galleryImages.every(isListingPhoto))throw Error('A verified HTTPS photo is required')
  if(!complex.dealModes?.length)throw Error('Select a listing channel')
  const createdUnits = rawUnits.map((u, idx) => {
    const unitId = sanitizeId(`unit_${stamp}_${idx}`);
    const availableCount = Math.max(0, Number(u.availableCount ?? 1));
    return {
      unitId,
      data: {
        id: unitId,
        propertyId,
        ownerId: uid,
        ...(u.unitCode ? { unitCode: clampStr(u.unitCode, 32) } : {}),
        ...(u.building ? { building: clampStr(u.building, 64) } : {}),
        ...(u.floor !== undefined ? { floor: Math.max(0, Number(u.floor) || 0) } : {}),
        ...(u.orientation ? { orientation: clampStr(u.orientation, 60) } : {}),
        ...(u.furnishing ? { furnishing: u.furnishing } : {}),
        ...(u.availableFrom ? { availableFrom: clampStr(u.availableFrom, 32) } : {}),
        ...(u.minLeaseMonths !== undefined
          ? { minLeaseMonths: Math.max(0, Number(u.minLeaseMonths ?? 1)) }
          : {}),
        name: clampStr(u.name, 120, `Unit Plan ${idx + 1}`),
        bedrooms: Math.max(0, Number(u.bedrooms ?? 1)),
        bathrooms: Math.max(0, Number(u.bathrooms ?? 1)),
        ...(u.maxGuests !== undefined ? { maxGuests: Math.max(1, Number(u.maxGuests) || 2) } : {}),
        ...(u.bedConfiguration ? { bedConfiguration: clampStr(u.bedConfiguration, 160) } : {}),
        areaSqm: Math.max(1, Number(u.areaSqm) || 55),
        ...(u.indoorSqm !== undefined ? { indoorSqm: Math.max(0, Number(u.indoorSqm) || 0) } : {}),
        ...(u.outdoorSqm !== undefined ? { outdoorSqm: Math.max(0, Number(u.outdoorSqm) || 0) } : {}),
        viewType: clampStr(u.viewType, 60, 'Pool & Garden'),
        ...(u.checkInMethod ? { checkInMethod: u.checkInMethod } : {}),
        ...(u.wifiMbps !== undefined ? { wifiMbps: Math.max(0, Number(u.wifiMbps) || 0) } : {}),
        ...(u.kitchenType ? { kitchenType: u.kitchenType } : {}),
        ...(u.unitAmenities && u.unitAmenities.length > 0
          ? { unitAmenities: u.unitAmenities.slice(0, 24).map((a) => clampStr(a, 60)) }
          : {}),
        ...(u.safetyFeatures && u.safetyFeatures.length > 0
          ? { safetyFeatures: u.safetyFeatures.slice(0, 12).map((s) => clampStr(s, 60)) }
          : {}),
        ...(u.unitHouseRules && u.unitHouseRules.length > 0
          ? { unitHouseRules: u.unitHouseRules.slice(0, 12).map((r) => clampStr(r, 120)) }
          : {}),
        ...unitPrices(complex.dealModes,u),
        availableCount,
        availabilityStatus: availableCount > 0 ? 'available' as const : 'reserved' as const,
        ...(u.photos && u.photos.length > 0
          ? { photos: u.photos.slice(0, 10).map((p) => clampStr(p, 350)) }
          : {}),
        ...(u.floorplanImage ? { floorplanImage: clampStr(u.floorplanImage, 500) } : {}),
        ...(u.videoUrl ? { videoUrl: clampStr(u.videoUrl, 500) } : {}),
      },
    };
  });

  for (const cu of createdUnits) {
    Object.assign(
      cu.data,
      unitExtrasFor({
        unit: cu.data,
        dealModes: complex.dealModes,
        propertyClass: complex.propertyClass,
        legal: legalClean,
        structure,
      })
    );
  }

  const unitSummaries = createdUnits.map((cu) => ({
          unitId: cu.unitId,
          ...(cu.data.unitCode ? { unitCode: cu.data.unitCode } : {}),
          name: cu.data.name,
          bedrooms: cu.data.bedrooms,
          bathrooms: cu.data.bathrooms,
          ...(cu.data.maxGuests !== undefined ? { maxGuests: cu.data.maxGuests } : {}),
          ...(cu.data.bedConfiguration ? { bedConfiguration: cu.data.bedConfiguration } : {}),
          areaSqm: cu.data.areaSqm,
          ...(cu.data.indoorSqm !== undefined ? { indoorSqm: cu.data.indoorSqm } : {}),
          ...(cu.data.outdoorSqm !== undefined ? { outdoorSqm: cu.data.outdoorSqm } : {}),
          ...(cu.data.floor !== undefined ? { floor: cu.data.floor } : {}),
          ...(cu.data.building ? { building: cu.data.building } : {}),
          viewType: cu.data.viewType,
          ...(cu.data.furnishing ? { furnishing: cu.data.furnishing } : {}),
          ...(cu.data.checkInMethod ? { checkInMethod: cu.data.checkInMethod } : {}),
          ...(cu.data.wifiMbps !== undefined ? { wifiMbps: cu.data.wifiMbps } : {}),
          ...(cu.data.kitchenType ? { kitchenType: cu.data.kitchenType } : {}),
          ...(cu.data.unitAmenities ? { unitAmenities: cu.data.unitAmenities } : {}),
          ...(cu.data.safetyFeatures ? { safetyFeatures: cu.data.safetyFeatures } : {}),
          ...(cu.data.unitHouseRules ? { unitHouseRules: cu.data.unitHouseRules } : {}),
          ...(cu.data.availableFrom ? { availableFrom: cu.data.availableFrom } : {}),
          ...(cu.data.minLeaseMonths !== undefined ? { minLeaseMonths: cu.data.minLeaseMonths } : {}),
          pricePerNight: cu.data.pricePerNight,
          pricePerMonth: cu.data.pricePerMonth,
          salePrice: cu.data.salePrice,
          availableCount: cu.data.availableCount,
          ...(cu.data.photos ? { photos: cu.data.photos } : {}),
          ...(cu.data.floorplanImage ? { floorplanImage: cu.data.floorplanImage } : {}),
          ...(cu.data.videoUrl ? { videoUrl: cu.data.videoUrl } : {}),
        }));

  const {minPricePerNight:minNightly,minPricePerMonth:minMonthly,minSalePrice:minSale} =
    channelMinimums(unitSummaries);


  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'properties', propertyId), {
      id: propertyId,
      propertyCode: clampStr(
        complex.propertyCode || generateUniquePropertyCode(complex.destinationId),
        40
      ),
      ...(complex.listingScope ? { listingScope: complex.listingScope } : {}),
      destinationId: sanitizeId(complex.destinationId),
      title: clampStr(complex.title, 160),
      propertyClass: complex.propertyClass,
      dealModes: complex.dealModes.length > 0 ? complex.dealModes.slice(0, 5) : ['rent_long'],
      area: clampStr(complex.area, 80),
      ownershipType: complex.ownershipType,
      ...((complex.developerId || complex.newDevelopmentSpecs?.developerId)
        ? { developerId: sanitizeId(complex.developerId || complex.newDevelopmentSpecs!.developerId!) }
        : {}),
      ...(complex.developerOrBrand
        ? { developerOrBrand: clampStr(complex.developerOrBrand, 120) }
        : {}),
      ...(complex.completionQuarter
        ? { completionQuarter: clampStr(complex.completionQuarter, 40) }
        : {}),
      ...(complex.newDevelopmentSpecs
        ? { newDevelopmentSpecs: complex.newDevelopmentSpecs }
        : {}),
      minPricePerNight: Math.max(0, Number(minNightly) || 0),
      minPricePerMonth: Math.max(0, Number(minMonthly) || 0),
      minSalePrice: Math.max(0, Number(minSale) || 0),
      ...(complex.projectedYield != null ? {projectedYield:Math.min(100, Math.max(0,Number(complex.projectedYield)))} : {}),
      occupancyRate: Math.min(100, Math.max(0, Number(complex.occupancyRate ?? 0))),
      adr: Math.max(0, Number(complex.adr ?? (minNightly || 0))),
      rating: 0,
      bedrooms: Math.max(0, Number(complex.bedrooms ?? createdUnits[0]?.data.bedrooms ?? 1)),
      bathrooms: Math.max(0, Number(complex.bathrooms ?? createdUnits[0]?.data.bathrooms ?? 1)),
      maxGuests: Math.max(1, Number(complex.maxGuests ?? 2)),
      areaSqm: Math.max(1, Number(complex.areaSqm ?? createdUnits[0]?.data.areaSqm ?? 55)),
      ...(complex.rateCard ? { rateCard: resolveCalendarUnits(complex.rateCard,createdUnits) } : {}),
      ...(complex.galleryImages && complex.galleryImages.length > 0
        ? { galleryImages: complex.galleryImages.slice(0, 16).map((g) => clampStr(g, 350)) }
        : {}),
      ...(complex.highlights && complex.highlights.length > 0
        ? { highlights: complex.highlights.slice(0, 10).map((h) => clampStr(h, 160)) }
        : {}),
      ...(complex.houseRules && complex.houseRules.length > 0
        ? { houseRules: complex.houseRules.slice(0, 14).map((r) => clampStr(r, 160)) }
        : {}),
      ...(complex.coordinates ? { coordinates: checkedCoordinates(complex.coordinates) } : {}),
      ...(complex.address ? { address: clampStr(complex.address, 240) } : {}),
      ...(complex.googlePlaceId ? { googlePlaceId: clampStr(complex.googlePlaceId, 200) } : {}),
      ...(complex.googleMapsUri ? { googleMapsUri: clampStr(complex.googleMapsUri, 500) } : {}),
      ...(complex.distances && complex.distances.length > 0
        ? { distances: complex.distances.slice(0, 16) }
        : {}),
      ...(complex.videoTours && complex.videoTours.length > 0
        ? { videoTours: complex.videoTours.slice(0, 8) }
        : {}),
      ...(complex.projectSpecs ? { projectSpecs: complex.projectSpecs } : {}),
      ...(complex.projectDetails ? { projectDetails: complex.projectDetails } : {}),
      ...(complex.facilityGroups && complex.facilityGroups.length > 0
        ? { facilityGroups: complex.facilityGroups.slice(0, 10) }
        : {}),
      ...(legalClean ? { legal: legalClean } : {}),
      amenities: (complex.amenities || []).slice(0, 32).map((a) => clampStr(a, 60)),
      unitSummaries,
      managedByTeam: Boolean(complex.managedByTeam),
      ...(complex.partnerId ? { partnerId: sanitizeId(complex.partnerId) } : {}),
      ...(complex.calendarOwnership ? { calendarOwnership: complex.calendarOwnership } : {}),
      ...(typeof complex.partnerConfirmationSlaHours === 'number'
        ? {
            partnerConfirmationSlaHours: Math.min(
              72,
              Math.max(1, Math.round(complex.partnerConfirmationSlaHours))
            ),
          }
        : {}),
      ...(typeof complex.commissionOverridePct === 'number'
        ? {
            commissionOverridePct: Math.min(
              50,
              Math.max(0, Number(complex.commissionOverridePct))
            ),
          }
        : {}),
      ...(typeof complex.featuredPriority === 'number'
        ? {
            featuredPriority: Math.min(999, Math.max(0, Math.round(complex.featuredPriority))),
          }
        : {}),
      otaSync: complex.otaSync || { airbnb: true, booking: false, expedia: false },
      image: clampStr(complex.galleryImages[0], 500),
      description: clampStr(complex.description, 2000, 'Curated residence'),
      ownerId: uid,
      approvalStatus: isAdmin ? 'approved' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const cu of createdUnits) {
      batch.set(doc(db, 'properties', propertyId, 'unitTypes', cu.unitId), {
        ...cu.data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await stageStructure(batch, propertyId, uid, structure, true);
    await stageResaleUnits(
      batch,
      propertyId,
      uid,
      createdUnits.map((cu) => ({
        typeId: cu.unitId,
        unitCode: cu.data.unitCode,
        name: cu.data.name,
        bedrooms: cu.data.bedrooms,
        bathrooms: cu.data.bathrooms,
        areaSqm: cu.data.areaSqm,
        floor: cu.data.floor,
        viewType: cu.data.viewType,
        extras: cu.data as unknown as ReturnType<typeof unitExtrasFor>,
      })), true
    );

    await batch.commit();
    return propertyId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `properties/${propertyId}`);
  }
}

export async function updatePropertyComplex(params: {
  expectedUpdatedAt?: unknown;
  appendUnitsOnly?: boolean;
  propertyId: string;
  patch: Partial<
    Omit<PropertyComplex, 'id' | 'ownerId' | 'approvalStatus' | 'rating' | 'image'>
  >;
  units?: Array<{
    id?: string;
    unitCode?: string;
    building?: string;
    floor?: number;
    orientation?: string;
    furnishing?: 'fully_furnished' | 'designer_package' | 'unfurnished';
    availableFrom?: string;
    minLeaseMonths?: number;
    name: string;
    bedrooms: number;
    bathrooms: number;
    maxGuests?: number;
    bedConfiguration?: string;
    areaSqm: number;
    indoorSqm?: number;
    outdoorSqm?: number;
    viewType: string;
    checkInMethod?: PropertyUnit['checkInMethod'];
    wifiMbps?: number;
    kitchenType?: PropertyUnit['kitchenType'];
    unitAmenities?: string[];
    safetyFeatures?: string[];
    unitHouseRules?: string[];
    pricePerNight: number;
    pricePerMonth: number;
    salePrice: number;
    availableCount: number;
    photos?: string[];
    floorplanImage?: string;
    videoUrl?: string;
  }>;
  structure?: PropertyStructureInput;
  isAdmin?: boolean;
  userId: string;
}): Promise<void> {
  await sdk();
  const { propertyId, patch, units, userId } = params;
  const cleanPropId = sanitizeId(propertyId);
  const uid = sanitizeId(userId);
  const stamp = Date.now();

  try {
    const ref = doc(db, 'properties', cleanPropId);
    await runTransaction(db, async batch => {
      const snapshot = await batch.get(ref);
      if (!snapshot.exists()) throw new Error('property_edit_conflict');
      const current = snapshot.data() as Partial<PropertyComplex>;
      // Check the original form revision on every retry, including the first edit of legacy records.
      if ('expectedUpdatedAt' in params && !sameRevision(params.expectedUpdatedAt, current.updatedAt)) {
        throw new Error('property_edit_conflict');
      }
      await stageEdit(batch, current);
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'property_edit_conflict') throw err;
    handleFirestoreError(err, OperationType.UPDATE, `properties/${cleanPropId}`);
  }

  async function stageEdit(batch: import('firebase/firestore').Transaction, current: Partial<PropertyComplex>) {
    const append = params.appendUnitsOnly === true;
    const structure: PropertyStructureInput = append ? await fetchPropertyStructure(cleanPropId) : params.structure ?? { phases: [], buildings: [] };
    const effectiveDealModes = patch.dealModes ?? current.dealModes ?? ['rent_long'];
    const effectiveClass = patch.propertyClass ?? current.propertyClass ?? 'condo';
    // Only an admin can change legal facts; for an owner the stored (verified) profile stays in force.
    const effectiveLegal =
      patch.legal !== undefined && params.isAdmin ? cleanLegal(patch.legal, true) : current.legal;
    const prior = current.unitSummaries ?? [];
    if (append && (!params.isAdmin || current.approvalStatus!=='approved' || current.listingScope==='standalone' || current.listingScope==='single_unit_in_project' || !('expectedUpdatedAt' in params) || Object.keys(patch).length || params.structure || units?.length!==1 || units[0].id || !units[0].unitCode?.trim() || units[0].availableCount>1 || prior.length>=20)) throw Error('Invalid append request');
    if (append) {
      const nightly=effectiveDealModes.includes('rent_short'), monthly=effectiveDealModes.includes('rent_long');
      const sale=effectiveDealModes.some(m=>m.startsWith('buy_'));
      if(invalidStudioUnit(units!,nightly,monthly,sale,nightly||monthly)!==-1 || (sale&&!nightly&&!monthly&&units![0].salePrice<=0)) throw Error('Invalid unit data');
      if (units![0].building && structure.buildings.length && !structure.buildings.some(b=>b.name===units![0].building)) throw Error('Unknown building in this complex');
      const key=(u:{building?:string;unitCode?:string})=>JSON.stringify([(u.building??'').trim().toLowerCase(),(u.unitCode??'').trim().toLowerCase()]);
      if(prior.some(u=>key(u)===key(units![0]))) throw Error('Duplicate unit code in this building');
    }
    const unitOwner=append?current.ownerId!:uid;
    const resaleRows: Parameters<typeof stageResaleUnits>[3] = [];
    const updateBody: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (patch.propertyCode !== undefined && patch.propertyCode.trim().length >= 2) {
      updateBody.propertyCode = clampStr(patch.propertyCode, 40);
    }
    if (patch.listingScope !== undefined) updateBody.listingScope = patch.listingScope;
    if (patch.title !== undefined) updateBody.title = clampStr(patch.title, 160);
    if (patch.propertyClass !== undefined) updateBody.propertyClass = patch.propertyClass;
    if (patch.dealModes !== undefined) {
      updateBody.dealModes = patch.dealModes.length > 0 ? patch.dealModes.slice(0, 5) : ['rent_long'];
    }
    if (patch.area !== undefined) updateBody.area = clampStr(patch.area, 80);
    if (patch.ownershipType !== undefined) updateBody.ownershipType = patch.ownershipType;
    const resolvedDeveloperId = patch.developerId ?? patch.newDevelopmentSpecs?.developerId;
    if (typeof resolvedDeveloperId === 'string' && resolvedDeveloperId.trim()) {
      updateBody.developerId = sanitizeId(resolvedDeveloperId);
    }
    if (patch.developerOrBrand !== undefined) {
      updateBody.developerOrBrand = clampStr(patch.developerOrBrand, 120);
    }
    if (patch.completionQuarter !== undefined) {
      updateBody.completionQuarter = clampStr(patch.completionQuarter, 40);
    }
    if (patch.newDevelopmentSpecs !== undefined) {
      updateBody.newDevelopmentSpecs = patch.newDevelopmentSpecs;
    }
    if (patch.minPricePerNight !== undefined) {
      updateBody.minPricePerNight = Math.max(0, Number(patch.minPricePerNight) || 0);
    }
    if (patch.minPricePerMonth !== undefined) {
      updateBody.minPricePerMonth = Math.max(0, Number(patch.minPricePerMonth) || 0);
    }
    if (patch.minSalePrice !== undefined) {
      updateBody.minSalePrice = Math.max(0, Number(patch.minSalePrice) || 0);
    }
    if (patch.projectedYield !== undefined) {
      updateBody.projectedYield = Math.min(100, Math.max(0, Number(patch.projectedYield)));
    }
    if (patch.occupancyRate !== undefined) {
      updateBody.occupancyRate = Math.min(100, Math.max(0, Number(patch.occupancyRate ?? 0)));
    }
    if (patch.adr !== undefined) updateBody.adr = Math.max(0, Number(patch.adr) || 0);
    if (patch.bedrooms !== undefined) updateBody.bedrooms = Math.max(0, Number(patch.bedrooms) || 0);
    if (patch.bathrooms !== undefined) updateBody.bathrooms = Math.max(0, Number(patch.bathrooms) || 0);
    if (patch.maxGuests !== undefined) updateBody.maxGuests = Math.max(1, Number(patch.maxGuests) || 2);
    if (patch.areaSqm !== undefined) updateBody.areaSqm = Math.max(1, Number(patch.areaSqm) || 40);
    if (patch.rateCard !== undefined) updateBody.rateCard = patch.rateCard;
    if (patch.galleryImages !== undefined) {
      if(!patch.galleryImages.length||!patch.galleryImages.every(isListingPhoto))throw Error('Invalid listing gallery')
      updateBody.galleryImages = patch.galleryImages.slice(0, 16).map((g) => clampStr(g, 350));
      if (patch.galleryImages[0]) {
        updateBody.image = clampStr(patch.galleryImages[0], 500);
      }
    }
    if (patch.highlights !== undefined) {
      updateBody.highlights = patch.highlights.slice(0, 10).map((h) => clampStr(h, 160));
    }
    if (patch.houseRules !== undefined) {
      updateBody.houseRules = patch.houseRules.slice(0, 14).map((r) => clampStr(r, 160));
    }
    if (patch.amenities !== undefined) {
      updateBody.amenities = patch.amenities.slice(0, 32).map((a) => clampStr(a, 60));
    }
    if (patch.coordinates !== undefined) {
      updateBody.coordinates = checkedCoordinates(patch.coordinates);
    }
    if (patch.address !== undefined) {
      updateBody.address = clampStr(patch.address, 240);
    }
    if (patch.googlePlaceId !== undefined) {
      updateBody.googlePlaceId = clampStr(patch.googlePlaceId, 200);
    }
    if (patch.googleMapsUri !== undefined) {
      updateBody.googleMapsUri = clampStr(patch.googleMapsUri, 500);
    }
    if (patch.distances !== undefined) {
      updateBody.distances = patch.distances.slice(0, 16);
    }
    if (patch.videoTours !== undefined) {
      updateBody.videoTours = patch.videoTours.slice(0, 8);
    }
    if (patch.projectSpecs !== undefined) {
      updateBody.projectSpecs = patch.projectSpecs;
    }
    if (patch.projectDetails !== undefined) {
      updateBody.projectDetails = patch.projectDetails;
    }
    if (patch.facilityGroups !== undefined) {
      updateBody.facilityGroups = patch.facilityGroups.slice(0, 10);
    }
    if (patch.description !== undefined) {
      updateBody.description = clampStr(patch.description, 2000, 'Curated residence');
    }
    if (patch.legal !== undefined && params.isAdmin) {
      updateBody.legal = cleanLegal(patch.legal, true);
    }
    if (patch.partnerId !== undefined && patch.partnerId.trim().length > 0) {
      updateBody.partnerId = sanitizeId(patch.partnerId);
    }
    if (patch.calendarOwnership !== undefined) {
      updateBody.calendarOwnership = patch.calendarOwnership;
    }
    if (typeof patch.partnerConfirmationSlaHours === 'number') {
      updateBody.partnerConfirmationSlaHours = Math.min(
        72,
        Math.max(1, Math.round(patch.partnerConfirmationSlaHours))
      );
    }
    if (typeof patch.commissionOverridePct === 'number') {
      updateBody.commissionOverridePct = Math.min(
        50,
        Math.max(0, Number(patch.commissionOverridePct))
      );
    }
    if (typeof patch.featuredPriority === 'number') {
      updateBody.featuredPriority = Math.min(999, Math.max(0, Math.round(patch.featuredPriority)));
    }

    if(!params.isAdmin && current.approvalStatus==='approved' &&
      (units || params.structure || Object.keys(patch).some(k=>k!=='rateCard')))updateBody.approvalStatus='pending';
    if(units && (units.length===0||units.length>20))throw Error('Supply 1 to 20 units or use import');
    if(patch.dealModes && (!patch.dealModes.length || !units))throw Error('Supply units when changing listing channels');
    if (units && units.length > 0) {
      const previous=new Set(append?[]:current.unitSummaries?.map(u=>u.unitId).filter(Boolean))
      const ids=new Set<string>(append?prior.map(u=>u.unitId):[])
      const summaries: PropertyComplex['unitSummaries'] = append?[...prior]:[];
      for (let i = 0; i < Math.min(units.length, 20); i++) {
        const u = units[i];
        const unitId = u.id && isValidIdFormat(u.id) ? sanitizeId(u.id) : sanitizeId(`unit_${stamp}_${i}`);
        const availableCount = Math.max(0, Number(u.availableCount ?? 1));
        const cleanUnit = {
          ...(u.unitCode ? { unitCode: clampStr(u.unitCode, 32) } : {}),
          ...(u.building ? { building: clampStr(u.building, 64) } : {}),
          ...(u.floor !== undefined ? { floor: Math.max(0, Number(u.floor) || 0) } : {}),
          ...(u.orientation ? { orientation: clampStr(u.orientation, 60) } : {}),
          ...(u.furnishing ? { furnishing: u.furnishing } : {}),
          ...(u.availableFrom ? { availableFrom: clampStr(u.availableFrom, 32) } : {}),
          ...(u.minLeaseMonths !== undefined
            ? { minLeaseMonths: Math.max(0, Number(u.minLeaseMonths ?? 1)) }
            : {}),
          name: clampStr(u.name, 120, `Unit ${i + 1}`),
          bedrooms: Math.max(0, Number(u.bedrooms ?? 1)),
          bathrooms: Math.max(0, Number(u.bathrooms ?? 1)),
          ...(u.maxGuests !== undefined ? { maxGuests: Math.max(1, Number(u.maxGuests) || 2) } : {}),
          ...(u.bedConfiguration ? { bedConfiguration: clampStr(u.bedConfiguration, 160) } : {}),
          areaSqm: Math.max(1, Number(u.areaSqm) || 50),
          ...(u.indoorSqm !== undefined ? { indoorSqm: Math.max(0, Number(u.indoorSqm) || 0) } : {}),
          ...(u.outdoorSqm !== undefined ? { outdoorSqm: Math.max(0, Number(u.outdoorSqm) || 0) } : {}),
          viewType: clampStr(u.viewType, 60, 'Resort View'),
          ...(u.checkInMethod ? { checkInMethod: u.checkInMethod } : {}),
          ...(u.wifiMbps !== undefined ? { wifiMbps: Math.max(0, Number(u.wifiMbps) || 0) } : {}),
          ...(u.kitchenType ? { kitchenType: u.kitchenType } : {}),
          ...(u.unitAmenities && u.unitAmenities.length > 0
            ? { unitAmenities: u.unitAmenities.slice(0, 24).map((a) => clampStr(a, 60)) }
            : {}),
          ...(u.safetyFeatures && u.safetyFeatures.length > 0
            ? { safetyFeatures: u.safetyFeatures.slice(0, 12).map((s) => clampStr(s, 60)) }
            : {}),
          ...(u.unitHouseRules && u.unitHouseRules.length > 0
            ? { unitHouseRules: u.unitHouseRules.slice(0, 12).map((r) => clampStr(r, 120)) }
            : {}),
          ...unitPrices(effectiveDealModes,u),
          availableCount,
          availabilityStatus: availableCount > 0 ? 'available' as const : 'reserved' as const,
          ...(u.photos && u.photos.length > 0
            ? { photos: u.photos.slice(0, 10).map((p) => clampStr(p, 350)) }
            : {}),
          ...(u.floorplanImage ? { floorplanImage: clampStr(u.floorplanImage, 500) } : {}),
          ...(u.videoUrl ? { videoUrl: clampStr(u.videoUrl, 500) } : {}),
        };
        const extras = unitExtrasFor({
          unit: cleanUnit,
          dealModes: effectiveDealModes,
          propertyClass: effectiveClass,
          legal: effectiveLegal,
          structure,
        });
        Object.assign(cleanUnit, extras);
        resaleRows.push({
          typeId: unitId,
          unitCode: cleanUnit.unitCode,
          name: cleanUnit.name,
          bedrooms: cleanUnit.bedrooms,
          bathrooms: cleanUnit.bathrooms,
          areaSqm: cleanUnit.areaSqm,
          floor: cleanUnit.floor,
          viewType: cleanUnit.viewType,
          extras,
        });
        summaries.push({
          unitId,
          ...(cleanUnit.unitCode ? { unitCode: cleanUnit.unitCode } : {}),
          name: cleanUnit.name,
          bedrooms: cleanUnit.bedrooms,
          bathrooms: cleanUnit.bathrooms,
          ...(cleanUnit.maxGuests !== undefined ? { maxGuests: cleanUnit.maxGuests } : {}),
          ...(cleanUnit.bedConfiguration ? { bedConfiguration: cleanUnit.bedConfiguration } : {}),
          areaSqm: cleanUnit.areaSqm,
          ...(cleanUnit.indoorSqm !== undefined ? { indoorSqm: cleanUnit.indoorSqm } : {}),
          ...(cleanUnit.outdoorSqm !== undefined ? { outdoorSqm: cleanUnit.outdoorSqm } : {}),
          ...(cleanUnit.floor !== undefined ? { floor: cleanUnit.floor } : {}),
          ...(cleanUnit.building ? { building: cleanUnit.building } : {}),
          viewType: cleanUnit.viewType,
          ...(cleanUnit.furnishing ? { furnishing: cleanUnit.furnishing } : {}),
          ...(cleanUnit.checkInMethod ? { checkInMethod: cleanUnit.checkInMethod } : {}),
          ...(cleanUnit.wifiMbps !== undefined ? { wifiMbps: cleanUnit.wifiMbps } : {}),
          ...(cleanUnit.kitchenType ? { kitchenType: cleanUnit.kitchenType } : {}),
          ...(cleanUnit.unitAmenities ? { unitAmenities: cleanUnit.unitAmenities } : {}),
          ...(cleanUnit.safetyFeatures ? { safetyFeatures: cleanUnit.safetyFeatures } : {}),
          ...(cleanUnit.unitHouseRules ? { unitHouseRules: cleanUnit.unitHouseRules } : {}),
          ...(cleanUnit.availableFrom ? { availableFrom: cleanUnit.availableFrom } : {}),
          ...(cleanUnit.minLeaseMonths !== undefined
            ? { minLeaseMonths: cleanUnit.minLeaseMonths }
            : {}),
          pricePerNight: cleanUnit.pricePerNight,
          pricePerMonth: cleanUnit.pricePerMonth,
          salePrice: cleanUnit.salePrice,
          availableCount: cleanUnit.availableCount,
          ...(cleanUnit.photos ? { photos: cleanUnit.photos } : {}),
          ...(cleanUnit.floorplanImage ? { floorplanImage: cleanUnit.floorplanImage } : {}),
          ...(cleanUnit.videoUrl ? { videoUrl: cleanUnit.videoUrl } : {}),
        });

        const unitRef = doc(db, 'properties', cleanPropId, 'unitTypes', unitId);
        if(ids.has(unitId))throw Error('Duplicate unit')
        ids.add(unitId)
        const existingUnit = await getDoc(unitRef);
        if (existingUnit.exists()) {
          if(append) throw Error('Duplicate generated unit');
          batch.update(unitRef, {
            ...cleanUnit,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(unitRef, {
            id: unitId,
            propertyId: cleanPropId,
            ownerId: unitOwner,
            ...cleanUnit,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      // Preserve historical references while taking removed layouts off both markets.
      for(const oldId of previous)if(oldId&&!ids.has(oldId)){
        const ref=doc(db,'properties',cleanPropId,'unitTypes',oldId)
        if((await getDoc(ref)).exists())batch.update(ref,{availableCount:0,availabilityStatus:'reserved',
          pricePerMonth:0,pricePerNight:0,salePrice:0,offers:[],updatedAt:serverTimestamp()})
      }
      Object.assign(updateBody,channelMinimums(summaries))
      updateBody.unitSummaries = summaries;
      if (patch.rateCard) updateBody.rateCard = resolveCalendarUnits(patch.rateCard,summaries);
    } else if (patch.unitSummaries !== undefined) {
      updateBody.unitSummaries = patch.unitSummaries.slice(0, 24);
    }

    if (params.structure) await stageStructure(batch, cleanPropId, uid, structure);
    if (units && units.length > 0) await stageResaleUnits(batch, cleanPropId, unitOwner, resaleRows, append);

    batch.update(doc(db, 'properties', cleanPropId), updateBody);
  }
}

function sameRevision(expected: unknown, actual: unknown) {
  if (expected == null || actual == null) return expected == null && actual == null;
  if (typeof expected !== 'object' || typeof actual !== 'object') return expected === actual;
  return 'seconds' in expected && 'seconds' in actual && 'nanoseconds' in expected && 'nanoseconds' in actual &&
    expected.seconds === actual.seconds && expected.nanoseconds === actual.nanoseconds;
}

function isValidIdFormat(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export async function bookPropertyUnitRental(params: {
  bundleLine?: import('../domain/bundle').BundleLine;
  complex: PropertyComplex;
  unitName: string;
  unitId?:string;
  durationCount: number;
  durationUnit: 'months' | 'days';
  unitRate: number;
  totalAmountOverride?: number;
    guestsCount?:number;
    quotedThb?: number;
  checkInDate: string;
  notes?: string;
  relatedBookingId?: string;
  profile: UnifiedUserProfile;
  userId: string;
  commissionsRegistry?: CanonicalCommissionsRegistry;
  partnerAccount?: PartnerAccount | null;
  promoId?: string;
  promoDiscountAmount?: number;
  promoCode?: string;
  paymentMethod?: PaymentMethodId;
  paymentReference?: string;
  receiptNumber?: string;
}): Promise<void> {
  await sdk();
  const {
    complex,
    unitName,
    durationCount,
    durationUnit,
    unitRate,
    totalAmountOverride,
    checkInDate,
    notes,
    relatedBookingId,
    profile,
    userId,
    commissionsRegistry,
    partnerAccount,
    promoId,
    promoDiscountAmount,
    promoCode,
    paymentMethod = 'card',
    paymentReference,
    receiptNumber,
  } = params;
  const uid = sanitizeId(userId);
  const bookingId = sanitizeId(`prbk_${params.bundleLine?.key ?? Date.now()}`);
  const invoiceId = sanitizeId(`inv_${params.bundleLine?.key ?? Date.now()}`);
  const safeCount=durationCount;
  const safeRate=Number(unitRate);
  if(!Number.isFinite(safeRate)||safeRate<=0)throw Error('Invalid rental rate');
  const matches=(complex.unitSummaries||[]).filter(u=>params.unitId?u.unitId===params.unitId:u.name===unitName);
  if((complex.unitSummaries?.length||params.unitId)&&matches.length!==1)throw Error('Select a unique unit');
  const bookedUnit=matches[0];
  const guestLimit=bookedUnit?.maxGuests??complex.maxGuests??100;
  if(params.guestsCount!=null&&(!Number.isSafeInteger(params.guestsCount)||params.guestsCount<1||params.guestsCount>Math.min(guestLimit,100)))throw Error('Invalid guest count');
  if(bookingNotice(complex.rateCard,checkInDate,bookedUnit?.unitId,complex.destinationId).closed)throw Error('Booking deadline passed');
  const rentalTerms=rentalSnapshot(complex,checkInDate,bookedUnit?.unitId,stayRange(checkInDate,safeCount,durationUnit)?.days);
  if(durationUnit==='days'&&safeCount<rentalTerms.minNights)throw Error('Below arrival minimum');
  if(rentalProblem(checkInDate,safeCount,durationUnit,bookedUnit?.unitId,bookedUnit,complex.rateCard))
    throw Error('Unit unavailable for this interval');
  const precision=durationUnit==='days'&&(complex.rateCard?.bahtRates?.length||complex.rateCard?.dateOverrides?.some(rule=>rule.nightlyThb!=null))?100:1;
  const baseTotal =
    typeof totalAmountOverride === 'number' && totalAmountOverride > 0
      ? Math.round(totalAmountOverride*precision)/precision
      : Math.round(safeRate * safeCount);
  const safeDiscount =
    typeof promoDiscountAmount === 'number' && promoDiscountAmount > 0
      ? Math.min(Math.round(promoDiscountAmount*precision)/precision, Math.max(0, baseTotal - 1))
      : 0;
  const totalAmount = Math.max(1, Math.round((baseTotal-safeDiscount)*precision)/precision);
  const verticalKey =
    durationUnit === 'months' || safeCount >= 28 ? 'long_term_rental' : 'short_term_rental';
  const resolved = resolveCommission({
    grossAmount: totalAmount,
    verticalKey,
    listingOverridePct: complex.commissionOverridePct,
    partnerAccount,
    commissionsRegistry,
  });
  const commission = resolved.platformCommissionAmount;
  const providerPayout = resolved.providerPayoutAmount;
  const calendarOwnership = getEffectiveCalendarOwnership(complex);
  const slaHours =
    complex.partnerConfirmationSlaHours ||
    commissionsRegistry?.defaultPartnerSlaHours ||
    4;
  // The browser only creates reservations. Server settlement is the sole escrow writer.
  const invoiceStatus: Invoice['status'] = 'unpaid';
  const initialStatus = 'pending';
  const today = new Date().toISOString().split('T')[0];

  const capacity = bookedUnit?.availableCount ?? 1;
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new Error('Unit unavailable');

  try {
    const batch = params.bundleLine?.batch ?? writeBatch(db);
    batch.set(doc(db, 'bookings', bookingId), { ...attribution(),
      id: bookingId,
      userId: uid,
      stayId: complex.id,
      stayTitle: clampStr(`${complex.title} — ${unitName}`, 160),
      stayOwnerId: complex.ownerId,
      destinationId: complex.destinationId,
      clientName: clampStr(profile.name, 120, 'Member'),
      clientEmail: clampStr(profile.email, 160, 'member@example.com'),
      durationMonths: safeCount,
      durationUnit,
      monthlyRate: safeRate,
      totalAmount,
      status: initialStatus,
      checkInDate: clampStr(checkInDate || today, 32),
      notes: clampStr(notes, 1000),
      ...(params.guestsCount?{guestsCount:params.guestsCount}:{}),
      rentalTerms: params.quotedThb && Number.isFinite(params.quotedThb) && params.quotedThb>0
        ? {...rentalTerms,quotedThb:params.quotedThb}:rentalTerms,
      ...(bookedUnit?.unitId && isValidIdFormat(bookedUnit.unitId) ? { unitId: bookedUnit.unitId } : {}),
      ...(relatedBookingId ? { relatedBookingId: sanitizeId(relatedBookingId) } : {}),
      calendarOwnership,
      protectionGuaranteeActive: true,
      partnerConfirmationSlaHours: slaHours,
      appliedCommissionPct: resolved.ratePct,
      commissionSource: resolved.source,
      verticalKey: resolved.verticalKey,
      platformCommission: commission,
      providerPayout,
      currencyCode: 'USD',
      ...(promoId ? { promoId: sanitizeId(promoId) } : {}),
      ...(safeDiscount > 0 ? { promoDiscountAmount: safeDiscount } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'invoices', invoiceId), {
      id: invoiceId,
      userId: uid,
      payeeId: complex.ownerId,
      clientName: clampStr(profile.name, 120, 'Member'),
      destinationId: complex.destinationId,
      amount: totalAmount,
      platformCommission: commission,
      providerPayout,
      appliedCommissionPct: resolved.ratePct,
      commissionSource: resolved.source,
      verticalKey: resolved.verticalKey,
      ...(complex.partnerId ? { partnerId: sanitizeId(complex.partnerId) } : {}),
      status: invoiceStatus,
      billingType: 'rental',
      referenceId: bookingId,
      dateCreated: today,
      dueDate: clampStr(checkInDate || today, 32),
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      ...(safeDiscount > 0 ? { discountAmount: safeDiscount } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid, 'private', 'profile'), {
      spend: increment(0),
      lifetimeValue: increment(0),
      escrowLocked: increment(0),
      lifecycleStagePerRole: {
        ...profile.lifecycleStagePerRole,
        expat: durationUnit === 'months' ? 'Active Long-Stay Lessee' : 'Resort Resident',
      },
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'crmLeads', sanitizeId(`lead_${uid}`)), {
      dealSize: increment(totalAmount),
      updatedAt: serverTimestamp(),
    });

    await stageInventoryLocks({
      reserved:params.bundleLine?.locks,
      batch,
      // Keyed by the stable unit id, so renaming a room category never splits its calendar.
      base: inventoryResourceId(complex.id, bookedUnit?.unitId ?? unitName),
      capacity,
      nights: nightsFor(checkInDate || today, safeCount, durationUnit),
      bookingId,
      userId: uid,
    });
    if (params.bundleLine) return params.bundleLine.stage(totalAmount);
    await batch.commit();
    await settleWithLedger(paymentReference);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bookings/${bookingId}`);
  }
}

export async function createPropertyPurchaseInquiry(params: {
  complex: PropertyComplex;
  unitName: string;
  salePrice: number;
  dealMode: 'buy_new' | 'buy_resale' | 'buy_assignment';
  notes?: string;
  profile: UnifiedUserProfile;
  userId: string;
  /** Links of the purchase chain; the deal keeps them so the path can be followed later. */
  unitId?: string;
  phaseId?: string;
  buildingId?: string;
  source?: string;
}, store = db): Promise<void> {
  await sdk();
  const { complex, unitName, salePrice, dealMode, notes, profile, userId } = params;
  const uid = sanitizeId(userId);
  const pending=await purchaseIntent(params);
  const {inquiryId,dealId}=pending;
  const safeBudget = salePrice;
  if (!Number.isFinite(safeBudget) || safeBudget <= 0) throw new Error('Missing purchase quote');

  try {
    await runTransaction(store, async batch => {
      const ref = doc(store, 'properties', complex.id);
      const project = (await batch.get(ref)).data();
      if (project?.approvalStatus !== 'approved' || project.ownerId !== complex.ownerId ||
          project.destinationId !== complex.destinationId ||
          (project.dealModes?.length && !project.dealModes.includes(dealMode))) {
        throw new Error('Project changed');
      }
      const isAssignment = dealMode === 'buy_assignment';
      if (isAssignment && !project.dealModes?.includes(dealMode)) throw Error('Assignment is not listed');
      const mixed = (project.dealModes ?? []).filter((m:string)=>m.startsWith('buy_')).length > 1;
      if (isAssignment || mixed) {
        if (!params.unitId || params.unitId.includes('/')) throw Error('Select a sale unit');
        // Reverse link keys are admin-only. Discover the public alias, then
        // re-read the link itself and its sale placement in this transaction.
        const aliases = project.destinationId === 'phuket'
          ? await getDocsFromServer(query(collection(store,'projectLinks'),where('propertyId','==',complex.id),limit(2)))
          : undefined;
        if (aliases && aliases.size > 1) throw Error('Ambiguous project link');
        const alias = aliases?.docs[0];
        const link = alias ? (await batch.get(alias.ref)).data() : undefined;
        if (alias && (link?.propertyId !== complex.id || link?.guideId !== alias.id)) throw Error('Project link changed');
        const registry = await batch.get(doc(store,'platformRegistries','projects_'+project.destinationId));
        const placements = registry.data()?.payload?.projects;
        const placement = placements?.[alias?.id ?? complex.id] ?? placements?.[complex.id];
        if (isAssignment && (project.handoverConfirmed || complex.handoverConfirmed || link?.completed ||
            project.newDevelopmentSpecs?.constructionStage === 'handover_ready' || placement?.operating)) {
          throw Error('Assignment unavailable after handover');
        }
        // Generated UnitOffer.kind uses a project-wide default on mixed
        // projects. Only an explicit per-unit placement identifies the channel.
        if (mixed && placement?.saleKinds?.[params.unitId] !== dealMode) throw Error('Sale channel changed');
      }
      // A simulator budget can vary. A specific unit quote must still match at commit.
      if (params.unitId) {
        const current = (await batch.get(doc(ref, 'unitTypes', params.unitId))).data();
        const unit = current ?? (params.source === 'project_summary' ? project.unitSummaries?.find((u: import('../types').PropertyUnitSummary) => u.unitId === params.unitId) : undefined);
        if (!(safeBudget>0) || !unit || (current && (current.propertyId !== complex.id || current.id !== params.unitId ||
            current.availabilityStatus !== 'available' ||
            (current.ownerId && current.ownerId !== project.ownerId) ||
            (params.phaseId && params.phaseId !== current.phaseId) ||
            (params.buildingId && params.buildingId !== current.buildingId))) ||
            unit.salePrice !== safeBudget || !(unit.availableCount > 0)) {
          throw new Error('Unit or price changed');
        }
      }
      batch.set(doc(store, 'investmentInquiries', inquiryId), { ...attribution(),
        id: inquiryId,
        userId: uid,
        propertyId: complex.id,
        propertyTitle: clampStr(`${complex.title} (${unitName})`, 160),
        propertyOwnerId: complex.ownerId,
        destinationId: complex.destinationId,
        clientName: clampStr(profile.name, 120, 'Buyer'),
        clientEmail: clampStr(profile.email, 160, 'buyer@example.com'),
        customBudget: safeBudget,
        // Required by the rules. Zero means the owner gave no figure; never invent one.
        occupancyProjection: complex.occupancyRate || 0,
        adrProjection: complex.adr || 0,
        status: 'new',
        notes: clampStr(
          `[${dealMode === 'buy_new' ? 'Primary / Off-Plan' : dealMode === 'buy_assignment' ? 'Assignment' : 'Secondary / Resale'}] ${notes || ''}`,
          1000
        ),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(store, 'crmLeads', sanitizeId(`lead_${uid}`)), {
        role: 'investor',
        lifecycleStage: 'prospect_investor',
        dealSize: increment(safeBudget),
        updatedAt: serverTimestamp(),
      });

      // The deal carries the whole chain (developer → project → phase → building → unit → buyer).

      const dealBody = buildDealBody(
        dealId,
        {
          userId: uid,
          destinationId: complex.destinationId,
          dealMode,
          projectId: complex.id,
          projectCode: complex.propertyCode,
          projectTitle: complex.title,
          ownerId: complex.ownerId,
          developerId: complex.newDevelopmentSpecs?.developerId || complex.developerId,
          phaseId: params.phaseId,
          buildingId: params.buildingId,
          unitId: params.unitId,
          unitName,
          clientName: profile.name,
          clientEmail: profile.email,
          clientPhone: profile.phone,
          budgetUsd: safeBudget,
          source: params.source || 'project_page',
          notes,
          inquiryId,
        },
        new Date().toISOString()
      );
      batch.set(doc(store, 'deals', dealId), { ...attribution(), ...dealBody, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });

    });
    pending.complete();
    track('enquiry_submit', { kind: 'purchase' });
  } catch (err) {
    // Missing documents cannot be read by guests. A retry of the same atomic
    // create cannot overwrite createdAt. Accept only a matching committed pair.
    const prior = await Promise.all([
      getDocFromServer(doc(store,'investmentInquiries',inquiryId)),
      getDocFromServer(doc(store,'deals',dealId)),
    ]).catch(()=>null);
    if(prior && samePurchase(params,inquiryId,prior[0].data(),prior[1].data())){
      pending.complete();
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, `investmentInquiries/${inquiryId}`);
  }
}

// --- 13. EXTENSIBLE CATALOG VERTICALS & UNIFIED OFFERINGS ---
export async function fetchCatalogVerticals(isAdmin = false): Promise<CatalogVertical[]> {
  await sdk();
  try {
    const rows = await getAllPages<CatalogVertical>('catalogVerticals',
      ...(isAdmin ? [] : [where('isActive', '==', true)]));
    return rows.map(row => row.data)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'catalogVerticals');
  }
}

export async function upsertCatalogVertical(vertical: CatalogVertical): Promise<void> {
  await sdk();
  const verticalId = sanitizeId(vertical.id || vertical.slug);
  const slug = sanitizeId(vertical.slug || verticalId);
  try {
    const ref=doc(db,'catalogVerticals',verticalId);
    const version=(vertical as CatalogVertical & {updatedAt?:{isEqual(other:unknown):boolean}}).updatedAt;
    const payload = {
      id: verticalId,
      slug,
      title: clampStr(vertical.title, 100),
      titleRu: vertical.titleRu?.trim().slice(0,120) || '',
      group: vertical.group,
      description: clampStr(vertical.description, 600, 'Extensible platform vertical'),
      ...(vertical.descriptionRu
        ? { descriptionRu: clampStr(vertical.descriptionRu, 600) }
        : {}),
      commissionRate: Math.min(0.5, Math.max(0, Number(vertical.commissionRate ?? 0.12))),
      slaMinutes: Math.min(10080, Math.max(1, Number(vertical.slaMinutes) || 30)),
      subcategories: (vertical.subcategories || [])
        .map((s) => clampStr(s, 60))
        .filter(Boolean)
        .slice(0, 15),
      attributeSchema: (vertical.attributeSchema || []).slice(0, 8),
      isActive: Boolean(vertical.isActive),
      sortOrder: Math.min(999, Math.max(0, Number(vertical.sortOrder ?? 10))),
      updatedAt: serverTimestamp(),
    };

    await runTransaction(db,async tx=>{
      const existing=await tx.get(ref);
      if(existing.exists()){
        if(!version?.isEqual(existing.get('updatedAt'))||existing.get('group')!==vertical.group
          || existing.get('subcategories').some((key:string)=>!payload.subcategories.includes(key)))
          throw Error('Catalog changed. Refresh before editing.');
        tx.update(ref,payload);
      }else{
        if(version)throw Error('Vertical no longer exists');
        tx.set(ref,{...payload,createdAt:serverTimestamp()});
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `catalogVerticals/${verticalId}`);
  }
}

export async function fetchCatalogOfferings(
  uid?: string,
  isAdmin = false
): Promise<CatalogOffering[]> {
  await sdk();
  try {
    return await fetchListed<CatalogOffering>('catalogOfferings', uid, isAdmin);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'catalogOfferings');
  }
}

export async function createCatalogOffering(
  input: Omit<CatalogOffering, 'id' | 'ownerId' | 'approvalStatus' | 'image'> & { image?: string },
  userId: string,
  isAdmin: boolean,
  reviewOnly = false
): Promise<string> {
  await sdk();
  if (!Number.isFinite(input.priceAmount) || input.priceAmount <= 0 || input.priceAmount > 1000000) throw Error('invalid-price');
  const capacity = input.capacity ?? 4;
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) throw Error('invalid-capacity');
  const offeringId = `off_${doc(collection(db, 'catalogOfferings')).id}`;
  const uid = sanitizeId(userId);
  try {
    await runTransaction(db, async transaction => {
      const category = await transaction.get(doc(db, 'catalogVerticals', input.verticalId));
      if (!category.exists() || category.get('isActive') !== true || !experienceCategories(category.data() as CatalogVertical).includes(clampStr(input.subcategory,80,'Featured'))) throw Error('inactive-category');
      transaction.set(doc(db, 'catalogOfferings', offeringId), {
        ...(input.offerType ? {offerType:input.offerType} : {}),
        id: offeringId,
        destinationId: sanitizeId(input.destinationId),
        verticalId: sanitizeId(input.verticalId),
        subcategory: clampStr(input.subcategory, 80, 'Featured'),
        title: clampStr(input.title, 160),
        area: clampStr(input.area, 80, 'Phuket'),
        pricingUnit: input.pricingUnit,
        priceAmount: input.priceAmount,
        durationLabel: clampStr(input.durationLabel, 60, '2 Hours'),
        capacity,
        highlights: (input.highlights || []).slice(0, 10).map((h) => clampStr(h, 80)),
        customAttributes: input.customAttributes || {},
        managedByInHouseTeam: isAdmin ? Boolean(input.managedByInHouseTeam) : false,
        image: listingImage(input.image) || `local://${offeringId}`,
        description: clampStr(input.description, 2000, 'Curated offering'),
        ownerId: uid,
        approvalStatus: isAdmin && !reviewOnly ? 'approved' : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    return offeringId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `catalogOfferings/${offeringId}`);
  }
}

export async function bookCatalogOffering(params: {
    childrenCount?:number; childUsd?:number; childMaxAge?:number;
  bundleLine?: import('../domain/bundle').BundleLine;
  offering: CatalogOffering;
  vertical?: CatalogVertical;
  quantity: number;
  scheduledDate: string;
  notes?: string;
  deliveryPoint?: DeliveryPoint;
  relatedBookingId?: string;
  profile: UnifiedUserProfile;
  userId: string;
  commissionsRegistry?: CanonicalCommissionsRegistry;
  partnerAccount?: PartnerAccount | null;
  paymentMethod?: PaymentMethodId;
  paymentReference?: string;
  receiptNumber?: string;
  promoCode?: string;
  discountAmount?: number;
}): Promise<void> {
  await sdk();
  const {
    offering,
    vertical,
    quantity,
    scheduledDate,
    notes,
    relatedBookingId,
    profile,
    userId,
    commissionsRegistry,
    partnerAccount,
    paymentMethod = 'card',
    paymentReference,
    receiptNumber,
    promoCode,
    discountAmount = 0,
  } = params;
  const delivery = deliveryFields(params.deliveryPoint);
  const uid = sanitizeId(userId);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 60 ||
      !Number.isFinite(offering.priceAmount) || offering.priceAmount <= 0) throw new Error('Invalid quantity or price');
  const qty = quantity;
  let grossAmount = Math.round(offering.priceAmount * qty);
  if(params.childrenCount!==undefined){
    if(vertical?.group==='services'||params.bundleLine)throw Error('Unsupported family order')
    const config=(await getDocFromServer(doc(db,'platformRegistries','tour_programs_'+offering.destinationId))).data()?.payload?.programs?.[offering.id]
    const amount=childTotal(offering,qty,params.childrenCount,config)
    if(!amount||config?.childUsd!==params.childUsd||config?.maxAge!==params.childMaxAge)throw Error('Child tariff changed')
    grossAmount=amount
  }
  const safeDiscount = Math.min(Math.max(0, Math.round(discountAmount)), Math.max(0, grossAmount - 1));
  const totalAmount = Math.max(1, grossAmount - safeDiscount);
  const isServiceTrack = vertical?.group === 'services';
  const verticalKey = isServiceTrack ? 'local_service' : 'experience_charter';
  const resolved = resolveCommission({
    grossAmount: totalAmount,
    verticalKey,
    listingOverridePct: offering.commissionOverridePct,
    categoryPct: categoryCommissionPct(vertical?.commissionRate),
    partnerAccount,
    commissionsRegistry,
  });
  const commission = resolved.platformCommissionAmount;
  const providerPayout = resolved.providerPayoutAmount;
  const calendarOwnership = getEffectiveCalendarOwnership(offering);
  const slaHours =
    offering.partnerConfirmationSlaHours ||
    commissionsRegistry?.defaultPartnerSlaHours ||
    4;
  const today = new Date().toISOString().split('T')[0];
  await checkSupplierAvailability(offering.id, scheduledDate || today);
  const key = params.bundleLine?.key ?? (isServiceTrack
    ? await serviceLineKey(uid, 'offering', offering.id, offering.ownerId, paymentMethod, paymentReference)
    : crypto.randomUUID());
  const invoiceId = `inv_${key}`;
  // The browser only creates reservations. Server settlement is the sole escrow writer.
  const invoiceStatus: Invoice['status'] = 'unpaid';

  try {
    const batch = params.bundleLine?.batch ?? writeBatch(db);
    let referenceId = '';

    if (isServiceTrack) {
      referenceId = `tix_${key}`;
      batch.set(doc(db, 'serviceTickets', referenceId), { ...attribution(),
        id: referenceId,
        userId: uid,
        providerId: offering.id,
        quantity: qty,
        providerOwnerId: offering.ownerId,
        providerName: clampStr(offering.title, 160),
        destinationId: offering.destinationId,
        category: clampStr(offering.subcategory, 40),
        clientName: clampStr(profile.name, 120, 'Member'),
        status: 'pending',
        dateScheduled: clampStr(scheduledDate || today, 32),
        price: totalAmount,
        ...delivery,
        notes: clampStr(notes, 1000),
        ...(relatedBookingId ? { relatedBookingId: sanitizeId(relatedBookingId) } : {}),
        paymentMethod,
        ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
        ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
        ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
        ...(safeDiscount > 0 ? { discountAmount: safeDiscount } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      referenceId = sanitizeId(`expbk_${key}`);
      const privateTrip = offering.verticalId === 'sea_programs' && offering.pricingUnit === 'per_trip';
      if (privateTrip && !scheduledDate) throw new Error('Select a trip date');
      if (vertical?.group === 'mobility' || privateTrip) {
        await stageInventoryLocks({
      reserved:params.bundleLine?.locks,
          batch, base: inventoryResourceId(offering.id),
          nights: nightsFor(scheduledDate || today,
            ['per_day','monthly'].includes(offering.pricingUnit) ? qty : 1,
            offering.pricingUnit === 'monthly' ? 'months' : 'days'),
          bookingId: referenceId, userId: uid,
        });
      }
      batch.set(doc(db, 'bookings', referenceId), { ...attribution(),
        id: referenceId,
        userId: uid,
        stayId: offering.id,
        stayTitle: clampStr(offering.title, 160),
        stayOwnerId: offering.ownerId,
        destinationId: offering.destinationId,
        clientName: clampStr(profile.name, 120, 'Member'),
        clientEmail: clampStr(profile.email, 160, 'member@example.com'),
        durationMonths: qty,
        durationUnit: 'days',
        monthlyRate: offering.priceAmount,
        ...(offering.pricingUnit==='per_person'?{guestsCount:qty}:{}),
        ...(params.childrenCount?{childrenCount:params.childrenCount,childUsd:params.childUsd,childMaxAge:params.childMaxAge}:{}),
        totalAmount,
        status: 'pending',
        checkInDate: clampStr(scheduledDate || today, 32),
        ...delivery,
        notes: clampStr(notes, 1000),
        ...(relatedBookingId ? { relatedBookingId: sanitizeId(relatedBookingId) } : {}),
        calendarOwnership,
        protectionGuaranteeActive: true,
        partnerConfirmationSlaHours: slaHours,
        appliedCommissionPct: resolved.ratePct,
        commissionSource: resolved.source,
        verticalKey: resolved.verticalKey,
        platformCommission: commission,
        providerPayout,
        currencyCode: 'USD',
        paymentMethod,
        ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
        ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
        ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
        ...(safeDiscount > 0 ? { promoDiscountAmount: safeDiscount } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'crmLeads', sanitizeId(`lead_${uid}`)), {
        dealSize: increment(totalAmount),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'invoices', invoiceId), {
      id: invoiceId,
      userId: uid,
      payeeId: offering.ownerId,
      clientName: clampStr(profile.name, 120, 'Member'),
      destinationId: offering.destinationId,
      amount: totalAmount,
      platformCommission: commission,
      providerPayout,
      appliedCommissionPct: resolved.ratePct,
      commissionSource: resolved.source,
      verticalKey: resolved.verticalKey,
      ...(offering.partnerId ? { partnerId: sanitizeId(offering.partnerId) } : {}),
      status: invoiceStatus,
      billingType: isServiceTrack ? 'service' : 'rental',
      referenceId,
      dateCreated: today,
      dueDate: clampStr(scheduledDate || today, 32),
      paymentMethod,
      ...(paymentReference ? { paymentReference: clampStr(paymentReference, 128) } : {}),
      ...(receiptNumber ? { receiptNumber: clampStr(receiptNumber, 64) } : {}),
      ...(promoCode ? { promoCode: clampStr(promoCode, 32) } : {}),
      ...(safeDiscount > 0 ? { discountAmount: safeDiscount } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.bundleLine) return params.bundleLine.stage(totalAmount);
    await batch.commit();
    await settleWithLedger(paymentReference);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `catalogOfferings/book/${offering.id}`);
  }
}

// --- 14. 40+ LOCAL STAFF ROSTER & 24/7 EMERGENCY LINE DISPATCH ---
export async function fetchStaffRoster(): Promise<StaffMember[]> {
  await sdk();
  try {
    return (await getAllPages<StaffMember>('staffRoster')).map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffRoster');
  }
}

export async function updateStaffShiftStatus(
  staffId: string,
  shiftStatus: StaffMember['shiftStatus']
): Promise<void> {
  await sdk();
  try {
    await updateDoc(doc(db, 'staffRoster', sanitizeId(staffId)), {
      shiftStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staffRoster/${staffId}`);
  }
}

export async function fetchEmergencyRequests(
  uid?: string,
  isAdmin = false
): Promise<EmergencyRequest[]> {
  await sdk();
  if (!uid) return [];
  try {
    const rows = await getAllPages<EmergencyRequest>(
      'emergencyRequests', ...(isAdmin ? [] : [where('userId', '==', uid)])
    );
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyRequests');
  }
}

export async function createEmergencyRequest(params: {
  userId: string;
  destinationId: string;
  clientName: string;
  contactPhone: string;
  category: EmergencyRequest['category'];
  urgency: EmergencyRequest['urgency'];
  locationText: string;
  relatedBookingId?: string;
  description: string;
}): Promise<string> {
  await sdk();
  const uid = sanitizeId(params.userId);
  const sosId = `sos_${doc(collection(db, 'emergencyRequests')).id}`;
  const slaTargetMinutes =
    params.urgency === 'critical' ? 10 : params.urgency === 'high' ? 15 : 30;

  try {
    await setDoc(doc(db, 'emergencyRequests', sosId), {
      id: sosId,
      userId: uid,
      destinationId: sanitizeId(params.destinationId),
      clientName: clampStr(params.clientName, 120, 'Member'),
      contactPhone: clampStr(params.contactPhone, 60, 'On-File'),
      category: params.category,
      urgency: params.urgency,
      locationText: clampStr(params.locationText, 240),
      ...(params.relatedBookingId
        ? { relatedBookingId: clampStr(params.relatedBookingId, 128) }
        : {}),
      description: clampStr(params.description, 1500),
      status: 'new',
      slaTargetMinutes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return sosId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `emergencyRequests/${sosId}`);
  }
}

export async function dispatchEmergencyRequest(params: {
  sosId: string;
  status: EmergencyRequest['status'];
  assignedStaff?: StaffMember;
  dispatchNotes?: string;
}): Promise<void> {
  await sdk();
  const { sosId, status, assignedStaff, dispatchNotes } = params;
  try {
    const patch: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (assignedStaff) {
      patch.assignedStaffId = assignedStaff.id;
      patch.assignedStaffName = clampStr(assignedStaff.name, 120);
      patch.slaTargetMinutes = assignedStaff.responseSlaMinutes;
    }
    if (dispatchNotes !== undefined) {
      patch.dispatchNotes = clampStr(dispatchNotes, 1000);
    }
    const ref = doc(db, 'emergencyRequests', sanitizeId(sosId));
    await runTransaction(db, async (tx) => {
      const current = (await tx.get(ref)).data();
      if (!current || ['resolved', 'cancelled'].includes(current.status)) {
        throw new Error('Emergency request closed');
      }
      tx.update(ref, patch);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyRequests/${sosId}`);
  }
}

export async function cancelOwnEmergencyRequest(sosId: string): Promise<void> {
  await sdk();
  try {
    await updateDoc(doc(db, 'emergencyRequests', sanitizeId(sosId)), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyRequests/${sosId}`);
  }
}

// --- 15. CUSTOMER ENQUIRIES & 2-WAY DIALOGUE ---
export async function fetchCustomerEnquiries(
  uid?: string,
  isAdmin = false
): Promise<CustomerEnquiry[]> {
  await sdk();
  if (!uid) return [];
  try {
    if (isAdmin) {
      const snap = await getDocsFromServer(query(collection(db, 'enquiries')));
      return snap.docs.map((d) => d.data() as CustomerEnquiry);
    }
    const [ownSnap, targetSnap] = await Promise.all([
      getDocsFromServer(query(collection(db, 'enquiries'), where('userId', '==', uid))),
      getDocsFromServer(query(collection(db, 'enquiries'), where('targetOwnerId', '==', uid))),
    ]);
    const map = new Map<string, CustomerEnquiry>();
    ownSnap.docs.forEach((d) => map.set(d.id, d.data() as CustomerEnquiry));
    targetSnap.docs.forEach((d) => map.set(d.id, d.data() as CustomerEnquiry));
    return Array.from(map.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'enquiries');
  }
}

export async function createCustomerEnquiry(params: {
  experienceParty?: CustomerEnquiry['experienceParty'];
  buyerBrief?: import('../domain/buyerBrief').PurchaseBrief;
  intentId?: string;
  userId: string;
  destinationId: string;
  enquiryType: EnquiryType;
  subjectTitle: string;
  propertyId?: string;
  propertyCode?: string;
  unitName?: string;
  serviceId?: string;
  situationCategory?: string;
  urgency?: 'urgent' | 'planned' | 'relocation';
  relatedBookingId?: string;
  targetOwnerId?: string;
  partnerId?: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  checkInDate?: string;
  checkOutDate?: string;
  guests?: number;
  message: string;
}): Promise<string> {
  await sdk();
  const uid = sanitizeId(params.userId);
  // A private buying brief is staff-only. Reject a misaddressed submission
  // before creating a second operation key or recording any customer details.
  if (params.buyerBrief && params.targetOwnerId != null) {
    throw Object.assign(new Error('Private buyer briefs cannot be sent to a supplier.'), {code:'permission-denied'});
  }

  // Repeated submits share a document. Callers can opt into a fresh, distinct intent.
  // Optional fields disappear during JSON restore. Keep the same operation key
  // when retrying a restored request in another locale.
  const key = await fingerprint(Object.entries(params)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b, 'en')));
  const pending = operation(key);
  const enquiryId = 'enq_' + await fingerprint([key, params.intentId || pending.id]);
  const ref = doc(db, 'enquiries', enquiryId);
  const createdAtText = new Date().toISOString().split('T')[0];
  const target = enquiryTarget(params.enquiryType, params.targetOwnerId);
  const initialMsgText = clampStr(params.message, 2000, 'Requesting details');
  const initialMessage: EnquiryMessage = {
    senderRole: 'client',
    senderName: clampStr(params.clientName, 120, 'Guest'),
    text: initialMsgText,
    sentAtText: createdAtText,
  };

  try {
    await setDoc(ref, {
      id: enquiryId,
      ...attribution(),
      userId: uid,
      destinationId: sanitizeId(params.destinationId),
      enquiryType: params.enquiryType,
      ...(params.buyerBrief ? {buyerBrief:params.buyerBrief} : {}),
      ...(params.experienceParty ? {experienceParty:params.experienceParty} : {}),
      subjectTitle: clampStr(params.subjectTitle, 200, 'Platform Enquiry'),
      ...(params.propertyId ? { propertyId: clampStr(params.propertyId, 128) } : {}),
      ...(params.propertyCode ? { propertyCode: clampStr(params.propertyCode, 40) } : {}),
      ...(params.unitName ? { unitName: clampStr(params.unitName, 140) } : {}),
      ...(params.serviceId ? { serviceId: clampStr(params.serviceId, 128) } : {}),
      ...(params.situationCategory
        ? { situationCategory: clampStr(params.situationCategory, 60) }
        : {}),
      ...(params.urgency ? { urgency: params.urgency } : {}),
      ...(params.relatedBookingId
        ? { relatedBookingId: sanitizeId(params.relatedBookingId) }
        : {}),
      ...(target ? { targetOwnerId: sanitizeId(target) } : {}),
      ...(params.partnerId ? { partnerId: sanitizeId(params.partnerId) } : {}),
      clientName: clampStr(params.clientName, 120, 'Guest'),
      clientEmail: clampStr(params.clientEmail, 160, 'guest@example.com'),
      clientPhone: clampStr(params.clientPhone, 60),
      ...(params.checkInDate ? { checkInDate: clampStr(params.checkInDate, 32) } : {}),
      ...(params.checkOutDate ? { checkOutDate: clampStr(params.checkOutDate, 32) } : {}),
      ...(params.guests && params.guests >= 1
        ? { guests: Math.min(100, Math.max(1, Math.round(params.guests))) }
        : {}),
      message: initialMsgText,
      messages: [initialMessage],
      recipientEmail: ADMIN_CONTACT_EMAIL,
      recipientWhatsApp: ADMIN_WHATSAPP_DISPLAY,
      status: 'new',
      createdAtText,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pending.complete();
    track('enquiry_submit', { kind: params.enquiryType, destination: params.destinationId });
    return enquiryId;
  } catch (err) {
    // Firestore rules reject replacement of createdAt and messages. Confirm the
    // original commit on a retry without overwriting a reply or reopening a case.
    const prior = await getDocFromServer(ref).catch(() => null);
    if (prior?.exists() && prior.data().userId === uid) {
      pending.complete();
      return enquiryId;
    }
    handleFirestoreError(err, OperationType.CREATE, `enquiries/${enquiryId}`);
  }
}

export async function replyToCustomerEnquiry(params: {
  enquiryId: string;
  status: CustomerEnquiry['status'];
  adminReply?: string;
  reviewed?: CustomerEnquiry;
}): Promise<void> {
  await sdk();
  const cleanId = sanitizeId(params.enquiryId);
  try {
    const ref = doc(db, 'enquiries', cleanId);
    const text = clampStr(params.adminReply, 2000);
    if (text) {
      await commitCrmReply(ref, {
        senderRole: 'admin',
        senderName: 'Concierge',
        text,
        sentAtText: new Date().toISOString().split('T')[0],
      }, params.status, params.reviewed);
      return;
    }
    await runTransaction(db, async (tx) => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists() || !params.reviewed) throw new Error('Review the enquiry first');
      const patch = conversationStatus(snapshot.data() as CustomerEnquiry, params.reviewed, params.status);
      tx.update(ref, { ...patch, updatedAt: serverTimestamp() });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `enquiries/${cleanId}`);
  }
}

export async function appendEnquiryMessage(params: {
  enquiryId: string;
  senderRole: 'client' | 'admin' | 'partner';
  senderName: string;
  text: string;
  nextStatus?: CustomerEnquiry['status'];
  attachments?: Array<{ name: string; url: string }>;
}): Promise<void> {
  await sdk();
  const cleanId = sanitizeId(params.enquiryId);
  const cleanText = clampStr(params.text, 1000);
  const attachments = (params.attachments || [])
    .filter((a) => /^https:\/\/firebasestorage\.googleapis\.com\//.test(a.url))
    .slice(0, 5)
    .map((a) => ({ name: clampStr(a.name, 160, 'file'), url: clampStr(a.url, 1000) }));
  try {
    await commitCrmReply(doc(db, 'enquiries', cleanId), {
      senderRole: params.senderRole,
      senderName: clampStr(params.senderName, 120, 'Member'),
      text: cleanText,
      sentAtText: new Date().toISOString().split('T')[0],
      ...(attachments.length ? { attachments } : {}),
    }, params.nextStatus);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `enquiries/${cleanId}`);
  }
}

// --- 16. CANONICAL MASTER REGISTRIES (Currencies, Taxonomies, Commissions) ---
export async function fetchPlatformRegistries(): Promise<PlatformRegistriesState> {
  await sdk();
  const defaults = buildDefaultPlatformRegistries();
  const [curResult,taxResult,comResult] = await Promise.allSettled([
    getDocFromServer(doc(db, 'platformRegistries', 'currencies')),
    getDocFromServer(doc(db, 'platformRegistries', 'taxonomies')),
    getDocFromServer(doc(db, 'platformRegistries', 'commissions')),
  ]);
  const curSnap=curResult.status==='fulfilled'?curResult.value:undefined;
  const taxSnap=taxResult.status==='fulfilled'?taxResult.value:undefined;
  const comSnap=comResult.status==='fulfilled'?comResult.value:undefined;
  // Missing/unavailable is different from explicitly empty. Keep the legacy display
  // defaults only for a missing field, and expose failed verification to creation forms.
  const rawTax=taxSnap?.data()?.payload as Partial<CanonicalTaxonomiesRegistry>|undefined;
  const serviceCategoriesSource=taxResult.status==='rejected'?'unavailable':serviceCategoriesFromPayload(rawTax).source;
  const taxonomies={...defaults.taxonomies,...rawTax};
  // The registry editor preserves unsupported legacy IDs for inspection; consumers
  // limit creation to the existing stable commerce schema.
  if(!Array.isArray(taxonomies.serviceCategories))taxonomies.serviceCategories=[];
  const currencies=curSnap?.exists()?normalizeCanonicalCurrencies(curSnap.data()?.items as CanonicalCurrencyEntry[]):defaults.currencies;
  const commissions=comSnap?.exists()?{
    ...defaults.commissions,...(comSnap.data()?.payload as Partial<CanonicalCommissionsRegistry>),
    verticalDefaults:{...defaults.commissions.verticalDefaults,...((comSnap.data()?.payload as Partial<CanonicalCommissionsRegistry>)?.verticalDefaults||{})}
  }:defaults.commissions;
  const currenciesSource=curResult.status==='rejected'?'unavailable':curSnap?.exists()&&curSnap.data()?.items!==undefined?'stored':'missing';
  const commissionsSource=comResult.status==='rejected'?'unavailable':comSnap?.exists()&&comSnap.data()?.payload!==undefined?'stored':'missing';
  return {currencies,taxonomies,commissions,currenciesSource,serviceCategoriesSource,commissionsSource};
}

export async function saveCanonicalCurrenciesRegistry(
  items: CanonicalCurrencyEntry[]
): Promise<void> {
  await sdk();
  const normalized = normalizeCanonicalCurrencies(items).slice(0, 20);
  try {
    await setDoc(doc(db, 'platformRegistries', 'currencies'), {
      id: 'currencies',
      registryType: 'currencies',
      items: normalized,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformRegistries/currencies');
  }
}

export async function saveCanonicalTaxonomiesRegistry(
  payload: CanonicalTaxonomiesRegistry
): Promise<void> {
  await sdk();
  try {
    await setDoc(doc(db, 'platformRegistries', 'taxonomies'), {
      id: 'taxonomies',
      registryType: 'taxonomies',
      payload: {
        propertyClasses: (payload.propertyClasses || []).slice(0, 20),
        projectAmenities: (payload.projectAmenities || [])
          .map((a) => clampStr(a, 80))
          .filter(Boolean)
          .slice(0, 40),
        unitAmenities: (payload.unitAmenities || [])
          .map((a) => clampStr(a, 80))
          .filter(Boolean)
          .slice(0, 40),
        serviceCategories: (payload.serviceCategories || []).slice(0, 20),
        protectionHighlights: (payload.protectionHighlights || []).slice(0, 6),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformRegistries/taxonomies');
  }
}

export async function saveCanonicalCommissionsRegistry(
  payload: CanonicalCommissionsRegistry
): Promise<void> {
  await sdk();
  try {
    await setDoc(doc(db, 'platformRegistries', 'commissions'), {
      id: 'commissions',
      registryType: 'commissions',
      payload: {
        verticalDefaults: {
          short_term_rental: Math.min(50, Math.max(0, Number(payload.verticalDefaults.short_term_rental) || 0)),
          long_term_rental: Math.min(50, Math.max(0, Number(payload.verticalDefaults.long_term_rental) || 0)),
          property_sale: Math.min(50, Math.max(0, Number(payload.verticalDefaults.property_sale) || 0)),
          local_service: Math.min(50, Math.max(0, Number(payload.verticalDefaults.local_service) || 0)),
          experience_charter: Math.min(50, Math.max(0, Number(payload.verticalDefaults.experience_charter) || 0)),
        },
        defaultPartnerSlaHours: Math.min(72, Math.max(1, Math.round(payload.defaultPartnerSlaHours || 4))),
        backupAlternativeGuaranteeHours: Math.min(72, Math.max(1, Math.round(payload.backupAlternativeGuaranteeHours || 6))),
        escrowHoldPolicyEn: clampStr(payload.escrowHoldPolicyEn, 600),
        escrowHoldPolicyRu: clampStr(payload.escrowHoldPolicyRu, 600),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformRegistries/commissions');
  }
}

// --- 17. PARTNER ACQUISITION, APPROVALS & PARTNER CRM ---
export async function fetchPartnerAccounts(
  uid?: string,
  isAdmin = false
): Promise<PartnerAccount[]> {
  await sdk();
  if (!uid) return [];
  try {
    const rows = await getAllPages<PartnerAccount>('partnerAccounts',
      ...(isAdmin ? [] : [where('userId', '==', uid)]));
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'partnerAccounts');
  }
}

import {catalogTrack,charterTrack} from '../domain/partnerScope';
import {partnerCapability,partnerKey,normalizedCompany,verifyDecision} from '../domain/partnerQueue';


export async function partnerStaffNote(id:string){
  await sdk();
 const snap=await getDocFromServer(doc(db,'partnerAccounts',sanitizeId(id),'staffNotes','review'));
 return snap.exists()?String(snap.get('text')):'';
}

export async function submitPartnerApplication(params: {
  userId: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  whatsapp?: string;
  destinationId: string;
  districtsServed: string[];
  track: PartnerAccount['track'];
  calendarPreference: PartnerAccount['calendarPreference'];
  portfolioSummary: string;
  unitOrServiceCount: number;
}): Promise<string> {
  await sdk();
  const uid = sanitizeId(params.userId);
  const application = {
      userId: uid,
      companyName: clampStr(params.companyName, 160, 'Partner Studio'),
      contactName: clampStr(params.contactName, 120, 'Partner'),
      email: clampStr(params.email, 160, 'partner@example.com'),
      phone: clampStr(params.phone, 60, 'On-File'),
      ...(params.whatsapp ? { whatsapp: clampStr(params.whatsapp, 60) } : {}),
      destinationId: sanitizeId(params.destinationId),
      districtsServed: (params.districtsServed || [])
        .map((d) => clampStr(d, 60))
        .filter(Boolean)
        .slice(0, 15).sort(),
      track: params.track,
      calendarPreference: params.calendarPreference,
      portfolioSummary: clampStr(params.portfolioSummary, 1500, 'Partner portfolio'),
      unitOrServiceCount: Math.min(5000, Math.max(1, Math.round(params.unitOrServiceCount || 1))),
  };
  // Company identity survives edits and retries across tabs. Include legacy IDs
  // in the check and allow a new attempt only after a rejection.
  const company = normalizedCompany(application.companyName);
  const matching = (await getDocsFromServer(query(collection(db,'partnerAccounts'),where('userId','==',uid)))).docs
    .filter(row => partnerKey(row.data() as PartnerAccount)===partnerKey(application));
  const active = matching.find(row=>row.get('status')!=='rejected');
  const partnerId = active?.id ?? 'prt_' + await fingerprint([uid,application.destinationId,partnerCapability(application),company,matching.length]);
  const ref = doc(db, 'partnerAccounts', partnerId);
  const enquiryId = 'enq_' + partnerId;
  const enquiry = doc(db,'enquiries',enquiryId);
  try {
    if(active) throw new Error('partner-already-reviewed');
    const batch=writeBatch(db);
    batch.set(enquiry,{
      id:enquiryId,userId:uid,partnerId,destinationId:application.destinationId,
      enquiryType:'partner_application',subjectTitle:application.companyName,
      clientName:application.contactName,clientEmail:application.email,clientPhone:application.phone,
      message:application.portfolioSummary,status:'new',
      recipientEmail:ADMIN_CONTACT_EMAIL,recipientWhatsApp:ADMIN_WHATSAPP_DISPLAY,
      createdAt:serverTimestamp(),updatedAt:serverTimestamp(),
    });
    batch.set(ref, {
      ...application,
      id: partnerId,
      status: 'pending',
      verificationTier: 'pending_review',
      createdAtText: new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return partnerId;
  } catch (err) {
    // Reading a missing partner account is intentionally denied. Only an
    // authoritative, identical, pending record counts as a successful retry.
    const prior = (await getDocFromServer(ref).catch(() => null))?.data();
    if (prior && prior.userId === uid) {
      if (prior.status === 'pending' && Object.entries(application).every(
        ([key, value]) => JSON.stringify(prior[key]) === JSON.stringify(value)
      ) && (await getDocFromServer(enquiry).catch(()=>null))?.get('partnerId')===partnerId) return partnerId;
      throw new Error('partner-already-reviewed');
    }
    handleFirestoreError(err, OperationType.CREATE, `partnerAccounts/${partnerId}`);
  }
}

export interface ListingAssignment {
  collection: 'properties' | 'catalogOfferings' | 'serviceProviders' | 'stays' | 'charters';
  id: string;
  expectedOwnerId?: string;
}

export async function updatePartnerAccountAdmin(params: {
  partnerId: string;
  status: PartnerAccount['status'];
  verificationTier: PartnerAccount['verificationTier'];
  commissionOverridePct?: number | null;
  expectedRevision?: string;
  staffNote?: string;
  adminNotes?: string;
  /** Listings handed to the partner on approval: enquiries and bookings then route to them. */
  assignListings?: ListingAssignment[];
}): Promise<void> {
  await sdk();
  const cleanId = sanitizeId(params.partnerId);
  try {
    const partnerRef = doc(db, 'partnerAccounts', cleanId);
    await runTransaction(db, async batch => {
      const partnerSnap = await batch.get(partnerRef);
      if (!partnerSnap.exists()) throw new Error('missing partner');
      const account = partnerSnap.data() as PartnerAccount;
      verifyDecision(account,params.status,params.expectedRevision);
      // Only new partner admissions have the paired CRM thread. Read before writing.
      const inboxRef = doc(db,'enquiries','enq_'+cleanId);
      const inbox = account.status==='pending' && /^prt_[0-9a-f]{64}$/.test(cleanId)
        ? await batch.get(inboxRef) : undefined;
      if(inbox?.exists()&&(inbox.get('partnerId')!==cleanId||inbox.get('userId')!==account.userId||
        inbox.get('destinationId')!==account.destinationId||inbox.get('enquiryType')!=='partner_application'))
        throw Error('invalid partner enquiry');
      const assignments = params.assignListings || [];
      if (assignments.length > 100) throw new Error('too many assignments');
      const charters = assignments.filter(item => item.collection === 'charters');
      if (charters.length) {
        if (params.status !== 'approved' || !params.expectedRevision) throw Error('invalid charter review');
        if (new Set(charters.map(item => item.id)).size !== charters.length) throw Error('duplicate charter');
      }
      const targetCollections = account.track==='property_owner'?['properties']:
        account.track==='service_provider'?['serviceProviders','catalogOfferings']:['catalogOfferings'];
      const targetUid = sanitizeId(account.userId);
      const profRef = doc(db, 'users', targetUid, 'private', 'profile');
      const note = doc(db, 'users', targetUid, 'notifications', `partner_${cleanId}_approved`);
      const approved = params.status === 'approved';
      const profSnap = approved ? await batch.get(profRef) : null;
      const notify = approved && account.status !== 'approved' && !(await batch.get(note)).exists();
      if (approved) {
        for (const item of assignments) {
          if ((item.collection !== 'charters' && !targetCollections.includes(item.collection)) ||
            item.id !== sanitizeId(item.id)) throw new Error('wrong market');
          const listing = await batch.get(doc(db, item.collection, item.id));
          if (item.collection === 'charters') {
            // Transfer only the reviewed, unlinked listing. Historical orders retain their original payee.
            if (!item.expectedOwnerId || listing.get('approvalStatus') !== 'approved' ||
              listing.get('partnerId') !== undefined) throw Error('stale listing');
            const track = charterTrack(listing.get('category'));
            if (!track || track !== account.track) throw Error('wrong market');
          }
          if(item.collection==='catalogOfferings'){
            const verticalId=listing.get('verticalId');
            if(typeof verticalId!=='string'||!verticalId||sanitizeId(verticalId)!==verticalId)throw Error('wrong market');
            const vertical=await batch.get(doc(db,'catalogVerticals',verticalId));
            if(vertical.get('isActive')!==true||catalogTrack(vertical.get('group'))!==account.track)throw Error('wrong market');
          }
          if (!listing.exists() || listing.get('destinationId') !== account.destinationId ||
            (item.expectedOwnerId && listing.get('ownerId') !== item.expectedOwnerId) ||
            (listing.get('partnerId') && listing.get('partnerId') !== cleanId)) throw new Error('stale listing');
        }
      }

      const patch: Record<string, unknown> = {
        status: params.status,
        verificationTier: params.verificationTier,
        updatedAt: serverTimestamp(),
      };
      if (params.commissionOverridePct === null) patch.commissionOverridePct = deleteField();
      if (typeof params.commissionOverridePct === 'number' && Number.isFinite(params.commissionOverridePct)) {
        patch.commissionOverridePct = Math.min(50, Math.max(0, Number(params.commissionOverridePct)));
      }
      if (params.adminNotes !== undefined) {
        patch.adminNotes = clampStr(params.adminNotes, 1000);
      }
      if(params.staffNote!==undefined){
        if(params.staffNote.length>1000||!params.expectedRevision)throw Error('invalid internal note');
        batch.set(doc(partnerRef,'staffNotes','review'),{text:params.staffNote.trim(),updatedAt:serverTimestamp()});
      }
      if(inbox?.exists()&&inbox.get('status')!=='closed'){
        batch.update(inboxRef,{status:'closed',updatedAt:serverTimestamp()});
      }
      batch.update(partnerRef, patch);

      if (approved) {
          if (profSnap?.exists()) {
            const prof = profSnap.data() as UnifiedUserProfile;
            const grantedRole: PlatformRole =
              account.track === 'property_owner' ? 'owner' : 'provider';
            const currentRoles = Array.isArray(prof.activeRoles) ? prof.activeRoles : ['tourist'];
            const nextRoles = currentRoles.includes(grantedRole)
              ? currentRoles
              : [...currentRoles, grantedRole].slice(0, 8);
            const currentTags = Array.isArray(prof.segmentationTags) ? prof.segmentationTags : [];
            const nextTags = currentTags.includes('Verified Partner')
              ? currentTags
              : [...currentTags, 'Verified Partner'].slice(0, 15);
            batch.update(profRef, {
              activeRoles: nextRoles,
              segmentationTags: nextTags,
              updatedAt: serverTimestamp(),
            });
          }
          for (const item of assignments) {
            batch.update(doc(db, item.collection, sanitizeId(item.id)), {
              ownerId: targetUid,
              partnerId: cleanId,
              updatedAt: serverTimestamp(),
            });
          }
          const assigned = params.assignListings?.length || 0;
          // A saved agreement must never overwrite an existing read-only notification.
          if (notify) batch.set(note, {
            id: `partner_${cleanId}_approved`,
            kind: 'partner_approved',
            titleRu: 'Партнёрский кабинет активирован',
            titleEn: 'Your partner account is active',
            bodyRu: assigned ? `Вам передано объектов: ${assigned}. Заявки будут приходить в кабинет.` : 'Добавьте объекты, чтобы получать заявки.',
            bodyEn: assigned ? `${assigned} listing(s) assigned to you. Requests will arrive in your cabinet.` : 'Add your listings to start receiving requests.',
            read: false,
            createdAt: serverTimestamp(),
          });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `partnerAccounts/${cleanId}`);
  }
}

// --- 18. ADMIN PROMO MANAGER & MERCHANDISING CAMPAIGNS ---
export async function fetchPromotions(isAdmin = false): Promise<PlatformPromotion[]> {
  await sdk();
  try {
    const rows = await getAllPages<PlatformPromotion>('promotions',
      ...(isAdmin ? [] : [where('isActive', '==', true)]));
    return rows.map(row => row.data)
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  } catch {
    return [];
  }
}

export async function upsertPromotion(
  promo: Omit<PlatformPromotion, 'id'> & { id?: string }
): Promise<string> {
  await sdk();
  const promoId = sanitizeId(promo.id || `promo_${Date.now()}`);
  try {
    const existing = await getDoc(doc(db, 'promotions', promoId));
    const payload = {
      id: promoId,
      destinationId: sanitizeId(promo.destinationId || 'phuket'),
      placement: promo.placement,
      targetType: promo.targetType,
      targetId: sanitizeId(promo.targetId || 'all'),
      targetTitle: clampStr(promo.targetTitle, 160, 'Featured Listing'),
      title: clampStr(promo.title, 180, 'Special Platform Offer'),
      subtitle: clampStr(promo.subtitle, 500, 'Selected partner offer'),
      badgeLabel: clampStr(promo.badgeLabel, 60, 'Featured'),
      ...(typeof promo.discountPct === 'number'
        ? { discountPct: Math.min(80, Math.max(0, promo.discountPct)) }
        : {}),
      ...('promoCode' in promo ? { promoCode: clampStr(promo.promoCode?.toUpperCase(), 32) } : {}),
      ...(promo.ctaLabel ? { ctaLabel: clampStr(promo.ctaLabel, 60) } : {}),
      ...(promo.imageUrl ? { imageUrl: clampStr(promo.imageUrl, 500) } : {}),
      priority: Math.min(999, Math.max(0, Math.round(promo.priority ?? 50))),
      startDate: clampStr(promo.startDate || new Date().toISOString().split('T')[0], 32),
      endDate: clampStr(promo.endDate || '2027-12-31', 32),
      isActive: Boolean(promo.isActive),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(doc(db, 'promotions', promoId), payload);
    } else {
      await setDoc(doc(db, 'promotions', promoId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return promoId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `promotions/${promoId}`);
  }
}

export async function deletePromotion(promoId: string): Promise<void> {
  await sdk();
  const cleanId = sanitizeId(promoId);
  try {
    await deleteDoc(doc(db, 'promotions', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `promotions/${cleanId}`);
  }
}

export async function confirmPartnerCalendarBooking(params: {
  bookingId: string;
  decision: 'available' | 'unavailable';
}): Promise<void> {
  await sdk();
  const cleanId = sanitizeId(params.bookingId);
  if (!['available', 'unavailable'].includes(params.decision)) throw new Error('Invalid availability');
  try {
    const ref = doc(db, 'bookings', cleanId);
    await runTransaction(db, async tx => {
      const booking = (await tx.get(ref)).data();
      if (!booking || booking.status !== 'pending' || booking.calendarOwnership !== 'partner_external'
        || booking.calendarDecision || booking.directOrderId) {
        throw new Error('Calendar decision no longer available');
      }
      // Availability does not authorize settlement, cancellation or release of inventory.
      tx.update(ref, {
        calendarDecision: params.decision,
        calendarReviewedAt: serverTimestamp(),
        calendarReviewedBy: auth.currentUser?.uid,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${cleanId}`);
  }
}

// --- 19. VERIFIED POST-ORDER REVIEWS ---
export async function fetchReviews(): Promise<ReviewRecord[]> {
  await sdk();
  try {
    const rows = await getAllPages<ReviewRecord>('reviews');
    return publicReviews(rows.map(row => row.data));
  } catch {
    return [];
  }
}

export async function createVerifiedReview(params: {
  userId: string;
  authorName: string;
  targetType: ReviewRecord['targetType'];
  targetId: string;
  targetTitle: string;
  destinationId: string;
  referenceType: ReviewRecord['referenceType'];
  referenceId: string;
  rating: number;
  comment: string;
}): Promise<string> {
  await sdk();
  const uid = sanitizeId(params.userId);
  const refId = sanitizeId(params.referenceId);
  const reviewId = sanitizeId(`rev_${params.referenceType}_${refId}_${uid}`);
  const createdAtText = new Date().toISOString().split('T')[0];

  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      id: reviewId,
      userId: uid,
      authorName: clampStr(params.authorName, 120, 'Member'),
      targetType: params.targetType,
      targetId: sanitizeId(params.targetId),
      targetTitle: clampStr(params.targetTitle, 180, 'Listing'),
      destinationId: sanitizeId(params.destinationId),
      referenceType: params.referenceType,
      referenceId: refId,
      rating: Math.min(5, Math.max(1, Math.round(params.rating))),
      comment: clampStr(params.comment, 1000),
      createdAtText,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reviewId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

/** Saves the Russian text of a catalog entry (admin only; the rules cap each field's length). */
export async function saveCatalogTranslation(
  collectionName: 'serviceProviders' | 'charters' | 'catalogOfferings',
  docId: string,
  fields: Partial<Record<'nameRu' | 'titleRu' | 'specsRu' | 'descriptionRu', string>>
): Promise<void> {
  await sdk();
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === 'string') patch[key] = value.trim().slice(0, key !== 'descriptionRu' ? 160 : collectionName === 'serviceProviders' ? 1500 : 2000);
  }
  try {
    await updateDoc(doc(db, collectionName, docId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${docId}`);
  }
}

async function checkSupplierAvailability(id: string, date: string) {
  await sdk();
  const locks = await rangeAvailability(id, date, date);
  if (locks.some(lock => lock.supplierBlock === true)) throw new Error('Supplier unavailable on this date');
}

// --- Admin offer editing ----------------------------------------------------------------

/** Public admin edits to bundled enquiry cards, keyed by card id. */
export async function fetchOfferEdits(): Promise<Record<string, import('../domain/offerEdits').OfferEdit>> {
  await sdk();
  const snap = await getDocs(collection(db, 'offerEdits'));
  // Without a connection Firestore answers with an empty local copy, not an error. Treating it as
  // "no edits" would bring back old prices and let the editor overwrite stored text.
  if (snap.metadata.fromCache) throw new Error('offerEdits unavailable');
  const out: Record<string, import('../domain/offerEdits').OfferEdit> = {};
  snap.docs.forEach((d: QueryDocumentSnapshot) => {
    const { updatedAt: _u, updatedBy: _b, id: _i, ...edit } = d.data() as Record<string, unknown>;
    out[d.id] = edit;
  });
  return out;
}

/** Replaces the edit for one bundled card; an empty edit restores the reviewed default. */
export async function saveOfferEdit(cardId: string, edit: import('../domain/offerEdits').OfferEdit, adminUid: string): Promise<void> {
  await sdk();
  const ref = doc(db, 'offerEdits', cardId);
  try {
    if (!Object.keys(edit).length) await deleteDoc(ref);
    else await setDoc(ref, { ...edit, id: cardId, updatedBy: adminUid, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `offerEdits/${cardId}`);
  }
}
