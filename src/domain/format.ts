import type { SettlementItem } from './types';

export function groupSettlements(items: SettlementItem[]) {
  const transfers = [
    ...items.filter(item => item.direction === 'pay_host'),
    ...items.filter(item => item.direction === 'host_refund'),
  ];
  const settled = items.filter(item => item.direction === 'settled');
  return { transfers, settled };
}

export function formatSettlementLabel(item: SettlementItem, hostName: string): string {
  if (item.direction === 'pay_host') return `${item.memberName} trả cho ${hostName}`;
  if (item.direction === 'host_refund') return `${hostName} hoàn cho ${item.memberName}`;
  return `${item.memberName} đã cân`;
}

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export function formatAmountInput(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatEntryVnd(amount: number): string {
  return `${formatAmountInput(String(amount))}\u00a0đ`;
}

export function formatVnd(amount: number): string {
  return vndFormatter.format(amount).replace('₫', 'đ');
}

export function formatCompactVnd(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);

  if (abs >= 1_000_000) {
    const value = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${sign}${value}m`;
  }
  if (abs >= 1_000) {
    const value = (abs / 1_000).toFixed(1).replace(/\.0$/, '');
    if (value === '1000') {
      return `${sign}1m`;
    }
    return `${sign}${value}k`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function formatDateDDMMYYYY(ms: number): string {
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear());
  return `${day}/${month}/${year}`;
}

export function formatDateTimeDDMMYYYY(ms: number): string {
  const d = new Date(ms);
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes} ${formatDateDDMMYYYY(ms)}`;
}

export function formatDateInputMasked(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function parseStrictDateDDMMYYYY(input: string): number | null {
  const trimmed = input.trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }

  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date.getTime();
}

export function getLocalDayKey(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTripDayLabel(startDate: number | null, nowMs = Date.now()): string {
  if (startDate === null) {
    return 'NGÀY 1';
  }
  const start = new Date(startDate);
  const now = new Date(nowMs);

  const startUtcDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const nowUtcDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((nowUtcDay - startUtcDay) / 86_400_000);

  if (diffDays < 0) {
    return 'SẮP KHỞI HÀNH';
  }
  return `NGÀY ${diffDays + 1}`;
}

export function normalizeVietnameseSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();
}
