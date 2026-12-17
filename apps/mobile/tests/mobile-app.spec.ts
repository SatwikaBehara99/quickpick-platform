import { expect, Page, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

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
      g.document?.querySelectorAll('[data-testid="mobile-theme-toggle"]') ?? [],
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
  expect(clicked, 'Active screen mobile-theme-toggle not found').toBe(true);
}

test.describe('Quick Pick Customer Mobile App (Expo) QA', () => {
  test('full customer journey: search, Gemini/fallback, shop catalog, cart, login, checkout, pickup code, order history, themes, viewports, logout', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url()}`);
    });

    // 1. Standard phone viewport (390x844) & Light theme Home
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.getByTestId('mobile-home-headline')).toContainText(
      'What are you looking for today?',
    );
    await expect(page.getByTestId('mobile-shop-card-shop-hearth-crumb')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'home-390x844-light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-app-home-light.png'),
      fullPage: true,
    });

    // 2. Toggle Dark theme on Home and verify persistence after reload
    await expect(page.getByTestId('mobile-theme-toggle').first()).toContainText('Dark');
    await clickActiveThemeToggle(page);
    await expect(page.getByTestId('mobile-theme-toggle').first()).toContainText('Light');
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'home-390x844-dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-app-home-dark.png'),
      fullPage: true,
    });

    await page.reload();
    await expect(page.getByTestId('mobile-home-headline')).toBeVisible();
    await expect(page.getByTestId('mobile-theme-toggle').first()).toContainText('Light');

    // Switch back to Light theme for search & catalog screenshots
    await clickActiveThemeToggle(page);
    await expect(page.getByTestId('mobile-theme-toggle').first()).toContainText('Dark');

    // 3. Submit natural-language smart search from Home -> Explore (live API + PostgreSQL)
    await page.getByTestId('mobile-home-search-input').fill('I want 2 sourdough loaves');
    await page.getByTestId('mobile-home-search-submit').click();

    await expect(page.getByTestId('mobile-ai-intent-card')).toBeVisible();
    await expect(page.getByTestId('mobile-ai-intent-card')).toContainText('Qty: 2');
    await expect(page.getByTestId('mobile-matched-products')).toContainText(
      'Country Sourdough Boule',
    );
    await expect(page.getByTestId('mobile-matched-products')).toContainText('₹220');
    await expect(page.getByTestId('mobile-shop-card-shop-hearth-crumb').last()).toBeVisible();

    await assertNoHorizontalOverflow(page, 'search-390x844-light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-app-search-light.png'),
      fullPage: true,
    });

    // 4. Compact phone viewport (360x780) + Gemini deterministic fallback verification
    await page.setViewportSize({ width: 360, height: 780 });
    await page.route('**/api/ai/smart-search', async (route) => {
      const realResponse = await route.fetch();
      const body = (await realResponse.json()) as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...body,
          source: 'fallback',
          aiAvailable: false,
          model: null,
          notice:
            'AI search is temporarily unavailable. Showing reliable local catalog matches instead.',
        }),
      });
    });

    await page.getByTestId('mobile-explore-search-input').fill('I need fresh milk for tomorrow morning');
    await page.getByTestId('mobile-explore-search-submit').click();

    await expect(page.getByTestId('mobile-ai-intent-card')).toContainText('Deterministic Fallback');
    await expect(page.getByTestId('mobile-ai-fallback-notice')).toContainText(
      'Showing reliable local catalog matches instead',
    );
    await assertNoHorizontalOverflow(page, 'search-360x780-fallback');
    await page.unroute('**/api/ai/smart-search');
    await page.getByTestId('mobile-explore-clear').click();
    await expect(page.getByTestId('mobile-shop-card-shop-hearth-crumb').last()).toBeVisible();

    // 4b. Configurable 3 km vs 10 km radius filter & same-shop multi-product search
    await page.getByTestId('mobile-radius-3').last().click();
    await expect(page.getByTestId('mobile-explore-empty')).toBeVisible();
    await page.getByTestId('mobile-radius-10').last().click();
    await expect(page.getByTestId('mobile-shop-card-shop-hearth-crumb').last()).toBeVisible();
    await page.getByTestId('mobile-radius-10').last().click();

    await page
      .getByTestId('mobile-explore-search-input')
      .fill('I need sourdough and babka from the same shop');
    await page.getByTestId('mobile-explore-search-submit').click();
    await expect(
      page.getByTestId('mobile-shop-card-shop-hearth-crumb').last(),
    ).toContainText('All 2/2 requested items matched');
    await page.getByTestId('mobile-explore-clear').click();
    await expect(page.getByTestId('mobile-shop-card-shop-hearth-crumb').last()).toBeVisible();

    // 5. Browse Shop Detail -> Add product -> Increment quantity -> View Cart
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('mobile-shop-card-shop-hearth-crumb').last().click();

    await expect(page.getByText('Hearth & Crumb Bakehouse').last()).toBeVisible();
    await expect(page.getByTestId('mobile-product-prod-hc-1')).toBeVisible();

    await page.getByTestId('mobile-add-product-prod-hc-1').click();
    await expect(page.getByTestId('mobile-qty-prod-hc-1')).toHaveText('1');
    await page.getByTestId('mobile-inc-prod-hc-1').click();
    await expect(page.getByTestId('mobile-qty-prod-hc-1')).toHaveText('2');

    await assertNoHorizontalOverflow(page, 'shop-detail-light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-app-shop-light.png'),
      fullPage: true,
    });

    await page.getByTestId('mobile-view-cart-btn').click();
    await expect(page.getByTestId('mobile-cart-total')).toHaveText('₹440');

    // 5b. Verify persisted cart survives full reload without storing tokens in app cart key
    const persistedGuestRaw = await page.evaluate(() =>
      localStorage.getItem('quickpick_mobile_cart_v1'),
    );
    expect(persistedGuestRaw).toBeTruthy();
    expect(persistedGuestRaw).not.toContain('accessToken');
    await page.reload();
    await expect(page.getByTestId('mobile-cart-total')).toHaveText('₹440');

    // 6. Attempt checkout signed out -> navigates to Auth -> Sign in as Customer
    await page.getByTestId('mobile-checkout-submit').click();
    await expect(page.getByTestId('mobile-auth-email')).toBeVisible();
    await page.getByTestId('mobile-auth-email').fill('customer@quickpick.local');
    await page.getByTestId('mobile-auth-password').fill('QuickPick@2026');
    await page.getByTestId('mobile-auth-submit').click();

    // 7. Back on Cart -> select Dark theme & pickup date/time -> capture Cart Dark screenshot -> Submit Pay-at-Pickup order
    await expect(page.getByTestId('mobile-checkout-submit')).toContainText('Confirm Order');
    await expect(page.getByTestId('mobile-custom-date-input')).toBeVisible();
    await expect(page.getByTestId('mobile-custom-clock-input')).toBeVisible();
    await clickActiveThemeToggle(page);
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'cart-390x844-dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-app-cart-dark.png'),
      fullPage: true,
    });

    await page.getByTestId('mobile-checkout-submit').click();

    // 8. Verify cart cleared after checkout & Order shows Waiting for shop (no OTP before acceptance)
    await expect(page.getByTestId('mobile-order-confirmation-card')).toBeVisible();
    const persistedAfterCheckout = await page.evaluate(() =>
      localStorage.getItem('quickpick_mobile_cart_v1'),
    );
    expect(persistedAfterCheckout).toBeNull();
    const orderNumber = (await page.getByTestId('mobile-order-number').innerText()).trim();
    expect(orderNumber).toMatch(/^QP-/);
    await expect(page.getByTestId('mobile-order-waiting-notice')).toContainText(
      'WAITING FOR SHOP',
    );

    await clickActiveThemeToggle(page);
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'order-confirmation-light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-app-order-light.png'),
      fullPage: true,
    });

    // 9. Verify newly placed order appears in Order History tab, then test self-service cancellation
    await page.getByTestId('tab-orders').last().click();
    await expect(page.getByTestId(`mobile-order-card-${orderNumber}`)).toBeVisible();

    await page.getByTestId(`mobile-order-card-${orderNumber}`).click();
    await expect(page.getByTestId('mobile-cancel-order-btn')).toBeVisible();
    await page.getByTestId('mobile-cancel-order-btn').click();
    await expect(page.getByTestId('mobile-cancel-confirm-box')).toBeVisible();
    await page.getByTestId('mobile-confirm-cancel-btn').click();
    await expect(page.getByTestId('mobile-order-inactive-notice')).toContainText(
      'ORDER CANCELLED',
    );

    // 10. Verify Profile details, Dark theme screenshot, and Logout
    await page.getByTestId('tab-profile').last().click();
    await expect(page.getByTestId('mobile-profile-card')).toBeVisible();
    await expect(page.getByTestId('mobile-profile-name-input')).toHaveValue(/Aarav/);

    await page.getByTestId('mobile-profile-theme-btn').click();
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'profile-390x844-dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'mobile-app-profile-dark.png'),
      fullPage: true,
    });

    // 10b. Verify authenticated cart persists across reload and late background revalidation never resurrects cart on logout
    await page.getByTestId('tab-home').last().click();
    await page.getByTestId('mobile-shop-card-shop-hearth-crumb').first().click();
    await expect(page.getByTestId('mobile-add-product-prod-hc-1')).toBeVisible();
    await page.getByTestId('mobile-add-product-prod-hc-1').click();
    await page.getByTestId('mobile-view-cart-btn').click();
    await expect(page.getByTestId('mobile-cart-total')).toHaveText('₹220');

    let releaseBootShopFetch!: () => void;
    let resolveBootContinue!: () => void;
    const bootContinueDone = new Promise<void>((resolve) => {
      resolveBootContinue = resolve;
    });
    let bootFetchHeld = false;
    const shopRouteHandler = async (route: import('@playwright/test').Route) => {
      if (!bootFetchHeld && route.request().method() === 'GET') {
        bootFetchHeld = true;
        await new Promise<void>((resolve) => {
          releaseBootShopFetch = resolve;
        });
        await route.continue();
        resolveBootContinue();
        return;
      }
      await route.continue();
    };
    await page.route('**/api/shops/shop-hearth-crumb', shopRouteHandler);

    await page.reload();
    await expect(page.getByTestId('mobile-cart-total')).toHaveText('₹220');

    await page.getByTestId('tab-profile').last().click();
    await page.getByTestId('mobile-logout-btn').click();
    await expect(page.getByTestId('mobile-signin-nav-btn')).toBeVisible();

    // Release delayed startup fetchShopById strictly after logout completed
    if (bootFetchHeld && releaseBootShopFetch) {
      releaseBootShopFetch();
      await bootContinueDone;
    }
    await page.unroute('**/api/shops/shop-hearth-crumb', shopRouteHandler);

    await page.getByTestId('tab-cart').last().click();
    await expect(page.getByTestId('mobile-cart-empty')).toBeVisible();
    const persistedAfterLogout = await page.evaluate(() =>
      localStorage.getItem('quickpick_mobile_cart_v1'),
    );
    expect(persistedAfterLogout).toBeNull();

    await page.getByTestId('tab-orders').last().click();
    await expect(page.getByTestId('mobile-orders-signin-prompt')).toBeVisible();

    expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
    expect(failedResponses, `Failed HTTP responses: ${failedResponses.join(' | ')}`).toEqual([]);
  });

  test('offline startup preserves authenticated cart on disk without exposing before identity verifies', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    // Sign in and add 1 item to authenticated cart
    await page.getByTestId('tab-profile').last().click();
    await page.getByTestId('mobile-signin-nav-btn').click();
    await page.getByTestId('mobile-auth-email').fill('customer@quickpick.local');
    await page.getByTestId('mobile-auth-password').fill('QuickPick@2026');
    await page.getByTestId('mobile-auth-submit').click();
    await expect(page.getByTestId('mobile-profile-card')).toBeVisible();

    await page.getByTestId('tab-home').last().click();
    await page.getByTestId('mobile-shop-card-shop-hearth-crumb').first().click();
    await page.getByTestId('mobile-add-product-prod-hc-1').click();
    await page.getByTestId('mobile-view-cart-btn').click();
    await expect(page.getByTestId('mobile-cart-total')).toHaveText('₹220');

    // Simulate offline startup where /api/auth/me cannot verify JWT over network
    await page.route('**/api/auth/me', (route) => route.abort('failed'));
    await page.reload();

    // Unverified session hides cart UI cleanly while preserving stored owner cart on disk
    await expect(page.getByTestId('mobile-cart-empty')).toBeVisible();
    const savedOfflineRaw = await page.evaluate(() =>
      localStorage.getItem('quickpick_mobile_cart_v1'),
    );
    expect(savedOfflineRaw).toBeTruthy();
    expect(savedOfflineRaw).not.toContain('accessToken');
    await page.unroute('**/api/auth/me');

    // Recover identity by signing in -> preserved cart restores cleanly
    await page.getByTestId('tab-profile').last().click();
    await page.getByTestId('mobile-signin-nav-btn').click();
    await page.getByTestId('mobile-auth-email').fill('customer@quickpick.local');
    await page.getByTestId('mobile-auth-password').fill('QuickPick@2026');
    await page.getByTestId('mobile-auth-submit').click();

    await page.getByTestId('tab-cart').last().click();
    await expect(page.getByTestId('mobile-cart-total')).toHaveText('₹220');

    // Clean up session & persisted test cart
    await page.getByTestId('tab-profile').last().click();
    await page.getByTestId('mobile-logout-btn').click();
    expect(
      await page.evaluate(() => localStorage.getItem('quickpick_mobile_cart_v1')),
    ).toBeNull();
  });

  test('Floating Plus Shopping List -> live suggestions -> unmatched item -> Pickup At & Demo UPI checkout', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.getByTestId('mobile-fab-shopping-list')).toBeVisible();
    await page.getByTestId('mobile-fab-shopping-list').click();

    await page.getByTestId('mobile-list-input').fill('mirchi');
    await expect(page.getByTestId('mobile-list-suggestions')).toContainText('Mirapakaya Bajji');
    await page
      .getByTestId('mobile-list-suggestions')
      .getByText('Mirapakaya Bajji')
      .first()
      .click();

    await page.getByTestId('mobile-list-input').fill('1 Open Notebook Packet');
    await page.getByTestId('mobile-list-add-btn').click();
    await expect(page.getByText('Needs Merchant Confirmation')).toBeVisible();

    await page.getByTestId('mobile-list-shop-search').fill('Ganesh Sweets');
    await page.getByTestId('mobile-send-list-shop-ganesh-sweets').click();

    await expect(page.getByTestId('mobile-schedule-pickup-at')).toBeVisible();
    await page.getByTestId('mobile-schedule-pickup-at').click();
    await page.getByTestId('mobile-pay-upi-demo').click();

    await page.getByTestId('mobile-checkout-submit').click();
    await page.getByTestId('mobile-auth-tab-otp').click();
    await page.getByTestId('mobile-otp-identifier').fill('+919876543210');
    await page.getByTestId('mobile-auth-submit').click();
    await expect(page.getByTestId('mobile-demo-otp-code')).toBeVisible();
    await page.getByTestId('mobile-auth-submit').click();

    await expect(page.getByTestId('mobile-checkout-submit')).toBeVisible();
    await page.getByTestId('mobile-checkout-submit').click();

    await expect(page.getByTestId('mobile-order-confirmation-card')).toBeVisible();
    await expect(page.getByTestId('mobile-upi-demo-box')).toBeVisible();
    await page.getByTestId('mobile-upi-approve-btn').click();
    await expect(page.getByTestId('mobile-upi-demo-box')).toContainText('DEMO_PAID');

    await page.getByTestId('mobile-cancel-order-btn').click();
    await page.getByTestId('mobile-confirm-cancel-btn').click();
    await expect(page.getByTestId('mobile-order-inactive-notice')).toBeVisible();
  });
});
