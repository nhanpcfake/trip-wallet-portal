import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type Category,
  type Expense,
  formatDateDDMMYYYY,
  formatDateInputMasked,
  formatVnd,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import { cn } from '@/lib/utils';
import { ConfirmDialog } from './ConfirmDialog';
import { MaterialIcon, resolveCategoryColor } from './MaterialIcon';
import { NumPad } from './NumPad';
import { useToast } from './ToastProvider';
import { Button } from './ui/button';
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

export function ExpenseSheet({
  open,
  onOpenChange,
  editingExpense,
}: ExpenseSheetProps) {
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
          className="max-h-[94dvh] overflow-y-auto p-5 max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-[28px]"
        >
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold">
              {editingExpense ? 'Sửa hóa đơn' : 'Chi tiêu mới'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Nhập số tiền, chọn hạng mục và thành viên tham gia hóa đơn.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Amount Display */}
            <div className="rounded-[24px] border bg-background px-4 py-3 text-center">
              <div className="text-xs font-medium text-muted-foreground">Số tiền chi</div>
              <div
                data-testid="expense-amount-display"
                className={cn(
                  'mt-0.5 text-3xl font-bold tracking-tight tabular-nums',
                  amount > 0 ? 'text-foreground' : 'text-muted-foreground/50',
                )}
              >
                {formatVnd(amount)}
              </div>
              {perPersonApprox > 0 && (
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {splitBetween.length} người · khoảng {formatVnd(perPersonApprox)}/người
                </div>
              )}
            </div>

            {/* Category horizontal chips */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span>Hạng mục</span>
                <button
                  type="button"
                  onClick={() => setAddingCategory((v) => !v)}
                  className="text-primary hover:underline cursor-pointer"
                >
                  {addingCategory ? 'Đóng' : '+ Thêm hạng mục'}
                </button>
              </div>

              {addingCategory && (
                <div className="mb-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Tên hạng mục mới..."
                    maxLength={24}
                    className="h-9 flex-1 rounded-full border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-ring"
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
                      <button
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        onPointerDown={() => startLongPress(cat)}
                        onPointerUp={clearLongPress}
                        onPointerLeave={clearLongPress}
                        className={cn(
                          'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                          selected
                            ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                            : 'bg-background text-foreground hover:bg-accent/60',
                        )}
                      >
                        <span
                          className="flex size-4 items-center justify-center rounded-full"
                          style={{
                            color: selected ? 'currentColor' : resolvedColor,
                          }}
                        >
                          <MaterialIcon name={cat.icon} size={16} />
                        </span>
                        <span>{cat.name}</span>
                      </button>
                      {!cat.builtIn && (
                        <button
                          type="button"
                          aria-label={`Xóa hạng mục ${cat.name}`}
                          onClick={() => setCategoryToDelete(cat)}
                          className="flex size-6 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <MaterialIcon name="close" size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Member split chips */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span>Chia cho ({splitBetween.length}/{trip.members.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    const activeIds = trip.members.filter((m) => m.active).map((m) => m.id);
                    if (activeIds.length > 0) setSplitBetween(activeIds);
                  }}
                  className="text-primary hover:underline cursor-pointer"
                >
                  Chọn người tham gia
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {trip.members.map((member) => {
                  const checked = splitBetween.includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleMember(member.id)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                        checked
                          ? 'border-primary bg-primary/12 text-primary'
                          : 'bg-background text-muted-foreground hover:text-foreground',
                        !member.active && !checked && 'opacity-55',
                      )}
                    >
                      {checked && <MaterialIcon name="check" size={14} />}
                      <span>{member.name}</span>
                      {!member.active && (
                        <span className="text-[10px] opacity-75">(rút lui)</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Note & Date */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              <div className="sm:col-span-3">
                <div className="relative">
                  <input
                    type="text"
                    value={description}
                    maxLength={50}
                    onChange={(e) => setDescription(e.target.value.slice(0, 50))}
                    placeholder="Ghi chú (trống = tên hạng mục)"
                    aria-label="Ghi chú hóa đơn"
                    className="h-10 w-full rounded-full border bg-background px-4 pr-12 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
                    {description.length}/50
                  </span>
                </div>
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={dateStr}
                  onChange={(e) => {
                    setDateError(null);
                    setDateStr(formatDateInputMasked(e.target.value));
                  }}
                  placeholder="DD/MM/YYYY"
                  aria-label="Ngày chi tiêu"
                  className={cn(
                    'h-10 w-full rounded-full border bg-background px-4 text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring',
                    dateError && 'border-destructive focus:ring-destructive',
                  )}
                />
              </div>
            </div>
            {dateError && (
              <p className="text-xs font-medium text-destructive">{dateError}</p>
            )}

            {/* NumPad */}
            <NumPad
              digits={digits}
              onChange={setDigits}
              onSubmit={handleSave}
              onEscape={() => onOpenChange(false)}
              enableKeyboard={open && !categoryToDelete}
            />

            <Button
              size="lg"
              className="w-full"
              disabled={amount <= 0}
              onClick={handleSave}
            >
              {editingExpense ? 'Cập nhật hóa đơn' : 'Lưu hóa đơn'}
            </Button>
          </div>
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
