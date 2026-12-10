import React, { useState, useEffect } from 'react';
import { Building2 } from 'lucide-react';
import { resolveListingImage } from '../assets/media';

interface PropertyMediaProps {
  id: string;
  title: string;
  area?: string;
  destinationId?: string;
  imageSrc?: string;
  className?: string;
}

export default function PropertyMedia({
  id,
  title,
  area,
  destinationId,
  imageSrc,
  className = 'w-full h-full object-cover',
}: PropertyMediaProps) {
  const [hasError, setHasError] = useState(false);
  const src = imageSrc
    ? resolveListingImage(imageSrc, area, destinationId)
    : resolveListingImage(id, area, destinationId);

  useEffect(() => {
    setHasError(false);
  }, [src]);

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
