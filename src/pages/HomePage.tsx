import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  type Expense,
  calculateCategorySpending,
  calculateTripSummary,
  formatCompactVnd,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatVnd,
  getCategoryById,
  getTripDayLabel,
} from '@/domain';
import { CoverBanner } from '@/components/CoverBanner';
import { MaterialIcon, resolveCategoryColor } from '@/components/MaterialIcon';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import { useSync } from '@/sync/SyncContext';

interface HomePageProps {
  onEditExpense: (expense: Expense) => void;
  onCreateExpense: () => void;
}

export function HomePage({ onEditExpense, onCreateExpense }: HomePageProps) {
  const trip = useTripStore(selectActiveTrip);
  const categories = useTripStore((s) => s.appData.categories);
  const sync = useTripStore((s) => s.sync);
  const { enabled: supabaseEnabled, syncNow } = useSync();

  const summary = useMemo(() => {
    if (!trip) return null;
    return calculateTripSummary(trip);
  }, [trip]);

  const topCategories = useMemo(() => {
    if (!trip) return [];
    return calculateCategorySpending(trip, categories).slice(0, 2);
  }, [trip, categories]);

  const recentTransactions = useMemo(() => {
    if (!trip) return [];
    const memberById = new Map(trip.members.map((m) => [m.id, m.name]));

    type RecentItem =
      | { kind: 'expense'; id: string; date: number; expense: Expense }
      | {
          kind: 'fund';
          id: string;
          date: number;
          type: 'deposit' | 'personal';
          title: string;
          memberName: string;
          amount: number;
        };

    const items: RecentItem[] = [
      ...trip.expenses.map((expense) => ({
        kind: 'expense' as const,
        id: expense.id,
        date: expense.date,
        expense,
      })),
      ...trip.fundEntries.map((entry) => ({
        kind: 'fund' as const,
        id: entry.id,
        date: entry.date,
        type: entry.type,
        title:
          entry.description.trim() ||
          (entry.type === 'deposit' ? 'Đóng quỹ' : 'Sài riêng'),
        memberName: memberById.get(entry.memberId) ?? '',
        amount: entry.amount,
      })),
    ];

    items.sort((a, b) => (b.date !== a.date ? b.date - a.date : b.id.localeCompare(a.id)));
    return items.slice(0, 5);
  }, [trip]);

  if (!trip || !summary) return null;

  const progressPct = Math.round(summary.progress * 100);
  const isNegativeFund = summary.remaining < 0;

  return (
    <div className="mx-auto max-w-[560px] space-y-4 px-4 pt-4 pb-28">
      {/* Header with 16:9 cover */}
      <CoverBanner
        coverLocalId={trip.coverLocalId}
        coverUrl={trip.coverUrl}
        alt={trip.name}
      >
        <div className="relative flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full bg-black/45 px-3 py-1 text-xs font-bold tracking-wide text-white backdrop-blur-sm">
              {getTripDayLabel(trip.startDate)}
            </span>

            <div className="flex items-center gap-1.5">
              {supabaseEnabled && (
                <Link
                  to="/share"
                  aria-label="Chia sẻ chuyến đi"
                  className="flex size-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65"
                >
                  <MaterialIcon name="share" size={18} />
                </Link>
              )}
              <Link
                to="/members"
                aria-label="Thành viên"
                className="flex size-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65"
              >
                <MaterialIcon name="group" size={18} />
              </Link>
              <Link
                to="/edit-trip"
                aria-label="Sửa thông tin chuyến"
                className="flex size-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65"
              >
                <MaterialIcon name="edit" size={18} />
              </Link>
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow-xs">
              {trip.name}
            </h1>
            <p className="mt-0.5 text-xs font-medium text-white/85">
              {trip.startDate !== null
                ? `Khởi hành ${formatDateDDMMYYYY(trip.startDate)} · `
                : ''}
              {trip.members.length} thành viên
            </p>
          </div>
        </div>
      </CoverBanner>

      {/* Member chips */}
      <section aria-label="Thành viên chuyến đi">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {summary.orderedMembers.map((member) => (
            <Link
              key={member.memberId}
              to="/members"
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-semibold shadow-2xs transition hover:bg-accent/50',
                !member.active && 'opacity-60',
              )}
            >
              {member.isHost && (
                <MaterialIcon name="crown" size={14} className="text-warning" />
              )}
              <span>{member.name}</span>
              <span
                className={cn(
                  'tabular-nums',
                  member.balance > 0
                    ? 'text-positive'
                    : member.balance < 0
                      ? 'text-negative'
                      : 'text-muted-foreground',
                )}
              >
                {formatCompactVnd(member.balance)}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Remaining fund card */}
      <section className="rounded-[28px] border bg-card p-5 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              CÒN LẠI TRONG QUỸ
            </span>
            <div
              data-testid="home-remaining-amount"
              className={cn(
                'mt-1 text-3xl font-bold tracking-tight tabular-nums',
                isNegativeFund ? 'text-negative' : 'text-foreground',
              )}
            >
              {formatVnd(summary.remaining)}
            </div>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold tabular-nums text-secondary-foreground">
            {progressPct}% đã dùng
          </span>
        </div>

        {isNegativeFund && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-warning-soft px-3.5 py-2 text-xs font-semibold text-warning">
            <MaterialIcon name="warning" size={16} />
            <span>Quỹ đang âm — chủ xị đang ứng trước. Bạn vẫn có thể tiếp tục nhập chi tiêu.</span>
          </div>
        )}

        <div className="mt-4">
          <Progress
            value={progressPct}
            className={cn('h-2.5 bg-secondary', isNegativeFund && '[&_[data-slot=progress-indicator]]:bg-negative')}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-2xl bg-background px-3.5 py-2.5">
            <div className="text-muted-foreground">Tổng đã đóng</div>
            <div className="mt-0.5 text-sm font-bold tabular-nums">
              {formatVnd(summary.collected)}
            </div>
          </div>
          <div className="rounded-2xl bg-background px-3.5 py-2.5">
            <div className="text-muted-foreground">Đã chi (chung + riêng)</div>
            <div className="mt-0.5 text-sm font-bold tabular-nums">
              {formatVnd(summary.totalSpent)}
            </div>
          </div>
        </div>

        {supabaseEnabled && (
          <div className="mt-3 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MaterialIcon
                name={
                  sync.status === 'conflict'
                    ? 'sync_problem'
                    : sync.status === 'error'
                      ? 'cloud_off'
                      : sync.status === 'syncing'
                        ? 'sync'
                        : sync.dirty
                          ? 'cloud_upload'
                          : 'cloud_done'
                }
                size={15}
                className={
                  sync.status === 'conflict'
                    ? 'text-warning'
                    : sync.status === 'error'
                      ? 'text-destructive'
                      : sync.dirty
                        ? 'text-warning'
                        : 'text-positive'
                }
              />
              <span>
                {sync.status === 'conflict'
                  ? 'Xung đột dữ liệu — cần chọn bản giữ'
                  : sync.status === 'error'
                    ? 'Không kết nối được máy chủ'
                    : sync.status === 'syncing'
                      ? 'Đang đồng bộ...'
                      : sync.dirty
                        ? 'Chưa đồng bộ'
                        : sync.lastSyncedAt
                          ? `Đã sao lưu lúc ${formatDateTimeDDMMYYYY(sync.lastSyncedAt)}`
                          : 'Sẵn sàng đồng bộ'}
              </span>
            </span>

            {(sync.dirty || sync.status === 'error') && sync.status !== 'syncing' && (
              <button
                type="button"
                onClick={() => void syncNow()}
                className="font-semibold text-primary hover:underline cursor-pointer"
              >
                Đồng bộ ngay
              </button>
            )}
          </div>
        )}
      </section>

      {/* Top 2 categories */}
      {topCategories.length > 0 && (
        <section className="rounded-[28px] border bg-card p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">Chi nhiều nhất</h2>
            <Link to="/report" className="text-xs font-semibold text-primary hover:underline">
              Xem báo cáo
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {topCategories.map((cat) => (
              <div
                key={cat.categoryId}
                className="flex items-center gap-2.5 rounded-2xl bg-background p-3"
              >
                <div
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: resolveCategoryColor(cat.color) }}
                >
                  <MaterialIcon name={cat.icon} size={18} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{cat.name}</div>
                  <div className="text-sm font-bold tabular-nums">
                    {formatCompactVnd(cat.amount)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">{cat.percentage}%</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent transactions */}
      <section className="rounded-[28px] border bg-card p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold">Giao dịch gần đây</h2>
          <Link
            to="/expenses"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Xem tất cả
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="rounded-2xl bg-background px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">Chưa có hóa đơn chi tiêu nào.</p>
            <button
              type="button"
              onClick={onCreateExpense}
              className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
            >
              <MaterialIcon name="add" size={16} />
              <span>Thêm hóa đơn đầu tiên</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {recentTransactions.map((item) => {
              if (item.kind === 'expense') {
                const category = getCategoryById(categories, item.expense.categoryId);
                const title = item.expense.description.trim() || category.name;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onEditExpense(item.expense)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl bg-background px-3.5 py-2.5 text-left transition hover:bg-accent/50 cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex size-9 shrink-0 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: resolveCategoryColor(category.color) }}
                      >
                        <MaterialIcon name={category.icon} size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{title}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatDateDDMMYYYY(item.date)} · {item.expense.splitBetween.length} người
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-sm font-bold tabular-nums text-negative">
                      -{formatVnd(item.expense.amount)}
                    </div>
                  </button>
                );
              }

              const isDeposit = item.type === 'deposit';
              return (
                <Link
                  key={item.id}
                  to="/members"
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-background px-3.5 py-2.5 text-left transition hover:bg-accent/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-full',
                        isDeposit
                          ? 'bg-positive-soft text-positive'
                          : 'bg-warning-soft text-warning',
                      )}
                    >
                      <MaterialIcon
                        name={isDeposit ? 'savings' : 'person'}
                        size={18}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">
                        {item.title} · {item.memberName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatDateDDMMYYYY(item.date)} · {isDeposit ? 'Đóng quỹ' : 'Sài riêng'}
                      </div>
                    </div>
                  </div>
                  <div
                    className={cn(
                      'shrink-0 text-sm font-bold tabular-nums',
                      isDeposit ? 'text-positive' : 'text-negative',
                    )}
                  >
                    {isDeposit ? '+' : '-'}
                    {formatVnd(item.amount)}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
