import React, { useEffect, useRef, useState } from 'react';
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
    (size.width - 116) / Math.max(1e-8, (east - west) * cosine),
    (size.height - 48) / Math.max(1e-8, north - south),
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

  return (
    <div className={`flex flex-col overflow-hidden rounded-2xl border border-line bg-[#edf5f2] min-h-64 ${heightClassName}`}>
      <div className="flex justify-between px-4 pt-3 text-xs font-medium text-[#41635f]">
        <span>{t('Схема по координатам', 'Coordinate view')}</span>
        <span>↑ {t('Север', 'North')}</span>
      </div>
      <div ref={plot} className="relative flex-1 my-2" style={{
        backgroundImage: 'radial-gradient(#bfd6cd 1px, transparent 1px)', backgroundSize: '16px 16px',
      }}>
        {groups.map(({ x, y, items }) => {
          const selected = items.indexOf(active);
          const first = items[0];
          const label = items.length > 1
            ? t(`Рядом · ${items.length}`, `Nearby · ${items.length}`)
            : markerLabel?.(first) || first.title;
          return (
            <button type="button" key={first.id} aria-pressed={selected >= 0}
              aria-label={items.length === 1 ? first.title : label}
              title={items.map(item => item.title).join(', ')}
              style={{ left: x, top: y }}
              className="absolute -translate-x-1/2 -translate-y-1/2 min-h-11 min-w-11 max-w-[108px] text-xs font-semibold"
              onClick={() => onSelectProject?.(items[(selected + 1) % items.length].id)}>
              <span className={`block truncate rounded-full px-3 py-2 shadow-sm ${selected >= 0 ? 'bg-[#075E59] text-white' : 'bg-white text-[#172321]'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 bg-white p-3 text-sm">
        <div className="flex-1 min-w-0">
          <select value={active.id} aria-label={t('Объект на схеме', 'Property on map')}
            className="block w-full truncate font-semibold bg-transparent min-h-10"
            onChange={e => onSelectProject?.(e.target.value)}>
            {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
          </select>
          <p className="truncate text-xs text-muted">
            {[active.area, markerLabel?.(active)].filter(value => value && value !== active.title).join(' · ')}
          </p>
        </div>
        <button type="button" className="min-h-11 px-3 rounded-xl bg-[#075E59] text-white font-semibold"
          onClick={() => onOpenProject?.(active.id)}>{t('Открыть', 'Open')}</button>
      </div>
    </div>
  );
}
