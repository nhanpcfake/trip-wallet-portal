import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  Contrast,
  Download,
  KeyRound,
  KeySquare,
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
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { type AppData, formatDateTimeDDMMYYYY } from '@/domain';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { buildBackupJson, downloadTextFile, parseBackupJson } from '@/lib/backupJson';
import { cn } from '@/lib/utils';
import {
  type ThemePreference,
  type SyncMeta,
  selectActiveTrip,
  useTripStore,
} from '@/store/useTripStore';
import { COVER_SYNC_ERROR } from '@/sync/SyncAdapter';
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

function syncLabel(sync: SyncMeta) {
  if (sync.status === 'conflict') return 'Cần chọn bản dữ liệu để đồng bộ';
  if (sync.status === 'error') return sync.lastError === COVER_SYNC_ERROR ? COVER_SYNC_ERROR : 'Đồng bộ chưa thành công';
  if (sync.status === 'syncing') return 'Đang đồng bộ…';
  if (sync.dirty) return 'Đang chờ đồng bộ';
  if (!sync.lastSyncedAt) return 'Chưa đồng bộ';
  return `Đã đồng bộ · ${formatDateTimeDDMMYYYY(sync.lastSyncedAt)}`;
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

  const {
    enabled: supabaseEnabled, adapter, syncNow, recoveryDialogSource, setRecoveryDialogSource,
  } = useSync();
  const sync = useTripStore((s) => s.sync);
  const phoneHint = sync.recoveryPhoneHint;
  const [legacyServer, setLegacyServer] = useState(false);
  const [hintError, setHintError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const key = sync.recoveryKey;
    if (!supabaseEnabled || !key || recoveryDialogSource) return;
    let active = true;
    setHintError(false);
    adapter.recoveryPhoneHint(key).then(
      (hint) => {
        const { sync: current, updateSyncMeta } = useTripStore.getState();
        if (!active || current.recoveryKey !== key) return;
        setLegacyServer(hint === undefined);
        if (hint === '•••• *** •••' && current.recoveryPhoneHint) return;
        if (hint !== undefined && current.recoveryPhoneHint !== hint) {
          updateSyncMeta({ recoveryPhoneHint: hint });
        }
      },
      () => { if (active) setHintError(true); },
    );
    return () => { active = false; };
  }, [adapter, supabaseEnabled, sync.recoveryKey, recoveryDialogSource, retry]);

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

      <section className="space-y-3 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <div>
          <h2 className="text-sm font-bold">Sao lưu & Khôi phục</h2>
          {supabaseEnabled && sync.recoveryKey && (
            <p role="status" className={cn(
              'mt-1 text-xs font-medium text-muted-foreground',
              sync.status === 'synced' && !sync.dirty && 'text-positive',
              (sync.status === 'error' || sync.status === 'conflict') && 'text-negative',
            )}>
              {syncLabel(sync)}
            </p>
          )}
        </div>

        {supabaseEnabled && (
          <div className="space-y-2">
            {sync.recoveryKey && (
              <Button
                variant="outline"
                className="h-auto min-h-11 w-full justify-start px-3 py-2 text-left whitespace-normal"
                disabled={phoneHint === undefined && !hintError && !legacyServer}
                onClick={() => {
                  if (hintError && !phoneHint) setRetry((n) => n + 1);
                  else setRecoveryDialogSource(phoneHint ? 'phone-status' : 'settings');
                }}
              >
                <KeyRound aria-hidden="true" size={18} className="text-primary" />
                {phoneHint ? (
                  <span className="grid gap-1">
                    <span>SĐT và PIN{phoneHint === '•••• *** •••' ? '' : ` · ${phoneHint}`}</span>
                    <span className="flex items-center gap-1 text-xs text-positive">
                      <CheckCircle2 aria-hidden="true" size={14} />
                      {hintError ? 'Đã thiết lập trên máy này' : 'Đã thiết lập'}
                    </span>
                  </span>
                ) : hintError ? 'Chưa kiểm tra được SĐT · Thử lại'
                  : legacyServer ? 'Quản lý SĐT và PIN'
                  : phoneHint === undefined ? 'Đang kiểm tra SĐT…' : 'Thiết lập SĐT và PIN'}
                <ChevronRight aria-hidden="true" size={18} className="ml-auto" />
              </Button>
            )}
            <Button asChild variant="outline" className="w-full justify-start px-3">
              <Link to="/restore">
                <CloudDownload aria-hidden="true" size={18} className="text-primary" />
                Khôi phục dữ liệu
                <ChevronRight aria-hidden="true" size={18} className="ml-auto" />
              </Link>
            </Button>
          </div>
        )}

        <details className="group border-t border-border-subtle" open={!supabaseEnabled || undefined}>
          <summary className="flex min-h-11 cursor-pointer items-center justify-between text-sm font-semibold">
            {supabaseEnabled ? 'Tùy chọn nâng cao' : 'Sao lưu bằng tệp'}
            <ChevronDown aria-hidden="true" size={16} className="group-open:rotate-180" />
          </summary>
          <div className="space-y-3">
            {supabaseEnabled && sync.recoveryKey && (
              <>
                <Button variant="secondary" className="w-full" disabled={sync.status === 'syncing'}
                  onClick={async () => {
                    const ok = await syncNow();
                    showToast(ok ? 'Đã đồng bộ!' : 'Đồng bộ chưa thành công.', ok ? 'success' : 'error');
                  }}>
                  <RefreshCw aria-hidden="true" size={16} />
                  Đồng bộ ngay
                </Button>
                <Button variant="outline" className="w-full" onClick={() => setRecoveryDialogSource('token')}>
                  <KeySquare aria-hidden="true" size={16} />
                  Mã khôi phục
                </Button>
              </>
            )}
            <p className="text-xs text-muted-foreground">Tệp JSON bao gồm cả ảnh bìa trên máy.</p>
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
          </div>
        </details>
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
