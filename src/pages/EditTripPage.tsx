import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  formatDateDDMMYYYY,
  formatDateInputMasked,
  formatVnd,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { useResolvedCoverSrc } from '@/components/CoverBanner';
import { MaterialIcon } from '@/components/MaterialIcon';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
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
    <div className="mx-auto max-w-[560px] space-y-4 px-4 pt-4 pb-12">
      <header className="flex items-center gap-2">
        <Link
          to="/"
          aria-label="Quay lại trang chủ"
          className="flex size-10 items-center justify-center rounded-full border bg-card hover:bg-accent/60"
        >
          <MaterialIcon name="arrow_back" size={20} />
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
        <div className="rounded-[28px] border bg-card p-4 shadow-2xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold">Ảnh bìa (16:9)</span>
            {displayedCover && (
              <button
                type="button"
                onClick={() => {
                  setNewCoverDataUrl(null);
                  setRemoveCover(true);
                }}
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
            disabled={compressing}
            className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-[22px] border border-dashed bg-background/80 text-muted-foreground transition hover:bg-accent/50 cursor-pointer"
          >
            {displayedCover ? (
              <img
                src={displayedCover}
                alt={trip.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <MaterialIcon name="add_photo_alternate" size={28} />
                <span className="mt-1.5 text-xs font-semibold">
                  {compressing ? 'Đang nén ảnh...' : 'Chọn ảnh bìa mới'}
                </span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-4 rounded-[28px] border bg-card p-5 shadow-2xs">
          <div>
            <label htmlFor="edit-trip-name" className="mb-1.5 block text-sm font-semibold">
              Tên chuyến *
            </label>
            <input
              id="edit-trip-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="h-11 w-full rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="edit-start-date" className="text-sm font-semibold">
                Ngày bắt đầu
              </label>
              {startDateStr && (
                <button
                  type="button"
                  onClick={() => setStartDateStr('')}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Xóa ngày
                </button>
              )}
            </div>
            <input
              id="edit-start-date"
              type="text"
              inputMode="numeric"
              value={startDateStr}
              onChange={(e) => setStartDateStr(formatDateInputMasked(e.target.value))}
              placeholder="DD/MM/YYYY"
              className="h-11 w-full rounded-full border bg-background px-4 text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <div className="mb-1.5 text-sm font-semibold">Chủ xị *</div>
            <div className="flex flex-wrap gap-1.5">
              {trip.members.map((member) => {
                const selected = hostId === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setHostId(member.id)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'bg-background text-foreground hover:bg-accent/60',
                    )}
                  >
                    {selected && <MaterialIcon name="crown" size={14} />}
                    <span>{member.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Read-only contribution per person */}
          <div className="rounded-2xl bg-background px-4 py-3">
            <div className="text-xs font-semibold text-muted-foreground">
              Mức đóng mỗi người (chỉ hiển thị)
            </div>
            <div className="mt-0.5 text-base font-bold tabular-nums">
              {formatVnd(trip.contributionPerPerson)}
            </div>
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
          disabled={saving || compressing}
          className="w-full"
        >
          {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </Button>
      </form>
    </div>
  );
}
