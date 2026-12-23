import { getCategoryById } from './categories';
import { formatDateDDMMYYYY, formatVnd, groupSettlements, normalizeVietnameseSearch } from './format';
import { calculateTripSummary } from './money';
import type { AppData, Category, Trip } from './types';

export function formatTripShareText(trip: Trip): string {
  const summary = calculateTripSummary(trip);
  const hostName = summary.memberSummaries[trip.hostId]?.name ?? 'Chủ xị';
  const startLabel =
    trip.startDate !== null ? formatDateDDMMYYYY(trip.startDate) : formatDateDDMMYYYY(trip.createdAt);

  const lines: string[] = [
    `🧳 ${trip.name} — ${startLabel}`,
    `💰 Đã đóng: ${formatVnd(summary.collected)}`,
    `🧾 Đã chi: ${formatVnd(summary.totalSpent)}`,
    `💵 Quỹ còn: ${formatVnd(summary.remaining)}`,
    `👑 Chủ xị: ${hostName}`,
    '',
    'QUYẾT TOÁN',
  ];

  const { groups, settled } = groupSettlements(summary.orderedMembers);
  for (const group of groups) {
    const marker = group.direction === 'contribute' ? '🔴' : '🟢';
    lines.push(`${marker} ${group.title} ${formatVnd(group.total)}`);
    for (const item of group.members) {
      lines.push(`• ${item.memberName} ${item.action} ${formatVnd(item.amount)}`);
    }
  }
  for (const item of settled) lines.push(`⚪ ${item.name} đã cân`);
  if (!summary.settlements.length) lines.push('Không có khoản cần chuyển.');

  return lines.join('\n');
}

export function escapeCsvCell(value: string | number): string {
  const raw = typeof value === 'number' ? String(value) : value;
  const formulaSafe =
    typeof value === 'string' && /^[=+\-@]/.test(raw) ? `'${raw}` : raw;

  if (/[",\r\n]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function getTripCsvFilename(trip: Trip, nowMs = Date.now()): string {
  const slug = normalizeVietnameseSearch(trip.name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'chuyen-di';
  const d = new Date(trip.archivedAt ?? nowMs);
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `TripWallet_${slug}_${yyyy}${mm}${dd}.csv`;
}

export function generateTripCsv(trip: Trip, categories: Category[]): string {
  const summary = calculateTripSummary(trip);
  const hostName = summary.memberSummaries[trip.hostId]?.name ?? '';
  const startLabel =
    trip.startDate !== null ? formatDateDDMMYYYY(trip.startDate) : 'Chưa đặt';

  const memberNameById = new Map(trip.members.map((m) => [m.id, m.name]));

  const rows: (string | number)[][] = [
    ['1. TỔNG QUAN'],
    ['Tên chuyến', 'Ngày bắt đầu', 'Chủ xị', 'Tổng đã đóng', 'Tổng hóa đơn', 'Tổng chi riêng', 'Quỹ còn'],
    [
      trip.name,
      startLabel,
      hostName,
      summary.collected,
      summary.totalExpense,
      summary.totalPersonal,
      summary.remaining,
    ],
    [],
    ['2. QUYẾT TOÁN'],
    ['Thành viên', 'Đã đóng', 'Tiêu chung', 'Chi riêng', 'Số dư (dương: nhận lại; âm: trả chủ xị)'],
    ...summary.orderedMembers.map((m) => [
      m.name,
      m.deposited,
      m.shared,
      m.personal,
      m.balance,
    ]),
    [],
    ['3. CHI TIẾT'],
    ['Ngày', 'Loại', 'Hạng mục', 'Ghi chú', 'Số tiền', 'Người liên quan'],
  ];

  type DetailItem = {
    date: number;
    id: string;
    kind: string;
    category: string;
    note: string;
    amount: number;
    people: string;
  };

  const details: DetailItem[] = [];

  for (const expense of trip.expenses) {
    const category = getCategoryById(categories, expense.categoryId);
    const people = expense.splitBetween
      .map((id) => memberNameById.get(id) ?? id)
      .join(', ');
    details.push({
      date: expense.date,
      id: expense.id,
      kind: 'Hóa đơn',
      category: category.name,
      note: expense.description.trim() || category.name,
      amount: expense.amount,
      people,
    });
  }

  for (const entry of trip.fundEntries) {
    const person = memberNameById.get(entry.memberId) ?? entry.memberId;
    details.push({
      date: entry.date,
      id: entry.id,
      kind: entry.type === 'deposit' ? 'Đóng' : 'Chi riêng',
      category: entry.type === 'deposit' ? 'Đóng quỹ' : 'Chi riêng',
      note: entry.description.trim() || (entry.type === 'deposit' ? 'Đóng thêm' : 'Chi riêng'),
      amount: entry.amount,
      people: person,
    });
  }

  details.sort((a, b) => (a.date !== b.date ? a.date - b.date : a.id.localeCompare(b.id)));

  for (const item of details) {
    rows.push([
      formatDateDDMMYYYY(item.date),
      item.kind,
      item.category,
      item.note,
      item.amount,
      item.people,
    ]);
  }

  const csvBody = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${csvBody}`;
}

export function isValidAppData(raw: unknown): raw is AppData {
  if (!raw || typeof raw !== 'object') return false;
  const data = raw as Record<string, unknown>;
  if (data.schemaVersion !== 1) return false;
  if (data.activeTripId !== null && typeof data.activeTripId !== 'string') return false;
  if (!data.trips || typeof data.trips !== 'object' || Array.isArray(data.trips)) return false;
  if (!Array.isArray(data.categories)) return false;

  for (const cat of data.categories) {
    if (!cat || typeof cat !== 'object') return false;
    const c = cat as Record<string, unknown>;
    if (
      typeof c.id !== 'string' ||
      typeof c.name !== 'string' ||
      typeof c.icon !== 'string' ||
      typeof c.color !== 'string' ||
      typeof c.builtIn !== 'boolean'
    ) {
      return false;
    }
  }

  for (const [tripId, tripRaw] of Object.entries(data.trips as Record<string, unknown>)) {
    if (!tripRaw || typeof tripRaw !== 'object') return false;
    const t = tripRaw as Record<string, unknown>;
    if (
      t.id !== tripId ||
      typeof t.name !== 'string' ||
      (t.startDate !== null && typeof t.startDate !== 'number') ||
      (t.coverLocalId !== null && typeof t.coverLocalId !== 'string') ||
      (t.coverUrl !== null && typeof t.coverUrl !== 'string') ||
      typeof t.hostId !== 'string' ||
      typeof t.contributionPerPerson !== 'number' ||
      !Array.isArray(t.members) ||
      !Array.isArray(t.expenses) ||
      !Array.isArray(t.fundEntries) ||
      typeof t.createdAt !== 'number' ||
      (t.archivedAt !== null && typeof t.archivedAt !== 'number')
    ) {
      return false;
    }

    for (const member of t.members) {
      if (!member || typeof member !== 'object') return false;
      const m = member as Record<string, unknown>;
      if (typeof m.id !== 'string' || typeof m.name !== 'string' || typeof m.active !== 'boolean') {
        return false;
      }
    }

    for (const exp of t.expenses) {
      if (!exp || typeof exp !== 'object') return false;
      const e = exp as Record<string, unknown>;
      if (
        typeof e.id !== 'string' ||
        !Number.isSafeInteger(e.amount) ||
        (e.amount as number) <= 0 ||
        typeof e.categoryId !== 'string' ||
        typeof e.description !== 'string' ||
        typeof e.date !== 'number' ||
        !Array.isArray(e.splitBetween) ||
        e.splitBetween.length === 0
      ) {
        return false;
      }
    }

    for (const entry of t.fundEntries) {
      if (!entry || typeof entry !== 'object') return false;
      const f = entry as Record<string, unknown>;
      if (
        typeof f.id !== 'string' ||
        typeof f.memberId !== 'string' ||
        (f.type !== 'deposit' && f.type !== 'personal') ||
        !Number.isSafeInteger(f.amount) ||
        (f.amount as number) <= 0 ||
        typeof f.description !== 'string' ||
        typeof f.date !== 'number'
      ) {
        return false;
      }
    }
  }

  return true;
}
