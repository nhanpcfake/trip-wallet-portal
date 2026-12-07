import { useEffect } from 'react';
import { useTripStore } from '@/store/useTripStore';

export function ThemeEffect() {
  const theme = useTripStore((s) => s.theme);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const isDark =
        theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
      root.style.colorScheme = isDark ? 'dark' : 'light';
      const themeColorMeta = document.querySelector('meta[name="theme-color"]');
      if (themeColorMeta) {
        const tokenBg = getComputedStyle(root)
          .getPropertyValue('--background')
          .trim();
        themeColorMeta.setAttribute(
          'content',
          tokenBg || (isDark ? '#11161e' : '#fff9f5'),
        );
      }
    };

    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  return null;
}
