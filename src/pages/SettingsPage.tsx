import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AppData } from '@/domain';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { MaterialIcon } from '@/components/MaterialIcon';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import { buildBackupJson, downloadTextFile, parseBackupJson } from '@/lib/backupJson';
import { cn } from '@/lib/utils';
import {
  type ThemePreference,
  selectActiveTrip,
  useTripStore,
} from '@/store/useTripStore';
import { useSync } from '@/sync/SyncContext';

const APP_VERSION = '1.0.0';

function isIosSafariNotStandalone(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    'standalone' in navigator &&
    Boolean((navigator as unknown as { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}

export function SettingsPage() {
  const theme = useTripStore((s) => s.theme);
  const setTheme = useTripStore((s) => s.setTheme);
  const appData = useTripStore((s) => s.appData);
  const activeTrip = useTripStore(selectActiveTrip);
  const replaceAppData = useTripStore((s) => s.replaceAppData);
  const { showToast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    appData: AppData;
    coverDataUrls: Record<string, string>;
  } | null>(null);

  const { enabled: supabaseEnabled, syncNow, openRecoveryDialog } = useSync();
  const sync = useTripStore((s) => s.sync);
  const showIosInstallHint = isIosSafariNotStandalone();

  const handleExportJson = async () => {
    try {
      const json = await buildBackupJson(appData);
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
      downloadTextFile(
        json,
        `TripWallet_Backup_${stamp}.json`,
        'application/json;charset=utf-8',
      );
      showToast('Đã xuất file sao lưu JSON.', 'success');
    } catch {
      showToast('Không thể xuất file sao lưu.', 'error');
    }
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setPendingRestore(parsed);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'File sao lưu không hợp lệ.',
        'error',
      );
    }
  };

  const themes: { value: ThemePreference; label: string; icon: string }[] = [
    { value: 'light', label: 'Sáng', icon: 'light_mode' },
    { value: 'dark', label: 'Tối', icon: 'dark_mode' },
    { value: 'system', label: 'Tự động', icon: 'contrast' },
  ];

  const pendingTripCount = pendingRestore
    ? Object.keys(pendingRestore.appData.trips).length
    : 0;

  return (
    <div className="mx-auto max-w-[560px] space-y-4 px-4 pt-4 pb-28">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Cài đặt</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Giao diện, sao lưu dữ liệu và thông tin ứng dụng
        </p>
      </header>

      {showIosInstallHint && (
        <div className="flex items-start gap-3 rounded-[28px] border bg-card p-4 text-xs shadow-2xs">
          <MaterialIcon name="install_mobile" size={20} className="shrink-0 text-primary" />
          <div>
            <div className="font-bold">Cài đặt trên iPhone / iPad</div>
            <p className="mt-0.5 text-muted-foreground">
              Nhấn nút Chia sẻ ở Safari rồi chọn <strong>Thêm vào màn hình chính</strong> để dùng mượt mà hơn khi ngoại tuyến.
            </p>
          </div>
        </div>
      )}

      {/* Theme */}
      <section className="rounded-[28px] border bg-card p-5 shadow-2xs">
        <h2 className="mb-3 text-sm font-bold">Giao diện (Theme)</h2>
        <div className="grid grid-cols-3 gap-2">
          {themes.map((item) => {
            const active = theme === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setTheme(item.value)}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-2xl border py-3 text-xs font-semibold transition cursor-pointer',
                  active
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                    : 'bg-background text-foreground hover:bg-accent/50',
                )}
              >
                <MaterialIcon name={item.icon} size={20} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active trip shortcuts */}
      {activeTrip && (
        <section className="rounded-[28px] border bg-card p-2 shadow-2xs">
          <Link
            to="/members"
            className="flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold hover:bg-accent/50"
          >
            <span className="flex items-center gap-3">
              <MaterialIcon name="group" size={20} className="text-primary" />
              <span>Thành viên & Quỹ ({activeTrip.name})</span>
            </span>
            <MaterialIcon name="chevron_right" size={18} className="text-muted-foreground" />
          </Link>

          <Link
            to="/edit-trip"
            className="flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold hover:bg-accent/50"
          >
            <span className="flex items-center gap-3">
              <MaterialIcon name="edit" size={20} className="text-primary" />
              <span>Sửa thông tin chuyến đi</span>
            </span>
            <MaterialIcon name="chevron_right" size={18} className="text-muted-foreground" />
          </Link>

          {supabaseEnabled && (
            <Link
              to="/share"
              className="flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold hover:bg-accent/50"
            >
              <span className="flex items-center gap-3">
                <MaterialIcon name="share" size={20} className="text-primary" />
                <span>Chia sẻ link chỉ xem</span>
              </span>
              <MaterialIcon name="chevron_right" size={18} className="text-muted-foreground" />
            </Link>
          )}
        </section>
      )}

      {/* Backup & Restore */}
      <section className="space-y-3 rounded-[28px] border bg-card p-5 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold">Sao lưu & Khôi phục</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Xuất file JSON (bao gồm ảnh bìa cục bộ) để lưu dự phòng hoặc chuyển máy.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileChosen}
          className="hidden"
          data-testid="json-import-input"
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button variant="secondary" onClick={handleExportJson}>
            <MaterialIcon name="download" size={18} />
            <span>Xuất JSON</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <MaterialIcon name="upload_file" size={18} />
            <span>Nhập JSON</span>
          </Button>
        </div>

        {supabaseEnabled && (
          <div className="space-y-2 border-t pt-3">
            {sync.recoveryKey && (
              <>
                <button
                  type="button"
                  onClick={openRecoveryDialog}
                  className="flex w-full items-center justify-between rounded-2xl bg-background px-4 py-3 text-left text-sm font-semibold hover:bg-accent/60 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <MaterialIcon name="vpn_key" size={18} className="text-primary" />
                    <span>Xem link khôi phục cá nhân</span>
                  </span>
                  <MaterialIcon name="chevron_right" size={18} className="text-muted-foreground" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await syncNow();
                    showToast(
                      ok ? 'Đã đồng bộ lên Cloud!' : 'Đồng bộ chưa thành công.',
                      ok ? 'success' : 'error',
                    );
                  }}
                  className="flex w-full items-center justify-between rounded-2xl bg-background px-4 py-3 text-left text-sm font-semibold hover:bg-accent/60 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <MaterialIcon name="sync" size={18} className="text-primary" />
                    <span>Đồng bộ đám mây ngay</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    rev {sync.revision}
                  </span>
                </button>
              </>
            )}
            <Link
              to="/restore"
              className="flex items-center justify-between rounded-2xl bg-background px-4 py-3 text-sm font-semibold hover:bg-accent/60"
            >
              <span className="flex items-center gap-2.5">
                <MaterialIcon name="cloud_download" size={18} className="text-primary" />
                <span>Khôi phục từ Cloud / Recovery Link</span>
              </span>
              <MaterialIcon name="chevron_right" size={18} className="text-muted-foreground" />
            </Link>
          </div>
        )}
      </section>

      {/* Version */}
      <section className="flex items-center justify-between rounded-[28px] border bg-card px-5 py-4 text-xs">
        <span className="font-semibold text-muted-foreground">Phiên bản ứng dụng</span>
        <span className="font-bold">Trip Wallet Web v{APP_VERSION}</span>
      </section>

      <ConfirmDialog
        open={pendingRestore !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRestore(null);
        }}
        title="Ghi đè dữ liệu bằng file sao lưu?"
        description={`File JSON chứa ${pendingTripCount} chuyến đi. Thao tác này sẽ thay thế toàn bộ dữ liệu hiện có trên trình duyệt.`}
        confirmLabel="Khôi phục ngay"
        destructive
        onConfirm={async () => {
          if (!pendingRestore) return;
          await replaceAppData(
            pendingRestore.appData,
            pendingRestore.coverDataUrls,
          );
          setPendingRestore(null);
          showToast('Đã khôi phục dữ liệu từ file JSON.', 'success');
        }}
      />
    </div>
  );
}
