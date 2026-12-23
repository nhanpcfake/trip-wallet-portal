import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '@/App';
import { ToastProvider } from '@/components/ToastProvider';
import { cloneDefaultCategories } from '@/domain';
import { idbStateStorage } from '@/storage/idb';
import { useTripStore } from '@/store/useTripStore';
import { SyncProvider } from '@/sync/SyncContext';

function renderAt(initialPath: string) {
  return render(
    <ToastProvider>
      <SyncProvider enabledOverride={false}>
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes />
        </MemoryRouter>
      </SyncProvider>
    </ToastProvider>,
  );
}

describe('Milestone 2: Store, Setup, Home, ExpenseSheet, Expenses & IDB persistence', () => {
  beforeEach(async () => {
    window.matchMedia =
      window.matchMedia ||
      ((query: string) =>
        ({
          matches: false,
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList);

    await idbStateStorage.removeItem('trip-wallet-app-state');
    useTripStore.setState({
      appData: {
        schemaVersion: 1,
        activeTripId: null,
        trips: {},
        categories: cloneDefaultCategories(),
      },
      theme: 'light',
      hasHydrated: true,
    });
  });

  it('redirects to /setup when no active trip, creates a trip, adds/edits/deletes expense, and persists in IndexedDB', async () => {
    const user = userEvent.setup();
    renderAt('/');

    // Redirected to /setup
    expect(await screen.findByText('Tạo quỹ chuyến đi mới')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Tên chuyến/i), 'Đà Lạt 2026');
    await user.type(screen.getByLabelText(/Thành viên/i), 'An, Bình, Chi');
    await user.type(screen.getByLabelText(/Mức đóng mỗi người/i), '1000000');

    expect(screen.getByText(/Tổng quỹ dự kiến:/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'BẮT ĐẦU NGAY' }));

    // Navigated to Home
    expect(await screen.findByText('Đà Lạt 2026')).toBeInTheDocument();
    expect(screen.getByTestId('home-remaining-amount').textContent).toContain('3.000.000');

    // Open expense sheet from bottom nav +
    await user.click(screen.getByRole('button', { name: 'Thêm chi tiêu' }));
    expect(await screen.findByText('Chi tiêu mới')).toBeInTheDocument();

    // 000 should be disabled while amount is 0
    const saveBtn = screen.getByRole('button', { name: 'Lưu hóa đơn' });
    expect(saveBtn).toBeDisabled();
    expect(screen.getByRole('button', { name: '000' })).toBeDisabled();

    // Enter 900.000 via NumPad
    await user.click(screen.getByRole('button', { name: '9' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '000' }));

    await user.click(screen.getByRole('button', { name: 'Ghi chú' }));
    await user.type(screen.getByLabelText('Ghi chú hóa đơn'), 'Lẩu gà');
    expect(saveBtn).toBeEnabled();
    await user.click(saveBtn);

    // Home remaining updates to 2.100.000
    await waitFor(() => {
      expect(screen.getByTestId('home-remaining-amount').textContent).toContain('2.100.000');
    });

    // Verify IndexedDB persisted the exact trip and expense
    let persistedSnapshot: string | null = null;
    await waitFor(async () => {
      const raw = await idbStateStorage.getItem('trip-wallet-app-state');
      expect(raw).not.toBeNull();
      const parsed = JSON.parse(raw!);
      expect(parsed.state.appData.activeTripId).toBeTruthy();
      const trip = parsed.state.appData.trips[parsed.state.appData.activeTripId];
      expect(trip.name).toBe('Đà Lạt 2026');
      expect(trip.expenses).toHaveLength(1);
      expect(trip.expenses[0].amount).toBe(900_000);
      persistedSnapshot = raw;
    });

    // Simulate page reload: wipe memory state, restore persisted IDB snapshot, and rehydrate
    await act(async () => {
      useTripStore.setState({
        appData: {
          schemaVersion: 1,
          activeTripId: null,
          trips: {},
          categories: cloneDefaultCategories(),
        },
        hasHydrated: false,
      });
      await idbStateStorage.setItem('trip-wallet-app-state', persistedSnapshot!);
      await useTripStore.persist.rehydrate();
    });

    expect(useTripStore.getState().appData.activeTripId).toBeTruthy();
    expect(await screen.findByText('Đà Lạt 2026')).toBeInTheDocument();

    // Navigate to /expenses and expand/edit/delete
    await user.click(screen.getByRole('link', { name: 'Xem hóa đơn' }));
    expect(await screen.findByText('Danh sách hóa đơn')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Chi tiết chia tiền · Lẩu gà/ }));
    expect(screen.getByText('Chi tiết chia tiền')).toBeInTheDocument();
    expect(screen.getAllByText(/300\.000/).length).toBeGreaterThanOrEqual(3);

    // Edit to 600.000
    await user.click(screen.getByText('Lẩu gà'));
    expect(await screen.findByText('Sửa hóa đơn')).toBeInTheDocument();
    for (let i = 0; i < 6; i += 1) {
      await user.click(screen.getByRole('button', { name: 'Xóa một chữ số' }));
    }
    await user.click(screen.getByRole('button', { name: '6' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '000' }));
    await user.click(screen.getByRole('button', { name: /Cập nhật hóa đơn/ }));

    await waitFor(() => {
      expect(screen.queryByText('Sửa hóa đơn')).not.toBeInTheDocument();
      expect(screen.getByText(/Tổng 600\.000/)).toBeInTheDocument();
    });

    // Delete expense with confirmation
    await user.click(screen.getByRole('button', { name: 'Xóa' }));
    await user.click(screen.getByRole('button', { name: 'Xóa hóa đơn' }));

    expect(await screen.findByText('Chưa có hóa đơn nào')).toBeInTheDocument();
  });
});
