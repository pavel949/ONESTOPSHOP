import React, { useState } from 'react';
import { Anchor, Car, Compass } from 'lucide-react';
import { useLanguage } from '../i18n';

type Props = {
  kind: 'experience' | 'yacht' | 'car' | 'service';
  listing: { title: string; image?: string; area: string };
};

// An unconfigured local:// reference does not identify a supplier photograph.
export default function MarketplaceMedia({ kind, listing }: Props) {
  const { t } = useLanguage();
  const [failed, setFailed] = useState('');
  const src = listing.image?.trim();
  const Icon = kind === 'car' ? Car : kind === 'yacht' ? Anchor : Compass;
  if (src && src !== failed && (/^https:\/\//i.test(src) || /^\/(?![\/\\])/.test(src))) {
    return (
      <img
        src={src}
        alt={listing.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        className={kind === 'service'
          ? 'w-full aspect-[3/2] max-h-72 rounded-xl object-cover'
          : 'w-full aspect-[3/2] rounded-t-2xl object-cover'}
      />
    );
  }
  if (kind === 'service') return null;
  return (
    <div className="flex items-center gap-3 pl-5 pr-16 py-4 rounded-t-2xl bg-teal-50 text-teal-950">
      <Icon aria-hidden="true" className="w-6 h-6 shrink-0" />
      <div className="min-w-0">
        <p className="text-sm font-semibold break-words">{listing.area}</p>
        <p className="text-xs">{t('Фото пока нет', 'No photo yet')}</p>
      </div>
    </div>
  );
}
