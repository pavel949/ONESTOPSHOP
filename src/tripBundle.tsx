import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  CatalogOffering,
  CharterListing,
  PaymentMethodId,
  PropertyComplex,
  ServiceProvider,
  StayListing,
} from './types';

export type TripBundlePillar = 'stays' | 'experiences' | 'services';

export type TripBundlePayload =
  | {
      kind: 'stay';
      stay: StayListing;
      durationMonths: number;
      checkInDate: string;
      notes?: string;
    }
  | {
      kind: 'complex_unit';
      complex: PropertyComplex;
      unitName: string;
      durationCount: number;
      durationUnit: 'months' | 'days';
      unitRate: number;
      checkInDate: string;
      notes?: string;
    }
  | {
      kind: 'offering';
      offering: CatalogOffering;
      bookingDate: string;
      participants: number;
      optionLabel?: string;
      pickupLocation?: string;
      linkedBookingId?: string;
      notes?: string;
    }
  | {
      kind: 'charter';
      charter: CharterListing;
      bookingDate: string;
      durationDays: number;
      notes?: string;
    }
  | {
      kind: 'service';
      provider: ServiceProvider;
      serviceDate: string;
      address: string;
      notes?: string;
      linkedBookingId?: string;
      packageId?: string;
      packageLabel?: string;
    };

export interface TripBundleItem {
  id: string;
  pillar: TripBundlePillar;
  title: string;
  subtitle?: string;
  area?: string;
  destinationId: string;
  imageUrl?: string;
  grossUsd: number;
  dateLabel: string;
  payload: TripBundlePayload;
}

export interface TripBundleDispatchHandlers {
  onBookStay: (params: {
    stay: StayListing;
    durationMonths: number;
    checkInDate: string;
    notes?: string;
    totalAmountOverride?: number;
    promoCode?: string;
    discountAmount?: number;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    bundleLine?: import('./domain/bundle83').BundleLine;
  }) => Promise<void>;
  onBookComplexUnit: (params: {
    complex: PropertyComplex;
    unitName: string;
    durationCount: number;
    durationUnit: 'months' | 'days';
    unitRate: number;
    totalAmountOverride?: number;
    checkInDate: string;
    notes?: string;
    promoDiscountAmount?: number;
    promoCode?: string;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    bundleLine?: import('./domain/bundle83').BundleLine;
  }) => Promise<void>;
  onBookOffering: (params: {
    offering: CatalogOffering;
    bookingDate: string;
    participants: number;
    optionLabel?: string;
    optionPriceUsd?: number;
    linkedBookingId?: string;
    notes?: string;
    promoCode?: string;
    discountAmount?: number;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    bundleLine?: import('./domain/bundle83').BundleLine;
  }) => Promise<void>;
  onBookCharter: (params: {
    charter: CharterListing;
    bookingDate: string;
    durationDays: number;
    notes?: string;
    promoCode?: string;
    discountAmount?: number;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    bundleLine?: import('./domain/bundle83').BundleLine;
  }) => Promise<void>;
  onBookService: (params: {
    provider: ServiceProvider;
    serviceDate: string;
    address: string;
    notes?: string;
    linkedBookingId?: string;
    packageId?: string;
    packageLabel?: string;
    packagePriceUsd?: number;
    promoCode?: string;
    discountAmount?: number;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    bundleLine?: import('./domain/bundle83').BundleLine;
  }) => Promise<void>;
}

interface TripBundleContextValue {
  items: TripBundleItem[];
  drawerOpen: boolean;
  setDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  addItem: (item: Omit<TripBundleItem, 'id'>, openDrawerAfterAdd?: boolean) => void;
  removeItem: (itemId: string) => void;
  clearBundle: () => void;
  grossTotalUsd: number;
  distinctPillarsCount: number;
  bundleDiscountPct: number;
  justAddedTitle: string | null;
}

const STORAGE_KEY = 'osa_trip_bundle_v1';

const TripBundleContext = createContext<TripBundleContextValue | null>(null);

export const TripBundleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<TripBundleItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as TripBundleItem[]) : [];
    } catch {
      return [];
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [justAddedTitle, setJustAddedTitle] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const addItem = useCallback(
    (item: Omit<TripBundleItem, 'id'>, openDrawerAfterAdd = false) => {
      const id = `tb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev, { ...item, id }]);
      setJustAddedTitle(item.title);
      window.setTimeout(() => {
        setJustAddedTitle((curr) => (curr === item.title ? null : curr));
      }, 2800);
      if (openDrawerAfterAdd) {
        setDrawerOpen(true);
      }
    },
    []
  );

  const removeItem = useCallback((itemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  }, []);

  const clearBundle = useCallback(() => {
    setItems([]);
  }, []);

  const grossTotalUsd = useMemo(
    () => items.reduce((sum, item) => sum + Math.max(0, Math.round(item.grossUsd || 0)), 0),
    [items]
  );

  const distinctPillarsCount = useMemo(() => {
    const pillars = new Set<TripBundlePillar>();
    items.forEach((item) => pillars.add(item.pillar));
    return pillars.size;
  }, [items]);

  // Phase 3 Multi-Vertical Bundle Privilege: 5% automatic savings when combining 2+ pillars
  const bundleDiscountPct = distinctPillarsCount >= 2 ? 5 : 0;

  const value = useMemo<TripBundleContextValue>(
    () => ({
      items,
      drawerOpen,
      setDrawerOpen,
      addItem,
      removeItem,
      clearBundle,
      grossTotalUsd,
      distinctPillarsCount,
      bundleDiscountPct,
      justAddedTitle,
    }),
    [
      items,
      drawerOpen,
      addItem,
      removeItem,
      clearBundle,
      grossTotalUsd,
      distinctPillarsCount,
      bundleDiscountPct,
      justAddedTitle,
    ]
  );

  return <TripBundleContext.Provider value={value}>{children}</TripBundleContext.Provider>;
};

export function useTripBundle(): TripBundleContextValue {
  const ctx = useContext(TripBundleContext);
  if (!ctx) {
    throw new Error('useTripBundle must be used inside TripBundleProvider');
  }
  return ctx;
}
