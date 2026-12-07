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
      data-cover-mode={src ? 'photo' : 'clay'}
      className={cn(
        'relative aspect-video w-full overflow-hidden rounded-card border-[3px] border-border bg-linear-to-br from-(--cover-from) via-(--cover-via) to-(--cover-to) text-cover-foreground shadow-card',
        className,
      )}
    >
      {src ? (
        <>
          <img
            src={src}
            alt={alt}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'linear-gradient(to top, var(--cover-gradient-bottom) 0%, var(--cover-gradient-mid) 52%, var(--cover-gradient-top) 100%)',
            }}
          />
        </>
      ) : (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <span className="absolute -right-5 -bottom-6 size-28 rounded-full border-[3px] border-border/30 bg-pastel-peach/75" />
          <span className="absolute right-28 bottom-5 size-11 rounded-2xl border-[3px] border-border/25 bg-pastel-mint/70 rotate-12" />
          <span className="absolute -bottom-4 left-12 size-14 rounded-full border-[3px] border-border/20 bg-pastel-lilac/70" />
        </div>
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
