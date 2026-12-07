import { useEffect, useState, type ReactNode } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import type { Expense } from '@/domain';
import { BottomNav } from '@/components/BottomNav';
import { ConflictDialog } from '@/components/ConflictDialog';
import { ExpenseSheet } from '@/components/ExpenseSheet';
import { RecoveryKeyDialog } from '@/components/RecoveryKeyDialog';
import { SnowBackdrop } from '@/components/SnowBackdrop';
import { ThemeEffect } from '@/components/ThemeEffect';
import { ToastProvider } from '@/components/ToastProvider';
import { EditTripPage } from '@/pages/EditTripPage';
import { ExpensesPage } from '@/pages/ExpensesPage';
import { HistoryDetailPage } from '@/pages/HistoryDetailPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { HomePage } from '@/pages/HomePage';
import { MembersPage } from '@/pages/MembersPage';
import { ReportPage } from '@/pages/ReportPage';
import { RestorePage } from '@/pages/RestorePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { SetupPage } from '@/pages/SetupPage';
import { SharePage } from '@/pages/SharePage';
import { SharedTripPage } from '@/pages/SharedTripPage';
import { requestPersistentStorage } from '@/storage/idb';
import { selectActiveTrip, useTripStore } from '@/store/useTripStore';
import { SyncProvider, useOptionalSync } from '@/sync/SyncContext';

function HostAppRoutes() {
  const location = useLocation();
  const hasHydrated = useTripStore((s) => s.hasHydrated);
  const activeTrip = useTripStore(selectActiveTrip);

  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  if (!hasHydrated) {
    return (
      <>
        <ThemeEffect />
        <div className="mx-auto flex min-h-dvh max-w-app items-center justify-center px-4">
          <div className="rounded-full border-[3px] border-border bg-card px-5 py-2.5 text-sm font-bold text-foreground shadow-card">
            Đang tải dữ liệu...
          </div>
        </div>
      </>
    );
  }

  const hasActiveTrip = activeTrip !== null;
  const showBottomNav = [
    '/',
    '/expenses',
    '/report',
    '/history',
    '/settings',
  ].includes(location.pathname);

  const openCreateExpense = () => {
    setEditingExpense(null);
    setExpenseSheetOpen(true);
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpenseSheetOpen(true);
  };

  const requireTrip = (element: React.ReactNode) =>
    hasActiveTrip ? element : <Navigate to="/setup" replace />;

  return (
    <>
      <ThemeEffect />
      <Routes>
        <Route
          path="/setup"
          element={hasActiveTrip ? <Navigate to="/" replace /> : <SetupPage />}
        />
        <Route
          path="/"
          element={requireTrip(
            <HomePage
              onCreateExpense={openCreateExpense}
              onEditExpense={openEditExpense}
            />,
          )}
        />
        <Route
          path="/expenses"
          element={requireTrip(
            <ExpensesPage
              onCreateExpense={openCreateExpense}
              onEditExpense={openEditExpense}
            />,
          )}
        />
        <Route path="/report" element={requireTrip(<ReportPage />)} />
        <Route path="/members" element={requireTrip(<MembersPage />)} />
        <Route path="/edit-trip" element={requireTrip(<EditTripPage />)} />
        <Route path="/share" element={requireTrip(<SharePage />)} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/history/:id" element={<HistoryDetailPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/restore" element={<RestorePage />} />
        <Route
          path="*"
          element={<Navigate to={hasActiveTrip ? '/' : '/setup'} replace />}
        />
      </Routes>

      {showBottomNav && (
        <BottomNav hasActiveTrip={hasActiveTrip} onAddExpense={openCreateExpense} />
      )}

      {hasActiveTrip && (
        <ExpenseSheet
          open={expenseSheetOpen}
          onOpenChange={setExpenseSheetOpen}
          editingExpense={editingExpense}
        />
      )}

      <RecoveryKeyDialog />
      <ConflictDialog />
    </>
  );
}

export function AppRoutes() {
  const location = useLocation();
  const existingSync = useOptionalSync();

  let content: ReactNode;
  if (location.pathname === '/s') {
    content = <SharedTripPage adapterOverride={existingSync?.adapter} />;
  } else if (existingSync) {
    content = <HostAppRoutes />;
  } else {
    content = (
      <SyncProvider>
        <HostAppRoutes />
      </SyncProvider>
    );
  }

  return (
    <>
      <SnowBackdrop />
      <div className="relative z-10">{content}</div>
    </>
  );
}

export function App() {
  return (
    <ToastProvider>
      <SyncProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </SyncProvider>
    </ToastProvider>
  );
}

export default App;
