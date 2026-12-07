import { useEffect, useState } from 'react';
import { PixelSnow } from '@/components/PixelSnow';
import { useTripStore } from '@/store/useTripStore';

function readIsDark(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export function SnowBackdrop() {
  const snowEnabled = useTripStore((s) => s.snowEnabled);
  const [isDark, setIsDark] = useState(readIsDark);

  useEffect(() => {
    const root = document.documentElement;
    const syncTheme = () => setIsDark(root.classList.contains('dark'));
    syncTheme();

    const observer = new MutationObserver(syncTheme);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  if (!snowEnabled) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="snow-backdrop"
      data-theme-mode={isDark ? 'dark' : 'light'}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <PixelSnow
        color={isDark ? '#cbd5e1' : '#7f9cc4'}
        variant="snowflake"
        density={0.45}
        speed={0.9}
        wind={0.25}
        sway={0.5}
        flakeSize={1}
        pixelSize={3}
        brightness={isDark ? 0.95 : 1}
        glow={isDark ? 0.8 : 0.7}
        opacity={isDark ? 0.55 : 0.75}
        lightMode={!isDark}
        mouseInteraction
      />
    </div>
  );
}
