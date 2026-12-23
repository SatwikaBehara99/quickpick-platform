import {
  PaymentMethod,
  ProductModerationStatus,
  ProductSummary,
  ScheduleMode,
  ShopStatus,
  ShopSummary,
} from '@quickpick/shared-types';
import { parseShoppingListInput } from '@quickpick/validation';

const mockSecureStore = {
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
};

const mockFileSystem = {
  documentDirectory: 'file:///app-docs/',
  getInfoAsync: jest.fn(),
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn(),
  deleteAsync: jest.fn(),
};

let mockPlatformOs: 'ios' | 'android' | 'web' = 'ios';

jest.mock('expo-secure-store', () => mockSecureStore);
jest.mock('expo-file-system/legacy', () => mockFileSystem);
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { hostUri: '192.168.1.42:8081' } },
}));
jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockPlatformOs;
    },
  },
}));

import { resolveApiBaseUrl } from '../config/env';
import { sanitizeCustomerRedirect } from '../lib/format';
import {
  applyAddToCart,
  applyUpdateCartQuantity,
  computeCartTotals,
  parsePersistedMobileCart,
  reconcileCartWithLiveShop,
  shouldApplyStartupRevalidation,
} from '../lib/cart-helpers';
import {
  getAppDataItem,
  getSecureItem,
  removeAppDataItem,
  removeSecureItem,
  setAppDataItem,
  setSecureItem,
} from '../lib/storage';
import {
  MobileApiError,
  cancelCustomerOrder,
  createCustomerOrder,
  fetchCities,
  smartSearchCatalog,
} from '../lib/api';

const demoShopA: ShopSummary = {
  id: 'shop-a',
  ownerId: 'owner-1',
  cityId: 'city-vzg',
  name: 'Deccan Crust Artisanal Bakery',
  neighborhood: 'MVP Colony',
  category: 'Bakery',
  tagline: 'Warm sourdough daily',
  description: 'Artisan bakery',
  address: 'MVP Colony, Visakhapatnam',
  latitude: 17.74,
  longitude: 83.33,
  status: ShopStatus.APPROVED,
  isOpen: true,
  rating: 4.8,
  reviewCount: 42,
  prepMinutesMin: 10,
  prepMinutesMax: 20,
  openHours: '08:00 AM - 09:00 PM',
  pickupInstructions: 'Counter 1',
  accentGradient: 'linear-gradient(135deg, #f59e0b, #ea580c)',
  createdAt: '2026-12-01T00:00:00.000Z',
};

const demoShopB: ShopSummary = {
  ...demoShopA,
  id: 'shop-b',
  name: 'Godavari Sweets',
};

const sourdoughProduct: ProductSummary = {
  id: 'prod-1',
  shopId: 'shop-a',
  name: 'Country Sourdough Loaf',
  category: 'Bakery',
  description: 'Slow-fermented loaf',
  priceMinor: 24000,
  currency: 'INR',
  stockCount: 3,
  isAvailable: true,
  moderationStatus: ProductModerationStatus.APPROVED,
  unitLabel: 'loaf',
  badge: 'Fresh',
};

describe('Mobile environment & API URL resolution', () => {
  it('derives LAN host IP for physical devices from Expo hostUri', () => {
    expect(
      resolveApiBaseUrl('http://localhost:4000/api', '192.168.1.55:8081', 'ios'),
    ).toBe('http://192.168.1.55:4000/api');
  });

  it('uses 10.0.2.2 for Android emulator when hostUri is localhost', () => {
    expect(resolveApiBaseUrl('http://localhost:4000/api', 'localhost:8081', 'android')).toBe(
      'http://10.0.2.2:4000/api',
    );
  });

  it('preserves explicit LAN or production API URLs unchanged', () => {
    expect(
      resolveApiBaseUrl('https://api.quickpick.example/api', '192.168.1.55:8081', 'android'),
    ).toBe('https://api.quickpick.example/api');
  });

  it('keeps localhost on web builds', () => {
    expect(
      resolveApiBaseUrl('http://localhost:4000/api', '192.168.1.55:8081', 'web'),
    ).toBe('http://localhost:4000/api');
  });
});

describe('Cart helpers & stock enforcement', () => {
  it('adds items and clamps quantity at available stockCount', () => {
    const first = applyAddToCart([], sourdoughProduct, demoShopA);
    expect(first.kind).toBe('added');
    if (first.kind !== 'added') return;

    const fourth = applyUpdateCartQuantity(first.items, sourdoughProduct.id, 10);
    expect(fourth[0]?.quantity).toBe(3);
    expect(computeCartTotals(fourth)).toEqual({
      itemCount: 3,
      subtotalMinor: 72000,
    });
  });

  it('rejects out-of-stock or closed shops cleanly', () => {
    const out = applyAddToCart(
      [],
      { ...sourdoughProduct, stockCount: 0, isAvailable: false },
      demoShopA,
    );
    expect(out.kind).toBe('unavailable');

    const closed = applyAddToCart([], sourdoughProduct, {
      ...demoShopA,
      isOpen: false,
    });
    expect(closed.kind).toBe('unavailable');
  });

  it('signals shop_conflict when mixing products across two shops', () => {
    const first = applyAddToCart([], sourdoughProduct, demoShopA);
    expect(first.kind).toBe('added');
    if (first.kind !== 'added') return;

    const conflict = applyAddToCart(
      first.items,
      { ...sourdoughProduct, id: 'prod-2', shopId: 'shop-b' },
      demoShopB,
    );
    expect(conflict).toEqual({
      kind: 'shop_conflict',
      existingShopName: 'Deccan Crust Artisanal Bakery',
    });
  });

  it('removes item cleanly when decremented to 0', () => {
    const first = applyAddToCart([], sourdoughProduct, demoShopA);
    if (first.kind !== 'added') throw new Error('Expected item added');
    expect(applyUpdateCartQuantity(first.items, sourdoughProduct.id, -1)).toEqual([]);
  });

  it('validates persisted cart JSON, enforces single-shop & account isolation, and clamps stock', () => {
    expect(parsePersistedMobileCart('not-valid-json{', null).shouldClearStorage).toBe(true);
    expect(parsePersistedMobileCart(JSON.stringify({ version: 99, items: [] }), null).shouldClearStorage).toBe(true);

    const payload = JSON.stringify({
      version: 1,
      ownerUserId: 'user-a',
      shopId: 'shop-a',
      pickupSlotId: 'slot-1',
      items: [
        { product: sourdoughProduct, shop: demoShopA, quantity: 9 }, // exceeds stock 3 -> clamp to 3
        {
          product: { ...sourdoughProduct, id: 'prod-other', shopId: 'shop-b' },
          shop: demoShopB,
          quantity: 1,
        },
        {
          product: { ...sourdoughProduct, id: 'prod-oos', isAvailable: false },
          shop: demoShopA,
          quantity: 1,
        },
      ],
    });

    // Reject restoring user-a cart for guest or user-b and clear invalid/other-user storage
    const guestUnauthorized = parsePersistedMobileCart(payload, null);
    expect(guestUnauthorized.items).toEqual([]);
    expect(guestUnauthorized.shouldClearStorage).toBe(true);
    expect(guestUnauthorized.deferredOwnerUserId).toBeNull();

    const otherUser = parsePersistedMobileCart(payload, 'user-b');
    expect(otherUser.items).toEqual([]);
    expect(otherUser.shouldClearStorage).toBe(true);
    expect(otherUser.deferredOwnerUserId).toBeNull();

    // Offline startup with preserved JWT defers user-a cart safely without wiping storage or exposing items
    const offlineDeferred = parsePersistedMobileCart(payload, null, {
      preserveAuthenticatedOffline: true,
    });
    expect(offlineDeferred.items).toEqual([]);
    expect(offlineDeferred.shouldClearStorage).toBe(false);
    expect(offlineDeferred.deferredOwnerUserId).toBe('user-a');

    // Restore cleanly for matching user-a with invalid/foreign items stripped and stock clamped
    const restored = parsePersistedMobileCart(payload, 'user-a');
    expect(restored.items).toHaveLength(1);
    expect(restored.items[0].product.id).toBe('prod-1');
    expect(restored.items[0].quantity).toBe(3);
    expect(restored.pickupSlotId).toBe('slot-1');

    // Guest cart (ownerUserId: null) can be adopted on login
    const guestPayload = JSON.stringify({
      version: 1,
      ownerUserId: null,
      shopId: 'shop-a',
      items: [{ product: sourdoughProduct, shop: demoShopA, quantity: 2 }],
    });
    expect(parsePersistedMobileCart(guestPayload, 'user-b').items).toHaveLength(1);
  });

  it('revalidates cart items against live shop inventory before checkout', () => {
    const items = [{ product: sourdoughProduct, shop: demoShopA, quantity: 3 }];

    const closed = reconcileCartWithLiveShop(items, { ...demoShopA, isOpen: false, products: [sourdoughProduct] });
    expect(closed.issues[0]).toContain('closed');

    const shrunk = reconcileCartWithLiveShop(items, {
      ...demoShopA,
      products: [{ ...sourdoughProduct, stockCount: 1 }],
    });
    expect(shrunk.changed).toBe(true);
    expect(shrunk.items[0].quantity).toBe(1);
    expect(shrunk.issues[0]).toContain('Only 1');

    const disabled = reconcileCartWithLiveShop(items, {
      ...demoShopA,
      products: [{ ...sourdoughProduct, isAvailable: false }],
    });
    expect(disabled.items).toEqual([]);
    expect(disabled.issues[0]).toContain('no longer available');
  });

  it('guards startup background revalidation against cart edits, shop switches, and logout', () => {
    expect(
      shouldApplyStartupRevalidation({
        active: true,
        bootRevision: 1,
        currentRevision: 1,
        expectedShopId: 'shop-a',
        currentShopId: 'shop-a',
        bootAuthEpoch: 0,
        currentAuthEpoch: 0,
      }),
    ).toBe(true);

    // Reject if user modified cart before fetchShopById settled
    expect(
      shouldApplyStartupRevalidation({
        active: true,
        bootRevision: 1,
        currentRevision: 2,
        expectedShopId: 'shop-a',
        currentShopId: 'shop-a',
        bootAuthEpoch: 0,
        currentAuthEpoch: 0,
      }),
    ).toBe(false);

    // Reject if user logged out or switched accounts before fetchShopById settled
    expect(
      shouldApplyStartupRevalidation({
        active: true,
        bootRevision: 1,
        currentRevision: 1,
        expectedShopId: 'shop-a',
        currentShopId: 'shop-a',
        bootAuthEpoch: 0,
        currentAuthEpoch: 1,
      }),
    ).toBe(false);

    // Reject if cart was cleared or switched to another shop
    expect(
      shouldApplyStartupRevalidation({
        active: true,
        bootRevision: 1,
        currentRevision: 1,
        expectedShopId: 'shop-a',
        currentShopId: null,
        bootAuthEpoch: 0,
        currentAuthEpoch: 0,
      }),
    ).toBe(false);
  });
});

describe('Non-sensitive app data persistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses expo-file-system on native without touching SecureStore', async () => {
    mockPlatformOs = 'android';
    mockFileSystem.getInfoAsync.mockResolvedValue({ exists: true });
    mockFileSystem.readAsStringAsync.mockResolvedValue('{"version":1}');

    await setAppDataItem('quickpick_mobile_cart_v1', '{"version":1}');
    const raw = await getAppDataItem('quickpick_mobile_cart_v1');
    await removeAppDataItem('quickpick_mobile_cart_v1');

    expect(mockFileSystem.writeAsStringAsync).toHaveBeenCalledWith(
      'file:///app-docs/qp_app_quickpick_mobile_cart_v1.json',
      '{"version":1}',
    );
    expect(raw).toBe('{"version":1}');
    expect(mockFileSystem.deleteAsync).toHaveBeenCalledWith(
      'file:///app-docs/qp_app_quickpick_mobile_cart_v1.json',
      { idempotent: true },
    );
    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it('serializes rapid writes and deletes in FIFO order so clear/checkout never loses to slow write', async () => {
    mockPlatformOs = 'android';
    const order: string[] = [];
    let releaseSlowWrite!: () => void;

    mockFileSystem.writeAsStringAsync.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          order.push('write:start');
          releaseSlowWrite = () => {
            order.push('write:end');
            resolve();
          };
        }),
    );
    mockFileSystem.deleteAsync.mockImplementationOnce(async () => {
      order.push('delete:start');
    });

    const pWrite = setAppDataItem('quickpick_mobile_cart_v1', '{"version":1}');
    const pDelete = removeAppDataItem('quickpick_mobile_cart_v1');

    // Delete must wait in queue until slow write finishes
    await Promise.resolve();
    expect(mockFileSystem.deleteAsync).not.toHaveBeenCalled();

    releaseSlowWrite();
    await Promise.all([pWrite, pDelete]);

    expect(order).toEqual(['write:start', 'write:end', 'delete:start']);
  });

  it('skips superseded queued writes after checkout or logout bumps revision', async () => {
    mockPlatformOs = 'android';
    let currentRevision = 1;
    let releaseBlockingOp!: () => void;

    mockFileSystem.deleteAsync
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            releaseBlockingOp = resolve;
          }),
      )
      .mockResolvedValueOnce(undefined);

    // Hold queue briefly, queue stale write under rev=1, then bump rev=2 on checkout clear
    const pBarrier = removeAppDataItem('quickpick_mobile_cart_v1');
    await Promise.resolve();
    const pStaleWrite = setAppDataItem(
      'quickpick_mobile_cart_v1',
      '{"stale":true}',
      () => currentRevision === 1,
    );
    currentRevision = 2;
    const pCheckoutDelete = removeAppDataItem('quickpick_mobile_cart_v1');

    releaseBlockingOp();
    await Promise.all([pBarrier, pStaleWrite, pCheckoutDelete]);

    expect(mockFileSystem.writeAsStringAsync).not.toHaveBeenCalled();
    expect(mockFileSystem.deleteAsync).toHaveBeenCalledTimes(2);
  });
});

describe('Secure auth token storage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses Expo SecureStore on native iOS/Android platforms', async () => {
    mockPlatformOs = 'ios';
    mockSecureStore.getItemAsync.mockResolvedValue('jwt-token-native');

    await setSecureItem('qp_token', 'jwt-token-native');
    const token = await getSecureItem('qp_token');
    await removeSecureItem('qp_token');

    expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith('qp_token', 'jwt-token-native');
    expect(token).toBe('jwt-token-native');
    expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('qp_token');
  });

  it('falls back to localStorage on Expo Web', async () => {
    mockPlatformOs = 'web';
    const store = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };

    await setSecureItem('qp_token', 'jwt-token-web');
    expect(await getSecureItem('qp_token')).toBe('jwt-token-web');
    await removeSecureItem('qp_token');
    expect(await getSecureItem('qp_token')).toBeNull();
    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();

    delete (globalThis as Record<string, unknown>).localStorage;
  });
});

describe('Mobile API client', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('calls /ai/smart-search with query and city filters without any Gemini API keys', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        originalQuery: 'I want 2 sourdough loaves',
        source: 'gemini',
        aiAvailable: true,
        modelUsed: 'gemini-3.5-flash-lite',
        fallbackReason: null,
        intent: {
          productKeywords: ['sourdough', 'loaf'],
          category: 'Bakery',
          quantity: 2,
          unit: 'loaf',
          cityName: null,
          pickupPreference: null,
          confidence: 0.94,
          needsClarification: false,
          clarificationQuestion: null,
        },
        matchedProducts: [],
        matchedShops: [],
      }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const res = await smartSearchCatalog({
      query: 'I want 2 sourdough loaves',
      cityId: 'city-vzg',
    });

    expect(res.source).toBe('gemini');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/ai\/smart-search$/);
    expect(init.method).toBe('POST');
    expect(JSON.stringify(init.headers)).not.toContain('GEMINI');
  });

  it('sends Bearer JWT on order creation and normalizes API errors', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'ord-1',
          orderNumber: 'QP-20261209-9999',
          pickupCode: '482910',
          status: 'PENDING',
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          message: ['Insufficient stock for Country Sourdough Loaf'],
        }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    const order = await createCustomerOrder('jwt-123', {
      shopId: 'shop-a',
      items: [{ productId: 'prod-1', quantity: 2 }],
      pickupWindowLabel: 'In 20 mins',
    });
    expect(order.pickupCode).toBe('482910');
    const [, firstInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect((firstInit.headers as Record<string, string>).Authorization).toBe(
      'Bearer jwt-123',
    );

    await expect(
      createCustomerOrder('jwt-123', {
        shopId: 'shop-a',
        items: [{ productId: 'prod-1', quantity: 99 }],
      }),
    ).rejects.toEqual(
      new MobileApiError('Insufficient stock for Country Sourdough Loaf', 400),
    );
  });

  it('derives LAN host IP from Expo Go exp:// linking URIs and normalizes offline/timeout failures', async () => {
    expect(
      resolveApiBaseUrl('http://localhost:4000/api', 'exp://192.168.1.4:8081/--/', 'android'),
    ).toBe('http://192.168.1.4:4000/api');

    const abortErr = new Error('The operation was aborted.');
    abortErr.name = 'AbortError';
    global.fetch = jest.fn().mockRejectedValueOnce(abortErr) as unknown as typeof fetch;

    await expect(fetchCities()).rejects.toMatchObject({ statusCode: 408 });

    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Network request failed')) as unknown as typeof fetch;

    await expect(fetchCities()).rejects.toMatchObject({ statusCode: 0 });
  });

  it('forwards radiusKm in smartSearchCatalog and invokes PATCH /orders/:id/cancel with JWT', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          source: 'fallback',
          aiAvailable: false,
          intent: { radiusKm: 5, requestedItems: ['bread', 'eggs'] },
          shops: [],
          products: [],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'ord-99', status: 'CANCELLED' }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    const searchRes = await smartSearchCatalog({
      query: 'bread and eggs within 5 km',
      cityId: 'bengaluru',
      radiusKm: 5,
    });
    expect(searchRes.intent.radiusKm).toBe(5);
    const [, searchInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(searchInit.body as string)).toMatchObject({
      query: 'bread and eggs within 5 km',
      radiusKm: 5,
    });

    const cancelled = await cancelCustomerOrder('cust-jwt', 'ord-99');
    expect(cancelled.status).toBe('CANCELLED');
    const [cancelUrl, cancelInit] = mockFetch.mock.calls[1] as [string, RequestInit];
    expect(cancelUrl).toMatch(/\/orders\/ord-99\/cancel$/);
    expect(cancelInit.method).toBe('PATCH');
    expect((cancelInit.headers as Record<string, string>).Authorization).toBe('Bearer cust-jwt');
  });

  it('persists custom free-text items, scheduling mode, and payment method safely and parses shopping lists', () => {
    const parsedList = parseShoppingListInput('4 Mirchi Bajjis\n3 White Notebooks, 200 Pages');
    expect(parsedList).toHaveLength(2);
    expect(parsedList[0].orderQuantity).toBe(4);
    expect(parsedList[1].attributes).toBe('200 Pages');

    const payload = JSON.stringify({
      version: 1,
      ownerUserId: 'user-a',
      shopId: 'shop-a',
      scheduleMode: ScheduleMode.PICKUP_AT,
      paymentMethod: PaymentMethod.UPI_DEMO,
      items: [],
      customItems: [
        {
          id: 'c1',
          shop: demoShopA,
          customText: '1 Open Notebook Packet',
          quantity: 1,
          requestedQuantityText: '1 packet',
        },
      ],
    });

    const restored = parsePersistedMobileCart(payload, 'user-a');
    expect(restored.customItems).toHaveLength(1);
    expect(restored.customItems[0].customText).toBe('1 Open Notebook Packet');
    expect(restored.scheduleMode).toBe(ScheduleMode.PICKUP_AT);
    expect(restored.paymentMethod).toBe(PaymentMethod.UPI_DEMO);
    expect(parsePersistedMobileCart(payload, 'user-b').customItems).toEqual([]);
  });

  it('enforces HTTPS API URLs in release builds and sanitizes customer redirect paths', () => {
    expect(() => resolveApiBaseUrl(undefined, null, 'android', false)).toThrow(
      /EXPO_PUBLIC_API_URL/,
    );
    expect(() =>
      resolveApiBaseUrl('http://api.example.com/api', null, 'android', false),
    ).toThrow(/HTTPS/i);
    expect(
      resolveApiBaseUrl('https://api.example.com/api/', null, 'android', false),
    ).toBe('https://api.example.com/api');

    expect(sanitizeCustomerRedirect('/checkout')).toBe('/checkout');
    expect(sanitizeCustomerRedirect('/order/ord-1?from=checkout')).toBe(
      '/order/ord-1?from=checkout',
    );
    expect(sanitizeCustomerRedirect('https://evil.example')).toBeNull();
    expect(sanitizeCustomerRedirect('//evil.example')).toBeNull();
    expect(sanitizeCustomerRedirect('/(merchant)')).toBeNull();
  });
});
