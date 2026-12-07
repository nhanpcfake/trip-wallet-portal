import {
  BedDouble,
  Bus,
  type LucideIcon,
  MoreHorizontal,
  ShoppingBag,
  Tag,
  Ticket,
  Utensils,
} from 'lucide-react';

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  restaurant: Utensils,
  directions_bus: Bus,
  bed: BedDouble,
  local_activity: Ticket,
  shopping_bag: ShoppingBag,
  more_horiz: MoreHorizontal,
  label: Tag,
};

interface CategoryIconProps {
  name: string;
  className?: string;
  size?: number;
}

export function CategoryIcon({ name, className, size = 18 }: CategoryIconProps) {
  const Icon = CATEGORY_ICON_MAP[name] ?? Tag;
  return <Icon aria-hidden="true" size={size} className={className} />;
}

export function resolveCategoryColor(color: string): string {
  return color === 'primary' ? 'var(--primary)' : color;
}

export function resolveCategoryForeground(color: string): string {
  return color === 'primary'
    ? 'var(--primary-foreground)'
    : 'var(--category-foreground)';
}
