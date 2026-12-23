import { expect, test, type Page } from '@playwright/test';

async function dismissRecoveryDialogIfVisible(page: Page) {
  const btn = page.getByRole('button', { name: 'Để sau' });
  try {
    await btn.waitFor({ state: 'visible', timeout: 1500 });
    await btn.click();
    await btn.waitFor({ state: 'hidden', timeout: 2000 });
  } catch {
    // Dialog only appears when Supabase env vars are configured
  }
}

test('main flow: setup 3-person trip, add expense, join 4th member, check report & reload persistence', async ({
  page,
}) => {
  await page.goto('/');

  // Redirects to /setup when empty
  await expect(page.getByText('Tạo quỹ chuyến đi mới')).toBeVisible();

  await page.getByLabel(/Tên chuyến/i).fill('Đà Lạt E2E');
  await page.getByLabel(/Thành viên/i).fill('A, B, C');
  await page.getByLabel(/Mức đóng mỗi người/i).fill('1000000');
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();

  await dismissRecoveryDialogIfVisible(page);
  await expect(page.getByTestId('home-remaining-amount')).toContainText('3.000.000');

  // Add 900.000 expense using NumPad
  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
  await page.getByRole('button', { name: 'Chọn ngày trên lịch' }).click();
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await page.getByRole('button', { name: '9', exact: true }).click();
  await page.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('button', { name: '000', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();

  await expect(page.getByTestId('home-remaining-amount')).toContainText('2.100.000');

  // Reload page and confirm IndexedDB persistence
  await page.reload();
  await expect(page.getByTestId('home-remaining-amount')).toContainText('2.100.000');

  // Add member D with 1.000.000
  await page.getByRole('link', { name: 'Thành viên' }).click();
  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await page.getByLabel(/Tên thành viên/i).fill('D');
  await page.getByRole('button', { name: 'Thêm thành viên' }).click();
  await expect(page.getByTestId('member-card-D')).toBeVisible();

  // Go back and add 400.000 among all 4
  await page.getByRole('link', { name: 'Quay lại trang chủ' }).click();
  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
  await page.getByRole('button', { name: '4', exact: true }).click();
  await page.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('button', { name: '000', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();

  await expect(page.getByTestId('home-remaining-amount')).toContainText('2.700.000');

  // Report check
  await page.getByRole('link', { name: 'Báo cáo', exact: true }).click();
  await expect(page.getByTestId('report-remaining-amount')).toContainText('2.700.000');
  await expect(page.getByTestId('settlement-B')).toContainText('600.000');
  await expect(page.getByTestId('settlement-D')).toContainText('900.000');
  await expect(page.getByTestId('chart-donut')).toBeVisible();
  await expect(page.getByTestId('member-card-D')).toBeVisible();
  const settlement = (await page.getByTestId('settlement-D').boundingBox())!;
  const chart = (await page.getByTestId('chart-donut').boundingBox())!;
  expect(chart.x).toBeGreaterThan(settlement.x + settlement.width);

  await page.setViewportSize({ width: 375, height: 667 });
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await page.getByRole('button', { name: 'Chia sẻ quyết toán' }).click();
  const summary = page.getByLabel('Nội dung để sao chép');
  await expect(summary).toHaveValue(/Đà Lạt E2E/);
  await expect(summary).toHaveValue(/600\.000/);
  await page.keyboard.press('Escape');
  await expect(summary).toBeHidden();
  await expect(page.getByTestId('chart-donut')).toHaveCount(0);
  await page.getByText('Chi tiêu theo hạng mục', { exact: true }).click();
  await expect(page.getByTestId('chart-donut')).toBeVisible();
  await page.getByText(/Chi tiết từng thành viên/).click();
  await expect(page.getByTestId('member-card-D')).toBeVisible();
});

test('offline PWA: works completely offline including reload and adding expenses', async ({
  context,
  page,
}) => {
  await page.goto('/setup');
  await page.evaluate(async () => {
    await navigator.serviceWorker?.ready;
  });

  await page.getByLabel(/Tên chuyến/i).fill('Offline Trip');
  await page.getByLabel(/Thành viên/i).fill('An, Bình');
  await page.getByLabel(/Mức đóng mỗi người/i).fill('500000');
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();

  await dismissRecoveryDialogIfVisible(page);
  await expect(page.getByTestId('home-remaining-amount')).toContainText('1.000.000');

  // Switch browser offline
  await context.setOffline(true);

  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await page.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('button', { name: '000', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();

  await expect(page.getByTestId('home-remaining-amount')).toContainText('750.000');

  // Reload while offline — served from SW precache & IndexedDB
  await page.reload();
  await expect(page.getByTestId('home-remaining-amount')).toContainText('750.000');
  await context.setOffline(false);
});

test('trip start date stays in sync with the calendar on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('button', { name: /Ngày đi/ }).click();
  const date = page.locator('#trip-start-date');
  const calendar = page.getByRole('button', { name: 'Chọn ngày trên lịch' });
  await date.fill('29022028');
  await expect(date).toHaveValue('29/02/2028');
  await calendar.click();
  const dialog = page.getByRole('dialog', { name: 'Chọn ngày' });
  await expect(dialog.getByRole('button', { name: '29/02/2028' })).toBeVisible();
  await dialog.getByLabel('Chọn tháng').selectOption('3');
  await dialog.getByRole('button', { name: '30/04/2028' }).click();
  await expect(date).toHaveValue('30/04/2028');
  await calendar.click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(date).toHaveValue('30/04/2028');
});

test('reuse an archived group with a new contribution and different members', async ({ page }) => {
  // Exercise local persistence without a cloud restore racing the reload.
  await page.route('**/rest/v1/**', route => route.abort());
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/setup');
  await page.getByLabel('Tên chuyến').fill('Hội An');
  await page.getByLabel(/Thành viên/).fill('An, Bình, Chi');
  await page.getByRole('button', { name: '500k' }).click();
  await page.getByLabel('Chủ xị Bình').click();
  const start = page.getByRole('button', { name: 'BẮT ĐẦU NGAY' });
  await expect(start).toBeInViewport({ ratio: 1 });
  await start.click();
  await dismissRecoveryDialogIfVisible(page);
  await page.getByRole('link', { name: 'Báo cáo', exact: true }).click();
  await page.getByRole('slider').press('End');
  await expect(page.getByText('ĐÃ KẾT THÚC', { exact: true })).toBeVisible();
  await page.goto('/setup');
  await page.getByLabel('Tên chuyến').fill('Huế');
  const group = page.getByRole('button', { name: /Hội An/ });
  await group.click();
  await expect(page.getByLabel('Chủ xị Bình')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Chọn lại nhóm' }).click();
  await group.click();
  await expect(page.getByLabel(/Mức đóng mỗi người/)).toHaveValue('');
  await page.getByLabel('Bỏ An').click();
  await page.getByRole('button', { name: '1tr' }).click();
  await start.click();
  await expect(page.getByTestId('home-remaining-amount')).toContainText('2.000.000');
  await expect(page.getByRole('heading', { name: 'Huế' })).toBeVisible();
});
