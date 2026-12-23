import { amountInputProps } from '@/components/ui/amountInput';
import {
  ArrowLeft,
  Pencil,
  UserMinus,
  Undo2,
  StickyNote,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  type FundEntry,
  type MemberSummary,
  calculateTripSummary,
  canDeleteMemberFromTrip,
  formatDateDDMMYYYY,
  formatEntryVnd,
  formatVnd,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { MemberFundRow } from '@/components/MemberFundRow';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DateInput } from '@/components/ui/date-input';
import { Input } from '@/components/ui/input';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

export function MembersPage() {
  const trip = useTripStore(selectActiveTrip);
  const [params] = useSearchParams();
  const memberId = params.get('member');
  const entryId = params.get('entry');
  const [expandedId, setExpandedId] = useState(memberId);
  const [historyOpen, setHistoryOpen] = useState(Boolean(entryId));
  useLayoutEffect(() => {
    if (!memberId) return;
    const target = (entryId && document.getElementById('entry-' + entryId))
      || document.getElementById('member-' + memberId);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: entryId ? 'center' : 'start' });
  }, [memberId, entryId]);
  const addMember = useTripStore((s) => s.addMember);
  const renameMember = useTripStore((s) => s.renameMember);
  const toggleMemberActive = useTripStore((s) => s.toggleMemberActive);
  const deleteMember = useTripStore((s) => s.deleteMember);
  const addFundEntry = useTripStore((s) => s.addFundEntry);
  const updateFundEntry = useTripStore((s) => s.updateFundEntry);
  const deleteFundEntry = useTripStore((s) => s.deleteFundEntry);
  const { showToast } = useToast();

  // Add member dialog
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDepositRaw, setNewDepositRaw] = useState('');

  // Rename dialog
  const [renamingMember, setRenamingMember] = useState<MemberSummary | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [managingId, setManagingId] = useState<string | null>(null);
  const [undo, setUndo] = useState<MemberSummary | null>(null);
  const [showNote, setShowNote] = useState(false);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 8000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  // Delete member confirm
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<MemberSummary | null>(null);

  // Fund entry dialog (add or edit)
  const [fundModal, setFundModal] = useState<{
    member: MemberSummary;
    type: 'deposit' | 'personal';
    editing: FundEntry | null;
  } | null>(null);
  const [fundAmountRaw, setFundAmountRaw] = useState('');
  const [fundDescription, setFundDescription] = useState('');
  const [fundDateStr, setFundDateStr] = useState('');

  // Delete fund entry confirm
  const [deleteEntryTarget, setDeleteEntryTarget] = useState<FundEntry | null>(null);

  const summary = useMemo(() => {
    if (!trip) return null;
    return calculateTripSummary(trip);
  }, [trip]);

  if (!trip || !summary) return null;

  const managing = managingId ? summary.memberSummaries[managingId] : null;
  const deletion = managing && canDeleteMemberFromTrip(trip, managing.memberId);
  const lastActive = managing?.active && trip.members.filter(m => m.active).length === 1;
  const changed = undo && summary.memberSummaries[undo.memberId];
  const entries = trip.fundEntries.filter(entry => entry.memberId === expandedId)
    .sort((a, b) => b.date - a.date);

  const changeParticipation = (member: MemberSummary, reverting = false) => {
    try {
      toggleMemberActive(member.memberId);
      setUndo(reverting ? null : member);
      setManagingId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể đổi trạng thái.', 'error');
    }
  };

  const openAddMember = () => {
    setNewName('');
    setNewDepositRaw(String(trip.contributionPerPerson));
    setAddOpen(true);
  };

  const handleAddMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const deposit = newDepositRaw.trim() === '' ? 0 : Number(newDepositRaw.replace(/\D/g, ''));
    try {
      addMember(newName, deposit);
      setAddOpen(false);
      showToast(`Đã thêm thành viên "${newName.trim()}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể thêm thành viên.', 'error');
    }
  };

  const openFundDialog = (
    member: MemberSummary,
    type: 'deposit' | 'personal',
    editing: FundEntry | null = null,
  ) => {
    setFundModal({ member, type, editing });
    setShowNote(Boolean(editing?.description));
    if (editing) {
      setFundAmountRaw(String(editing.amount));
      setFundDescription(editing.description);
      setFundDateStr(formatDateDDMMYYYY(editing.date));
    } else {
      setFundAmountRaw(type === 'deposit' ? String(trip.contributionPerPerson) : '');
      setFundDescription('');
      setFundDateStr(formatDateDDMMYYYY(Date.now()));
    }
  };

  const handleFundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundModal) return;
    const amount = Number(fundAmountRaw.replace(/\D/g, ''));
    const parsedDate = parseStrictDateDDMMYYYY(fundDateStr);
    if (parsedDate === null) {
      showToast('Ngày không hợp lệ (DD/MM/YYYY).', 'error');
      return;
    }

    let finalDate = parsedDate;
    const refDate = fundModal.editing ? fundModal.editing.date : Date.now();
    if (formatDateDDMMYYYY(refDate) === fundDateStr) {
      finalDate = refDate;
    }

    try {
      if (fundModal.editing) {
        updateFundEntry({
          ...fundModal.editing,
          amount,
          description: fundDescription.trim(),
          date: finalDate,
        });
        showToast('Đã cập nhật khoản quỹ.', 'success');
      } else {
        addFundEntry({
          memberId: fundModal.member.memberId,
          type: fundModal.type,
          amount,
          description: fundDescription.trim(),
          date: finalDate,
        });
        showToast(
          fundModal.type === 'deposit' ? 'Đã ghi nhận đóng thêm.' : 'Đã ghi nhận chi riêng.',
          'success',
        );
      }
      setFundModal(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu giao dịch.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-app space-y-4 px-4 pt-4 pb-16">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to="/"
            aria-label="Quay lại trang chủ"
            className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-border bg-card shadow-surface clay-press-surface outline-none hover:bg-pastel-blue/40 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft aria-hidden="true" size={20} />
          </Link>
          <div>
            <h1 className="text-xl font-bold">Thành viên & Quỹ</h1>
            <p className="text-xs text-muted-foreground">
              {trip.members.length} thành viên · Quỹ còn {formatVnd(summary.remaining)}
            </p>
          </div>
        </div>

        <Button className="px-3" onClick={openAddMember}>
          <UserPlus aria-hidden="true" size={18} />
          <span>Thêm</span>
        </Button>
      </header>

      <div className="space-y-3">
        {summary.orderedMembers.map(member => (
          <MemberFundRow
            key={member.memberId}
            member={member}
            expanded={expandedId === member.memberId}
            entries={entries}
            historyOpen={historyOpen}
            onToggle={() => {
              setExpandedId(expandedId === member.memberId ? null : member.memberId);
              setHistoryOpen(false);
            }}
            onHistory={() => setHistoryOpen(open => !open)}
            onManage={() => setManagingId(member.memberId)}
            onFund={(type, entry) => openFundDialog(member, type, entry)}
          />
        ))}
      </div>

      {changed && undo && changed.active !== undo.active && (
        <div role="status" className="sticky bottom-4 flex items-center justify-between gap-2 rounded-panel border-2 border-border bg-card px-3 py-2 text-sm shadow-floating">
          <span className="min-w-0 wrap-anywhere">{changed.name} đã {changed.active ? 'tham gia lại' : 'rút lui'}.</span>
          <Button variant="outline" className="px-3" onClick={() => changeParticipation(changed, true)}>
            <Undo2 size={16} /> Hoàn tác
          </Button>
        </div>
      )}

      <Dialog open={Boolean(managing)} onOpenChange={open => { if (!open) setManagingId(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          {managing && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8 wrap-anywhere">{managing.name}</DialogTitle>
                <DialogDescription>
                  {lastActive ? 'Cần ít nhất một người đang tham gia.' : managing.active
                    ? 'Rút lui sẽ bỏ chọn người này trong hóa đơn mới. Số dư và các hóa đơn cũ vẫn được giữ.'
                    : 'Tham gia lại sẽ tự chọn người này trong hóa đơn mới.'}
                </DialogDescription>
              </DialogHeader>
              <Button variant="outline" onClick={() => {
                setManagingId(null);
                setRenamingMember(managing);
                setRenameValue(managing.name);
              }}>
                <Pencil size={16} /> Đổi tên
              </Button>
              <Button variant="outline" disabled={lastActive} onClick={() => changeParticipation(managing)}>
                {managing.active ? <UserMinus size={16} /> : <UserPlus size={16} />}
                {managing.active ? 'Rút lui' : 'Tham gia lại'}
              </Button>
              {deletion?.ok ? (
                <Button variant="ghost" className="text-negative" onClick={() => {
                  setManagingId(null);
                  setDeleteMemberTarget(managing);
                }}>
                  <Trash2 size={16} /> Xóa thành viên
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">{deletion?.reason}</p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Member Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Thêm thành viên mới</DialogTitle>
            <DialogDescription>
              Thành viên mới không ảnh hưởng đến các hóa đơn đã chia trước đó.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddMemberSubmit} className="space-y-3">
            <div>
              <label htmlFor="new-member-name" className="mb-1 block text-xs font-semibold">
                Tên thành viên *
              </label>
              <Input
                id="new-member-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ví dụ: Dũng"
                required
              />
            </div>
            <div>
              <label htmlFor="new-member-deposit" className="mb-1 block text-xs font-semibold">
                Số tiền đóng ban đầu
              </label>
              <Input
                id="new-member-deposit"
                {...amountInputProps(newDepositRaw, setNewDepositRaw)}
                placeholder="0"
                className="font-semibold tabular-nums"
              />
              <button type="button" className="min-h-11 text-xs font-semibold text-primary"
                onClick={() => setNewDepositRaw(Number(newDepositRaw) ? '0' : String(trip.contributionPerPerson))}>
                {Number(newDepositRaw) ? 'Chưa đóng quỹ' : 'Dùng mức đóng ' + formatEntryVnd(trip.contributionPerPerson)}
              </button>
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
                Hủy
              </Button>
              <Button type="submit">Thêm thành viên</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rename Member Dialog */}
      <Dialog
        open={renamingMember !== null}
        onOpenChange={(open) => {
          if (!open) setRenamingMember(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Đổi tên thành viên</DialogTitle>
            <DialogDescription>
              Mọi hóa đơn và giao dịch trước đó sẽ tự động cập nhật theo tên mới.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!renamingMember) return;
              try {
                renameMember(renamingMember.memberId, renameValue);
                setRenamingMember(null);
                showToast('Đã đổi tên thành viên.', 'success');
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Không thể đổi tên.', 'error');
              }
            }}
            className="space-y-3"
          >
            <Input
              type="text"
              aria-label="Tên mới"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              required
            />
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setRenamingMember(null)}>
                Hủy
              </Button>
              <Button type="submit">Lưu tên</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add or edit a fund transaction */}
      <Dialog
        open={fundModal !== null}
        onOpenChange={(open) => {
          if (!open) setFundModal(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="pr-7 text-lg font-bold wrap-anywhere">
              {fundModal?.editing
                ? fundModal.type === 'deposit'
                  ? 'Sửa khoản đóng quỹ'
                  : 'Sửa khoản chi riêng'
                : fundModal?.type === 'deposit'
                  ? `Đóng thêm · ${fundModal.member.name}`
                  : `Chi riêng · ${fundModal?.member.name ?? ''}`}
            </DialogTitle>
            <DialogDescription>
              {fundModal?.type === 'deposit'
                ? 'Tăng tổng quỹ và số dư của thành viên này.'
                : 'Lấy tiền quỹ chi riêng cho một người. Quỹ và số dư của người đó cùng giảm.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFundSubmit} className="space-y-3">
            <div>
              <label htmlFor="fund-amount" className="mb-1 block text-xs font-semibold">
                Số tiền (VNĐ) *
              </label>
              <Input
                id="fund-amount"
                autoFocus
                onFocus={event => event.currentTarget.select()}
                {...amountInputProps(fundAmountRaw, setFundAmountRaw)}
                placeholder="Ví dụ: 500,000"
                required
                className="font-semibold tabular-nums"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button variant="ghost" className="px-2 text-xs" aria-expanded={showNote}
                onClick={() => setShowNote(value => !value)}>
                <StickyNote size={16} /> Ghi chú
              </Button>
              <div className="flex items-center gap-2 text-sm font-semibold">
                {fundDateStr === formatDateDDMMYYYY(Date.now()) ? 'Hôm nay' : fundDateStr}
                <DateInput compact value={fundDateStr} onChange={setFundDateStr} />
              </div>
            </div>
            {showNote && (
              <Input aria-label="Ghi chú giao dịch" autoFocus={!fundModal?.editing?.description} maxLength={50}
                value={fundDescription} onChange={e => setFundDescription(e.target.value)}
                placeholder="Ghi chú (tùy chọn)" />
            )}
            <div className="flex gap-2">
              {fundModal?.editing && (
                <Button variant="outline" aria-label="Xóa khoản này" className="size-11 p-0 text-negative"
                  onClick={() => setDeleteEntryTarget(fundModal.editing)}>
                  <Trash2 size={18} />
                </Button>
              )}
              <Button type="submit" className="min-w-0 flex-1 px-2 text-sm" disabled={!Number(fundAmountRaw)}>
                {fundModal?.editing ? 'Cập nhật' : 'Lưu'} {Number(fundAmountRaw) > 0 && formatEntryVnd(Number(fundAmountRaw))}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Member */}
      <ConfirmDialog
        open={deleteMemberTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteMemberTarget(null);
        }}
        title={`Xóa thành viên ${deleteMemberTarget?.name ?? ''}?`}
        description="Thành viên chưa có bất kỳ hóa đơn hay giao dịch quỹ nào sẽ bị xóa khỏi chuyến đi."
        confirmLabel="Xóa thành viên"
        destructive
        onConfirm={() => {
          if (!deleteMemberTarget) return;
          try {
            deleteMember(deleteMemberTarget.memberId);
            showToast(`Đã xóa "${deleteMemberTarget.name}".`, 'success');
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Không thể xóa thành viên.',
              'error',
            );
          }
          setDeleteMemberTarget(null);
        }}
      />

      {/* Confirm Delete Fund Entry */}
      <ConfirmDialog
        open={deleteEntryTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteEntryTarget(null);
        }}
        title="Xóa giao dịch quỹ này?"
        description={
          deleteEntryTarget
            ? `Khoản ${deleteEntryTarget.type === 'deposit' ? 'đóng quỹ' : 'chi riêng'} ${formatVnd(deleteEntryTarget.amount)} sẽ bị xóa.`
            : ''
        }
        confirmLabel="Xóa giao dịch"
        destructive
        onConfirm={() => {
          if (!deleteEntryTarget) return;
          deleteFundEntry(deleteEntryTarget.id);
          setFundModal(null);
          setDeleteEntryTarget(null);
          showToast('Đã xóa giao dịch quỹ.', 'success');
        }}
      />
    </div>
  );
}
