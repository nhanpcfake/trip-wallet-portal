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
import { useDesktop } from '@/lib/useDesktop';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

function SpendingChart({ trip }: { trip: Trip }) {
  const categories = useTripStore((s) => s.appData.categories);
  const data = useMemo(() => calculateCategorySpending(trip, categories), [trip, categories]);
  return <CategoryChart data={data} />;
}

interface ReportSectionProps {
  title: string;
  children: ReactNode;
}

function DesktopSection({ title, children }: ReportSectionProps) {
  return (
    <section className="rounded-card border-[3px] border-border bg-card px-5 shadow-card">
      <h2 className="py-4 text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

function MobileSection({ title, children }: ReportSectionProps) {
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
  const desktop = useDesktop();
  const ReportSection = desktop ? DesktopSection : MobileSection;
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

  const settlement = (
    <section className="space-y-3 rounded-card border-[3px] border-border bg-card p-4 shadow-card lg:p-5">
      <h2 className="text-base font-bold">Quyết toán</h2>
      <SettlementList members={summary.orderedMembers} />
      <SettlementShare trip={trip} />
    </section>
  );

  const members = (
    <ReportSection title={`Chi tiết từng thành viên (${summary.orderedMembers.length})`}>
      <MemberSummaryList members={summary.orderedMembers} />
    </ReportSection>
  );

  const chart = (
    <ReportSection title="Chi tiêu theo hạng mục">
      <div className="pb-4">
        <SpendingChart trip={trip} />
      </div>
    </ReportSection>
  );

  return (
    <div className="mx-auto flex max-w-app flex-col gap-3 px-4 pt-4 pb-nav-clearance lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-5 lg:px-8 lg:pt-5 lg:[@media(min-height:840px)]:pt-8">
      <header className="wrap-anywhere lg:self-center">
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Báo cáo & Quyết toán</h1>
        <p className="mt-0.5 text-xs text-muted-foreground lg:text-sm">
          {trip.name} · Chủ xị: {hostName}
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 rounded-card border-[3px] border-border bg-card p-4 shadow-card lg:col-span-2 lg:grid-cols-3 lg:gap-5 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
        {[
          { label: 'Tổng đã chi', amount: summary.totalSpent, color: 'lg:bg-pastel-peach' },
          { label: 'Quỹ còn lại', amount: summary.remaining, color: 'lg:bg-pastel-mint', remaining: true },
          { label: 'Tổng đã đóng', amount: summary.collected, color: 'lg:bg-pastel-blue', collected: true },
        ].map(({ label, amount, color, remaining, collected }) => (
          <div key={label} className={cn(
            'text-xs text-muted-foreground wrap-anywhere lg:rounded-card lg:border-[3px] lg:border-border lg:px-5 lg:py-4 lg:font-semibold lg:text-pastel-ink lg:shadow-card',
            collected ? 'max-lg:col-span-2 max-lg:border-t max-lg:border-border-subtle max-lg:pt-2 lg:order-first' : 'font-semibold',
            color,
          )}>
            {label}{' '}
            <strong
              data-testid={remaining ? 'report-remaining-amount' : undefined}
              className={cn(
                'font-bold tabular-nums lg:mt-1 lg:block lg:text-2xl',
                collected ? 'max-lg:text-foreground' : 'mt-1 block text-lg text-foreground lg:text-pastel-ink',
                remaining && amount < 0 && 'text-negative lg:text-red-900',
              )}
            >
              {formatVnd(amount)}
            </strong>
          </div>
        ))}
      </section>

      {desktop ? (
        <>
          <div className="min-w-0 space-y-5">
            {settlement}
            {members}
          </div>
          <div className="min-w-0">{chart}</div>
        </>
      ) : (
        <>
          {settlement}
          {chart}
          {members}
        </>
      )}
      <div ref={sliderBoxRef} className="w-full pt-1 lg:col-start-2 lg:row-start-1 lg:max-w-sm lg:justify-self-end lg:self-center lg:pt-0">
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
