import { Eye, Link2Off, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { MemberSummaryCard } from '@/components/MemberSummaryCard';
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
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);

  // Respect OS theme cleanly without touching host IndexedDB store
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      root.classList.toggle('dark', media.matches);
      const themeColorMeta = document.querySelector('meta[name="theme-color"]');
      if (themeColorMeta) {
        const tokenBg = getComputedStyle(root)
          .getPropertyValue('--background')
          .trim();
        themeColorMeta.setAttribute(
          'content',
          tokenBg || (media.matches ? '#161b22' : '#fff9f5'),
        );
      }
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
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
    <div className="mx-auto max-w-app space-y-4 px-4 py-4 pb-12">
      {/* Top Viewer Bar */}
      <div className="flex items-center justify-between gap-2 rounded-full border-[3px] border-border bg-card px-4 py-2 text-xs shadow-card">
        <span className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground">
          <Eye aria-hidden="true" size={16} className="text-primary" />
          <span>
            Chế độ chỉ xem · Cập nhật {formatDateTimeDDMMYYYY(Date.parse(updatedAt))}
          </span>
        </span>
        <Button
          size="sm"
          variant="secondary"
          disabled={refreshing}
          onClick={() => void fetchSharedTrip(true)}
          className="h-7 px-3 text-xs"
        >
          <RefreshCw aria-hidden="true" size={14} className={refreshing ? 'animate-spin' : undefined} />
          <span>{refreshing ? 'Đang tải' : 'Làm mới'}</span>
        </Button>
      </div>

      {/* Cover Header (never reads host coverLocalId!) */}
      <CoverBanner
        coverLocalId={null}
        coverUrl={trip.coverUrl}
        alt={trip.name}
      >
        <div className="relative flex h-full flex-col justify-between p-4">
          <span className="inline-flex w-fit items-center rounded-full border-2 border-border bg-cover-scrim px-3 py-1 text-xs font-bold text-(--cover-scrim-foreground) shadow-surface backdrop-blur-sm">
            {trip.archivedAt ? 'ĐÃ KẾT THÚC' : getTripDayLabel(trip.startDate)}
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-cover-foreground">{trip.name}</h1>
            <p className="text-xs font-semibold text-cover-foreground-muted">
              Chủ xị: {hostName} · {trip.members.length} thành viên
            </p>
          </div>
        </div>
      </CoverBanner>

      {/* Remaining fund */}
      <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              CÒN LẠI TRONG QUỸ
            </span>
            <div
              data-testid="shared-remaining-amount"
              className={cn(
                'mt-1 text-3xl font-bold tabular-nums',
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

      {/* Settlement via host */}
      <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <h2 className="mb-3 text-base font-bold">Quyết toán qua chủ xị ({hostName})</h2>
        <div className="space-y-2">
          {summary.settlements.map((item) => (
            <div
              key={item.memberId}
              className="flex items-center justify-between rounded-tile border-2 border-tile-border bg-surface-subtle px-3.5 py-2.5 text-sm shadow-inset-tile"
            >
              <span className="font-semibold">
                {item.direction === 'pay_host'
                  ? `${item.memberName} trả chủ xị`
                  : item.direction === 'host_refund'
                    ? `Chủ xị hoàn ${item.memberName}`
                    : `${item.memberName} đã cân`}
              </span>
              {item.direction !== 'settled' && (
                <span
                  className={cn(
                    'font-bold tabular-nums',
                    item.direction === 'pay_host'
                      ? 'text-negative'
                      : 'text-positive',
                  )}
                >
                  {formatVnd(item.amount)}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Member balances */}
      <section className="space-y-3">
        <h2 className="px-1 text-base font-bold">Số dư từng thành viên</h2>
        {summary.orderedMembers.map((member) => (
          <MemberSummaryCard key={member.memberId} member={member} />
        ))}
      </section>

      {/* Category breakdown */}
      {categorySpending.length > 0 && (
        <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
          <h2 className="mb-3 text-base font-bold">Chi tiêu theo hạng mục</h2>
          <CategoryChart data={categorySpending} />
        </section>
      )}

      {/* Read-only Expenses */}
      <section className="space-y-3">
        <h2 className="px-1 text-base font-bold">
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
                          <div key={mid} className="flex items-center justify-between">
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
  );
}
