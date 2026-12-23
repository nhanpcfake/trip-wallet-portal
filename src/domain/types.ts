export interface Member {
  id: string;
  name: string;
  active: boolean;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  builtIn: boolean;
}

export interface Place {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export interface Expense {
  place?: Place;
  id: string;
  amount: number; // số nguyên > 0
  categoryId: string;
  description: string; // trống thì lấy tên hạng mục
  date: number; // ms
  splitBetween: string[]; // memberId, >= 1, không trùng
}

export interface FundEntry {
  id: string;
  memberId: string;
  type: 'deposit' | 'personal';
  amount: number; // số nguyên > 0, dấu do type quyết định
  description: string;
  date: number;
}

export interface Trip {
  id: string;
  name: string;
  startDate: number | null;
  coverLocalId: string | null; // ảnh trong IndexedDB
  coverUrl: string | null; // ảnh bìa trên ImageKit CDN
  hostId: string;
  contributionPerPerson: number;
  members: Member[];
  expenses: Expense[];
  visitedPlaces?: Place[];
  fundEntries: FundEntry[];
  createdAt: number;
  archivedAt: number | null;
}

export interface AppData {
  schemaVersion: 1;
  activeTripId: string | null;
  trips: Record<string, Trip>;
  categories: Category[];
}

export interface MemberSummary {
  memberId: string;
  name: string;
  active: boolean;
  isHost: boolean;
  deposited: number;
  shared: number;
  personal: number;
  balance: number; // deposited - shared - personal
}

export type SettlementDirection = 'pay_host' | 'host_refund' | 'settled';

export interface SettlementItem {
  memberId: string;
  memberName: string;
  direction: SettlementDirection;
  amount: number;
}

export interface TripSummary {
  collected: number;
  totalExpense: number;
  totalPersonal: number;
  totalSpent: number;
  remaining: number;
  progress: number;
  memberSummaries: Record<string, MemberSummary>;
  orderedMembers: MemberSummary[];
  expenseSplits: Record<string, Record<string, number>>;
  settlements: SettlementItem[];
  hostKeptAfterSettlement: number;
}

export interface CategorySpending {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  count: number;
  percentage: number;
}
