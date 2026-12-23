import {
  AlertTriangle,
  Cloud,
  Ellipsis,
  CloudOff,
  CloudUpload,
  Crown,
  Pencil,
  PiggyBank,
  RefreshCw,
  Share2,
  User,
  Users,
} from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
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
import { QuickShare } from '@/components/QuickShare';
import { CoverBanner } from '@/components/CoverBanner';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import { COVER_SYNC_ERROR } from '@/sync/SyncAdapter';
import { useSync } from '@/sync/SyncContext';

interface HomePageProps {
  onEditExpense: (expense: Expense) => void;
}

export function HomePage({ onEditExpense }: HomePageProps) {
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
          memberId: string;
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
        memberId: entry.memberId,
        id: entry.id,
        date: entry.date,
        type: entry.type,
        title:
          entry.description.trim() ||
          (entry.type === 'deposit' ? 'Đóng quỹ' : 'Chi riêng'),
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

  const syncLabel = sync.status === 'syncing' ? 'Đang đồng bộ'
    : sync.dirty ? 'Đang chờ đồng bộ'
    : sync.lastSyncedAt ? 'Đã sao lưu lúc ' + formatDateTimeDDMMYYYY(sync.lastSyncedAt)
    : 'Sẵn sàng đồng bộ';
  const SyncIcon = sync.status === 'syncing' ? RefreshCw : sync.dirty ? CloudUpload : Cloud;
  const coverAction = 'grid size-11 place-items-center rounded-full border-2 border-border bg-cover-scrim text-(--cover-scrim-foreground) shadow-surface clay-press-surface hover:bg-cover-scrim-hover focus-visible:ring-2';

  return (
    <div className="mx-auto max-w-app space-y-3 px-4 pt-4 pb-nav-clearance">
      <CoverBanner
        coverLocalId={trip.coverLocalId}
        coverUrl={trip.coverUrl}
        alt={trip.name}
        className="aspect-auto"
      >
        <div className="relative flex min-h-28 flex-col justify-between gap-2 p-3 sm:min-h-40">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full border-2 border-border bg-cover-scrim px-3 py-1 text-xs font-bold tracking-wide text-(--cover-scrim-foreground) shadow-surface backdrop-blur-sm">
              {getTripDayLabel(trip.startDate)}
            </span>

            <div className="flex items-center gap-2">
              {supabaseEnabled && <QuickShare trip={trip} className={coverAction} />}
              <Link to="/members" aria-label="Thành viên" className={coverAction}>
                <Users aria-hidden="true" size={19} />
              </Link>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger aria-label="Tùy chọn chuyến đi" className={coverAction}>
                  <Ellipsis aria-hidden="true" size={21} />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content align="end" sideOffset={8} collisionPadding={12}
                    className="z-50 rounded-panel border-[3px] border-border bg-card p-1.5 text-sm font-bold shadow-card">
                    <DropdownMenu.Item asChild>
                      <Link to="/edit-trip" className="flex min-h-11 items-center gap-2 rounded-tile px-3 outline-none focus:bg-surface-subtle">
                        <Pencil size={17} /> Sửa thông tin chuyến
                      </Link>
                    </DropdownMenu.Item>
                    {supabaseEnabled && (
                      <DropdownMenu.Item asChild>
                        <Link to="/share" className="flex min-h-11 items-center gap-2 rounded-tile px-3 outline-none focus:bg-surface-subtle">
                          <Share2 size={17} /> Quản lý liên kết
                        </Link>
                      </DropdownMenu.Item>
                    )}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </div>

          <div>
            <h1 className="wrap-anywhere text-xl font-extrabold tracking-tight text-cover-foreground">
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

      {/* Remaining fund card */}
      <section className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              CÒN LẠI TRONG QUỸ
              {supabaseEnabled && sync.status !== 'error' && sync.status !== 'conflict' && (
                <span role="img" aria-label={syncLabel} title={syncLabel} className="ml-2 inline-block align-middle">
                  <SyncIcon size={16} className={sync.status === 'syncing' ? 'animate-spin' : ''} />
                </span>
              )}
            </span>
          </div>
          <span className="rounded-full border-2 border-border bg-pastel-mint px-3 py-1 text-xs font-bold tabular-nums text-pastel-ink">
            {progressPct}% đã dùng
          </span>
        </div>

        <div
          data-testid="home-remaining-amount"
          className={cn(
            'mt-1 wrap-anywhere text-3xl font-extrabold tracking-tight tabular-nums',
            isNegativeFund ? 'text-negative' : 'text-foreground',
          )}
        >
          {formatVnd(summary.remaining)}
        </div>

        {isNegativeFund && (
          <div className="mt-3 flex items-center gap-2 rounded-tile border-2 border-border bg-warning-soft px-3.5 py-2 text-xs font-bold text-warning">
            <AlertTriangle aria-hidden="true" size={16} />
            <span>Quỹ đang âm — chủ xị đang ứng trước. Bạn vẫn có thể tiếp tục nhập chi tiêu.</span>
          </div>
        )}

        <div className="mt-3">
          <Progress
            value={progressPct}
            className={cn(isNegativeFund && '[&_[data-slot=progress-indicator]]:bg-negative')}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 text-xs wrap-anywhere">
          <div>
            <div className="font-semibold text-muted-foreground">Tổng đã đóng</div>
            <div className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatVnd(summary.collected)}
            </div>
          </div>
          <div className="text-right">
            <div className="font-semibold text-muted-foreground">Tổng đã chi</div>
            <div className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatVnd(summary.totalSpent)}
            </div>
          </div>
        </div>

        {supabaseEnabled && (sync.status === 'error' || sync.status === 'conflict') && (
          <div role="status" className="mt-2 flex items-center gap-2 border-t pt-1 text-xs font-semibold">
            <CloudOff size={16} className="shrink-0 text-negative" />
            <span className="flex-1">{sync.status === 'conflict'
              ? 'Xung đột dữ liệu — cần chọn bản giữ'
              : sync.lastError === COVER_SYNC_ERROR ? COVER_SYNC_ERROR : 'Đồng bộ chưa thành công'}</span>
            {sync.status === 'error' && (
              <Button variant="ghost" className="px-2 text-xs" onClick={() => void syncNow()}>Đồng bộ ngay</Button>
            )}
          </div>
        )}
      </section>

      {/* Member chips */}
      <section aria-label="Thành viên chuyến đi">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1.5">
          {summary.orderedMembers.map((member) => (
            <Link
              key={member.memberId}
              to={`/members?member=${encodeURIComponent(member.memberId)}`}
              className={cn(
                'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-border bg-card px-3 py-1.5 text-xs font-bold shadow-surface clay-press-surface outline-none hover:bg-pastel-lilac/40 focus-visible:ring-2 focus-visible:ring-ring',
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

      {/* Recent transactions */}
      <section className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
        <div className="-mt-2 flex items-center justify-between gap-1">
          <h2 className="text-sm font-bold">Giao dịch gần đây</h2>
          <Link
            to="/expenses"
            className="inline-flex min-h-11 shrink-0 items-center rounded-full px-1 text-xs font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Xem hóa đơn
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="rounded-tile border-2 border-dashed border-border bg-surface-subtle px-4 py-6 text-center">
            <p className="text-sm font-medium text-muted-foreground">Chưa có hóa đơn chi tiêu nào.</p>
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
                  to={`/members?member=${encodeURIComponent(item.memberId)}&entry=${encodeURIComponent(item.id)}`}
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
                        {item.memberName} · {item.title}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatDateDDMMYYYY(item.date)} · {isDeposit ? 'Đóng quỹ' : 'Chi riêng'}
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

      {/* Top 2 categories */}
      {topCategories.length > 0 && (
        <section className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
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
    </div>
  );
}
