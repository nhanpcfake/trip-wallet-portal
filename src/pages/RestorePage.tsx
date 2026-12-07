import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { formatDateTimeDDMMYYYY } from '@/domain';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { clearAllShareTokens } from '@/storage/idb';
import { useTripStore } from '@/store/useTripStore';
import type { PullVaultResult } from '@/sync/SyncAdapter';
import { useSync } from '@/sync/SyncContext';
import { extractFragmentToken, parseRestoreInput } from '@/sync/keys';

export function RestorePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { enabled, adapter } = useSync();
  const localTrips = useTripStore((s) => s.appData.trips);
  const replaceAppData = useTripStore((s) => s.replaceAppData);
  const setRecoveryKey = useTripStore((s) => s.setRecoveryKey);
  const updateSyncMeta = useTripStore((s) => s.updateSyncMeta);
  const markRecoveryPromptDismissed = useTripStore(
    (s) => s.markRecoveryPromptDismissed,
  );
  const { showToast } = useToast();

  const [inputValue, setInputValue] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PullVaultResult | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const loadFromKey = async (key: string) => {
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      const result = await adapter.pullVault(key);
      if (!result) {
        setError('Không tìm thấy dữ liệu sao lưu tương ứng với khóa này.');
        return;
      }
      setActiveKey(key);
      setPreview(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải dữ liệu từ máy chủ.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!enabled) return;
    const hash = location.hash || window.location.hash;
    const token = extractFragmentToken(hash, 'k');
    if (token) {
      setInputValue(token);
      const valid = parseRestoreInput(token);
      if (!valid) {
        setError('Khóa khôi phục trong liên kết không hợp lệ (cần tối thiểu 43 ký tự).');
        return;
      }
      void loadFromKey(valid);
    }
  }, [enabled, location.hash]);

  const handleSubmitKey = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseRestoreInput(inputValue);
    if (!parsed) {
      setError('Link hoặc khóa khôi phục không hợp lệ (tối thiểu 43 ký tự base64url).');
      return;
    }
    void loadFromKey(parsed);
  };

  const applyRestoredVault = async () => {
    if (!preview || !activeKey) return;
    await clearAllShareTokens();
    await replaceAppData(preview.data);
    setRecoveryKey(activeKey);
    markRecoveryPromptDismissed();
    updateSyncMeta({
      revision: preview.revision,
      dirty: false,
      lastSyncedAt: Date.now(),
      status: 'synced',
      lastError: null,
      conflict: null,
    });
    showToast('Đã khôi phục toàn bộ dữ liệu thành công!', 'success');
    navigate(preview.data.activeTripId ? '/' : '/history', { replace: true });
  };

  const hasLocalData = Object.keys(localTrips).length > 0;
  const previewTripCount = preview ? Object.keys(preview.data.trips).length : 0;
  const previewActiveTripName =
    preview?.data.activeTripId
      ? preview.data.trips[preview.data.activeTripId]?.name
      : null;

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 py-6">
      <header className="flex items-center gap-2">
        <Link
          to={hasLocalData ? '/settings' : '/setup'}
          aria-label="Quay lại"
          className="flex size-10 items-center justify-center rounded-full border-2 border-border bg-card shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/40 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft aria-hidden="true" size={20} />
        </Link>
        <div>
          <h1 className="text-xl font-bold">Khôi phục dữ liệu</h1>
          <p className="text-xs text-muted-foreground">
            Khôi phục quỹ chuyến đi từ liên kết hoặc khóa sao lưu
          </p>
        </div>
      </header>

      {!enabled ? (
        <div className="rounded-card border-[3px] border-border bg-card p-5 text-sm text-muted-foreground shadow-card">
          Chức năng đồng bộ & khôi phục đám mây đang ẩn vì chưa cấu hình Supabase. Bạn vẫn có thể khôi phục bằng file JSON trong <Link to="/settings" className="font-bold text-primary underline">Cài đặt</Link>.
        </div>
      ) : (
        <>
          <form
            onSubmit={handleSubmitKey}
            className="space-y-3 rounded-card border-[3px] border-border bg-card p-5 shadow-card"
          >
            <label htmlFor="restore-key-input" className="block text-sm font-semibold">
              Dán link khôi phục (`/restore#k=...`) hoặc mã khóa
            </label>
            <Input
              id="restore-key-input"
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="https://.../restore#k=..."
              className="font-mono text-xs"
            />
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Đang kiểm tra...' : 'Kiểm tra bản sao lưu'}
            </Button>
          </form>

          {error && (
            <div
              role="alert"
              className="rounded-tile border-2 border-border bg-negative-soft px-4 py-3 text-sm font-bold text-negative shadow-surface"
            >
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-3 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
              <div className="flex items-center gap-2 text-positive">
                <CheckCircle2 aria-hidden="true" size={20} />
                <span className="text-sm font-bold">Đã tìm thấy dữ liệu trên Cloud</span>
              </div>

              <div className="space-y-1 rounded-tile border-2 border-border bg-surface-subtle p-3.5 text-xs shadow-surface">
                <div>
                  Số chuyến đi: <strong>{previewTripCount}</strong>
                </div>
                {previewActiveTripName && (
                  <div>
                    Chuyến đang chạy: <strong>{previewActiveTripName}</strong>
                  </div>
                )}
                <div className="text-muted-foreground">
                  Phiên bản cloud: rev {preview.revision} ·{' '}
                  {formatDateTimeDDMMYYYY(Date.parse(preview.updatedAt))}
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Lưu ý: Sau khi khôi phục sang trình duyệt mới, các link chia sẻ cũ không hiển thị token gốc; bạn có thể thu hồi và tạo link mới ở mục Chia sẻ.
              </p>

              <Button
                size="lg"
                className="w-full"
                onClick={() => {
                  if (hasLocalData) {
                    setConfirmOverwrite(true);
                  } else {
                    void applyRestoredVault();
                  }
                }}
              >
                Khôi phục ngay
              </Button>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmOverwrite}
        onOpenChange={setConfirmOverwrite}
        title="Ghi đè dữ liệu trên máy này?"
        description="Thiết bị này đang có dữ liệu chuyến đi. Khôi phục từ Cloud sẽ thay thế toàn bộ dữ liệu hiện tại."
        confirmLabel="Xác nhận khôi phục"
        destructive
        onConfirm={applyRestoredVault}
      />
    </div>
  );
}
