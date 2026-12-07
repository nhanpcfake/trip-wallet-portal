import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';
import { cn } from '@/lib/utils';

export type InputProps = HTMLMotionProps<'input'>;

export function Input({ className, type = 'text', ...props }: InputProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.input
      type={type}
      data-slot="input"
      whileFocus={shouldReduceMotion ? undefined : { scale: 1.005 }}
      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
      className={cn(
        'h-11 w-full min-w-0 rounded-full border border-input bg-card px-4 py-1 text-sm text-foreground shadow-surface transition-[color,box-shadow,border-color] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
        'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
        'aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40',
        className,
      )}
      {...props}
    />
  );
}
