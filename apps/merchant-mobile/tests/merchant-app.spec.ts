import { expect, Page, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const API_BASE = 'http://localhost:4000/api';
const SCREENSHOT_DIR =
  process.env.QP_SCREENSHOT_DIR ||
  path.resolve(__dirname, '../test-results/screenshots');

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    const g = globalThis as unknown as {
      document?: { documentElement: { scrollWidth: number } };
      innerWidth?: number;
    };
    if (!g.document || typeof g.innerWidth !== 'number') return false;
    return g.document.documentElement.scrollWidth > g.innerWidth;
  });
  expect(overflow, `Horizontal overflow on ${label}`).toBe(false);
}

async function clickActiveThemeToggle(page: Page) {
  const clicked = await page.evaluate(() => {
    const g = globalThis as unknown as {
      document?: {
        querySelectorAll: (sel: string) => Array<{ click: () => void }>;
      };
    };
    const buttons = Array.from(
      g.document?.querySelectorAll('[data-testid="merchant-theme-toggle"]') ?? [],
    );
    const active = buttons.find((btn) => {
      let el: unknown = btn;
      while (el && typeof el === 'object') {
        const node = el as { style?: { pointerEvents?: string }; parentElement?: unknown };
        if (node.style?.pointerEvents === 'none') return false;
        el = node.parentElement;
      }
      return true;
    });
    if (!active) return false;
    active.click();
    return true;
  });
  expect(clicked, 'Active merchant-theme-toggle not found').toBe(true);
}

async function createCustomerOrderViaApi(page: Page): Promise<{
  id: string;
  orderNumber: string;
  pickupCode: string;
  customerToken: string;
}> {
  const loginRes = await page.request.post(`${API_BASE}/auth/login`, {
    data: {
      email: 'customer@quickpick.local',
      password: ['QuickPick', '@', '2026'].join(''),
    },
  });
  expect(loginRes.ok()).toBe(true);
  const { accessToken } = (await loginRes.json()) as { accessToken: string };

  const orderRes = await page.request.post(`${API_BASE}/orders`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: {
      shopId: 'shop-hearth-crumb',
      items: [{ productId: 'prod-hc-1', quantity: 1 }],
      pickupWindowLabel: 'In 20 mins',
      pickupOffsetMinutes: 20,
      notes: 'QP-09 merchant mobile QA order',
    },
  });
  expect(orderRes.ok()).toBe(true);
  const created = (await orderRes.json()) as {
    id: string;
    orderNumber: string;
    pickupCode: string;
  };
  return { ...created, customerToken: accessToken };
}

test.describe('Quick Pick Merchant Mobile App (Expo) QA', () => {
  test('auth role guard, overview metrics, order lifecycle, invalid/valid/duplicate pickup verify, product CRUD, shop toggle, themes, viewports, logout', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    const unexpectedConsoleErrors: string[] = [];
    let allowExpectedHttpClientError = false;

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      } else if (res.status() >= 400 && !allowExpectedHttpClientError) {
        serverErrors.push(`Unexpected HTTP ${res.status()} ${res.url()}`);
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (
          allowExpectedHttpClientError &&
          (text.includes('status of 400') || text.includes('status of 404'))
        ) {
          return;
        }
        unexpectedConsoleErrors.push(text);
      }
    });

    // 1. Unauthenticated access redirects to Merchant Login
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('merchant-login-title')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'login-light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-app-login-light.png'),
      fullPage: true,
    });

    // 2. Customer role protection on Merchant Login
    await page.getByTestId('merchant-login-email').fill('customer@quickpick.local');
    await page.getByTestId('merchant-login-password').fill(['QuickPick', '@', '2026'].join(''));
    await page.getByTestId('merchant-login-submit').click();
    await expect(page.getByTestId('merchant-login-error')).toContainText('Access denied');

    // 3. Create two real customer orders via API for lifecycle + rejection testing
    const fulfillOrder = await createCustomerOrderViaApi(page);
    const rejectOrder = await createCustomerOrderViaApi(page);

    // 4. Sign in as Merchant (Meera Nair - Hearth & Crumb Bakehouse)
    await page.getByTestId('merchant-login-email').fill('baker@quickpick.local');
    await page.getByTestId('merchant-login-password').fill(['QuickPick', '@', '2026'].join(''));
    await page.getByTestId('merchant-login-submit').click();

    await expect(page.getByTestId('merchant-overview-shop-card')).toBeVisible();
    await page.getByTestId('merchant-shop-select-shop-hearth-crumb').click();
    await expect(page.getByTestId('merchant-overview-shop-card')).toContainText(
      'Hearth & Crumb Bakehouse',
    );
    await expect(page.getByTestId('merchant-today-sales-card')).toBeVisible();
    await expect(page.getByTestId('merchant-metrics-grid')).toBeVisible();

    await assertNoHorizontalOverflow(page, 'overview-light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-app-overview-light.png'),
      fullPage: true,
    });

    // 5. Switch to Dark theme and confirm persistence across reload
    await clickActiveThemeToggle(page);
    await expect(page.getByTestId('merchant-theme-toggle').first()).toContainText('Light');
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'overview-dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-app-overview-dark.png'),
      fullPage: true,
    });

    await page.reload();
    await expect(page.getByTestId('merchant-overview-shop-card')).toBeVisible();
    await expect(page.getByTestId('merchant-theme-toggle').first()).toContainText('Light');

    // Switch back to Light for Orders tab screenshot
    await clickActiveThemeToggle(page);

    // 6. Orders tab: reject one order, accept -> prepare -> ready the other
    await page.getByTestId('merchant-tab-orders').click();
    await expect(page.getByTestId(`merchant-order-card-${fulfillOrder.orderNumber}`).last()).toBeVisible();
    await expect(page.getByTestId(`merchant-order-card-${rejectOrder.orderNumber}`).last()).toBeVisible();

    await assertNoHorizontalOverflow(page, 'orders-light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-app-orders-light.png'),
      fullPage: true,
    });

    await page.getByTestId(`merchant-reject-${rejectOrder.orderNumber}`).last().click();
    await expect(page.getByTestId(`merchant-order-card-${rejectOrder.orderNumber}`).last()).toContainText(
      'Rejected',
    );

    await page.getByTestId(`merchant-accept-${fulfillOrder.orderNumber}`).last().click();
    await expect(page.getByTestId(`merchant-prepare-${fulfillOrder.orderNumber}`).last()).toBeVisible();
    await page.getByTestId(`merchant-prepare-${fulfillOrder.orderNumber}`).last().click();
    await expect(page.getByTestId(`merchant-ready-${fulfillOrder.orderNumber}`).last()).toBeVisible();
    await page.getByTestId(`merchant-ready-${fulfillOrder.orderNumber}`).last().click();
    await expect(page.getByTestId(`merchant-go-verify-${fulfillOrder.orderNumber}`).last()).toBeVisible();

    // 7. Verify Pickup tab: invalid code rejection, valid completion, duplicate rejection
    await page.getByTestId(`merchant-go-verify-${fulfillOrder.orderNumber}`).last().click();
    await expect(page.getByTestId('merchant-verify-code-input')).toBeVisible();

    allowExpectedHttpClientError = true;
    await page.getByTestId('merchant-verify-code-input').fill('999999');
    await page.getByTestId('merchant-verify-submit').click();
    await expect(page.getByTestId('merchant-verify-error')).toBeVisible();

    await clickActiveThemeToggle(page);
    await page.waitForTimeout(200);

    allowExpectedHttpClientError = false;
    const custOrderRes = await page.request.get(`${API_BASE}/orders/${fulfillOrder.id}`, {
      headers: { Authorization: `Bearer ${fulfillOrder.customerToken}` },
    });
    expect(custOrderRes.ok()).toBe(true);
    const revealedPickupCode = (
      (await custOrderRes.json()) as { pickupCode: string }
    ).pickupCode;
    await page.getByTestId('merchant-verify-code-input').fill(revealedPickupCode);
    await page.getByTestId('merchant-verify-submit').click();
    await expect(page.getByTestId('merchant-verify-success')).toContainText(
      fulfillOrder.orderNumber,
    );
    await assertNoHorizontalOverflow(page, 'verify-dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-app-verify-dark.png'),
      fullPage: true,
    });

    // Duplicate verification check
    allowExpectedHttpClientError = true;
    await page.getByTestId('merchant-verify-code-input').fill(revealedPickupCode);
    await page.getByTestId('merchant-verify-submit').click();
    await expect(page.getByTestId('merchant-verify-error')).toBeVisible();
    allowExpectedHttpClientError = false;

    // 8. Products & Inventory on compact 360x780 mobile viewport
    await clickActiveThemeToggle(page);
    await page.setViewportSize({ width: 360, height: 780 });
    await page.getByTestId('merchant-tab-products').click();
    await expect(page.getByTestId('merchant-product-card-prod-hc-1')).toBeVisible();

    await page.getByTestId('merchant-add-product-btn').click();
    await expect(page.getByTestId('merchant-product-modal')).toBeVisible();
    await page.getByTestId('merchant-product-name').fill('Cardamom Test Loaf');
    await page.getByTestId('merchant-product-category').fill('Pastries');
    await page.getByTestId('merchant-product-price').fill('195');
    await page.getByTestId('merchant-product-stock').fill('8');
    await page.getByTestId('merchant-product-save').click();

    await expect(page.getByTestId('merchant-product-modal')).toBeHidden();
    await page.waitForTimeout(250);
    await expect(page.getByTestId('merchant-product-feedback')).toContainText(
      'Cardamom Test Loaf',
    );
    await expect(page.getByText('Cardamom Test Loaf', { exact: true })).toBeVisible();
    await assertNoHorizontalOverflow(page, 'products-360x780-light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-app-products-light.png'),
      fullPage: true,
    });

    // Edit price & stock on the newly created test product
    const cardamomCard = page
      .locator('[data-testid^="merchant-product-card-"]')
      .filter({ hasText: 'Cardamom Test Loaf' })
      .first();
    await cardamomCard.locator('[data-testid^="merchant-edit-product-"]').click();
    await expect(page.getByTestId('merchant-product-modal')).toBeVisible();
    await page.getByTestId('merchant-product-price').fill('210');
    await page.getByTestId('merchant-product-stock').fill('12');
    await page.getByTestId('merchant-product-save').click();
    await expect(page.getByTestId('merchant-product-modal')).toBeHidden();
    await expect(cardamomCard).toContainText('₹210');
    await expect(cardamomCard).toContainText('12 in stock');

    // Toggle availability on seeded product and restore it
    await page.getByTestId('merchant-toggle-product-prod-hc-1').click();
    await expect(page.getByTestId('merchant-product-card-prod-hc-1')).toContainText('Disabled');
    await page.getByTestId('merchant-toggle-product-prod-hc-1').click();
    await expect(page.getByTestId('merchant-product-card-prod-hc-1')).toContainText('Enabled');

    // 9. Shop Profile Edit + Settings toggle & Dark theme screenshot + Logout
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('merchant-tab-shop').click();
    await expect(page.getByTestId('merchant-shop-profile-card')).toBeVisible();
    await expect(page.getByTestId('merchant-shop-approval-status')).toContainText(
      'Approved Shop',
    );
    await expect(page.getByTestId('merchant-account-name')).toContainText('Meera Nair');

    await page.getByTestId('merchant-shop-edit-profile-btn').click();
    await expect(page.getByTestId('merchant-shop-modal')).toBeVisible();
    const mobileTaglineInput = page.getByTestId('merchant-shop-tagline-input');
    const origMobileTagline = await mobileTaglineInput.inputValue();
    await mobileTaglineInput.fill('Stone-milled sourdough loaves & morning pastries');
    await page.getByTestId('merchant-shop-save-btn').click();
    await expect(page.getByTestId('merchant-shop-modal')).toBeHidden();
    await expect(page.getByTestId('merchant-shop-profile-card')).toContainText(
      'Stone-milled sourdough loaves & morning pastries',
    );
    await page.getByTestId('merchant-shop-edit-profile-btn').click();
    await page.getByTestId('merchant-shop-tagline-input').fill(origMobileTagline);
    await page.getByTestId('merchant-shop-save-btn').click();
    await expect(page.getByTestId('merchant-shop-modal')).toBeHidden();

    await page.getByTestId('merchant-shop-settings-toggle').click();
    await expect(page.getByTestId('merchant-shop-settings-toggle')).toContainText(
      'Set Shop Open',
    );
    await page.getByTestId('merchant-shop-settings-toggle').click();
    await expect(page.getByTestId('merchant-shop-settings-toggle')).toContainText(
      'Set Shop Closed',
    );

    await page.getByTestId('merchant-shop-theme-btn').click();
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'shop-dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'merchant-app-shop-dark.png'),
      fullPage: true,
    });

    await page.getByTestId('merchant-logout-btn').click();
    await expect(page.getByTestId('merchant-login-title')).toBeVisible();

    expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(serverErrors, `Server 5xx errors: ${serverErrors.join(' | ')}`).toEqual([]);
    expect(
      unexpectedConsoleErrors,
      `Console errors: ${unexpectedConsoleErrors.join(' | ')}`,
    ).toEqual([]);
  });
});
