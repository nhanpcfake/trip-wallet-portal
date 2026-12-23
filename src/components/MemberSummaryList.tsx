import { Chip } from './ui/chip';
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
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 wrap-anywhere">
              <span className="min-w-0 font-bold">{member.name}</span>
              {member.isHost && (
                <span className="inline-flex">
                  <Crown size={14} aria-hidden="true" className="text-warning" />
                </span>
              )}
              {!member.active && <Chip>Đã rút lui</Chip>}
            </div>
            <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5">
              <Chip tone={member.balance > 0 ? 'positive' : member.balance < 0 ? 'negative' : 'neutral'}>
                {settlementAction(member)}
              </Chip>
              {member.balance !== 0 && (
                <strong className={cn('text-right tabular-nums wrap-anywhere',
                  member.balance > 0 ? 'text-positive' : 'text-negative')}>
                  {formatVnd(Math.abs(member.balance))}
                </strong>
              )}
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
