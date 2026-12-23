import { expect, Page, test } from '@playwright/test';

const ACCOUNTS = {
  customer: {
    token: 'jwt-customer-token',
    user: {
      id: 'cust-1',
      email: 'customer@example.com',
      fullName: 'Aarav Customer',
      role: 'CUSTOMER',
    },
  },
  merchant: {
    token: 'jwt-merchant-token',
    user: {
      id: 'merch-1',
      email: 'merchant@example.com',
      fullName: 'Meera Merchant',
      role: 'MERCHANT',
    },
  },
  admin: {
    token: 'jwt-admin-token',
    user: {
      id: 'admin-1',
      email: 'admin@example.com',
      fullName: 'Platform Admin',
      role: 'ADMIN',
    },
  },
} as const;

const PAGINATED_EMPTY = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 12,
  totalPages: 1,
};

async function installPortalApiMock(page: Page) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const authHeader = req.headers()['authorization'] ?? '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    const fulfillJson = (status: number, body: unknown) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });

    if (pathname.endsWith('/api/cities')) {
      return fulfillJson(200, [
        {
          id: 'vizianagaram',
          name: 'Vizianagaram',
          state: 'Andhra Pradesh',
          latitude: 18.1067,
          longitude: 83.3956,
          neighborhoods: ['Fort Junction'],
        },
      ]);
    }

    if (pathname.endsWith('/api/shops')) {
      return fulfillJson(200, []);
    }

    if (pathname.endsWith('/api/auth/login') && req.method() === 'POST') {
      const payload = JSON.parse(req.postData() || '{}') as {
        email?: string;
        identifier?: string;
      };
      const id = (payload.identifier || payload.email || '').toLowerCase();
      if (id === ACCOUNTS.customer.user.email) {
        return fulfillJson(200, {
          accessToken: ACCOUNTS.customer.token,
          user: ACCOUNTS.customer.user,
        });
      }
      if (id === ACCOUNTS.merchant.user.email) {
        return fulfillJson(200, {
          accessToken: ACCOUNTS.merchant.token,
          user: ACCOUNTS.merchant.user,
        });
      }
      if (id === ACCOUNTS.admin.user.email) {
        return fulfillJson(200, {
          accessToken: ACCOUNTS.admin.token,
          user: ACCOUNTS.admin.user,
        });
      }
      return fulfillJson(401, { message: 'Invalid credentials' });
    }

    if (pathname.endsWith('/api/auth/me')) {
      const matched = Object.values(ACCOUNTS).find((a) => a.token === bearer);
      if (!matched) return fulfillJson(401, { message: 'Unauthorized' });
      return fulfillJson(200, matched.user);
    }

    if (pathname.endsWith('/api/notifications')) {
      if (!bearer) return fulfillJson(401, { message: 'Unauthorized' });
      return fulfillJson(200, { items: [], unreadCount: 0 });
    }

    if (pathname.includes('/api/shops/merchant/my')) {
      if (bearer !== ACCOUNTS.merchant.token) {
        return fulfillJson(403, { message: 'Merchant role required' });
      }
      return fulfillJson(200, [
        {
          id: 'shop-1',
          cityId: 'vizianagaram',
          name: 'Demo Bakery',
          neighborhood: 'Fort Junction',
          category: 'Bakery',
          tagline: 'Fresh loaves',
          address: '12 MG Road',
          latitude: 18.1067,
          longitude: 83.3956,
          status: 'APPROVED',
          isOpen: true,
          rating: 4.8,
          reviewCount: 10,
          prepMinutesMin: 10,
          prepMinutesMax: 15,
          openHours: '8:00 AM - 8:00 PM',
          pickupInstructions: 'Counter 1',
          accentGradient: 'from-amber-500/20 to-orange-500/10',
          products: [],
        },
      ]);
    }

    if (pathname.includes('/api/orders/merchant/summary')) {
      if (bearer !== ACCOUNTS.merchant.token) {
        return fulfillJson(403, { message: 'Merchant role required' });
      }
      return fulfillJson(200, {
        totalOrders: 0,
        pendingOrders: 0,
        preparingOrders: 0,
        readyForPickupOrders: 0,
        completedOrders: 0,
        cancelledOrRejectedOrders: 0,
        todaySalesMinor: 0,
      });
    }

    if (pathname.includes('/api/orders/merchant')) {
      if (bearer !== ACCOUNTS.merchant.token) {
        return fulfillJson(403, { message: 'Merchant role required' });
      }
      return fulfillJson(200, []);
    }

    if (pathname.endsWith('/api/orders/my')) {
      if (bearer !== ACCOUNTS.customer.token) {
        return fulfillJson(403, { message: 'Customer role required' });
      }
      return fulfillJson(200, []);
    }

    if (pathname.includes('/api/admin/metrics/overview')) {
      if (bearer !== ACCOUNTS.admin.token) {
        return fulfillJson(403, { message: 'Admin role required' });
      }
      return fulfillJson(200, {
        totalCustomers: 1,
        totalMerchants: 1,
        activeShops: 1,
        pendingShopApprovals: 0,
        suspendedShops: 0,
        totalOrders: 0,
        completedOrders: 0,
        totalSalesMinor: 0,
        activeProducts: 0,
      });
    }

    if (pathname.includes('/api/admin/metrics/analytics')) {
      if (bearer !== ACCOUNTS.admin.token) {
        return fulfillJson(403, { message: 'Admin role required' });
      }
      return fulfillJson(200, {
        statusBreakdown: [],
        categoryBreakdown: [],
        dailyOrders: [],
      });
    }

    if (pathname.includes('/api/admin/')) {
      if (bearer !== ACCOUNTS.admin.token) {
        return fulfillJson(403, { message: 'Admin role required' });
      }
      return fulfillJson(200, PAGINATED_EMPTY);
    }

    return fulfillJson(200, {});
  });
}

test.describe('Independent Portal Authentication Isolation', () => {
  test('maintains isolated sessions across Customer, Merchant, and Admin portals, preserves sessions on single-portal logout, and blocks wrong-role access', async ({
    page,
  }) => {
    await installPortalApiMock(page);

    // 1. Customer logs in on Customer portal
    await page.goto('/');
    await page.getByTestId('header-signin-btn').click();
    await page.locator('#auth-email').fill(ACCOUNTS.customer.user.email);
    await page.locator('#auth-password').fill('ValidPass!123');
    await page.getByTestId('auth-submit-btn').click();
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();

    // 2. Customer session does NOT auto-authenticate or block Merchant or Admin portals
    await page.goto('/merchant');
    await expect(page.getByLabel('Merchant Email')).toBeVisible();
    await expect(page.getByTestId('merchant-role-blocked')).toHaveCount(0);

    await page.goto('/admin');
    await expect(page.getByLabel('Administrator Email')).toBeVisible();
    await expect(page.getByTestId('admin-role-blocked')).toHaveCount(0);

    // 3. Wrong-role blocking on Admin portal leaves Customer session intact
    await page.getByLabel('Administrator Email').fill(ACCOUNTS.customer.user.email);
    await page.getByLabel('Password').fill('ValidPass!123');
    await page.getByTestId('admin-auth-submit').click();
    await expect(page.getByTestId('admin-role-blocked')).toBeVisible();
    // Same-origin customer storefront link (must NOT point to hardcoded localhost:3000)
    await expect(
      page.locator('a[href="/customer"]'),
    ).toBeVisible();
    await page.getByTestId('admin-switch-account').click();
    await expect(page.getByLabel('Administrator Email')).toBeVisible();

    // 4. Sign into Admin portal -> Customer stays signed in on '/', Merchant stays unauthenticated
    await page.getByLabel('Administrator Email').fill(ACCOUNTS.admin.user.email);
    await page.getByLabel('Password').fill('ValidPass!123');
    await page.getByTestId('admin-auth-submit').click();
    await expect(page.getByTestId('admin-overview-panel')).toBeVisible();

    await page.goto('/merchant');
    await expect(page.getByLabel('Merchant Email')).toBeVisible();
    await expect(page.getByTestId('merchant-role-blocked')).toHaveCount(0);

    // 5. Wrong-role blocking on Merchant portal -> Customer & Admin sessions remain intact
    await page.getByLabel('Merchant Email').fill(ACCOUNTS.customer.user.email);
    await page.getByLabel('Password').fill('ValidPass!123');
    await page.getByTestId('merchant-auth-submit').click();
    await expect(page.getByTestId('merchant-role-blocked')).toBeVisible();
    await page.getByTestId('merchant-switch-account').click();

    // Sign into Merchant portal cleanly
    await page.getByLabel('Merchant Email').fill(ACCOUNTS.merchant.user.email);
    await page.getByLabel('Password').fill('ValidPass!123');
    await page.getByTestId('merchant-auth-submit').click();
    await expect(page.getByRole('heading', { name: 'Demo Bakery' })).toBeVisible();

    // 6. All three portals remain authenticated simultaneously across reloads
    await page.goto('/');
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();

    // Wrong-role login attempt on Customer portal (Merchant credentials) stays blocked
    // Log out Customer first to verify Customer AuthModal rejects non-customer role cleanly
    await page.getByTestId('header-signout-btn').click();
    await expect(page.getByTestId('header-signin-btn')).toBeVisible();

    await page.getByTestId('header-signin-btn').click();
    await page.locator('#auth-email').fill(ACCOUNTS.merchant.user.email);
    await page.locator('#auth-password').fill('ValidPass!123');
    await page.getByTestId('auth-submit-btn').click();
    await expect(page.getByText(/Customer account required/i)).toBeVisible();

    // Re-sign Customer in
    await page.locator('#auth-email').fill(ACCOUNTS.customer.user.email);
    await page.locator('#auth-password').fill('ValidPass!123');
    await page.getByTestId('auth-submit-btn').click();
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();

    // 7. Sign out of Admin ONLY -> Merchant & Customer remain signed in across reload
    await page.goto('/admin');
    await expect(page.getByTestId('admin-overview-panel')).toBeVisible();
    await page.getByTestId('header-signout-btn').click();
    await expect(page.getByLabel('Administrator Email')).toBeVisible();

    await page.goto('/merchant');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Demo Bakery' })).toBeVisible();

    await page.goto('/customer/orders');
    await page.reload();
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();
    await expect(page.getByTestId('orders-signin-btn')).toHaveCount(0);

    // 8. Sign out of Merchant ONLY -> Customer stays signed in
    await page.goto('/merchant');
    await page.getByTestId('header-signout-btn').click();
    await expect(page.getByLabel('Merchant Email')).toBeVisible();

    // Unauthenticated /merchant/profile must enforce MerchantAuthGate
    await page.goto('/merchant/profile');
    await expect(page.getByTestId('merchant-auth-submit')).toBeVisible();

    await page.goto('/');
    await expect(page.getByTestId('header-signout-btn')).toBeVisible();
  });
});
