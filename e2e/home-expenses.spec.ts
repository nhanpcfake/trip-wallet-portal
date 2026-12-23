import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 667 }, serviceWorkers: 'block' });

test('home shortcuts, direct bill editing and swipe with confirmation', async ({ page, context }) => {
  await context.grantPermissions([]);
  await page.goto('/setup');
  await page.getByLabel(/Tên chuyến/i).fill('Hội An');
  await page.getByLabel(/Thành viên/i).fill('An, Bình, Chi');
  await page.getByLabel(/Mức đóng mỗi người/i).fill('500000');
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();
  const later = page.getByRole('button', { name: 'Để sau' });
  if (await later.isVisible()) await later.click();

  await page.getByLabel('Thành viên chuyến đi').getByText('Chi', { exact: true }).click();
  await expect(page.getByTestId('member-card-Chi')).toBeFocused();
  await expect(page.getByTestId('member-card-Chi')).toBeInViewport();
  await page.getByLabel('Quay lại trang chủ').click();
  await page.getByRole('link', { name: /Đóng quỹ ban đầu/ }).first().click();
  await expect(page.locator('[id^="entry-"]:focus')).toBeInViewport();
  await page.getByLabel('Quay lại trang chủ').click();
  await page.getByRole('link', { name: 'Xem hóa đơn' }).click();
  await expect(page.getByText('Chưa có hóa đơn nào')).toBeVisible();
  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await page.getByRole('button', { name: '000', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();
  const bill = page.getByRole('button', { name: /3 người có mặt/ });
  await bill.click();
  await expect(page.getByText('Sửa hóa đơn')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const box = (await bill.boundingBox())!;
  await page.mouse.move(box.x + box.width - 15, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 50, box.y + 20, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByText('Chi tiết chia tiền', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xóa', exact: true }).click();
  await expect(page.getByText('Xóa hóa đơn này?')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bill).toBeVisible();
});
