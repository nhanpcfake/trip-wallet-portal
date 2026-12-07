import {
  ChevronRight,
  CloudDownload,
  Contrast,
  Download,
  KeyRound,
  Moon,
  Pencil,
  RefreshCw,
  Share2,
  Smartphone,
  Snowflake,
  Sun,
  Upload,
  Users,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AppData } from '@/domain';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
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
  const snowEnabled = useTripStore((s) => s.snowEnabled);
  const setSnowEnabled = useTripStore((s) => s.setSnowEnabled);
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

  const themes: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
    { value: 'light', label: 'Sáng', Icon: Sun },
    { value: 'dark', label: 'Tối', Icon: Moon },
    { value: 'system', label: 'Tự động', Icon: Contrast },
  ];

  const pendingTripCount = pendingRestore
    ? Object.keys(pendingRestore.appData.trips).length
    : 0;

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-nav-clearance">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Cài đặt</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Giao diện, sao lưu dữ liệu và thông tin ứng dụng
        </p>
      </header>

      {showIosInstallHint && (
        <div className="flex items-start gap-3 rounded-card border-[3px] border-border bg-card p-4 text-xs shadow-card">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border-2 border-border bg-pastel-blue text-pastel-ink">
            <Smartphone aria-hidden="true" size={18} />
          </span>
          <div>
            <div className="font-bold">Cài đặt trên iPhone / iPad</div>
            <p className="mt-0.5 text-muted-foreground">
              Nhấn nút Chia sẻ ở Safari rồi chọn <strong>Thêm vào màn hình chính</strong> để dùng mượt mà hơn khi ngoại tuyến.
            </p>
          </div>
        </div>
      )}

      {/* Theme */}
      <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <h2 className="mb-3 text-sm font-bold">Giao diện (Theme)</h2>
        <div className="grid grid-cols-3 gap-2.5">
          {themes.map((item) => {
            const active = theme === item.value;
            const ThemeIcon = item.Icon;
            return (
              <ButtonPrimitive
                key={item.value}
                type="button"
                hoverScale={1}
                tapScale={1}
                aria-pressed={active}
                onClick={() => setTheme(item.value)}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-tile border-2 border-border py-3 text-xs font-bold shadow-surface clay-press-surface outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                  active
                    ? 'bg-pastel-mint text-pastel-ink translate-x-[1.5px] translate-y-[1.5px] shadow-surface-hover'
                    : 'bg-surface-subtle text-foreground hover:bg-pastel-blue/30',
                )}
              >
                <ThemeIcon aria-hidden="true" size={20} />
                <span>{item.label}</span>
              </ButtonPrimitive>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-tile border-2 border-border bg-surface-subtle px-3.5 py-2.5 shadow-surface">
          <label
            htmlFor="snow-toggle"
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border-2 border-border bg-pastel-blue text-pastel-ink">
              <Snowflake aria-hidden="true" size={16} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-tight">
                Hiệu ứng tuyết rơi
              </span>
              <span className="block text-[11px] text-muted-foreground">
                Tuyết rơi nhẹ phía sau giao diện
              </span>
            </span>
          </label>
          <Switch
            id="snow-toggle"
            checked={snowEnabled}
            onCheckedChange={setSnowEnabled}
            aria-label="Hiệu ứng tuyết rơi"
          />
        </div>
      </section>

      {/* Active trip shortcuts */}
      {activeTrip && (
        <section className="rounded-card border-[3px] border-border bg-card p-2 shadow-card">
          <Link
            to="/members"
            className="flex items-center justify-between rounded-tile px-4 py-3 text-sm font-bold outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-xl border-2 border-border bg-pastel-peach text-pastel-ink">
                <Users aria-hidden="true" size={16} />
              </span>
              <span>Thành viên & Quỹ ({activeTrip.name})</span>
            </span>
            <ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" />
          </Link>

          <Link
            to="/edit-trip"
            className="flex items-center justify-between rounded-tile px-4 py-3 text-sm font-bold outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-xl border-2 border-border bg-pastel-blue text-pastel-ink">
                <Pencil aria-hidden="true" size={16} />
              </span>
              <span>Sửa thông tin chuyến đi</span>
            </span>
            <ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" />
          </Link>

          {supabaseEnabled && (
            <Link
              to="/share"
              className="flex items-center justify-between rounded-tile px-4 py-3 text-sm font-bold outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-xl border-2 border-border bg-pastel-lilac text-pastel-ink">
                  <Share2 aria-hidden="true" size={16} />
                </span>
                <span>Chia sẻ link chỉ xem</span>
              </span>
              <ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" />
            </Link>
          )}
        </section>
      )}

      {/* Backup & Restore */}
      <section className="space-y-3 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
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
            <Download aria-hidden="true" size={18} />
            <span>Xuất JSON</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload aria-hidden="true" size={18} />
            <span>Nhập JSON</span>
          </Button>
        </div>

        {supabaseEnabled && (
          <div className="space-y-2 border-t border-border-subtle pt-3">
            {sync.recoveryKey && (
              <>
                <ButtonPrimitive
                  type="button"
                  hoverScale={1}
                  tapScale={1}
                  onClick={openRecoveryDialog}
                  className="flex w-full items-center justify-between rounded-tile border-2 border-border bg-surface-subtle px-4 py-3 text-left text-sm font-bold shadow-surface clay-press-surface outline-none hover:bg-pastel-lilac/35 focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <KeyRound aria-hidden="true" size={18} className="text-primary" />
                    <span>Xem link khôi phục cá nhân</span>
                  </span>
                  <ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" />
                </ButtonPrimitive>
                <ButtonPrimitive
                  type="button"
                  hoverScale={1}
                  tapScale={1}
                  onClick={async () => {
                    const ok = await syncNow();
                    showToast(
                      ok ? 'Đã đồng bộ lên Cloud!' : 'Đồng bộ chưa thành công.',
                      ok ? 'success' : 'error',
                    );
                  }}
                  className="flex w-full items-center justify-between rounded-tile border-2 border-border bg-surface-subtle px-4 py-3 text-left text-sm font-bold shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/35 focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <RefreshCw aria-hidden="true" size={18} className="text-primary" />
                    <span>Đồng bộ đám mây ngay</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    rev {sync.revision}
                  </span>
                </ButtonPrimitive>
              </>
            )}
            <Link
              to="/restore"
              className="flex items-center justify-between rounded-tile border-2 border-border bg-surface-subtle px-4 py-3 text-sm font-bold shadow-surface clay-press-surface outline-none hover:bg-pastel-mint/35 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-2.5">
                <CloudDownload aria-hidden="true" size={18} className="text-primary" />
                <span>Khôi phục từ Cloud / Recovery Link</span>
              </span>
              <ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" />
            </Link>
          </div>
        )}
      </section>

      {/* Version */}
      <section className="flex items-center justify-between rounded-card border-[3px] border-border bg-card px-5 py-4 text-xs shadow-card">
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
