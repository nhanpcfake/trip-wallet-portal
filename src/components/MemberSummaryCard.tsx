import { Crown } from 'lucide-react';
import { type MemberSummary, formatVnd } from '@/domain';
import { cn } from '@/lib/utils';

interface MemberSummaryCardProps {
  member: MemberSummary;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}

export function MemberSummaryCard({
  member,
  actions,
  children,
}: MemberSummaryCardProps) {
  const statusLabel =
    member.balance > 0
      ? 'HOÀN LẠI'
      : member.balance < 0
        ? 'CẦN TRẢ CHỦ XỊ'
        : 'ĐÃ CÂN';

  const statusBadgeClass =
    member.balance > 0
      ? 'border-2 border-border bg-positive-soft text-positive'
      : member.balance < 0
        ? 'border-2 border-border bg-negative-soft text-negative'
        : 'border-2 border-border bg-pastel-lilac text-pastel-ink';

  return (
    <div
      data-testid={`member-card-${member.name}`}
      className={cn(
        'rounded-card border-[3px] border-border bg-card p-4 shadow-card',
        !member.active && 'opacity-80',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-base font-bold">{member.name}</h3>
            {member.isHost && (
              <span className="inline-flex items-center gap-1 rounded-full border-2 border-border bg-pastel-peach px-2.5 py-0.5 text-[11px] font-bold text-pastel-ink">
                <Crown aria-hidden="true" size={12} />
                <span>Chủ xị</span>
              </span>
            )}
            {!member.active && (
              <span className="rounded-full border-2 border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                Đã rút lui
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className={cn(
                'inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide',
                statusBadgeClass,
              )}
            >
              {statusLabel}
            </span>
          </div>
        </div>

        <div
          className={cn(
            'text-right text-lg font-bold tabular-nums',
            member.balance > 0
              ? 'text-positive'
              : member.balance < 0
                ? 'text-negative'
                : 'text-foreground',
          )}
        >
          {formatVnd(member.balance)}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-tile border-2 border-tile-border bg-surface-subtle px-3 py-2 shadow-inset-tile">
          <div className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
            ĐÃ ĐÓNG
          </div>
          <div className="mt-0.5 font-bold tabular-nums">
            {formatVnd(member.deposited)}
          </div>
        </div>
        <div className="rounded-tile border-2 border-tile-border bg-surface-subtle px-3 py-2 shadow-inset-tile">
          <div className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
            TIÊU CHUNG
          </div>
          <div className="mt-0.5 font-bold tabular-nums">
            {formatVnd(member.shared)}
          </div>
        </div>
        <div className="rounded-tile border-2 border-tile-border bg-surface-subtle px-3 py-2 shadow-inset-tile">
          <div className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
            SÀI RIÊNG
          </div>
          <div className="mt-0.5 font-bold tabular-nums">
            {formatVnd(member.personal)}
          </div>
        </div>
      </div>

      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
      {children}
    </div>
  );
}
