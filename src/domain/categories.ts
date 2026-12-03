import type { Category, Trip } from './types';

export const BUILT_IN_OTHER_CATEGORY_ID = 'other';

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'food',
    name: 'Ăn uống',
    icon: 'restaurant',
    color: '#FF5252',
    builtIn: true,
  },
  {
    id: 'transport',
    name: 'Di chuyển',
    icon: 'directions_bus',
    color: '#2196F3',
    builtIn: true,
  },
  {
    id: 'lodging',
    name: 'Chỗ ở',
    icon: 'bed',
    color: '#4CAF50',
    builtIn: true,
  },
  {
    id: 'entertainment',
    name: 'Vui chơi',
    icon: 'local_activity',
    color: '#FF9800',
    builtIn: true,
  },
  {
    id: 'shopping',
    name: 'Mua sắm',
    icon: 'shopping_bag',
    color: '#9C27B0',
    builtIn: true,
  },
  {
    id: BUILT_IN_OTHER_CATEGORY_ID,
    name: 'Khác',
    icon: 'more_horiz',
    color: 'primary',
    builtIn: true,
  },
];

export function cloneDefaultCategories(): Category[] {
  return DEFAULT_CATEGORIES.map((category) => ({ ...category }));
}

export function getCategoryById(categories: Category[], categoryId: string): Category {
  const found = categories.find((c) => c.id === categoryId);
  if (found) {
    return found;
  }
  const fallback = categories.find((c) => c.id === BUILT_IN_OTHER_CATEGORY_ID);
  return fallback ?? DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1];
}

export function createCustomCategory(
  name: string,
  existingCategories: Category[],
  id: string,
): Category {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Tên hạng mục không được để trống.');
  }
  const normalized = trimmed.toLocaleLowerCase('vi-VN');
  const duplicate = existingCategories.some(
    (c) => c.name.trim().toLocaleLowerCase('vi-VN') === normalized,
  );
  if (duplicate) {
    throw new Error('Tên hạng mục đã tồn tại.');
  }
  return {
    id,
    name: trimmed,
    icon: 'label',
    color: 'primary',
    builtIn: false,
  };
}

export function deleteCustomCategory(
  categories: Category[],
  trips: Record<string, Trip>,
  categoryId: string,
): { categories: Category[]; trips: Record<string, Trip> } {
  const target = categories.find((c) => c.id === categoryId);
  if (!target) {
    throw new Error('Không tìm thấy hạng mục.');
  }
  if (target.builtIn) {
    throw new Error('Không thể xóa hạng mục mặc định.');
  }

  const nextCategories = categories.filter((c) => c.id !== categoryId);
  const nextTrips: Record<string, Trip> = {};

  for (const [tripId, trip] of Object.entries(trips)) {
    const hasAffectedExpense = trip.expenses.some((e) => e.categoryId === categoryId);
    if (!hasAffectedExpense) {
      nextTrips[tripId] = trip;
      continue;
    }
    nextTrips[tripId] = {
      ...trip,
      expenses: trip.expenses.map((expense) =>
        expense.categoryId === categoryId
          ? { ...expense, categoryId: BUILT_IN_OTHER_CATEGORY_ID }
          : expense,
      ),
    };
  }

  return { categories: nextCategories, trips: nextTrips };
}
