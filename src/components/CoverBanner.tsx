import { useEffect, useState } from 'react';
import { getLocalCover } from '@/storage/idb';
import { cn } from '@/lib/utils';

export function useResolvedCoverSrc(
  coverLocalId: string | null | undefined,
  coverUrl: string | null | undefined,
): string | null {
  const [localSrc, setLocalSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!coverLocalId) {
      setLocalSrc(null);
      return;
    }
    void getLocalCover(coverLocalId).then((dataUrl) => {
      if (active) {
        setLocalSrc(dataUrl);
      }
    });
    return () => {
      active = false;
    };
  }, [coverLocalId]);

  return localSrc ?? coverUrl ?? null;
}

interface CoverBannerProps {
  coverLocalId: string | null | undefined;
  coverUrl: string | null | undefined;
  alt: string;
  className?: string;
  children?: React.ReactNode;
}

export function CoverBanner({
  coverLocalId,
  coverUrl,
  alt,
  className,
  children,
}: CoverBannerProps) {
  const src = useResolvedCoverSrc(coverLocalId, coverUrl);

  return (
    <div
      className={cn(
        'relative aspect-video w-full overflow-hidden rounded-card border bg-linear-to-br from-(--cover-from) via-(--cover-via) to-(--cover-to) text-cover-foreground shadow-card',
        className,
      )}
    >
      {src ? (
        <>
          <img
            src={src}
            alt={alt}
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              backgroundImage:
                'linear-gradient(to top, var(--cover-gradient-bottom), var(--cover-gradient-mid), var(--cover-gradient-top))',
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, var(--cover-glow-primary) 0, transparent 45%), radial-gradient(circle at 85% 75%, var(--cover-glow-secondary) 0, transparent 40%)',
          }}
        />
      )}
      {children}
    </div>
  );
}
