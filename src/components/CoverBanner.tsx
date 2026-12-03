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
        'relative aspect-video w-full overflow-hidden rounded-[28px] border bg-gradient-to-br from-primary/90 via-primary to-[#173a52] text-white shadow-sm',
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
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/15" />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(240,238,233,0.6) 0, transparent 45%), radial-gradient(circle at 85% 75%, rgba(240,238,233,0.4) 0, transparent 40%)',
          }}
        />
      )}
      {children}
    </div>
  );
}
