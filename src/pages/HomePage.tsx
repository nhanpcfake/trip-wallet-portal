import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  CloudUpload,
  Crown,
  Pencil,
  PiggyBank,
  Plus,
  RefreshCw,
  Share2,
  User,
  Users,
} from 'lucide-react';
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
import { CategoryIcon, resolveCategoryColor, resolveCategoryForeground } from '@/components/CategoryIcon';
import { CoverBanner } from '@/components/CoverBanner';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import { COVER_SYNC_ERROR } from '@/sync/SyncAdapter';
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
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-nav-clearance">
      {/* Header with 16:9 cover */}
      <CoverBanner
        coverLocalId={trip.coverLocalId}
        coverUrl={trip.coverUrl}
        alt={trip.name}
      >
        <div className="relative flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full border-2 border-border bg-cover-scrim px-3 py-1 text-xs font-bold tracking-wide text-(--cover-scrim-foreground) shadow-surface backdrop-blur-sm">
              {getTripDayLabel(trip.startDate)}
            </span>

            <div className="flex items-center gap-1.5">
              {supabaseEnabled && (
                <Link
                  to="/share"
                  aria-label="Chia sẻ chuyến đi"
                  className="flex size-9 items-center justify-center rounded-full border-2 border-border bg-cover-scrim text-(--cover-scrim-foreground) shadow-surface clay-press-surface backdrop-blur-sm outline-none hover:bg-cover-scrim-hover focus-visible:ring-2 focus-visible:ring-cover-foreground"
                >
                  <Share2 aria-hidden="true" size={18} />
                </Link>
              )}
              <Link
                to="/members"
                aria-label="Thành viên"
                className="flex size-9 items-center justify-center rounded-full border-2 border-border bg-cover-scrim text-(--cover-scrim-foreground) shadow-surface clay-press-surface backdrop-blur-sm outline-none hover:bg-cover-scrim-hover focus-visible:ring-2 focus-visible:ring-cover-foreground"
              >
                <Users aria-hidden="true" size={18} />
              </Link>
              <Link
                to="/edit-trip"
                aria-label="Sửa thông tin chuyến"
                className="flex size-9 items-center justify-center rounded-full border-2 border-border bg-cover-scrim text-(--cover-scrim-foreground) shadow-surface clay-press-surface backdrop-blur-sm outline-none hover:bg-cover-scrim-hover focus-visible:ring-2 focus-visible:ring-cover-foreground"
              >
                <Pencil aria-hidden="true" size={18} />
              </Link>
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-cover-foreground">
              {trip.name}
            </h1>
            <p className="mt-0.5 text-xs font-semibold text-cover-foreground-muted">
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
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1.5">
          {summary.orderedMembers.map((member) => (
            <Link
              key={member.memberId}
              to="/members"
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border-2 border-border bg-card px-3 py-1.5 text-xs font-bold shadow-surface clay-press-surface outline-none hover:bg-pastel-lilac/40 focus-visible:ring-2 focus-visible:ring-ring',
                !member.active && 'opacity-60',
              )}
            >
              {member.isHost && (
                <Crown aria-hidden="true" size={14} className="text-warning" />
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
      <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              CÒN LẠI TRONG QUỸ
            </span>
            <div
              data-testid="home-remaining-amount"
              className={cn(
                'mt-1 text-3xl font-extrabold tracking-tight tabular-nums',
                isNegativeFund ? 'text-negative' : 'text-foreground',
              )}
            >
              {formatVnd(summary.remaining)}
            </div>
          </div>
          <span className="rounded-full border-2 border-border bg-pastel-mint px-3 py-1 text-xs font-bold tabular-nums text-pastel-ink">
            {progressPct}% đã dùng
          </span>
        </div>

        {isNegativeFund && (
          <div className="mt-3 flex items-center gap-2 rounded-tile border-2 border-border bg-warning-soft px-3.5 py-2 text-xs font-bold text-warning">
            <AlertTriangle aria-hidden="true" size={16} />
            <span>Quỹ đang âm — chủ xị đang ứng trước. Bạn vẫn có thể tiếp tục nhập chi tiêu.</span>
          </div>
        )}

        <div className="mt-4">
          <Progress
            value={progressPct}
            className={cn(isNegativeFund && '[&_[data-slot=progress-indicator]]:bg-negative')}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-tile border-2 border-tile-border bg-surface-subtle px-3.5 py-2.5 shadow-inset-tile">
            <div className="font-semibold text-muted-foreground">Tổng đã đóng</div>
            <div className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatVnd(summary.collected)}
            </div>
          </div>
          <div className="rounded-tile border-2 border-tile-border bg-surface-subtle px-3.5 py-2.5 shadow-inset-tile">
            <div className="font-semibold text-muted-foreground">Đã chi (chung + riêng)</div>
            <div className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatVnd(summary.totalSpent)}
            </div>
          </div>
        </div>

        {supabaseEnabled && (
          <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              {sync.status === 'conflict' ? (
                <AlertTriangle aria-hidden="true" size={15} className="text-warning" />
              ) : sync.status === 'error' ? (
                <CloudOff aria-hidden="true" size={15} className="text-negative" />
              ) : sync.status === 'syncing' ? (
                <RefreshCw aria-hidden="true" size={15} className="animate-spin text-primary" />
              ) : sync.dirty ? (
                <CloudUpload aria-hidden="true" size={15} className="text-warning" />
              ) : (
                <CheckCircle2 aria-hidden="true" size={15} className="text-positive" />
              )}
              <span>
                {sync.status === 'conflict'
                  ? 'Xung đột dữ liệu — cần chọn bản giữ'
                  : sync.status === 'error'
                    ? (sync.lastError === COVER_SYNC_ERROR ? COVER_SYNC_ERROR : 'Đồng bộ chưa thành công')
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
              <ButtonPrimitive
                type="button"
                onClick={() => void syncNow()}
                className="rounded-full px-1 font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                Đồng bộ ngay
              </ButtonPrimitive>
            )}
          </div>
        )}
      </section>

      {/* Top 2 categories */}
      {topCategories.length > 0 && (
        <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">Chi nhiều nhất</h2>
            <Link to="/report" className="rounded-full px-1 text-xs font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              Xem báo cáo
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {topCategories.map((cat) => (
              <div
                key={cat.categoryId}
                className="flex items-center gap-2.5 rounded-tile border-2 border-tile-border bg-surface-subtle p-3 shadow-inset-tile"
              >
                <div
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-border"
                  style={{
                    backgroundColor: resolveCategoryColor(cat.color),
                    color: resolveCategoryForeground(cat.color),
                  }}
                >
                  <CategoryIcon name={cat.icon} size={18} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold">{cat.name}</div>
                  <div className="text-sm font-extrabold tabular-nums">
                    {formatCompactVnd(cat.amount)}
                  </div>
                  <div className="text-[11px] font-semibold text-muted-foreground">{cat.percentage}%</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent transactions */}
      <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold">Giao dịch gần đây</h2>
          <Link
            to="/expenses"
            className="rounded-full px-1 text-xs font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Xem tất cả
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="rounded-tile border-2 border-dashed border-border bg-surface-subtle px-4 py-6 text-center">
            <p className="text-sm font-medium text-muted-foreground">Chưa có hóa đơn chi tiêu nào.</p>
            <Button size="sm" onClick={onCreateExpense} className="mt-3">
              <Plus aria-hidden="true" size={16} />
              <span>Thêm hóa đơn đầu tiên</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentTransactions.map((item) => {
              if (item.kind === 'expense') {
                const category = getCategoryById(categories, item.expense.categoryId);
                const title = item.expense.description.trim() || category.name;
                return (
                  <ButtonPrimitive
                    key={item.id}
                    type="button"
                    hoverScale={1}
                    tapScale={1}
                    onClick={() => onEditExpense(item.expense)}
                    className="flex w-full items-center justify-between gap-3 rounded-tile border-2 border-border bg-surface-subtle px-3.5 py-2.5 text-left shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/25 focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-border"
                        style={{
                          backgroundColor: resolveCategoryColor(category.color),
                          color: resolveCategoryForeground(category.color),
                        }}
                      >
                        <CategoryIcon name={category.icon} size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold">{title}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatDateDDMMYYYY(item.date)} · {item.expense.splitBetween.length} người
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-sm font-extrabold tabular-nums text-negative">
                      -{formatVnd(item.expense.amount)}
                    </div>
                  </ButtonPrimitive>
                );
              }

              const isDeposit = item.type === 'deposit';
              return (
                <Link
                  key={item.id}
                  to="/members"
                  className="flex w-full items-center justify-between gap-3 rounded-tile border-2 border-border bg-surface-subtle px-3.5 py-2.5 text-left shadow-surface clay-press-surface outline-none hover:bg-pastel-mint/30 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-border',
                        isDeposit
                          ? 'bg-pastel-mint text-pastel-ink'
                          : 'bg-pastel-peach text-pastel-ink',
                      )}
                    >
                      {isDeposit ? (
                        <PiggyBank aria-hidden="true" size={18} />
                      ) : (
                        <User aria-hidden="true" size={18} />
                      )}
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
