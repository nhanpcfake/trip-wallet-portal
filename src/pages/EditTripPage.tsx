import { ArrowLeft, Crown, ImagePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  formatDateDDMMYYYY,
  formatDateInputMasked,
  formatVnd,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { useResolvedCoverSrc } from '@/components/CoverBanner';
import { useToast } from '@/components/ToastProvider';
import { Button, ButtonPrimitive } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { compressCoverToJpeg16x9 } from '@/lib/coverImage';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import { useSync } from '@/sync/SyncContext';

export function EditTripPage() {
  const navigate = useNavigate();
  const trip = useTripStore(selectActiveTrip);
  const updateActiveTripMeta = useTripStore((s) => s.updateActiveTripMeta);
  const recoveryKey = useTripStore((s) => s.sync.recoveryKey);
  const { enabled: syncEnabled, adapter } = useSync();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedExistingCover = useResolvedCoverSrc(
    trip?.coverLocalId,
    trip?.coverUrl,
  );

  const [name, setName] = useState(trip?.name ?? '');
  const [startDateStr, setStartDateStr] = useState(
    trip?.startDate !== null && trip?.startDate !== undefined
      ? formatDateDDMMYYYY(trip.startDate)
      : '',
  );
  const [hostId, setHostId] = useState(trip?.hostId ?? '');
  const [newCoverDataUrl, setNewCoverDataUrl] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trip) return;
    setName(trip.name);
    setStartDateStr(
      trip.startDate !== null ? formatDateDDMMYYYY(trip.startDate) : '',
    );
    setHostId(trip.hostId);
  }, [trip?.id]);

  if (!trip) return null;

  const displayedCover = removeCover
    ? null
    : (newCoverDataUrl ?? resolvedExistingCover);

  const handleCoverPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setCompressing(true);
    try {
      const { dataUrl } = await compressCoverToJpeg16x9(file);
      setNewCoverDataUrl(dataUrl);
      setRemoveCover(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể xử lý ảnh bìa.',
        'error',
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let startDate: number | null = null;
    if (startDateStr.trim() !== '') {
      startDate = parseStrictDateDDMMYYYY(startDateStr);
      if (startDate === null) {
        setError('Ngày bắt đầu không hợp lệ (định dạng DD/MM/YYYY).');
        return;
      }
    }

    setSaving(true);
    const oldCoverUrl = trip.coverUrl;
    try {
      await updateActiveTripMeta({
        name,
        startDate,
        hostId,
        newCoverDataUrl,
        removeCover,
      });
      if (
        (removeCover || newCoverDataUrl) &&
        oldCoverUrl &&
        syncEnabled &&
        recoveryKey
      ) {
        void adapter.deleteCoverFile?.(recoveryKey, oldCoverUrl);
      }
      showToast('Đã cập nhật thông tin chuyến đi.', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể lưu thay đổi.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-12">
      <header className="flex items-center gap-2">
        <Link
          to="/"
          aria-label="Quay lại trang chủ"
          className="flex size-10 items-center justify-center rounded-full border-2 border-border bg-card shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/40 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft aria-hidden="true" size={20} />
        </Link>
        <div>
          <h1 className="text-xl font-bold">Sửa thông tin chuyến</h1>
          <p className="text-xs text-muted-foreground">
            Cập nhật tên, ảnh bìa, ngày bắt đầu hoặc đổi chủ xị.
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Cover 16:9 */}
        <div className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">Ảnh bìa (16:9)</span>
            {displayedCover && (
              <ButtonPrimitive
                type="button"
                onClick={() => {
                  setNewCoverDataUrl(null);
                  setRemoveCover(true);
                }}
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
            disabled={compressing}
            className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-media border-2 border-dashed border-border bg-pastel-blue/25 text-foreground outline-none transition-colors hover:bg-pastel-blue/45 focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            {displayedCover ? (
              <img
                src={displayedCover}
                alt={trip.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <ImagePlus aria-hidden="true" size={28} />
                <span className="mt-1.5 text-xs font-semibold">
                  {compressing ? 'Đang nén ảnh...' : 'Chọn ảnh bìa mới'}
                </span>
              </>
            )}
          </ButtonPrimitive>
        </div>

        <div className="space-y-4 rounded-card border-[3px] border-border bg-card p-5 shadow-card">
          <div>
            <label htmlFor="edit-trip-name" className="mb-1.5 block text-sm font-semibold">
              Tên chuyến *
            </label>
            <Input
              id="edit-trip-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="edit-start-date" className="text-sm font-semibold">
                Ngày bắt đầu
              </label>
              {startDateStr && (
                <ButtonPrimitive
                  type="button"
                  onClick={() => setStartDateStr('')}
                  className="rounded-full px-1 text-xs font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  Xóa ngày
                </ButtonPrimitive>
              )}
            </div>
            <Input
              id="edit-start-date"
              type="text"
              inputMode="numeric"
              value={startDateStr}
              onChange={(e) => setStartDateStr(formatDateInputMasked(e.target.value))}
              placeholder="DD/MM/YYYY"
              className="tabular-nums"
            />
          </div>

          <div>
            <div className="mb-1.5 text-sm font-semibold">Chủ xị *</div>
            <div className="flex flex-wrap gap-1.5">
              {trip.members.map((member) => {
                const selected = hostId === member.id;
                return (
                  <ButtonPrimitive
                    key={member.id}
                    type="button"
                    onClick={() => setHostId(member.id)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border-2 border-border px-3 py-1.5 text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                      selected
                        ? 'bg-pastel-peach text-pastel-ink shadow-surface'
                        : 'bg-surface-subtle text-foreground hover:bg-pastel-blue/30',
                    )}
                  >
                    {selected && <Crown aria-hidden="true" size={14} />}
                    <span>{member.name}</span>
                  </ButtonPrimitive>
                );
              })}
            </div>
          </div>

          {/* Read-only contribution per person */}
          <div className="rounded-tile border-2 border-border bg-surface-subtle px-4 py-3 shadow-surface">
            <div className="text-xs font-bold text-muted-foreground">
              Mức đóng mỗi người (chỉ hiển thị)
            </div>
            <div className="mt-0.5 text-base font-extrabold tabular-nums">
              {formatVnd(trip.contributionPerPerson)}
            </div>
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
          disabled={saving || compressing}
          className="w-full"
        >
          {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </Button>
      </form>
    </div>
  );
}
