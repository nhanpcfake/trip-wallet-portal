import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { formatTripShareText, type Trip } from '@/domain';
import { useToast } from './ToastProvider';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

export function useShareActions() {
  const { showToast } = useToast();
  const [manual, setManual] = useState('');

  async function send(data: ShareData, copyOnly = false) {
    const value = data.url ?? data.text;
    if (!value) return;
    if (!copyOnly && navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        // Closing the system share sheet should not change the clipboard.
        if ((error as Error)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(value);
      showToast(data.url ? 'Đã sao chép link chỉ xem.' : 'Đã sao chép tóm tắt chuyến đi!', 'success');
    } catch {
      setManual(value);
    }
  }

  const fallback = (
    <Dialog open={Boolean(manual)} onOpenChange={open => { if (!open) setManual(''); }}>
      <DialogContent>
        <DialogTitle>Sao chép thủ công</DialogTitle>
        <DialogDescription>Trình duyệt chưa cho phép sao chép. Chọn nội dung bên dưới để sao chép.</DialogDescription>
        <textarea readOnly aria-label="Nội dung để sao chép" value={manual}
          rows={manual.includes('\n') ? 9 : 3} onFocus={e => e.currentTarget.select()}
          onClick={e => e.currentTarget.select()}
          className="w-full rounded-tile border-2 border-border bg-surface-subtle p-3 text-sm" />
        <Button onClick={() => setManual('')}>Đóng</Button>
      </DialogContent>
    </Dialog>
  );
  return { send, fallback };
}

export function SettlementShare({ trip, archived = false }: { trip: Trip; archived?: boolean }) {
  const { send, fallback } = useShareActions();
  return (
    <>
      <Button variant={archived ? 'secondary' : 'default'} className="w-full px-2"
        onClick={() => send({ title: trip.name, text: formatTripShareText(trip) })}>
        <Share2 size={18} /> {archived ? 'Xuất văn bản' : 'Chia sẻ quyết toán'}
      </Button>
      {fallback}
    </>
  );
}
