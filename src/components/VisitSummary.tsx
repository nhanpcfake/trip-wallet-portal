import { lazy, Suspense, useMemo, useState } from 'react';
import { formatVnd, type Trip } from '@/domain';
import { spendingByPlace } from '@/domain/places';

const VisitMap = lazy(() => import('./VisitMap'));

export function VisitSummary({ trip }: { trip: Trip }) {
  const rows = useMemo(() => spendingByPlace(trip), [trip]);
  const [selected, select] = useState<number | null>(null);
  if (!rows.length) return null;

  return (
    <section className="space-y-3 rounded-card border-[3px] border-border bg-card p-4 shadow-card">
      <h2 className="font-bold">Bản đồ kỷ niệm</h2>
      <Suspense fallback={<div className="h-60">Đang tải bản đồ…</div>}>
        <VisitMap rows={rows} selected={selected} select={select} />
      </Suspense>
      <h3 className="text-sm font-bold">Nơi đã ghé · {rows.length}</h3>
      <div className="space-y-2">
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
        <p className="text-xs text-muted-foreground">Chỉ cộng các hóa đơn đã gắn địa điểm.</p>
      )}
    </section>
  );
}
