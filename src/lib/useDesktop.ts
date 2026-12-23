import { useEffect, useState } from 'react';

// Keep in sync with Tailwind's lg breakpoint.
const query = '(min-width: 64rem)';

export function useDesktop() {
  const [desktop, setDesktop] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setDesktop(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop;
}
