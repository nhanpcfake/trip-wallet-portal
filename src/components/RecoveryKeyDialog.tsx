import { Smartphone } from 'lucide-react';
import { PhoneRecoveryForm } from '@/components/PhoneRecoveryForm';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSync } from '@/sync/SyncContext';
import { useTripStore } from '@/store/useTripStore';

export function RecoveryKeyDialog() {
  const { recoveryDialogSource, setRecoveryDialogSource } = useSync();
  const recoveryKey = useTripStore((s) => s.sync.recoveryKey);
  const phoneHint = useTripStore((s) => s.sync.phoneOnlyHint);
  const markDismissed = useTripStore((s) => s.markRecoveryPromptDismissed);
  const { showToast } = useToast();
  if (!recoveryKey) return null;

  const editing = recoveryDialogSource === 'settings' && Boolean(phoneHint);
  function close() {
    markDismissed();
    setRecoveryDialogSource(null);
  }

  return (
    <Dialog open={recoveryDialogSource !== null} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 pr-8 text-lg font-bold">
            <Smartphone aria-hidden="true" size={20} className="shrink-0 text-primary" />
            {editing ? 'Đổi số điện thoại' : 'Khôi phục ví bằng SĐT'}
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            {editing && <>Số mới sẽ thay thế {phoneHint}. </>}
            Ai biết số này cũng có thể mở, sửa hoặc xóa dữ liệu ví và xem vị trí hóa đơn.
          </DialogDescription>
        </DialogHeader>
        <PhoneRecoveryForm
          mode="setup"
          vaultKey={recoveryKey}
          editing={editing}
          onSaved={() => {
            showToast('Đã lưu số điện thoại khôi phục.', 'success');
            close();
          }}
        />
        {recoveryDialogSource === 'first-trip' && (
          <Button variant="ghost" className="text-muted-foreground" onClick={close}>Để sau</Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
