// Smaller copies of catalogue photos for cards and thumbnails.
// /guides/ copies (name.w480.webp) live in the repo. /bang/ copies (name.w480.webp, name.w960.webp)
// are produced by scripts/media-variants.mjs during media sync, so they exist only on the media origin:
// a build without one keeps the single original file.
declare const __MEDIA_VARIANTS__: boolean | undefined;
const MEDIA_VARIANTS = typeof __MEDIA_VARIANTS__ !== 'undefined' && __MEDIA_VARIANTS__ === true;
const IMAGE = /^(.*\/(bang|guides)\/[^?#]+)\.(webp|jpe?g)$/i;

export function srcSetFor(src: string | undefined): string | undefined {
  const m = src ? IMAGE.exec(src) : null;
  if (!m || /\.w\d+$/.test(m[1])) return undefined;
  if (m[2] === 'guides') return `${m[1]}.w480.webp 480w, ${src} 1200w`;
  return MEDIA_VARIANTS ? `${m[1]}.w480.webp 480w, ${m[1]}.w960.webp 960w` : undefined;
}

/** Spread onto <img>: {...responsive(src, '(min-width: 1024px) 420px, 80vw')}. */
export function responsive(src: string | undefined, sizes: string): { src?: string; srcSet?: string; sizes?: string } {
  const srcSet = srcSetFor(src);
  return srcSet ? { src, srcSet, sizes } : { src };
}
