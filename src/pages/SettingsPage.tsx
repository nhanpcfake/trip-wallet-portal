import {
  CheckCircle2,
  ChevronRight,
  CloudDownload,
  Contrast,
  KeyRound,
  Moon,
  Pencil,
  Share2,
  Smartphone,
  Snowflake,
  Sun,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDateTimeDDMMYYYY } from '@/domain';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { CoverBanner } from '@/components/CoverBanner';
import { useDesktop } from '@/lib/useDesktop';
import { Switch } from '@/components/ui/switch';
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

function ThemePreview({ value }: { value: ThemePreference }) {
  const dark = value === 'dark';
  const auto = value === 'system';
  return (
    <span aria-hidden="true" className={cn(
      'grid h-20 w-full grid-cols-[1.35fr_1fr] grid-rows-2 gap-1.5 rounded-xl border-2 border-[#2d3748] p-2',
      dark ? 'bg-[#11161e]' : auto ? 'bg-linear-to-r from-[#fff9f5] from-50% to-[#11161e] to-50%' : 'bg-[#fff9f5]',
    )}>
      <span className={cn('rounded-md', dark ? 'bg-[#324a64]' : 'bg-[#add8e6]')} />
      <span className={cn('rounded-md', dark || auto ? 'bg-[#6ee7b7]' : 'bg-[#98ff98]')} />
      <span className={cn('flex flex-col justify-center gap-1 rounded-md px-1.5', dark ? 'bg-[#232c3b]' : 'bg-[#fff5ed]')}>
        <span className={cn('h-1 w-2/3 rounded-full', dark ? 'bg-slate-300' : 'bg-slate-600')} />
        <span className="h-1 rounded-full bg-slate-400" />
      </span>
      <span className={cn('rounded-md', dark || auto ? 'bg-[#d4cbfa]' : 'bg-[#fdbcb4]')} />
    </span>
  );
}

export function SettingsPage() {
  const desktop = useDesktop();
  const theme = useTripStore((s) => s.theme);
  const setTheme = useTripStore((s) => s.setTheme);
  const snowEnabled = useTripStore((s) => s.snowEnabled);
  const setSnowEnabled = useTripStore((s) => s.setSnowEnabled);
  const activeTrip = useTripStore(selectActiveTrip);
  const {
    enabled: supabaseEnabled, adapter, recoveryDialogSource, setRecoveryDialogSource,
  } = useSync();
  const sync = useTripStore((s) => s.sync);
  const [legacyServer, setLegacyServer] = useState(false);
  const phoneHint = legacyServer ? null : sync.phoneOnlyHint;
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
        if (hint !== undefined && current.phoneOnlyHint !== hint) {
          updateSyncMeta({ phoneOnlyHint: hint });
        }
      },
      () => { if (active) setHintError(true); },
    );
    return () => { active = false; };
  }, [adapter, supabaseEnabled, sync.recoveryKey, recoveryDialogSource, retry]);

  const showIosInstallHint = isIosSafariNotStandalone();

  const themes: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
    { value: 'light', label: 'Sáng', Icon: Sun },
    { value: 'dark', label: 'Tối', Icon: Moon },
    { value: 'system', label: 'Tự động', Icon: Contrast },
  ];

  return (
    <div className={cn(
      'mx-auto max-w-app space-y-4 px-4 pt-4 pb-nav-clearance lg:pt-8',
      (activeTrip || supabaseEnabled) && 'lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0 lg:px-8',
    )}>
      <header className="lg:col-span-2">
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Cài đặt</h1>
        <p className="mt-0.5 text-xs text-muted-foreground lg:text-sm">
          Giao diện, sao lưu dữ liệu và thông tin ứng dụng
        </p>
      </header>

      {showIosInstallHint && (
        <div className="flex items-start gap-3 rounded-card border-[3px] border-border bg-card p-4 text-xs shadow-card lg:col-span-2">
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
        <h2 className="mb-3 text-sm font-bold lg:mb-4 lg:text-base">{desktop ? 'Giao diện' : 'Giao diện (Theme)'}</h2>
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
                  'flex flex-col items-center gap-1 rounded-tile border-2 border-border py-3 text-xs font-bold shadow-surface clay-press-surface outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer lg:gap-2 lg:p-2.5',
                  active
                    ? 'bg-pastel-mint text-pastel-ink translate-x-[1.5px] translate-y-[1.5px] shadow-surface-hover'
                    : 'bg-surface-subtle text-foreground hover:bg-pastel-blue/30',
                )}
              >
                {desktop && <ThemePreview value={item.value} />}
                <span className="contents lg:flex lg:items-center lg:gap-2">
                  <ThemeIcon aria-hidden="true" size={20} />
                  <span>{item.label}</span>
                </span>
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
              <span className="block text-[11px] text-muted-foreground lg:text-xs">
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
        <section className="rounded-card border-[3px] border-border bg-card p-2 shadow-card lg:p-3">
          {desktop && (
            <CoverBanner
              coverLocalId={activeTrip.coverLocalId}
              coverUrl={activeTrip.coverUrl}
              alt=""
              className="mb-2 aspect-auto rounded-tile border-2 shadow-none"
            >
              <div className="flex min-h-24 flex-col justify-center gap-1 px-4 py-3 wrap-anywhere">
                <p className="text-xs text-cover-foreground-muted">Chuyến đi hiện tại</p>
                <h2 className="text-xl font-bold">{activeTrip.name}</h2>
              </div>
            </CoverBanner>
          )}
          <Link
            to="/members"
            className="flex items-center justify-between rounded-tile px-4 py-3 text-sm font-bold outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-xl border-2 border-border bg-pastel-peach text-pastel-ink">
                <Users aria-hidden="true" size={16} />
              </span>
              <span className="wrap-anywhere">Thành viên & Quỹ ({desktop ? `${activeTrip.members.length} người` : activeTrip.name})</span>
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

      {supabaseEnabled && (
        <section className="space-y-3 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
          <div>
            <h2 className="text-sm font-bold lg:text-base">Khôi phục bằng số điện thoại</h2>
            {sync.recoveryKey && (
              <p role="status" className={cn(
                'mt-1 text-xs font-medium text-muted-foreground',
                sync.status === 'synced' && !sync.dirty && 'text-positive',
                (sync.status === 'error' || sync.status === 'conflict') && 'text-negative',
              )}>
                {syncLabel(sync)}
              </p>
            )}
          </div>

          <div className="space-y-2">
            {sync.recoveryKey && (
              <Button
                variant="outline"
                className="h-auto min-h-11 w-full justify-start px-3 py-2 text-left whitespace-normal"
                disabled={legacyServer || (phoneHint === undefined && !hintError)}
                onClick={() => {
                  if (hintError && !phoneHint) setRetry((n) => n + 1);
                  else setRecoveryDialogSource('settings');
                }}
              >
                <KeyRound aria-hidden="true" size={18} className="text-primary" />
                {phoneHint ? (
                  <span className="grid gap-1">
                    <span>{phoneHint} · Đổi số</span>
                    <span className="flex items-center gap-1 text-xs text-positive">
                      <CheckCircle2 aria-hidden="true" size={14} />
                      {hintError ? 'Đã thiết lập trên máy này' : 'Đã thiết lập'}
                    </span>
                  </span>
                ) : hintError ? 'Chưa kiểm tra được SĐT · Thử lại'
                  : legacyServer ? 'Cần cập nhật dịch vụ khôi phục'
                  : phoneHint === undefined ? 'Đang kiểm tra SĐT…' : 'Lưu số điện thoại'}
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
        </section>
      )}

      {/* Version */}
      <section className={cn(
        'flex items-center justify-between rounded-card border-[3px] border-border bg-card px-5 py-4 text-xs shadow-card',
        (!activeTrip || !supabaseEnabled) && 'lg:col-span-2',
      )}>
        <span className="font-semibold text-muted-foreground">Phiên bản ứng dụng</span>
        <span className="font-bold">Trip Wallet Web v{APP_VERSION}</span>
      </section>

    </div>
  );
}
