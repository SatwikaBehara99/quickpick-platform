import { expect, Page, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const SCREENSHOT_DIR =
  process.env.QP_SCREENSHOT_DIR ||
  path.resolve(__dirname, '../test-results/screenshots');

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

function attachTelemetryGuards(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    assertClean: () => {
      expect(consoleErrors, 'Console errors detected').toEqual([]);
      expect(pageErrors, 'Uncaught page errors detected').toEqual([]);
      expect(failedRequests, 'Failed network requests detected').toEqual([]);
    },
  };
}

async function assertNoHorizontalOverflow(page: Page, contextLabel: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth;
  });
  expect(overflow, `Horizontal overflow detected on ${contextLabel}`).toBe(false);
}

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

test.describe('Quick Pick Design System & Customer UX QA', () => {
  test('search-first landing, intent parsing, theme persistence, responsive checks, and full checkout flow', async ({
    page,
  }) => {
    const telemetry = attachTelemetryGuards(page);

    // 1. Desktop Landing Page (Light & Dark + Theme Reload Persistence)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: 'What are you looking for today?' }),
    ).toBeVisible();
    await expect(
      page.getByText('Tell us what you need. Discover nearby shops and order for pickup.'),
    ).toBeVisible();
    await expect(page.getByTestId('city-select')).toHaveValue('vizianagaram');
    await expect(page.getByTestId('shop-card-shop-vzm-kanaka-tiffins')).toBeVisible();
    await expect(page.getByText('Merchant Portal')).toHaveCount(0);
    await expect(page.getByText('Admin Console')).toHaveCount(0);

    await page.getByTestId('city-select').selectOption('bengaluru');
    await expect(page.getByTestId('shop-card-shop-hearth-crumb')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'desktop landing light');

    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'landing-light.png'),
      fullPage: true,
    });

    await setTheme(page, 'dark');
    await page.reload();
    await expect
      .poll(async () =>
        page.evaluate(() => document.documentElement.classList.contains('dark')),
      )
      .toBe(true);
    await expect(page.getByTestId('shop-card-shop-hearth-crumb')).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'landing-dark.png'),
      fullPage: true,
    });

    // 2. Mobile & Tablet Responsive Landing Check (Light + Dark)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await assertNoHorizontalOverflow(page, 'mobile landing dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-landing-dark.png'),
      fullPage: true,
    });

    await setTheme(page, 'light');
    await assertNoHorizontalOverflow(page, 'mobile landing light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-landing-light.png'),
      fullPage: true,
    });

    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, 'tablet landing light');

    // 3. Natural-Language Search Intent + Empty State + Recovery on Desktop
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId('natural-search-input').fill('I need 4 mirapakaya bajjis.');
    await page.getByTestId('natural-search-submit').click();

    await page.waitForURL('**/customer?q=*');
    await expect(page.getByTestId('search-intent-preview')).toContainText(
      'Item: mirapakaya bajjis',
    );
    await expect(page.getByTestId('search-intent-preview')).toContainText('Qty: 4');
    await expect(page.getByTestId('shop-card-shop-ganesh-sweets')).toBeVisible();

    await page.getByTestId('natural-search-input').fill('I need 4 dragonfruit tarts.');
    await page.getByTestId('natural-search-submit').click();
    await expect(page.getByTestId('search-intent-preview')).toContainText('Qty: 4');
    await expect(page.getByText('No matching nearby shops')).toBeVisible();

    await page.getByRole('button', { name: 'Browse all nearby shops' }).click();
    await expect(page.getByTestId('shop-card-shop-hearth-crumb')).toBeVisible();

    // Recent search appears on focus
    await page.getByTestId('natural-search-input').click();
    await expect(page.getByText('Recent Searches')).toBeVisible();
    await page.getByRole('heading', { name: 'Discover Nearby Shops' }).click();
    await page.waitForTimeout(220);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'discovery-light.png'),
      fullPage: true,
    });
    await setTheme(page, 'dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'discovery-dark.png'),
      fullPage: true,
    });
    await assertNoHorizontalOverflow(page, 'discovery dark');

    // 4. Shop Details & Product Catalog (Light & Dark)
    await page.getByTestId('shop-card-shop-hearth-crumb').click();
    await page.waitForURL('**/customer/shops/shop-hearth-crumb');
    await expect(
      page.getByRole('heading', { name: 'Hearth & Crumb Bakehouse', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Country Sourdough Boule')).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'shop-detail-dark.png'),
      fullPage: true,
    });
    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'shop-detail-light.png'),
      fullPage: true,
    });
    await assertNoHorizontalOverflow(page, 'shop detail light');

    // 5. Add Item to Cart -> Verify Cart Persistence on reload -> Sign In via Auth Modal -> Checkout
    await page.getByTestId('add-product-prod-hc-1').click();
    await expect(page.getByTestId('floating-cart-btn')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('floating-cart-btn')).toBeVisible();
    await page.getByTestId('floating-cart-btn').click();

    await expect(page.getByTestId('checkout-submit-btn')).toBeVisible();
    await page.getByTestId('checkout-submit-btn').click();

    // Auth Modal opens (test both Register tab & Login with seeded customer)
    await expect(
      page.getByRole('dialog', { name: 'Sign in to Quick Pick' }),
    ).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'cart-auth-light.png'),
      fullPage: false,
    });
    await page.getByTestId('auth-tab-register').click();
    await expect(page.getByLabel('Full Name')).toBeVisible();
    await page.getByTestId('auth-tab-login').click();
    await page.getByLabel('Email').fill('customer@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('auth-submit-btn').click();

    await expect(page.getByTestId('header-profile-btn')).toBeVisible();
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();

    // Place real order in PostgreSQL
    await page.getByTestId('checkout-submit-btn').click();
    await page.waitForURL('**/customer/orders/confirmation?orderId=*');

    await expect(page.getByText('Order Sent — Waiting for Shop')).toBeVisible();
    const orderNumberText = (await page.getByTestId('order-number').innerText()).trim();
    expect(orderNumberText).toContain('QP-');
    await expect(page.getByTestId('pickup-code-pending')).toContainText('Waiting for shop');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'confirmation-light.png'),
      fullPage: true,
    });
    await setTheme(page, 'dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'confirmation-dark.png'),
      fullPage: true,
    });
    await assertNoHorizontalOverflow(page, 'confirmation dark');

    // 5b. Visit Customer Order History (/customer/orders) & verify self-service cancellation restores state
    await page.getByRole('link', { name: 'My Orders' }).first().click();
    await page.waitForURL('**/customer/orders');
    await expect(page.getByTestId(`customer-order-card-${orderNumberText}`)).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'customer-orders-dark.png'),
      fullPage: true,
    });
    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'customer-orders-light.png'),
      fullPage: true,
    });
    await page.getByTestId(`cancel-order-${orderNumberText}`).click();
    await page.getByTestId('confirm-cancel-order-btn').click();
    await expect(page.getByTestId('order-cancel-feedback')).toContainText(orderNumberText);
    await expect(page.getByTestId(`customer-order-card-${orderNumberText}`)).toContainText(
      'Cancelled',
    );

    // 6. Verify Customer session does not auto-auth Merchant/Admin portals, while wrong-role login is blocked
    await page.goto('/merchant');
    await expect(page.getByLabel('Merchant Email')).toBeVisible();
    await page.getByLabel('Merchant Email').fill('customer@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('merchant-auth-submit').click();
    await expect(page.getByTestId('merchant-role-blocked')).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByLabel('Administrator Email')).toBeVisible();
    await page.getByLabel('Administrator Email').fill('customer@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('admin-auth-submit').click();
    await expect(page.getByTestId('admin-role-blocked')).toBeVisible();

    telemetry.assertClean();
  });
});
