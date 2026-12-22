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

test.describe('Quick Pick Admin Dashboard QA', () => {
  test('role protection, login, overview, shop approval/suspension, users, orders, product moderation, analytics, and themes', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const unexpectedFailures: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400) {
        unexpectedFailures.push(`${res.status()} ${res.url()}`);
      }
    });

    // Seed a pending shop application + a completed pre-order so Admin tables and analytics show real PostgreSQL activity
    const custLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: 'customer@quickpick.local', password: 'QuickPick@2026' },
    });
    expect(custLogin.ok()).toBe(true);
    const { accessToken: customerToken } = (await custLogin.json()) as {
      accessToken: string;
    };

    const seedOrderRes = await request.post(`${API_BASE}/orders`, {
      headers: { Authorization: `Bearer ${customerToken}` },
      data: {
        shopId: 'shop-roast-ritual',
        items: [{ productId: 'prod-rr-1', quantity: 2 }],
        pickupWindowLabel: 'Express Pickup (15–20 mins)',
        pickupOffsetMinutes: 20,
        notes: 'Playwright admin analytics seed order',
      },
    });
    expect(seedOrderRes.status()).toBe(201);
    const seededOrder = (await seedOrderRes.json()) as {
      id: string;
      orderNumber: string;
      pickupCode: string;
    };

    const merchLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: 'roaster@quickpick.local', password: 'QuickPick@2026' },
    });
    expect(merchLogin.ok()).toBe(true);
    const { accessToken: merchantToken } = (await merchLogin.json()) as {
      accessToken: string;
    };

    let confirmedOtp = '';
    for (const nextStatus of ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP']) {
      await request.patch(`${API_BASE}/orders/${seededOrder.id}/status`, {
        headers: { Authorization: `Bearer ${merchantToken}` },
        data: { status: nextStatus },
      });
      if (nextStatus === 'CONFIRMED') {
        const custOrderRes = await request.get(`${API_BASE}/orders/${seededOrder.id}`, {
          headers: { Authorization: `Bearer ${customerToken}` },
        });
        expect(custOrderRes.ok()).toBe(true);
        const custBody = (await custOrderRes.json()) as { pickupCode: string };
        confirmedOtp = custBody.pickupCode;
      }
    }
    await request.post(`${API_BASE}/orders/merchant/verify-pickup`, {
      headers: { Authorization: `Bearer ${merchantToken}` },
      data: { pickupCode: confirmedOtp, shopId: 'shop-roast-ritual' },
    });

    const shopName = `Playwright Spice Pantry ${Date.now()}`;
    const createShopRes = await request.post(`${API_BASE}/shops`, {
      headers: { Authorization: `Bearer ${merchantToken}` },
      data: {
        cityId: 'bengaluru',
        name: shopName,
        neighborhood: 'HSR Layout',
        category: 'Grocery',
        tagline: 'Playwright QA application',
        address: '42 Sector 2, HSR Layout, Bengaluru',
        latitude: 12.9141,
        longitude: 77.6411,
      },
    });
    expect(createShopRes.status()).toBe(201);
    const pendingShop = (await createShopRes.json()) as { id: string; name: string };

    // 1. Role Protection: Verify Customer & Merchant blocked on /admin and no registration tab exists
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/admin');
    await expect(page.getByLabel('Administrator Email')).toBeVisible();
    await expect(page.getByText('Register Admin')).toHaveCount(0);

    // Sign in as customer -> blocked
    await page.getByLabel('Administrator Email').fill('customer@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('admin-auth-submit').click();
    await expect(page.getByTestId('admin-role-blocked')).toBeVisible();
    await page.getByTestId('admin-switch-account').click();

    // Sign in as merchant -> blocked
    await page.getByLabel('Administrator Email').fill('baker@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('admin-auth-submit').click();
    await expect(page.getByTestId('admin-role-blocked')).toBeVisible();
    await page.getByTestId('admin-switch-account').click();

    // 2. Admin Sign In & Overview Metrics (Light & Dark)
    await page.getByLabel('Administrator Email').fill('admin@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('admin-auth-submit').click();

    await expect(page.getByTestId('admin-overview-panel')).toBeVisible();
    await expect(page.getByTestId('admin-metric-customers')).toBeVisible();
    await expect(page.getByTestId('admin-metric-shops')).toBeVisible();
    await expect(page.getByTestId('admin-metric-orders')).toBeVisible();
    await expect(page.getByTestId('admin-metric-sales')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'admin overview light');

    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-overview-light.png'),
      fullPage: true,
    });
    await setTheme(page, 'dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-overview-dark.png'),
      fullPage: true,
    });

    // 3. Shop Approval -> Suspension -> Reactivation
    await page.getByTestId('admin-nav-shops').click();
    await expect(page.getByTestId('admin-shops-panel')).toBeVisible();
    await page
      .getByPlaceholder('Search shop, category, city, or merchant...')
      .fill(pendingShop.name);

    const shopRow = page.getByTestId(`admin-shop-row-${pendingShop.id}`);
    await expect(shopRow).toContainText('Pending Review');

    await page.getByTestId(`approve-shop-${pendingShop.id}`).click();
    await page.getByTestId('admin-confirm-submit').click();
    await expect(shopRow).toContainText('Approved');

    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-shops-light.png'),
      fullPage: true,
    });
    await setTheme(page, 'dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-shops-dark.png'),
      fullPage: true,
    });

    await page.getByTestId(`suspend-shop-${pendingShop.id}`).click();
    await page.getByTestId('admin-confirm-submit').click();
    await expect(shopRow).toContainText('Suspended');

    // 4. Merchants & Users Account Inspection
    await page.getByTestId('admin-nav-users').click();
    await expect(page.getByTestId('admin-users-panel')).toBeVisible();
    await page
      .getByPlaceholder('Search account name or email...')
      .fill('customer@quickpick.local');
    await expect(page.getByTestId('admin-user-row-customer@quickpick.local')).toBeVisible();
    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-users-light.png'),
      fullPage: true,
    });

    // 5. Platform Orders View
    await page.getByTestId('admin-nav-orders').click();
    await expect(page.getByTestId('admin-orders-panel')).toBeVisible();
    await expect(page.getByText(seededOrder.orderNumber)).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-orders-light.png'),
      fullPage: true,
    });

    // 6. Product Moderation (Search -> Disable -> Re-enable)
    await page.getByTestId('admin-nav-products').click();
    await expect(page.getByTestId('admin-products-panel')).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-products-light.png'),
      fullPage: true,
    });
    await page.getByPlaceholder('Search product, shop, or merchant...').fill('Iced Oat Milk Latte');
    await expect(page.getByTestId('admin-product-row-prod-rr-1')).toBeVisible();
    await page.getByTestId('toggle-product-avail-prod-rr-1').click();
    await page.getByTestId('admin-confirm-submit').click();
    await expect(page.getByTestId('admin-product-row-prod-rr-1')).toContainText('Disabled');
    await page.getByTestId('toggle-product-avail-prod-rr-1').click();
    await page.getByTestId('admin-confirm-submit').click();
    await expect(page.getByTestId('admin-product-row-prod-rr-1')).toContainText('Enabled');

    // 7. Analytics View (Dark & Mobile Check)
    await page.getByTestId('admin-nav-analytics').click();
    await expect(page.getByTestId('admin-analytics-view')).toBeVisible();
    await expect(page.getByText('Pay-at-Pickup Accounting')).toBeVisible();

    await setTheme(page, 'dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-analytics-dark.png'),
      fullPage: true,
    });

    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, 'admin tablet dark');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 'admin mobile dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-mobile-dark.png'),
      fullPage: true,
    });

    expect(consoleErrors, 'Unexpected console errors').toEqual([]);
    expect(pageErrors, 'Unexpected page errors').toEqual([]);
    expect(unexpectedFailures, 'Unexpected HTTP 4xx/5xx responses').toEqual([]);
  });
});
