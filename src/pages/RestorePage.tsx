import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatDateTimeDDMMYYYY } from '@/domain';
import { PhoneRecoveryForm } from '@/components/PhoneRecoveryForm';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import { clearAllShareTokens } from '@/storage/idb';
import { useTripStore } from '@/store/useTripStore';
import type { PullVaultResult } from '@/sync/SyncAdapter';
import { useSync } from '@/sync/SyncContext';

export function RestorePage() {
  const navigate = useNavigate();
  const { enabled, adapter } = useSync();
  const localTrips = useTripStore((s) => s.appData.trips);
  const replaceAppData = useTripStore((s) => s.replaceAppData);
  const { showToast } = useToast();

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [activePhoneHint, setActivePhoneHint] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PullVaultResult | null>(null);

  const loadFromKey = async (key: string, phoneHint: string) => {
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      const result = await adapter.pullVault(key);
      if (!mounted.current) return;
      if (!result) {
        setError('Không tìm thấy ví cho số điện thoại này.');
        return;
      }
      if (!Object.keys(useTripStore.getState().appData.trips).length) {
        await applyRestoredVault(key, result, phoneHint);
        return;
      }
      setActivePhoneHint(phoneHint);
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

  const applyRestoredVault = async (key: string, result: PullVaultResult, phoneHint?: string) => {
    await clearAllShareTokens();
    if (!mounted.current) return;
    await replaceAppData(result.data, { key, revision: result.revision, phoneHint });
    showToast('Đã khôi phục toàn bộ dữ liệu thành công!', 'success');
    navigate(result.data.activeTripId ? '/' : '/history', { replace: true });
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
        </div>
      </header>

      {!enabled ? (
        <div className="rounded-card border-[3px] border-border bg-card p-5 text-sm text-muted-foreground shadow-card">
          Chưa bật đồng bộ nên không thể khôi phục ví trên thiết bị này.
        </div>
      ) : (
        <>
          {!preview && (
            <section className="space-y-4 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
              <PhoneRecoveryForm
                mode="restore"
                busy={loading}
                onStart={() => setError(null)}
                onFound={loadFromKey}
              />
            </section>
          )}
          {error && (
            <div
              role="alert"
              className="rounded-tile border-2 border-border bg-negative-soft px-4 py-3 text-sm font-bold text-negative shadow-surface"
            >
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-4 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
              <div className="flex items-center gap-2 text-positive">
                <CheckCircle2 aria-hidden="true" size={20} />
                <span className="text-sm font-bold">Đã tìm thấy ví</span>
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
                  Cập nhật lần cuối{' '}
                  {formatDateTimeDDMMYYYY(Date.parse(preview.updatedAt))}
                </div>
              </div>

              {hasLocalData && (
                <p className="text-sm font-semibold text-negative">
                  Khôi phục sẽ thay thế toàn bộ dữ liệu chuyến đi trên máy này. Hãy chắc chắn bạn đã lưu số cho ví hiện tại nếu muốn mở lại.
                </p>
              )}
              <Button
                className="w-full"
                variant={hasLocalData ? 'destructive' : 'default'}
                disabled={!activeKey || loading}
                onClick={async () => {
                  if (!activeKey) return;
                  setLoading(true);
                  try {
                    await applyRestoredVault(activeKey, preview, activePhoneHint);
                  } catch {
                    setError('Chưa thể khôi phục dữ liệu. Vui lòng thử lại.');
                  } finally {
                    setLoading(false);
                  }
                }}
              >
                {hasLocalData ? 'Xác nhận ghi đè' : 'Khôi phục ngay'}
              </Button>
              <Button variant="outline" disabled={loading} className="w-full" onClick={() => {
                setPreview(null);
                setActiveKey(null);
              }}>
                Quay lại
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
