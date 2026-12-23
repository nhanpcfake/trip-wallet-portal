import { SettlementList } from '@/components/SettlementList';
import { Eye, Link2Off, ReceiptText, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  type Expense,
  calculateCategorySpending,
  calculateTripSummary,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatVnd,
  getCategoryById,
  getLocalDayKey,
  getTripDayLabel,
} from '@/domain';
import { CategoryChart } from '@/components/CategoryChart';
import { CategoryIcon, resolveCategoryColor, resolveCategoryForeground } from '@/components/CategoryIcon';
import { CoverBanner } from '@/components/CoverBanner';
import { MemberSummaryList } from '@/components/MemberSummaryList';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import type { SharedTripView, SyncAdapter } from '@/sync/SyncAdapter';
import { defaultSupabaseAdapter } from '@/sync/SupabaseSyncAdapter';
import { extractFragmentToken } from '@/sync/keys';

const SHARE_UNAVAILABLE_MESSAGE =
  'Liên kết chia sẻ không hợp lệ, đã hết hạn hoặc đã bị thu hồi.';

interface SharedTripPageProps {
  adapterOverride?: SyncAdapter;
}

export function SharedTripPage({ adapterOverride }: SharedTripPageProps) {
  const location = useLocation();
  const adapter = adapterOverride ?? defaultSupabaseAdapter;

  const token = useMemo(
    () => extractFragmentToken(location.hash || window.location.hash, 't'),
    [location.hash],
  );

  const [data, setData] = useState<SharedTripView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expensesHeading = useRef<HTMLHeadingElement>(null);
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);

  // Force light theme cleanly without touching host IndexedDB store
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      const tokenBg = getComputedStyle(root)
        .getPropertyValue('--background')
        .trim();
      themeColorMeta.setAttribute('content', tokenBg || '#fff9f5');
    }
  }, []);

  const fetchSharedTrip = useCallback(
    async (isBackgroundRefresh = false) => {
      if (!token || token.length < 43) {
        setData(null);
        setError(SHARE_UNAVAILABLE_MESSAGE);
        setLoading(false);
        return;
      }

      if (isBackgroundRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const view = await adapter.viewShare(token);
        setData(view);
        setError(null);
      } catch {
        setData(null);
        setError(SHARE_UNAVAILABLE_MESSAGE);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [adapter, token],
  );

  useEffect(() => {
    void fetchSharedTrip(false);
  }, [fetchSharedTrip]);

  // Auto-refresh every 30s ONLY while tab is visible (Section 10)
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchSharedTrip(true);
      }
    }, 30_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchSharedTrip(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchSharedTrip]);

  const summary = useMemo(() => {
    if (!data) return null;
    return calculateTripSummary(data.trip);
  }, [data]);

  const categorySpending = useMemo(() => {
    if (!data) return [];
    return calculateCategorySpending(data.trip, data.categories);
  }, [data]);

  const groupedExpenses = useMemo(() => {
    if (!data) return [];
    const sorted = [...data.trip.expenses].sort((a, b) =>
      b.date !== a.date ? b.date - a.date : b.id.localeCompare(a.id),
    );
    const groups: { dayKey: string; label: string; total: number; items: Expense[] }[] = [];
    const map = new Map<string, (typeof groups)[number]>();

    for (const exp of sorted) {
      const key = getLocalDayKey(exp.date);
      let g = map.get(key);
      if (!g) {
        g = { dayKey: key, label: formatDateDDMMYYYY(exp.date), total: 0, items: [] };
        map.set(key, g);
        groups.push(g);
      }
      g.items.push(exp);
      g.total += exp.amount;
    }
    return groups;
  }, [data]);

  if (loading) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-app items-center justify-center px-4">
        <div className="rounded-full border-[3px] border-border bg-card px-5 py-2.5 text-sm font-bold text-foreground shadow-card">
          Đang tải thông tin chuyến đi...
        </div>
      </div>
    );
  }

  if (error || !data || !summary) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-app items-center justify-center px-4">
        <div className="w-full rounded-card border-[3px] border-border bg-card p-6 text-center shadow-card">
          <Link2Off aria-hidden="true" size={36} className="mx-auto text-muted-foreground" />
          <h1 className="mt-2 text-lg font-bold">Không thể xem liên kết này</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {error ?? SHARE_UNAVAILABLE_MESSAGE}
          </p>
        </div>
      </div>
    );
  }

  const { trip, categories, updatedAt } = data;
  const hostName = summary.memberSummaries[trip.hostId]?.name ?? 'Chủ xị';
  const memberById = new Map(trip.members.map((m) => [m.id, m.name]));
  const progressPct = Math.round(summary.progress * 100);
  const isNegativeFund = summary.remaining < 0;

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 py-4 pb-12 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-5 lg:space-y-0 lg:px-8 lg:pt-5 lg:pb-nav-clearance lg:[@media(min-height:840px)]:pt-8">
      {/* Viewer controls float on desktop */}
      <div className="flex items-center justify-between gap-2 rounded-full border-[3px] border-border bg-card px-4 py-2 text-xs shadow-card lg:fixed lg:bottom-4 lg:left-1/2 lg:z-40 lg:-translate-x-1/2 lg:gap-3 lg:bg-card/85 lg:pr-2 lg:shadow-floating lg:backdrop-blur-xl">
        <span className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground">
          <Eye aria-hidden="true" size={16} className="text-primary" />
          <span>
            Chế độ chỉ xem · Cập nhật {formatDateTimeDDMMYYYY(Date.parse(updatedAt))}
          </span>
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="hidden lg:inline-flex lg:h-11 lg:rounded-full"
          onClick={() => {
            expensesHeading.current?.focus({ preventScroll: true });
            expensesHeading.current?.scrollIntoView({ block: 'start' });
          }}
        >
          <ReceiptText aria-hidden="true" size={16} />
          Hóa đơn
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={refreshing}
          onClick={() => void fetchSharedTrip(true)}
          className="h-7 px-3 text-xs lg:h-11 lg:rounded-full"
        >
          <RefreshCw aria-hidden="true" size={14} className={refreshing ? 'animate-spin' : undefined} />
          <span>{refreshing ? 'Đang tải' : 'Làm mới'}</span>
        </Button>
      </div>

      {/* Cover Header (never reads host coverLocalId!) */}
      <CoverBanner
        desktopFlightPath
        className="lg:aspect-auto"
        coverLocalId={null}
        coverUrl={trip.coverUrl}
        alt={trip.name}
      >
        <div className="relative flex h-full flex-col justify-between p-4 wrap-anywhere lg:min-h-56 lg:gap-16 lg:p-5">
          <span className="inline-flex w-fit items-center rounded-full border-2 border-border bg-cover-scrim px-3 py-1 text-xs font-bold text-(--cover-scrim-foreground) shadow-surface backdrop-blur-sm">
            {trip.archivedAt ? 'ĐÃ KẾT THÚC' : getTripDayLabel(trip.startDate)}
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-cover-foreground lg:text-3xl">{trip.name}</h1>
            <p className="text-xs font-semibold text-cover-foreground-muted">
              Chủ xị: {hostName} · {trip.members.length} thành viên
            </p>
          </div>
        </div>
      </CoverBanner>

      {/* Remaining fund */}
      <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card wrap-anywhere lg:flex lg:flex-col lg:justify-center">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              CÒN LẠI TRONG QUỸ
            </span>
            <div
              data-testid="shared-remaining-amount"
              className={cn(
                'mt-1 text-3xl font-bold tabular-nums lg:text-4xl',
                isNegativeFund ? 'text-negative' : 'text-foreground',
              )}
            >
              {formatVnd(summary.remaining)}
            </div>
          </div>
          <span className="shrink-0 rounded-full border-2 border-border bg-pastel-mint px-3 py-1 text-xs font-bold tabular-nums text-pastel-ink">
            {progressPct}% đã dùng
          </span>
        </div>

        <div className="mt-4">
          <Progress value={progressPct} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-tile border-2 border-tile-border bg-surface-subtle px-3.5 py-2.5 shadow-inset-tile">
            <div className="font-semibold text-muted-foreground">Tổng đã đóng</div>
            <div className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatVnd(summary.collected)}
            </div>
          </div>
          <div className="rounded-tile border-2 border-tile-border bg-surface-subtle px-3.5 py-2.5 shadow-inset-tile">
            <div className="font-semibold text-muted-foreground">Đã chi</div>
            <div className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatVnd(summary.totalSpent)}
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-4 lg:space-y-5">
        {/* Settlement via host */}
        <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
          <h2 className="mb-3 text-base font-bold wrap-anywhere">Quyết toán · Chủ xị: {hostName}</h2>
          <SettlementList members={summary.orderedMembers} />
        </section>

        {/* Member balances */}
        <section className="rounded-card border-[3px] border-border bg-card px-4 shadow-card">
          <h2 className="py-3 text-base font-bold">Số dư từng thành viên</h2>
          <MemberSummaryList members={summary.orderedMembers} />
        </section>
      </div>

      <div className="space-y-4 lg:space-y-5">
        {/* Category breakdown */}
        {categorySpending.length > 0 && (
          <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
            <h2 className="mb-3 text-base font-bold">Chi tiêu theo hạng mục</h2>
            <CategoryChart data={categorySpending} />
          </section>
        )}

        {/* Read-only Expenses */}
        <section className="space-y-3">
          <h2 ref={expensesHeading} tabIndex={-1} className="scroll-mt-5 rounded-md px-1 text-base font-bold focus-visible:ring-2 focus-visible:ring-ring">
            Hóa đơn chi tiêu ({trip.expenses.length})
          </h2>
          {groupedExpenses.length === 0 ? (
            <div className="rounded-card border-[3px] border-border bg-card p-6 text-center text-sm text-muted-foreground shadow-card">
              Chưa có hóa đơn chi tiêu nào.
            </div>
          ) : (
            groupedExpenses.map((group) => (
              <div key={group.dayKey} className="space-y-2">
                <div className="flex items-center justify-between px-1 text-xs font-bold text-muted-foreground">
                  <span>{group.label}</span>
                  <span className="tabular-nums">{formatVnd(group.total)}</span>
                </div>
                {group.items.map((expense) => {
                  const cat = getCategoryById(categories, expense.categoryId);
                  const title = expense.description.trim() || cat.name;
                  const expanded = expandedExpenseId === expense.id;
                  const splits = summary.expenseSplits[expense.id] ?? {};
                  return (
                    <div
                      key={expense.id}
                      className="overflow-hidden rounded-panel border-[3px] border-border bg-card shadow-card"
                    >
                      <ButtonPrimitive
                        type="button"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedExpenseId((prev) =>
                            prev === expense.id ? null : expense.id,
                          )
                        }
                        className="flex w-full items-center justify-between gap-3 p-4 text-left outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-3">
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
                            <div className="truncate text-sm font-bold">{title}</div>
                            <div className="text-xs text-muted-foreground">
                              {expense.splitBetween.length} người có mặt
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-bold tabular-nums">
                          {formatVnd(expense.amount)}
                        </span>
                      </ButtonPrimitive>

                      {expanded && (
                        <div className="space-y-1.5 border-t-2 border-border bg-surface-subtle px-4 py-3 text-xs">
                          {Object.entries(splits).map(([mid, share]) => (
                            <div key={mid} className="flex items-center justify-between gap-2 wrap-anywhere">
                              <span>{memberById.get(mid) ?? mid}</span>
                              <span className="font-semibold tabular-nums">
                                {formatVnd(share)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
