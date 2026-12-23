import { Chip } from './ui/chip';
import { ChevronDown } from 'lucide-react';
import { formatVnd, groupSettlements, type MemberSummary } from '@/domain';
import { cn } from '@/lib/utils';

export function SettlementList({ members }: { members: MemberSummary[] }) {
  const { groups, settled } = groupSettlements(members);
  return (
    <div className="space-y-3 text-sm">
      {groups.length === 0 && (
        <p>Cả nhóm đã cân. Không cần chuyển tiền.</p>
      )}
      {groups.map(group => (
        <div key={group.direction}>
          <div className={cn('flex items-center justify-between gap-2 rounded-tile px-3 py-2 font-bold text-pastel-ink',
            group.direction === 'contribute' ? 'bg-pastel-peach' : 'bg-pastel-mint')}>
            <span className="min-w-0 wrap-anywhere">{group.title}</span>
            <span className="max-w-[50%] text-right tabular-nums wrap-anywhere">{formatVnd(group.total)}</span>
          </div>
          <ul className="divide-y divide-border-subtle px-3">
            {group.members.map(item => (
              <li key={item.memberId} data-testid={'settlement-' + item.memberName}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
                <span className="min-w-0 wrap-anywhere">{item.memberName}</span>{' '}
                <span className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5">
                  <Chip tone={group.direction === 'contribute' ? 'negative' : 'positive'}>{item.action}</Chip>{' '}
                  <strong className="text-right tabular-nums wrap-anywhere">{formatVnd(item.amount)}</strong>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {settled.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold text-muted-foreground">
            <Chip>Đã cân ({settled.length})</Chip> <ChevronDown size={16} className="group-open:rotate-180" />
          </summary>
          <p className="wrap-anywhere">{settled.map(item => item.name).join(', ')}</p>
        </details>
      )}
    </div>
  );
}
