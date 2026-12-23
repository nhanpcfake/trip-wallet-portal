import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { DayPicker } from 'react-day-picker';
import { vi } from 'react-day-picker/locale';
import { formatDateDDMMYYYY, formatDateInputMasked, parseStrictDateDDMMYYYY } from '@/domain/format';
import { cn } from '@/lib/utils';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from './dialog';
import { Input, type InputProps } from './input';

type DateInputProps = Pick<InputProps, 'id' | 'aria-label' | 'aria-invalid' | 'placeholder' | 'className'> & {
  compact?: boolean;
  value: string;
  onChange: (value: string) => void;
};

const arrow = 'absolute top-0 grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/40 focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-30';

export function DateInput({ compact, value, onChange, className, placeholder = 'DD/MM/YYYY', ...props }: DateInputProps) {
  const [open, setOpen] = useState(false);
  const timestamp = parseStrictDateDDMMYYYY(value);
  const selected = timestamp === null ? undefined : new Date(timestamp);

  function chooseDay(day: Date) {
    onChange(formatDateDDMMYYYY(day.getTime()));
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {compact ? (
        <DialogTrigger asChild>
          <button type="button" aria-label="Chọn ngày trên lịch" title={value}
            className="grid size-11 shrink-0 place-items-center rounded-tile border-2 border-border bg-card shadow-surface focus-visible:ring-2 focus-visible:ring-ring">
            <CalendarDays aria-hidden="true" size={19} />
          </button>
        </DialogTrigger>
      ) : (
        <div className="relative">
          <Input
            {...props}
            inputMode="numeric"
            placeholder={placeholder}
            value={value}
            onChange={(event) => onChange(formatDateInputMasked(event.target.value))}
            className={cn('tabular-nums', className, 'pr-11')}
          />
          <DialogTrigger asChild>
            <button
              type="button"
              aria-label="Chọn ngày trên lịch"
              onKeyDown={(event) => event.stopPropagation()}
              className="group absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center rounded-tile focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid size-8 place-items-center rounded-xl bg-pastel-blue/50 text-foreground transition-colors group-hover:bg-pastel-blue group-hover:text-pastel-ink">
                <CalendarDays aria-hidden="true" size={18} />
              </span>
            </button>
          </DialogTrigger>
        </div>
      )}
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        onKeyDown={(event) => event.stopPropagation()}
        className="max-h-[calc(100dvh-2rem)] w-[22rem] gap-0 overflow-y-auto p-0"
      >
        <DialogTitle className="sr-only">Chọn ngày</DialogTitle>
        <DayPicker
          mode="single"
          required
          locale={vi}
          weekStartsOn={1}
          selected={selected}
          defaultMonth={selected}
          onSelect={chooseDay}
          startMonth={new Date(1900, 0)}
          endMonth={new Date(2100, 11)}
          captionLayout="dropdown"
          navLayout="around"
          showOutsideDays
          fixedWeeks
          autoFocus
          labels={{
            labelPrevious: () => 'Tháng trước',
            labelNext: () => 'Tháng sau',
            labelMonthDropdown: () => 'Chọn tháng',
            labelYearDropdown: () => 'Chọn năm',
            labelDayButton: (date) => formatDateDDMMYYYY(date.getTime()),
          }}
          formatters={{
            formatMonthDropdown: (date) => `Tháng ${date.getMonth() + 1}`,
            formatWeekdayName: (date) => ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][date.getDay()],
          }}
          classNames={{
            root: 'px-3 pb-2 pt-2 bg-linear-to-b from-pastel-blue from-[60px] to-transparent to-[60px]',
            month: 'relative',
            button_previous: cn(arrow, 'left-0 text-pastel-ink'),
            button_next: cn(arrow, 'right-0 text-pastel-ink'),
            chevron: 'fill-current',
            dropdowns: 'flex h-11 items-center justify-center gap-1 text-pastel-ink',
            dropdown_root: 'relative rounded-xl hover:bg-white/40 focus-within:ring-2 focus-within:ring-ring',
            dropdown: 'absolute inset-0 size-full cursor-pointer opacity-0',
            caption_label: 'flex h-10 items-center gap-1 px-1 text-lg',
            month_grid: 'mt-3 w-full table-fixed border-collapse',
            weekday: 'h-9 text-xs text-muted-foreground',
            day: 'p-0 text-center',
            day_button: 'mx-auto grid aspect-square w-full max-w-11 cursor-pointer place-items-center rounded-full text-sm transition-colors hover:bg-pastel-blue/40 focus-visible:outline-2 focus-visible:outline-ring',
            outside: 'text-muted-foreground/55',
            today: '[&>button]:underline [&>button]:decoration-2 [&>button]:underline-offset-4',
            selected: '[&>button]:border-2 [&>button]:border-border [&>button]:bg-pastel-peach [&>button]:text-pastel-ink [&>button]:shadow-surface',
          }}
        />
        <div className="flex items-center justify-between border-t border-border/15 px-4 py-2 text-sm">
          <DialogClose className="h-11 cursor-pointer rounded-xl px-3 text-muted-foreground hover:bg-muted">
            Hủy
          </DialogClose>
          <button type="button" className="h-11 cursor-pointer rounded-xl px-3 text-primary hover:bg-primary/10" onClick={() => chooseDay(new Date())}>
            Hôm nay
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
