import { Check, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type Category,
  type Expense,
  formatDateDDMMYYYY,
  formatDateInputMasked,
  formatEntryVnd,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import { cn } from '@/lib/utils';
import { CategoryIcon, resolveCategoryColor } from './CategoryIcon';
import { ConfirmDialog } from './ConfirmDialog';
import { NumPad } from './NumPad';
import { useToast } from './ToastProvider';
import { Button, ButtonPrimitive } from './ui/button';
import { Input } from './ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface ExpenseSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingExpense: Expense | null;
}

function useIsMobileSheet(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 639px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(max-width: 639px)');
    const onChange = () => setIsMobile(media.matches);
    onChange();

    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, []);

  return isMobile;
}

export function ExpenseSheet({
  open,
  onOpenChange,
  editingExpense,
}: ExpenseSheetProps) {
  const isMobileSheet = useIsMobileSheet();
  const trip = useTripStore(selectActiveTrip);
  const categories = useTripStore((s) => s.appData.categories);
  const addExpense = useTripStore((s) => s.addExpense);
  const updateExpense = useTripStore((s) => s.updateExpense);
  const addCustomCategory = useTripStore((s) => s.addCustomCategory);
  const removeCustomCategory = useTripStore((s) => s.removeCustomCategory);
  const { showToast } = useToast();

  const [digits, setDigits] = useState('');
  const [categoryId, setCategoryId] = useState('food');
  const [description, setDescription] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [dateError, setDateError] = useState<string | null>(null);
  const [splitBetween, setSplitBetween] = useState<string[]>([]);

  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open || !trip) return;

    if (editingExpense) {
      setDigits(String(editingExpense.amount));
      setCategoryId(
        categories.some((c) => c.id === editingExpense.categoryId)
          ? editingExpense.categoryId
          : 'other',
      );
      setDescription(editingExpense.description);
      setDateStr(formatDateDDMMYYYY(editingExpense.date));
      setSplitBetween(editingExpense.splitBetween);
    } else {
      setDigits('');
      setCategoryId(categories[0]?.id ?? 'food');
      setDescription('');
      setDateStr(formatDateDDMMYYYY(Date.now()));
      const activeIds = trip.members.filter((m) => m.active).map((m) => m.id);
      setSplitBetween(
        activeIds.length > 0 ? activeIds : trip.members.slice(0, 1).map((m) => m.id),
      );
    }

    setDateError(null);
    setAddingCategory(false);
    setNewCategoryName('');
  }, [open, editingExpense, trip, categories]);

  const amount = useMemo(() => {
    if (!digits) return 0;
    const parsed = Number(digits);
    return Number.isSafeInteger(parsed) ? parsed : 0;
  }, [digits]);

  if (!trip) return null;

  const perPersonApprox =
    amount > 0 && splitBetween.length > 0
      ? Math.round(amount / splitBetween.length)
      : 0;

  const toggleMember = (memberId: string) => {
    setSplitBetween((prev) => {
      if (prev.includes(memberId)) {
        if (prev.length <= 1) {
          showToast('Phải chọn ít nhất 1 người chịu khoản chi này.', 'error');
          return prev;
        }
        return prev.filter((id) => id !== memberId);
      }
      return [...prev, memberId];
    });
  };

  const handleSave = () => {
    if (amount <= 0) return;

    const parsedDate = parseStrictDateDDMMYYYY(dateStr);
    if (parsedDate === null) {
      setDateError('Ngày không hợp lệ (định dạng DD/MM/YYYY).');
      return;
    }

    // Preserve time-of-day if user kept today's or existing expense's date so newest sorts naturally
    let finalDate = parsedDate;
    const baseReference = editingExpense ? editingExpense.date : Date.now();
    if (formatDateDDMMYYYY(baseReference) === dateStr) {
      finalDate = baseReference;
    }

    try {
      if (editingExpense) {
        updateExpense({
          ...editingExpense,
          amount,
          categoryId,
          description: description.trim().slice(0, 50),
          date: finalDate,
          splitBetween,
        });
        showToast('Đã cập nhật hóa đơn.', 'success');
      } else {
        addExpense({
          amount,
          categoryId,
          description: description.trim().slice(0, 50),
          date: finalDate,
          splitBetween,
        });
        showToast('Đã thêm hóa đơn mới.', 'success');
      }
      onOpenChange(false);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể lưu hóa đơn.',
        'error',
      );
    }
  };

  const handleAddCategory = () => {
    try {
      const created = addCustomCategory(newCategoryName);
      setCategoryId(created.id);
      setNewCategoryName('');
      setAddingCategory(false);
      showToast(`Đã thêm hạng mục "${created.name}".`, 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể thêm hạng mục.',
        'error',
      );
    }
  };

  const startLongPress = (cat: Category) => {
    if (cat.builtIn) return;
    longPressTimerRef.current = window.setTimeout(() => {
      setCategoryToDelete(cat);
    }, 520);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton
          data-side={isMobileSheet ? 'bottom' : undefined}
          className="expense-sheet max-h-[94dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-4 sm:p-5 max-sm:top-auto max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-card max-sm:border-x-0 max-sm:border-b-0"
        >
          <DialogHeader className="min-h-8 min-w-0 justify-center pr-10 text-left">
            <DialogTitle className="text-lg font-bold">
              {editingExpense ? 'Sửa hóa đơn' : 'Chi tiêu mới'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Nhập số tiền, chọn hạng mục và thành viên tham gia hóa đơn.
            </DialogDescription>
          </DialogHeader>

          <div className="expense-scroll no-scrollbar -mx-2 min-h-0 min-w-0 space-y-3 overflow-y-auto overscroll-contain px-2 pt-1 pb-2 sm:space-y-4">
            {/* Amount Display */}
            <div className="expense-total min-w-0 rounded-panel border-2 border-tile-border bg-surface-subtle px-4 py-2.5 text-center shadow-inset-tile sm:py-3">
              <div className="text-xs font-medium text-muted-foreground">Số tiền chi</div>
              <div
                data-testid="expense-amount-display"
                className={cn(
                  'mt-0.5 truncate text-2xl font-bold tracking-tight tabular-nums sm:text-3xl',
                  amount > 0 ? 'text-foreground' : 'text-muted-foreground/50',
                )}
              >
                {formatEntryVnd(amount)}
              </div>
              {perPersonApprox > 0 && (
                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                  {splitBetween.length} người · khoảng {formatEntryVnd(perPersonApprox)}/người
                </div>
              )}
            </div>

            {/* Category horizontal chips */}
            <div className="min-w-0">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                <span>Hạng mục</span>
                <ButtonPrimitive
                  type="button"
                  onClick={() => setAddingCategory((v) => !v)}
                  className="shrink-0 rounded-full px-1 text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  {addingCategory ? 'Đóng' : '+ Thêm hạng mục'}
                </ButtonPrimitive>
              </div>

              {addingCategory && (
                <div className="mb-2 flex items-center gap-2">
                  <Input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Tên hạng mục mới..."
                    maxLength={24}
                    className="h-9 flex-1 px-3.5"
                  />
                  <Button size="sm" onClick={handleAddCategory}>
                    Lưu
                  </Button>
                </div>
              )}

              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                {categories.map((cat) => {
                  const selected = categoryId === cat.id;
                  const resolvedColor = resolveCategoryColor(cat.color);
                  return (
                    <div key={cat.id} className="flex shrink-0 items-center gap-1">
                      <ButtonPrimitive
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        onPointerDown={() => startLongPress(cat)}
                        onPointerUp={clearLongPress}
                        onPointerLeave={clearLongPress}
                        className={cn(
                          'flex items-center gap-1.5 rounded-full border-2 border-border px-3 py-1.5 text-xs font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          selected
                            ? 'bg-pastel-mint text-pastel-ink shadow-surface'
                            : 'bg-card text-foreground hover:bg-surface-subtle',
                        )}
                      >
                        <span
                          className="flex size-5 items-center justify-center rounded-full"
                          style={{
                            color: selected ? 'currentColor' : resolvedColor,
                          }}
                        >
                          <CategoryIcon name={cat.icon} size={15} />
                        </span>
                        <span>{cat.name}</span>
                      </ButtonPrimitive>
                      {!cat.builtIn && (
                        <ButtonPrimitive
                          type="button"
                          aria-label={`Xóa hạng mục ${cat.name}`}
                          onClick={() => setCategoryToDelete(cat)}
                          className="flex size-7 items-center justify-center rounded-full border-2 border-border bg-pastel-peach text-pastel-ink outline-none hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                        >
                          <X aria-hidden="true" size={14} />
                        </ButtonPrimitive>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Member split chips */}
            <div className="min-w-0">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                <span>Chia cho ({splitBetween.length}/{trip.members.length})</span>
                <ButtonPrimitive
                  type="button"
                  onClick={() => {
                    const activeIds = trip.members.filter((m) => m.active).map((m) => m.id);
                    if (activeIds.length > 0) setSplitBetween(activeIds);
                  }}
                  className="shrink-0 rounded-full px-1 text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  Chọn người tham gia
                </ButtonPrimitive>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {trip.members.map((member) => {
                  const checked = splitBetween.includes(member.id);
                  return (
                    <ButtonPrimitive
                      key={member.id}
                      type="button"
                      onClick={() => toggleMember(member.id)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border-2 border-border px-3 py-1.5 text-xs font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                        checked
                          ? 'bg-pastel-blue text-pastel-ink shadow-surface'
                          : 'bg-card text-muted-foreground hover:text-foreground',
                        !member.active && !checked && 'opacity-55',
                      )}
                    >
                      {checked && <Check aria-hidden="true" size={14} />}
                      <span>{member.name}</span>
                      {!member.active && (
                        <span className="text-[10px] opacity-75">(rút lui)</span>
                      )}
                    </ButtonPrimitive>
                  );
                })}
              </div>
            </div>

            {/* Note & Date */}
            <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
              <div className="relative min-w-0">
                <Input
                  type="text"
                  value={description}
                  maxLength={50}
                  onChange={(e) => setDescription(e.target.value.slice(0, 50))}
                  placeholder="Ghi chú (tùy chọn)"
                  aria-label="Ghi chú hóa đơn"
                  className="peer h-10 pr-12 pl-3.5"
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 z-10 flex items-center text-[11px] text-muted-foreground transition-[translate] duration-150 ease-out peer-enabled:peer-focus:translate-x-[3px] peer-enabled:peer-focus:translate-y-[3px]">
                  {description.length}/50
                </span>
              </div>
              <div className="min-w-0">
                <Input
                  type="text"
                  inputMode="numeric"
                  value={dateStr}
                  aria-invalid={Boolean(dateError) || undefined}
                  onChange={(e) => {
                    setDateError(null);
                    setDateStr(formatDateInputMasked(e.target.value));
                  }}
                  placeholder="DD/MM/YYYY"
                  aria-label="Ngày chi tiêu"
                  className={cn(
                    'h-10 px-3 text-center tabular-nums',
                    dateError && 'border-destructive focus-visible:ring-destructive',
                  )}
                />
              </div>
            </div>
            {dateError && (
              <p className="text-xs font-medium text-negative">{dateError}</p>
            )}

            {/* NumPad */}
            <NumPad
              digits={digits}
              onChange={setDigits}
              onSubmit={handleSave}
              onEscape={() => onOpenChange(false)}
              enableKeyboard={open && !categoryToDelete}
            />
          </div>

          <Button
            size="lg"
            className="expense-save w-full"
            disabled={amount <= 0}
            onClick={handleSave}
          >
            {editingExpense ? 'Cập nhật hóa đơn' : 'Lưu hóa đơn'}
          </Button>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={categoryToDelete !== null}
        onOpenChange={(v) => {
          if (!v) setCategoryToDelete(null);
        }}
        title="Xóa hạng mục tự thêm?"
        description={
          categoryToDelete
            ? `Hạng mục "${categoryToDelete.name}" sẽ bị xóa. Mọi hóa đơn đang dùng mục này sẽ tự động chuyển về "Khác".`
            : ''
        }
        confirmLabel="Xóa hạng mục"
        destructive
        onConfirm={() => {
          if (!categoryToDelete) return;
          const deletedId = categoryToDelete.id;
          removeCustomCategory(deletedId);
          if (categoryId === deletedId) {
            setCategoryId('other');
          }
          setCategoryToDelete(null);
          showToast('Đã xóa hạng mục và chuyển hóa đơn sang "Khác".', 'success');
        }}
      />
    </>
  );
}
