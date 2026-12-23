import { expect, Page, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const SCREENSHOT_DIR =
  process.env.QP_SCREENSHOT_DIR ||
  path.resolve(__dirname, '../test-results/screenshots');

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

async function setTheme(page: Page, target: 'light' | 'dark') {
  const isDark = await page.evaluate(() =>
    document.documentElement.classList.contains('dark'),
  );
  if ((target === 'dark' && !isDark) || (target === 'light' && isDark)) {
    await page.getByTestId('theme-toggle').click();
  }
  await expect
    .poll(async () =>
      page.evaluate(() => document.documentElement.classList.contains('dark')),
    )
    .toBe(target === 'dark');
  await page.waitForTimeout(260);
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth;
  });
  expect(overflow, `Horizontal overflow on ${label}`).toBe(false);
}

test.describe('Quick Pick Merchant Dashboard QA', () => {
  test('role protection, login, overview, order lifecycle, pickup verification, products, shop toggle, and themes', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const unexpectedFailures: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore expected negative pickup verification test 404/400 log
        if (!text.includes('404 (Not Found)') && !text.includes('400 (Bad Request)')) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('/orders/merchant/verify-pickup')) {
        unexpectedFailures.push(`${res.status()} ${res.url()}`);
      }
    });

    // Seed a real customer order via API so merchant receives a live incoming order
    const custLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: 'customer@quickpick.local', password: 'QuickPick@2026' },
    });
    expect(custLogin.ok()).toBe(true);
    const { accessToken: customerToken } = (await custLogin.json()) as {
      accessToken: string;
    };

    const orderRes = await request.post(`${API_BASE}/orders`, {
      headers: { Authorization: `Bearer ${customerToken}` },
      data: {
        shopId: 'shop-hearth-crumb',
        items: [{ productId: 'prod-hc-1', quantity: 1 }],
        pickupWindowLabel: 'Express Pickup (15–20 mins)',
        pickupOffsetMinutes: 20,
        notes: 'Playwright merchant flow check',
      },
    });
    expect(orderRes.status()).toBe(201);
    const createdOrder = (await orderRes.json()) as {
      id: string;
      orderNumber: string;
      pickupCode: string;
    };

    // 1. Verify Customer role is blocked from Merchant Dashboard
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/merchant');
    await page.getByLabel('Merchant Email').fill('customer@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('merchant-auth-submit').click();

    await expect(page.getByTestId('merchant-role-blocked')).toBeVisible();
    await page.getByTestId('merchant-switch-account').click();

    // 2. Merchant Login (baker@quickpick.local)
    await expect(page.getByLabel('Merchant Email')).toBeVisible();
    await page.getByLabel('Merchant Email').fill('baker@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('merchant-auth-submit').click();

    // Switch to Hearth & Crumb Bakehouse (baker@quickpick.local owns 2 seeded shops)
    await expect(page.getByTestId('merchant-shop-select')).toBeVisible();
    await page.getByTestId('merchant-shop-select').selectOption('shop-hearth-crumb');

    await expect(
      page.getByRole('heading', { name: 'Hearth & Crumb Bakehouse' }),
    ).toBeVisible();
    await expect(page.getByTestId('metric-today-sales')).toBeVisible();
    await expect(page.getByTestId('metric-total-orders')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'merchant overview light');

    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-overview-light.png'),
      fullPage: true,
    });
    await setTheme(page, 'dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-overview-dark.png'),
      fullPage: true,
    });

    // 3. Orders Management: Accept -> Preparing -> Ready for Pickup
    await page.getByTestId('merchant-nav-orders').click();
    const orderCard = page.getByTestId(`merchant-order-${createdOrder.orderNumber}`);
    await expect(orderCard).toBeVisible();
    await expect(orderCard).toContainText('Aarav Demo Customer');

    await page.getByTestId(`accept-order-${createdOrder.orderNumber}`).click();
    await expect(
      page.getByTestId(`prepare-order-${createdOrder.orderNumber}`),
    ).toBeVisible();
    await expect(
      page.getByTestId(`merchant-pickup-code-${createdOrder.orderNumber}`),
    ).toContainText('••••••');
    const custOrderDetailRes = await request.get(`${API_BASE}/orders/${createdOrder.id}`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    expect(custOrderDetailRes.ok()).toBe(true);
    const acceptedPickupCode = ((await custOrderDetailRes.json()) as { pickupCode: string }).pickupCode.trim();
    expect(acceptedPickupCode).toMatch(/^\d{6}$/);

    await page.getByTestId(`prepare-order-${createdOrder.orderNumber}`).click();
    await expect(
      page.getByTestId(`ready-order-${createdOrder.orderNumber}`),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-orders-dark.png'),
      fullPage: true,
    });
    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-orders-light.png'),
      fullPage: true,
    });

    await page.getByTestId(`ready-order-${createdOrder.orderNumber}`).click();
    await expect(
      page.getByTestId(`inline-code-${createdOrder.orderNumber}`),
    ).toBeVisible();

    // 4. Pickup Verification: Invalid Code rejected, Valid Code succeeds
    await page.getByTestId('merchant-nav-verify').click();
    await page.getByTestId('verify-pickup-input').fill('000000');
    await page.getByTestId('verify-pickup-submit').click();
    await expect(page.getByTestId('verify-pickup-error')).toBeVisible();

    await page.getByTestId('verify-pickup-input').fill(acceptedPickupCode);
    await page.getByTestId('verify-pickup-submit').click();
    await expect(page.getByTestId('verify-pickup-success')).toContainText(
      createdOrder.orderNumber,
    );
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-verify-light.png'),
      fullPage: true,
    });

    // 5. Products & Inventory: Add + Edit + Toggle Availability
    const briocheName = `Playwright Brioche ${Date.now()}`;
    await page.getByTestId('merchant-nav-products').click();
    await page.getByTestId('add-product-btn').click();
    await page.getByLabel('Product Name').fill(briocheName);
    await page.getByRole('textbox', { name: 'Category' }).fill('Pastries');
    await page.getByLabel('Price (INR ₹)').fill('175');
    await page.getByLabel('Stock Quantity').fill('8');
    await page.getByTestId('save-product-btn').click();

    await expect(
      page.getByRole('heading', { name: briocheName }),
    ).toBeVisible();

    const briocheCard = page.locator('[data-testid^="merchant-product-"]', {
      hasText: briocheName,
    });
    await briocheCard.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Price (INR ₹)').fill('190');
    await page.getByTestId('save-product-btn').click();
    await expect(briocheCard).toContainText('₹190');

    await briocheCard.getByRole('button', { name: 'Disable' }).click();
    await expect(briocheCard).toContainText('Disabled');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-products-light.png'),
      fullPage: true,
    });
    await setTheme(page, 'dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-products-dark.png'),
      fullPage: true,
    });

    // 6. Shop Settings: Edit Shop Profile + Toggle Closed & Back Open
    await page.getByTestId('merchant-nav-shop').click();
    await page.getByTestId('edit-shop-profile-btn').click();
    const taglineInput = page.getByTestId('shop-form-tagline');
    await expect(taglineInput).toBeVisible();
    const originalTagline = await taglineInput.inputValue();
    await taglineInput.fill('Handcrafted sourdough loaves & warm pastries');
    await page.getByTestId('save-shop-profile-btn').click();
    await expect(page.getByText('Handcrafted sourdough loaves & warm pastries')).toBeVisible();

    await page.getByTestId('edit-shop-profile-btn').click();
    await page.getByTestId('shop-form-tagline').fill(originalTagline);
    await page.getByTestId('save-shop-profile-btn').click();

    await page.getByTestId('shop-settings-toggle').click();
    await expect(page.getByTestId('shop-settings-toggle')).toHaveText('Set Shop Open');
    await page.getByTestId('shop-settings-toggle').click();
    await expect(page.getByTestId('shop-settings-toggle')).toHaveText('Set Shop Closed');

    // 7. Tablet & Mobile Responsive Checks
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, 'merchant tablet dark');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 'merchant mobile dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-mobile-dark.png'),
      fullPage: true,
    });

    expect(consoleErrors, 'Unexpected console errors').toEqual([]);
    expect(pageErrors, 'Uncaught page errors').toEqual([]);
    expect(unexpectedFailures, 'Unexpected HTTP errors').toEqual([]);
  });
});
