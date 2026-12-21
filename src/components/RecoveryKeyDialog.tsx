import { CheckCircle2, Copy, KeyRound } from 'lucide-react';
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
  const showToken = recoveryDialogSource === 'token';
  const phoneHint = useTripStore((s) => s.sync.recoveryPhoneHint);
  const showStatus = recoveryDialogSource === 'phone-status';
  const editing = recoveryDialogSource === 'settings' && Boolean(phoneHint);
  const recoveryKey = useTripStore((s) => s.sync.recoveryKey);
  const markRecoveryPromptDismissed = useTripStore(
    (s) => s.markRecoveryPromptDismissed,
  );
  const { showToast } = useToast();

  if (!recoveryKey) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(recoveryKey);
      showToast('Đã sao chép mã khôi phục!', 'success');
    } catch {
      showToast('Không thể sao chép vào bộ nhớ tạm.', 'error');
    }
  };

  const closeAndRemember = () => {
    markRecoveryPromptDismissed();
    setRecoveryDialogSource(null);
  };

  return (
    <Dialog
      open={recoveryDialogSource !== null}
      onOpenChange={(open) => {
        if (!open) closeAndRemember();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 pr-8 text-lg leading-tight font-bold">
            <KeyRound aria-hidden="true" size={20} className="shrink-0 text-primary" />
            {showToken ? 'Mã khôi phục' : editing ? 'Đổi SĐT hoặc PIN' : 'SĐT và PIN'}
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            {showToken
              ? 'Hãy lưu riêng. Ai có mã này đều có thể xem và sửa toàn bộ ví.'
              : showStatus
                ? 'Bạn có thể dùng số điện thoại và PIN để lấy lại ví khi đổi máy.'
                : editing
                  ? 'Nhập số hiện tại hoặc số mới và đặt lại PIN. Không xác minh qua SMS.'
                  : 'Dùng số điện thoại và PIN để lấy lại ví khi đổi máy. Không cần SMS.'}
          </DialogDescription>
        </DialogHeader>

        {showStatus ? (
          <>
            <div className="flex items-center gap-3 rounded-tile bg-surface-subtle p-3">
              <CheckCircle2 aria-hidden="true" size={22} className="text-positive" />
              <div>
                <p className="text-sm font-bold">{phoneHint === '•••• *** •••' ? 'Số điện thoại khôi phục' : phoneHint}</p>
                <p className="text-xs font-semibold text-positive">Đã thiết lập</p>
              </div>
            </div>
            <Button variant="outline" onClick={() => setRecoveryDialogSource('settings')}>
              Đổi SĐT hoặc PIN
            </Button>
          </>
        ) : !showToken ? (
          <PhoneRecoveryForm
            mode="setup"
            vaultKey={recoveryKey}
            editing={editing}
            onSaved={() => {
              showToast('Đã lưu SĐT và PIN khôi phục cho ví này.', 'success');
              closeAndRemember();
            }}
          />
        ) : (
          <div className="grid min-w-0 gap-3">
            <code className="rounded-tile bg-surface-subtle p-3 font-mono text-sm break-all select-all">
              {recoveryKey}
            </code>
            <Button onClick={handleCopy}>
              <Copy aria-hidden="true" size={16} />
              Sao chép mã
            </Button>
          </div>
        )}

        {recoveryDialogSource === 'first-trip' && (
          <Button variant="ghost" className="text-muted-foreground" onClick={closeAndRemember}>
            Để sau
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
