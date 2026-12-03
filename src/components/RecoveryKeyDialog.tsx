import { MaterialIcon } from '@/components/MaterialIcon';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { buildRestoreLink } from '@/sync/keys';
import { useSync } from '@/sync/SyncContext';
import { useTripStore } from '@/store/useTripStore';

export function RecoveryKeyDialog() {
  const { recoveryDialogOpen, setRecoveryDialogOpen } = useSync();
  const recoveryKey = useTripStore((s) => s.sync.recoveryKey);
  const markRecoveryPromptDismissed = useTripStore(
    (s) => s.markRecoveryPromptDismissed,
  );
  const { showToast } = useToast();

  if (!recoveryKey) return null;

  const link = buildRestoreLink(recoveryKey);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      showToast('Đã sao chép link khôi phục!', 'success');
    } catch {
      showToast('Không thể sao chép vào bộ nhớ tạm.', 'error');
    }
  };

  const handleShare = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Link khôi phục Trip Wallet',
          text: 'Lưu riêng link này để khôi phục dữ liệu Trip Wallet:',
          url: link,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopy();
  };

  const closeAndRemember = () => {
    markRecoveryPromptDismissed();
    setRecoveryDialogOpen(false);
  };

  return (
    <Dialog
      open={recoveryDialogOpen}
      onOpenChange={(open) => {
        if (!open) closeAndRemember();
        else setRecoveryDialogOpen(true);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            <MaterialIcon name="vpn_key" size={20} className="text-primary" />
            <span>Lưu link khôi phục dữ liệu</span>
          </DialogTitle>
          <DialogDescription>
            Trình duyệt có thể xóa dữ liệu khi đầy bộ nhớ. Hãy lưu link này ra ngoài trình duyệt (gửi Zalo cho chính mình, ghi chú cá nhân…).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-2xl border border-warning/40 bg-warning-soft p-3 text-xs font-semibold text-warning">
            Cảnh báo bảo mật: Ai có link này đều đọc và ghi được toàn bộ dữ liệu của bạn. Tuyệt đối không chia sẻ cho người khác.
          </div>

          <div className="rounded-2xl border bg-background p-3 font-mono text-xs break-all select-all">
            {link}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={handleCopy}>
              <MaterialIcon name="content_copy" size={16} />
              <span>Sao chép link</span>
            </Button>
            <Button variant="outline" onClick={handleShare}>
              <MaterialIcon name="ios_share" size={16} />
              <span>Gửi lưu trữ</span>
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={closeAndRemember} className="w-full">
            Tôi đã lưu link an toàn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
