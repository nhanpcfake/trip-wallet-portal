import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { InputField } from '@/components/ui/input';
import { useTripStore } from '@/store/useTripStore';
import { COVER_SYNC_ERROR } from '@/sync/SyncAdapter';
import { useSync } from '@/sync/SyncContext';

type Props =
  | { mode: 'setup'; vaultKey: string; editing: boolean; onSaved: () => void }
  | {
      mode: 'restore';
      busy: boolean;
      onStart: () => void;
      onFound: (key: string, phoneHint: string) => Promise<void>;
    };

export function PhoneRecoveryForm(props: Props) {
  const { adapter, syncNow } = useSync();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const setup = props.mode === 'setup';
  const disabled = pending || (!setup && props.busy);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const phone = String(fields.get('phone')).replace(/[\s.-]/g, '').replace(/^\+84/, '0');
    if (props.mode === 'restore') props.onStart();
    function invalid(message: string) {
      setError(message);
      form.querySelector<HTMLInputElement>('[name="phone"]')?.focus();
    }
    if (!/^0[35789]\d{8}$/.test(phone)) return invalid('Nhập số di động Việt Nam, bắt đầu bằng 0 hoặc +84.');
    const phoneHint = `${phone.slice(0, 4)} *** ${phone.slice(-3)}`;
    setError('');
    setPending(true);
    try {
      if (props.mode === 'setup') {
        const { dirty, revision } = useTripStore.getState().sync;
        if ((dirty || !revision) && !(await syncNow())) {
          // A failed image upload does not invalidate the saved vault or its key.
          const latest = useTripStore.getState().sync;
          if (latest.lastError !== COVER_SYNC_ERROR || !latest.revision || latest.dirty) {
            return setError('Chưa đồng bộ xong. Hãy kiểm tra trạng thái đồng bộ rồi thử lại.');
          }
        }
        if (!await adapter.setPhoneRecovery(props.vaultKey, phone)) {
          return setError('Không thể liên kết. Nếu đã dùng số này cho ví khác, hãy khôi phục ví đó.');
        }
        const { sync, updateSyncMeta } = useTripStore.getState();
        if (sync.recoveryKey !== props.vaultKey) return;
        updateSyncMeta({ phoneOnlyHint: phoneHint });
        form.reset();
        props.onSaved();
      } else {
        const key = await adapter.recoverByPhone(phone);
        if (!key) return setError('Không tìm thấy ví đã bật khôi phục bằng số này.');
        form.reset();
        await props.onFound(key, phoneHint);
      }
    } catch {
      setError('Không thể kết nối dịch vụ khôi phục. Vui lòng thử lại sau.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 text-sm" onInput={() => setError('')}>
      <InputField
        id={`${props.mode}-phone`}
        label="Số điện thoại"
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder="Ví dụ: 0912 345 678"
        required
        disabled={disabled}
        error={error}
      />
      <Button type="submit" className="w-full whitespace-normal px-2" disabled={disabled}>
        {pending ? 'Đang xử lý…' : setup ? (props.editing ? 'Lưu thay đổi' : 'Lưu số điện thoại') : 'Khôi phục dữ liệu'}
      </Button>
    </form>
  );
}
