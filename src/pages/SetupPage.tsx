import { CloudDownload, Crown, History, ImagePlus, Wallet } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  formatDateDDMMYYYY,
  formatDateInputMasked,
  formatVnd,
  parseMemberNamesInput,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { useToast } from '@/components/ToastProvider';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    <div className="mx-auto min-h-dvh max-w-app px-4 py-6 pb-12">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-border bg-pastel-mint px-3.5 py-1 text-xs font-bold text-pastel-ink shadow-surface">
            <Wallet aria-hidden="true" size={16} />
            <span>Trip Wallet</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight">
            Tạo quỹ chuyến đi mới
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Nhập thông tin cơ bản để bắt đầu ghi chi tiêu nhóm.
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Cover 16:9 */}
        <div className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">Ảnh bìa (tùy chọn, 16:9)</span>
            {coverPreview && (
              <ButtonPrimitive
                type="button"
                onClick={() => setCoverPreview(null)}
                className="rounded-full px-1 text-xs font-bold text-negative outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                Gỡ ảnh
              </ButtonPrimitive>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleCoverPick}
            className="hidden"
          />
          <ButtonPrimitive
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={compressingCover}
            className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-media border-2 border-dashed border-border bg-pastel-blue/25 text-foreground outline-none transition-colors hover:bg-pastel-blue/45 focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            {coverPreview ? (
              <img
                src={coverPreview}
                alt="Ảnh bìa chuyến đi"
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <ImagePlus aria-hidden="true" size={28} />
                <span className="mt-1.5 text-xs font-semibold">
                  {compressingCover ? 'Đang nén ảnh...' : 'Chọn ảnh bìa 16:9'}
                </span>
              </>
            )}
          </ButtonPrimitive>
        </div>

        {/* Basic info */}
        <div className="space-y-4 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
          <div>
            <label
              htmlFor="trip-name"
              className="mb-1.5 block text-sm font-semibold"
            >
              Tên chuyến <span className="text-negative">*</span>
            </label>
            <Input
              id="trip-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Đà Lạt 3N2Đ"
              required
            />
          </div>

          <div>
            <label
              htmlFor="trip-members"
              className="mb-1.5 block text-sm font-semibold"
            >
              Thành viên <span className="text-negative">*</span>
            </label>
            <Input
              id="trip-members"
              type="text"
              value={membersInput}
              onChange={(e) => setMembersInput(e.target.value)}
              placeholder="Phân cách bằng dấu phẩy: An, Bình, Chi"
              required
            />
            {parsedMembers.length > 0 && (
              <div className="mt-2.5">
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                  Chọn chủ xị (mặc định người đầu tiên) <span className="text-negative">*</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {parsedMembers.map((memberName, idx) => {
                    const isHost = idx === safeHostIndex;
                    return (
                      <ButtonPrimitive
                        key={`${memberName}-${idx}`}
                        type="button"
                        onClick={() => setHostIndex(idx)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border-2 border-border px-3 py-1 text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          isHost
                            ? 'bg-pastel-peach text-pastel-ink shadow-surface'
                            : 'bg-surface-subtle text-foreground hover:bg-pastel-blue/30',
                        )}
                      >
                        {isHost && <Crown aria-hidden="true" size={14} />}
                        <span>{memberName}</span>
                      </ButtonPrimitive>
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
              <ButtonPrimitive
                type="button"
                onClick={() => setStartDateStr(formatDateDDMMYYYY(Date.now()))}
                className="rounded-full px-1 text-xs font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                Chọn hôm nay
              </ButtonPrimitive>
            </div>
            <Input
              id="trip-start-date"
              type="text"
              inputMode="numeric"
              value={startDateStr}
              onChange={(e) => setStartDateStr(formatDateInputMasked(e.target.value))}
              placeholder="DD/MM/YYYY (tùy chọn)"
              className="tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="trip-contribution"
              className="mb-1.5 block text-sm font-semibold"
            >
              Mức đóng mỗi người (VNĐ) <span className="text-negative">*</span>
            </label>
            <Input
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
              className="font-semibold tabular-nums"
            />
            {contributionAmount > 0 && (
              <div className="mt-2 flex items-center justify-between rounded-tile border-2 border-border bg-pastel-mint/45 px-3.5 py-2 text-xs shadow-surface">
                <span className="font-semibold text-foreground">
                  Mức mỗi người: <strong>{formatVnd(contributionAmount)}</strong>
                </span>
                {expectedTotalFund > 0 && (
                  <span className="font-bold text-primary">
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
            className="rounded-tile border-2 border-border bg-negative-soft px-4 py-3 text-sm font-bold text-negative shadow-surface"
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
        <Link to="/history" className="inline-flex items-center gap-1 rounded-full px-2 py-1 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
          <History aria-hidden="true" size={18} />
          <span>Lịch sử chuyến đi</span>
        </Link>
        <span aria-hidden="true">·</span>
        <Link to="/restore" className="inline-flex items-center gap-1 rounded-full px-2 py-1 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
          <CloudDownload aria-hidden="true" size={18} />
          <span>Khôi phục dữ liệu</span>
        </Link>
      </div>
    </div>
  );
}
