import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

test('archived map groups expenses and keeps free visits', async ({ page }) => {
  await page.route('https://nominatim.openstreetmap.org/**', route => route.fulfill({
    json: [
      { osm_type: 'node', osm_id: 1, display_name: 'Chợ Đà Lạt, Đà Lạt', lat: '11.94', lon: '108.44' },
      { osm_type: 'node', osm_id: 2, display_name: 'Hồ Xuân Hương, Đà Lạt', lat: '11.94', lon: '108.45' },
    ],
  }));
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.goto('/setup');
  await page.getByLabel(/Tên chuyến/i).fill('Đà Lạt');
  await page.getByLabel(/Thành viên/i).fill('An, Bình');
  await page.getByLabel(/Mức đóng mỗi người/i).fill('100000');
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();
  const later = page.getByRole('button', { name: 'Để sau' });
  if (await later.isVisible()) await later.click();
  for (const digit of ['4', '5']) {
    await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
    await page.getByLabel('Vị trí hóa đơn').click();
    await page.getByLabel('Tìm hoặc chọn địa điểm').press('Enter');
    if (digit === '4') {
      await page.getByLabel('Tên địa điểm').fill('Đà Lạt');
      await page.getByLabel('Tìm địa điểm').click();
    }
    await page.getByRole('button', { name: /Chợ Đà Lạt/ }).click();
    await page.getByRole('button', { name: digit, exact: true }).click();
    await page.getByRole('button', { name: '000', exact: true }).click();
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await page.getByRole('link', { name: 'Xem hóa đơn' }).click();
  await page.getByLabel('Ghi lại nơi đã ghé').click();
  await page.getByLabel('Tìm hoặc chọn địa điểm').click();
  await page.getByLabel('Tên địa điểm').fill('Đà Lạt');
  await page.getByLabel('Tìm địa điểm').click();
  await page.getByRole('button', { name: /Hồ Xuân Hương/ }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Báo cáo', exact: true }).click();
  await page.getByRole('slider').press('End');
  await expect(page.getByText('Bản đồ kỷ niệm')).toBeVisible();
  await page.reload();
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /Hồ Xuân Hương/ }).last()).toContainText('0 đ');
  await page.getByRole('button', { name: /Chợ Đà Lạt/ }).last().click();
  await expect(page.locator('.leaflet-popup-content')).toContainText('9.000');

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.getByRole('heading', { name: /Timeline chi tiêu/ })).toBeVisible();
  const map = (await page.getByLabel('Bản đồ các nơi đã ghé').boundingBox())!;
  const places = (await page.getByText(/Nơi đã ghé ·/).boundingBox())!;
  expect(places.x).toBeGreaterThan(map.x + map.width);
  const back = page.getByRole('link', { name: 'Quay lại lịch sử' });
  await back.click();
  const search = page.getByLabel('Tìm kiếm lịch sử chuyến đi');
  await search.fill('da lat');
  await page.getByRole('link', { name: 'Xem chi tiết Đà Lạt' }).click();
  await expect(page.getByRole('button', { name: 'Xuất CSV' })).toBeVisible();
  await back.click();
  await expect(search).toHaveValue('da lat');
});

test('location permission fallback, pin and reuse a nearby place', async ({ page, context }) => {
  await context.setGeolocation({ latitude: 11.94, longitude: 108.44, accuracy: 8 });
  await context.grantPermissions([]);
  await page.goto('/setup');
  await page.getByLabel(/Tên chuyến/i).fill('Đà Lạt');
  await page.getByLabel(/Thành viên/i).fill('An, Bình');
  await page.getByLabel(/Mức đóng mỗi người/i).fill('100000');
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();
  const later = page.getByRole('button', { name: 'Để sau' });
  if (await later.isVisible()) await later.click();
  await expect(page.getByTestId('home-remaining-amount')).toBeVisible();
  await page.goto('/expenses');
  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click({ delay: 650 });
  await expect(page.getByRole('dialog')).toHaveCount(1);
  const locate = page.getByRole('button', { name: 'Dùng vị trí hiện tại' });
  await locate.click();
  await expect(page.getByText(/Chưa được cấp quyền vị trí/)).toBeVisible();
  await expect(page.getByLabel('Tên địa điểm')).toBeEditable();
  await context.grantPermissions(['geolocation']);
  await page.reload();
  await page.getByLabel('Ghi lại nơi đã ghé').click();
  await locate.click();
  await expect(page.getByLabel('Tên ghim')).toHaveValue('Điểm ghé 1');
  await page.getByLabel('Tên ghim').fill('Quán bánh');
  await page.getByLabel('Tên ghim').blur();
  await expect(page.getByLabel('Bỏ Quán bánh')).toBeVisible();
  await context.setGeolocation({ latitude: 11.9401, longitude: 108.44 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
  await page.getByLabel(/Vị trí · Tự gắn/).click();
  await page.getByLabel('Tắt vị trí tự động cho hóa đơn này').click();
  await locate.click();
  await expect(page.getByLabel('Bỏ Quán bánh')).toBeVisible();
  await page.getByLabel('Bỏ Quán bánh').click();
  await expect(locate).toBeVisible();

  const save = async () => {
    await page.getByRole('button', { name: '5', exact: true }).click();
    await page.getByRole('button', { name: '000', exact: true }).click();
    await page.getByRole('button', { name: 'Lưu hóa đơn' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await save();
  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
  await expect(page.getByLabel(/Vị trí · Tự gắn/)).toBeVisible();
  await save();
  await context.setGeolocation({ latitude: 11.96, longitude: 108.46, accuracy: 5 });
  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
  await save();
  await page.goto('/expenses');
  await expect(page.getByRole('button').filter({ hasText: 'Quán bánh' })).toHaveCount(1);
  await expect(page.getByText('Điểm ghé 1', { exact: true })).toBeVisible();
  await expect(page.getByText(/3 hóa đơn/)).toBeVisible();
});

test('short screen keeps keypad visible and backdated bills skip automatic GPS', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await context.setGeolocation({ latitude: 11.94, longitude: 108.44, accuracy: 8 });
  await context.grantPermissions(['geolocation']);
  await page.goto('/setup');
  await page.getByLabel(/Tên chuyến/i).fill('Đà Lạt');
  await page.getByLabel(/Thành viên/i).fill('An, Bình, Chi, Dũng, Hạnh, Lan, Hà, Mai');
  await page.getByLabel(/Mức đóng mỗi người/i).fill('100000');
  await page.getByRole('button', { name: 'BẮT ĐẦU NGAY' }).click();
  const later = page.getByRole('button', { name: 'Để sau' });
  if (await later.isVisible()) await later.click();
  await page.getByRole('button', { name: 'Thêm chi tiêu' }).click();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await expect(page.locator('.expense-keypad')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.expense-save')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: '000', exact: true }).click();
  await expect(page.locator('.expense-save')).toContainText('5,000');
  await page.getByRole('button', { name: /Cả nhóm/ }).click();
  await page.getByRole('button', { name: 'Bình', exact: true }).click();
  await page.getByRole('button', { name: /Chia cho \(7\)/ }).click();
  await expect(page.getByLabel(/Vị trí · Tự gắn/)).toBeVisible();
  await page.getByRole('button', { name: 'Chọn ngày trên lịch' }).click();
  await page.getByRole('button', { name: 'Tháng trước' }).click();
  await page.getByRole('button', { name: /^15\// }).click();
  await expect(page.getByLabel('Vị trí hóa đơn')).toBeVisible();
  await page.locator('.expense-save').click();
  await expect(page.getByTestId('home-remaining-amount')).toContainText('795.000');
  await page.goto('/expenses');
  await expect(page.getByText(/7 người có mặt/)).toBeVisible();
  await expect(page.getByText('Điểm ghé 1')).toHaveCount(0);
});
