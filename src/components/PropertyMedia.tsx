import React, { useState, useEffect } from 'react';
import { Building2 } from 'lucide-react';
import { resolveListingImage } from '../assets/media';

import { useLanguage } from '../i18n';

interface PropertyMediaProps {
  photos?: string[];
  id: string;
  title: string;
  area?: string;
  destinationId?: string;
  imageSrc?: string;
  className?: string;
}

// Saved cards must never substitute an unrelated property based on its area or ID.
function SavedPhotos({ photos, title, className }: PropertyMediaProps & { photos: string[]; key?: string }) {
  const { t } = useLanguage();
  const [failed, setFailed] = useState<string[]>([]);
  const src = photos.find(photo => !failed.includes(photo));
  if (!src) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-stone-100 text-stone-700 text-sm">
        <Building2 aria-hidden="true" className="size-7" />
        {t('Фото пока нет', 'No photo available')}
      </div>
    );
  }
  return (
    <img key={src} src={src} alt={title} className={className} loading="lazy"
      referrerPolicy="no-referrer" onError={() => setFailed(prev => [...prev, src])} />
  );
}

export default function PropertyMedia({
  photos,
  id,
  title,
  area,
  destinationId,
  imageSrc,
  className = 'w-full h-full object-cover',
}: PropertyMediaProps) {
  const [hasError, setHasError] = useState(false);
  const src = photos ? undefined : imageSrc
    ? resolveListingImage(imageSrc, area, destinationId)
    : resolveListingImage(id, area, destinationId);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (photos) {
    const valid = photos
      .filter((photo): photo is string => typeof photo === 'string')
      .map(photo => photo.trim())
      .filter(photo => /^(https:\/\/[^/\\\s]|\/(?![\/\\])|data:image\/(?:png|jpeg|webp|avif|gif);base64,)/i.test(photo));
    return <SavedPhotos key={JSON.stringify(valid)} photos={valid} id={id} title={title} className={className} />;
  }

  if (hasError) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#181B20] via-[#121418] to-[#0B0C0E] flex flex-col items-center justify-center p-6 text-center">
        <Building2 className="w-8 h-8 text-[#0F4C4C]/70 mb-2" />
        <span className="text-xs font-medium text-[#14171A]/80 line-clamp-1">{title}</span>
        {area && <span className="text-[11px] text-[#5E666E] mt-0.5">{area}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${title}${area ? ` in ${area}` : ''}`}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
