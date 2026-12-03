import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  formatDateDDMMYYYY,
  formatDateInputMasked,
  formatVnd,
  parseMemberNamesInput,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { MaterialIcon } from '@/components/MaterialIcon';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import { compressCoverToJpeg16x9 } from '@/lib/coverImage';
import { cn } from '@/lib/utils';
import { useTripStore } from '@/store/useTripStore';

export function SetupPage() {
  const navigate = useNavigate();
  const createTrip = useTripStore((s) => s.createTrip);
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [membersInput, setMembersInput] = useState('');
  const [hostIndex, setHostIndex] = useState(0);
  const [startDateStr, setStartDateStr] = useState('');
  const [contributionRaw, setContributionRaw] = useState('');
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [compressingCover, setCompressingCover] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const parsedMembers = useMemo(
    () => parseMemberNamesInput(membersInput),
    [membersInput],
  );

  const safeHostIndex =
    hostIndex >= 0 && hostIndex < parsedMembers.length ? hostIndex : 0;

  const contributionAmount = useMemo(() => {
    const digits = contributionRaw.replace(/\D/g, '');
    if (!digits) return 0;
    const val = Number(digits);
    return Number.isSafeInteger(val) ? val : 0;
  }, [contributionRaw]);

  const expectedTotalFund =
    parsedMembers.length > 0 && contributionAmount > 0
      ? parsedMembers.length * contributionAmount
      : 0;

  const handleCoverPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setCompressingCover(true);
    try {
      const { dataUrl } = await compressCoverToJpeg16x9(file);
      setCoverPreview(dataUrl);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể xử lý ảnh bìa.',
        'error',
      );
    } finally {
      setCompressingCover(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    let startDate: number | null = null;
    if (startDateStr.trim() !== '') {
      startDate = parseStrictDateDDMMYYYY(startDateStr);
      if (startDate === null) {
        setError('Ngày bắt đầu không hợp lệ (định dạng DD/MM/YYYY).');
        return;
      }
    }

    setSubmitting(true);
    try {
      await createTrip(
        {
          name,
          memberNames: parsedMembers,
          hostIndex: safeHostIndex,
          startDate,
          contributionPerPerson: contributionAmount,
        },
        coverPreview,
      );
      showToast('Đã tạo chuyến đi mới!', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tạo chuyến đi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto min-h-dvh max-w-[560px] px-4 py-6 pb-12">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            <MaterialIcon name="account_balance_wallet" size={16} />
            <span>Trip Wallet</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            Tạo quỹ chuyến đi mới
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Nhập thông tin cơ bản để bắt đầu ghi chi tiêu nhóm.
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Cover 16:9 */}
        <div className="rounded-[28px] border bg-card p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold">Ảnh bìa (tùy chọn, 16:9)</span>
            {coverPreview && (
              <button
                type="button"
                onClick={() => setCoverPreview(null)}
                className="text-xs font-semibold text-destructive hover:underline cursor-pointer"
              >
                Gỡ ảnh
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleCoverPick}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={compressingCover}
            className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-[22px] border border-dashed bg-background/80 text-muted-foreground transition hover:bg-accent/50 cursor-pointer"
          >
            {coverPreview ? (
              <img
                src={coverPreview}
                alt="Ảnh bìa chuyến đi"
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <MaterialIcon name="add_photo_alternate" size={28} />
                <span className="mt-1.5 text-xs font-semibold">
                  {compressingCover ? 'Đang nén ảnh...' : 'Chọn ảnh bìa 16:9'}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Basic info */}
        <div className="space-y-4 rounded-[28px] border bg-card p-5 shadow-xs">
          <div>
            <label
              htmlFor="trip-name"
              className="mb-1.5 block text-sm font-semibold"
            >
              Tên chuyến <span className="text-destructive">*</span>
            </label>
            <input
              id="trip-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Đà Lạt 3N2Đ"
              required
              className="h-11 w-full rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label
              htmlFor="trip-members"
              className="mb-1.5 block text-sm font-semibold"
            >
              Thành viên <span className="text-destructive">*</span>
            </label>
            <input
              id="trip-members"
              type="text"
              value={membersInput}
              onChange={(e) => setMembersInput(e.target.value)}
              placeholder="Phân cách bằng dấu phẩy: An, Bình, Chi"
              required
              className="h-11 w-full rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            {parsedMembers.length > 0 && (
              <div className="mt-2.5">
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                  Chọn chủ xị (mặc định người đầu tiên) <span className="text-destructive">*</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {parsedMembers.map((memberName, idx) => {
                    const isHost = idx === safeHostIndex;
                    return (
                      <button
                        key={`${memberName}-${idx}`}
                        type="button"
                        onClick={() => setHostIndex(idx)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer',
                          isHost
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'bg-background text-foreground hover:bg-accent/60',
                        )}
                      >
                        {isHost && <MaterialIcon name="crown" size={14} />}
                        <span>{memberName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="trip-start-date" className="text-sm font-semibold">
                Ngày bắt đầu
              </label>
              <button
                type="button"
                onClick={() => setStartDateStr(formatDateDDMMYYYY(Date.now()))}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                Chọn hôm nay
              </button>
            </div>
            <input
              id="trip-start-date"
              type="text"
              inputMode="numeric"
              value={startDateStr}
              onChange={(e) => setStartDateStr(formatDateInputMasked(e.target.value))}
              placeholder="DD/MM/YYYY (tùy chọn)"
              className="h-11 w-full rounded-full border bg-background px-4 text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label
              htmlFor="trip-contribution"
              className="mb-1.5 block text-sm font-semibold"
            >
              Mức đóng mỗi người (VNĐ) <span className="text-destructive">*</span>
            </label>
            <input
              id="trip-contribution"
              type="text"
              inputMode="numeric"
              value={contributionRaw}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
                setContributionRaw(digits);
              }}
              placeholder="Ví dụ: 1000000"
              required
              className="h-11 w-full rounded-full border bg-background px-4 text-sm font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ring"
            />
            {contributionAmount > 0 && (
              <div className="mt-2 flex items-center justify-between rounded-2xl bg-background px-3.5 py-2 text-xs">
                <span className="text-muted-foreground">
                  Mức mỗi người: <strong className="text-foreground">{formatVnd(contributionAmount)}</strong>
                </span>
                {expectedTotalFund > 0 && (
                  <span className="font-semibold text-primary">
                    Tổng quỹ dự kiến: {formatVnd(expectedTotalFund)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-destructive/30 bg-negative-soft px-4 py-3 text-sm font-medium text-destructive"
          >
            {error}
          </div>
        )}

        <Button
          type="submit"
          size="lg"
          disabled={submitting || compressingCover}
          className="w-full"
        >
          {submitting ? 'ĐANG KHỞI TẠO...' : 'BẮT ĐẦU NGAY'}
        </Button>
      </form>

      <div className="mt-6 flex items-center justify-center gap-4 text-sm font-semibold text-muted-foreground">
        <Link to="/history" className="inline-flex items-center gap-1 hover:text-primary">
          <MaterialIcon name="history" size={18} />
          <span>Lịch sử chuyến đi</span>
        </Link>
        <span aria-hidden="true">·</span>
        <Link to="/restore" className="inline-flex items-center gap-1 hover:text-primary">
          <MaterialIcon name="cloud_download" size={18} />
          <span>Khôi phục dữ liệu</span>
        </Link>
      </div>
    </div>
  );
}
