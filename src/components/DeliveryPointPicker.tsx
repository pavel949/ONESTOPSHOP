import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, ExternalLink } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useMapsApiKey } from '../services/mapsKey';
import GoogleMapsProvider, { GMP_ATTRIBUTION_IDS } from './GoogleMapsProvider';
import {
  mapUrl,
  parseDeliveryPoint,
  type DeliveryPoint,
} from '../domain/deliveryPoint';

type Props = {
  value?: DeliveryPoint;
  onChange: (point?: DeliveryPoint) => void;
  destinationId?: string;
};

// Viewports are never submitted as the customer's actual location.
const centers: Record<string, DeliveryPoint> = {
  phuket: { lat: 7.9519, lng: 98.3381 },
  bali: { lat: -8.65, lng: 115.14 },
  chiang_mai: { lat: 18.7961, lng: 98.9692 },
  bangkok: { lat: 13.7563, lng: 100.5018 },
};
const coordinates = (point?: DeliveryPoint) =>
  point ? `${point.lat}, ${point.lng}` : '';

function PanToPoint({ point }: { point?: DeliveryPoint }) {
  const map = useMap();
  const lat = point?.lat;
  const lng = point?.lng;
  useEffect(() => {
    if (map && lat !== undefined && lng !== undefined) {
      map.panTo({ lat, lng });
      if ((map.getZoom() ?? 0) < 16) map.setZoom(16);
    }
  }, [map, lat, lng]);
  return null;
}

export default function DeliveryPointPicker({
  value,
  onChange,
  destinationId = 'phuket',
}: Props) {
  const { t, lang } = useLanguage();
  const key = useMapsApiKey();
  const id = useId();
  const [mapOpen, setMapOpen] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [pending, setPending] = useState(false);
  const [gpsError, setGpsError] = useState(false);
  const [accuracy, setAccuracy] = useState<number>();
  const [draft, setDraft] = useState<string>();
  const request = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const invalid =
    draft !== undefined && !!draft.trim() && !parseDeliveryPoint(draft);
  const label = t(
    'Координаты или ссылка Google Maps',
    'Coordinates or Google Maps link',
  );
  const button =
    'inline-flex min-h-11 items-center gap-1.5 rounded-ctl border border-brand/20 bg-white px-3 font-medium text-brand disabled:opacity-60';
  useEffect(() => {
    setPending(false);
    setGpsError(false);
    setAccuracy(undefined);
    setMapOpen(false);
    setDraft(undefined);
    return () => {
      ++request.current;
    };
  }, [destinationId]);

  function update(point?: DeliveryPoint, text?: string, metres?: number) {
    // A delayed geolocation response must never replace a newer manual selection.
    ++request.current;
    setPending(false);
    setGpsError(false);
    setAccuracy(metres);
    setDraft(text);
    onChange(point);
  }

  function pin(lat: number, lng: number, metres?: number) {
    const point = parseDeliveryPoint(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    if (point) update(point, undefined, metres);
    else {
      setPending(false);
      setGpsError(true);
    }
  }

  function locate() {
    const token = ++request.current;
    const fail = () => {
      if (token !== request.current) return;
      setPending(false);
      setGpsError(true);
    };
    setPending(true);
    setGpsError(false);
    try {
      if (!navigator.geolocation) return fail();
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (token !== request.current) return;
          if (input.current?.matches(':disabled')) {
            setPending(false);
            return;
          }
          pin(coords.latitude, coords.longitude, Math.ceil(coords.accuracy));
        },
        fail,
        { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 },
      );
    } catch {
      fail();
    }
  }

  return (
    <section
      className="delivery-pin min-w-0 space-y-3 rounded-card border border-line bg-mist p-4 text-sm text-ink"
      aria-labelledby={id + '-title'}
    >
      <h4
        id={id + '-title'}
        className="flex items-center gap-2 text-sm font-semibold text-ink"
      >
        <MapPin size={16} aria-hidden="true" />
        {t('Точка на карте', 'Map pin')}
      </h4>
      <p>
        {t(
          'Укажите, куда приехать. Доступ к геолокации понадобится только при выборе «Моё местоположение».',
          'Choose a pin to share with the provider. We request your location once, only when you tap the button.',
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={button}
          disabled={pending}
          onClick={locate}
        >
          <Navigation size={14} aria-hidden="true" />
          {pending
            ? t('Определяем…', 'Locating…')
            : t('Моё местоположение', 'Use my location')}
        </button>
        {key && !mapError && (
          <button
            type="button"
            className={button}
            aria-expanded={mapOpen}
            onClick={() => setMapOpen(!mapOpen)}
          >
            {mapOpen
              ? t('Скрыть карту', 'Hide map')
              : t('Выбрать на карте', 'Pick on map')}
          </button>
        )}
      </div>
      {gpsError && (
        <p role="alert" className="text-danger">
          {t(
            'Не удалось определить местоположение. Выберите точку на карте или введите координаты.',
            'Location unavailable. Enter coordinates manually.',
          )}
        </p>
      )}
      {mapError && (
        <p role="alert">
          {t(
            'Карта недоступна. Введите координаты или вставьте ссылку.',
            'Map unavailable. Enter coordinates or paste a link.',
          )}
        </p>
      )}
      {key && mapOpen && !mapError && (
        <>
          <p>
            {t(
              'Коснитесь карты или перетащите метку к месту встречи.',
              'Tap the map or drag the pin to your meeting point.',
            )}
          </p>
          <div className="h-56 w-full overflow-hidden rounded-card">
            <GoogleMapsProvider
              apiKey={key}
              language={lang}
              region={destinationId === 'bali' ? 'ID' : 'TH'}
              onError={() => setMapError(true)}
            >
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
                defaultCenter={
                  value ?? centers[destinationId] ?? centers.phuket
                }
                defaultZoom={value ? 16 : 11}
                gestureHandling="greedy"
                streetViewControl={false}
                mapTypeControl={false}
                style={{ width: '100%', height: '100%' }}
                onClick={(e) => {
                  const pos = e.detail.latLng;
                  if (pos) pin(pos.lat, pos.lng);
                }}
              >
                <PanToPoint point={value} />
                {value && (
                  <AdvancedMarker
                    position={value}
                    draggable
                    onDragEnd={(e) => {
                      if (e.latLng) pin(e.latLng.lat(), e.latLng.lng());
                    }}
                  />
                )}
              </GoogleMap>
            </GoogleMapsProvider>
          </div>
        </>
      )}
      <label className="block" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        ref={input}
        type="text"
        autoComplete="off"
        spellCheck={false}
        maxLength={2048}
        className="min-h-11 w-full min-w-0 rounded-ctl border border-line bg-white px-3 text-base"
        placeholder="7.951900, 98.338100"
        aria-invalid={invalid}
        aria-describedby={invalid ? id + '-error' : undefined}
        value={draft ?? coordinates(value)}
        onChange={(e) =>
          update(parseDeliveryPoint(e.target.value), e.target.value)
        }
        onBlur={() => {
          if (!invalid) setDraft(undefined);
        }}
      />
      {invalid && (
        <p id={id + '-error'} role="alert" className="text-danger">
          {t(
            'Не удалось найти место. Введите широту и долготу через запятую или вставьте полную ссылку на Карты Google с координатами.',
            'Pin not added. Enter latitude and longitude separated by a comma or a full Google Maps link with coordinates.',
          )}
        </p>
      )}
      <div aria-live="polite">
        {value && (
          <>
            <p>
              {t(
                'Проверьте точку перед отправкой.',
                'Check the pin before sending.',
              )}{' '}
              {accuracy !== undefined && `±${accuracy} ${t('м', 'm')}`}
            </p>
            <a
              href={mapUrl(value)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 underline"
            >
              <ExternalLink size={14} aria-hidden="true" />
              {t('Открыть в Google Maps', 'Open in Google Maps')}
            </a>
          </>
        )}
        {(value || draft || pending) && (
          <button
            type="button"
            className="min-h-11 px-3 underline"
            onClick={() => update()}
          >
            {t('Очистить', 'Clear')}
          </button>
        )}
      </div>
    </section>
  );
}
