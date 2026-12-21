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
      onPending: (pending: boolean) => void;
      onStart: () => void;
      onFound: (key: string, phoneHint: string) => Promise<void>;
    };

export function PhoneRecoveryForm(props: Props) {
  const { adapter, syncNow } = useSync();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState<string>();
  const setup = props.mode === 'setup';
  const disabled = pending || (!setup && props.busy);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const phone = String(fields.get('phone')).replace(/[\s.-]/g, '').replace(/^\+84/, '0');
    const pin = String(fields.get('pin'));
    if (props.mode === 'restore') props.onStart();
    function invalid(field: string, message: string) {
      setInvalidField(field);
      setError(message);
      form.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
    }
    if (!/^0[35789]\d{8}$/.test(phone)) return invalid('phone', 'Nhập số di động Việt Nam, bắt đầu bằng 0 hoặc +84.');
    if (!/^\d{4}$/.test(pin)) return invalid('pin', 'PIN phải gồm đúng 4 chữ số.');
    if (setup && pin !== fields.get('confirm')) return invalid('confirm', 'Hai mã PIN chưa khớp.');
    const phoneHint = `${phone.slice(0, 4)} *** ${phone.slice(-3)}`;
    setInvalidField(undefined);
    setError('');
    setPending(true);
    if (props.mode === 'restore') props.onPending(true);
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
        if (!await adapter.setPhoneRecovery(props.vaultKey, phone, pin)) {
          return setError('Không thể liên kết. Nếu đã dùng số này cho ví khác, hãy khôi phục ví đó.');
        }
        const { sync, updateSyncMeta } = useTripStore.getState();
        if (sync.recoveryKey !== props.vaultKey) return;
        updateSyncMeta({ recoveryPhoneHint: phoneHint });
        form.reset();
        props.onSaved();
      } else {
        const key = await adapter.recoverByPhone(phone, pin);
        if (!key) return setError('Số điện thoại hoặc PIN chưa đúng, hoặc đã thử quá nhiều lần. Sai 5 lần sẽ khóa 15 phút, từ lần thứ 10 sẽ khóa 24 giờ.');
        form.reset();
        await props.onFound(key, phoneHint);
      }
    } catch {
      setError('Không thể kết nối dịch vụ khôi phục. Vui lòng thử lại sau.');
    } finally {
      setPending(false);
      if (props.mode === 'restore') props.onPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 text-sm"
      onInput={() => {
        setError('');
        setInvalidField(undefined);
      }}
    >
      <InputField
        id={`${props.mode}-phone`}
        label="Số điện thoại"
        name="phone"
        type="tel"
        autoComplete="username"
        placeholder="Ví dụ: 0912 345 678"
        required
        disabled={disabled}
        error={invalidField === 'phone' ? error : undefined}
      />
      <InputField
        id={`${props.mode}-pin`}
        label="PIN 4 số"
        name="pin"
        type="password"
        inputMode="numeric"
        autoComplete={setup ? 'new-password' : 'current-password'}
        placeholder={setup ? 'Tạo mã PIN gồm 4 chữ số' : 'Nhập mã PIN đã lưu'}
        required
        disabled={disabled}
        error={invalidField === 'pin' ? error : undefined}
      />
      {setup && (
        <InputField
          id="setup-confirm-pin"
          label="Nhập lại PIN"
          name="confirm"
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          placeholder="Nhập lại mã PIN vừa tạo"
          required
          disabled={disabled}
          error={invalidField === 'confirm' ? error : undefined}
        />
      )}
      {error && !invalidField && <p role="alert" className="font-semibold text-negative">{error}</p>}
      <Button type="submit" className="w-full whitespace-normal px-2" disabled={disabled}>
        {pending ? 'Đang xử lý…' : setup ? (props.editing ? 'Lưu thay đổi' : 'Lưu số điện thoại và PIN') : 'Khôi phục dữ liệu'}
      </Button>
    </form>
  );
}
