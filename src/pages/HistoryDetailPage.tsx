import { SettlementList } from '@/components/SettlementList';
import {
  ArrowLeft,
  FileSpreadsheet,
  PiggyBank,
  Trash2,
  User,
} from 'lucide-react';
import { useLayoutEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  calculateCategorySpending,
  calculateTripSummary,
  formatDateDDMMYYYY,
  formatVnd,
  generateTripCsv,
  getCategoryById,
  getTripCsvFilename,
} from '@/domain';
import { SettlementShare } from '@/components/ShareActions';
import { VisitSummary } from '@/components/VisitSummary';
import { CategoryChart } from '@/components/CategoryChart';
import { CategoryIcon, resolveCategoryColor, resolveCategoryForeground } from '@/components/CategoryIcon';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CoverBanner } from '@/components/CoverBanner';
import { MemberSummaryList } from '@/components/MemberSummaryList';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { downloadTextFile } from '@/lib/downloadTextFile';
import { useDesktop } from '@/lib/useDesktop';
import { cn } from '@/lib/utils';
import { useTripStore } from '@/store/useTripStore';
import { useSync } from '@/sync/SyncContext';

export function HistoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const desktop = useDesktop();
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
  useLayoutEffect(() => {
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
          (entry.type === 'deposit' ? 'Đóng quỹ' : 'Chi riêng'),
        subtitle: `${memberById.get(entry.memberId) ?? ''} · ${
          entry.type === 'deposit' ? 'Đóng quỹ' : 'Chi riêng'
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

  const handleExportCsv = () => {
    const csv = generateTripCsv(trip, categories);
    const filename = getTripCsvFilename(trip);
    downloadTextFile(csv, filename, 'text/csv;charset=utf-8');
    showToast(`Đã tải xuống ${filename}`, 'success');
  };

  const settlement = (
    <section className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
      <h3 className="mb-3 text-sm font-bold wrap-anywhere lg:text-base">Quyết toán · Chủ xị: {hostName}</h3>
      <SettlementList members={summary.orderedMembers} />
    </section>
  );

  const chart = (
    <section className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
      <h3 className="mb-3 text-sm font-bold wrap-anywhere lg:text-base">Biểu đồ hạng mục</h3>
      <CategoryChart data={categorySpending} />
    </section>
  );

  const members = (
    <section className="rounded-card border-[3px] border-border bg-card px-4 shadow-card">
      <h3 className="py-3 text-sm font-bold wrap-anywhere lg:text-base">Chi tiết từng thành viên</h3>
      <MemberSummaryList members={summary.orderedMembers} />
    </section>
  );

  const timeline = timelineItems.map((item) => (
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
  ));

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-16 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-5 lg:space-y-0 lg:px-8 lg:pt-8 lg:pb-nav-clearance">
      <header className="lg:col-span-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to="/history"
            state={{ historyQuery: location.state?.historyQuery }}
            aria-label="Quay lại lịch sử"
            className="flex size-10 items-center justify-center rounded-full border-2 border-border bg-card shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/40 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft aria-hidden="true" size={20} />
          </Link>
          <div>
            <h1 className="text-xl font-bold lg:text-2xl">Chi tiết lịch sử</h1>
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
        desktopFlightPath
        className="lg:aspect-auto"
      >
        <div className="relative flex h-full flex-col justify-end p-4 wrap-anywhere lg:min-h-56 lg:justify-between lg:p-5">
          <span className="mb-1 inline-flex w-fit rounded-full border-2 border-border bg-cover-scrim px-2.5 py-0.5 text-[11px] font-bold text-(--cover-scrim-foreground) shadow-surface backdrop-blur-xs">
            {trip.archivedAt ? 'ĐÃ KẾT THÚC' : 'ĐANG DIỄN RA'}
          </span>
          <h2 className="text-2xl font-bold text-cover-foreground lg:mt-auto lg:pt-16 lg:text-3xl">{trip.name}</h2>
          <p className="text-xs text-cover-foreground-muted">
            Chủ xị: {hostName}
            {trip.startDate !== null
              ? ` · Bắt đầu ${formatDateDDMMYYYY(trip.startDate)}`
              : ''}
          </p>
        </div>
      </CoverBanner>

      {/* Export buttons */}
      <div className="grid grid-cols-2 gap-2.5 lg:fixed lg:bottom-4 lg:left-1/2 lg:z-40 lg:-translate-x-1/2 lg:rounded-full lg:border-[3px] lg:border-border lg:bg-card/85 lg:p-2 lg:shadow-floating lg:backdrop-blur-xl lg:[&>button]:rounded-full">
        <SettlementShare trip={trip} archived />
        <Button variant="secondary" onClick={handleExportCsv}>
          <FileSpreadsheet aria-hidden="true" size={18} />
          <span>Xuất CSV</span>
        </Button>
      </div>

      {/* Overview metrics */}
      <div className="grid grid-cols-3 gap-2 text-xs wrap-anywhere lg:grid-cols-1 lg:gap-3">
        <div className="rounded-tile border-2 border-border bg-card p-3 shadow-surface lg:flex lg:items-center lg:justify-between lg:gap-3 lg:bg-pastel-blue lg:px-5 lg:text-pastel-ink">
          <div className="font-semibold text-muted-foreground lg:text-pastel-ink">Đã đóng</div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums lg:text-xl">
            {formatVnd(summary.collected)}
          </div>
        </div>
        <div className="rounded-tile border-2 border-border bg-card p-3 shadow-surface lg:flex lg:items-center lg:justify-between lg:gap-3 lg:bg-pastel-peach lg:px-5 lg:text-pastel-ink">
          <div className="font-semibold text-muted-foreground lg:text-pastel-ink">Đã chi</div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums lg:text-xl">
            {formatVnd(summary.totalSpent)}
          </div>
        </div>
        <div className="rounded-tile border-2 border-border bg-card p-3 shadow-surface lg:flex lg:items-center lg:justify-between lg:gap-3 lg:bg-pastel-mint lg:px-5 lg:text-pastel-ink">
          <div className="text-muted-foreground lg:text-pastel-ink">Quỹ còn</div>
          <div
            className={cn(
              'mt-0.5 text-sm font-bold tabular-nums lg:text-xl',
              summary.remaining < 0 ? 'text-negative lg:text-red-900' : 'text-foreground lg:text-pastel-ink',
            )}
          >
            {formatVnd(summary.remaining)}
          </div>
        </div>
      </div>

      <VisitSummary trip={trip} />

      {desktop ? (
        <>
          <div className="min-w-0 space-y-5">
            {settlement}
            {members}
          </div>
          <div className="min-w-0 space-y-5">
            {chart}
            <section className="space-y-2.5">
              <h3 className="font-bold">Timeline chi tiêu ({timelineItems.length})</h3>
              {timeline}
            </section>
          </div>
        </>
      ) : (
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
            {settlement}
            {chart}
            {members}
          </TabsContent>
          <TabsContent value="timeline" className="space-y-2.5">
            {timeline}
          </TabsContent>
        </Tabs>
      )}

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
