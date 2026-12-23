import React, { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';

interface CardImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  alt?: string;
  aspectClass?: string;
  containerClassName?: string;
  overlay?: React.ReactNode;
}

/**
 * 16:10 (or custom aspect) card media with a clean skeleton shimmer while loading
 * and a calm neutral icon fallback if the image is missing or fails to load.
 */
export const CardImage: React.FC<CardImageProps> = ({
  src,
  alt = '',
  aspectClass = 'aspect-[16/10]',
  containerClassName = '',
  className = '',
  overlay,
  loading = 'lazy',
  onLoad,
  onError,
  ...rest
}) => {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    if (!src) {
      setLoaded(false);
      setFailed(true);
      return;
    }
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete) {
      if (el.naturalWidth > 0) setLoaded(true);
      else setFailed(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  return (
    <div
      className={`relative w-full ${aspectClass} bg-wash overflow-hidden shrink-0 ${containerClassName}`}
    >
      {!loaded && !failed && (
        <div
          aria-hidden="true"
          className="media-skeleton absolute inset-0"
        />
      )}
      {failed ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-wash text-muted/60"
        >
          <ImageOff className="size-6" strokeWidth={1.5} />
        </div>
      ) : (
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          loading={loading}
          decoding="async"
          onLoad={(e) => {
            setLoaded(true);
            onLoad?.(e);
          }}
          onError={(e) => {
            setFailed(true);
            onError?.(e);
          }}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${className}`}
          {...rest}
        />
      )}
      {overlay}
    </div>
  );
};
