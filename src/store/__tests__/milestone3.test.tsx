import { MotionConfig } from 'motion/react';
import { render, screen, waitFor, within } from '@testing-library/react';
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
          <MotionConfig skipAnimations>
            <AppRoutes />
          </MotionConfig>
        </MemoryRouter>
      </SyncProvider>
    </ToastProvider>,
  );
}

describe('Milestone 3: Members, Report, EditTrip & 4-person UI scenario', () => {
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

  it('executes the 4-person scenario (A, B, C then D joins) across Setup, Home, Members, Report & EditTrip', async () => {
    const user = userEvent.setup();
    renderAt('/setup');

    // 1. Setup A, B, C with 1,000,000 each
    await user.type(screen.getByLabelText(/Tên chuyến/i), 'Đà Nẵng');
    await user.type(screen.getByLabelText(/Thành viên/i), 'A, B, C');
    await user.type(screen.getByLabelText(/Mức đóng mỗi người/i), '1000000');
    expect(screen.getByLabelText(/Mức đóng mỗi người/i)).toHaveValue('1,000,000');
    await user.click(screen.getByRole('button', { name: 'BẮT ĐẦU NGAY' }));

    expect(await screen.findByText('Đà Nẵng')).toBeInTheDocument();
    expect(screen.getByTestId('home-remaining-amount').textContent).toContain('3.000.000');

    // 2. Spend 900,000 among A, B, C
    await user.click(screen.getByRole('button', { name: 'Thêm chi tiêu' }));
    await user.click(screen.getByRole('button', { name: '9' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '000' }));
    expect(screen.getByTestId('expense-amount-display')).toHaveTextContent('900,000');
    await user.click(screen.getByRole('button', { name: /Lưu hóa đơn/ }));

    await waitFor(() => {
      expect(screen.queryByText('Chi tiêu mới')).not.toBeInTheDocument();
      expect(screen.getByTestId('home-remaining-amount').textContent).toContain('2.100.000');
    });

    // 3. Go to /members, add D with 1,000,000
    await user.click(screen.getByRole('link', { name: 'Thành viên' }));
    expect(await screen.findByText('Thành viên & Quỹ')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Thêm' }));
    await user.type(screen.getByLabelText(/Tên thành viên/i), 'D');
    expect(screen.getByLabelText(/Số tiền đóng ban đầu/i)).toHaveValue('1,000,000');
    await user.click(screen.getByRole('button', { name: 'Thêm thành viên' }));

    await waitFor(() => {
      expect(screen.queryByText('Thêm thành viên mới')).not.toBeInTheDocument();
      expect(screen.getByTestId('member-card-D')).toBeInTheDocument();
    });

    // Old expense did NOT affect D (D has 1.000.000, A/B/C have 700.000)
    expect(within(screen.getByTestId('member-card-A')).getByText(/700\.000/)).toBeInTheDocument();
    const newMember = screen.getByTestId('member-card-D');
    expect(newMember).toHaveTextContent('1.000.000');
    expect(newMember).toHaveAttribute('aria-expanded', 'false');
    await user.click(newMember);
    expect(screen.getByText('Đã đóng').nextElementSibling).toHaveTextContent('1.000.000');
    expect(screen.getByText('Chi chung').nextElementSibling).toHaveTextContent('0 đ');

    // Go back Home and spend 400,000 among A, B, C, D
    await user.click(screen.getByRole('link', { name: 'Quay lại trang chủ' }));
    expect(await screen.findByText('Đà Nẵng')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Thêm chi tiêu' }));
    await user.click(screen.getByRole('button', { name: '4' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '000' }));
    await user.click(screen.getByRole('button', { name: /Lưu hóa đơn/ }));

    await waitFor(() => {
      expect(screen.queryByText('Chi tiêu mới')).not.toBeInTheDocument();
      expect(screen.getByTestId('home-remaining-amount').textContent).toContain('2.700.000');
    });

    // 4. Open /report and check balances & settlements
    await user.click(screen.getByRole('link', { name: 'Báo cáo' }));
    expect(await screen.findByText('Báo cáo & Quyết toán')).toBeInTheDocument();
    expect(screen.getByTestId('report-remaining-amount').textContent).toContain('2.700.000');
    expect(screen.queryByTestId('chart-donut')).not.toBeInTheDocument();
    await user.click(screen.getByText('Chi tiêu theo hạng mục'));
    await waitFor(() => expect(screen.getByTestId('chart-donut')).toBeVisible());

    expect(screen.getByTestId('settlement-A')).toHaveTextContent('A nhận 600.000');
    expect(screen.getByTestId('settlement-A').closest('ul')?.previousElementSibling).toHaveTextContent('2.700.000');
    expect(screen.getByTestId('settlement-B')).toHaveTextContent('B nhận');
    expect(screen.getByTestId('settlement-B').textContent).toContain('600.000');
    expect(screen.getByTestId('settlement-C').textContent).toContain('600.000');
    expect(screen.getByTestId('settlement-D').textContent).toContain('900.000');

    // 5. Visit /edit-trip, verify read-only contribution and update trip name
    await user.click(screen.getByRole('link', { name: 'Home' }));
    await user.click(screen.getByRole('button', { name: 'Tùy chọn chuyến đi' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sửa thông tin chuyến' }));
    expect(await screen.findByText('Mức đóng mỗi người (chỉ hiển thị)')).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Tên chuyến/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Đà Nẵng Hội An');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await screen.findByText('Đà Nẵng Hội An')).toBeInTheDocument();
  });

  it('switches to Bar chart when > 5 categories have spending and archives trip on finish', async () => {
    const user = userEvent.setup();
    renderAt('/setup');

    await user.type(screen.getByLabelText(/Tên chuyến/i), 'Xuyên Việt');
    await user.type(screen.getByLabelText(/Thành viên/i), 'An, Bình');
    await user.type(screen.getByLabelText(/Mức đóng mỗi người/i), '500000');
    await user.click(screen.getByRole('button', { name: 'BẮT ĐẦU NGAY' }));

    expect(await screen.findByText('Xuyên Việt')).toBeInTheDocument();

    // Add 6 expenses across all 6 built-in categories
    const catIds = ['food', 'transport', 'lodging', 'entertainment', 'shopping', 'other'];
    for (const catId of catIds) {
      useTripStore.getState().addExpense({
        amount: 50_000,
        categoryId: catId,
        description: `Chi ${catId}`,
        date: Date.now(),
        splitBetween: useTripStore
          .getState()
          .appData.trips[useTripStore.getState().appData.activeTripId!].members.map(
            (m) => m.id,
          ),
      });
    }

    await user.click(screen.getByRole('link', { name: 'Báo cáo' }));
    await user.click(screen.getByText('Chi tiêu theo hạng mục'));
    await waitFor(() => expect(screen.getByTestId('chart-bar')).toBeVisible());

    const finishSlider = screen.getByRole('slider', { name: /Trượt để kết thúc & lưu/i });
    finishSlider.focus();
    await user.keyboard('{End}');

    expect(await screen.findByText('Chi tiết lịch sử', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(useTripStore.getState().appData.activeTripId).toBeNull();
  });
});
