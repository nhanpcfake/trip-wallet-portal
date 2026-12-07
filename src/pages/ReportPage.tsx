import { Archive, ArrowDown, ArrowUp, CheckCircle2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  calculateCategorySpending,
  calculateTripSummary,
  formatVnd,
} from '@/domain';
import { CategoryChart } from '@/components/CategoryChart';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { MemberSummaryCard } from '@/components/MemberSummaryCard';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

export function ReportPage() {
  const navigate = useNavigate();
  const trip = useTripStore(selectActiveTrip);
  const categories = useTripStore((s) => s.appData.categories);
  const archiveActiveTrip = useTripStore((s) => s.archiveActiveTrip);
  const { showToast } = useToast();
  const [confirmFinish, setConfirmFinish] = useState(false);

  const summary = useMemo(() => {
    if (!trip) return null;
    return calculateTripSummary(trip);
  }, [trip]);

  const categorySpending = useMemo(() => {
    if (!trip) return [];
    return calculateCategorySpending(trip, categories);
  }, [trip, categories]);

  if (!trip || !summary) return null;

  const hostName = summary.memberSummaries[trip.hostId]?.name ?? 'Chủ xị';

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-nav-clearance">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Báo cáo & Quyết toán</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {trip.name} · Chủ xị: {hostName}
        </p>
      </header>

      {/* Summary metrics */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
          <div className="text-xs font-bold text-muted-foreground">Tổng đã đóng</div>
          <div className="mt-1 text-xl font-extrabold tabular-nums">
            {formatVnd(summary.collected)}
          </div>
        </div>
        <div className="rounded-card border-[3px] border-border bg-card p-4 shadow-card">
          <div className="text-xs font-semibold text-muted-foreground">Quỹ còn lại</div>
          <div
            data-testid="report-remaining-amount"
            className={cn(
              'mt-1 text-xl font-bold tabular-nums',
              summary.remaining < 0 ? 'text-negative' : 'text-foreground',
            )}
          >
            {formatVnd(summary.remaining)}
          </div>
        </div>
      </section>

      {/* Category breakdown chart */}
      <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">Chi tiêu theo hạng mục</h2>
          <span className="rounded-full border-2 border-border bg-pastel-blue px-2.5 py-0.5 text-xs font-bold text-pastel-ink">
            {categorySpending.length} hạng mục có chi
          </span>
        </div>
        <CategoryChart data={categorySpending} />
      </section>

      {/* Settlement list via host */}
      <section className="rounded-card border-[3px] border-border bg-card p-5 shadow-card">
        <h2 className="text-base font-bold">Quyết toán qua chủ xị ({hostName})</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Sau khi hoàn tất các khoản thu/hoàn, chủ xị giữ đúng số dư của mình (
          <span className="font-semibold text-foreground">
            {formatVnd(summary.hostKeptAfterSettlement)}
          </span>
          ).
        </p>

        <div className="mt-3 space-y-2">
          {summary.settlements.length === 0 ? (
            <div className="rounded-tile border-2 border-border bg-surface-subtle px-4 py-3 text-sm text-muted-foreground">
              Chuyến chỉ có mình chủ xị.
            </div>
          ) : (
            summary.settlements.map((item) => (
              <div
                key={item.memberId}
                data-testid={`settlement-${item.memberName}`}
                className="flex items-center justify-between gap-3 rounded-tile border-2 border-tile-border bg-surface-subtle px-4 py-3 text-sm shadow-inset-tile"
              >
                <div className="flex items-center gap-2.5">
                  {item.direction === 'pay_host' ? (
                    <ArrowUp aria-hidden="true" size={18} className="text-negative" />
                  ) : item.direction === 'host_refund' ? (
                    <ArrowDown aria-hidden="true" size={18} className="text-positive" />
                  ) : (
                    <CheckCircle2 aria-hidden="true" size={18} className="text-muted-foreground" />
                  )}
                  <span className="font-semibold">
                    {item.direction === 'pay_host'
                      ? `${item.memberName} trả chủ xị`
                      : item.direction === 'host_refund'
                        ? `Chủ xị hoàn ${item.memberName}`
                        : `${item.memberName} đã cân`}
                  </span>
                </div>
                {item.direction !== 'settled' && (
                  <span
                    className={cn(
                      'font-bold tabular-nums',
                      item.direction === 'pay_host'
                        ? 'text-negative'
                        : 'text-positive',
                    )}
                  >
                    {formatVnd(item.amount)}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Member cards */}
      <section className="space-y-3">
        <h2 className="px-1 text-base font-bold">Chi tiết từng thành viên</h2>
        {summary.orderedMembers.map((member) => (
          <MemberSummaryCard key={member.memberId} member={member} />
        ))}
      </section>

      {/* Finish & archive */}
      <Button
        size="lg"
        className="w-full"
        onClick={() => setConfirmFinish(true)}
      >
        <Archive aria-hidden="true" size={18} />
        <span>KẾT THÚC & LƯU</span>
      </Button>

      <ConfirmDialog
        open={confirmFinish}
        onOpenChange={setConfirmFinish}
        title="Kết thúc & lưu chuyến đi?"
        description="Chuyến đi sẽ được chuyển vào Lịch sử ở chế độ chỉ đọc để lưu trữ và xuất báo cáo. Sau đó bạn có thể tạo chuyến mới."
        confirmLabel="Kết thúc & lưu"
        onConfirm={() => {
          const tripId = trip.id;
          navigate(`/history/${tripId}`, { replace: true });
          window.setTimeout(() => {
            archiveActiveTrip();
            showToast('Đã lưu chuyến đi vào Lịch sử.', 'success');
          }, 0);
        }}
      />
    </div>
  );
}
