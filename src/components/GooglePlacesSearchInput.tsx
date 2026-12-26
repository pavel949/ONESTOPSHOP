import {areaChoices,areaStartsLike,quickChip} from '../domain/areaNames';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Navigation,
  X,
  AlertTriangle,
  RefreshCw,
  Compass,
} from 'lucide-react';
import { ProjectCoordinates } from '../types';
import { useLanguage } from '../i18n';

import { useMapsApiKey } from '../services/mapsKey';
import GoogleMapsProvider, { GMP_ATTRIBUTION_IDS } from './GoogleMapsProvider';

interface SelectedPlacePayload {
  name: string;
  formattedAddress: string;
  area: string;
  coordinates: ProjectCoordinates;
  placeId: string;
  googleMapsUri?: string;
}

const DESTINATION_REGION_CONFIG: Record<
  string,
  { center: ProjectCoordinates; regionCode: string; areas: string[] }
> = {
  phuket: {
    center: { lat: 7.9519, lng: 98.3381 },
    regionCode: 'TH',
    areas: [
      'Bangtao',
      'Layan',
      'Laguna',
      'Cherngtalay',
      'Kamala',
      'Surin',
      'Patong',
      'Kata',
      'Karon',
      'Rawai',
      'Nai Harn',
      'Chalong',
      'Phuket Town',
    ],
  },
  bali: {
    center: { lat: -8.65, lng: 115.14 },
    regionCode: 'ID',
    areas: ['Canggu', 'Berawa', 'Pererenan', 'Seminyak', 'Ubud', 'Uluwatu', 'Sanur', 'Nusa Dua'],
  },
  chiang_mai: {
    center: { lat: 18.7961, lng: 98.9692 },
    regionCode: 'TH',
    areas: ['Nimman', 'Old City', 'Santitham', 'Hang Dong', 'Mae Rim', 'Riverside'],
  },
  bangkok: {
    center: { lat: 13.7563, lng: 100.5018 },
    regionCode: 'TH',
    areas: ['Sukhumvit', 'Thonglor', 'Ekkamai', 'Sathorn', 'Silom', 'Riverside', 'Ari'],
  },
};

function inferAreaFromText(text: string, destinationId: string): string {
  const lower = text.toLowerCase();
  const cfg = DESTINATION_REGION_CONFIG[destinationId] || DESTINATION_REGION_CONFIG.phuket;
  for (const a of cfg.areas) {
    if (lower.includes(a.toLowerCase())) return a;
  }
  if (lower.includes('choeng thale')) return 'Bangtao';
  if (lower.includes('pa tong')) return 'Patong';
  return '';
}

function MiniMapPanHelper({ target }: { target: ProjectCoordinates }) {
  const map = useMap();
  const lat = target.lat;
  const lng = target.lng;
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng]);
  return null;
}

interface GooglePlacesSearchInputProps {
  destinationId?: string;
  value: string;
  onChange: (nextText: string) => void;
  onSelectPlace?: (place: SelectedPlacePayload) => void;
  onCoordinatesChange?: (coords: ProjectCoordinates) => void;
  coordinates?: ProjectCoordinates;
  curatedAreas?: string[];
  placeholder?: string;
  tone?: 'light' | 'dark';
  enableGps?: boolean;
  enableMiniMap?: boolean;
  required?: boolean;
  id?: string;
  ariaLabel?: string;
  errorId?: string;
  className?: string;
  inputClassName?: string;
  leadingIcon?: 'pin' | 'search' | 'none';
}

interface InnerProps extends GooglePlacesSearchInputProps {
  canUsePlacesApi: boolean;
}

function GooglePlacesSearchInputInner({
  destinationId = 'phuket',
  value,
  onChange,
  onSelectPlace,
  onCoordinatesChange,
  coordinates,
  curatedAreas,
  placeholder,
  tone = 'light',
  enableGps = false,
  enableMiniMap = false,
  required = false,
  id,
  ariaLabel,
  errorId,
  className = '',
  inputClassName = '',
  leadingIcon = 'pin',
  canUsePlacesApi,
}: InnerProps) {
  const { t } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;
  const placesLib = useMapsLibrary('places');

  const cfg = DESTINATION_REGION_CONFIG[destinationId] || DESTINATION_REGION_CONFIG.phuket;
  const fallbackCoords = coordinates || cfg.center;

  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownId = React.useId();
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastKeyRef = useRef<string | null>(null);
  const skipNextAutocompleteRef = useRef(false);

  const isDark = tone === 'dark';

  const quickAreas = useMemo(() => {
    const base = areaChoices(curatedAreas ?? cfg.areas, t);
    const q = value.trim().toLowerCase();
    if (!q) return base.slice(0, 6);
    return base.filter(([id]) => areaStartsLike(id, q)).slice(0, 5);
  }, [curatedAreas, cfg.areas, value, t]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastKeyRef.current = null;
    setSuggestions([]);
    setLoading(false);
    setFetchError(null);
  }, []);

  useEffect(() => {
    if (!canUsePlacesApi || !placesLib || !focused) return;
    if (skipNextAutocompleteRef.current) {
      skipNextAutocompleteRef.current = false;
      return;
    }

    const trimmed = value.trim();
    if (trimmed.length < 2) {
      lastKeyRef.current = null;
      setSuggestions([]);
      setLoading(false);
      setFetchError(null);
      return;
    }

    const reqKey = `${trimmed}::${destinationId}::${retryTick}`;
    if (lastKeyRef.current === reqKey) return;

    let cancelled = false;
    let completed = false;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastKeyRef.current = reqKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setLoading(true);
      setFetchError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        locationBias: {
          center: { lat: cfg.center.lat, lng: cfg.center.lng },
          radius: 50000,
        },
        includedRegionCodes: [cfg.regionCode],
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions || []);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setLoading(false);
          setFetchError(
            err instanceof Error
              ? err.message
              : tRef.current('Не удалось загрузить подсказки. Введите адрес вручную.', 'Places search error')
          );
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastKeyRef.current === reqKey) {
        lastKeyRef.current = null;
        setLoading(false);
      }
    };
  }, [
    canUsePlacesApi,
    placesLib,
    focused,
    value,
    destinationId,
    retryTick,
    cfg.center.lat,
    cfg.center.lng,
    cfg.regionCode,
  ]);

  const handleSelectSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setLoading(true);
    setFetchError(null);

    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
      });

      const loc = place.location;
      const lat = loc ? (typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat)) : fallbackCoords.lat;
      const lng = loc ? (typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng)) : fallbackCoords.lng;
      const nextCoords: ProjectCoordinates = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };

      const nameText =
        (typeof place.displayName === 'string'
          ? place.displayName
          : (place.displayName as unknown as { text?: string } | undefined)?.text) ||
        suggestion.placePrediction.mainText?.text ||
        '';
      const formattedAddress =
        place.formattedAddress || suggestion.placePrediction.text?.text || nameText;
      const area = inferAreaFromText(`${nameText} ${formattedAddress}`, destinationId);
      const displayLabel =
        formattedAddress && !formattedAddress.toLowerCase().includes(nameText.toLowerCase())
          ? `${nameText}, ${formattedAddress}`
          : nameText || formattedAddress;

      skipNextAutocompleteRef.current = true;
      onChange(displayLabel);
      if (loc && Number.isFinite(lat) && Number.isFinite(lng)) onCoordinatesChange?.(nextCoords);
      onSelectPlace?.({
        name: nameText,
        formattedAddress,
        area,
        coordinates: nextCoords,
        placeId: place.id || suggestion.placePrediction.placeId || '',
        googleMapsUri: place.googleMapsURI || undefined,
      });
      // An async place lookup must not steal focus if the user has already moved on.
      if (dropdownRef.current?.contains(document.activeElement)) inputRef.current?.focus();
      setFocused(false);
      resetSession();
    } catch (err: unknown) {
      setFetchError(
        err instanceof Error ? err.message : t('Не удалось выбрать адрес', 'Could not load place')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSelectQuickArea = (id: string, areaName: string) => {
    inputRef.current?.focus();
    skipNextAutocompleteRef.current = true;
    onChange(areaName);
    onSelectPlace?.({
      name: areaName,
      formattedAddress: areaName,
      area: id,
      coordinates: fallbackCoords,
      placeId: '',
    });
    setFocused(false);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        skipNextAutocompleteRef.current = true;
        const label = `GPS ${nextCoords.lat.toFixed(4)}, ${nextCoords.lng.toFixed(4)}`;
        onChange(value.trim() ? value : label);
        onCoordinatesChange?.(nextCoords);
        onSelectPlace?.({
          name: label,
          formattedAddress: label,
          area: inferAreaFromText(value, destinationId),
          coordinates: nextCoords,
          placeId: '',
        });
        setShowMiniMap(true);
        setLocatingGps(false);
      },
      () => {
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const showDropdown =
    focused && !errorId && (id !== 'hero-search-query' || value.trim().length > 0) && (suggestions.length > 0 || quickAreas.length > 0 || loading || Boolean(fetchError));

  const navigateSuggestions = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    const target = event.target as HTMLElement;
    const fromInput = target === inputRef.current;
    if (!fromInput && !dropdownRef.current?.contains(target)) return;
    if (event.key === 'Escape' && showDropdown) {
      event.preventDefault();
      event.stopPropagation();
      inputRef.current?.focus();
      setFocused(false);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    if (!showDropdown) {
      if (fromInput) setFocused(true);
      return;
    }
    const buttons = Array.from(dropdownRef.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? []);
    if (!buttons.length) return;
    event.preventDefault();
    const down = event.key === 'ArrowDown';
    const index = buttons.findIndex(button => button === target);
    const next = fromInput ? (down ? 0 : buttons.length - 1) : index + (down ? 1 : -1);
    (buttons[next] ?? inputRef.current)?.focus();
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}
      onKeyDown={navigateSuggestions}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}>
      <div className="relative flex items-center">
        {leadingIcon !== 'none' && (
          <MapPin
            className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
              isDark ? 'text-brand' : 'text-brand'
            }`}
            strokeWidth={1.75}
          />
        )}

        <input
          id={id}
          ref={inputRef}
          aria-controls={showDropdown ? dropdownId : undefined}
          type="text"
          required={required}
          aria-label={ariaLabel || placeholder}
          aria-invalid={errorId ? true : undefined}
          aria-describedby={errorId}
          value={value}
          onClick={() => setFocused(true)}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!focused) setFocused(true);
          }}
          placeholder={
            placeholder ||
            t(
              'Район, отель или адрес…',
              'Area, villa, hotel, or street address...'
            )
          }
          className={
            inputClassName ||
            `w-full min-h-11 ${leadingIcon !== 'none' ? 'pl-9' : 'pl-3.5'} ${
              enableGps || enableMiniMap ? 'pr-22' : 'pr-10'
            } py-2.5 rounded-ctl border text-base outline-none transition-colors ${
              isDark
                ? 'bg-mist border-line focus:border-brand text-ink placeholder-subtle'
                : 'bg-mist border-line focus:border-brand text-ink placeholder-subtle'
            }`
          }
        />

        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {value && (
            <button
              type="button"
              onClick={() => {
                inputRef.current?.focus();
                onChange('');
                resetSession();
              }}
              aria-label={t('Очистить', 'Clear')}
              className={`grid size-9 place-items-center rounded-full cursor-pointer transition-colors ${
                isDark ? 'text-muted hover:text-white hover:bg-ink/10' : 'text-muted hover:text-ink hover:bg-mist'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {enableGps && (
            <button
              type="button"
              onClick={handleUseGps}
              disabled={locatingGps}
              title={t('Моё местоположение', 'Use my GPS location')}
              className={`p-1 rounded cursor-pointer transition-colors ${
                isDark
                  ? 'text-brand hover:bg-ink/[0.08]'
                  : 'text-brand hover:bg-brand/10'
              }`}
            >
              <Navigation className={`w-3.5 h-3.5 ${locatingGps ? 'animate-pulse' : ''}`} />
            </button>
          )}
          {enableMiniMap && canUsePlacesApi && (
            <button
              type="button"
              onClick={() => setShowMiniMap((v) => !v)}
              title={t('Уточнить место на карте Google', 'Pin exact spot on Google Maps')}
              className={`p-1 rounded cursor-pointer transition-colors ${
                showMiniMap
                  ? 'bg-brand text-white'
                  : isDark
                    ? 'text-muted hover:text-brand'
                    : 'text-muted hover:text-brand'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Places + Curated Districts Dropdown */}
      {showDropdown && (
        <div
          ref={dropdownRef}
          id={dropdownId}
          role="group"
          aria-label={t('Подсказки поиска', 'Search suggestions')}
          className={`absolute left-0 right-0 top-full mt-1.5 z-50 rounded-card border shadow-[0_18px_42px_rgba(20,23,26,0.18)] overflow-hidden max-h-72 overflow-y-auto ${
            isDark
              ? 'bg-white border-ink/[0.14] text-ink'
              : 'bg-white border-line text-ink'
          }`}
        >
          {loading && (
            <div
              role="status"
              className={`px-3.5 py-2 text-xs font-mono ${
                isDark ? 'text-brand' : 'text-brand'
              }`}
            >
              {t('Ищем на карте…', 'Searching Google Maps...')}
            </div>
          )}

          {fetchError && (
            <div className="px-3.5 py-2 bg-danger/10 text-xs text-danger flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 truncate">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {fetchError}
              </span>
              <button
                type="button"
                onClick={() => {
                  lastKeyRef.current = null;
                  setRetryTick((c) => c + 1);
                }}
                className="inline-flex items-center gap-1 font-semibold underline shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                {t('Повторить', 'Retry')}
              </button>
            </div>
          )}

          {suggestions.map((sug, idx) => {
            const pred = sug.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || `gp_${idx}`}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void handleSelectSuggestion(sug)}
                className={`w-full px-3.5 py-2.5 text-left flex items-start gap-2.5 border-b last:border-b-0 cursor-pointer transition-colors ${
                  isDark
                    ? 'border-ink/[0.06] hover:bg-ink/[0.06]'
                    : 'border-ink/[0.06] hover:bg-mist'
                }`}
              >
                <MapPin
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    isDark ? 'text-brand' : 'text-brand'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">
                    {pred.mainText?.text || pred.text?.text}
                  </div>
                  {pred.secondaryText?.text && (
                    <div
                      className={`text-xs truncate ${
                        isDark ? 'text-muted' : 'text-muted'
                      }`}
                    >
                      {pred.secondaryText.text}
                    </div>
                  )}
                </div>
              </button>
            );
          })}

          {quickAreas.length > 0 && (
            <div
              className={`px-3.5 py-2 border-t ${
                isDark ? 'border-ink/[0.06] bg-mist/60' : 'border-ink/[0.06] bg-mist/70'
              }`}
            >
              <div
                className={`text-sm font-semibold leading-snug mb-1.5 ${
                  isDark ? 'text-muted' : 'text-muted'
                }`}
              >
                {t('Популярные районы', 'Popular districts & areas')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickAreas.map(([id, areaName]) => (
                  <button
                    key={id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectQuickArea(id, areaName)}
                    className={quickChip}
                  >
                    {areaName}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Optional Inline Pin Dropper Map */}
      {enableMiniMap && showMiniMap && canUsePlacesApi && (
        <div className="mt-2 rounded-card overflow-hidden border border-line h-44 relative">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
            defaultCenter={fallbackCoords}
            defaultZoom={13}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            colorScheme={isDark ? 'DARK' : 'LIGHT'}
            style={{ width: '100%', height: '100%' }}
            onClick={(e) => {
              const latLng = e.detail?.latLng;
              if (latLng) {
                const next = {
                  lat: Number(latLng.lat.toFixed(6)),
                  lng: Number(latLng.lng.toFixed(6)),
                };
                onCoordinatesChange?.(next);
                if (!value.trim()) {
                  skipNextAutocompleteRef.current = true;
                  onChange(`${next.lat.toFixed(5)}, ${next.lng.toFixed(5)}`);
                }
              }
            }}
          >
            <MiniMapPanHelper target={fallbackCoords} />
            <AdvancedMarker
              position={fallbackCoords}
              draggable
              onDragEnd={(e) => {
                const pos = e.latLng;
                if (pos) {
                  const lat = typeof pos.lat === 'function' ? pos.lat() : Number(pos.lat);
                  const lng = typeof pos.lng === 'function' ? pos.lng() : Number(pos.lng);
                  const next = {
                    lat: Number(lat.toFixed(6)),
                    lng: Number(lng.toFixed(6)),
                  };
                  onCoordinatesChange?.(next);
                  if (!value.trim()) {
                    skipNextAutocompleteRef.current = true;
                    onChange(`${next.lat.toFixed(5)}, ${next.lng.toFixed(5)}`);
                  }
                }
              }}
            >
              <div className="px-2 py-1 rounded-ctl bg-brand text-white border-2 border-white shadow-lg text-xs font-bold flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                <span>{t('Точка', 'Pin')}</span>
              </div>
            </AdvancedMarker>
          </GoogleMap>
          <div className="pointer-events-none absolute bottom-1.5 left-2 px-2 py-0.5 rounded-ctl bg-mist/90 text-xs font-mono text-ink border border-line">
            {fallbackCoords.lat.toFixed(4)}, {fallbackCoords.lng.toFixed(4)}
          </div>
        </div>
      )}
    </div>
  );
}

export default function GooglePlacesSearchInput(props: GooglePlacesSearchInputProps) {
  const MAPS_API_KEY = useMapsApiKey();
  const { lang } = useLanguage();
  const [mapsError, setMapsError] = useState(false);

  const region =
    (DESTINATION_REGION_CONFIG[props.destinationId || 'phuket'] || DESTINATION_REGION_CONFIG.phuket)
      .regionCode;
  const canUseGoogleMaps = Boolean(MAPS_API_KEY && !mapsError);

  if (!canUseGoogleMaps) {
    return <GooglePlacesSearchInputInner {...props} canUsePlacesApi={false} />;
  }

  return (
    <GoogleMapsProvider
      apiKey={MAPS_API_KEY}
      language={lang}
      region={region}
      onError={() => setMapsError(true)}
    >
      <GooglePlacesSearchInputInner {...props} canUsePlacesApi={true} />
    </GoogleMapsProvider>
  );
}
