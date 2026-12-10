import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
} from '@vis.gl/react-google-maps';
import { ArrowRight, Compass, MapPin, Star } from 'lucide-react';
import { ProjectCoordinates } from '../types';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

export interface ExploreMapMarkerItem {
  id: string;
  title: string;
  subtitle: string;
  area?: string;
  priceUsd?: number;
  priceSuffix?: string;
  rating?: number;
  imageUrl?: string;
  coordinates?: ProjectCoordinates;
  badgeText?: string;
}

const DESTINATION_CENTER: Record<string, { lat: number; lng: number; zoom: number; region: string }> = {
  phuket: { lat: 7.9519, lng: 98.316, zoom: 11, region: 'TH' },
  bali: { lat: -8.655, lng: 115.145, zoom: 11, region: 'ID' },
  chiang_mai: { lat: 18.796, lng: 98.97, zoom: 12, region: 'TH' },
};

const AREA_ANCHORS: Record<string, ProjectCoordinates> = {
  // Phuket
  bangtao: { lat: 7.9975, lng: 98.2995 },
  layan: { lat: 8.0342, lng: 98.2925 },
  laguna: { lat: 8.0012, lng: 98.2962 },
  cherngtalay: { lat: 7.9892, lng: 98.3185 },
  kamala: { lat: 7.9547, lng: 98.2852 },
  surin: { lat: 7.9752, lng: 98.2815 },
  patong: { lat: 7.8965, lng: 98.2992 },
  kata: { lat: 7.8206, lng: 98.3012 },
  karon: { lat: 7.8442, lng: 98.2965 },
  rawai: { lat: 7.7796, lng: 98.3256 },
  'nai harn': { lat: 7.7766, lng: 98.3056 },
  chalong: { lat: 7.8234, lng: 98.3441 },
  'ao po': { lat: 8.0715, lng: 98.4422 },
  'boat lagoon': { lat: 7.9522, lng: 98.3892 },
  'royal phuket marina': { lat: 7.9438, lng: 98.3935 },
  'phuket town': { lat: 7.8804, lng: 98.3923 },
  // Bali
  canggu: { lat: -8.6478, lng: 115.1385 },
  berawa: { lat: -8.6656, lng: 115.1415 },
  pererenan: { lat: -8.6425, lng: 115.1268 },
  seminyak: { lat: -8.6913, lng: 115.1618 },
  ubud: { lat: -8.5069, lng: 115.2625 },
  uluwatu: { lat: -8.8149, lng: 115.1058 },
  sanur: { lat: -8.6936, lng: 115.2624 },
  'nusa dua': { lat: -8.8005, lng: 115.2265 },
  benoa: { lat: -8.7582, lng: 115.2175 },
  // Chiang Mai
  nimman: { lat: 18.8001, lng: 98.9675 },
  'old city': { lat: 18.7883, lng: 98.9853 },
  santitham: { lat: 18.8042, lng: 98.9756 },
  'hang dong': { lat: 18.6975, lng: 98.9212 },
  'mae rim': { lat: 18.9182, lng: 98.9438 },
};

export function resolveItemCoordinates(
  item: { id: string; area?: string; coordinates?: ProjectCoordinates },
  destinationId: string,
  index = 0
): ProjectCoordinates {
  if (
    item.coordinates &&
    Number.isFinite(item.coordinates.lat) &&
    Number.isFinite(item.coordinates.lng)
  ) {
    return item.coordinates;
  }

  const areaLower = (item.area || '').toLowerCase();
  let anchor: ProjectCoordinates | undefined;
  for (const [key, coords] of Object.entries(AREA_ANCHORS)) {
    if (areaLower.includes(key)) {
      anchor = coords;
      break;
    }
  }
  const base = anchor || (DESTINATION_CENTER[destinationId] || DESTINATION_CENTER.phuket);
  // Deterministic tiny spiral jitter so pins in the same neighborhood never overlap completely
  const angle = ((index * 137.5) % 360) * (Math.PI / 180);
  const radius = 0.0022 * (1 + (index % 4) * 0.45);
  return {
    lat: Number((base.lat + Math.sin(angle) * radius).toFixed(5)),
    lng: Number((base.lng + Math.cos(angle) * radius).toFixed(5)),
  };
}

function PanToActiveMarker({ target }: { target: ProjectCoordinates | null }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target);
  }, [map, target?.lat, target?.lng]);
  return null;
}

interface MarketplaceExploreMapProps {
  destinationId: string;
  items: ExploreMapMarkerItem[];
  onSelectItem: (item: ExploreMapMarkerItem) => void;
  actionLabel?: string;
  heightClassName?: string;
}

export default function MarketplaceExploreMap({
  destinationId,
  items,
  onSelectItem,
  actionLabel,
  heightClassName = 'h-[500px]',
}: MarketplaceExploreMapProps) {
  const { lang, t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [mapsError, setMapsError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id || null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const centerCfg = DESTINATION_CENTER[destinationId] || DESTINATION_CENTER.phuket;

  const resolvedItems = useMemo(() => {
    const withCoords = items.map((item, idx) => ({
      ...item,
      resolvedCoords: resolveItemCoordinates(item, destinationId, idx),
    }));
    // Latitude-sorted z-index baseline (southern pins render cleanly above northern overlap)
    const latSorted = [...withCoords].sort(
      (a, b) => b.resolvedCoords.lat - a.resolvedCoords.lat
    );
    const zRank = new Map<string, number>();
    latSorted.forEach((it, idx) => zRank.set(it.id, idx + 1));
    return withCoords.map((it) => ({ ...it, zRank: zRank.get(it.id) || 1 }));
  }, [items, destinationId]);

  const activeItem = useMemo(
    () => resolvedItems.find((it) => it.id === selectedId) || null,
    [resolvedItems, selectedId]
  );

  const canUseGoogleMap = Boolean(MAPS_API_KEY && !mapsError);

  if (!canUseGoogleMap) {
    const lats = resolvedItems.map((i) => i.resolvedCoords.lat);
    const lngs = resolvedItems.map((i) => i.resolvedCoords.lng);
    const minLat = Math.min(...lats, centerCfg.lat) - 0.015;
    const maxLat = Math.max(...lats, centerCfg.lat) + 0.015;
    const minLng = Math.min(...lngs, centerCfg.lng) - 0.015;
    const maxLng = Math.max(...lngs, centerCfg.lng) + 0.015;

    return (
      <div
        className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden bg-[#F2EFE9] border border-[#14171A]/[0.1]`}
      >
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(15,76,76,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,76,76,0.08) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        <div className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-white/95 border border-[#14171A]/[0.1] text-[11px] font-medium text-[#14171A] flex items-center gap-2 shadow-xs">
          <Compass className="w-3.5 h-3.5 text-[#0F4C4C]" />
          <span>{t('Интерактивная карта локаций', 'Interactive Location Plot')}</span>
        </div>

        <div className="relative w-full h-full">
          {resolvedItems.map((item) => {
            const xPct =
              maxLng === minLng
                ? 50
                : 12 + ((item.resolvedCoords.lng - minLng) / (maxLng - minLng)) * 76;
            const yPct =
              maxLat === minLat
                ? 50
                : 14 + (1 - (item.resolvedCoords.lat - minLat) / (maxLat - minLat)) * 72;
            const isSel = item.id === selectedId || item.id === hoveredId;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                style={{ left: `${xPct}%`, top: `${yPct}%`, zIndex: isSel ? 40 : item.zRank }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg border text-left transition-all cursor-pointer shadow-md ${
                  isSel
                    ? 'bg-[#0F4C4C] text-white border-white scale-105'
                    : 'bg-white text-[#14171A] border-[#14171A]/[0.16] hover:border-[#0F4C4C]'
                }`}
              >
                <div className="text-[11px] font-bold whitespace-nowrap max-w-[140px] truncate">
                  {item.priceUsd && item.priceUsd > 0
                    ? `${formatPrice(item.priceUsd)}${item.priceSuffix || ''}`
                    : item.title}
                </div>
              </button>
            );
          })}
        </div>

        {activeItem && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 bg-white border border-[#14171A]/[0.12] rounded-xl p-3 shadow-xl z-40 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] text-[#5E666E] truncate">{activeItem.subtitle}</div>
              <div className="font-display font-bold text-xs text-[#14171A] truncate">
                {activeItem.title}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectItem(activeItem)}
              className="px-3 py-1.5 rounded-lg bg-[#0F4C4C] text-white font-semibold text-[11px] shrink-0 cursor-pointer"
            >
              {actionLabel || t('Открыть', 'Open')}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden bg-[#F2EFE9] border border-[#14171A]/[0.1] shadow-[0_4px_20px_rgba(20,23,26,0.06)]`}
    >
      <APIProvider
        apiKey={MAPS_API_KEY}
        libraries={['marker']}
        language={lang}
        region={centerCfg.region}
        onError={() => setMapsError(true)}
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={{ lat: centerCfg.lat, lng: centerCfg.lng }}
          defaultZoom={centerCfg.zoom}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          colorScheme="LIGHT"
          style={{ width: '100%', height: '100%' }}
          onClick={() => setSelectedId(null)}
        >
          <PanToActiveMarker target={activeItem?.resolvedCoords || null} />

          {resolvedItems.map((item) => {
            const isHighlighted = item.id === selectedId || item.id === hoveredId;
            return (
              <AdvancedMarker
                key={item.id}
                position={item.resolvedCoords}
                zIndex={isHighlighted ? 999 : item.zRank}
                onClick={() => setSelectedId(item.id)}
              >
                <div
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId((curr) => (curr === item.id ? null : curr))}
                  className={`px-2.5 py-1 rounded-lg border shadow-md transition-all cursor-pointer flex items-center gap-1 ${
                    isHighlighted
                      ? 'bg-[#0F4C4C] text-white border-white scale-110 z-50'
                      : 'bg-white text-[#14171A] border-[#14171A]/20 hover:border-[#0F4C4C]'
                  }`}
                >
                  <MapPin
                    className={`w-3 h-3 shrink-0 ${
                      isHighlighted ? 'text-[#E9C978]' : 'text-[#0F4C4C]'
                    }`}
                  />
                  <span className="text-[11px] font-mono font-bold tabular-nums whitespace-nowrap">
                    {item.priceUsd && item.priceUsd > 0
                      ? `${formatPrice(item.priceUsd)}${item.priceSuffix || ''}`
                      : item.area || item.title.slice(0, 14)}
                  </span>
                </div>
              </AdvancedMarker>
            );
          })}

          {activeItem && (
            <InfoWindow
              position={activeItem.resolvedCoords}
              pixelOffset={[0, -34]}
              onCloseClick={() => setSelectedId(null)}
            >
              <div className="w-64 bg-white text-[#14171A] rounded-lg overflow-hidden p-1">
                {activeItem.imageUrl && (
                  <div className="aspect-[16/9] w-full rounded-md overflow-hidden bg-[#F2EFE9] mb-2">
                    <img
                      src={activeItem.imageUrl}
                      alt={activeItem.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="px-1.5 pb-1.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#5E666E]">
                    <span className="truncate">{activeItem.subtitle}</span>
                    {typeof activeItem.rating === 'number' && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#14171A] shrink-0">
                        <Star className="w-3 h-3 fill-[#C89B3C] text-[#C89B3C]" />
                        {activeItem.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="font-display font-bold text-sm text-[#14171A] leading-snug line-clamp-2">
                    {activeItem.title}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    {activeItem.priceUsd && activeItem.priceUsd > 0 ? (
                      <span className="text-xs font-mono font-bold text-[#0F4C4C] tabular-nums">
                        {formatPrice(activeItem.priceUsd)}
                        {activeItem.priceSuffix || ''}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#5E666E]">{activeItem.area}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectItem(activeItem)}
                      className="px-2.5 py-1 rounded-lg bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{actionLabel || t('Открыть', 'Open')}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
