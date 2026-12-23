import { OrderStatus, UserRole } from '@quickpick/shared-types';
import { canTransitionOrderStatus } from '@quickpick/validation';

const mockSecureStore = {
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
};

let mockPlatformOs: 'ios' | 'android' | 'web' = 'ios';

jest.mock('expo-secure-store', () => mockSecureStore);
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { hostUri: '192.168.1.88:8082' } },
}));
jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockPlatformOs;
    },
  },
}));

import { resolveApiBaseUrl } from '../config/env';
import { validateMerchantSignupInput, validateProductEditorInput } from '../lib/format';
import {
  getPreferenceItem,
  getSecureItem,
  removeSecureItem,
  setPreferenceItem,
  setSecureItem,
} from '../lib/storage';
import {
  MerchantApiError,
  createMerchantProduct,
  createMerchantShop,
  fetchCities,
  fetchMerchantShops,
  loginMerchant,
  registerMerchant,
  toggleMerchantShopOpen,
  updateMerchantOrderStatus,
  updateMerchantShopProfile,
  verifyMerchantPickupCode,
} from '../lib/api';

describe('Merchant environment & API URL resolution', () => {
  it('derives LAN host IP for physical devices from Expo hostUri', () => {
    expect(
      resolveApiBaseUrl('http://localhost:4000/api', '192.168.1.55:8082', 'ios'),
    ).toBe('http://192.168.1.55:4000/api');
  });

  it('uses 10.0.2.2 loop address on Android emulator when hostUri is localhost', () => {
    expect(resolveApiBaseUrl('http://localhost:4000/api', 'localhost:8082', 'android')).toBe(
      'http://10.0.2.2:4000/api',
    );
  });

  it('preserves explicit production URL and web localhost URLs', () => {
    expect(
      resolveApiBaseUrl('https://api.quickpick.example/api', '192.168.1.55:8082', 'android'),
    ).toBe('https://api.quickpick.example/api');
    expect(
      resolveApiBaseUrl('http://localhost:4000/api', '192.168.1.55:8082', 'web'),
    ).toBe('http://localhost:4000/api');
  });
});

describe('Secure JWT storage adapter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses Expo SecureStore on native platforms', async () => {
    mockPlatformOs = 'android';
    mockSecureStore.getItemAsync.mockResolvedValue('merchant-jwt-token');

    await setSecureItem('qp_m_token', 'merchant-jwt-token');
    const val = await getSecureItem('qp_m_token');
    await removeSecureItem('qp_m_token');

    expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith('qp_m_token', 'merchant-jwt-token');
    expect(val).toBe('merchant-jwt-token');
    expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('qp_m_token');
  });

  it('falls back to localStorage on Expo Web', async () => {
    mockPlatformOs = 'web';
    const store = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };

    await setSecureItem('qp_m_token', 'web-jwt');
    expect(await getSecureItem('qp_m_token')).toBe('web-jwt');
    await removeSecureItem('qp_m_token');
    expect(await getSecureItem('qp_m_token')).toBeNull();
    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();

    delete (globalThis as Record<string, unknown>).localStorage;
  });
});

describe('Product editor validation & formatting', () => {
  it('validates fields and converts rupees accurately into integer paise', () => {
    const res = validateProductEditorInput({
      name: '  Cardamom Brioche Bun  ',
      category: 'Pastries',
      description: 'Soft cardamom glaze',
      priceRupees: '185.5',
      stockCount: '14',
      unitLabel: '1 piece',
      badge: 'Fresh batch',
      imageUrl: 'https://cdn.example.com/brioche.jpg',
      isAvailable: true,
    });

    expect(res.valid).toBe(true);
    if (!res.valid) return;
    expect(res.payload).toEqual({
      name: 'Cardamom Brioche Bun',
      category: 'Pastries',
      description: 'Soft cardamom glaze',
      priceMinor: 18550,
      stockCount: 14,
      unitLabel: '1 piece',
      badge: 'Fresh batch',
      imageUrl: 'https://cdn.example.com/brioche.jpg',
      isAvailable: true,
    });
  });

  it('rejects invalid name, price below ₹1, negative/decimal stock, or non-http image', () => {
    expect(
      validateProductEditorInput({
        name: 'A',
        category: 'Bakery',
        description: '',
        priceRupees: '150',
        stockCount: '5',
        unitLabel: '1',
        badge: '',
        imageUrl: '',
        isAvailable: true,
      }).valid,
    ).toBe(false);

    expect(
      validateProductEditorInput({
        name: 'Brioche',
        category: 'Bakery',
        description: '',
        priceRupees: '0.5',
        stockCount: '5',
        unitLabel: '1',
        badge: '',
        imageUrl: '',
        isAvailable: true,
      }).valid,
    ).toBe(false);

    expect(
      validateProductEditorInput({
        name: 'Brioche',
        category: 'Bakery',
        description: '',
        priceRupees: '150',
        stockCount: '2.5',
        unitLabel: '1',
        badge: '',
        imageUrl: '',
        isAvailable: true,
      }).valid,
    ).toBe(false);

    expect(
      validateProductEditorInput({
        name: 'Brioche',
        category: 'Bakery',
        description: '',
        priceRupees: '150',
        stockCount: '2',
        unitLabel: '1',
        badge: '',
        imageUrl: 'ftp://invalid.example/img.jpg',
        isAvailable: true,
      }).valid,
    ).toBe(false);
  });
});

describe('Merchant API client & role/lifecycle protections', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('rejects customer and admin accounts at merchant login with 403', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          accessToken: 'cust-token',
          user: { id: 'u1', email: 'c@quickpick.local', fullName: 'Customer', role: UserRole.CUSTOMER, createdAt: '' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          accessToken: 'merchant-token',
          user: { id: 'm1', email: 'baker@quickpick.local', fullName: 'Meera', role: UserRole.MERCHANT, createdAt: '' },
        }),
      }) as unknown as typeof fetch;

    await expect(loginMerchant('c@quickpick.local', 'QuickPick@2026')).rejects.toEqual(
      new MerchantApiError(
        'Access denied: signed-in account has role CUSTOMER. Please sign in with a Merchant account.',
        403,
      ),
    );

    const auth = await loginMerchant('baker@quickpick.local', 'QuickPick@2026');
    expect(auth.user.role).toBe(UserRole.MERCHANT);
  });

  it('calls merchant order transition, verify-pickup, product create, and shop open endpoints with Bearer JWT', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'ord-1', status: OrderStatus.CONFIRMED }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ message: 'Order has already been picked up.' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'prod-new', name: 'Rye Loaf' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'shop-1', isOpen: false }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const updated = await updateMerchantOrderStatus('m-jwt', 'ord-1', OrderStatus.CONFIRMED);
    expect(updated.status).toBe(OrderStatus.CONFIRMED);

    await expect(verifyMerchantPickupCode('m-jwt', '123456', 'shop-1')).rejects.toEqual(
      new MerchantApiError('Order has already been picked up.', 400),
    );

    const created = await createMerchantProduct('m-jwt', 'shop-1', {
      name: 'Rye Loaf',
      category: 'Loaves',
      priceMinor: 25000,
      stockCount: 5,
      isAvailable: true,
    });
    expect(created.id).toBe('prod-new');

    const shop = await toggleMerchantShopOpen('m-jwt', 'shop-1', false);
    expect(shop.isOpen).toBe(false);

    for (const call of mockFetch.mock.calls) {
      const [, init] = call as [string, RequestInit];
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer m-jwt');
    }
  });

  it('follows shared @quickpick/validation order lifecycle transitions', () => {
    expect(canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.CONFIRMED)).toBe(true);
    expect(canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.REJECTED)).toBe(true);
    expect(canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.PICKED_UP)).toBe(false);
    expect(canTransitionOrderStatus(OrderStatus.READY_FOR_PICKUP, OrderStatus.PICKED_UP)).toBe(true);
    expect(canTransitionOrderStatus(OrderStatus.PICKED_UP, OrderStatus.PREPARING)).toBe(false);
  });

  it('extracts LAN IP from Expo Go linkingUri and normalizes offline/timeout network failures', async () => {
    expect(
      resolveApiBaseUrl('http://localhost:4000/api', 'exp://192.168.1.4:8082/--/', 'android'),
    ).toBe('http://192.168.1.4:4000/api');

    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    global.fetch = jest.fn().mockRejectedValueOnce(abortErr) as unknown as typeof fetch;
    await expect(fetchMerchantShops('m-jwt')).rejects.toMatchObject({ statusCode: 408 });

    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Network request failed')) as unknown as typeof fetch;
    await expect(fetchMerchantShops('m-jwt')).rejects.toMatchObject({ statusCode: 0 });
  });

  it('calls cities, shop onboarding creation, and shop profile update endpoints cleanly', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ id: 'bengaluru', name: 'Bengaluru' }],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'shop-new', name: 'New Pantry', status: 'PENDING_APPROVAL' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'shop-new', tagline: 'Updated tagline' }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    const cities = await fetchCities();
    expect(cities).toHaveLength(1);

    const created = await createMerchantShop('m-jwt', {
      cityId: 'bengaluru',
      name: 'New Pantry',
      neighborhood: 'Indiranagar',
      category: 'Grocery',
      address: '10 100ft Rd',
      latitude: 12.9716,
      longitude: 77.5946,
    });
    expect(created.id).toBe('shop-new');

    const updated = await updateMerchantShopProfile('m-jwt', 'shop-new', {
      tagline: 'Updated tagline',
    });
    expect(updated.tagline).toBe('Updated tagline');
    const [patchUrl, patchInit] = mockFetch.mock.calls[2] as [string, RequestInit];
    expect(patchUrl).toMatch(/\/shops\/shop-new$/);
    expect(patchInit.method).toBe('PATCH');
    expect((patchInit.headers as Record<string, string>).Authorization).toBe('Bearer m-jwt');
  });

  it('enforces HTTPS API URLs in release builds and stores theme outside SecureStore', async () => {
    expect(() => resolveApiBaseUrl(undefined, null, 'android', false)).toThrow(
      /EXPO_PUBLIC_API_URL/,
    );
    expect(() =>
      resolveApiBaseUrl('http://merchant-api.example/api', null, 'android', false),
    ).toThrow(/HTTPS/i);
    expect(
      resolveApiBaseUrl('https://merchant-api.example/api/', null, 'android', false),
    ).toBe('https://merchant-api.example/api');

    mockPlatformOs = 'android';
    jest.clearAllMocks();
    await setPreferenceItem('quickpick_merchant_mobile_theme', 'dark');
    expect(await getPreferenceItem('quickpick_merchant_mobile_theme')).toBe('dark');
    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(mockSecureStore.getItemAsync).not.toHaveBeenCalled();

    const longUrl = `https://cdn.example.com/${'a'.repeat(500)}`;
    const invalid = validateProductEditorInput({
      name: 'Tea',
      category: 'Grocery',
      priceRupees: '50',
      stockCount: '5',
      description: '',
      unitLabel: '',
      badge: '',
      imageUrl: longUrl,
      isAvailable: true,
    });
    expect(invalid.valid).toBe(false);
  });

  it('validates merchant signup owner & shop details and submits POST /auth/register/merchant safely', async () => {
    const mismatch = validateMerchantSignupInput({
      fullName: 'Lakshmi Narayana',
      phone: '9440112201',
      email: 'owner@shop.in',
      password: 'Password123',
      confirmPassword: 'Different123',
      shopName: 'Sri Kanaka Tiffins',
      shopCategory: 'Food & Tiffins',
      cityId: 'vizianagaram',
      shopAddress: '12-4-18 MG Road, Vizianagaram',
    });
    expect(mismatch.valid).toBe(false);

    const badPhone = validateMerchantSignupInput({
      fullName: 'Lakshmi Narayana',
      phone: '12345',
      email: 'owner@shop.in',
      password: 'Password123',
      confirmPassword: 'Password123',
      shopName: 'Sri Kanaka Tiffins',
      shopCategory: 'Food & Tiffins',
      cityId: 'vizianagaram',
      shopAddress: '12-4-18 MG Road, Vizianagaram',
    });
    expect(badPhone.valid).toBe(false);

    const ok = validateMerchantSignupInput({
      fullName: '  Lakshmi Narayana ',
      phone: '9440112201',
      email: 'Owner@Shop.IN ',
      password: 'Password123',
      confirmPassword: 'Password123',
      shopName: ' Sri Kanaka Tiffins ',
      shopCategory: 'Food & Tiffins',
      cityId: 'vizianagaram',
      shopAddress: ' 12-4-18 MG Road, Vizianagaram ',
      neighborhood: ' Clock Tower ',
    });
    expect(ok.valid).toBe(true);
    if (!ok.valid) return;
    expect(ok.payload.phone).toBe('+919440112201');
    expect(ok.payload.email).toBe('owner@shop.in');

    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          accessToken: 'pending-merchant-jwt',
          user: {
            id: 'merch-new',
            email: 'owner@shop.in',
            fullName: 'Lakshmi Narayana',
            role: UserRole.MERCHANT,
            createdAt: '',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({ message: 'An account with this email already exists.' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          accessToken: 'bad-role-jwt',
          user: {
            id: 'cust-new',
            email: 'c@shop.in',
            fullName: 'Bad Role',
            role: UserRole.CUSTOMER,
            createdAt: '',
          },
        }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    const auth = await registerMerchant(ok.payload);
    expect(auth.user.role).toBe(UserRole.MERCHANT);
    const [regUrl, regInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(regUrl).toMatch(/\/auth\/register\/merchant$/);
    expect(regInit.method).toBe('POST');

    await expect(registerMerchant(ok.payload)).rejects.toEqual(
      new MerchantApiError('An account with this email already exists.', 409),
    );
    await expect(registerMerchant(ok.payload)).rejects.toMatchObject({ statusCode: 403 });
  });
});
