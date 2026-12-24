import {areaLabel} from '../domain/areaNames';
import React, { useEffect, useRef, useState } from 'react';
import { Compass } from 'lucide-react';
import { resolvePropertyGallery } from '../assets/media';
import { useLanguage } from '../i18n';
import { useMapsApiKey } from '../services/mapsKey';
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
  const south = Math.min(...latitudes);
  const north = Math.max(...latitudes);
  const west = Math.min(...longitudes);
  const east = Math.max(...longitudes);
  const cosine = Math.cos((south + north) * Math.PI / 360);
  const scale = Math.max(0, Math.min(
    (size.width - 120) / Math.max(1e-8, (east - west) * cosine),
    (size.height - 56) / Math.max(1e-8, north - south),
  ));

  // Keep actual positions. Group overlapping labels instead of moving pins.
  const groups: { x: number; y: number; items: typeof projects }[] = [];
  for (const project of projects) {
    const { lat, lng } = project.coordinates!;
    const x = size.width / 2 + (lng - (west + east) / 2) * cosine * scale;
    const y = size.height / 2 - (lat - (south + north) / 2) * scale;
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
          {t('Схема по координатам', 'Verified map plot')}
        </span>
        <span className="font-mono tabular-nums text-muted">↑ N · {projects.length}</span>
      </div>
      <div
        ref={plot}
        className="relative flex-1 my-1 mx-2 rounded-ctl border border-line-soft bg-field/40"
        style={{
          backgroundImage: 'radial-gradient(var(--color-ocean) 0.75px, transparent 0.75px)',
          backgroundSize: '20px 20px',
        }}
      >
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
