import { Delete } from 'lucide-react';
import { useEffect } from 'react';
import { ButtonPrimitive } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface NumPadProps {
  digits: string;
  onChange: (nextDigits: string) => void;
  onSubmit?: () => void;
  onEscape?: () => void;
  enableKeyboard?: boolean;
}

export const MAX_AMOUNT_DIGITS = 12;

export function applyNumPadDigit(current: string, key: string): string {
  if (key === 'DEL') {
    return current.slice(0, -1);
  }
  if (key === '000') {
    if (!current || current === '0' || current.length >= 10) {
      return current;
    }
    return `${current}000`.slice(0, MAX_AMOUNT_DIGITS);
  }
  if (!/^\d$/.test(key)) {
    return current;
  }
  if (current === '' || current === '0') {
    return key === '0' ? '' : key;
  }
  if (current.length >= MAX_AMOUNT_DIGITS) {
    return current;
  }
  return `${current}${key}`;
}

export function NumPad({
  digits,
  onChange,
  onSubmit,
  onEscape,
  enableKeyboard = true,
}: NumPadProps) {
  const canPressTripleZero = digits !== '' && digits !== '0' && digits.length < 10;

  useEffect(() => {
    if (!enableKeyboard) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) {
        if (event.key === 'Escape' && onEscape) {
          event.preventDefault();
          onEscape();
        }
        return;
      }

      if (/^\d$/.test(event.key)) {
        event.preventDefault();
        onChange(applyNumPadDigit(digits, event.key));
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        onChange(applyNumPadDigit(digits, 'DEL'));
      } else if (event.key === 'Enter' && onSubmit) {
        event.preventDefault();
        onSubmit();
      } else if (event.key === 'Escape' && onEscape) {
        event.preventDefault();
        onEscape();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [digits, enableKeyboard, onChange, onEscape, onSubmit]);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'DEL'];

  return (
    <div
      className="expense-keypad grid w-full min-w-0 grid-cols-3 gap-2 select-none"
      role="group"
      aria-label="Bàn phím số"
    >
      {keys.map((key) => {
        const isTripleZero = key === '000';
        const isDel = key === 'DEL';
        const disabled = isTripleZero && !canPressTripleZero;

        return (
          <ButtonPrimitive
            key={key}
            type="button"
            disabled={disabled}
            hoverScale={1}
            tapScale={1}
            aria-label={isDel ? 'Xóa một chữ số' : key}
            onClick={() => onChange(applyNumPadDigit(digits, key))}
            className={cn(
              'flex h-11 w-full min-w-0 touch-manipulation items-center justify-center rounded-tile border-2 border-border text-lg font-bold shadow-surface clay-press-surface outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-12',
              isDel
                ? 'bg-pastel-peach text-pastel-ink hover:opacity-90'
                : 'bg-card text-foreground hover:bg-pastel-blue/40',
              disabled ? 'cursor-not-allowed opacity-35' : 'cursor-pointer',
            )}
          >
            {isDel ? <Delete aria-hidden="true" size={20} /> : key}
          </ButtonPrimitive>
        );
      })}
    </div>
  );
}
