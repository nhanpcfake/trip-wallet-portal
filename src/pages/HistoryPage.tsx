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
import { MaterialIcon } from '@/components/MaterialIcon';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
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
    <div className="mx-auto max-w-[560px] space-y-4 px-4 pt-4 pb-28">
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
              <MaterialIcon name="add" size={18} />
              <span>Chuyến mới</span>
            </Link>
          </Button>
        )}
      </header>

      {/* Search bar */}
      <div className="relative">
        <MaterialIcon
          name="search"
          size={18}
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo tên chuyến hoặc thành viên (không dấu)..."
          aria-label="Tìm kiếm lịch sử chuyến đi"
          className="h-11 w-full rounded-full border bg-card pr-4 pl-11 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {archivedTrips.length === 0 ? (
        <div className="rounded-[28px] border bg-card px-6 py-10 text-center shadow-2xs">
          <MaterialIcon name="inventory_2" size={36} className="text-muted-foreground" />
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
        <div className="rounded-[28px] border bg-card px-6 py-8 text-center shadow-2xs">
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
                className="flex items-center justify-between gap-3 rounded-[28px] border bg-card p-4 shadow-2xs"
              >
                <Link to={`/history/${trip.id}`} className="min-w-0 flex-1">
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
                    className="flex size-9 items-center justify-center rounded-full bg-secondary text-secondary-foreground hover:bg-accent"
                  >
                    <MaterialIcon name="chevron_right" size={20} />
                  </Link>
                  <button
                    type="button"
                    aria-label={`Xóa chuyến ${trip.name}`}
                    onClick={() => setTripToDelete(trip)}
                    className="flex size-9 items-center justify-center rounded-full text-destructive hover:bg-negative-soft cursor-pointer"
                  >
                    <MaterialIcon name="delete" size={18} />
                  </button>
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
