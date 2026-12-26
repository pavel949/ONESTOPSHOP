import {areaLabel} from '../domain/areaNames';
import {validPoint,landmarkDetails,mapRoute} from '../domain/catalogPresentation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Map as GoogleMap,
  InfoWindow,
  useMap,
  useMapsLibrary,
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
import { DistanceCategory, PropertyComplex } from '../types';
import { resolvePropertyGallery } from '../assets/media';
import { useLanguage } from '../i18n';
import { inventoryCount } from '../domain/projectInventory';

import { useMapsApiKey } from '../services/mapsKey';
import GoogleMapsProvider, { GMP_ATTRIBUTION_IDS } from './GoogleMapsProvider';

interface ProjectInteractiveMapProps {
  mode: 'directory' | 'single';
  destinationId: string;
  projects?: PropertyComplex[];
  markerLabel?: (p:PropertyComplex)=>string;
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
  bangkok: { lat: 13.7563, lng: 100.5018, zoom: 12 },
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
    bg: 'bg-info/95',
    border: 'border-info/30',
    text: 'text-white',
    labelRu: 'Пляж',
    labelEn: 'Beach',
  },
  airport: {
    bg: 'bg-info/95',
    border: 'border-info/30',
    text: 'text-white',
    labelRu: 'Аэропорт',
    labelEn: 'Airport',
  },
  school: {
    bg: 'bg-confirmed/95',
    border: 'border-confirmed/30',
    text: 'text-white',
    labelRu: 'Школа',
    labelEn: 'School',
  },
  shopping: {
    bg: 'bg-ochre/95',
    border: 'border-ochre/30',
    text: 'text-white',
    labelRu: 'Шопинг',
    labelEn: 'Shopping',
  },
  hospital: {
    bg: 'bg-danger/95',
    border: 'border-danger/30',
    text: 'text-white',
    labelRu: 'Клиника',
    labelEn: 'Medical',
  },
  dining: {
    bg: 'bg-ochre/95',
    border: 'border-ochre/30',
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
  const lat = target?.lat;
  const lng = target?.lng;

  useEffect(() => {
    if (!map || lat === undefined || lng === undefined) return;
    map.panTo({ lat, lng });
    if (typeof zoom === 'number') {
      map.setZoom(zoom);
    }
  }, [map, lat, lng, zoom]);

  return null;
}

function DirectoryBoundsController({
  points,
  disabled,
}: {
  points: { lat: number; lng: number }[];
  disabled: boolean;
}) {
  const map = useMap();
  const lastFittedKeyRef = useRef<string>('');
  const pointsKey = useMemo(
    () => points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|'),
    [points]
  );

  useEffect(() => {
    if (!map || disabled || points.length < 2 || !pointsKey) return;
    if (lastFittedKeyRef.current === pointsKey) return;
    if (typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    lastFittedKeyRef.current = pointsKey;
    const bounds = new google.maps.LatLngBounds();
    for (const pt of points) {
      bounds.extend(pt);
    }
    map.fitBounds(bounds, 48);
    const listener = google.maps.event.addListenerOnce(map, 'idle', () => {
      if ((map.getZoom() ?? 0) > 15) {
        map.setZoom(15);
      }
    });
    return () => {
      google.maps.event.removeListener(listener);
    };
  }, [map, disabled, points, pointsKey]);

  return null;
}

/** Guards AdvancedMarkerElement teardown against Google Maps v3.67 getRootNode crash when React detaches the map first. */
const SafeAdvancedMarker: React.FC<{
  position: { lat: number; lng: number };
  zIndex?: number;
  onClick?: () => void;
  children?: React.ReactNode;
}> = ({ position, zIndex, onClick, children }) => {
  const map = useMap();
  const markerLib = useMapsLibrary('marker');
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const markerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  useEffect(() => {
    if (!map || !markerLib) return;
    const el = document.createElement('div');
    const marker = new markerLib.AdvancedMarkerElement({
      map,
      position,
      zIndex,
      content: el,
    });
    const listener = marker.addListener('gmp-click', () => onClickRef.current?.());
    markerRef.current = marker;
    setContainer(el);
    return () => {
      try {
        google.maps.event.removeListener(listener);
      } catch {
        // Ignore teardown errors when map container is already detached.
      }
      try {
        marker.map = null;
      } catch {
        // Google Maps JS v3.67 may throw getRootNode on detached containers during React unmount.
      }
      el.remove();
      markerRef.current = null;
      setContainer(null);
    };
  }, [map, markerLib]);

  useEffect(() => {
    if (!markerRef.current) return;
    markerRef.current.position = position;
    markerRef.current.zIndex = zIndex;
  }, [position.lat, position.lng, zIndex]);

  return container && children ? createPortal(children, container) : null;
}

export default function ProjectInteractiveMap({
  mode,
  destinationId,
  projects: allProjects = [],
  markerLabel,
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
  const projects=useMemo(()=>allProjects.filter(p=>validPoint(p.coordinates)),[allProjects]);
  const MAPS_API_KEY = useMapsApiKey();
  const { lang, t } = useLanguage();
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
    return (project.distances||[]).flatMap(d=>validPoint(d)?[{...d,coords:{lat:d.lat,lng:d.lng}}]:[]);
  }, [mode, project]);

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

  const directoryPoints = useMemo(
    () => (mode === 'directory' ? projects.flatMap((p) => (p.coordinates ? [p.coordinates] : [])) : []),
    [mode, projects]
  );

  const [mapReady,setMapReady]=useState(false);
  useEffect(()=>{
    if(!MAPS_API_KEY||mapsError||mapReady)return;
    const timer=window.setTimeout(()=>setMapsError(true),15000);
    return ()=>window.clearTimeout(timer);
  },[MAPS_API_KEY,mapsError,mapReady]);
  if(mode==='single'?!validPoint(project?.coordinates):!projects.length)
    return <p role="status">{t('Точные координаты пока не указаны.','Exact coordinates have not been supplied yet.')}</p>;
  const canRenderGoogleMap = Boolean(MAPS_API_KEY && !mapsError);

  // Clean coordinate-based architectural fallback when Maps API key is unavailable or blocked
  if (!canRenderGoogleMap) {
    const items =
      mode === 'directory'
        ? projects.map((p) => ({
            id: p.id,
            label: markerLabel?.(p) || p.title,
            title: p.title,
            sub: p.area,
            coords: p.coordinates || projectCoords,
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
              sub: landmarkDetails(l,lang==='ru'),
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
        className={`relative w-full ${heightClassName} rounded-card overflow-hidden bg-brand-50 border border-ink/[0.1]`}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-ctl bg-mist/90 border border-ink/[0.1] text-xs text-muted flex items-center gap-2">
          <Compass className="w-3.5 h-3.5 text-brand" />
          <span>{t('Схема по координатам', 'Coordinate view')}</span>
          {mode==='single'&&project&&<a href={mapRoute(project)} target="_blank" rel="noopener noreferrer" className="underline">{t('Маршрут','Directions')}</a>}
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
                aria-label={'title' in item ? String(item.title) : item.label}
                type="button"
                onClick={() => {
                  if (mode === 'directory') {
                    onSelectProject?.(item.id);
                  } else if (!isPrimary) {
                    onSelectLandmark?.(item.label === activeLandmarkLabel ? null : item.label);
                  }
                }}
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-ctl border text-left transition-all cursor-pointer shadow-lg ${
                  isPrimary || item.isSelected
                    ? 'bg-brand text-white border-ink z-20 scale-105'
                    : 'bg-white text-ink border-ink/[0.18] hover:border-brand z-10'
                }`}
              >
                <div className="text-xs font-semibold leading-tight whitespace-nowrap max-w-[160px] truncate">
                  {item.label}
                </div>
                <div
                  className={`text-xs font-mono leading-tight mt-0.5 ${
                    isPrimary || item.isSelected ? 'text-white/80' : 'text-muted'
                  }`}
                >
                  {item.sub}
                </div>
              </button>
            );
          })}
        </div>

        {mode === 'directory' && activeDirectoryProject && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 bg-white border border-ink/[0.14] rounded-card p-3 shadow-2xl z-30 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-ink truncate">
                {activeDirectoryProject.title}
              </div>
              <div className="text-xs text-muted truncate">
                {areaLabel(activeDirectoryProject.area,t)}{markerLabel&&' · '+markerLabel(activeDirectoryProject)}
              </div>
            </div>
            {onOpenProject && (
              <button
                type="button"
                onClick={() => onOpenProject(activeDirectoryProject.id)}
                className="px-3 py-1.5 bg-brand text-white font-semibold text-xs rounded-ctl shrink-0 cursor-pointer"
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
      className={`relative w-full ${heightClassName} rounded-card overflow-hidden border ${
        isLight
          ? 'bg-wash border-ink/[0.1]'
          : 'bg-brand-50 border-ink/[0.1]'
      }`}
    >
      <GoogleMapsProvider
        apiKey={MAPS_API_KEY}
        language={lang}
        region={destinationId === 'bali' ? 'ID' : 'TH'}
        onError={() => setMapsError(true)}
      >
        <GoogleMap
          onTilesLoaded={()=>setMapReady(true)}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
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
          {mode === 'directory' && (
            <DirectoryBoundsController
              points={directoryPoints}
              disabled={Boolean(activeDirectoryProject)}
            />
          )}

          {/* DIRECTORY MODE: Multi-Project Pins */}
          {mode === 'directory' &&
            projects.map((proj) => {
              if (!proj.coordinates) return null;
              const isHighlighted =
                proj.id === selectedProjectId || proj.id === hoveredProjectId;
              const availableUnitsTotal = inventoryCount(proj.unitSummaries);

              return (
                <SafeAdvancedMarker
                  key={proj.id}
                  position={proj.coordinates}
                  zIndex={isHighlighted ? 50 : 10}
                  onClick={() => onSelectProject?.(proj.id)}
                >
                  <div
                    className={`px-2.5 py-1.5 rounded-ctl border shadow-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                      isHighlighted
                        ? isLight
                          ? 'bg-brand text-white border-white scale-110'
                          : 'bg-brand text-white border-white scale-110'
                        : isLight
                          ? 'bg-white text-ink border-ink/20 hover:border-brand'
                          : 'bg-white text-ink border-ink/25 hover:border-brand'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-xs font-mono font-bold tabular-nums whitespace-nowrap">
                      <span className="block max-w-32 truncate">{markerLabel?.(proj) || proj.title}</span>
                    </span>
                    {!markerLabel && availableUnitsTotal > 0 && (
                      <span
                        className={`text-xs font-mono px-1 rounded ${
                          isHighlighted
                            ? isLight
                              ? 'bg-ink/20 text-white'
                              : 'bg-mist/20 text-white'
                            : isLight
                              ? 'bg-mist text-muted'
                              : 'bg-ink/[0.08] text-muted'
                        }`}
                      >
                        {availableUnitsTotal}
                      </span>
                    )}
                  </div>
                </SafeAdvancedMarker>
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
                className={`w-64 rounded-ctl overflow-hidden p-1 ${
                  isLight ? 'bg-white text-ink' : 'bg-white text-ink'
                }`}
              >
                <div
                  className={`aspect-[16/9] w-full rounded-ctl overflow-hidden mb-2 ${
                    isLight ? 'bg-wash' : 'bg-mist'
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
                  <div className={`text-xs ${isLight ? 'text-muted' : 'text-muted'}`}>
                    {areaLabel(activeDirectoryProject.area,t)} ·{' '}
                    {activeDirectoryProject.distances?.find((d) => d.category === 'beach' && Number.isFinite(d.distanceKm) && d.distanceKm>=0)
                      ? `${activeDirectoryProject.distances.find((d) => d.category === 'beach' && Number.isFinite(d.distanceKm) && d.distanceKm>=0)?.distanceKm} ${t('км','km')} ${t('до пляжа', 'to beach')}`
                      : activeDirectoryProject.developerOrBrand || ''}
                  </div>
                  <div
                    className={`font-display font-bold text-sm leading-snug ${
                      isLight ? 'text-ink' : 'text-ink'
                    }`}
                  >
                    {activeDirectoryProject.title}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        isLight ? 'text-brand' : 'text-brand'
                      }`}
                    >
                      {markerLabel?.(activeDirectoryProject)}
                    </span>
                    {onOpenProject && (
                      <button
                        type="button"
                        onClick={() => onOpenProject(activeDirectoryProject.id)}
                        className={`px-2.5 py-1 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          isLight
                            ? 'bg-brand text-white'
                            : 'bg-brand text-white'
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
              <SafeAdvancedMarker
                position={project.coordinates}
                zIndex={60}
                onClick={() => onSelectLandmark?.(null)}
              >
                <div className="px-3 py-1.5 rounded-ctl bg-brand text-white border-2 border-white shadow-2xl flex items-center gap-1.5 cursor-pointer">
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold whitespace-nowrap max-w-[180px] truncate">
                    {project.title}
                  </span>
                </div>
              </SafeAdvancedMarker>

              {singleLandmarks.map((lm) => {
                const style = CATEGORY_STYLE[lm.category] || CATEGORY_STYLE.dining;
                const isSelected = lm.label === activeLandmarkLabel;
                return (
                  <SafeAdvancedMarker
                    key={lm.label}
                    position={lm.coords}
                    zIndex={isSelected ? 55 : 20}
                    onClick={() =>
                      onSelectLandmark?.(isSelected ? null : lm.label)
                    }
                  >
                    <div
                      className={`px-2 py-1 rounded-ctl border shadow-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                        style.bg
                      } ${style.border} ${style.text} ${
                        isSelected ? 'scale-110 ring-2 ring-white' : 'opacity-90 hover:opacity-100'
                      }`}
                    >
                      <CategoryIcon category={lm.category} className="w-3 h-3 shrink-0" />
                      <span className="text-xs font-semibold whitespace-nowrap max-w-[130px] truncate">
                        {lm.label}
                      </span>
                    </div>
                  </SafeAdvancedMarker>
                );
              })}

              {activeLandmark && (
                <InfoWindow
                  position={activeLandmark.coords}
                  pixelOffset={[0, -30]}
                  onCloseClick={() => onSelectLandmark?.(null)}
                >
                  <div className="bg-white text-ink p-2.5 rounded-ctl min-w-[200px] space-y-1">
                    <div className="text-xs font-mono uppercase tracking-wider text-brand">
                      {t(
                        CATEGORY_STYLE[activeLandmark.category]?.labelRu??activeLandmark.label,
                        CATEGORY_STYLE[activeLandmark.category]?.labelEn??activeLandmark.label
                      )}
                    </div>
                    <div className="text-xs font-semibold text-ink">
                      {activeLandmark.label}
                    </div>
                    <div className="text-xs font-mono text-muted tabular-nums">
                      {landmarkDetails(activeLandmark,lang==='ru')}
                    </div>
                  </div>
                </InfoWindow>
              )}
            </>
          )}
        </GoogleMap>
      </GoogleMapsProvider>

      {/* Subtle Floating Coordinate & Directions Badge (Single Mode) */}
      {mode === 'single' && project?.coordinates && (
        <div className=" absolute bottom-3 left-3 px-2.5 py-1 rounded-ctl bg-mist/90 border border-line text-xs font-mono text-muted tabular-nums flex items-center gap-2">
          <span className="pointer-events-none inline-flex items-center gap-1.5">
            <Navigation className="w-3 h-3 text-brand" />
            <span>
              {project.coordinates.lat.toFixed(4)}, {project.coordinates.lng.toFixed(4)}
            </span>
          </span>
          <a
            href={mapRoute(project)}
            target="_blank"
            rel="noopener noreferrer"
            className="font-sans font-medium text-brand underline"
          >
            {t('Маршрут', 'Directions')}
          </a>
        </div>
      )}
    </div>
  );
}
