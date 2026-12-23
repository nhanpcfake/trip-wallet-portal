import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BottomNavigation,
  BottomNavigationAccessory,
  BottomNavigationHighlight,
  BottomNavigationHighlightItem,
  BottomNavigationItem,
  BottomNavigationLabel,
} from '@animate-ui/react/primitives/bottom-navigation';
import { ChartColumn } from '@/components/animate-ui/icons/chart-column';
import { Clock } from '@/components/animate-ui/icons/clock';
import { House } from '@/components/animate-ui/icons/house';
import { Plus } from '@/components/animate-ui/icons/plus';
import { Settings } from '@/components/animate-ui/icons/settings';
import { Button } from '@/components/ui/button';
import { useDesktop } from '@/lib/useDesktop';
import { cn } from '@/lib/utils';

interface BottomNavProps {
  hasActiveTrip: boolean;
  onAddExpense: () => void;
  onVisit: () => void;
}

function getActiveTab(pathname: string): string {
  if (pathname === '/' || pathname.startsWith('/expenses')) return 'home';
  if (pathname.startsWith('/report')) return 'report';
  if (pathname.startsWith('/history')) return 'history';
  if (pathname.startsWith('/settings')) return 'settings';
  return '';
}

type NavIconComponent = ComponentType<{
  animate?: boolean;
  size?: number;
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}>;

const NAV_ITEMS = [
  { value: 'home', to: '/', label: 'Home', Icon: House },
  { value: 'report', to: '/report', label: 'Báo cáo', Icon: ChartColumn },
] as const;

const NAV_ITEMS_RIGHT = [
  { value: 'history', to: '/history', label: 'Lịch sử', Icon: Clock },
  { value: 'settings', to: '/settings', label: 'Cài đặt', Icon: Settings },
] as const;

export function BottomNav({ hasActiveTrip, onAddExpense, onVisit }: BottomNavProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const desktopDock = useDesktop() && ['/', '/report', '/history', '/settings'].includes(location.pathname);
  const activeTab = getActiveTab(location.pathname);
  const [tabPresses, setTabPresses] = useState<Record<string, number>>({});
  const [plusPresses, setPlusPresses] = useState(0);

  const hold = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const cancelHold = () => window.clearTimeout(hold.current);
  useEffect(() => cancelHold, [location.pathname]);

  const renderTab = (item: {
    value: string;
    to: string;
    label: string;
    Icon: NavIconComponent;
  }) => {
    const isActive = activeTab === item.value;
    const ItemIcon = item.Icon;
    const presses = tabPresses[item.value] ?? 0;

    return (
      <BottomNavigationHighlightItem key={item.value} value={item.value}>
        <BottomNavigationItem value={item.value} asChild>
          <Link
            to={item.to}
            onClick={() =>
              setTabPresses((prev) => ({
                ...prev,
                [item.value]: (prev[item.value] ?? 0) + 1,
              }))
            }
            className={cn(
              'group/tab flex w-16 flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[11px] leading-4 font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-[4.75rem] data-[minimized]:w-10 data-[minimized]:gap-0 data-[minimized]:py-2.5 sm:data-[minimized]:w-10',
              isActive
                ? 'text-pastel-ink'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <ItemIcon
              key={presses}
              animate={presses > 0}
              aria-hidden="true"
              size={20}
              className={cn('shrink-0', desktopDock && 'motion-safe:transition-transform motion-safe:group-hover/tab:-translate-y-0.5')}
            />
            <BottomNavigationLabel show="always">
              {item.label}
            </BottomNavigationLabel>
          </Link>
        </BottomNavigationItem>
      </BottomNavigationHighlightItem>
    );
  };

  const action = (
    <BottomNavigationAccessory className={cn('flex shrink-0 items-center justify-center', desktopDock ? 'mx-2 size-14' : 'size-16 data-[minimized]:size-12')}>
      <Button
        size="icon"
        aria-label={hasActiveTrip ? 'Thêm chi tiêu' : 'Tạo chuyến mới'}
        title={hasActiveTrip ? 'Nhấn giữ để ghi lại nơi đã ghé' : undefined}
        onPointerDown={event => {
          held.current = false;
          if (!hasActiveTrip || event.button !== 0) return;
          cancelHold();
          hold.current = window.setTimeout(() => {
            held.current = true;
            onVisit();
          }, 500);
        }}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={event => { if (hasActiveTrip) event.preventDefault(); }}
        onClick={event => {
          if (held.current && event.detail !== 0) return;
          setPlusPresses((n) => n + 1);
          if (hasActiveTrip) {
            onAddExpense();
          } else {
            navigate('/setup');
          }
        }}
        className="size-full rounded-full"
      >
        <Plus
          key={plusPresses}
          animate={plusPresses > 0}
          aria-hidden="true"
          size={28}
          className="transition-transform duration-200 group-data-[minimized]/nav:scale-85"
        />
      </Button>
    </BottomNavigationAccessory>
  );

  return (
    <BottomNavigation
      value={activeTab}
      scrollBehavior={desktopDock ? 'none' : 'minimize'}
      aria-label="Điều hướng chính"
      className="group/nav pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="pointer-events-auto mx-auto flex max-w-app items-center justify-center gap-2.5 px-3">
        <BottomNavigationHighlight className="inset-0 rounded-full border-2 border-border bg-pastel-mint">
          <div className={cn(
            'inline-flex items-center gap-0.5 rounded-full border-[3px] border-border shadow-floating',
            desktopDock ? 'bg-card/85 p-1.5 backdrop-blur-xl' : 'bg-card p-1',
          )}>
            {NAV_ITEMS.map(renderTab)}
            {desktopDock && action}
            {NAV_ITEMS_RIGHT.map(renderTab)}
          </div>
        </BottomNavigationHighlight>

        {!desktopDock && action}
      </div>
    </BottomNavigation>
  );
}
