import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const tones = {
  positive: 'bg-positive-soft text-positive',
  negative: 'bg-negative-soft text-negative',
  neutral: 'bg-muted text-muted-foreground',
} as const;

export function Chip({ children, tone = 'neutral' }: {
  children: ReactNode;
  tone?: keyof typeof tones;
}) {
  return (
    <span data-slot="chip" className={cn(
      'inline-block rounded-full px-2 py-0.5 align-middle text-[11px] leading-4 font-bold whitespace-nowrap first-letter:uppercase',
      tones[tone],
    )}>
      {children}
    </span>
  );
}
