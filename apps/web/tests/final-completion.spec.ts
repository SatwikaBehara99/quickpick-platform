import { expect, Page, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const SCREENSHOT_DIR =
  process.env.QP_SCREENSHOT_DIR ||
  path.resolve(__dirname, '../test-results/screenshots');

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

function attachTelemetryGuards(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    assertClean: () => {
      expect(consoleErrors, 'Console errors detected').toEqual([]);
      expect(pageErrors, 'Uncaught page errors detected').toEqual([]);
      expect(failedRequests, 'Failed HTTP responses detected').toEqual([]);
    },
  };
}

test.describe('Quick Pick Simplified Order Flow, Profile & UX E2E', () => {
  test('Shopping List -> Editable Time -> Guest Sign-in -> Waiting for shop -> Merchant Accept & Reject -> Visible My Orders OTP -> Notifications -> Profile -> Admin', async ({
    page,
    request,
  }) => {
    const telemetry = attachTelemetryGuards(page);

    // 1. Open Customer Home, select Bengaluru & click Floating Plus (+) Shopping List button
    await page.setViewportSize({ width: 1366, height: 860 });
    await page.goto('/customer');
    await expect(page.getByTestId('city-select')).toHaveValue('vizianagaram');
    await page.getByTestId('city-select').selectOption('bengaluru');
    // Assert Shopping List is removed from Header; access via floating Shopping List button only
    await expect(page.getByTestId('header-list-btn')).toHaveCount(0);
    await expect(page.getByTestId('floating-shopping-list-btn')).toBeVisible();
    await page.getByTestId('floating-shopping-list-btn').click();
    await expect(page.getByTestId('shopping-list-drawer')).toBeVisible();

    // 2. Type natural-language text for live suggestions & add catalog + exact "2 Bajji" request
    await page.getByTestId('shopping-list-item-input').fill('mirchi');
    await expect(page.getByTestId('shopping-list-suggestions')).toContainText('Mirapakaya Bajji');
    await page.getByTestId('suggestion-item-prod-gs-1').click();

    await page.getByTestId('shopping-list-item-input').fill('2 Bajji');
    await page.getByTestId('shopping-list-add-btn').click();
    await expect(page.getByTestId('shopping-list-rows')).toContainText('Price to be confirmed by shop');
    await expect(page.getByTestId('shopping-list-rows')).toContainText('2 Bajji');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'final-shopping-list-light.png'),
      fullPage: false,
    });

    // 3. Filter specific shop "Ganesh Sweets" & transfer shopping list
    await page.getByTestId('shopping-list-shop-search').fill('Ganesh Sweets');
    await expect(page.getByTestId('send-list-to-shop-ganesh-sweets')).toBeEnabled();
    await page.getByTestId('send-list-to-shop-ganesh-sweets').click();

    // Close Cart temporarily -> add an unrelated item ('2 Study Diaries') to Shopping List via real UI -> reopen Cart
    await page.getByLabel('Close pickup cart').click();
    await page.getByTestId('floating-shopping-list-btn').click();
    await page.getByTestId('shopping-list-item-input').fill('2 Study Diaries');
    await page.getByTestId('shopping-list-add-btn').click();
    await expect(page.getByTestId('shopping-list-rows')).toContainText('Study Diaries');
    await page.getByLabel('Close Shopping List').click();
    await page.getByTestId('header-cart-btn').click();

    // 4. Configure simplified Choose Pickup Date & Time (1 date + 1 editable time) + UPI Demo
    await expect(page.getByText('Price to be confirmed by shop').first()).toBeVisible();
    await expect(page.getByTestId('schedule-mode-pickup-at')).toHaveCount(0);
    await expect(page.getByTestId('schedule-custom-time-tab')).toHaveCount(0);

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const tomorrowYmd = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;
    await page.getByTestId('cart-custom-date-input').fill(tomorrowYmd);
    const checkoutClockInput = page.getByTestId('cart-custom-clock-input');
    await checkoutClockInput.click();
    for (let i = 0; i < 5; i += 1) {
      await checkoutClockInput.press('Backspace');
    }
    await expect(checkoutClockInput).toHaveValue('');
    await checkoutClockInput.type('18:45');
    await expect(checkoutClockInput).toHaveValue('18:45');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'final-simplified-checkout-light.png'),
      fullPage: false,
    });

    await page.getByTestId('payment-method-upi-demo').click();
    await expect(page.getByTestId('guest-checkout-signin-notice')).toContainText(
      'Please sign in to place your order',
    );
    await page.getByTestId('checkout-submit-btn').click();

    // Sign in using Demo OTP with phone identifier (cart stays intact)
    await page.getByTestId('auth-tab-otp').click();
    await page.locator('#auth-otp-identifier').fill('+919876543210');
    await page.getByTestId('otp-request-btn').click();
    await expect(page.getByTestId('otp-demo-code')).toBeVisible();
    await page.getByTestId('otp-verify-btn').click();
    await expect(page.getByTestId('auth-tab-otp')).not.toBeVisible();

    // Cart items remain intact after login; capture signed-in Checkout + solid Sign Out screenshot; place order -> Waiting for shop
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();
    await expect(page.getByTestId('checkout-submit-btn')).toContainText('Confirm Order');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'final-simplified-checkout-light.png'),
      fullPage: false,
    });
    await page.getByTestId('checkout-submit-btn').click();
    await page.waitForURL(/\/customer\/orders\/confirmation\?orderId=/);
    await expect(page.getByTestId('header-list-btn')).toHaveCount(0);
    await expect(page.getByTestId('header-cart-badge')).toHaveCount(0);

    const confirmationUrl = page.url();
    // Selective cleanup: ordered items removed from shopping list, unrelated 'Study Diaries' preserved across reload!
    await page.goto('/customer');
    await page.getByTestId('floating-shopping-list-btn').click();
    await expect(page.getByTestId('shopping-list-rows')).not.toContainText('2 Bajji');
    await expect(page.getByTestId('shopping-list-rows')).toContainText('Study Diaries');
    // Also capture Dark-mode improved Shopping List screenshot before restoring Light
    await page.getByLabel('Close Shopping List').click();
    await page.getByTestId('theme-toggle').click();
    await page.getByTestId('floating-shopping-list-btn').click();
    await expect(page.getByTestId('shopping-list-rows')).toContainText('Study Diaries');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'final-shopping-list-dark.png'),
      fullPage: false,
    });
    await page.getByLabel('Close Shopping List').click();
    await page.getByTestId('theme-toggle').click();
    await page.goto(confirmationUrl);

    const orderNumber = (await page.getByTestId('order-number').innerText()).trim();
    await expect(page.getByTestId('pickup-code-pending')).toContainText('Waiting for shop');
    await expect(page.getByTestId('pickup-code')).not.toBeVisible();

    await expect(page.getByTestId('upi-demo-panel')).toBeVisible();
    await page.getByTestId('simulate-upi-approve-btn').click();
    await expect(page.getByTestId('upi-demo-panel')).toContainText('DEMO_PAID');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'final-order-confirmation-upi-light.png'),
      fullPage: true,
    });

    // 5. Merchant signs in -> opens Orders tab -> a live customer order is created while Merchant stays on screen -> MUST appear automatically without refresh!
    await page.getByTestId('header-signout-btn').click();
    await page.goto('/merchant');
    await page.getByLabel('Merchant Email').fill('baker@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('merchant-auth-submit').click();
    await page.getByTestId('merchant-shop-select').selectOption('shop-ganesh-sweets');
    await page.getByTestId('merchant-nav-orders').click();

    await expect(page.getByTestId(`merchant-order-${orderNumber}`)).toBeVisible();
    await expect(page.getByTestId(`merchant-order-${orderNumber}`)).toContainText('2×');
    await expect(page.getByTestId(`merchant-order-${orderNumber}`)).toContainText('Bajji');
    await expect(page.getByTestId(`merchant-order-${orderNumber}`)).toContainText('18:45');
    await expect(page.getByTestId(`review-order-${orderNumber}`)).toHaveCount(0);

    const custTokenRes = await request.post(`${API_BASE}/auth/login`, {
      data: { email: 'customer@quickpick.local', password: 'QuickPick@2026' },
    });
    const { accessToken: customerToken } = (await custTokenRes.json()) as { accessToken: string };
    const secondOrdRes = await request.post(`${API_BASE}/orders`, {
      headers: { Authorization: `Bearer ${customerToken}` },
      data: {
        shopId: 'shop-ganesh-sweets',
        items: [{ productId: 'prod-gs-1', quantity: 1 }],
        pickupWindowLabel: 'Express Pickup (15–20 mins)',
        pickupOffsetMinutes: 20,
      },
    });
    expect(secondOrdRes.status()).toBe(201);
    const secondOrder = (await secondOrdRes.json()) as { id: string; orderNumber: string };

    // Assert the new live order arrives on Merchant Dashboard WITHOUT page reload or clicking Refresh
    await expect(page.getByTestId(`merchant-order-${secondOrder.orderNumber}`)).toBeVisible({
      timeout: 10000,
    });

    // Reject second order requires reason
    await page.getByTestId(`reject-order-${secondOrder.orderNumber}`).click();
    await expect(page.getByTestId(`confirm-reject-${secondOrder.orderNumber}`)).toBeDisabled();
    await page
      .getByTestId(`reject-reason-input-${secondOrder.orderNumber}`)
      .fill('Out of mirchi stock for this window');
    await page.getByTestId(`confirm-reject-${secondOrder.orderNumber}`).click();
    await expect(page.getByTestId(`merchant-order-${secondOrder.orderNumber}`)).toContainText(
      'Out of mirchi stock for this window',
    );

    // Accept first order directly in 1 click -> OTP masked from merchant until verified at counter
    await page.getByTestId(`accept-order-${orderNumber}`).click();
    await expect(page.getByTestId(`prepare-order-${orderNumber}`)).toBeVisible();
    await expect(page.getByTestId(`merchant-pickup-code-${orderNumber}`)).toContainText('••••••');

    // 6. Customer signs in -> checks My Orders (OTP directly visible + Copy button + rejected reason) -> Notifications outside-click & Escape -> Profile page save
    await page.getByTestId('header-signout-btn').click();
    await page.goto('/customer/orders');
    await page.getByTestId('orders-signin-btn').click();
    await page.locator('#auth-email').fill('customer@quickpick.local');
    await page.locator('#auth-password').fill('QuickPick@2026');
    await page.getByTestId('auth-submit-btn').click();

    await expect(page.getByTestId(`customer-order-otp-${orderNumber}`)).toBeVisible();
    const acceptedOtp = (
      await page.getByTestId(`customer-order-otp-${orderNumber}`).innerText()
    ).trim();
    expect(acceptedOtp).toMatch(/^\d{6}$/);
    await expect(page.getByTestId(`customer-order-rejected-${secondOrder.orderNumber}`)).toContainText(
      'Out of mirchi stock for this window',
    );

    // Notifications panel opens -> displays accepted & rejected alerts -> IMMEDIATELY auto-marks read (badge disappears & persists on reload)
    await expect(page.getByTestId('header-notifications-badge')).toBeVisible();
    await page.getByTestId('header-notifications-btn').click();
    await expect(page.getByTestId('notifications-popover')).toContainText(
      'Your order has been accepted.',
    );
    await expect(page.getByTestId('header-notifications-badge')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('notifications-popover')).not.toBeVisible();

    await page.reload();
    await expect(page.getByTestId('header-notifications-badge')).toHaveCount(0);

    await page.getByTestId('header-notifications-btn').click();
    await expect(page.getByTestId('notifications-popover')).toBeVisible();
    await page.locator('h1').click();
    await expect(page.getByTestId('notifications-popover')).not.toBeVisible();

    // Dedicated Profile Page
    await page.getByTestId('header-profile-btn').click();
    await page.waitForURL('**/customer/profile');
    await page.getByTestId('profile-city-input').fill('Vizianagaram');
    await page.getByTestId('profile-pincode-input').fill('535002');
    await page.getByTestId('profile-save-btn').click();
    await expect(page.getByTestId('profile-saved-msg')).toContainText('Profile updated successfully');

    // 7. Merchant prepares, marks ready, verifies OTP -> Picked Up
    await page.getByTestId('header-signout-btn').click();
    await page.goto('/merchant');
    await page.getByLabel('Merchant Email').fill('baker@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('merchant-auth-submit').click();
    await page.getByTestId('merchant-shop-select').selectOption('shop-ganesh-sweets');
    await page.getByTestId('merchant-nav-orders').click();

    await page.getByTestId(`prepare-order-${orderNumber}`).click();
    await expect(page.getByTestId(`ready-order-${orderNumber}`)).toBeVisible();
    await page.getByTestId(`ready-order-${orderNumber}`).click();
    await page.getByTestId(`inline-code-${orderNumber}`).fill(acceptedOtp);
    await page.getByTestId(`complete-order-${orderNumber}`).click();
    await expect(page.getByTestId(`merchant-order-${orderNumber}`)).toContainText('Picked Up');

    // 8. Customer checks pickup-completion notification + single-line OTP at mobile viewport
    await page.getByTestId('header-signout-btn').click();
    await page.goto('/customer/orders');
    await page.getByTestId('orders-signin-btn').click();
    await page.locator('#auth-email').fill('customer@quickpick.local');
    await page.locator('#auth-password').fill('QuickPick@2026');
    await page.getByTestId('auth-submit-btn').click();

    await expect(page.getByTestId(`customer-order-otp-${orderNumber}`)).toBeVisible();
    await page.getByTestId('header-notifications-btn').click();
    await expect(page.getByTestId('notifications-popover')).toContainText(
      'Your order has been successfully delivered.',
    );
    await page.keyboard.press('Escape');

    await page.setViewportSize({ width: 375, height: 812 });
    const otpBox = await page.getByTestId(`customer-order-otp-${orderNumber}`).boundingBox();
    expect(otpBox).not.toBeNull();
    expect(otpBox!.height).toBeLessThan(56);
    await page.setViewportSize({ width: 1366, height: 860 });

    // 9. Admin signs in & inspects Payments (Simulated UPI), Support, and Activity Log
    await page.getByTestId('header-signout-btn').click();
    await page.goto('/admin');
    await page.getByLabel('Administrator Email').fill('admin@quickpick.local');
    await page.getByLabel('Password').fill('QuickPick@2026');
    await page.getByTestId('admin-auth-submit').click();

    await page.getByTestId('admin-nav-payments').click();
    await expect(page.getByText(orderNumber)).toBeVisible();
    await expect(page.getByText('DEMO / SIMULATED UPI').first()).toBeVisible();

    await page.getByTestId('admin-nav-activity').click();
    await expect(page.getByText('ORDER_STATUS_CHANGED').first()).toBeVisible();

    await page.getByTestId('admin-nav-support').click();
    await expect(page.getByTestId('admin-nav-support')).toBeVisible();

    telemetry.assertClean();
  });
});
