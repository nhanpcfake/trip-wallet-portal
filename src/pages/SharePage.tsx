import { ArrowLeft, Ban, Copy, Link2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDateTimeDDMMYYYY } from '@/domain';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  type StoredShareToken,
  deleteShareToken,
  getShareToken,
  saveShareToken,
} from '@/storage/idb';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import type { ShareLinkMeta, ShareTtl } from '@/sync/SyncAdapter';
import { useSync } from '@/sync/SyncContext';
import { buildShareLink, generateRandomSecretBase64Url } from '@/sync/keys';
import { cn } from '@/lib/utils';

const TTL_OPTIONS: { value: ShareTtl; label: string }[] = [
  { value: '24h', label: '24 giờ' },
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
];

export function SharePage() {
  const activeTrip = useTripStore(selectActiveTrip);
  const trips = useTripStore((s) => s.appData.trips);
  const recoveryKey = useTripStore((s) => s.sync.recoveryKey);
  const { enabled, adapter, syncNow } = useSync();
  const { showToast } = useToast();

  const allTrips = useMemo(
    () =>
      Object.values(trips).sort((a, b) => b.createdAt - a.createdAt),
    [trips],
  );

  const [selectedTripId, setSelectedTripId] = useState<string>(
    activeTrip?.id ?? allTrips[0]?.id ?? '',
  );
  const [ttl, setTtl] = useState<ShareTtl>('7d');
  const [shares, setShares] = useState<ShareLinkMeta[]>([]);
  const [localTokens, setLocalTokens] = useState<Record<string, StoredShareToken>>({});
  const [loadingList, setLoadingList] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<ShareLinkMeta | null>(null);

  useEffect(() => {
    if (!selectedTripId && activeTrip) {
      setSelectedTripId(activeTrip.id);
    }
  }, [activeTrip, selectedTripId]);

  const loadShares = useCallback(async () => {
    if (!enabled || !recoveryKey) return;
    setLoadingList(true);
    try {
      const list = await adapter.listShares(recoveryKey);
      setShares(list);
      const tokenEntries: Record<string, StoredShareToken> = {};
      await Promise.all(
        list.map(async (item) => {
          const found = await getShareToken(item.id);
          if (found) {
            tokenEntries[item.id] = found;
          }
        }),
      );
      setLocalTokens(tokenEntries);
    } catch {
      // Ignore transient offline error when listing shares
    } finally {
      setLoadingList(false);
    }
  }, [adapter, enabled, recoveryKey]);

  useEffect(() => {
    void loadShares();
  }, [loadShares]);

  const handleCreateShare = async () => {
    if (!enabled || !recoveryKey || !selectedTripId) return;
    setCreating(true);
    try {
      // Must sync successfully before creating share link (Section 10)
      const synced = await syncNow();
      if (!synced) {
        showToast(
          'Cần đồng bộ dữ liệu lên Cloud thành công trước khi tạo link chia sẻ.',
          'error',
        );
        return;
      }

      const token = generateRandomSecretBase64Url();
      const created = await adapter.createShare(
        recoveryKey,
        selectedTripId,
        token,
        ttl,
      );

      const stored: StoredShareToken = {
        shareId: created.id,
        tripId: created.tripId,
        token,
        expiresAt: created.expiresAt,
        createdAt: created.createdAt,
      };
      await saveShareToken(stored);

      setShares((prev) => [created, ...prev]);
      setLocalTokens((prev) => ({ ...prev, [created.id]: stored }));

      const shareUrl = buildShareLink(token);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl).catch(() => undefined);
      }
      showToast('Đã tạo và sao chép link chia sẻ chỉ xem!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể tạo link chia sẻ.',
        'error',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleCopyShare = async (shareId: string) => {
    const stored = localTokens[shareId];
    if (!stored) return;
    const url = buildShareLink(stored.token);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Đã sao chép link chia sẻ.', 'success');
    } catch {
      showToast('Không thể sao chép vào bộ nhớ tạm.', 'error');
    }
  };

  if (!enabled) {
    return (
      <div className="mx-auto max-w-app space-y-4 px-4 pt-4">
        <header className="flex items-center gap-2">
          <Link
            to="/"
            aria-label="Quay lại trang chủ"
            className="flex size-10 items-center justify-center rounded-full border-2 border-border bg-card shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/40 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft aria-hidden="true" size={20} />
          </Link>
          <h1 className="text-xl font-bold">Chia sẻ chỉ xem</h1>
        </header>
        <div className="rounded-card border-[3px] border-border bg-card p-5 text-sm text-muted-foreground shadow-card">
          Chức năng chia sẻ qua link đang ẩn vì chưa cấu hình biến môi trường Supabase.
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-16">
      <header className="flex items-center gap-2">
        <Link
          to="/"
          aria-label="Quay lại trang chủ"
          className="flex size-10 items-center justify-center rounded-full border-2 border-border bg-card shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/40 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft aria-hidden="true" size={20} />
        </Link>
        <div>
          <h1 className="text-xl font-bold">Chia sẻ link chỉ xem</h1>
          <p className="text-xs text-muted-foreground">
            Thành viên xem trực tiếp mà không cần đăng nhập và không thể sửa dữ liệu.
          </p>
        </div>
      </header>

      {/* Create Share Card */}
      <section className="space-y-4 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <div>
          <label htmlFor="share-trip-select" className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase">
            Chuyến đi được chia sẻ
          </label>
          <Select value={selectedTripId} onValueChange={setSelectedTripId}>
            <SelectTrigger id="share-trip-select">
              <SelectValue placeholder="Chọn chuyến đi" />
            </SelectTrigger>
            <SelectContent>
              {allTrips.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} {t.archivedAt ? '(Đã kết thúc)' : '(Đang chạy)'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-bold text-muted-foreground uppercase">
            Thời hạn hiệu lực
          </div>
          <div className="grid grid-cols-3 gap-2">
            {TTL_OPTIONS.map((opt) => (
              <ButtonPrimitive
                key={opt.value}
                type="button"
                hoverScale={1}
                tapScale={1}
                onClick={() => setTtl(opt.value)}
                className={cn(
                  'rounded-full border-2 border-border py-2.5 text-xs font-bold shadow-surface clay-press-surface outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                  ttl === opt.value
                    ? 'bg-pastel-mint text-pastel-ink translate-x-[1.5px] translate-y-[1.5px] shadow-surface-hover'
                    : 'bg-surface-subtle text-foreground hover:bg-pastel-blue/30',
                )}
              >
                {opt.label}
              </ButtonPrimitive>
            ))}
          </div>
        </div>

        <Button
          size="lg"
          className="w-full"
          disabled={creating || !selectedTripId}
          onClick={handleCreateShare}
        >
          <Link2 aria-hidden="true" size={18} />
          <span>{creating ? 'Đang đồng bộ & tạo link...' : 'Tạo link chia sẻ'}</span>
        </Button>
      </section>

      {/* List of existing shares */}
      <section className="space-y-3 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Các link đã tạo ({shares.length})</h2>
          <ButtonPrimitive
            type="button"
            onClick={() => void loadShares()}
            disabled={loadingList}
            className="rounded-full px-1 text-xs font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            {loadingList ? 'Đang tải...' : 'Làm mới'}
          </ButtonPrimitive>
        </div>

        {shares.length === 0 ? (
          <p className="rounded-tile bg-surface-subtle px-4 py-4 text-center text-xs text-muted-foreground">
            Chưa có link chia sẻ nào.
          </p>
        ) : (
          <div className="space-y-2.5">
            {shares.map((share) => {
              const tripName = trips[share.tripId]?.name ?? 'Chuyến đã xóa';
              const isRevoked = share.revokedAt !== null;
              const isExpired = Date.parse(share.expiresAt) <= Date.now();
              const isActive = !isRevoked && !isExpired;
              const hasToken = Boolean(localTokens[share.id]);

              return (
                <div
                  key={share.id}
                  className="space-y-2 rounded-tile border-2 border-border bg-surface-subtle p-3.5 text-xs shadow-surface"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold">{tripName}</div>
                      <div className="mt-0.5 text-muted-foreground">
                        Hết hạn: {formatDateTimeDDMMYYYY(Date.parse(share.expiresAt))}
                      </div>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase',
                        isRevoked
                          ? 'bg-negative-soft text-negative'
                          : isExpired
                            ? 'bg-secondary text-muted-foreground'
                            : 'bg-positive-soft text-positive',
                      )}
                    >
                      {isRevoked ? 'Đã thu hồi' : isExpired ? 'Hết hạn' : 'Đang hoạt động'}
                    </span>
                  </div>

                  {isActive && !hasToken && (
                    <div className="text-[11px] text-muted-foreground">
                      Link tạo từ trình duyệt khác (không lưu token gốc trên máy này) — hãy thu hồi và tạo link mới nếu cần chia sẻ lại.
                    </div>
                  )}

                  {!isRevoked && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {isActive && hasToken && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleCopyShare(share.id)}
                        >
                          <Copy aria-hidden="true" size={14} />
                          <span>Sao chép link</span>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setRevokeTarget(share)}
                      >
                        <Ban aria-hidden="true" size={14} />
                        <span>Thu hồi</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Thu hồi link chia sẻ?"
        description="Người có link này sẽ không thể xem dữ liệu chuyến đi được nữa."
        confirmLabel="Thu hồi ngay"
        destructive
        onConfirm={async () => {
          if (!revokeTarget || !recoveryKey) return;
          try {
            await adapter.revokeShare(recoveryKey, revokeTarget.id);
            await deleteShareToken(revokeTarget.id);
            setShares((prev) =>
              prev.map((s) =>
                s.id === revokeTarget.id
                  ? { ...s, revokedAt: new Date().toISOString() }
                  : s,
              ),
            );
            showToast('Đã thu hồi link chia sẻ.', 'success');
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Không thể thu hồi link.',
              'error',
            );
          } finally {
            setRevokeTarget(null);
          }
        }}
      />
    </div>
  );
}
