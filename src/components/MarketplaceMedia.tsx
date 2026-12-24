import {areaLabel} from '../domain/areaNames';
import React, { useState } from 'react';
import { Anchor, Briefcase, Car, Compass } from 'lucide-react';
import { useLanguage } from '../i18n';

type Props = {
  kind: 'experience' | 'yacht' | 'car' | 'service';
  listing: { title: string; image?: string; area: string };
};

// Always fills a uniform 4:3 container so every card in a marketplace row stays aligned.
// The photo brings its own frame: a bare full-height image pushed the text out of cards without one.
const frame = 'relative aspect-[4/3] w-full shrink-0 self-start overflow-hidden bg-brand-50';

export default function MarketplaceMedia({ kind, listing }: Props) {
  const { t } = useLanguage();
  const [failed, setFailed] = useState('');
  const src = listing.image?.trim();
  const Icon =
    kind === 'car'
      ? Car
      : kind === 'yacht'
        ? Anchor
        : kind === 'service'
          ? Briefcase
          : Compass;

  if (src && src !== failed && (/^https:\/\//i.test(src) || /^\/(?![\/\\])/.test(src))) {
    return (
      <div className={frame}>
      <img
        src={src}
        alt={listing.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]"
      />
      </div>
    );
  }

  return (
    <div className={frame + ' flex flex-col items-center justify-center gap-1.5 px-4 text-center text-brand'}>
      <Icon aria-hidden="true" className="w-7 h-7 opacity-80 shrink-0" strokeWidth={1.5} />
      <span className="text-xs font-semibold text-ink truncate max-w-full">
        {areaLabel(listing.area,t) || t('Пхукет', 'Phuket')}
      </span>
      <span className="text-xs text-muted">{t('Фото пока нет', 'No photo yet')}</span>
    </div>
  );
}
