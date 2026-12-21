import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { amountInputProps } from './amountInput';
import { Input } from './input';

function AmountField() {
  const [digits, setDigits] = useState('');
  return <Input {...amountInputProps(digits, setDigits)} data-digits={digits} />;
}

it('groups pasted money and preserves the caret when editing next to commas', async () => {
  const user = userEvent.setup();
  render(<AmountField />);
  const field = screen.getByRole<HTMLInputElement>('textbox');
  await user.click(field);
  await user.paste('1.234.567 đ');
  expect(field).toHaveValue('1,234,567');
  expect(field.dataset.digits).toBe('1234567');
  field.setSelectionRange(6, 6);
  await user.keyboard('{Backspace}');
  expect(field).toHaveValue('123,567');
  expect(field.selectionStart).toBe(3);
  await user.keyboard('4');
  expect(field).toHaveValue('1,234,567');
  expect(field.selectionStart).toBe(5);
  await user.keyboard('{Delete}');
  expect(field).toHaveValue('123,467');
  await user.clear(field);
  expect(field).toHaveValue('');
  await user.paste('1234567890123');
  expect(field).toHaveValue('123,456,789,012');
  field.setSelectionRange(2, 2);
  await user.keyboard('8');
  expect(field).toHaveValue('123,456,789,012');
});
