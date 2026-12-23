import {
  DomainValidationError,
  assertNonNegativeInteger,
  assertPositiveInteger,
  validateExpenseInput,
  validateFundEntryInput,
} from './money';
import type { Expense, FundEntry, Member, Trip } from './types';

export type IdGenerator = () => string;

export function defaultIdGenerator(): string {
  return crypto.randomUUID();
}

export function normalizeMemberNameKey(name: string): string {
  return name.trim().toLocaleLowerCase('vi-VN');
}

export function parseMemberNamesInput(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function assertUniqueMemberNames(names: string[]): string[] {
  const trimmed = names.map((n) => n.trim());
  if (trimmed.length === 0) {
    throw new DomainValidationError('Chuyến đi phải có ít nhất 1 thành viên.');
  }
  const seen = new Set<string>();
  for (const name of trimmed) {
    if (!name) {
      throw new DomainValidationError('Tên thành viên không được để trống.');
    }
    const key = normalizeMemberNameKey(name);
    if (seen.has(key)) {
      throw new DomainValidationError(`Tên thành viên bị trùng: ${name}`);
    }
    seen.add(key);
  }
  return trimmed;
}

export interface CreateTripInput {
  name: string;
  memberNames: string[];
  hostIndex?: number;
  startDate: number | null;
  contributionPerPerson: number;
  coverLocalId?: string | null;
  coverUrl?: string | null;
  now?: number;
}

export function createTripRecord(
  input: CreateTripInput,
  idGen: IdGenerator = defaultIdGenerator,
): Trip {
  const tripName = input.name.trim();
  if (!tripName) {
    throw new DomainValidationError('Tên chuyến đi không được để trống.');
  }
  assertPositiveInteger(input.contributionPerPerson, 'Mức đóng mỗi người');

  const uniqueNames = assertUniqueMemberNames(input.memberNames);
  const hostIndex = input.hostIndex ?? 0;
  if (hostIndex < 0 || hostIndex >= uniqueNames.length) {
    throw new DomainValidationError('Chủ xị được chọn không hợp lệ.');
  }

  const now = input.now ?? Date.now();
  const members: Member[] = uniqueNames.map((name) => ({
    id: idGen(),
    name,
    active: true,
  }));

  const hostId = members[hostIndex].id;
  const fundEntries: FundEntry[] = members.map((member) => ({
    id: idGen(),
    memberId: member.id,
    type: 'deposit',
    amount: input.contributionPerPerson,
    description: 'Đóng quỹ ban đầu',
    date: now,
  }));

  return {
    id: idGen(),
    name: tripName,
    startDate: input.startDate,
    coverLocalId: input.coverLocalId ?? null,
    coverUrl: input.coverUrl ?? null,
    hostId,
    contributionPerPerson: input.contributionPerPerson,
    members,
    expenses: [],
    fundEntries,
    createdAt: now,
    archivedAt: null,
  };
}

export function addMemberToTrip(
  trip: Trip,
  params: { name: string; initialDeposit?: number; now?: number },
  idGen: IdGenerator = defaultIdGenerator,
): Trip {
  const trimmed = params.name.trim();
  if (!trimmed) {
    throw new DomainValidationError('Tên thành viên không được để trống.');
  }
  const key = normalizeMemberNameKey(trimmed);
  if (trip.members.some((m) => normalizeMemberNameKey(m.name) === key)) {
    throw new DomainValidationError(`Thành viên "${trimmed}" đã có trong chuyến.`);
  }

  const initialDeposit = params.initialDeposit ?? trip.contributionPerPerson;
  assertNonNegativeInteger(initialDeposit, 'Số tiền đóng ban đầu');

  const newMember: Member = {
    id: idGen(),
    name: trimmed,
    active: true,
  };

  const nextEntries = [...trip.fundEntries];
  if (initialDeposit > 0) {
    nextEntries.push({
      id: idGen(),
      memberId: newMember.id,
      type: 'deposit',
      amount: initialDeposit,
      description: 'Đóng quỹ khi tham gia',
      date: params.now ?? Date.now(),
    });
  }

  return {
    ...trip,
    members: [...trip.members, newMember],
    fundEntries: nextEntries,
  };
}

export function renameMemberInTrip(trip: Trip, memberId: string, newName: string): Trip {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new DomainValidationError('Tên thành viên không được để trống.');
  }
  const target = trip.members.find((m) => m.id === memberId);
  if (!target) {
    throw new DomainValidationError('Không tìm thấy thành viên.');
  }
  const key = normalizeMemberNameKey(trimmed);
  const duplicate = trip.members.some(
    (m) => m.id !== memberId && normalizeMemberNameKey(m.name) === key,
  );
  if (duplicate) {
    throw new DomainValidationError(`Tên thành viên "${trimmed}" đã tồn tại.`);
  }

  return {
    ...trip,
    members: trip.members.map((m) => (m.id === memberId ? { ...m, name: trimmed } : m)),
  };
}

export function toggleMemberActiveInTrip(trip: Trip, memberId: string): Trip {
  const target = trip.members.find((m) => m.id === memberId);
  if (!target) {
    throw new DomainValidationError('Không tìm thấy thành viên.');
  }
  const activeCount = trip.members.filter((m) => m.active).length;
  if (target.active && activeCount <= 1) {
    throw new DomainValidationError('Phải giữ ít nhất 1 thành viên đang tham gia.');
  }
  return {
    ...trip,
    members: trip.members.map((m) => (m.id === memberId ? { ...m, active: !m.active } : m)),
  };
}

export function canDeleteMemberFromTrip(
  trip: Trip,
  memberId: string,
): { ok: boolean; reason?: string } {
  const member = trip.members.find((m) => m.id === memberId);
  if (!member) {
    return { ok: false, reason: 'Không tìm thấy thành viên.' };
  }
  if (trip.hostId === memberId) {
    return { ok: false, reason: 'Không thể xóa chủ xị.' };
  }
  const inExpense = trip.expenses.some((e) => e.splitBetween.includes(memberId));
  if (inExpense) {
    return { ok: false, reason: 'Thành viên đã có mặt trong hóa đơn chi tiêu.' };
  }
  const inFund = trip.fundEntries.some((f) => f.memberId === memberId);
  if (inFund) {
    return {
      ok: false,
      reason: 'Thành viên vẫn còn khoản đóng quỹ hoặc chi riêng. Hãy xóa các khoản đó trước.',
    };
  }
  return { ok: true };
}

export function deleteMemberFromTrip(trip: Trip, memberId: string): Trip {
  const check = canDeleteMemberFromTrip(trip, memberId);
  if (!check.ok) {
    throw new DomainValidationError(check.reason ?? 'Không thể xóa thành viên.');
  }
  return {
    ...trip,
    members: trip.members.filter((m) => m.id !== memberId),
  };
}

export function addExpenseToTrip(
  trip: Trip,
  input: Omit<Expense, 'id'>,
  idGen: IdGenerator = defaultIdGenerator,
): Trip {
  validateExpenseInput(input, trip.members);
  const expense: Expense = {
    ...input,
    id: idGen(),
    description: input.description.trim().slice(0, 50),
    splitBetween: [...input.splitBetween],
  };
  return {
    ...trip,
    expenses: [...trip.expenses, expense],
  };
}

export function updateExpenseInTrip(trip: Trip, updated: Expense): Trip {
  const exists = trip.expenses.some((e) => e.id === updated.id);
  if (!exists) {
    throw new DomainValidationError('Không tìm thấy hóa đơn cần sửa.');
  }
  validateExpenseInput(updated, trip.members);
  return {
    ...trip,
    expenses: trip.expenses.map((e) =>
      e.id === updated.id
        ? {
            ...updated,
            description: updated.description.trim().slice(0, 50),
            splitBetween: [...updated.splitBetween],
          }
        : e,
    ),
  };
}

export function deleteExpenseFromTrip(trip: Trip, expenseId: string): Trip {
  return {
    ...trip,
    expenses: trip.expenses.filter((e) => e.id !== expenseId),
  };
}

export function addFundEntryToTrip(
  trip: Trip,
  input: Omit<FundEntry, 'id'>,
  idGen: IdGenerator = defaultIdGenerator,
): Trip {
  validateFundEntryInput(input, trip.members);
  const entry: FundEntry = {
    ...input,
    id: idGen(),
    description: input.description.trim(),
  };
  return {
    ...trip,
    fundEntries: [...trip.fundEntries, entry],
  };
}

export function updateFundEntryInTrip(trip: Trip, updated: FundEntry): Trip {
  const exists = trip.fundEntries.some((f) => f.id === updated.id);
  if (!exists) {
    throw new DomainValidationError('Không tìm thấy giao dịch quỹ cần sửa.');
  }
  validateFundEntryInput(updated, trip.members);
  return {
    ...trip,
    fundEntries: trip.fundEntries.map((f) =>
      f.id === updated.id ? { ...updated, description: updated.description.trim() } : f,
    ),
  };
}

export function deleteFundEntryFromTrip(trip: Trip, entryId: string): Trip {
  return {
    ...trip,
    fundEntries: trip.fundEntries.filter((f) => f.id !== entryId),
  };
}
