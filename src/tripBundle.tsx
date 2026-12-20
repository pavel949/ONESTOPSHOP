import {charterGrossUsd} from './domain/checkoutPrice';

import {CartConflict,restoreCart,syncCart} from './cartSync';
import {firebaseIfLoaded,live} from './firebaseLazy';
// Before the SDK loads nobody is signed in as far as this page knows.
const currentUser=()=>firebaseIfLoaded()?.auth.currentUser??null;
import {useLanguage} from './i18n';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  CatalogOffering,
  CharterListing,
  PaymentMethodId,
  PropertyComplex,
  ServiceProvider,
  StayListing,
} from './types';

type TripBundlePillar = 'stays' | 'experiences' | 'services';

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
    deliveryPoint?: import('./domain/deliveryPoint').DeliveryPoint;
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
    guestsCount?: number;
    deliveryPoint?: import('./domain/deliveryPoint').DeliveryPoint;
    relatedBookingId?: string;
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
    bundleLine?: import('./domain/bundle').BundleLine;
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
    bundleLine?: import('./domain/bundle').BundleLine;
  }) => Promise<void>;
  onBookOffering: (params: {
    offering: CatalogOffering;
    deliveryPoint?: import('./domain/deliveryPoint').DeliveryPoint;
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
    bundleLine?: import('./domain/bundle').BundleLine;
  }) => Promise<void>;
  onBookCharter: (params: {
    charter: CharterListing;
    guestsCount?: number;
    deliveryPoint?: import('./domain/deliveryPoint').DeliveryPoint;
    relatedBookingId?: string;
    bookingDate: string;
    durationDays: number;
    notes?: string;
    promoCode?: string;
    discountAmount?: number;
    paymentMethod?: PaymentMethodId;
    paymentReference?: string;
    receiptNumber?: string;
    bundleLine?: import('./domain/bundle').BundleLine;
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
    bundleLine?: import('./domain/bundle').BundleLine;
  }) => Promise<void>;
}

interface TripBundleContextValue {
  storage:'loading'|'ready'|'error'|'saving'|'conflict';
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
  const [items, setItems] = useState<TripBundleItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [justAddedTitle, setJustAddedTitle] = useState<string | null>(null);

  const [storage,status]=useState<TripBundleContextValue['storage']>('loading');
  const [scope,setScope]=useState('');
  const writes=React.useRef(Promise.resolve());
  const generation=React.useRef(0);
  const restored=React.useRef<TripBundleItem[]>([]);
  useEffect(()=>{
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    let current=true;
    const stop=live(({auth,db})=>auth.onAuthStateChanged(async user=>{
      const epoch=++generation.current;
      setScope('');
      setItems([]);
      setDrawerOpen(false);
      setJustAddedTitle(null);
      status('loading');
      if(!user?.emailVerified){status('ready');return;}
      const uid=user.uid;
      try {
        const lines=await restoreCart(db,uid);
        if(!current || epoch!==generation.current || auth.currentUser?.uid!==uid)return;
        if(!Array.isArray(lines)||lines.length>10||!lines.every(validDraft))throw Error('Invalid draft');
        restored.current=lines;
        setItems(lines);
        setScope(uid);
        status('ready');
      }catch{
        if(current && auth.currentUser?.uid===uid)status('error');
      }
    }));
    return ()=>{current=false;stop()};
  },[]);
  useEffect(()=>{
    if(!scope || scope!==currentUser()?.uid || restored.current===items)return;
    let current=true;
    const epoch=generation.current;
    status('saving');
    writes.current=writes.current.then(async()=>{
      const sdk=firebaseIfLoaded();
      if(!sdk || epoch!==generation.current || scope!==sdk.auth.currentUser?.uid)return;
      await syncCart(sdk.db,scope,restored.current,items);
      if(epoch===generation.current){
        restored.current=items;
        if(current)status('ready');
      }
    }).catch(err=>{if(current && epoch===generation.current)status(err instanceof CartConflict?'conflict':'error')});
    return ()=>{current=false};
  },[items,scope]);

  const addItem = useCallback(
    (item: Omit<TripBundleItem, 'id'>, openDrawerAfterAdd = false) => {
      const id = `tb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setItems(prev => prev.length >= 10 || prev.some(row=>sameOffer(row,item.payload)) ? prev : [...prev, { ...item, id }]);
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
      storage,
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
      storage,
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

function validDraft(row:TripBundleItem){
  const p=row?.payload;
  if(!p || !/^tb_\d+_[a-z0-9]+$/.test(row.id) || typeof row.title!=='string' ||
    typeof row.dateLabel!=='string' || !Number.isSafeInteger(row.grossUsd) || row.grossUsd<1)return false;
  if(p.kind!=='offering'&&p.kind!=='charter')return false;
  const source=p.kind==='offering'?p.offering:p.charter;
  const qty=p.kind==='offering'?p.participants:p.durationDays;
  return typeof source?.id==='string' && !source.id.includes('/') && source.destinationId===row.destinationId &&
    typeof p.bookingDate==='string' && /^\d{4}-\d{2}-\d{2}$/.test(p.bookingDate) &&
    Number.isInteger(qty) && qty>0 && qty<=60;
}

function sameOffer(item:TripBundleItem, next:TripBundlePayload) {
  const p=item.payload;
  if(p.kind==='charter'&&next.kind==='charter')return p.charter.id===next.charter.id && p.bookingDate===next.bookingDate;
  return p.kind==='offering' && next.kind==='offering' &&
    p.offering.id===next.offering.id && p.bookingDate===next.bookingDate;
}

export function AddToTrip({pillar,payload,disabled,close}:{
  pillar:'services'|'experiences';
  payload:Extract<TripBundlePayload,{kind:'offering'|'charter'}>;
  disabled:boolean;
  close:()=>void;
}) {
  const cart=useContext(TripBundleContext);
  const {lang,t}=useLanguage();
  const {bookingDate}=payload;
  const o=payload.kind==='offering'?payload.offering:payload.charter;
  const participants=payload.kind==='offering'?payload.participants:payload.durationDays;
  const grossUsd=payload.kind==='charter'?charterGrossUsd(payload.charter,participants):Math.round(payload.offering.priceAmount*participants);
  if(!cart || !currentUser()?.emailVerified || !Number.isSafeInteger(grossUsd) || grossUsd<1) return null;
  const exists=cart.items.some(row=>sameOffer(row,payload));
  const review=cart.storage==='conflict' || cart.storage==='error' || exists || cart.items.length>=10 || cart.items.some(i=>i.destinationId!==o.destinationId);
  return <button type="button" className="w-full min-h-12 rounded-xl border border-teal-800 text-teal-900 font-semibold disabled:opacity-50"
    disabled={disabled||cart.storage==='loading'}
    onClick={()=>{
      if(review) cart.setDrawerOpen(true);
      else cart.addItem({pillar,payload,grossUsd,dateLabel:bookingDate,destinationId:o.destinationId,
        title:lang==='ru'&&o.titleRu||o.title,imageUrl:o.image,area:o.area,subtitle:t('Количество','Quantity')+' · '+participants},true);
      close();
    }}>{review?t('Проверить корзину','Review basket'):t('Добавить в корзину','Add to basket')}</button>;
}
