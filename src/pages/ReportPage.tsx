import { ArrowDown, ArrowUp, CheckCircle2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  calculateCategorySpending,
  calculateTripSummary,
  formatVnd,
} from '@/domain';
import { CategoryChart } from '@/components/CategoryChart';
import { MemberSummaryCard } from '@/components/MemberSummaryCard';
import { SlideCommit } from '@/components/SlideCommit';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

export function ReportPage() {
  const navigate = useNavigate();
  const trip = useTripStore(selectActiveTrip);
  const categories = useTripStore((s) => s.appData.categories);
  const sliderBoxRef = useRef<HTMLDivElement>(null);
  const finishTimerRef = useRef<number | undefined>(undefined);
  const [sliderWidth, setSliderWidth] = useState(340);

  useEffect(() => {
    const el = sliderBoxRef.current;
    if (!el) return;

    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setSliderWidth(Math.max(260, next));
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => window.clearTimeout(finishTimerRef.current), []);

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
      <div ref={sliderBoxRef} className="w-full pt-1">
        <SlideCommit
          label="Trượt để kết thúc & lưu"
          doneLabel="Đã kết thúc & lưu"
          errorLabel="Không thể lưu"
          width={sliderWidth}
          height={56}
          radius={20}
          holdMs={0}
          trackColor="#2d3748"
          handleColor="#fff9f5"
          successColor="#15803d"
          dangerColor="#c81e1e"
          className="[&>div]:[box-shadow:0_0_0_3px_var(--border),4px_4px_0_0_var(--clay-shadow)]"
          onDone={() => {
            const tripId = trip.id;
            window.clearTimeout(finishTimerRef.current);
            finishTimerRef.current = window.setTimeout(() => {
              navigate(`/history/${tripId}`, {
                replace: true,
                state: { archiveTripId: tripId },
              });
            }, 550);
          }}
        />
      </div>
    </div>
  );
}
