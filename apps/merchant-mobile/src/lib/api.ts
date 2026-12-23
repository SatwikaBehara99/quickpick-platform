import {
  AuthResponse,
  CitySummary,
  MerchantDashboardSummary,
  OrderStatus,
  OrderSummary,
  ProductSummary,
  ShopSummary,
  UserRole,
  UserSummary,
} from '@quickpick/shared-types';
import { merchantEnv } from '../config/env';
import { ValidatedProductPayload } from './format';

export class MerchantApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'MerchantApiError';
  }
}

interface RequestOptions extends RequestInit {
  token?: string | null;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { token, headers, timeoutMs = 12000, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${merchantEnv.apiUrl}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new MerchantApiError(
        `Request timed out reaching Quick Pick server (${merchantEnv.apiUrl}). Check your connection and retry.`,
        408,
      );
    }
    throw new MerchantApiError(
      `Unable to reach Quick Pick server (${merchantEnv.apiUrl}). Confirm Wi-Fi/LAN connectivity and retry.`,
      0,
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(errBody.message)) {
        message = errBody.message.join(', ');
      } else if (typeof errBody.message === 'string') {
        message = errBody.message;
      }
    } catch {
      // ignore non-JSON body
    }
    throw new MerchantApiError(message, response.status);
  }

  return (await response.json()) as T;
}

/**
 * Authenticates a merchant account and rejects non-MERCHANT roles immediately.
 */
export async function loginMerchant(email: string, password: string): Promise<AuthResponse> {
  const auth = await request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password }),
  });

  if (auth.user.role !== UserRole.MERCHANT) {
    throw new MerchantApiError(
      `Access denied: signed-in account has role ${auth.user.role}. Please sign in with a Merchant account.`,
      403,
    );
  }

  return auth;
}

export interface RegisterMerchantPayload {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  shopName: string;
  shopCategory: string;
  cityId: string;
  shopAddress: string;
  neighborhood?: string;
}

/**
 * Registers a new Merchant owner and initial PENDING_APPROVAL storefront via backend API.
 */
export async function registerMerchant(
  payload: RegisterMerchantPayload,
): Promise<AuthResponse> {
  const auth = await request<AuthResponse>('/auth/register/merchant', {
    method: 'POST',
    body: JSON.stringify({
      fullName: payload.fullName.trim(),
      phone: payload.phone.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      shopName: payload.shopName.trim(),
      shopCategory: payload.shopCategory.trim(),
      cityId: payload.cityId.trim(),
      shopAddress: payload.shopAddress.trim(),
      ...(payload.neighborhood?.trim() ? { neighborhood: payload.neighborhood.trim() } : {}),
    }),
  });

  if (auth.user.role !== UserRole.MERCHANT) {
    throw new MerchantApiError(
      'Registration failed: unexpected account role returned by server.',
      403,
    );
  }

  return auth;
}

export function fetchMe(token: string): Promise<UserSummary> {
  return request<UserSummary>('/auth/me', { token });
}

export function fetchMerchantShops(token: string): Promise<ShopSummary[]> {
  return request<ShopSummary[]>('/shops/merchant/my', { token });
}

export function toggleMerchantShopOpen(
  token: string,
  shopId: string,
  isOpen: boolean,
): Promise<ShopSummary> {
  return request<ShopSummary>(`/shops/${encodeURIComponent(shopId)}/open`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ isOpen }),
  });
}

export function fetchMerchantSummary(
  token: string,
  shopId?: string,
): Promise<MerchantDashboardSummary> {
  const qs = new URLSearchParams();
  if (shopId) qs.set('shopId', shopId);
  const query = qs.toString();
  return request<MerchantDashboardSummary>(
    `/orders/merchant/summary${query ? `?${query}` : ''}`,
    { token },
  );
}

export function fetchMerchantOrders(
  token: string,
  params: { shopId?: string; status?: OrderStatus } = {},
): Promise<OrderSummary[]> {
  const qs = new URLSearchParams();
  if (params.shopId) qs.set('shopId', params.shopId);
  if (params.status) qs.set('status', params.status);
  const query = qs.toString();
  return request<OrderSummary[]>(
    `/orders/merchant${query ? `?${query}` : ''}`,
    { token },
  );
}

export function fetchMerchantOrderById(
  token: string,
  orderId: string,
): Promise<OrderSummary> {
  return request<OrderSummary>(`/orders/${encodeURIComponent(orderId)}`, { token });
}

export function updateMerchantOrderStatus(
  token: string,
  orderId: string,
  status: OrderStatus,
  rejectionReason?: string,
): Promise<OrderSummary> {
  return request<OrderSummary>(`/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({
      status,
      ...(rejectionReason ? { rejectionReason } : {}),
    }),
  });
}

export function updateMyProfile(
  token: string,
  payload: {
    fullName?: string;
    phone?: string;
    addressLine?: string;
    city?: string;
    state?: string;
    pincode?: string;
    profileNote?: string;
  },
): Promise<UserSummary> {
  return request<UserSummary>('/auth/me', {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function verifyMerchantPickupCode(
  token: string,
  pickupCode: string,
  shopId?: string,
): Promise<OrderSummary> {
  return request<OrderSummary>('/orders/merchant/verify-pickup', {
    method: 'POST',
    token,
    body: JSON.stringify({
      pickupCode: pickupCode.trim(),
      ...(shopId ? { shopId } : {}),
    }),
  });
}

export function createMerchantProduct(
  token: string,
  shopId: string,
  payload: ValidatedProductPayload,
): Promise<ProductSummary> {
  return request<ProductSummary>(`/shops/${encodeURIComponent(shopId)}/products`, {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export interface CreateMerchantShopPayload {
  cityId: string;
  name: string;
  neighborhood: string;
  category: string;
  tagline?: string;
  description?: string;
  address: string;
  latitude: number;
  longitude: number;
  prepMinutesMin?: number;
  prepMinutesMax?: number;
  openHours?: string;
  pickupInstructions?: string;
}

export interface UpdateMerchantShopProfilePayload {
  name?: string;
  address?: string;
  tagline?: string;
  description?: string;
  openHours?: string;
  pickupInstructions?: string;
  prepMinutesMin?: number;
  prepMinutesMax?: number;
}

export function fetchCities(): Promise<CitySummary[]> {
  return request<CitySummary[]>('/cities');
}

export function createMerchantShop(
  token: string,
  payload: CreateMerchantShopPayload,
): Promise<ShopSummary> {
  return request<ShopSummary>('/shops', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function updateMerchantShopProfile(
  token: string,
  shopId: string,
  payload: UpdateMerchantShopProfilePayload,
): Promise<ShopSummary> {
  return request<ShopSummary>(`/shops/${encodeURIComponent(shopId)}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function updateMerchantProduct(
  token: string,
  productId: string,
  payload: Partial<ValidatedProductPayload>,
): Promise<ProductSummary> {
  return request<ProductSummary>(`/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}
