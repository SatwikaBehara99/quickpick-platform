import { expect, Page, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const SCREENSHOT_DIR =
  process.env.QP_SCREENSHOT_DIR ||
  path.resolve(__dirname, '../test-results/screenshots');

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `${label} overflowed horizontally (${overflow.scrollWidth} > ${overflow.clientWidth})`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 2);
}

test.describe('Quick Pick Final Polish, Pricing & Responsive Matrix QA', () => {
  test('Shopping list right-aligned Edit/Save/Cancel/Remove, real catalog pricing & shop category grouping', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 860 });
    await page.goto('/customer');
    await expect(page.getByTestId('city-select')).toHaveValue('vizianagaram');

    // Verify Shopping List is NOT in header -> open via Floating button
    await expect(page.getByTestId('header-list-btn')).toHaveCount(0);
    await page.getByTestId('floating-shopping-list-btn').click();
    await expect(page.getByTestId('shopping-list-drawer')).toBeVisible();

    await page.getByTestId('shopping-list-item-input').fill('2 Plain Dosa');
    await page.getByTestId('shopping-list-add-btn').click();

    const firstRow = page.getByTestId('shopping-list-rows').locator('[data-testid^="shopping-list-row-"]').first();
    await expect(firstRow).toContainText('Plain Dosa');
    await expect(firstRow).toContainText('₹90');

    // 1. Verify BOTH Edit button and Remove button are cleanly visible on the RIGHT side of normal rows
    const editBtn = firstRow.getByRole('button', { name: /edit/i });
    const removeBtn = firstRow.getByRole('button', { name: /remove/i });
    await expect(editBtn).toBeVisible();
    await expect(removeBtn).toBeVisible();
    const rowBox = await firstRow.boundingBox();
    const editBox = await editBtn.boundingBox();
    expect(rowBox).not.toBeNull();
    expect(editBox).not.toBeNull();
    expect(editBox!.x).toBeGreaterThan(rowBox!.x + rowBox!.width * 0.4);

    // 2. Direct Live Quantity Editing WITHOUT clicking Edit (4 -> Backspace -> 3, never 43; 3 -> Backspace -> 10, never 310/410)
    const liveQty = firstRow.getByLabel('Live item quantity');
    await expect(liveQty).toHaveValue('2');
    await liveQty.click();
    await liveQty.press('Backspace');
    await expect(liveQty).toHaveValue('');
    await liveQty.type('4');
    await liveQty.blur();
    await expect(firstRow).toContainText('4 Plain Dosa');
    await expect(firstRow).toContainText('₹180');

    await liveQty.click();
    await liveQty.press('Backspace');
    await expect(liveQty).toHaveValue('');
    await liveQty.type('3');
    await expect(liveQty).toHaveValue('3');
    await liveQty.blur();
    await expect(firstRow).toContainText('3 Plain Dosa');
    await expect(firstRow).toContainText('₹135');
    await expect(firstRow).toContainText('Saved');

    await liveQty.click();
    await liveQty.press('Backspace');
    await expect(liveQty).toHaveValue('');
    await liveQty.type('10');
    await expect(liveQty).toHaveValue('10');
    await liveQty.blur();
    await expect(firstRow).toContainText('10 Plain Dosa');
    await expect(firstRow).toContainText('₹450');

    // 3. Explicit Edit button -> Cancel restores prior values ('10 Plain Dosa', Qty 10)
    await editBtn.click();
    const nameInput = firstRow.getByLabel('Edit item name');
    const editQtyInput = firstRow.getByLabel('Edit item quantity');
    await nameInput.fill('Temporary Mistake');
    await editQtyInput.fill('9');
    await firstRow.getByRole('button', { name: 'Cancel' }).click();
    await expect(firstRow).toContainText('10 Plain Dosa');
    await expect(firstRow.getByLabel('Live item quantity')).toHaveValue('10');

    // 4. Explicit Edit Mode -> Backspace qty, sync name <-> qty, reject 0, Save & verify reload persistence
    await firstRow.getByRole('button', { name: /edit/i }).click();
    await firstRow.getByLabel('Edit item name').fill('4 Water Bottles');
    const activeQtyInput = firstRow.getByLabel('Edit item quantity');
    await expect(activeQtyInput).toHaveValue('4');
    await activeQtyInput.click();
    await activeQtyInput.press('Backspace');
    await expect(activeQtyInput).toHaveValue('');
    await activeQtyInput.type('3');
    await expect(activeQtyInput).toHaveValue('3');
    await expect(firstRow.getByLabel('Edit item name')).toHaveValue('3 Water Bottles');

    await activeQtyInput.fill('0');
    await firstRow.getByRole('button', { name: 'Save' }).click();
    await expect(firstRow.locator('[data-testid^="edit-list-error-"]')).toBeVisible();

    await activeQtyInput.fill('4');
    await expect(firstRow.getByLabel('Edit item name')).toHaveValue('4 Water Bottles');
    await firstRow.getByRole('button', { name: 'Save' }).click();
    await expect(firstRow).toContainText('4 Water Bottles');
    await expect(firstRow.getByLabel('Live item quantity')).toHaveValue('4');

    await page.getByLabel('Close Shopping List').click();
    await page.reload();
    await page.getByTestId('floating-shopping-list-btn').click();
    const persistedRow = page.getByTestId('shopping-list-rows').locator('[data-testid^="shopping-list-row-"]').first();
    await expect(persistedRow).toContainText('4 Water Bottles');
    await expect(persistedRow.getByLabel('Live item quantity')).toHaveValue('4');

    // Edit via Edit button to "3 Onion Dosa" -> unit price ₹180 -> live Qty -> 5 -> ₹300 -> 3 -> ₹180
    await persistedRow.getByRole('button', { name: /edit/i }).click();
    await persistedRow.getByLabel('Edit item name').fill('3 Onion Dosa');
    await expect(persistedRow.getByLabel('Edit item quantity')).toHaveValue('3');
    await persistedRow.getByRole('button', { name: 'Save' }).click();
    await expect(persistedRow).toContainText('3 Onion Dosa');
    await expect(persistedRow).toContainText('₹180');
    await expect(page.getByTestId('shopping-list-subtotal')).toContainText('₹180');

    const persistedQty = persistedRow.getByLabel('Live item quantity');
    await persistedQty.click();
    await persistedQty.press('Backspace');
    await expect(persistedQty).toHaveValue('');
    await persistedQty.type('5');
    await persistedQty.blur();
    await expect(persistedRow).toContainText('₹300');
    await persistedQty.fill('3');
    await persistedQty.blur();
    await expect(persistedRow).toContainText('₹180');

    // Critical check: "2 Bajji" and "4 Mirchi Bajjis" must NEVER be rewritten to "Hot Mirchi Bajji (4 pcs)"
    await page.getByTestId('shopping-list-item-input').fill('2 Bajji');
    await page.getByTestId('shopping-list-add-btn').click();
    await page.getByTestId('shopping-list-item-input').fill('4 Mirchi Bajjis');
    await page.getByTestId('shopping-list-add-btn').click();
    const rows = page.locator('[data-testid^="shopping-list-row-"]');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText('2 Bajji');
    await expect(rows.nth(2)).toContainText('4 Mirchi Bajjis');
    await expect(page.getByTestId('shopping-list-rows')).not.toContainText('Hot Mirchi Bajji');

    // Transfer to Sri Kanaka Mahalakshmi Tiffins -> preserves 2 Bajji + 4 Mirchi Bajjis + Onion Dosa ₹180
    await page.getByTestId('shopping-list-shop-search').fill('Sri Kanaka');
    await page.getByTestId('send-list-to-shop-vzm-kanaka-tiffins').click();
    await expect(page.getByText('Onion Dosa')).toBeVisible();
    await expect(page.getByText('Line total ₹180')).toBeVisible();
    await expect(page.getByText('2 × Bajji')).toBeVisible();
    await expect(page.getByText('4 × Mirchi Bajjis')).toBeVisible();
    await expect(page.getByText(/Hot Mirchi Bajji/i)).toHaveCount(0);

    // Real Backspace & manual typing on Pickup Time input (must never reset to default while empty/typing!)
    const clockInput = page.getByTestId('cart-custom-clock-input');
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const tomorrowYmd = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;
    await page.getByTestId('cart-custom-date-input').fill(tomorrowYmd);
    await clockInput.click();
    for (let i = 0; i < 5; i += 1) {
      await clockInput.press('Backspace');
    }
    await expect(clockInput).toHaveValue('');
    await clockInput.type('17:30');
    await expect(clockInput).toHaveValue('17:30');
    for (let i = 0; i < 5; i += 1) {
      await clockInput.press('Backspace');
    }
    await expect(clockInput).toHaveValue('');
    await clockInput.type('18:45');
    await expect(clockInput).toHaveValue('18:45');
    // Clock picker syncs cleanly into same state
    await page.getByTestId('cart-custom-native-time-input').fill('19:15');
    await expect(clockInput).toHaveValue('19:15');

    // Verify Dark Theme Checkout contrast & failed-order preservation (Cart + Shopping List preserved when API fails)
    await page.getByLabel('Close pickup cart').click();
    await page.getByTestId('theme-toggle').click();
    await page.getByTestId('header-cart-btn').click();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'final-simplified-checkout-dark.png'),
      fullPage: false,
    });
    await page.getByLabel('Close pickup cart').click();
    await page.getByTestId('theme-toggle').click();
    await page.getByTestId('header-cart-btn').click();

    await page.getByTestId('checkout-submit-btn').click();
    await page.locator('#auth-email').fill('customer@quickpick.local');
    await page.locator('#auth-password').fill('QuickPick@2026');
    await page.getByTestId('auth-submit-btn').click();
    await expect(page.getByTestId('checkout-submit-btn')).toContainText('Confirm Order');
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Simulated temporary order creation failure' }),
        });
      } else {
        await route.continue();
      }
    });
    await page.getByTestId('checkout-submit-btn').click();
    await expect(page.getByText('Simulated temporary order creation failure')).toBeVisible();
    await expect(page.getByText('Line total ₹180')).toBeVisible();
    await page.unroute('**/api/orders');
    await page.getByLabel('Close pickup cart').click();
    await page.getByTestId('floating-shopping-list-btn').click();
    await expect(page.getByTestId('shopping-list-rows')).toContainText('3 Onion Dosa');
    await page.getByLabel('Close Shopping List').click();
    await page.getByTestId('header-signout-btn').click();

    // Open Shop detail page & confirm category sections render cleanly
    await page.goto('/customer/shops/shop-vzm-kanaka-tiffins');
    await expect(page.getByTestId('shop-grouped-catalog')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tiffins', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dosas', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Hot Snacks', exact: true })).toBeVisible();

    // Smart Shop Search: "2 water bottles" returns ONLY real water bottle sellers (never Tiffins)
    await page.goto('/customer');
    await page.getByTestId('natural-search-input').fill('2 water bottles');
    await page.getByTestId('natural-search-submit').click();
    await expect(page.getByTestId('shop-card-shop-vzm-vijaya-supermarket')).toBeVisible();
    await expect(page.getByTestId('shop-card-shop-vzm-kanaka-tiffins')).toHaveCount(0);
  });

  test('Multi-viewport responsive & Light/Dark contrast check across Customer, Merchant, and Admin', async ({
    page,
  }) => {
    const viewports = [
      { name: 'mobile-375', width: 375, height: 812 },
      { name: 'mobile-430', width: 430, height: 932 },
      { name: 'tablet-768', width: 768, height: 1024 },
      { name: 'laptop-1024', width: 1024, height: 768 },
      { name: 'desktop-1366', width: 1366, height: 768 },
      { name: 'desktop-1440', width: 1440, height: 900 },
    ];

    // 1. Customer Portal across all 6 viewports in Light & Dark
    await page.goto('/customer');
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoHorizontalOverflow(page, `customer-light-${vp.name}`);
      if (vp.width === 375 || vp.width === 768 || vp.width === 1366) {
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `polish-customer-light-${vp.name}.png`),
          fullPage: false,
        });
      }
    }
    await page.getByTestId('theme-toggle').click();
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoHorizontalOverflow(page, `customer-dark-${vp.name}`);
      if (vp.width === 375 || vp.width === 1366) {
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `polish-customer-dark-${vp.name}.png`),
          fullPage: false,
        });
      }
    }
    await page.getByTestId('theme-toggle').click();

    // 2. Merchant Portal signed-in Light & Dark check across Mobile, Tablet, Desktop
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/merchant');
    await page.getByLabel('Merchant Email').fill('baker@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('merchant-auth-submit').click();
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();

    for (const vp of [viewports[0], viewports[2], viewports[4]]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoHorizontalOverflow(page, `merchant-light-${vp.name}`);
    }
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'polish-merchant-light-desktop.png'),
      fullPage: false,
    });
    await page.getByTestId('theme-toggle').click();
    await page.waitForTimeout(150);
    await assertNoHorizontalOverflow(page, 'merchant-dark-desktop');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'polish-merchant-dark-desktop.png'),
      fullPage: false,
    });
    await page.getByTestId('theme-toggle').click();
    await page.getByTestId('header-signout-btn').click();

    // 3. Admin Portal signed-in Light & Dark check across Mobile, Tablet, Desktop
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/admin');
    await page.getByLabel('Administrator Email').fill('admin@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('admin-auth-submit').click();
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();

    for (const vp of [viewports[0], viewports[2], viewports[4]]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoHorizontalOverflow(page, `admin-light-${vp.name}`);
    }
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'polish-admin-light-desktop.png'),
      fullPage: false,
    });
    await page.getByTestId('theme-toggle').click();
    await page.waitForTimeout(150);
    await assertNoHorizontalOverflow(page, 'admin-dark-desktop');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'polish-admin-dark-desktop.png'),
      fullPage: false,
    });
  });
});
