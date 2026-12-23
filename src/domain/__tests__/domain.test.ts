import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_OTHER_CATEGORY_ID,
  DomainValidationError,
  addExpenseToTrip,
  addFundEntryToTrip,
  addMemberToTrip,
  calculateCategorySpending,
  calculateTripSummary,
  canDeleteMemberFromTrip,
  cloneDefaultCategories,
  createCustomCategory,
  createTripRecord,
  deleteCustomCategory,
  deleteMemberFromTrip,
  formatCompactVnd,
  formatDateInputMasked,
  formatTripShareText,
  formatVnd,
  generateTripCsv,
  getTripCsvFilename,
  getTripDayLabel,
  isValidAppData,
  normalizeVietnameseSearch,
  parseStrictDateDDMMYYYY,
  renameMemberInTrip,
  toggleMemberActiveInTrip,
} from '../index';
import type { Trip } from '../types';

function makeSequentialIdGen(prefix = 'id') {
  let count = 0;
  return () => `${prefix}-${++count}`;
}

describe('Domain money rules & Section 5.3 required tests', () => {
  it('runs the 4-member trip scenario (A, B, C then D joins)', () => {
    const idGen = makeSequentialIdGen('t1');
    let trip = createTripRecord(
      {
        name: 'Đà Lạt',
        memberNames: ['A', 'B', 'C'],
        hostIndex: 0,
        startDate: null,
        contributionPerPerson: 1_000_000,
        now: 1_000,
      },
      idGen,
    );

    const [a, b, c] = trip.members;

    let summary = calculateTripSummary(trip);
    expect(summary.remaining).toBe(3_000_000);
    expect(summary.memberSummaries[a.id].balance).toBe(1_000_000);
    expect(summary.memberSummaries[b.id].balance).toBe(1_000_000);
    expect(summary.memberSummaries[c.id].balance).toBe(1_000_000);

    // Spend 900,000 among A, B, C
    trip = addExpenseToTrip(
      trip,
      {
        amount: 900_000,
        categoryId: 'food',
        description: 'Ăn tối',
        date: 2_000,
        splitBetween: [a.id, b.id, c.id],
      },
      idGen,
    );

    summary = calculateTripSummary(trip);
    expect(summary.remaining).toBe(2_100_000);
    expect(summary.memberSummaries[a.id].balance).toBe(700_000);
    expect(summary.memberSummaries[b.id].balance).toBe(700_000);
    expect(summary.memberSummaries[c.id].balance).toBe(700_000);

    // D joins and deposits 1,000,000 (old expense must NOT change)
    trip = addMemberToTrip(
      trip,
      { name: 'D', initialDeposit: 1_000_000, now: 3_000 },
      idGen,
    );
    const d = trip.members[3];

    summary = calculateTripSummary(trip);
    expect(summary.remaining).toBe(3_100_000);
    expect(summary.memberSummaries[a.id].balance).toBe(700_000);
    expect(summary.memberSummaries[b.id].balance).toBe(700_000);
    expect(summary.memberSummaries[c.id].balance).toBe(700_000);
    expect(summary.memberSummaries[d.id].balance).toBe(1_000_000);

    // Spend 400,000 among A, B, C, D
    trip = addExpenseToTrip(
      trip,
      {
        amount: 400_000,
        categoryId: 'transport',
        description: 'Thuê xe',
        date: 4_000,
        splitBetween: [a.id, b.id, c.id, d.id],
      },
      idGen,
    );

    summary = calculateTripSummary(trip);
    expect(summary.remaining).toBe(2_700_000);
    expect(summary.memberSummaries[a.id].balance).toBe(600_000);
    expect(summary.memberSummaries[b.id].balance).toBe(600_000);
    expect(summary.memberSummaries[c.id].balance).toBe(600_000);
    expect(summary.memberSummaries[d.id].balance).toBe(900_000);

    const sumBalances = summary.orderedMembers.reduce((acc, m) => acc + m.balance, 0);
    expect(sumBalances).toBe(summary.remaining);
  });

  it('computes settlement via host when a member goes negative', () => {
    const idGen = makeSequentialIdGen('t2');
    let trip = createTripRecord(
      {
        name: 'Phú Quốc',
        memberNames: ['A', 'B', 'C'],
        hostIndex: 0,
        startDate: null,
        contributionPerPerson: 500_000,
        now: 1_000,
      },
      idGen,
    );
    const [a, b, c] = trip.members;

    trip = addExpenseToTrip(
      trip,
      {
        amount: 900_000,
        categoryId: 'entertainment',
        description: 'Vé riêng của B',
        date: 2_000,
        splitBetween: [b.id],
      },
      idGen,
    );

    const summary = calculateTripSummary(trip);
    expect(summary.remaining).toBe(600_000);
    expect(summary.memberSummaries[a.id].balance).toBe(500_000);
    expect(summary.memberSummaries[b.id].balance).toBe(-400_000);
    expect(summary.memberSummaries[c.id].balance).toBe(500_000);

    expect(summary.settlements).toEqual([
      {
        memberId: b.id,
        memberName: 'B',
        direction: 'pay_host',
        amount: 400_000,
      },
      {
        memberId: c.id,
        memberName: 'C',
        direction: 'host_refund',
        amount: 500_000,
      },
    ]);
    expect(summary.hostKeptAfterSettlement).toBe(500_000);
    const text = formatTripShareText(trip);
    expect(text).toContain('Phần còn thiếu 400.000');
    expect(text).toContain('B đóng thêm 400.000');
    expect(text).toContain('Nhận lại từ quỹ 1.000.000');
    expect(text).toContain('A giữ lại 500.000');
    expect(text).toContain('C nhận 500.000');
    const changedHost = formatTripShareText({ ...trip, hostId: c.id });
    expect(changedHost).toContain('B đóng thêm 400.000');
    expect(changedHost).toContain('C giữ lại 500.000');
    expect(changedHost).toContain('A nhận 500.000');
    const owingHost = formatTripShareText({ ...trip, hostId: b.id });
    expect(owingHost).toContain('B bù phần thiếu 400.000');
    expect(owingHost).not.toContain('giữ lại');
  });

  it('rotates rounding remainder fairly so three 100.000 expenses split among 3 equal 100.000 each', () => {
    const idGen = makeSequentialIdGen('t3');
    let trip = createTripRecord(
      {
        name: 'Vũng Tàu',
        memberNames: ['A', 'B', 'C'],
        hostIndex: 0,
        startDate: null,
        contributionPerPerson: 200_000,
        now: 1_000,
      },
      idGen,
    );
    const ids = trip.members.map((m) => m.id);

    for (let i = 0; i < 3; i += 1) {
      trip = addExpenseToTrip(
        trip,
        {
          amount: 100_000,
          categoryId: 'food',
          description: `Bữa ${i + 1}`,
          date: 2_000 + i * 1_000,
          // deliberately pass reversed splitBetween order to verify member order sorting
          splitBetween: [...ids].reverse(),
        },
        idGen,
      );
    }

    const summary = calculateTripSummary(trip);
    for (const member of trip.members) {
      expect(summary.memberSummaries[member.id].shared).toBe(100_000);
      expect(summary.memberSummaries[member.id].balance).toBe(100_000);
    }
    const sumBalances = summary.orderedMembers.reduce((acc, m) => acc + m.balance, 0);
    expect(sumBalances).toBe(summary.remaining);
  });

  it('maintains Σ balance(m) === remaining across personal entries, extra deposits, and negative fund', () => {
    const idGen = makeSequentialIdGen('inv');
    let trip = createTripRecord(
      {
        name: 'Hà Giang',
        memberNames: ['An', 'Bình', 'Chi', 'Dũng'],
        hostIndex: 0,
        startDate: null,
        contributionPerPerson: 200_000,
        now: 1_000,
      },
      idGen,
    );
    const [an, binh, chi, dung] = trip.members;

    trip = addFundEntryToTrip(
      trip,
      {
        memberId: binh.id,
        type: 'personal',
        amount: 150_000,
        description: 'Mua quà riêng',
        date: 1_500,
      },
      idGen,
    );
    trip = addFundEntryToTrip(
      trip,
      {
        memberId: chi.id,
        type: 'deposit',
        amount: 300_000,
        description: 'Đóng thêm',
        date: 1_600,
      },
      idGen,
    );
    // Spend more than collected -> negative remaining
    trip = addExpenseToTrip(
      trip,
      {
        amount: 1_234_567,
        categoryId: 'lodging',
        description: 'Homestay',
        date: 2_000,
        splitBetween: [an.id, binh.id, chi.id, dung.id],
      },
      idGen,
    );

    const summary = calculateTripSummary(trip);
    expect(summary.collected).toBe(1_100_000);
    expect(summary.totalExpense).toBe(1_234_567);
    expect(summary.totalPersonal).toBe(150_000);
    expect(summary.remaining).toBe(1_100_000 - 1_234_567 - 150_000);
    expect(summary.remaining).toBeLessThan(0);
    expect(summary.progress).toBe(1);

    const sumBalances = summary.orderedMembers.reduce((acc, m) => acc + m.balance, 0);
    expect(sumBalances).toBe(summary.remaining);

    // Check host kept after settlement equals host balance
    const hostPayReceiveDelta = summary.settlements.reduce((acc, item) => {
      if (item.direction === 'pay_host') return acc + item.amount;
      if (item.direction === 'host_refund') return acc - item.amount;
      return acc;
    }, 0);
    expect(summary.remaining + hostPayReceiveDelta).toBe(summary.hostKeptAfterSettlement);
  });

  it('rejects invalid amounts and invalid splitBetween arrays', () => {
    const idGen = makeSequentialIdGen('val');
    const trip = createTripRecord(
      {
        name: 'Test',
        memberNames: ['An', 'Bình'],
        startDate: null,
        contributionPerPerson: 100_000,
        now: 1_000,
      },
      idGen,
    );
    const [an, binh] = trip.members;

    expect(() =>
      addExpenseToTrip(
        trip,
        {
          amount: 0,
          categoryId: 'food',
          description: '',
          date: 2_000,
          splitBetween: [an.id],
        },
        idGen,
      ),
    ).toThrow(DomainValidationError);

    expect(() =>
      addExpenseToTrip(
        trip,
        {
          amount: -50_000,
          categoryId: 'food',
          description: '',
          date: 2_000,
          splitBetween: [an.id],
        },
        idGen,
      ),
    ).toThrow(DomainValidationError);

    expect(() =>
      addExpenseToTrip(
        trip,
        {
          amount: 100.5,
          categoryId: 'food',
          description: '',
          date: 2_000,
          splitBetween: [an.id],
        },
        idGen,
      ),
    ).toThrow(DomainValidationError);

    expect(() =>
      addExpenseToTrip(
        trip,
        {
          amount: 50_000,
          categoryId: 'food',
          description: '',
          date: 2_000,
          splitBetween: [],
        },
        idGen,
      ),
    ).toThrow(DomainValidationError);

    expect(() =>
      addExpenseToTrip(
        trip,
        {
          amount: 50_000,
          categoryId: 'food',
          description: '',
          date: 2_000,
          splitBetween: [an.id, an.id],
        },
        idGen,
      ),
    ).toThrow(DomainValidationError);

    expect(() =>
      addExpenseToTrip(
        trip,
        {
          amount: 50_000,
          categoryId: 'food',
          description: '',
          date: 2_000,
          splitBetween: [an.id, 'stranger-id'],
        },
        idGen,
      ),
    ).toThrow(DomainValidationError);

    // Also test calculateTripSummary directly rejects corrupted trip data
    const badTrip: Trip = {
      ...trip,
      expenses: [
        {
          id: 'bad',
          amount: 12.34,
          categoryId: 'food',
          description: '',
          date: 2_000,
          splitBetween: [an.id, binh.id],
        },
      ],
    };
    expect(() => calculateTripSummary(badTrip)).toThrow(DomainValidationError);
  });
});

describe('Members & categories domain operations', () => {
  it('enforces member name uniqueness, deletion constraints, and active toggle', () => {
    const idGen = makeSequentialIdGen('m');
    let trip = createTripRecord(
      {
        name: 'Nha Trang',
        memberNames: ['An', 'Bình'],
        startDate: null,
        contributionPerPerson: 500_000,
      },
      idGen,
    );

    // Cannot add duplicate case-insensitively
    expect(() =>
      addMemberToTrip(trip, { name: '  an ', initialDeposit: 0 }, idGen),
    ).toThrow(DomainValidationError);

    // Add member with 0 initial deposit
    trip = addMemberToTrip(trip, { name: 'Cường', initialDeposit: 0 }, idGen);
    const cuong = trip.members[2];
    expect(canDeleteMemberFromTrip(trip, cuong.id).ok).toBe(true);

    // Host and Bình (who has initial deposit) cannot be deleted yet
    expect(canDeleteMemberFromTrip(trip, trip.hostId).ok).toBe(false);
    expect(canDeleteMemberFromTrip(trip, trip.members[1].id).ok).toBe(false);

    // Deleting Cường succeeds
    trip = deleteMemberFromTrip(trip, cuong.id);
    expect(trip.members).toHaveLength(2);

    // Rename Bình
    trip = renameMemberInTrip(trip, trip.members[1].id, 'Bình Minh');
    expect(trip.members[1].name).toBe('Bình Minh');

    // Toggle active; cannot deactivate last active member
    trip = toggleMemberActiveInTrip(trip, trip.members[1].id);
    expect(trip.members[1].active).toBe(false);
    expect(() => toggleMemberActiveInTrip(trip, trip.members[0].id)).toThrow(
      DomainValidationError,
    );
  });

  it('creates and deletes custom categories and reassigns expenses to Khác', () => {
    const categories = cloneDefaultCategories();
    const custom = createCustomCategory('Cà phê', categories, 'cat-coffee');
    expect(custom.icon).toBe('label');
    expect(custom.color).toBe('primary');
    expect(custom.builtIn).toBe(false);

    const nextCategories = [...categories, custom];
    const idGen = makeSequentialIdGen('c');
    let trip = createTripRecord(
      {
        name: 'Sa Pa',
        memberNames: ['An', 'Bình'],
        startDate: null,
        contributionPerPerson: 500_000,
      },
      idGen,
    );
    trip = addExpenseToTrip(
      trip,
      {
        amount: 90_000,
        categoryId: custom.id,
        description: 'Cà phê sáng',
        date: 1_000,
        splitBetween: trip.members.map((m) => m.id),
      },
      idGen,
    );

    expect(() => deleteCustomCategory(nextCategories, { [trip.id]: trip }, 'food')).toThrow();

    const deleted = deleteCustomCategory(nextCategories, { [trip.id]: trip }, custom.id);
    expect(deleted.categories.find((c) => c.id === custom.id)).toBeUndefined();
    expect(deleted.trips[trip.id].expenses[0].categoryId).toBe(BUILT_IN_OTHER_CATEGORY_ID);

    const spending = calculateCategorySpending(deleted.trips[trip.id], deleted.categories);
    expect(spending[0].categoryId).toBe(BUILT_IN_OTHER_CATEGORY_ID);
    expect(spending[0].amount).toBe(90_000);
  });
});

describe('Formatting, dates, search, and export', () => {
  it('formats VND and compact VND accurately', () => {
    const formatted = formatVnd(1_500_000);
    expect(formatted).toContain('1.500.000');
    expect(formatted).toContain('đ');
    expect(formatted).not.toContain('₫');

    expect(formatCompactVnd(1_500_000)).toBe('1.5m');
    expect(formatCompactVnd(1_000_000)).toBe('1m');
    expect(formatCompactVnd(500_000)).toBe('500k');
    expect(formatCompactVnd(-1_500_000)).toBe('-1.5m');
    expect(formatCompactVnd(-500_000)).toBe('-500k');
    expect(formatCompactVnd(0)).toBe('0');
  });

  it('masks and strictly validates DD/MM/YYYY dates and computes trip day labels', () => {
    expect(formatDateInputMasked('01052026')).toBe('01/05/2026');
    expect(parseStrictDateDDMMYYYY('31/02/2026')).toBeNull();
    expect(parseStrictDateDDMMYYYY('29/02/2025')).toBeNull();
    expect(parseStrictDateDDMMYYYY('29/02/2024')).not.toBeNull();

    const start = parseStrictDateDDMMYYYY('10/06/2026')!;
    const before = new Date(2026, 5, 9, 23, 30).getTime();
    const sameDay = new Date(2026, 5, 10, 22, 0).getTime();
    const thirdDay = new Date(2026, 5, 12, 8, 0).getTime();

    expect(getTripDayLabel(null, sameDay)).toBe('NGÀY 1');
    expect(getTripDayLabel(start, before)).toBe('SẮP KHỞI HÀNH');
    expect(getTripDayLabel(start, sameDay)).toBe('NGÀY 1');
    expect(getTripDayLabel(start, thirdDay)).toBe('NGÀY 3');
  });

  it('normalizes Vietnamese text without accents and exports text/CSV safely', () => {
    expect(normalizeVietnameseSearch('Đà Lạt Mùa Đông')).toBe('da lat mua dong');

    const idGen = makeSequentialIdGen('exp');
    let trip = createTripRecord(
      {
        name: '=Đà Lạt',
        memberNames: ['An', '+Bình'],
        startDate: parseStrictDateDDMMYYYY('10/06/2026'),
        contributionPerPerson: 500_000,
        now: 1_000,
      },
      idGen,
    );
    trip = addExpenseToTrip(
      trip,
      {
        amount: 300_000,
        categoryId: 'food',
        description: '@Lẩu gà lá é',
        date: parseStrictDateDDMMYYYY('10/06/2026')!,
        splitBetween: [trip.members[0].id, trip.members[1].id],
      },
      idGen,
    );

    const text = formatTripShareText(trip);
    expect(text).toContain('🧳 =Đà Lạt — 10/06/2026');
    expect(text).toContain('QUYẾT TOÁN');
    expect(text).toContain('🟢 Nhận lại từ quỹ');
    expect(text).toContain('• +Bình nhận');

    const csv = generateTripCsv(trip, cloneDefaultCategories());
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=Đà Lạt");
    expect(csv).toContain("'+Bình");
    expect(csv).toContain("'@Lẩu gà lá é");

    expect(getTripCsvFilename(trip, parseStrictDateDDMMYYYY('10/06/2026')!)).toBe(
      'TripWallet_da-lat_20260610.csv',
    );

    expect(
      isValidAppData({
        schemaVersion: 1,
        activeTripId: trip.id,
        trips: { [trip.id]: trip },
        categories: cloneDefaultCategories(),
      }),
    ).toBe(true);
    expect(isValidAppData({ schemaVersion: 2 })).toBe(false);
  });
});
