import {
  AuthResponse,
  CitySummary,
  OrderSummary,
  ProductSummary,
  ShopSummary,
  UserSummary,
} from '@quickpick/shared-types';
import { webEnv } from './env';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, headers, ...rest } = options;
  const response = await fetch(`${webEnv.apiUrl}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(data.message)) {
        message = data.message.join(', ');
      } else if (typeof data.message === 'string') {
        message = data.message;
      }
    } catch {
      // ignore non-json body
    }
    throw new ApiError(response.status, message);
  }

  return (await response.json()) as T;
}

export function fetchCities(signal?: AbortSignal): Promise<CitySummary[]> {
  return request<CitySummary[]>('/cities', { signal });
}

export interface ListShopsParams {
  cityId?: string;
  category?: string;
  search?: string;
  isOpen?: boolean;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  sort?: 'distance' | 'rating' | 'prep';
}

export function fetchShops(
  params: ListShopsParams = {},
  signal?: AbortSignal,
): Promise<ShopSummary[]> {
  const qs = new URLSearchParams();
  if (params.cityId) qs.set('cityId', params.cityId);
  if (params.category && params.category !== 'All') qs.set('category', params.category);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (typeof params.isOpen === 'boolean') qs.set('isOpen', String(params.isOpen));
  if (params.lat !== undefined) qs.set('lat', String(params.lat));
  if (params.lng !== undefined) qs.set('lng', String(params.lng));
  if (params.radiusKm !== undefined) qs.set('radiusKm', String(params.radiusKm));
  if (params.sort) qs.set('sort', params.sort);

  const query = qs.toString();
  return request<ShopSummary[]>(`/shops${query ? `?${query}` : ''}`, { signal });
}

export function fetchShopById(
  shopId: string,
  lat?: number,
  lng?: number,
  signal?: AbortSignal,
): Promise<ShopSummary> {
  const qs = new URLSearchParams();
  if (lat !== undefined) qs.set('lat', String(lat));
  if (lng !== undefined) qs.set('lng', String(lng));
  const query = qs.toString();
  return request<ShopSummary>(
    `/shops/${encodeURIComponent(shopId)}${query ? `?${query}` : ''}`,
    { signal },
  );
}

export function fetchShopProducts(
  shopId: string,
  params: { category?: string; search?: string; inStockOnly?: boolean } = {},
  signal?: AbortSignal,
): Promise<ProductSummary[]> {
  const qs = new URLSearchParams();
  if (params.category && params.category !== 'All') qs.set('category', params.category);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.inStockOnly) qs.set('inStockOnly', 'true');
  const query = qs.toString();
  return request<ProductSummary[]>(
    `/shops/${encodeURIComponent(shopId)}/products${query ? `?${query}` : ''}`,
    { signal },
  );
}

export function registerCustomer(payload: {
  email: string;
  password: string;
  fullName: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register/customer', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchMe(token: string): Promise<UserSummary> {
  return request<UserSummary>('/auth/me', { token });
}

export function createOrder(
  token: string,
  payload: {
    shopId: string;
    items: Array<{ productId: string; quantity: number }>;
    pickupWindowLabel?: string;
    pickupOffsetMinutes?: number;
    notes?: string;
  },
): Promise<OrderSummary> {
  return request<OrderSummary>('/orders', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchOrderById(
  token: string,
  orderId: string,
): Promise<OrderSummary> {
  return request<OrderSummary>(`/orders/${encodeURIComponent(orderId)}`, {
    token,
  });
}

export function fetchMyOrders(token: string): Promise<OrderSummary[]> {
  return request<OrderSummary[]>('/orders/my', { token });
}
