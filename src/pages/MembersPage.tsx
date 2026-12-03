import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  type FundEntry,
  type MemberSummary,
  calculateTripSummary,
  canDeleteMemberFromTrip,
  formatDateDDMMYYYY,
  formatDateInputMasked,
  formatVnd,
  parseStrictDateDDMMYYYY,
} from '@/domain';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { MaterialIcon } from '@/components/MaterialIcon';
import { MemberSummaryCard } from '@/components/MemberSummaryCard';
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
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';

export function MembersPage() {
  const trip = useTripStore(selectActiveTrip);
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

  // Toggle active confirm
  const [toggleTarget, setToggleTarget] = useState<MemberSummary | null>(null);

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
    if (editing) {
      setFundAmountRaw(String(editing.amount));
      setFundDescription(editing.description);
      setFundDateStr(formatDateDDMMYYYY(editing.date));
    } else {
      setFundAmountRaw('');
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
          fundModal.type === 'deposit' ? 'Đã ghi nhận đóng thêm.' : 'Đã ghi nhận sài riêng.',
          'success',
        );
      }
      setFundModal(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu giao dịch.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[560px] space-y-4 px-4 pt-4 pb-16">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to="/"
            aria-label="Quay lại trang chủ"
            className="flex size-10 items-center justify-center rounded-full border bg-card hover:bg-accent/60"
          >
            <MaterialIcon name="arrow_back" size={20} />
          </Link>
          <div>
            <h1 className="text-xl font-bold">Thành viên & Quỹ</h1>
            <p className="text-xs text-muted-foreground">
              {trip.members.length} thành viên · Quỹ còn {formatVnd(summary.remaining)}
            </p>
          </div>
        </div>

        <Button size="sm" onClick={openAddMember}>
          <MaterialIcon name="person_add" size={18} />
          <span>Thêm</span>
        </Button>
      </header>

      <div className="space-y-4">
        {summary.orderedMembers.map((member) => {
          const entries = trip.fundEntries
            .filter((f) => f.memberId === member.memberId)
            .sort((a, b) => b.date - a.date);
          const deleteCheck = canDeleteMemberFromTrip(trip, member.memberId);

          return (
            <MemberSummaryCard
              key={member.memberId}
              member={member}
              actions={
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openFundDialog(member, 'deposit')}
                  >
                    <MaterialIcon name="add_card" size={16} />
                    <span>Đóng thêm</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openFundDialog(member, 'personal')}
                  >
                    <MaterialIcon name="shopping_bag" size={16} />
                    <span>Sài riêng</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRenamingMember(member);
                      setRenameValue(member.name);
                    }}
                  >
                    <MaterialIcon name="edit" size={16} />
                    <span>Đổi tên</span>
                  </Button>
                </>
              }
            >
              {/* Participation toggle & delete */}
              <div className="mt-3 flex items-center justify-between border-t pt-3">
                <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
                  <Switch
                    checked={member.active}
                    aria-label={`Trạng thái tham gia của ${member.name}`}
                    onCheckedChange={() => setToggleTarget(member)}
                  />
                  <span>{member.active ? 'THAM GIA' : 'RÚT LUI'}</span>
                </label>

                <button
                  type="button"
                  disabled={!deleteCheck.ok}
                  title={deleteCheck.reason ?? 'Xóa thành viên'}
                  onClick={() => setDeleteMemberTarget(member)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer',
                    deleteCheck.ok
                      ? 'text-destructive hover:bg-negative-soft'
                      : 'text-muted-foreground/45 cursor-not-allowed',
                  )}
                >
                  <MaterialIcon name="delete" size={15} />
                  <span>Xóa</span>
                </button>
              </div>

              {/* Member's fund entries */}
              {entries.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t pt-3">
                  <div className="text-[11px] font-bold text-muted-foreground uppercase">
                    Lịch sử đóng / sài riêng
                  </div>
                  {entries.map((entry) => {
                    const isDeposit = entry.type === 'deposit';
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-background px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">
                            {entry.description.trim() ||
                              (isDeposit ? 'Đóng quỹ' : 'Sài riêng')}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatDateDDMMYYYY(entry.date)} ·{' '}
                            {isDeposit ? 'Đóng thêm' : 'Sài riêng'}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={cn(
                              'font-bold tabular-nums',
                              isDeposit ? 'text-positive' : 'text-negative',
                            )}
                          >
                            {isDeposit ? '+' : '-'}
                            {formatVnd(entry.amount)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Sửa khoản ${entry.description || entry.type}`}
                            onClick={() => openFundDialog(member, entry.type, entry)}
                            className="flex size-7 items-center justify-center rounded-full hover:bg-accent cursor-pointer"
                          >
                            <MaterialIcon name="edit" size={15} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Xóa khoản ${entry.description || entry.type}`}
                            onClick={() => setDeleteEntryTarget(entry)}
                            className="flex size-7 items-center justify-center rounded-full text-destructive hover:bg-negative-soft cursor-pointer"
                          >
                            <MaterialIcon name="close" size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </MemberSummaryCard>
          );
        })}
      </div>

      {/* Add Member Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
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
              <input
                id="new-member-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ví dụ: Dũng"
                required
                className="h-11 w-full rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label htmlFor="new-member-deposit" className="mb-1 block text-xs font-semibold">
                Số tiền đóng ban đầu (cho phép 0 nếu chưa đóng)
              </label>
              <input
                id="new-member-deposit"
                type="text"
                inputMode="numeric"
                value={newDepositRaw}
                onChange={(e) =>
                  setNewDepositRaw(e.target.value.replace(/\D/g, '').slice(0, 12))
                }
                placeholder="0"
                className="h-11 w-full rounded-full border bg-background px-4 text-sm font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="mt-1 text-xs text-muted-foreground">
                Mặc định mức quỹ: {formatVnd(trip.contributionPerPerson)}
              </div>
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
        <DialogContent>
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
            <input
              type="text"
              aria-label="Tên mới"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              required
              className="h-11 w-full rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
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

      {/* Fund Entry Dialog (Đóng thêm / Sài riêng) */}
      <Dialog
        open={fundModal !== null}
        onOpenChange={(open) => {
          if (!open) setFundModal(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              {fundModal?.editing
                ? fundModal.type === 'deposit'
                  ? 'Sửa khoản đóng quỹ'
                  : 'Sửa khoản sài riêng'
                : fundModal?.type === 'deposit'
                  ? `Đóng thêm · ${fundModal.member.name}`
                  : `Sài riêng · ${fundModal?.member.name ?? ''}`}
            </DialogTitle>
            <DialogDescription>
              {fundModal?.type === 'deposit'
                ? 'Tăng tổng quỹ và số dư của thành viên này.'
                : 'Lấy tiền quỹ chi riêng cho một người; trừ vào quỹ và số dư người đó.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFundSubmit} className="space-y-3">
            <div>
              <label htmlFor="fund-amount" className="mb-1 block text-xs font-semibold">
                Số tiền (VNĐ) *
              </label>
              <input
                id="fund-amount"
                type="text"
                inputMode="numeric"
                value={fundAmountRaw}
                onChange={(e) =>
                  setFundAmountRaw(e.target.value.replace(/\D/g, '').slice(0, 12))
                }
                placeholder="Ví dụ: 500000"
                required
                className="h-11 w-full rounded-full border bg-background px-4 text-sm font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label htmlFor="fund-desc" className="mb-1 block text-xs font-semibold">
                Ghi chú
              </label>
              <input
                id="fund-desc"
                type="text"
                maxLength={50}
                value={fundDescription}
                onChange={(e) => setFundDescription(e.target.value)}
                placeholder={
                  fundModal?.type === 'deposit' ? 'Ví dụ: Đóng thêm đợt 2' : 'Ví dụ: Mua đồ cá nhân'
                }
                className="h-11 w-full rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label htmlFor="fund-date" className="mb-1 block text-xs font-semibold">
                Ngày (DD/MM/YYYY)
              </label>
              <input
                id="fund-date"
                type="text"
                inputMode="numeric"
                value={fundDateStr}
                onChange={(e) => setFundDateStr(formatDateInputMasked(e.target.value))}
                className="h-11 w-full rounded-full border bg-background px-4 text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="secondary" onClick={() => setFundModal(null)}>
                Hủy
              </Button>
              <Button type="submit">Lưu</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Toggle Active */}
      <ConfirmDialog
        open={toggleTarget !== null}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
        title={
          toggleTarget?.active
            ? `Cho ${toggleTarget.name} rút lui?`
            : `Cho ${toggleTarget?.name} tham gia lại?`
        }
        description={
          toggleTarget?.active
            ? 'Rút lui không xóa dữ liệu và không đổi số dư hiện tại; thành viên chỉ không được chọn mặc định trong hóa đơn mới.'
            : 'Thành viên sẽ được chọn mặc định trở lại trong các hóa đơn mới.'
        }
        confirmLabel={toggleTarget?.active ? 'Xác nhận rút lui' : 'Tham gia lại'}
        onConfirm={() => {
          if (!toggleTarget) return;
          try {
            toggleMemberActive(toggleTarget.memberId);
            showToast(
              toggleTarget.active
                ? `${toggleTarget.name} đã chuyển sang rút lui.`
                : `${toggleTarget.name} đã tham gia lại.`,
              'success',
            );
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Không thể đổi trạng thái.',
              'error',
            );
          }
          setToggleTarget(null);
        }}
      />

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
            ? `Khoản ${deleteEntryTarget.type === 'deposit' ? 'đóng quỹ' : 'sài riêng'} ${formatVnd(deleteEntryTarget.amount)} sẽ bị xóa.`
            : ''
        }
        confirmLabel="Xóa giao dịch"
        destructive
        onConfirm={() => {
          if (!deleteEntryTarget) return;
          deleteFundEntry(deleteEntryTarget.id);
          setDeleteEntryTarget(null);
          showToast('Đã xóa giao dịch quỹ.', 'success');
        }}
      />
    </div>
  );
}
