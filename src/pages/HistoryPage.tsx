import { Archive, ChevronRight, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  type Trip,
  calculateTripSummary,
  formatDateDDMMYYYY,
  formatVnd,
  normalizeVietnameseSearch,
} from '@/domain';
import { CoverBanner } from '@/components/CoverBanner';
import { cn } from '@/lib/utils';
import { useDesktop } from '@/lib/useDesktop';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import { useSync } from '@/sync/SyncContext';

export function HistoryPage() {
  const activeTrip = useTripStore(selectActiveTrip);
  const trips = useTripStore((s) => s.appData.trips);
  const activeTripId = useTripStore((s) => s.appData.activeTripId);
  const deleteTripById = useTripStore((s) => s.deleteTripById);
  const recoveryKey = useTripStore((s) => s.sync.recoveryKey);
  const { enabled: syncEnabled, adapter } = useSync();
  const { showToast } = useToast();

  const archivedTrips = useMemo(
    () =>
      Object.values(trips)
        .filter((t) => t.archivedAt !== null && t.id !== activeTripId)
        .sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0)),
    [trips, activeTripId],
  );

  const desktop = useDesktop();
  const location = useLocation();
  const [query, setQuery] = useState<string>(() => location.state?.historyQuery ?? '');
  const [tripToDelete, setTripToDelete] = useState<Trip | null>(null);

  const filteredTrips = useMemo(() => {
    const q = normalizeVietnameseSearch(query);
    if (!q) return archivedTrips;
    return archivedTrips.filter((trip) => {
      if (normalizeVietnameseSearch(trip.name).includes(q)) return true;
      return trip.members.some((m) => normalizeVietnameseSearch(m.name).includes(q));
    });
  }, [archivedTrips, query]);

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-nav-clearance lg:grid lg:max-w-6xl lg:grid-cols-2 lg:items-center lg:gap-5 lg:space-y-0 lg:px-8 lg:pt-8">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Lịch sử chuyến đi</h1>
          <p className="mt-0.5 text-xs text-muted-foreground lg:text-sm">
            {archivedTrips.length} chuyến đã kết thúc & lưu trữ
          </p>
        </div>

        {!activeTrip && (
          <Button size="sm" className="lg:hidden" asChild>
            <Link to="/setup">
              <Plus aria-hidden="true" size={18} />
              <span>Chuyến mới</span>
            </Link>
          </Button>
        )}
      </header>

      {/* Search bar */}
      <div className="relative lg:w-full lg:max-w-md lg:justify-self-end">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={desktop ? 'Tìm theo tên chuyến hoặc thành viên' : 'Tìm theo tên chuyến hoặc thành viên (không dấu)...'}
          aria-label="Tìm kiếm lịch sử chuyến đi"
          className="peer bg-card pr-4 pl-11"
        />
        <span className="pointer-events-none absolute inset-y-0 left-4 z-10 flex items-center text-muted-foreground transition-[translate] duration-150 ease-out peer-enabled:peer-focus:translate-x-[3px] peer-enabled:peer-focus:translate-y-[3px]">
          <Search aria-hidden="true" size={18} />
        </span>
      </div>

      {archivedTrips.length === 0 ? (
        <div className="rounded-card border-[3px] border-border bg-card px-6 py-10 text-center shadow-card lg:col-span-2 lg:py-16 wrap-anywhere">
          <Archive aria-hidden="true" size={36} className="mx-auto text-muted-foreground" />
          <h2 className="mt-2 text-base font-bold">Chưa có chuyến đi đã lưu</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Khi kết thúc một chuyến đi ở màn hình Báo cáo, chuyến đó sẽ được lưu vào đây.
          </p>
          {!activeTrip && (
            <Button className="mt-4" asChild>
              <Link to="/setup">Tạo chuyến mới</Link>
            </Button>
          )}
        </div>
      ) : filteredTrips.length === 0 ? (
        <div className="rounded-card border-[3px] border-border bg-card px-6 py-8 text-center shadow-card lg:col-span-2 lg:py-16 wrap-anywhere">
          <p className="text-sm text-muted-foreground">
            Không tìm thấy chuyến đi nào khớp với "{query}".
          </p>
        </div>
      ) : (
        <div className="space-y-3 lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-5 lg:space-y-0">
          {filteredTrips.map((trip, index) => {
            if (desktop) {
              return <HistoryCard key={trip.id} trip={trip} query={query} index={index} onDelete={() => setTripToDelete(trip)} />;
            }
            const summary = calculateTripSummary(trip);
            const detail = { to: `/history/${trip.id}`, state: { historyQuery: query } };
            return (
              <div
                key={trip.id}
                className="flex items-center justify-between gap-3 rounded-card border-[3px] border-border bg-card p-4 shadow-card"
              >
                <Link {...detail} className="min-w-0 flex-1 rounded-tile outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="truncate text-base font-bold">{trip.name}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {trip.startDate !== null
                      ? `${formatDateDDMMYYYY(trip.startDate)} · `
                      : ''}
                    {trip.members.length} người · Đã chi {formatVnd(summary.totalSpent)}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-primary">
                    Quỹ còn: {formatVnd(summary.remaining)}
                  </div>
                </Link>

                <div className="flex shrink-0 items-center gap-1">
                  <Link
                    {...detail}
                    aria-label={`Xem chi tiết ${trip.name}`}
                    className="flex size-9 items-center justify-center rounded-full border-2 border-border bg-pastel-blue text-pastel-ink shadow-surface clay-press-surface outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight aria-hidden="true" size={20} />
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Xóa chuyến ${trip.name}`}
                    onClick={() => setTripToDelete(trip)}
                    className="size-9 text-negative hover:bg-negative-soft"
                  >
                    <Trash2 aria-hidden="true" size={18} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={tripToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setTripToDelete(null);
        }}
        title={`Xóa chuyến "${tripToDelete?.name ?? ''}"?`}
        description="Toàn bộ hóa đơn và dữ liệu của chuyến này sẽ bị xóa vĩnh viễn khỏi máy."
        confirmLabel="Xóa chuyến đi"
        destructive
        onConfirm={async () => {
          if (!tripToDelete) return;
          const deletedCoverUrl = tripToDelete.coverUrl;
          await deleteTripById(tripToDelete.id);
          if (syncEnabled && recoveryKey && deletedCoverUrl) {
            await adapter.deleteCoverFile?.(recoveryKey, deletedCoverUrl);
          }
          setTripToDelete(null);
          showToast('Đã xóa chuyến đi khỏi lịch sử.', 'success');
        }}
      />
    </div>
  );
}

const coverColors = [
  '',
  'data-[cover-mode=clay]:from-orange-200 data-[cover-mode=clay]:via-rose-100 dark:data-[cover-mode=clay]:from-orange-950 dark:data-[cover-mode=clay]:via-rose-950',
  'data-[cover-mode=clay]:from-emerald-200 data-[cover-mode=clay]:via-teal-100 dark:data-[cover-mode=clay]:from-emerald-950 dark:data-[cover-mode=clay]:via-teal-950',
  'data-[cover-mode=clay]:from-violet-200 data-[cover-mode=clay]:via-purple-100 dark:data-[cover-mode=clay]:from-violet-950 dark:data-[cover-mode=clay]:via-purple-950',
];

interface HistoryCardProps {
  trip: Trip;
  query: string;
  index: number;
  onDelete: () => void;
}

function HistoryCard({ trip, query, index, onDelete }: HistoryCardProps) {
  const summary = calculateTripSummary(trip);
  return (
    <article className="relative rounded-card border-[3px] border-border bg-card p-3 shadow-card only:col-span-2">
      <Link
        to={`/history/${trip.id}`}
        state={{ historyQuery: query }}
        aria-label={`Xem chi tiết ${trip.name}`}
        className="group block rounded-panel outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CoverBanner
          coverLocalId={trip.coverLocalId}
          coverUrl={trip.coverUrl}
          alt=""
          desktopFlightPath
          className={cn('aspect-auto rounded-panel border-2 shadow-none', coverColors[index % coverColors.length])}
        >
          <div className="flex min-h-44 [@media(min-height:840px)]:min-h-48 flex-col justify-between gap-16 p-4">
            <div className="flex items-center justify-between">
              <span className="rounded-full border-2 border-border bg-cover-scrim px-3 py-1 text-xs text-(--cover-scrim-foreground)">
                {trip.startDate !== null ? formatDateDDMMYYYY(trip.startDate) : `Đã lưu ${formatDateDDMMYYYY(trip.archivedAt ?? trip.createdAt)}`}
              </span>
              <ChevronRight aria-hidden="true" className="rounded-full border-2 border-border bg-cover-scrim p-1 text-(--cover-scrim-foreground) motion-safe:transition-transform motion-safe:group-hover:translate-x-1" size={32} />
            </div>
            <div>
              <h2 className="text-2xl font-bold wrap-anywhere">{trip.name}</h2>
              <p className="text-xs text-cover-foreground-muted">{trip.members.length} người · {trip.expenses.length} hóa đơn</p>
            </div>
          </div>
        </CoverBanner>
        <dl className="grid grid-cols-2 gap-3 pt-4 pr-14 pb-1 pl-2 text-xs text-muted-foreground wrap-anywhere">
          <div>
            <dt>Đã chi</dt>
            <dd className="text-lg text-foreground tabular-nums">{formatVnd(summary.totalSpent)}</dd>
          </div>
          <div>
            <dt>Quỹ còn</dt>
            <dd className={summary.remaining < 0 ? 'text-lg text-negative tabular-nums' : 'text-lg text-primary tabular-nums'}>{formatVnd(summary.remaining)}</dd>
          </div>
        </dl>
      </Link>
      <Button variant="ghost" size="icon" aria-label={`Xóa chuyến ${trip.name}`}
        onClick={onDelete} className="absolute right-4 bottom-4 text-negative hover:bg-negative-soft">
        <Trash2 aria-hidden="true" size={18} />
      </Button>
    </article>
  );
}
