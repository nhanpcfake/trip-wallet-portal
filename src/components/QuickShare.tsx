import { Copy, Link2, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDateTimeDDMMYYYY, type Trip } from '@/domain';
import type { StoredShareToken } from '@/storage/idb';
import { useTripStore } from '@/store/useTripStore';
import { useSync } from '@/sync/SyncContext';
import type { ShareTtl } from '@/sync/SyncAdapter';
import { buildShareLink } from '@/sync/keys';
import { createShareLink, reusableShare, TTL_OPTIONS } from '@/sync/shareLinks';
import { SettlementShare, useShareActions } from './ShareActions';
import { Button } from './ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog';

export function QuickShare({ trip, className }: { trip: Trip; className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label="Chia sẻ chuyến đi" className={className}><Share2 size={18} /></button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-5">
        <DialogTitle className="pr-9 text-lg font-bold wrap-anywhere">{trip.name}</DialogTitle>
        <DialogDescription>Gửi quyết toán hiện tại hoặc chia sẻ link chỉ xem để cả nhóm theo dõi cập nhật.</DialogDescription>
        <SettlementShare trip={trip} />
        {open && <QuickLinks trip={trip} />}
      </DialogContent>
    </Dialog>
  );
}

function QuickLinks({ trip }: { trip: Trip }) {
  const key = useTripStore(s => s.sync.recoveryKey);
  const syncing = useTripStore(s => s.sync.status === 'syncing');
  const dirty = useTripStore(s => s.sync.dirty);
  const { adapter, syncNow } = useSync();
  const { send, fallback } = useShareActions();
  const [ttl, setTtl] = useState<ShareTtl>('7d');
  const [saved, setSaved] = useState<StoredShareToken | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!key) {
      setError('Chưa có khóa đồng bộ trên thiết bị.');
      return;
    }
    let ignore = false;
    setLoading(true);
    setSaved(null);
    setError('');
    adapter.listShares(key)
      .then(list => reusableShare(list, trip.id, ttl))
      .then(link => { if (!ignore) setSaved(link); })
      .catch(() => { if (!ignore) setError('Chưa kiểm tra được link. Kiểm tra kết nối rồi thử lại.'); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [adapter, key, trip.id, ttl, retry]);

  async function share(copy: boolean) {
    if (busy || !key || loading || error) return;
    setBusy(true);
    try {
      let link = saved;
      if (!link) {
        const result = await createShareLink(adapter, key, trip.id, ttl, syncNow);
        link = result.stored;
        setSaved(link);
      } else {
        if (Date.parse(link.expiresAt) <= Date.now()) {
          setError('Link đã hết hạn. Kiểm tra lại để tạo link mới.');
          return;
        }
        if (dirty && !await syncNow()) throw new Error('Chưa thể đồng bộ dữ liệu mới nhất.');
      }
      if (!mounted.current || useTripStore.getState().sync.recoveryKey !== key) return;
      await send({ title: trip.name, url: buildShareLink(link.token) }, copy);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể chia sẻ link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-border-subtle pt-3">
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <span>Link chỉ xem</span>
        <Select value={ttl} disabled={busy} onValueChange={value => setTtl(value as ShareTtl)}>
          <SelectTrigger aria-label="Thời hạn link" className="w-auto">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {TTL_OPTIONS.map(option => (
              <SelectItem value={option.value} key={option.value}>{option.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {error || (busy ? 'Đang chuẩn bị link…' : loading ? 'Đang kiểm tra link…' : syncing ? 'Đang đồng bộ…' : saved
          ? 'Dùng lại link đến ' + formatDateTimeDDMMYYYY(Date.parse(saved.expiresAt))
          : 'Link sẽ được tạo khi bạn chia sẻ hoặc sao chép.')}
      </p>
      {error ? (
        <Button variant="outline" className="w-full" onClick={() => setRetry(n => n + 1)}>Thử lại</Button>
      ) : (
        <div className="flex gap-2">
          <Button variant="secondary" className="min-w-0 flex-1 px-2"
            disabled={loading || busy || syncing} onClick={() => share(false)}>
            <Link2 /> Chia sẻ link
          </Button>
          <Button variant="outline" className="size-11 p-0" aria-label="Sao chép link"
            disabled={loading || busy || syncing} onClick={() => share(true)}>
            <Copy />
          </Button>
        </div>
      )}
      <Link to="/share" className="flex min-h-11 items-center justify-center text-sm font-bold text-primary">
        Quản lý liên kết
      </Link>
      {fallback}
    </div>
  );
}
