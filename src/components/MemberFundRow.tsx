import { AnimatePresence } from 'motion/react';
import { ExpandPanel } from './ui/expand-panel';
import { Chip } from './ui/chip';
import { ChevronDown, Crown, Ellipsis, History, PiggyBank, ShoppingBag } from 'lucide-react';
import { type FundEntry, type MemberSummary, formatDateDDMMYYYY, formatVnd } from '@/domain';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

interface MemberFundRowProps {
  member: MemberSummary;
  expanded: boolean;
  entries: FundEntry[];
  historyOpen: boolean;
  onToggle: () => void;
  onHistory: () => void;
  onManage: () => void;
  onFund: (type: FundEntry['type'], entry?: FundEntry) => void;
}

export function MemberFundRow({
  member, expanded, entries, historyOpen, onToggle, onHistory, onManage, onFund,
}: MemberFundRowProps) {
  const { memberId, name, active, isHost, balance } = member;
  const label = !active ? 'Đã rút lui' : isHost ? 'Chủ xị'
    : balance === 0 ? 'Đã cân' : balance > 0 ? 'Còn dư' : 'Còn thiếu';

  return (
    <section className="rounded-panel border-[3px] border-border bg-card shadow-card">
      <button
        type="button"
        id={'member-' + memberId}
        data-testid={'member-card-' + name}
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex min-h-16 w-full scroll-mt-4 items-center gap-2 rounded-panel px-3 py-2 text-left outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn(
          'grid size-10 shrink-0 place-items-center rounded-full border-2 border-border text-base font-bold text-pastel-ink',
          isHost ? 'bg-pastel-peach' : active ? 'bg-pastel-blue' : 'bg-pastel-lilac',
        )}>
          {isHost ? <Crown aria-label="Chủ xị" size={19} /> : Array.from(name)[0]?.toLocaleUpperCase('vi-VN')}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{name}</span>
          <Chip tone={!active || isHost || !balance ? 'neutral' : balance > 0 ? 'positive' : 'negative'}>
            {label}
          </Chip>
        </span>
        <span className={cn(
          'max-w-[52%] text-right text-sm font-bold tabular-nums wrap-anywhere',
          balance > 0 && 'text-positive', balance < 0 && 'text-negative',
        )}>
          {balance > 0 && '+'}{formatVnd(balance)}
        </span>
        <ChevronDown size={17} className={cn('shrink-0 transition-transform duration-200 ease-out', expanded && 'rotate-180')} />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <ExpandPanel>
            <div className="px-3 pb-2 pt-1">
              <div className="flex gap-2">
                <Button className="min-w-0 flex-1 px-1 text-xs" onClick={() => onFund('deposit')}>
                  <PiggyBank size={16} /> Đóng thêm
                </Button>
                <Button variant="secondary" className="min-w-0 flex-1 px-1 text-xs" onClick={() => onFund('personal')}>
                  <ShoppingBag size={16} /> Chi riêng
                </Button>
                <Button variant="outline" className="size-11 p-0" aria-label={'Quản lý ' + name} onClick={onManage}>
                  <Ellipsis size={18} />
                </Button>
              </div>
              <dl className="my-3 grid grid-cols-3 gap-1 border-b border-border-subtle pb-3 pt-1 text-xs">
                {([
                  ['Đã đóng', member.deposited],
                  ['Chi chung', member.shared],
                  ['Chi riêng', member.personal],
                ] as const).map(([title, amount]) => (
                  <div key={title}>
                    <dt className="text-muted-foreground">{title}</dt>
                    <dd className="mt-1 font-bold tabular-nums wrap-anywhere">{formatVnd(amount)}</dd>
                  </div>
                ))}
              </dl>
              {entries.length ? (
                <button type="button" aria-expanded={historyOpen} onClick={onHistory}
                  className="flex min-h-11 w-full items-center gap-2 text-left text-xs font-semibold">
                  <History size={16} />
                  <span className="flex-1">Lịch sử quỹ ({entries.length})</span>
                  <ChevronDown size={16} className={cn('transition-transform duration-200 ease-out', historyOpen && 'rotate-180')} />
                </button>
              ) : <p className="pb-2 text-xs text-muted-foreground">Chưa có giao dịch quỹ.</p>}
              <AnimatePresence initial={false}>
                {historyOpen && entries.length > 0 && (
                  <ExpandPanel>
                    <div className="space-y-3 px-0.5 pt-3 pb-0.5">
                      {entries.map(entry => {
                        const deposit = entry.type === 'deposit';
                        const title = entry.description.trim() || (deposit ? 'Đóng quỹ' : 'Chi riêng');
                        return (
                          <button key={entry.id} type="button" id={'entry-' + entry.id}
                            onClick={() => onFund(entry.type, entry)}
                            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3 py-2 text-left text-xs focus:ring-2 focus:ring-ring">
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{title}</span>
                              <span className="text-muted-foreground">{formatDateDDMMYYYY(entry.date)}</span>
                            </span>
                            <span className={cn('font-bold tabular-nums', deposit ? 'text-positive' : 'text-negative')}>
                              {deposit ? '+' : '-'}{formatVnd(entry.amount)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </ExpandPanel>
                )}
              </AnimatePresence>
            </div>
          </ExpandPanel>
        )}
      </AnimatePresence>
    </section>
  );
}
