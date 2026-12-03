import { getCategoryById } from './categories';
import type {
  Category,
  CategorySpending,
  Expense,
  FundEntry,
  Member,
  MemberSummary,
  SettlementItem,
  Trip,
  TripSummary,
} from './types';

export class DomainValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainValidationError';
  }
}

export function assertPositiveInteger(value: number, label = 'Số tiền'): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new DomainValidationError(`${label} phải là số nguyên dương.`);
  }
}

export function assertNonNegativeInteger(value: number, label = 'Số tiền'): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new DomainValidationError(`${label} phải là số nguyên không âm.`);
  }
}

export function validateExpenseInput(
  input: Pick<Expense, 'amount' | 'splitBetween'>,
  members: Member[],
): void {
  assertPositiveInteger(input.amount, 'Số tiền hóa đơn');

  if (!Array.isArray(input.splitBetween) || input.splitBetween.length === 0) {
    throw new DomainValidationError('Hóa đơn phải có ít nhất 1 thành viên tham gia.');
  }

  const memberIds = new Set(members.map((m) => m.id));
  const seen = new Set<string>();

  for (const memberId of input.splitBetween) {
    if (!memberIds.has(memberId)) {
      throw new DomainValidationError(`Thành viên không tồn tại trong chuyến: ${memberId}`);
    }
    if (seen.has(memberId)) {
      throw new DomainValidationError(`Danh sách chia tiền bị trùng thành viên: ${memberId}`);
    }
    seen.add(memberId);
  }
}

export function validateFundEntryInput(
  input: Pick<FundEntry, 'memberId' | 'type' | 'amount'>,
  members: Member[],
): void {
  assertPositiveInteger(input.amount, 'Số tiền giao dịch quỹ');
  if (input.type !== 'deposit' && input.type !== 'personal') {
    throw new DomainValidationError('Loại giao dịch quỹ không hợp lệ.');
  }
  const exists = members.some((m) => m.id === input.memberId);
  if (!exists) {
    throw new DomainValidationError(`Thành viên không tồn tại trong chuyến: ${input.memberId}`);
  }
}

function compareExpensesForRounding(a: Expense, b: Expense): number {
  if (a.date !== b.date) {
    return a.date - b.date;
  }
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

export function calculateTripSummary(trip: Trip): TripSummary {
  const memberIndexMap = new Map<string, number>();
  trip.members.forEach((member, index) => {
    memberIndexMap.set(member.id, index);
  });

  if (!memberIndexMap.has(trip.hostId)) {
    throw new DomainValidationError('Chủ xị không thuộc danh sách thành viên.');
  }

  const depositedByMember: Record<string, number> = {};
  const sharedByMember: Record<string, number> = {};
  const personalByMember: Record<string, number> = {};

  for (const member of trip.members) {
    depositedByMember[member.id] = 0;
    sharedByMember[member.id] = 0;
    personalByMember[member.id] = 0;
  }

  let collected = 0;
  let totalPersonal = 0;

  for (const entry of trip.fundEntries) {
    validateFundEntryInput(entry, trip.members);
    if (entry.type === 'deposit') {
      depositedByMember[entry.memberId] += entry.amount;
      collected += entry.amount;
    } else {
      personalByMember[entry.memberId] += entry.amount;
      totalPersonal += entry.amount;
    }
  }

  for (const expense of trip.expenses) {
    validateExpenseInput(expense, trip.members);
  }

  const sortedExpenses = [...trip.expenses].sort(compareExpensesForRounding);
  const expenseSplits: Record<string, Record<string, number>> = {};

  let totalExpense = 0;
  let turn = 0;

  for (const expense of sortedExpenses) {
    totalExpense += expense.amount;

    const participants = [...expense.splitBetween].sort(
      (idA, idB) => memberIndexMap.get(idA)! - memberIndexMap.get(idB)!,
    );
    const n = participants.length;
    const base = Math.floor(expense.amount / n);
    const rest = expense.amount - base * n;
    const turnMod = turn % n;

    const splitMap: Record<string, number> = {};
    for (let i = 0; i < n; i += 1) {
      const memberId = participants[i];
      const offset = (i - turnMod + n) % n;
      const share = base + (offset < rest ? 1 : 0);
      splitMap[memberId] = share;
      sharedByMember[memberId] += share;
    }

    expenseSplits[expense.id] = splitMap;
    turn += rest;
  }

  const memberSummaries: Record<string, MemberSummary> = {};
  const orderedMembers: MemberSummary[] = [];

  for (const member of trip.members) {
    const deposited = depositedByMember[member.id];
    const shared = sharedByMember[member.id];
    const personal = personalByMember[member.id];
    const balance = deposited - shared - personal;

    const summary: MemberSummary = {
      memberId: member.id,
      name: member.name,
      active: member.active,
      isHost: member.id === trip.hostId,
      deposited,
      shared,
      personal,
      balance,
    };

    memberSummaries[member.id] = summary;
    orderedMembers.push(summary);
  }

  const totalSpent = totalExpense + totalPersonal;
  const remaining = collected - totalExpense - totalPersonal;
  const progress = collected > 0 ? Math.min(totalSpent / collected, 1) : 0;

  const settlements: SettlementItem[] = [];
  for (const summary of orderedMembers) {
    if (summary.isHost) {
      continue;
    }
    if (summary.balance < 0) {
      settlements.push({
        memberId: summary.memberId,
        memberName: summary.name,
        direction: 'pay_host',
        amount: Math.abs(summary.balance),
      });
    } else if (summary.balance > 0) {
      settlements.push({
        memberId: summary.memberId,
        memberName: summary.name,
        direction: 'host_refund',
        amount: summary.balance,
      });
    } else {
      settlements.push({
        memberId: summary.memberId,
        memberName: summary.name,
        direction: 'settled',
        amount: 0,
      });
    }
  }

  const hostKeptAfterSettlement = memberSummaries[trip.hostId].balance;

  return {
    collected,
    totalExpense,
    totalPersonal,
    totalSpent,
    remaining,
    progress,
    memberSummaries,
    orderedMembers,
    expenseSplits,
    settlements,
    hostKeptAfterSettlement,
  };
}

export function calculateCategorySpending(
  trip: Trip,
  categories: Category[],
): CategorySpending[] {
  const totals = new Map<string, { amount: number; count: number; category: Category }>();
  let totalExpense = 0;

  for (const expense of trip.expenses) {
    totalExpense += expense.amount;
    const category = getCategoryById(categories, expense.categoryId);
    const current = totals.get(category.id);
    if (current) {
      current.amount += expense.amount;
      current.count += 1;
    } else {
      totals.set(category.id, {
        amount: expense.amount,
        count: 1,
        category,
      });
    }
  }

  return Array.from(totals.values())
    .sort((a, b) => b.amount - a.amount)
    .map(({ amount, count, category }) => ({
      categoryId: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      amount,
      count,
      percentage: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
    }));
}
