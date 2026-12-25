import {areaLabel} from '../domain/areaNames';
import React, { useEffect, useRef, useState } from 'react';
import { Compass } from 'lucide-react';
import { resolvePropertyGallery } from '../assets/media';
import { useLanguage } from '../i18n';
import { useMapsApiKey } from '../services/mapsKey';
import { phuketCoast, phuketPlaces } from '../data/phuketCoast';
import ProjectInteractiveMap from './ProjectInteractiveMap';

type MapProps = React.ComponentProps<typeof ProjectInteractiveMap>;

// RealEstateHub supplies only listings with verified coordinates.
export default function RentalResultsMap(props: MapProps) {
  const key = useMapsApiKey();
  return key ? <ProjectInteractiveMap {...props} /> : <CoordinatePlot {...props} />;
}

function CoordinatePlot({
  projects = [], selectedProjectId, heightClassName, markerLabel, onSelectProject, onOpenProject,
}: MapProps) {
  const { t } = useLanguage();
  const plot = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 280, height: 230 });
  useEffect(() => {
    if (!plot.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);

  const active = projects.find(p => p.id === selectedProjectId) || projects[0];
  if (!active) return null;
  const latitudes = projects.map(p => p.coordinates!.lat);
  const longitudes = projects.map(p => p.coordinates!.lng);
  // On Phuket keep the west shore in view and never zoom closer than the outline is accurate.
  const island = active.destinationId === 'phuket' && longitudes.every(lng => lng > 98.2 && lng < 98.7);
  const middle = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
  const south = Math.min(...latitudes, island ? middle - 0.06 : 90);
  const north = Math.max(...latitudes, island ? middle + 0.06 : -90);
  const west = Math.min(...longitudes, island ? 98.255 : 180);
  const east = Math.max(...longitudes, island ? 98.36 : -180);
  const cosine = Math.cos((south + north) * Math.PI / 360);
  const scale = Math.max(0, Math.min(
    (size.width - 120) / Math.max(1e-8, (east - west) * cosine),
    (size.height - 56) / Math.max(1e-8, north - south),
  ));

  const place = (lat: number, lng: number) => ({
    x: size.width / 2 + (lng - (west + east) / 2) * cosine * scale,
    y: size.height / 2 - (lat - (south + north) / 2) * scale,
  });

  // Keep actual positions. Group overlapping labels instead of moving pins.
  const groups: { x: number; y: number; items: typeof projects }[] = [];
  for (const project of projects) {
    const { lat, lng } = project.coordinates!;
    const { x, y } = place(lat, lng);
    const nearby = groups.find(group => Math.abs(group.x - x) < 112 && Math.abs(group.y - y) < 46);
    if (nearby) nearby.items.push(project);
    else groups.push({ x, y, items: [project] });
  }

  const activePhoto = resolvePropertyGallery(active.id, active.area, active.destinationId, active.galleryImages)[0];

  return (
    <div className={`flex flex-col overflow-hidden rounded-card border border-line bg-ocean-50 shadow-card min-h-64 ${heightClassName}`}>
      <div className="flex items-center justify-between px-4 pt-3 pb-1 text-xs font-semibold text-ocean-ink">
        <span className="inline-flex items-center gap-1.5">
          <Compass className="size-3.5 text-ocean" aria-hidden="true" />
          {island ? t('Карта района', 'Area map') : t('Схема по координатам', 'Verified map plot')}
        </span>
        <a className="inline-flex min-h-11 items-center underline" target="_blank" rel="noopener noreferrer"
          href={`https://www.google.com/maps/search/?api=1&query=${active.coordinates!.lat},${active.coordinates!.lng}`}>
          {t('Открыть в Google Maps', 'Open in Google Maps')}
        </a>
      </div>
      <div
        ref={plot}
        className="relative flex-1 my-1 mx-2 overflow-hidden rounded-ctl border border-line-soft bg-field/40"
        style={island ? undefined : {
          backgroundImage: 'radial-gradient(var(--color-ocean) 0.75px, transparent 0.75px)',
          backgroundSize: '20px 20px',
        }}
      >
        {island && (
          <svg data-map-coast="" aria-hidden="true" className="absolute inset-0 size-full bg-ocean-50">
            {phuketCoast.map((shore, i) => (
              <polygon key={i} className="fill-mist stroke-line" strokeWidth={1.5} strokeLinejoin="round"
                points={shore.map(([lng, lat]) => { const p = place(lat, lng); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ')} />
            ))}
            {phuketPlaces.map(([name, lat, lng]) => {
              const p = place(lat, lng);
              const hidden = p.x < 30 || p.x > size.width - 30 || p.y < 16 || p.y > size.height - 8 ||
                groups.some(g => Math.abs(g.x - p.x) < 95 && Math.abs(g.y - p.y) < 28);
              return hidden ? null : (
                <text key={name} x={p.x} y={p.y} textAnchor="middle" fontSize={12} fontWeight={500} className="fill-muted">{areaLabel(name, t)}</text>
              );
            })}
          </svg>
        )}
        {groups.map(({ x, y, items }) => {
          const selected = items.indexOf(active);
          const first = items[0];
          const label = items.length > 1
            ? t(`Рядом · ${items.length}`, `Nearby · ${items.length}`)
            : markerLabel?.(first) || first.title;
          return (
            <button
              type="button"
              key={first.id}
              aria-pressed={selected >= 0}
              aria-label={items.length === 1 ? first.title : label}
              title={items.map(item => item.title).join(', ')}
              style={{ left: x, top: y }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 min-h-11 min-w-11 max-w-[128px] text-xs font-mono font-semibold tabular-nums cursor-pointer transition-transform ${
                selected >= 0 ? 'z-20 scale-105' : 'z-10 hover:scale-105'
              }`}
              onClick={() => onSelectProject?.(items[(selected + 1) % items.length].id)}
            >
              <span
                className={`block truncate rounded-full border px-3 py-1.5 shadow-card transition-colors ${
                  selected >= 0
                    ? 'bg-navy-surface text-white border-navy-surface'
                    : 'bg-field text-ink border-line hover:border-ocean'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-3 border-t border-line bg-field p-3 text-sm">
        {activePhoto && (
          <img
            src={activePhoto}
            alt={active.title}
            className="size-14 shrink-0 rounded-ctl object-cover bg-mist"
            loading="lazy"
          />
        )}
        <div className="flex-1 min-w-0">
          <select
            value={active.id}
            aria-label={t('Объект на схеме', 'Property on map')}
            className="block w-full truncate font-display font-semibold text-ink bg-transparent min-h-8 cursor-pointer"
            onChange={e => onSelectProject?.(e.target.value)}
          >
            {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
          </select>
          <p className="truncate font-mono text-xs font-medium text-muted tabular-nums">
            {[areaLabel(active.area, t), markerLabel?.(active)].filter(value => value && value !== active.title).join(' · ')}
          </p>
        </div>
        <button
          type="button"
          className="min-h-11 shrink-0 rounded-full bg-navy-surface hover:bg-brand-hover px-4 text-xs font-semibold text-white cursor-pointer transition-colors"
          onClick={() => onOpenProject?.(active.id)}
        >
          {t('Открыть', 'Open')}
        </button>
      </div>
    </div>
  );
}
