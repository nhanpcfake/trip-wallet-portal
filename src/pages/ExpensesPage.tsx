import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  type Expense,
  calculateTripSummary,
  formatDateDDMMYYYY,
  formatVnd,
  getCategoryById,
  getLocalDayKey,
} from '@/domain';
import { CategoryIcon, resolveCategoryColor, resolveCategoryForeground } from '@/components/CategoryIcon';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

interface ExpensesPageProps {
  onCreateExpense: () => void;
  onEditExpense: (expense: Expense) => void;
}

export function ExpensesPage({ onCreateExpense, onEditExpense }: ExpensesPageProps) {
  const trip = useTripStore(selectActiveTrip);
  const categories = useTripStore((s) => s.appData.categories);
  const deleteExpense = useTripStore((s) => s.deleteExpense);
  const { showToast } = useToast();

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);

  const summary = useMemo(() => {
    if (!trip) return null;
    return calculateTripSummary(trip);
  }, [trip]);

  const groupedByDay = useMemo(() => {
    if (!trip) return [];
    const sorted = [...trip.expenses].sort((a, b) =>
      b.date !== a.date ? b.date - a.date : b.id.localeCompare(a.id),
    );

    const todayKey = getLocalDayKey(Date.now());
    const yesterdayKey = getLocalDayKey(Date.now() - 86_400_000);

    const groups: {
      dayKey: string;
      label: string;
      total: number;
      items: Expense[];
    }[] = [];

    const byKey = new Map<string, (typeof groups)[number]>();

    for (const expense of sorted) {
      const dayKey = getLocalDayKey(expense.date);
      let group = byKey.get(dayKey);
      if (!group) {
        const label =
          dayKey === todayKey
            ? `Hôm nay · ${formatDateDDMMYYYY(expense.date)}`
            : dayKey === yesterdayKey
              ? `Hôm qua · ${formatDateDDMMYYYY(expense.date)}`
              : formatDateDDMMYYYY(expense.date);

        group = { dayKey, label, total: 0, items: [] };
        byKey.set(dayKey, group);
        groups.push(group);
      }
      group.items.push(expense);
      group.total += expense.amount;
    }

    return groups;
  }, [trip]);

  if (!trip || !summary) return null;

  const memberById = new Map(trip.members.map((m) => [m.id, m.name]));

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-nav-clearance">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to="/"
            aria-label="Quay lại trang chủ"
            className="flex size-10 items-center justify-center rounded-full border-2 border-border bg-card shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/40 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft aria-hidden="true" size={20} />
          </Link>
          <div>
            <h1 className="text-xl font-bold">Danh sách hóa đơn</h1>
            <p className="text-xs text-muted-foreground">
              {trip.expenses.length} hóa đơn · Tổng {formatVnd(summary.totalExpense)}
            </p>
          </div>
        </div>

        <Button size="sm" onClick={onCreateExpense}>
          <Plus aria-hidden="true" size={18} />
          <span>Thêm</span>
        </Button>
      </header>

      {groupedByDay.length === 0 ? (
        <div className="rounded-card border-[3px] border-border bg-card px-6 py-10 text-center shadow-card">
          <ReceiptText aria-hidden="true" size={36} className="mx-auto text-muted-foreground" />
          <h2 className="mt-2 text-base font-bold">Chưa có hóa đơn nào</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Nhấn nút + bên dưới để ghi lại khoản chi đầu tiên của chuyến đi.
          </p>
          <Button className="mt-4" onClick={onCreateExpense}>
            Thêm hóa đơn
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByDay.map((group) => (
            <section key={group.dayKey} className="space-y-2">
              <div className="flex items-center justify-between px-1 text-xs font-bold text-muted-foreground">
                <span>{group.label}</span>
                <span className="tabular-nums">{formatVnd(group.total)}</span>
              </div>

              <div className="space-y-2">
                {group.items.map((expense) => {
                  const category = getCategoryById(categories, expense.categoryId);
                  const title = expense.description.trim() || category.name;
                  const isExpanded = expandedId === expense.id;
                  const splits = summary.expenseSplits[expense.id] ?? {};

                  return (
                    <div
                      key={expense.id}
                      className="overflow-hidden rounded-panel border-[3px] border-border bg-card shadow-card"
                    >
                      <ButtonPrimitive
                        type="button"
                        onClick={() =>
                          setExpandedId((prev) =>
                            prev === expense.id ? null : expense.id,
                          )
                        }
                        className="flex w-full items-center justify-between gap-3 p-4 text-left outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-border"
                            style={{
                              backgroundColor: resolveCategoryColor(category.color),
                              color: resolveCategoryForeground(category.color),
                            }}
                          >
                            <CategoryIcon name={category.icon} size={20} />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold">{title}</div>
                            <div className="text-xs text-muted-foreground">
                              {category.name} · {expense.splitBetween.length} người có mặt
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-sm font-bold tabular-nums">
                            {formatVnd(expense.amount)}
                          </span>
                          {isExpanded ? (
                            <ChevronUp aria-hidden="true" size={18} className="text-muted-foreground" />
                          ) : (
                            <ChevronDown aria-hidden="true" size={18} className="text-muted-foreground" />
                          )}
                        </div>
                      </ButtonPrimitive>

                      {isExpanded && (
                        <div className="border-t-2 border-border bg-surface-subtle px-4 py-3">
                          <div className="mb-2 text-xs font-bold text-muted-foreground">
                            Chi tiết chia tiền
                          </div>
                          <div className="space-y-1.5">
                            {Object.entries(splits).map(([memberId, share]) => (
                              <div
                                key={memberId}
                                className="flex items-center justify-between text-xs"
                              >
                                <span className="font-semibold">
                                  {memberById.get(memberId) ?? memberId}
                                </span>
                                <span className="font-bold tabular-nums">
                                  {formatVnd(share)}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="mt-3 flex justify-end gap-2 border-t border-border-subtle pt-3">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => onEditExpense(expense)}
                            >
                              <Pencil aria-hidden="true" size={16} />
                              <span>Sửa</span>
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setExpenseToDelete(expense)}
                            >
                              <Trash2 aria-hidden="true" size={16} />
                              <span>Xóa</span>
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={expenseToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setExpenseToDelete(null);
        }}
        title="Xóa hóa đơn này?"
        description={
          expenseToDelete
            ? `Hóa đơn "${expenseToDelete.description.trim() || getCategoryById(categories, expenseToDelete.categoryId).name}" (${formatVnd(expenseToDelete.amount)}) sẽ bị xóa khỏi chuyến đi.`
            : ''
        }
        confirmLabel="Xóa hóa đơn"
        destructive
        onConfirm={() => {
          if (!expenseToDelete) return;
          deleteExpense(expenseToDelete.id);
          if (expandedId === expenseToDelete.id) {
            setExpandedId(null);
          }
          setExpenseToDelete(null);
          showToast('Đã xóa hóa đơn.', 'success');
        }}
      />
    </div>
  );
}
