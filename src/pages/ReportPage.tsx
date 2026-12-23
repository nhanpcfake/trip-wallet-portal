import { ArrowDown, ArrowUp, CheckCircle2, ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  calculateCategorySpending,
  calculateTripSummary,
  formatSettlementLabel,
  groupSettlements,
  formatVnd,
} from '@/domain';
import { SettlementShare } from '@/components/ShareActions';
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
  const [chartOpen, setChartOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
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
    if (!trip || !chartOpen) return [];
    return calculateCategorySpending(trip, categories);
  }, [trip, categories, chartOpen]);

  if (!trip || !summary) return null;

  const { transfers, settled } = groupSettlements(summary.settlements);
  const hostName = summary.memberSummaries[trip.hostId]?.name ?? 'Chủ xị';

  return (
    <div className="mx-auto max-w-app space-y-3 px-4 pt-4 pb-nav-clearance">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Báo cáo & Quyết toán</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {trip.name} · Chủ xị: {hostName}
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 rounded-card border-[3px] border-border bg-card p-4 shadow-card">
        <div>
          <div className="text-xs font-semibold text-muted-foreground">Tổng đã chi</div>
          <div className="mt-1 text-lg font-bold tabular-nums wrap-anywhere">{formatVnd(summary.totalSpent)}</div>
        </div>
        <div>
          <div className="text-xs font-semibold text-muted-foreground">Quỹ còn lại</div>
          <div data-testid="report-remaining-amount" className={cn(
            'mt-1 text-lg font-bold tabular-nums wrap-anywhere', summary.remaining < 0 && 'text-negative',
          )}>
            {formatVnd(summary.remaining)}
          </div>
        </div>
        <p className="col-span-2 border-t border-border-subtle pt-2 text-xs text-muted-foreground">
          Tổng đã đóng <strong className="text-foreground">{formatVnd(summary.collected)}</strong>
        </p>
      </section>

      <section className="space-y-3 rounded-card border-[3px] border-border bg-card p-4 shadow-card">
        <h2 className="text-base font-bold">Quyết toán</h2>
        {transfers.length === 0 && (
          <p className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="shrink-0 text-positive" size={18} />
            {settled.length ? 'Cả nhóm đã cân. Không cần chuyển tiền.' : 'Chuyến chỉ có mình chủ xị.'}
          </p>
        )}
        {transfers.map(item => {
          const paying = item.direction === 'pay_host';
          const Icon = paying ? ArrowUp : ArrowDown;
          return (
            <div key={item.memberId} data-testid={'settlement-' + item.memberName}
              className="flex items-center gap-2 text-sm">
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full border-2 border-border',
                paying ? 'bg-negative-soft text-negative' : 'bg-positive-soft text-positive')}>
                <Icon size={16} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{formatSettlementLabel(item, hostName)}</span>
              <strong className={cn('max-w-[48%] text-right tabular-nums wrap-anywhere',
                paying ? 'text-negative' : 'text-positive')}>{formatVnd(item.amount)}</strong>
            </div>
          );
        })}
        {settled.length > 0 && (
          <details className="group text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold text-muted-foreground">
              Đã cân ({settled.length}) <ChevronDown size={16} className="group-open:rotate-180" />
            </summary>
            <p className="wrap-anywhere">{settled.map(item => item.memberName).join(', ')}</p>
          </details>
        )}
        <p className="border-t border-border-subtle pt-3 text-xs text-muted-foreground wrap-anywhere">
          Số dư của {hostName} sau quyết toán <strong className="text-foreground">{formatVnd(summary.hostKeptAfterSettlement)}</strong>
        </p>
        <SettlementShare trip={trip} />
      </section>

      <details onToggle={event => setChartOpen(event.currentTarget.open)} className="group rounded-panel border-2 border-border bg-card px-4 shadow-surface open:pb-4">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 text-sm font-bold">
          Chi tiêu theo hạng mục
          <ChevronDown size={18} className="group-open:rotate-180" />
        </summary>
        {chartOpen && <CategoryChart data={categorySpending} />}
      </details>

      <details onToggle={event => setMembersOpen(event.currentTarget.open)} className="group space-y-3">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-panel border-2 border-border bg-card px-4 text-sm font-bold shadow-surface">
          Chi tiết từng thành viên ({summary.orderedMembers.length})
          <ChevronDown size={18} className="group-open:rotate-180" />
        </summary>
        {membersOpen && summary.orderedMembers.map(member => (
          <MemberSummaryCard key={member.memberId} member={member} />
        ))}
      </details>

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
