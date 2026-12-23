import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 667 }, serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.goto('/setup');
  await page.getByLabel('Tên chuyến').fill('Đà Lạt');
  await page.getByLabel(/Thành viên/).fill('An, Bình, Chi');
  await page.getByRole('button', { name: '500k' }).click();
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();
  const later = page.getByRole('button', { name: 'Để sau' });
  if (await later.isVisible()) await later.click();
  await page.getByRole('link', { name: 'Thành viên', exact: true }).click();
});

test('deposits and personal spending update only the selected person and fund', async ({ page }) => {
  const member = page.getByTestId('member-card-Bình');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await member.click();
  await button('Đóng thêm').click();
  await expect(page.getByLabel(/Số tiền/)).toHaveValue('500,000');
  await button('Lưu 500,000 đ').click();
  await expect(member).toContainText('+1.000.000');
  await expect(page.getByText(/Quỹ còn/)).toContainText('2.000.000');
  await button('Chi riêng').click();
  await expect(page.getByLabel(/Số tiền/)).toHaveValue('');
  await page.getByLabel(/Số tiền/).fill('120000');
  await button('Ghi chú').click();
  await page.getByLabel('Ghi chú giao dịch').fill('Vé xe');
  await button('Lưu 120,000 đ').click();
  await expect(member).toContainText('+880.000');
  await expect(page.getByText(/Quỹ còn/)).toContainText('1.880.000');
  await expect(page.getByTestId('member-card-An')).toContainText('+500.000');
  await button('Lịch sử quỹ (3)').click();
  await page.getByText('Vé xe').click();
  await page.getByLabel(/Số tiền/).fill('150000');
  await button('Cập nhật 150,000 đ').click();
  await expect(member).toContainText('+850.000');
  await page.getByText('Vé xe').click();
  await button('Xóa khoản này').click();
  await button('Hủy').click();
  await expect(page.getByLabel('Ghi chú giao dịch')).toHaveValue('Vé xe');
  await button('Xóa khoản này').click();
  await button('Xóa giao dịch').click();
  await expect(member).toContainText('+1.000.000');
  await expect(page.getByText(/Quỹ còn/)).toContainText('2.000.000');
});

test('participation can be undone and only unreferenced members can be deleted', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const member = page.getByTestId('member-card-Bình');
  await member.click();
  await button('Quản lý Bình').click();
  await expect(button('Xóa thành viên')).toHaveCount(0);
  await button('Rút lui').click();
  await expect(member).toContainText('Đã rút lui');
  await expect(member).toContainText('+500.000');
  await button('Hoàn tác').click();
  await expect(member).not.toContainText('Đã rút lui');
  await button('Thêm').click();
  await page.getByLabel(/Tên thành viên/).fill('Minh');
  await button('Chưa đóng quỹ').click();
  await button('Thêm thành viên').click();
  await expect(page.getByText(/Quỹ còn/)).toContainText('1.500.000');
  await page.getByTestId('member-card-Minh').click();
  await button('Quản lý Minh').click();
  await button('Đổi tên').click();
  await page.getByLabel('Tên mới').fill('Mai');
  await button('Lưu tên').click();
  await button('Quản lý Mai').click();
  await button('Xóa thành viên').click();
  await expect(page.getByText('Xóa thành viên Mai?')).toBeVisible();
  await button('Xóa thành viên').click();
  await expect(page.getByTestId('member-card-Mai')).toHaveCount(0);
});
