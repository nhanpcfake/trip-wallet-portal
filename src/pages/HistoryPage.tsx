import { Archive, ChevronRight, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  type Trip,
  calculateTripSummary,
  formatDateDDMMYYYY,
  formatVnd,
  normalizeVietnameseSearch,
} from '@/domain';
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

  const [query, setQuery] = useState('');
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
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-nav-clearance">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Lịch sử chuyến đi</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {archivedTrips.length} chuyến đã kết thúc & lưu trữ
          </p>
        </div>

        {!activeTrip && (
          <Button size="sm" asChild>
            <Link to="/setup">
              <Plus aria-hidden="true" size={18} />
              <span>Chuyến mới</span>
            </Link>
          </Button>
        )}
      </header>

      {/* Search bar */}
      <div className="relative">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo tên chuyến hoặc thành viên (không dấu)..."
          aria-label="Tìm kiếm lịch sử chuyến đi"
          className="peer bg-card pr-4 pl-11"
        />
        <span className="pointer-events-none absolute inset-y-0 left-4 z-10 flex items-center text-muted-foreground transition-[translate] duration-150 ease-out peer-enabled:peer-focus:translate-x-[3px] peer-enabled:peer-focus:translate-y-[3px]">
          <Search aria-hidden="true" size={18} />
        </span>
      </div>

      {archivedTrips.length === 0 ? (
        <div className="rounded-card border-[3px] border-border bg-card px-6 py-10 text-center shadow-card">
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
        <div className="rounded-card border-[3px] border-border bg-card px-6 py-8 text-center shadow-card">
          <p className="text-sm text-muted-foreground">
            Không tìm thấy chuyến đi nào khớp với "{query}".
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTrips.map((trip) => {
            const summary = calculateTripSummary(trip);
            return (
              <div
                key={trip.id}
                className="flex items-center justify-between gap-3 rounded-card border-[3px] border-border bg-card p-4 shadow-card"
              >
                <Link to={`/history/${trip.id}`} className="min-w-0 flex-1 rounded-tile outline-none focus-visible:ring-2 focus-visible:ring-ring">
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
                    to={`/history/${trip.id}`}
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
