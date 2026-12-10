import {
  ProductModerationStatus,
  ProductSummary,
  ShopStatus,
  ShopSummary,
} from '@quickpick/shared-types';

const mockSecureStore = {
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
};

let mockPlatformOs: 'ios' | 'android' | 'web' = 'ios';

jest.mock('expo-secure-store', () => mockSecureStore);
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
import {
  applyAddToCart,
  applyUpdateCartQuantity,
  computeCartTotals,
} from '../lib/cart-helpers';
import { getSecureItem, removeSecureItem, setSecureItem } from '../lib/storage';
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
});
