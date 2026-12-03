import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { MaterialIcon } from './MaterialIcon';

interface BottomNavProps {
  hasActiveTrip: boolean;
  onAddExpense: () => void;
}

export function BottomNav({ hasActiveTrip, onAddExpense }: BottomNavProps) {
  const [visible, setVisible] = useState(true);
  const lastYRef = useRef(0);
  const navigate = useNavigate();

  useEffect(() => {
    lastYRef.current = window.scrollY;
    const onScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastYRef.current;

      if (currentY < 32) {
        setVisible(true);
      } else if (delta > 8) {
        setVisible(false);
      } else if (delta < -8) {
        setVisible(true);
      }

      lastYRef.current = currentY;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-semibold transition-colors',
      isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
    );

  return (
    <motion.nav
      aria-label="Điều hướng chính"
      initial={false}
      animate={{ y: visible ? 0 : 96, opacity: visible ? 1 : 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="pointer-events-auto mx-auto flex max-w-[540px] items-center justify-between px-3">
        <div className="flex w-full items-center rounded-full border bg-card/95 px-2 py-1.5 shadow-lg backdrop-blur-md">
          <NavLink to="/" end className={navLinkClass}>
            <MaterialIcon name="home" size={22} />
            <span>Home</span>
          </NavLink>

          <NavLink to="/report" className={navLinkClass}>
            <MaterialIcon name="pie_chart" size={22} />
            <span>Báo cáo</span>
          </NavLink>

          <div className="flex flex-1 justify-center">
            <button
              type="button"
              aria-label="Thêm chi tiêu"
              onClick={() => {
                if (hasActiveTrip) {
                  onAddExpense();
                } else {
                  navigate('/setup');
                }
              }}
              className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform active:scale-95 cursor-pointer"
            >
              <MaterialIcon name="add" size={26} />
            </button>
          </div>

          <NavLink to="/history" className={navLinkClass}>
            <MaterialIcon name="history" size={22} />
            <span>Lịch sử</span>
          </NavLink>

          <NavLink to="/settings" className={navLinkClass}>
            <MaterialIcon name="settings" size={22} />
            <span>Cài đặt</span>
          </NavLink>
        </div>
      </div>
    </motion.nav>
  );
}
