import { Crown } from 'lucide-react';
import { formatVnd, settlementAction, type MemberSummary } from '@/domain';
import { cn } from '@/lib/utils';

const breakdown = [
  ['deposited', 'Đã đóng'],
  ['shared', 'Chi chung'],
  ['personal', 'Chi riêng'],
] as const;

export function MemberSummaryList({ members }: { members: MemberSummary[] }) {
  return (
    <ul className="divide-y divide-border-subtle border-t border-border-subtle">
      {members.map(member => (
        <li key={member.memberId} data-testid={`member-card-${member.name}`} className="space-y-2 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0 wrap-anywhere">
              <span className="font-bold">{member.name}</span>
              {member.isHost && (
                <span className="ml-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Crown size={14} aria-hidden="true" className="text-warning" />
                </span>
              )}
              {!member.active && <span className="ml-1.5 text-xs text-muted-foreground">Đã rút lui</span>}
            </div>
            <div className={cn('max-w-[65%] shrink-0 text-right font-bold tabular-nums wrap-anywhere',
              member.balance > 0 ? 'text-positive' : member.balance < 0 ? 'text-negative' : 'text-muted-foreground')}>
              <span className="inline-block text-xs first-letter:uppercase">{settlementAction(member)}</span>
              {member.balance !== 0 && <> {formatVnd(Math.abs(member.balance))}</>}
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-1 text-xs max-[365px]:text-[11px]">
            {breakdown.map(([key, label]) => (
              <div key={key} className="min-w-0 text-center first:text-left last:text-right">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular-nums tracking-tight wrap-anywhere">{formatVnd(member[key])}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}
