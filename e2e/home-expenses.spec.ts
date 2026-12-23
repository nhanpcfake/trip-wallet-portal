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

  await page.getByLabel('Thành viên chuyến đi').getByRole('link', { name: 'Chi', exact: true }).click();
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

test('switching avatar tooltips keeps the page within the viewport', async ({ page }) => {
  await page.route('**/rest/v1/**', route => route.abort());
  await page.goto('/setup');
  await page.getByLabel('Tên chuyến').fill('Đà Lạt');
  await page.getByLabel(/Thành viên/).fill('Đỗ, Kim, Huấn, Khang, Phương, Dũng');
  await page.getByRole('button', { name: '500k' }).click();
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();
  const later = page.getByRole('button', { name: 'Để sau' });
  if (await later.isVisible()) await later.click();

  const group = page.getByRole('region', { name: 'Thành viên chuyến đi' });
  await group.getByRole('link', { name: 'Kim' }).hover();
  await expect(page.getByRole('tooltip')).toContainText('Kim');
  // The overflow can disappear before the transition ends.
  const measure = await page.evaluateHandle(() => {
    const root = document.documentElement;
    let max = 0;
    let frame = 0;
    function sample() {
      max = Math.max(max, root.scrollWidth - root.clientWidth);
      frame = requestAnimationFrame(sample);
    }
    sample();
    return () => {
      cancelAnimationFrame(frame);
      return max;
    };
  });
  await group.getByText('+2').hover();
  await expect(page.getByRole('tooltip')).toContainText('Xem tất cả');
  await group.getByRole('link', { name: 'Huấn' }).hover();
  await expect(page.getByRole('tooltip')).toContainText('Huấn');
  expect(await measure.evaluate(stop => stop())).toBe(0);
});

test('desktop Home places the fund beside the cover and centers the add button', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.route('**/rest/v1/**', route => route.abort());
  await page.goto('/setup');
  await page.getByLabel(/Tên chuyến/i).fill('Đà Lạt');
  await page.getByLabel(/Thành viên/i).fill('An, Bình, Chi');
  await page.getByRole('button', { name: '500k' }).click();
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();
  const later = page.getByRole('button', { name: 'Để sau' });
  if (await later.isVisible()) await later.click();

  const cover = page.locator('[data-cover-mode]');
  const fund = page.getByTestId('home-remaining-amount');
  const members = page.getByRole('heading', { name: 'Đóng quỹ theo thành viên' });
  await expect(members).toBeVisible();
  const banner = (await cover.boundingBox())!;
  expect((await fund.boundingBox())!.x).toBeGreaterThan(banner.x + banner.width);
  const add = page.getByRole('button', { name: 'Thêm chi tiêu' });
  const box = (await add.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - 512)).toBeLessThan(2);
  await add.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(members).toBeHidden();
  const mobileBanner = (await cover.boundingBox())!;
  expect((await fund.boundingBox())!.y).toBeGreaterThan(mobileBanner.y + mobileBanner.height);
});
