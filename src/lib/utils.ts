import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ['card', 'panel', 'media', 'tile', 'pill'],
      shadow: [
        'surface',
        'surface-hover',
        'button',
        'button-hover',
        'button-active',
        'card',
        'floating',
        'dialog',
        'inset-tile',
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
