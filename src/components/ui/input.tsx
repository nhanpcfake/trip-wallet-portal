import type * as React from 'react';
import { cn } from '@/lib/utils';

export const clayFieldInteractive =
  'border-2 border-input shadow-surface transition-[translate,transform,color,background-color,box-shadow,border-color] duration-150 ease-out outline-none enabled:focus:translate-x-[3px] enabled:focus:translate-y-[3px] enabled:focus:shadow-none enabled:focus:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-background disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:focus:border-destructive aria-invalid:focus-visible:ring-destructive/30 dark:aria-invalid:focus-visible:ring-destructive/40';

export type InputProps = React.ComponentProps<'input'>;

export function Input({ className, type = 'text', ...props }: InputProps) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-11 w-full min-w-0 rounded-tile bg-card px-4 py-1 text-sm font-medium text-foreground selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground',
        clayFieldInteractive,
        className,
      )}
      {...props}
    />
  );
}

type InputFieldProps = InputProps & {
  id: string;
  label: string;
  error?: string;
};

export function InputField({ id, label, error, ...props }: InputFieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className={cn(
          'mb-1.5 block text-sm font-semibold',
          props.required && "after:ml-1 after:text-negative after:content-['*']",
        )}
      >
        {label}
      </label>
      <Input
        {...props}
        id={id}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={error ? `${id}-error` : props['aria-describedby']}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs font-semibold text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
