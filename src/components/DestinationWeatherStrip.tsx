import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  RefreshCw,
  Sun,
  Wind,
} from 'lucide-react';
import { useLanguage } from '../i18n';

interface DestinationCoords {
  lat: number;
  lng: number;
  tz: string;
}

const DESTINATION_WEATHER_COORDS: Record<string, DestinationCoords> = {
  phuket: { lat: 7.8804, lng: 98.3923, tz: 'Asia/Bangkok' },
  bali: { lat: -8.65, lng: 115.14, tz: 'Asia/Makassar' },
  chiang_mai: { lat: 18.7883, lng: 98.9853, tz: 'Asia/Bangkok' },
  bangkok: { lat: 13.7563, lng: 100.5018, tz: 'Asia/Bangkok' },
};

export interface WeatherDay {
  date: string;
  code: number;
  maxC: number;
  minC: number;
  rainProb: number;
}

export interface DestinationWeatherData {
  fetchedAt: number;
  tempC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  code: number;
  days: WeatherDay[];
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const memoryCache = new Map<string, DestinationWeatherData>();

function readCachedWeather(key: string): DestinationWeatherData | null {
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.fetchedAt < CACHE_TTL_MS) return mem;
  try {
    const raw = window.sessionStorage.getItem('myuno_weather_' + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DestinationWeatherData;
    if (
      parsed &&
      typeof parsed.fetchedAt === 'number' &&
      Date.now() - parsed.fetchedAt < CACHE_TTL_MS &&
      Array.isArray(parsed.days) &&
      parsed.days.length > 0
    ) {
      memoryCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage access errors in restricted iframe contexts.
  }
  return null;
}

function writeCachedWeather(key: string, data: DestinationWeatherData): void {
  memoryCache.set(key, data);
  try {
    window.sessionStorage.setItem('myuno_weather_' + key, JSON.stringify(data));
  } catch {
    // Ignore storage quota / tracking-prevention blocks.
  }
}

type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'drizzle' | 'rain' | 'storm';

function classifyWmo(code: number): { kind: WeatherKind; ru: string; en: string; rainy: boolean } {
  if (code === 0) return { kind: 'clear', ru: 'Ясно', en: 'Clear', rainy: false };
  if (code === 1) return { kind: 'partly', ru: 'Малооблачно', en: 'Mostly clear', rainy: false };
  if (code === 2) return { kind: 'partly', ru: 'Переменная облачность', en: 'Partly cloudy', rainy: false };
  if (code === 3 || code === 45 || code === 48) return { kind: 'cloudy', ru: 'Облачно', en: 'Cloudy', rainy: false };
  if (code >= 51 && code <= 57) return { kind: 'drizzle', ru: 'Небольшой дождь', en: 'Light rain', rainy: true };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      kind: 'rain',
      ru: code >= 80 ? 'Кратковременный ливень' : 'Дождь',
      en: code >= 80 ? 'Rain showers' : 'Rain',
      rainy: true,
    };
  }
  if (code >= 95) return { kind: 'storm', ru: 'Гроза', en: 'Thunderstorm', rainy: true };
  return { kind: 'partly', ru: 'Переменная облачность', en: 'Partly cloudy', rainy: false };
}

function WeatherIcon({ kind, className = 'size-5' }: { kind: WeatherKind; className?: string }) {
  switch (kind) {
    case 'clear':
      return <Sun className={`${className} text-ochre`} aria-hidden="true" />;
    case 'partly':
      return <CloudSun className={`${className} text-ochre`} aria-hidden="true" />;
    case 'cloudy':
      return <Cloud className={`${className} text-muted`} aria-hidden="true" />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-ocean`} aria-hidden="true" />;
    case 'rain':
      return <CloudRain className={`${className} text-ocean`} aria-hidden="true" />;
    case 'storm':
      return <CloudLightning className={`${className} text-brand`} aria-hidden="true" />;
  }
}

function shortDayLabel(isoDate: string, index: number, lang: string, t: (ru: string, en: string) => string): string {
  if (index === 0) return t('Сегодня', 'Today');
  if (index === 1) return t('Завтра', 'Tomorrow');
  const parsed = new Date(isoDate + 'T12:00:00Z');
  if (Number.isNaN(parsed.getTime())) return isoDate.slice(5);
  try {
    const formatted = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
      weekday: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(parsed);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return isoDate.slice(5);
  }
}

export interface DestinationWeatherStripProps {
  destinationId: string;
  destinationName: string;
  onOpenRainyDay?: () => void;
}

export default function DestinationWeatherStrip({
  destinationId,
  destinationName,
  onOpenRainyDay,
}: DestinationWeatherStripProps) {
  const { t, lang } = useLanguage();
  const key = DESTINATION_WEATHER_COORDS[destinationId] ? destinationId : 'phuket';
  const coords = DESTINATION_WEATHER_COORDS[key];

  const [data, setData] = useState<DestinationWeatherData | null>(() => readCachedWeather(key));
  const [loading, setLoading] = useState<boolean>(() => !readCachedWeather(key));
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const dataRef = useRef<DestinationWeatherData | null>(data);
  dataRef.current = data;
  const activeControllerRef = useRef<AbortController | null>(null);

  const fetchWeather = useCallback(
    (force: boolean) => {
      const cached = !force ? readCachedWeather(key) : null;
      if (cached) {
        setData(cached);
        setLoading(false);
        setRefreshing(false);
        setFailed(false);
        return;
      }

      activeControllerRef.current?.abort();
      const controller = new AbortController();
      activeControllerRef.current = controller;

      const hasExisting = Boolean(dataRef.current);
      if (hasExisting) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setFailed(false);

      const params = new URLSearchParams({
        latitude: String(coords.lat),
        longitude: String(coords.lng),
        current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        forecast_days: '5',
        timezone: coords.tz,
      });

      fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
        signal: controller.signal,
      })
        .then((res) => {
          if (!res.ok) throw new Error('Weather unavailable');
          return res.json();
        })
        .then((json: {
          current?: {
            temperature_2m?: number;
            apparent_temperature?: number;
            relative_humidity_2m?: number;
            weather_code?: number;
            wind_speed_10m?: number;
          };
          daily?: {
            time?: string[];
            weather_code?: number[];
            temperature_2m_max?: number[];
            temperature_2m_min?: number[];
            precipitation_probability_max?: number[];
          };
        }) => {
          const cur = json.current;
          const daily = json.daily;
          const times = Array.isArray(daily?.time) ? daily.time : [];
          if (!cur || typeof cur.temperature_2m !== 'number' || times.length === 0) {
            throw new Error('Incomplete weather payload');
          }
          const days: WeatherDay[] = times.slice(0, 5).map((date, i) => ({
            date,
            code: Number(daily?.weather_code?.[i] ?? cur.weather_code ?? 0),
            maxC: Math.round(Number(daily?.temperature_2m_max?.[i] ?? cur.temperature_2m)),
            minC: Math.round(Number(daily?.temperature_2m_min?.[i] ?? cur.temperature_2m)),
            rainProb: Math.max(0, Math.min(100, Math.round(Number(daily?.precipitation_probability_max?.[i] ?? 0)))),
          }));
          const next: DestinationWeatherData = {
            fetchedAt: Date.now(),
            tempC: Math.round(cur.temperature_2m),
            feelsLikeC: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m)),
            humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
            windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
            code: Number(cur.weather_code ?? 0),
            days,
          };
          writeCachedWeather(key, next);
          setData(next);
          setLoading(false);
          setRefreshing(false);
        })
        .catch((err) => {
          if ((err as Error)?.name === 'AbortError') return;
          setLoading(false);
          setRefreshing(false);
          if (!dataRef.current) setFailed(true);
        });
    },
    [key, coords.lat, coords.lng, coords.tz],
  );

  // Initial load + destination switch
  useEffect(() => {
    const cached = readCachedWeather(key);
    if (cached) {
      setData(cached);
      setLoading(false);
      setFailed(false);
    } else {
      setData(null);
      fetchWeather(false);
    }
    return () => {
      activeControllerRef.current?.abort();
    };
  }, [key, fetchWeather]);

  // Automatic background refresh every 15 minutes while visible, plus immediate check on tab return / reconnect
  useEffect(() => {
    const refreshIfStale = () => {
      if (document.visibilityState === 'hidden') return;
      const current = dataRef.current;
      if (!current || Date.now() - current.fetchedAt >= CACHE_TTL_MS) {
        fetchWeather(true);
      }
    };

    const intervalId = window.setInterval(refreshIfStale, CACHE_TTL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshIfStale();
    };
    const onOnline = () => refreshIfStale();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [fetchWeather]);

  if (loading && !data) {
    return (
      <div
        data-destination-weather=""
        aria-busy="true"
        aria-label={t(`Погода: ${destinationName}`, `Weather in ${destinationName}`)}
        className="rounded-card border border-line bg-cream p-3.5 sm:p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="space-y-1.5">
          <div className="h-5 w-44 rounded bg-mist animate-pulse" />
          <div className="h-4 w-64 rounded bg-mist animate-pulse" />
        </div>
        <div className="grid grid-cols-5 gap-2 lg:w-[440px]">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded-ctl bg-mist animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (failed && !data) {
    return (
      <div
        data-destination-weather=""
        className="rounded-card border border-line bg-cream px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted"
      >
        <span>
          {t(
            `Прогноз погоды для направления ${destinationName} временно недоступен.`,
            `Weather forecast for ${destinationName} is temporarily unavailable.`,
          )}
        </span>
        <button
          type="button"
          onClick={() => fetchWeather(true)}
          className="min-h-9 px-2.5 rounded-ctl border border-line bg-field text-ink font-semibold inline-flex items-center gap-1.5 hover:border-ocean cursor-pointer"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          <span>{t('Обновить', 'Retry')}</span>
        </button>
      </div>
    );
  }

  if (!data) return null;

  const nowInfo = classifyWmo(data.code);
  const todayForecast = data.days[0];
  const rainyToday = nowInfo.rainy || (todayForecast?.rainProb ?? 0) >= 50;
  const windySea = data.windKmh >= 24;
  const updatedTime = (() => {
    try {
      return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: coords.tz,
      }).format(new Date(data.fetchedAt));
    } catch {
      return '';
    }
  })();

  return (
    <div
      data-destination-weather=""
      aria-label={t(`Погода сейчас и на ближайшие дни: ${destinationName}`, `Current weather and 5-day forecast in ${destinationName}`)}
      className="rounded-card border border-line bg-cream p-3.5 sm:p-4 flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between"
    >
      {/* Current weather summary */}
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <WeatherIcon kind={nowInfo.kind} className="size-6 shrink-0" />
          <span className="font-display text-2xl font-bold text-ink tabular-nums leading-none">
            {data.tempC}°C
          </span>
          <span className="text-sm font-semibold text-ink">
            {t(nowInfo.ru, nowInfo.en)}
          </span>
          <span className="text-xs text-muted" aria-hidden="true">·</span>
          <span className="text-xs font-medium text-muted">
            {t(`Сейчас · ${destinationName}`, `Now · ${destinationName}`)}
          </span>
          {updatedTime && (
            <button
              type="button"
              onClick={() => fetchWeather(true)}
              disabled={refreshing}
              title={t('Обновляется автоматически каждые 15 мин. Нажмите, чтобы обновить сейчас.', 'Auto-updates every 15 min. Click to refresh now.')}
              aria-label={t(`Обновить погоду (обновлено в ${updatedTime})`, `Refresh weather (updated ${updatedTime})`)}
              className="inline-flex items-center gap-1 rounded-ctl px-1.5 py-0.5 text-xs text-muted hover:text-ocean hover:bg-field transition-colors cursor-pointer tabular-nums disabled:opacity-60"
            >
              <RefreshCw className={`size-3 shrink-0 ${refreshing ? 'animate-spin text-ocean' : ''}`} aria-hidden="true" />
              <span>{updatedTime}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted tabular-nums">
          <span>
            {t('Ощущается', 'Feels like')} {data.feelsLikeC}°
          </span>
          {data.humidity > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {t('Влажность', 'Humidity')} {data.humidity}%
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Wind className="size-3.5 text-ocean shrink-0" aria-hidden="true" />
            <span>
              {data.windKmh} {t('км/ч', 'km/h')}
            </span>
          </span>
          {todayForecast && todayForecast.rainProb > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5">
                <Droplets className="size-3.5 text-ocean shrink-0" aria-hidden="true" />
                <span>
                  {t('Осадки', 'Rain')} {todayForecast.rainProb}%
                </span>
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs">
          {rainyToday && onOpenRainyDay ? (
            <button
              type="button"
              onClick={onOpenRainyDay}
              className="font-semibold text-ocean hover:text-brand inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{t('Возможен дождь — идеи в помещении', 'Rain likely — see indoor ideas')}</span>
              <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <span className="text-muted">
              {windySea
                ? t('Свежий ветер — уточните волну перед выходом в море', 'Breezy — check sea conditions before boat trips')
                : t('Комфортная погода для пляжа, прогулок и морских маршрутов', 'Comfortable weather for beaches, walks and sea trips')}
            </span>
          )}
        </div>
      </div>

      {/* 5-day forecast strip */}
      <div
        role="list"
        aria-label={t('Прогноз на ближайшие 5 дней', '5-day weather forecast')}
        className="grid grid-cols-5 gap-1.5 sm:gap-2 lg:min-w-[430px] xl:min-w-[470px] shrink-0"
      >
        {data.days.map((day, idx) => {
          const info = classifyWmo(day.code);
          const isToday = idx === 0;
          return (
            <div
              key={day.date}
              role="listitem"
              title={`${shortDayLabel(day.date, idx, lang, t)} · ${t(info.ru, info.en)} · ${day.minC}°…${day.maxC}°C`}
              className={`rounded-ctl border px-1.5 py-2 sm:px-2.5 text-center flex flex-col items-center justify-between gap-1 ${
                isToday ? 'border-ocean/35 bg-field' : 'border-line-soft bg-field/70'
              }`}
            >
              <span className={`text-xs leading-tight truncate max-w-full ${isToday ? 'font-semibold text-ink' : 'font-medium text-muted'}`}>
                {shortDayLabel(day.date, idx, lang, t)}
              </span>
              <WeatherIcon kind={info.kind} className="size-4 shrink-0" />
              <div className="text-xs tabular-nums leading-tight">
                <span className="font-semibold text-ink">{day.maxC}°</span>
                <span className="text-muted">/{day.minC}°</span>
              </div>
              <span className="text-xs text-ocean tabular-nums leading-none min-h-[12px]">
                {day.rainProb >= 15 ? `${day.rainProb}%` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
