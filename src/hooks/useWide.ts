import { useEffect, useState } from 'react';

/** True on desktop widths (Tailwind lg), where grouped navigation is shown open. */
export function useWide(query = '(min-width: 1024px)') {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const check = () => setWide(media.matches);
    check();
    media.addEventListener('change', check);
    return () => media.removeEventListener('change', check);
  }, [query]);
  return wide;
}
