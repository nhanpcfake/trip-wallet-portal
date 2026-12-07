import { cva, type VariantProps } from 'class-variance-authority';
import {
  Button as ButtonPrimitive,
  type ButtonProps as ButtonPrimitiveProps,
} from '@animate-ui/react/primitives/buttons/button';
import { cn } from '@/lib/utils';

const clayInteractive =
  'border-[3px] border-border shadow-button hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-button-hover active:translate-x-[4px] active:translate-y-[4px] active:shadow-button-active';

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-tile text-sm font-bold transition-[translate,transform,box-shadow,color,background-color,border-color,opacity] duration-150 ease-out disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-']):not([width])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background cursor-pointer",
  {
    variants: {
      variant: {
        default: `${clayInteractive} bg-primary text-primary-foreground`,
        destructive: `${clayInteractive} bg-destructive text-destructive-foreground`,
        outline: `${clayInteractive} bg-card text-foreground hover:bg-surface-subtle`,
        secondary: `${clayInteractive} bg-secondary text-secondary-foreground`,
        ghost: 'rounded-full text-foreground hover:bg-pastel-peach/45',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 px-4 text-xs',
        lg: 'h-12 px-6 text-base',
        icon: 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export type ButtonProps = ButtonPrimitiveProps & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, hoverScale, tapScale, ...props }: ButtonProps) {
  const isFlatVariant = variant === 'ghost' || variant === 'link';
  const resolvedHoverScale = hoverScale ?? 1;
  const resolvedTapScale = tapScale ?? (isFlatVariant ? undefined : 1);

  if (props.asChild) {
    return (
      <ButtonPrimitive
        data-slot="button"
        hoverScale={resolvedHoverScale}
        tapScale={resolvedTapScale}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }

  return (
    <ButtonPrimitive
      data-slot="button"
      type={props.type ?? 'button'}
      hoverScale={resolvedHoverScale}
      tapScale={resolvedTapScale}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { ButtonPrimitive, buttonVariants };
