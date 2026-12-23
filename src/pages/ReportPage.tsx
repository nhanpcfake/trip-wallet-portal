import { SettlementList } from '@/components/SettlementList';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { ExpandPanel } from '@/components/ui/expand-panel';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  type Trip,
  calculateCategorySpending,
  calculateTripSummary,
  formatVnd,
} from '@/domain';
import { SettlementShare } from '@/components/ShareActions';
import { CategoryChart } from '@/components/CategoryChart';
import { MemberSummaryList } from '@/components/MemberSummaryList';
import { SlideCommit } from '@/components/SlideCommit';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

function SpendingChart({ trip }: { trip: Trip }) {
  const categories = useTripStore((s) => s.appData.categories);
  const data = useMemo(() => calculateCategorySpending(trip, categories), [trip, categories]);
  return <CategoryChart data={data} />;
}

function ReportSection({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-panel border-2 border-border bg-card shadow-surface">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="flex min-h-12 w-full items-center justify-between gap-2 rounded-panel px-4 text-left text-sm font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {title}
        <ChevronDown
          aria-hidden="true"
          size={18}
          className={cn('shrink-0 transition-transform duration-200 ease-out', open && 'rotate-180')}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <ExpandPanel>
            <div className="px-4">{children}</div>
          </ExpandPanel>
        )}
      </AnimatePresence>
    </section>
  );
}

export function ReportPage() {
  const navigate = useNavigate();
  const trip = useTripStore(selectActiveTrip);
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

  if (!trip || !summary) return null;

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
        <SettlementList members={summary.orderedMembers} />
        <SettlementShare trip={trip} />
      </section>

      <ReportSection title="Chi tiêu theo hạng mục">
        <div className="pb-4">
          <SpendingChart trip={trip} />
        </div>
      </ReportSection>

      <ReportSection title={`Chi tiết từng thành viên (${summary.orderedMembers.length})`}>
        <MemberSummaryList members={summary.orderedMembers} />
      </ReportSection>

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
