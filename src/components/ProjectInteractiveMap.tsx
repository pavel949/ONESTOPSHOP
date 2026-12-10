import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  MapPin,
  Plane,
  GraduationCap,
  ShoppingBag,
  Stethoscope,
  Utensils,
  Waves,
  ArrowRight,
  Compass,
  Navigation,
} from 'lucide-react';
import { DistanceCategory, PropertyComplex, ProjectDistanceItem } from '../types';
import { resolvePropertyGallery } from '../assets/media';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

import { useMapsApiKey } from '../services/mapsKey';

interface ProjectInteractiveMapProps {
  mode: 'directory' | 'single';
  destinationId: string;
  projects?: PropertyComplex[];
  project?: PropertyComplex;
  selectedProjectId?: string | null;
  hoveredProjectId?: string | null;
  onSelectProject?: (projectId: string | null) => void;
  onOpenProject?: (projectId: string) => void;
  activeLandmarkLabel?: string | null;
  onSelectLandmark?: (label: string | null) => void;
  heightClassName?: string;
  tone?: 'light' | 'dark';
}

const DESTINATION_CENTERS: Record<string, { lat: number; lng: number; zoom: number }> = {
  phuket: { lat: 7.995, lng: 98.302, zoom: 12 },
  bali: { lat: -8.65, lng: 115.14, zoom: 12 },
  chiang_mai: { lat: 18.798, lng: 98.969, zoom: 13 },
};

const CATEGORY_STYLE: Record<
  DistanceCategory,
  {
    bg: string;
    border: string;
    text: string;
    labelRu: string;
    labelEn: string;
  }
> = {
  beach: {
    bg: 'bg-sky-500/95',
    border: 'border-sky-300',
    text: 'text-white',
    labelRu: 'Пляж',
    labelEn: 'Beach',
  },
  airport: {
    bg: 'bg-indigo-500/95',
    border: 'border-indigo-300',
    text: 'text-white',
    labelRu: 'Аэропорт',
    labelEn: 'Airport',
  },
  school: {
    bg: 'bg-emerald-500/95',
    border: 'border-emerald-300',
    text: 'text-white',
    labelRu: 'Школа',
    labelEn: 'School',
  },
  shopping: {
    bg: 'bg-amber-400/95',
    border: 'border-amber-200',
    text: 'text-white',
    labelRu: 'Шопинг',
    labelEn: 'Shopping',
  },
  hospital: {
    bg: 'bg-rose-500/95',
    border: 'border-rose-300',
    text: 'text-white',
    labelRu: 'Клиника',
    labelEn: 'Medical',
  },
  dining: {
    bg: 'bg-orange-400/95',
    border: 'border-orange-200',
    text: 'text-white',
    labelRu: 'Рестораны',
    labelEn: 'Dining',
  },
};

function CategoryIcon({ category, className = 'w-3.5 h-3.5' }: { category: DistanceCategory; className?: string }) {
  switch (category) {
    case 'beach':
      return <Waves className={className} />;
    case 'airport':
      return <Plane className={className} />;
    case 'school':
      return <GraduationCap className={className} />;
    case 'shopping':
      return <ShoppingBag className={className} />;
    case 'hospital':
      return <Stethoscope className={className} />;
    case 'dining':
      return <Utensils className={className} />;
    default:
      return <MapPin className={className} />;
  }
}

function MapViewportController({
  target,
  zoom,
}: {
  target: { lat: number; lng: number } | null;
  zoom?: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target);
    if (typeof zoom === 'number') {
      map.setZoom(zoom);
    }
  }, [map, target, zoom]);

  return null;
}

function getLandmarkCoords(
  base: { lat: number; lng: number },
  item: ProjectDistanceItem,
  idx: number
): { lat: number; lng: number } {
  if (typeof item.lat === 'number' && typeof item.lng === 'number') {
    return { lat: item.lat, lng: item.lng };
  }
  const angle = (idx * 65 * Math.PI) / 180;
  const degOffset = Math.min(0.06, Math.max(0.004, (item.distanceKm || 1.5) * 0.008));
  return {
    lat: base.lat + Math.sin(angle) * degOffset,
    lng: base.lng + Math.cos(angle) * degOffset,
  };
}

export default function ProjectInteractiveMap({
  mode,
  destinationId,
  projects = [],
  project,
  selectedProjectId = null,
  hoveredProjectId = null,
  onSelectProject,
  onOpenProject,
  activeLandmarkLabel = null,
  onSelectLandmark,
  heightClassName = 'h-[460px]',
  tone = 'light',
}: ProjectInteractiveMapProps) {
  const MAPS_API_KEY = useMapsApiKey();
  const { lang, t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [mapsError, setMapsError] = useState(false);
  const isLight = tone === 'light';

  const fallbackCenter = DESTINATION_CENTERS[destinationId] || DESTINATION_CENTERS.phuket;

  const projectCoords = useMemo(() => {
    if (project?.coordinates) return project.coordinates;
    if (projects.length > 0 && projects[0].coordinates) {
      const avgLat =
        projects.reduce((sum, p) => sum + (p.coordinates?.lat ?? fallbackCenter.lat), 0) /
        projects.length;
      const avgLng =
        projects.reduce((sum, p) => sum + (p.coordinates?.lng ?? fallbackCenter.lng), 0) /
        projects.length;
      return { lat: avgLat, lng: avgLng };
    }
    return { lat: fallbackCenter.lat, lng: fallbackCenter.lng };
  }, [project, projects, fallbackCenter]);

  const singleLandmarks = useMemo(() => {
    if (mode !== 'single' || !project) return [];
    const base = project.coordinates || { lat: fallbackCenter.lat, lng: fallbackCenter.lng };
    return (project.distances || []).map((d, idx) => ({
      ...d,
      coords: getLandmarkCoords(base, d, idx),
    }));
  }, [mode, project, fallbackCenter]);

  const activeLandmark = useMemo(
    () => singleLandmarks.find((l) => l.label === activeLandmarkLabel) || null,
    [singleLandmarks, activeLandmarkLabel]
  );

  const activeDirectoryProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const panTarget = useMemo(() => {
    if (mode === 'single') {
      if (activeLandmark) return activeLandmark.coords;
      return project?.coordinates || null;
    }
    if (activeDirectoryProject?.coordinates) {
      return activeDirectoryProject.coordinates;
    }
    return null;
  }, [mode, activeLandmark, project, activeDirectoryProject]);

  const panZoom = useMemo(() => {
    if (mode === 'single') {
      return activeLandmark ? 14 : 13;
    }
    return activeDirectoryProject ? 13 : undefined;
  }, [mode, activeLandmark, activeDirectoryProject]);

  const canRenderGoogleMap = Boolean(MAPS_API_KEY && !mapsError);

  // Clean coordinate-based architectural fallback when Maps API key is unavailable or blocked
  if (!canRenderGoogleMap) {
    const items =
      mode === 'directory'
        ? projects.map((p) => ({
            id: p.id,
            label: p.title,
            sub: p.area,
            coords: p.coordinates || projectCoords,
            price: p.minPricePerMonth || p.minPricePerNight,
            isMonth: p.minPricePerMonth > 0,
            isSelected: p.id === selectedProjectId || p.id === hoveredProjectId,
          }))
        : [
            ...(project
              ? [
                  {
                    id: project.id,
                    label: project.title,
                    sub: project.area,
                    coords: project.coordinates || projectCoords,
                    price: project.minPricePerMonth,
                    isMonth: true,
                    isSelected: true,
                  },
                ]
              : []),
            ...singleLandmarks.map((l) => ({
              id: l.label,
              label: l.label,
              sub: `${l.distanceKm} km · ${l.driveMinutes} min`,
              coords: l.coords,
              price: 0,
              isMonth: false,
              isSelected: l.label === activeLandmarkLabel,
            })),
          ];

    const lats = items.map((i) => i.coords.lat);
    const lngs = items.map((i) => i.coords.lng);
    const minLat = Math.min(...lats, projectCoords.lat) - 0.015;
    const maxLat = Math.max(...lats, projectCoords.lat) + 0.015;
    const minLng = Math.min(...lngs, projectCoords.lng) - 0.015;
    const maxLng = Math.max(...lngs, projectCoords.lng) + 0.015;

    return (
      <div
        className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden bg-[#F5F2EC] border border-[#14171A]/[0.1]`}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-[#FAF8F4]/90 border border-[#14171A]/[0.1] text-[11px] text-[#5E666E] flex items-center gap-2">
          <Compass className="w-3.5 h-3.5 text-[#0F4C4C]" />
          <span>{t('Интерактивная карта координат', 'Interactive Location Plot')}</span>
        </div>

        <div className="relative w-full h-full">
          {items.map((item) => {
            const xPct =
              maxLng === minLng ? 50 : 12 + ((item.coords.lng - minLng) / (maxLng - minLng)) * 76;
            const yPct =
              maxLat === minLat ? 50 : 14 + (1 - (item.coords.lat - minLat) / (maxLat - minLat)) * 72;
            const isPrimary = mode === 'single' && project && item.id === project.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (mode === 'directory') {
                    onSelectProject?.(item.id);
                  } else if (!isPrimary) {
                    onSelectLandmark?.(item.label === activeLandmarkLabel ? null : item.label);
                  }
                }}
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer shadow-lg ${
                  isPrimary || item.isSelected
                    ? 'bg-[#0F4C4C] text-white border-[#14171A] z-20 scale-105'
                    : 'bg-[#14171A]/95 text-[#14171A] border-[#14171A]/[0.18] hover:border-[#0F4C4C] z-10'
                }`}
              >
                <div className="text-[11px] font-semibold leading-tight whitespace-nowrap max-w-[160px] truncate">
                  {item.label}
                </div>
                <div
                  className={`text-[10px] font-mono leading-tight mt-0.5 ${
                    isPrimary || item.isSelected ? 'text-white/80' : 'text-[#5E666E]'
                  }`}
                >
                  {mode === 'directory' && item.price > 0
                    ? `${formatPrice(item.price)}${item.isMonth ? t('/мес', '/mo') : t('/н', '/nt')}`
                    : item.sub}
                </div>
              </button>
            );
          })}
        </div>

        {mode === 'directory' && activeDirectoryProject && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 bg-[#14171A]/95 border border-[#14171A]/[0.14] rounded-xl p-3 shadow-2xl z-30 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#14171A] truncate">
                {activeDirectoryProject.title}
              </div>
              <div className="text-[11px] text-[#5E666E] truncate">
                {activeDirectoryProject.area} ·{' '}
                {activeDirectoryProject.minPricePerMonth > 0
                  ? `${formatPrice(activeDirectoryProject.minPricePerMonth)}${t('/мес', '/mo')}`
                  : formatPrice(activeDirectoryProject.minSalePrice)}
              </div>
            </div>
            {onOpenProject && (
              <button
                type="button"
                onClick={() => onOpenProject(activeDirectoryProject.id)}
                className="px-3 py-1.5 bg-[#0F4C4C] text-white font-semibold text-xs rounded-lg shrink-0 cursor-pointer"
              >
                {t('Открыть', 'Open')}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden border ${
        isLight
          ? 'bg-[#F2EFE9] border-[#14171A]/[0.1]'
          : 'bg-[#F5F2EC] border-[#14171A]/[0.1]'
      }`}
    >
      <APIProvider
        apiKey={MAPS_API_KEY}
        libraries={['marker']}
        language={lang}
        region={destinationId === 'bali' ? 'ID' : 'TH'}
        onError={() => setMapsError(true)}
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={projectCoords}
          defaultZoom={mode === 'single' ? 13 : fallbackCenter.zoom}
          gestureHandling="greedy"
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          colorScheme={isLight ? 'LIGHT' : 'DARK'}
          style={{ width: '100%', height: '100%' }}
          onClick={() => {
            if (mode === 'directory') onSelectProject?.(null);
            if (mode === 'single') onSelectLandmark?.(null);
          }}
        >
          <MapViewportController target={panTarget} zoom={panZoom} />

          {/* DIRECTORY MODE: Multi-Project Pins */}
          {mode === 'directory' &&
            projects.map((proj) => {
              if (!proj.coordinates) return null;
              const isHighlighted =
                proj.id === selectedProjectId || proj.id === hoveredProjectId;
              const availableUnitsTotal = proj.unitSummaries.reduce(
                (acc, u) => acc + (u.availableCount || 0),
                0
              );

              return (
                <AdvancedMarker
                  key={proj.id}
                  position={proj.coordinates}
                  zIndex={isHighlighted ? 50 : 10}
                  onClick={() => onSelectProject?.(proj.id)}
                >
                  <div
                    className={`px-2.5 py-1.5 rounded-lg border shadow-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                      isHighlighted
                        ? isLight
                          ? 'bg-[#0F4C4C] text-white border-white scale-110'
                          : 'bg-[#0F4C4C] text-white border-white scale-110'
                        : isLight
                          ? 'bg-white text-[#14171A] border-[#14171A]/20 hover:border-[#0F4C4C]'
                          : 'bg-[#14171A]/95 text-[#14171A] border-[#14171A]/25 hover:border-[#0F4C4C]'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] font-mono font-bold tabular-nums whitespace-nowrap">
                      {proj.minPricePerMonth > 0
                        ? `${formatPrice(proj.minPricePerMonth)}${t('/м', '/mo')}`
                        : proj.minPricePerNight > 0
                          ? `${formatPrice(proj.minPricePerNight)}${t('/н', '/nt')}`
                          : formatPrice(proj.minSalePrice)}
                    </span>
                    {availableUnitsTotal > 0 && (
                      <span
                        className={`text-[10px] font-mono px-1 rounded ${
                          isHighlighted
                            ? isLight
                              ? 'bg-[#14171A]/20 text-white'
                              : 'bg-[#FAF8F4]/20 text-white'
                            : isLight
                              ? 'bg-[#FAF8F4] text-[#5E666E]'
                              : 'bg-[#14171A]/[0.08] text-[#5E666E]'
                        }`}
                      >
                        {availableUnitsTotal}
                      </span>
                    )}
                  </div>
                </AdvancedMarker>
              );
            })}

          {/* DIRECTORY MODE: Selected Project InfoWindow */}
          {mode === 'directory' && activeDirectoryProject?.coordinates && (
            <InfoWindow
              position={activeDirectoryProject.coordinates}
              pixelOffset={[0, -34]}
              onCloseClick={() => onSelectProject?.(null)}
            >
              <div
                className={`w-64 rounded-lg overflow-hidden p-1 ${
                  isLight ? 'bg-white text-[#14171A]' : 'bg-white text-[#14171A]'
                }`}
              >
                <div
                  className={`aspect-[16/9] w-full rounded-md overflow-hidden mb-2 ${
                    isLight ? 'bg-[#F2EFE9]' : 'bg-[#FAF8F4]'
                  }`}
                >
                  <img
                    src={
                      resolvePropertyGallery(
                        activeDirectoryProject.id,
                        activeDirectoryProject.area,
                        activeDirectoryProject.destinationId,
                        activeDirectoryProject.galleryImages
                      )[0]
                    }
                    alt={activeDirectoryProject.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="px-1.5 pb-1.5 space-y-1.5">
                  <div className={`text-[11px] ${isLight ? 'text-[#5E666E]' : 'text-[#5E666E]'}`}>
                    {activeDirectoryProject.area} ·{' '}
                    {activeDirectoryProject.distances?.find((d) => d.category === 'beach')
                      ? `${activeDirectoryProject.distances.find((d) => d.category === 'beach')?.distanceKm} km ${t('до пляжа', 'to beach')}`
                      : activeDirectoryProject.developerOrBrand || ''}
                  </div>
                  <div
                    className={`font-display font-bold text-sm leading-snug ${
                      isLight ? 'text-[#14171A]' : 'text-[#14171A]'
                    }`}
                  >
                    {activeDirectoryProject.title}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        isLight ? 'text-[#0F4C4C]' : 'text-[#0F4C4C]'
                      }`}
                    >
                      {activeDirectoryProject.minPricePerMonth > 0
                        ? `${t('от', 'from')} ${formatPrice(activeDirectoryProject.minPricePerMonth)}${t('/мес', '/mo')}`
                        : `${t('от', 'from')} ${formatPrice(activeDirectoryProject.minSalePrice)}`}
                    </span>
                    {onOpenProject && (
                      <button
                        type="button"
                        onClick={() => onOpenProject(activeDirectoryProject.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          isLight
                            ? 'bg-[#0F4C4C] text-white'
                            : 'bg-[#0F4C4C] text-white'
                        }`}
                      >
                        <span>{t('Открыть', 'Open')}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </InfoWindow>
          )}

          {/* SINGLE PROJECT MODE: Project Pin + Surrounding Landmark Pins */}
          {mode === 'single' && project?.coordinates && (
            <>
              <AdvancedMarker
                position={project.coordinates}
                zIndex={60}
                onClick={() => onSelectLandmark?.(null)}
              >
                <div className="px-3 py-1.5 rounded-lg bg-[#0F4C4C] text-white border-2 border-white shadow-2xl flex items-center gap-1.5 cursor-pointer">
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold whitespace-nowrap max-w-[180px] truncate">
                    {project.title}
                  </span>
                </div>
              </AdvancedMarker>

              {singleLandmarks.map((lm) => {
                const style = CATEGORY_STYLE[lm.category] || CATEGORY_STYLE.dining;
                const isSelected = lm.label === activeLandmarkLabel;
                return (
                  <AdvancedMarker
                    key={lm.label}
                    position={lm.coords}
                    zIndex={isSelected ? 55 : 20}
                    onClick={() =>
                      onSelectLandmark?.(isSelected ? null : lm.label)
                    }
                  >
                    <div
                      className={`px-2 py-1 rounded-md border shadow-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                        style.bg
                      } ${style.border} ${style.text} ${
                        isSelected ? 'scale-110 ring-2 ring-white' : 'opacity-90 hover:opacity-100'
                      }`}
                    >
                      <CategoryIcon category={lm.category} className="w-3 h-3 shrink-0" />
                      <span className="text-[10px] font-semibold whitespace-nowrap max-w-[130px] truncate">
                        {lm.label}
                      </span>
                    </div>
                  </AdvancedMarker>
                );
              })}

              {activeLandmark && (
                <InfoWindow
                  position={activeLandmark.coords}
                  pixelOffset={[0, -30]}
                  onCloseClick={() => onSelectLandmark?.(null)}
                >
                  <div className="bg-white text-[#14171A] p-2.5 rounded-lg min-w-[200px] space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#0F4C4C]">
                      {t(
                        CATEGORY_STYLE[activeLandmark.category].labelRu,
                        CATEGORY_STYLE[activeLandmark.category].labelEn
                      )}
                    </div>
                    <div className="text-xs font-semibold text-[#14171A]">
                      {activeLandmark.label}
                    </div>
                    <div className="text-[11px] font-mono text-[#5E666E] tabular-nums">
                      {activeLandmark.distanceKm} {t('км', 'km')} · {activeLandmark.driveMinutes}{' '}
                      {t('мин на авто', 'min drive')}
                      {activeLandmark.walkMinutes
                        ? ` · ${activeLandmark.walkMinutes} ${t('мин пешком', 'min walk')}`
                        : ''}
                    </div>
                  </div>
                </InfoWindow>
              )}
            </>
          )}
        </GoogleMap>
      </APIProvider>

      {/* Subtle Floating Coordinate Badge (Single Mode) */}
      {mode === 'single' && project?.coordinates && (
        <div className="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-[#FAF8F4]/85 border border-[#14171A]/[0.12] text-[10px] font-mono text-[#5E666E] tabular-nums flex items-center gap-1.5">
          <Navigation className="w-3 h-3 text-[#0F4C4C]" />
          <span>
            {project.coordinates.lat.toFixed(4)}, {project.coordinates.lng.toFixed(4)}
          </span>
        </div>
      )}
    </div>
  );
}
