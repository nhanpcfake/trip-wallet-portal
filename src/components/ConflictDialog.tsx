import { AlertTriangle } from 'lucide-react';
import { formatDateTimeDDMMYYYY } from '@/domain';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSync } from '@/sync/SyncContext';
import { useTripStore } from '@/store/useTripStore';

export function ConflictDialog() {
  const sync = useTripStore((s) => s.sync);
  const appData = useTripStore((s) => s.appData);
  const { resolveKeepLocal, resolveKeepCloud } = useSync();
  const { showToast } = useToast();

  const isOpen = sync.status === 'conflict' && sync.conflict !== null;
  if (!isOpen || !sync.conflict) return null;

  const localTripCount = Object.keys(appData.trips).length;
  const localActiveName =
    (appData.activeTripId && appData.trips[appData.activeTripId]?.name) || 'Không có';

  const cloudData = sync.conflict.cloudData;
  const cloudTripCount = Object.keys(cloudData.trips).length;
  const cloudActiveName =
    (cloudData.activeTripId && cloudData.trips[cloudData.activeTripId]?.name) || 'Không có';

  return (
    <Dialog open={isOpen}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            <AlertTriangle aria-hidden="true" size={22} className="text-warning" />
            <span>Xung đột đồng bộ dữ liệu</span>
          </DialogTitle>
          <DialogDescription>
            Dữ liệu trên máy chủ (revision {sync.conflict.cloudRevision}) đã được cập nhật từ một thiết bị hoặc phiên khác. Hệ thống không tự ghi đè; hãy chọn bản muốn giữ.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 text-xs">
          <div className="rounded-tile border-2 border-border bg-surface-subtle p-3.5 shadow-surface">
            <div className="font-bold text-foreground">Bản trên máy này</div>
            <div className="mt-1 text-muted-foreground">
              {localTripCount} chuyến đi · Đang chạy: <strong>{localActiveName}</strong>
            </div>
          </div>

          <div className="rounded-tile border-2 border-border bg-pastel-blue/35 p-3.5 shadow-surface">
            <div className="font-bold text-primary">
              Bản trên Cloud (rev {sync.conflict.cloudRevision})
            </div>
            <div className="mt-1 text-muted-foreground">
              {cloudTripCount} chuyến đi · Đang chạy: <strong>{cloudActiveName}</strong>
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              Cập nhật lúc {formatDateTimeDDMMYYYY(Date.parse(sync.conflict.cloudUpdatedAt))}
            </div>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            variant="secondary"
            onClick={() => {
              resolveKeepCloud();
              showToast('Đã áp dụng bản dữ liệu từ Cloud.', 'success');
            }}
          >
            Giữ bản trên Cloud
          </Button>
          <Button
            onClick={async () => {
              await resolveKeepLocal();
              showToast('Đã giữ bản trên máy và cập nhật lên Cloud.', 'success');
            }}
          >
            Giữ bản trên máy
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
