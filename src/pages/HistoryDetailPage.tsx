import {
  ArrowLeft,
  FileSpreadsheet,
  PiggyBank,
  Share2,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  calculateCategorySpending,
  calculateTripSummary,
  formatDateDDMMYYYY,
  formatTripShareText,
  formatVnd,
  generateTripCsv,
  getCategoryById,
  getTripCsvFilename,
} from '@/domain';
import { CategoryChart } from '@/components/CategoryChart';
import { CategoryIcon, resolveCategoryColor, resolveCategoryForeground } from '@/components/CategoryIcon';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CoverBanner } from '@/components/CoverBanner';
import { MemberSummaryCard } from '@/components/MemberSummaryCard';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { downloadTextFile } from '@/lib/backupJson';
import { cn } from '@/lib/utils';
import { useTripStore } from '@/store/useTripStore';
import { useSync } from '@/sync/SyncContext';

export function HistoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const trip = useTripStore((s) => (id ? s.appData.trips[id] ?? null : null));
  const categories = useTripStore((s) => s.appData.categories);
  const archiveActiveTrip = useTripStore((s) => s.archiveActiveTrip);
  const deleteTripById = useTripStore((s) => s.deleteTripById);
  const recoveryKey = useTripStore((s) => s.sync.recoveryKey);
  const { enabled: syncEnabled, adapter } = useSync();
  const { showToast } = useToast();

  const [confirmDelete, setConfirmDelete] = useState(false);

  const archiveTripId = (location.state as { archiveTripId?: string } | null)?.archiveTripId;
  useEffect(() => {
    if (!archiveTripId || archiveTripId !== id) return;
    if (useTripStore.getState().appData.activeTripId !== id) return;
    archiveActiveTrip();
    showToast('Đã lưu chuyến đi vào Lịch sử.', 'success');
    navigate(location.pathname, { replace: true, state: null });
  }, [archiveTripId, id, archiveActiveTrip, showToast, navigate, location.pathname]);

  const summary = useMemo(() => {
    if (!trip) return null;
    return calculateTripSummary(trip);
  }, [trip]);

  const categorySpending = useMemo(() => {
    if (!trip) return [];
    return calculateCategorySpending(trip, categories);
  }, [trip, categories]);

  const timelineItems = useMemo(() => {
    if (!trip) return [];
    const memberById = new Map(trip.members.map((m) => [m.id, m.name]));

    const items = [
      ...trip.expenses.map((exp) => {
        const cat = getCategoryById(categories, exp.categoryId);
        return {
          id: exp.id,
          date: exp.date,
          kind: 'expense' as const,
          title: exp.description.trim() || cat.name,
          subtitle: `${cat.name} · ${exp.splitBetween
            .map((mid) => memberById.get(mid) ?? mid)
            .join(', ')}`,
          amount: exp.amount,
          icon: cat.icon,
          color: cat.color,
        };
      }),
      ...trip.fundEntries.map((entry) => ({
        id: entry.id,
        date: entry.date,
        kind: entry.type,
        title:
          entry.description.trim() ||
          (entry.type === 'deposit' ? 'Đóng quỹ' : 'Sài riêng'),
        subtitle: `${memberById.get(entry.memberId) ?? ''} · ${
          entry.type === 'deposit' ? 'Đóng quỹ' : 'Sài riêng'
        }`,
        amount: entry.amount,
        icon: entry.type === 'deposit' ? 'savings' : 'person',
        color: 'primary',
      })),
    ];

    items.sort((a, b) => (b.date !== a.date ? b.date - a.date : b.id.localeCompare(a.id)));
    return items;
  }, [trip, categories]);

  if (!trip || !summary) {
    return (
      <div className="mx-auto max-w-app space-y-4 px-4 py-8">
        <div className="rounded-card border-[3px] border-border bg-card p-6 text-center shadow-card">
          <h1 className="text-lg font-bold">Không tìm thấy chuyến đi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Chuyến đi này có thể đã bị xóa khỏi thiết bị.
          </p>
          <Button className="mt-4" asChild>
            <Link to="/history">Quay lại Lịch sử</Link>
          </Button>
        </div>
      </div>
    );
  }

  const hostName = summary.memberSummaries[trip.hostId]?.name ?? 'Chủ xị';

  const handleExportText = async () => {
    const text = formatTripShareText(trip);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: trip.name, text });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Đã sao chép tóm tắt chuyến đi!', 'success');
    } catch {
      showToast('Không thể sao chép vào bộ nhớ tạm.', 'error');
    }
  };

  const handleExportCsv = () => {
    const csv = generateTripCsv(trip, categories);
    const filename = getTripCsvFilename(trip);
    downloadTextFile(csv, filename, 'text/csv;charset=utf-8');
    showToast(`Đã tải xuống ${filename}`, 'success');
  };

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-16">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to="/history"
            aria-label="Quay lại lịch sử"
            className="flex size-10 items-center justify-center rounded-full border-2 border-border bg-card shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/40 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft aria-hidden="true" size={20} />
          </Link>
          <div>
            <h1 className="text-xl font-bold">Chi tiết lịch sử</h1>
            <p className="text-xs text-muted-foreground">
              {trip.archivedAt
                ? `Đã lưu ngày ${formatDateDDMMYYYY(trip.archivedAt)}`
                : 'Chuyến đi'}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="icon"
          aria-label="Xóa chuyến đi"
          onClick={() => setConfirmDelete(true)}
          className="text-negative hover:bg-negative-soft"
        >
          <Trash2 aria-hidden="true" size={20} />
        </Button>
      </header>

      <CoverBanner
        coverLocalId={trip.coverLocalId}
        coverUrl={trip.coverUrl}
        alt={trip.name}
      >
        <div className="relative flex h-full flex-col justify-end p-4">
          <span className="mb-1 inline-flex w-fit rounded-full border-2 border-border bg-cover-scrim px-2.5 py-0.5 text-[11px] font-bold text-(--cover-scrim-foreground) shadow-surface backdrop-blur-xs">
            ĐÃ KẾT THÚC
          </span>
          <h2 className="text-2xl font-bold text-cover-foreground">{trip.name}</h2>
          <p className="text-xs text-cover-foreground-muted">
            Chủ xị: {hostName}
            {trip.startDate !== null
              ? ` · Bắt đầu ${formatDateDDMMYYYY(trip.startDate)}`
              : ''}
          </p>
        </div>
      </CoverBanner>

      {/* Export buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <Button variant="secondary" onClick={handleExportText}>
          <Share2 aria-hidden="true" size={18} />
          <span>Xuất văn bản</span>
        </Button>
        <Button variant="secondary" onClick={handleExportCsv}>
          <FileSpreadsheet aria-hidden="true" size={18} />
          <span>Xuất CSV</span>
        </Button>
      </div>

      {/* Overview metrics */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-tile border-2 border-border bg-card p-3 shadow-surface">
          <div className="font-semibold text-muted-foreground">Đã đóng</div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums">
            {formatVnd(summary.collected)}
          </div>
        </div>
        <div className="rounded-tile border-2 border-border bg-card p-3 shadow-surface">
          <div className="font-semibold text-muted-foreground">Đã chi</div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums">
            {formatVnd(summary.totalSpent)}
          </div>
        </div>
        <div className="rounded-tile border-2 border-border bg-card p-3 shadow-surface">
          <div className="text-muted-foreground">Quỹ còn</div>
          <div
            className={cn(
              'mt-0.5 text-sm font-bold tabular-nums',
              summary.remaining < 0 ? 'text-negative' : 'text-foreground',
            )}
          >
            {formatVnd(summary.remaining)}
          </div>
        </div>
      </div>

      <Tabs defaultValue="settlement" className="space-y-3">
        <TabsList className="w-full rounded-full p-1">
          <TabsTrigger value="settlement" className="rounded-full">
            Quyết toán
          </TabsTrigger>
          <TabsTrigger value="timeline" className="rounded-full">
            Timeline chi tiêu ({timelineItems.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="settlement" className="space-y-4">
          <section className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold">Quyết toán qua chủ xị ({hostName})</h3>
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

          <section className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold">Biểu đồ hạng mục</h3>
            <CategoryChart data={categorySpending} />
          </section>

          <section className="space-y-3">
            {summary.orderedMembers.map((member) => (
              <MemberSummaryCard key={member.memberId} member={member} />
            ))}
          </section>
        </TabsContent>

        <TabsContent value="timeline" className="space-y-2.5">
          {timelineItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-panel border-[3px] border-border bg-card p-3.5 shadow-card"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-border"
                  style={{
                    backgroundColor: resolveCategoryColor(item.color),
                    color: resolveCategoryForeground(item.color),
                  }}
                >
                  {item.kind === 'expense' ? (
                    <CategoryIcon name={item.icon} size={18} />
                  ) : item.kind === 'deposit' ? (
                    <PiggyBank aria-hidden="true" size={18} />
                  ) : (
                    <User aria-hidden="true" size={18} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{item.title}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {formatDateDDMMYYYY(item.date)} · {item.subtitle}
                  </div>
                </div>
              </div>
              <div
                className={cn(
                  'shrink-0 text-sm font-bold tabular-nums',
                  item.kind === 'deposit' ? 'text-positive' : 'text-negative',
                )}
              >
                {item.kind === 'deposit' ? '+' : '-'}
                {formatVnd(item.amount)}
              </div>
            </div>
          ))}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Xóa chuyến "${trip.name}"?`}
        description="Toàn bộ dữ liệu chuyến đi này sẽ bị xóa khỏi lịch sử thiết bị."
        confirmLabel="Xóa chuyến đi"
        destructive
        onConfirm={async () => {
          const deletedCoverUrl = trip.coverUrl;
          const deletedId = trip.id;
          navigate('/history', { replace: true });
          window.setTimeout(() => {
            void deleteTripById(deletedId);
            if (syncEnabled && recoveryKey && deletedCoverUrl) {
              void adapter.deleteCoverFile?.(recoveryKey, deletedCoverUrl);
            }
            showToast('Đã xóa chuyến đi.', 'success');
          }, 0);
        }}
      />
    </div>
  );
}
