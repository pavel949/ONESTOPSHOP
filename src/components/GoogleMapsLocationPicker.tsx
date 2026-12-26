import { validPoint } from '../domain/catalogPresentation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Search,
  MapPin,
  ExternalLink,
  CheckCircle,
  Compass,
  Navigation,
  Sparkles,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { DistanceCategory, ProjectCoordinates, ProjectDistanceItem } from '../types';
import { useLanguage } from '../i18n';

import { useMapsApiKey } from '../services/mapsKey';
import GoogleMapsProvider, { GMP_ATTRIBUTION_IDS } from './GoogleMapsProvider';

export interface ImportedGooglePlaceDetails {
  placeId: string;
  displayName: string;
  formattedAddress: string;
  area: string;
  coordinates: ProjectCoordinates;
  googleMapsUri?: string;
  computedDistances: ProjectDistanceItem[];
}

interface GoogleMapsLocationPickerProps {
  destinationId: string;
  coordinates: ProjectCoordinates;
  address: string;
  area: string;
  googlePlaceId?: string;
  googleMapsUri?: string;
  onChangeCoordinates: (coords: ProjectCoordinates) => void;
  onChangeAddress: (addr: string) => void;
  onImportPlace: (details: ImportedGooglePlaceDetails, applyNameAsTitle: boolean) => void;
  onAutoFillDistances: (distances: ProjectDistanceItem[]) => void;
}

interface LandmarkSeed {
  label: string;
  category: DistanceCategory;
  lat: number;
  lng: number;
}

const DESTINATION_CENTER: Record<string, { lat: number; lng: number; zoom: number; region: string }> = {
  phuket: { lat: 7.9843, lng: 98.3016, zoom: 12, region: 'TH' },
  bali: { lat: -8.65, lng: 115.14, zoom: 12, region: 'ID' },
  chiang_mai: { lat: 18.7983, lng: 98.9685, zoom: 13, region: 'TH' },
  bangkok: { lat: 13.7563, lng: 100.5018, zoom: 12, region: 'TH' },
};

const KNOWN_AREAS: Record<string, string[]> = {
  phuket: [
    'Bangtao',
    'Cherngtalay',
    'Layan',
    'Laguna',
    'Kamala',
    'Surin',
    'Patong',
    'Kata',
    'Karon',
    'Rawai',
    'Nai Harn',
    'Chalong',
    'Cape Panwa',
    'Mai Khao',
    'Phuket Town',
    'Kathu',
    'Thalang',
  ],
  bali: [
    'Canggu',
    'Berawa',
    'Pererenan',
    'Seminyak',
    'Ubud',
    'Uluwatu',
    'Ungasan',
    'Sanur',
    'Nusa Dua',
    'Jimbaran',
    'Kuta',
  ],
  chiang_mai: [
    'Nimman',
    'Old City',
    'Santitham',
    'Hang Dong',
    'Mae Rim',
    'Riverside',
    'Chang Phueak',
  ],
  bangkok: [
    'Sukhumvit',
    'Thonglor',
    'Ekkamai',
    'Sathorn',
    'Silom',
    'Riverside',
    'Ari',
  ],
};

const DESTINATION_LANDMARKS: Record<string, LandmarkSeed[]> = {
  phuket: [
    { label: 'Phuket International Airport (HKT)', category: 'airport', lat: 8.1132, lng: 98.3169 },
    { label: 'Bangtao Beach', category: 'beach', lat: 7.9975, lng: 98.2913 },
    { label: 'Layan Beach', category: 'beach', lat: 8.0342, lng: 98.2886 },
    { label: 'Kamala Beach', category: 'beach', lat: 7.9547, lng: 98.2828 },
    { label: 'Kata Beach', category: 'beach', lat: 7.8206, lng: 98.2991 },
    { label: 'Nai Harn Beach', category: 'beach', lat: 7.7766, lng: 98.3056 },
    { label: 'Porto de Phuket & Boat Avenue', category: 'shopping', lat: 7.9912, lng: 98.3037 },
    { label: 'Central Phuket Floresta', category: 'shopping', lat: 7.8906, lng: 98.3665 },
    { label: 'HeadStart International School (Cherngtalay)', category: 'school', lat: 7.9971, lng: 98.3195 },
    { label: 'British International School Phuket', category: 'school', lat: 7.9498, lng: 98.3694 },
    { label: 'Bangkok Hospital Phuket', category: 'hospital', lat: 7.9022, lng: 98.3788 },
    { label: 'Catch Beach Club & Bangtao Dining', category: 'dining', lat: 7.9896, lng: 98.2911 },
  ],
  bali: [
    { label: 'Ngurah Rai International Airport (DPS)', category: 'airport', lat: -8.7482, lng: 115.1672 },
    { label: 'Berawa Beach', category: 'beach', lat: -8.6656, lng: 115.1381 },
    { label: 'Echo Beach Canggu', category: 'beach', lat: -8.6548, lng: 115.1251 },
    { label: 'Seminyak Beach', category: 'beach', lat: -8.6913, lng: 115.1571 },
    { label: 'Padang Padang Beach', category: 'beach', lat: -8.8112, lng: 115.1038 },
    { label: 'Canggu Community School', category: 'school', lat: -8.6531, lng: 115.1407 },
    { label: 'Finns Beach Club & Berawa Dining', category: 'dining', lat: -8.6645, lng: 115.1394 },
    { label: 'Siloam Hospitals Bali', category: 'hospital', lat: -8.7241, lng: 115.1846 },
    { label: 'Seminyak Village Shopping', category: 'shopping', lat: -8.6857, lng: 115.1558 },
  ],
  chiang_mai: [
    { label: 'Chiang Mai International Airport (CNX)', category: 'airport', lat: 18.7668, lng: 98.9626 },
    { label: 'MAYA Lifestyle Shopping Center', category: 'shopping', lat: 18.8026, lng: 98.9675 },
    { label: 'One Nimman & Nimman Dining', category: 'dining', lat: 18.8001, lng: 98.9682 },
    { label: 'Chiang Mai Ram Hospital', category: 'hospital', lat: 18.7933, lng: 98.9781 },
    { label: 'Lanna International School', category: 'school', lat: 18.7285, lng: 98.9437 },
  ],
  bangkok: [
    { label: 'Suvarnabhumi Airport (BKK)', category: 'airport', lat: 13.69, lng: 100.7501 },
    { label: 'EmQuartier & Phrom Phong Shopping', category: 'shopping', lat: 13.7313, lng: 100.5697 },
    { label: 'Thonglor Dining District', category: 'dining', lat: 13.7336, lng: 100.5828 },
    { label: 'Bumrungrad International Hospital', category: 'hospital', lat: 13.7462, lng: 100.5525 },
    { label: 'Bangkok Patana School', category: 'school', lat: 13.6612, lng: 100.6261 },
  ],
};

function haversineKm(a: ProjectCoordinates, b: ProjectCoordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function computeNearbyDistances(
  coords: ProjectCoordinates,
  destinationId: string
): ProjectDistanceItem[] {
  const seeds = DESTINATION_LANDMARKS[destinationId] || DESTINATION_LANDMARKS.phuket;
  const scored = seeds.map((s) => {
    // Multiply straight-line distance by ~1.28 to reflect realistic road winding
    const roadKm = Math.max(0.2, Math.round(haversineKm(coords, { lat: s.lat, lng: s.lng }) * 1.28 * 10) / 10);
    const driveMinutes = Math.max(2, Math.round((roadKm / 34) * 60 + 2));
    const walkMinutes = roadKm <= 2.2 ? Math.max(2, Math.round((roadKm / 4.8) * 60)) : undefined;
    return {
      label: s.label,
      category: s.category,
      distanceKm: roadKm,
      driveMinutes,
      ...(walkMinutes ? { walkMinutes } : {}),
      lat: s.lat,
      lng: s.lng,
    };
  });

  // Pick closest per category (and up to 6 diverse landmarks)
  const picked: ProjectDistanceItem[] = [];
  const categoriesOrder: DistanceCategory[] = [
    'beach',
    'airport',
    'shopping',
    'school',
    'hospital',
    'dining',
  ];
  for (const cat of categoriesOrder) {
    const matches = scored
      .filter((item) => item.category === cat)
      .sort((a, b) => a.distanceKm - b.distanceKm);
    if (matches[0]) {
      picked.push(matches[0]);
    }
  }
  return picked.slice(0, 6);
}

function detectAreaFromAddress(
  formattedAddress: string,
  destinationId: string,
  fallbackArea: string
): string {
  const hay = formattedAddress.toLowerCase();
  const candidates = KNOWN_AREAS[destinationId] || KNOWN_AREAS.phuket;
  for (const c of candidates) {
    if (hay.includes(c.toLowerCase())) {
      return c;
    }
  }
  if (hay.includes('choeng thale')) return 'Bangtao';
  if (hay.includes('pa tong')) return 'Patong';
  if (hay.includes('karon')) return 'Karon';
  if (hay.includes('rawai')) return 'Rawai';
  return fallbackArea || candidates[0] || 'Bangtao';
}

function MapPanHelper({ target }: { target: ProjectCoordinates }) {
  const map = useMap();
  const lat = target.lat;
  const lng = target.lng;
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng]);
  return null;
}

interface PlacesAutocompleteInnerProps {
  destinationId: string;
  coordinates: ProjectCoordinates;
  area: string;
  googlePlaceId?: string;
  googleMapsUri?: string;
  onChangeCoordinates: (coords: ProjectCoordinates) => void;
  onImportPlace: (details: ImportedGooglePlaceDetails, applyNameAsTitle: boolean) => void;
  onAutoFillDistances: (distances: ProjectDistanceItem[]) => void;
}

function PlacesAutocompleteAndMapInner({
  destinationId,
  coordinates,
  area,
  googlePlaceId,
  googleMapsUri,
  onChangeCoordinates,
  onImportPlace,
  onAutoFillDistances,
}: PlacesAutocompleteInnerProps) {
  const { t } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;
  const placesLib = useMapsLibrary('places');

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [pendingPlace, setPendingPlace] = useState<ImportedGooglePlaceDetails | null>(null);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const centerConfig = DESTINATION_CENTER[destinationId] || DESTINATION_CENTER.phuket;

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setLoadingSuggestions(false);
    setSearchError(null);
  }, []);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setSearchError(null);
      setLoadingSuggestions(false);
      return;
    }

    const reqKey = `${trimmed}::${destinationId}::${retryTick}`;
    if (lastFetchedKeyRef.current === reqKey) return;

    let cancelled = false;
    let completed = false;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = reqKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setLoadingSuggestions(true);
      setSearchError(null);

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        locationBias: {
          center: { lat: centerConfig.lat, lng: centerConfig.lng },
          radius: 45000,
        },
        includedRegionCodes: [centerConfig.region],
      };

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions || []);
          setLoadingSuggestions(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setLoadingSuggestions(false);
          setSearchError(
            err instanceof Error
              ? err.message
              : tRef.current('Ошибка поиска Google Maps', 'Google Maps search failed')
          );
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastFetchedKeyRef.current === reqKey) {
        lastFetchedKeyRef.current = null;
        setLoadingSuggestions(false);
      }
    };
  }, [placesLib, query, destinationId, retryTick, centerConfig.lat, centerConfig.lng, centerConfig.region]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setFetchingDetails(true);
      setSearchError(null);

      try {
        const place = suggestion.placePrediction.toPlace();
        // JS SDK standard field casing (capitalized acronyms: googleMapsURI)
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
        });

        const loc = place.location;
        if (!loc) throw new Error('Missing place coordinates');
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const nextCoords: ProjectCoordinates = {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
        };

        if (!validPoint(nextCoords)) throw new Error('Invalid place coordinates');
        const displayName =
          (typeof place.displayName === 'string'
            ? place.displayName
            : (place.displayName as unknown as { text?: string } | undefined)?.text) ||
          suggestion.placePrediction.mainText?.text ||
          '';

        const formattedAddress = place.formattedAddress || suggestion.placePrediction.text?.text || '';
        const detectedArea = detectAreaFromAddress(`${displayName} ${formattedAddress}`, destinationId, area);
        const computedDistances = computeNearbyDistances(nextCoords, destinationId);

        const imported: ImportedGooglePlaceDetails = {
          placeId: place.id || suggestion.placePrediction.placeId || '',
          displayName,
          formattedAddress,
          area: detectedArea,
          coordinates: nextCoords,
          googleMapsUri: place.googleMapsURI || undefined,
          computedDistances,
        };

        setPendingPlace(imported);

        setQuery('');
        resetSession();
      } catch (err: unknown) {
        setSearchError(
          err instanceof Error
            ? err.message
            : tRef.current('Не удалось загрузить данные комплекса', 'Failed to fetch complex details')
        );
      } finally {
        setFetchingDetails(false);
      }
    },
    [placesLib, destinationId, area, resetSession]
  );

  return (
    <div className="space-y-3">
      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-brand absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(
            'Найти жилой комплекс, отель, виллу или улицу в Google Maps...',
            'Search residential complex, resort, hotel, or address on Google Maps...'
          )}
          className="w-full pl-9 pr-24 py-2.5 bg-white border border-brand/35 focus:border-brand rounded-ctl text-xs text-ink placeholder-subtle"
        />
        {(loadingSuggestions || fetchingDetails) && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-brand">
            {t('Поиск...', 'Syncing...')}
          </span>
        )}

        {/* Autocomplete Suggestions Dropdown */}
        {suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-ink/[0.16] rounded-card shadow-2xl overflow-hidden max-h-60 overflow-y-auto">
            {suggestions.map((sug, idx) => {
              const pred = sug.placePrediction;
              if (!pred) return null;
              return (
                <button
                  key={pred.placeId || `sug_${idx}`}
                  type="button"
                  onClick={() => void handleSelectSuggestion(sug)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-ink/[0.06] border-b border-ink/[0.05] last:border-b-0 flex items-start gap-2.5 cursor-pointer transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">
                      {pred.mainText?.text || pred.text?.text}
                    </div>
                    {pred.secondaryText?.text && (
                      <div className="text-xs text-muted truncate">
                        {pred.secondaryText.text}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Error Bar with Retry */}
      {searchError && (
        <div className="px-3 py-2 rounded-ctl bg-danger/10 border border-danger/30 text-xs text-danger flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {searchError}
          </span>
          <button
            type="button"
            onClick={() => {
              lastFetchedKeyRef.current = null;
              setRetryTick((c) => c + 1);
            }}
            className="px-2 py-0.5 rounded bg-danger/20 hover:bg-danger/30 text-danger inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            {t('Повтор', 'Retry')}
          </button>
        </div>
      )}

      {/* Selected Google Place Preview & One-Click Import Card */}
      {pendingPlace && (
        <div className="p-3.5 rounded-card bg-confirmed/10 border border-confirmed/35 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-confirmed">
                <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{t('Найдено в Google Maps', 'Found on Google Maps')}</span>
              </div>
              <div className="text-sm font-display font-bold text-ink mt-0.5">
                {pendingPlace.displayName}
              </div>
              <div className="text-xs text-body">{pendingPlace.formattedAddress}</div>
              <div className="text-xs font-mono text-muted mt-0.5">
                {t('Район:', 'District:')} {pendingPlace.area} · {pendingPlace.coordinates.lat.toFixed(5)},{' '}
                {pendingPlace.coordinates.lng.toFixed(5)}
              </div>
            </div>
            {pendingPlace.googleMapsUri && (
              <a
                href={pendingPlace.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-ctl bg-white border border-line text-xs text-brand hover:border-brand inline-flex items-center gap-1 shrink-0"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Google Maps</span>
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onImportPlace(pendingPlace, true);
                setPendingPlace(null);
              }}
              className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-ctl text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {t(
                  'Импортировать название, адрес и расстояния',
                  'Import Complex Name, Address & Distances'
                )}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onImportPlace(pendingPlace, false);
                setPendingPlace(null);
              }}
              className="px-3 py-1.5 bg-wash hover:bg-sand text-ink font-medium rounded-ctl text-xs cursor-pointer"
            >
              {t('Только адрес, пин и расстояния', 'Location, Pin & Distances Only')}
            </button>
          </div>
        </div>
      )}

      {/* Synced Status Strip */}
      {!pendingPlace && (googlePlaceId || googleMapsUri) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-ctl bg-white border border-confirmed/25 text-xs">
          <span className="inline-flex items-center gap-1.5 text-confirmed">
            <CheckCircle className="w-3.5 h-3.5" />
            <span>{t('Локация синхронизирована с Google Maps', 'Synced with Google Maps')}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAutoFillDistances(computeNearbyDistances(coordinates, destinationId))}
              className="text-brand hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Navigation className="w-3 h-3" />
              <span>{t('Пересчитать расстояния', 'Recalculate Distances')}</span>
            </button>
            {googleMapsUri && (
              <a
                href={googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted hover:text-ink inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{t('Открыть карту', 'Open Maps')}</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* Interactive Pin Map */}
      <div className="relative h-56 w-full rounded-card overflow-hidden border border-line bg-mist">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
          defaultCenter={coordinates}
          defaultZoom={14}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          colorScheme="LIGHT"
          style={{ width: '100%', height: '100%' }}
          onClick={(e) => {
            const latLng = e.detail?.latLng;
            if (latLng) {
              onChangeCoordinates({
                lat: Number(latLng.lat.toFixed(6)),
                lng: Number(latLng.lng.toFixed(6)),
              });
            }
          }}
        >
          <MapPanHelper target={coordinates} />
          <AdvancedMarker
            position={coordinates}
            draggable
            onDragEnd={(e) => {
              const pos = e.latLng;
              if (pos) {
                const lat = typeof pos.lat === 'function' ? pos.lat() : Number(pos.lat);
                const lng = typeof pos.lng === 'function' ? pos.lng() : Number(pos.lng);
                onChangeCoordinates({
                  lat: Number(lat.toFixed(6)),
                  lng: Number(lng.toFixed(6)),
                });
              }
            }}
          >
            <div className="px-2.5 py-1 rounded-ctl bg-brand text-white border-2 border-white shadow-xl text-xs font-bold flex items-center gap-1 cursor-grab">
              <MapPin className="w-3.5 h-3.5" />
              <span>{t('Точка объекта', 'Property Pin')}</span>
            </div>
          </AdvancedMarker>
        </GoogleMap>

        <div className="pointer-events-none absolute bottom-2 left-2 px-2.5 py-1 rounded-ctl bg-mist/85 border border-line text-xs text-body">
          {t(
            'Нажмите на карту или перетащите маркер для точной посадки комплекса',
            'Click map or drag pin to set exact entrance / villa gate'
          )}
        </div>
      </div>
    </div>
  );
}

export default function GoogleMapsLocationPicker({
  destinationId,
  coordinates,
  address,
  area,
  googlePlaceId,
  googleMapsUri,
  onChangeCoordinates,
  onChangeAddress,
  onImportPlace,
  onAutoFillDistances,
}: GoogleMapsLocationPickerProps) {
  const MAPS_API_KEY = useMapsApiKey();
  const { lang, t } = useLanguage();
  const [mapsError, setMapsError] = useState(false);

  const region = destinationId === 'bali' ? 'ID' : 'TH';
  const canUseGoogleMaps = Boolean(MAPS_API_KEY && !mapsError);

  const safeCoords = useMemo<ProjectCoordinates>(() => {
    const def = DESTINATION_CENTER[destinationId] || DESTINATION_CENTER.phuket;
    const lat = Number.isFinite(coordinates.lat) ? coordinates.lat : def.lat;
    const lng = Number.isFinite(coordinates.lng) ? coordinates.lng : def.lng;
    return { lat, lng };
  }, [coordinates.lat, coordinates.lng, destinationId]);

  return (
    <div className="bg-mist border border-ink/[0.1] p-4 rounded-card space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-brand" />
          <div>
            <span className="text-ink font-semibold block">
              {t('Локация и синхронизация с Google Maps', 'Location & Google Maps Sync')}
            </span>
            <span className="text-xs text-muted">
              {t(
                'Найдите ЖК, отель или адрес — координаты, район и расстояния до пляжа и аэропорта подтянутся автоматически.',
                'Search a complex, resort, or street address — coordinates, district & nearby distances import in one click.'
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={!validPoint(coordinates)}
          onClick={() => onAutoFillDistances(computeNearbyDistances(coordinates, destinationId))}
          className="px-2.5 py-1.5 rounded-ctl bg-white hover:bg-wash border border-line text-xs text-brand font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>{t('Авто-расчёт расстояний', 'Auto-fill Nearby Distances')}</span>
        </button>
      </div>

      {canUseGoogleMaps ? (
        <GoogleMapsProvider
          apiKey={MAPS_API_KEY}
          language={lang}
          region={region}
          onError={() => setMapsError(true)}
        >
          <PlacesAutocompleteAndMapInner
            destinationId={destinationId}
            coordinates={safeCoords}
            area={area}
            googlePlaceId={googlePlaceId}
            googleMapsUri={googleMapsUri}
            onChangeCoordinates={onChangeCoordinates}
            onImportPlace={onImportPlace}
            onAutoFillDistances={items => { if (validPoint(coordinates)) onAutoFillDistances(items); }}
          />
        </GoogleMapsProvider>
      ) : (
        <div className="p-3 rounded-ctl bg-white border border-line text-xs text-muted">
          {t(
            'Введите точный адрес и координаты вручную ниже, затем нажмите «Авто-расчёт расстояний».',
            'Enter exact street address and coordinates below, then click "Auto-fill Nearby Distances".'
          )}
        </div>
      )}

      {!validPoint(coordinates) && (
        <p className="text-xs text-muted">{t('Центр карты служит ориентиром. Чтобы показать объект на карте, укажите его точные координаты.', 'The map center is a reference only. Set exact coordinates to display this listing on the map.')}</p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
        <div className="sm:col-span-6">
          <label className="text-muted block mb-1 text-xs">
            {t('Полный адрес объекта', 'Full Street Address')}
          </label>
          <input
            type="text"
            placeholder={t('88/12 Bangtao Beach Rd, Phuket', '88/12 Bangtao Beach Rd, Phuket')}
            value={address}
            onChange={(e) => onChangeAddress(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl text-xs text-ink"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="text-muted block mb-1 text-xs">
            {t('Широта (Lat)', 'Latitude')}
          </label>
          <input
            type="number"
            step="any" min={-90} max={90}
            aria-label={t('Широта', 'Latitude')}
            value={Number.isFinite(coordinates.lat) ? coordinates.lat : ''}
            onChange={(e) =>
              onChangeCoordinates({
                lat: e.currentTarget.valueAsNumber,
                lng: coordinates.lng,
              })
            }
            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-xs text-ink"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="text-muted block mb-1 text-xs">
            {t('Долгота (Lng)', 'Longitude')}
          </label>
          <input
            type="number"
            step="any" min={-180} max={180}
            aria-label={t('Долгота', 'Longitude')}
            value={Number.isFinite(coordinates.lng) ? coordinates.lng : ''}
            onChange={(e) =>
              onChangeCoordinates({
                lat: coordinates.lat,
                lng: e.currentTarget.valueAsNumber,
              })
            }
            className="w-full px-3 py-2 bg-white border border-ink/[0.1] rounded-ctl font-mono text-xs text-ink"
          />
        </div>
      </div>
    </div>
  );
}
