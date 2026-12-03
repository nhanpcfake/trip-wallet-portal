import { cn } from '@/lib/utils';

interface MaterialIconProps {
  name: string;
  className?: string;
  size?: number;
}

export function MaterialIcon({ name, className, size = 20 }: MaterialIconProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('material-symbols-rounded', className)}
      style={{ fontSize: `${size}px` }}
    >
      {name}
    </span>
  );
}

export function resolveCategoryColor(color: string): string {
  return color === 'primary' ? 'var(--primary)' : color;
}
