import { expect, test, type Page } from '@playwright/test';

async function dismissRecoveryDialogIfVisible(page: Page) {
  const btn = page.getByRole('button', { name: 'Tôi đã lưu link an toàn' });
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
