import { lazy, Suspense, useMemo, useState } from 'react';
import { formatVnd, type Trip } from '@/domain';
import { spendingByPlace } from '@/domain/places';

const VisitMap = lazy(() => import('./VisitMap'));

export function VisitSummary({ trip }: { trip: Trip }) {
  const rows = useMemo(() => spendingByPlace(trip), [trip]);
  const [selected, select] = useState<number | null>(null);
  if (!rows.length) return null;

  return (
    <section className="space-y-3 rounded-card border-[3px] border-border bg-card p-4 shadow-card lg:col-span-2 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-x-6 lg:gap-y-3 lg:space-y-0">
      <h2 className="font-bold">Bản đồ kỷ niệm</h2>
      <div className="lg:col-start-1 lg:row-start-2">
        <Suspense fallback={<div className="h-60">Đang tải bản đồ…</div>}>
          <VisitMap rows={rows} selected={selected} select={select} />
        </Suspense>
      </div>
      <h3 className="text-sm font-bold lg:col-start-2 lg:row-start-1">Nơi đã ghé · {rows.length}</h3>
      <div className="space-y-2 lg:max-h-60 lg:overflow-y-auto">
        {rows.map(({ place, amount }, index) => {
          const [name, ...address] = place.name.split(', ');
          return (
            <button key={place.id} type="button" aria-pressed={selected === index}
              onClick={() => select(selected === index ? null : index)}
              className="flex min-h-11 w-full items-center gap-2 rounded-tile p-2 text-left text-sm hover:bg-surface-subtle aria-pressed:bg-pastel-blue/40">
              <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-border bg-primary font-bold text-primary-foreground">{index + 1}</span>
              <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{name}
                <span className="block truncate text-xs font-normal text-muted-foreground">{address.join(', ')}</span>
              </span>
              <strong className="tabular-nums">{formatVnd(amount)}</strong>
            </button>
          );
        })}
      </div>
      {trip.expenses.some(e => !e.place) && (
        <p className="text-xs text-muted-foreground lg:col-span-2">Chỉ cộng các hóa đơn đã gắn địa điểm.</p>
      )}
    </section>
  );
}
