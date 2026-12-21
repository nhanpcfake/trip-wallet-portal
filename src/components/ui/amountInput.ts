import type { ChangeEvent } from 'react';
import { formatAmountInput } from '@/domain/format';

export function amountInputProps(digits: string, onDigits: (value: string) => void) {
  const value = formatAmountInput(digits);
  return {
    type: 'text',
    inputMode: 'numeric' as const,
    value,
    onChange(event: ChangeEvent<HTMLInputElement>) {
      const input = event.currentTarget;
      const cursor = input.selectionStart ?? input.value.length;
      let count = input.value.slice(0, cursor).replace(/\D/g, '').length;
      let next = input.value.replace(/\D/g, '');

      // Backspace/Delete at a separator should remove the adjacent digit.
      const action = (event.nativeEvent as InputEvent).inputType;
      if (next === digits && value[cursor] === ',' && input.value.length === value.length - 1 &&
          (action === 'deleteContentBackward' || action === 'deleteContentForward')) {
        if (action === 'deleteContentBackward') count--;
        next = digits.slice(0, count) + digits.slice(count + 1);
      }

      // Preserve the digits to the right of the caret when editing in the middle.
      const tail = next.slice(count);
      const head = next.slice(0, Math.min(count, Math.max(0, 12 - tail.length)));
      next = head + tail;
      input.value = formatAmountInput(next);
      const pos = head.length ? input.value.length - tail.length - Math.floor(tail.length / 3) : 0;
      input.setSelectionRange(pos, pos);
      onDigits(next);
    },
  };
}
