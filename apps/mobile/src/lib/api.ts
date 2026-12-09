import {
  AuthResponse,
  CitySummary,
  OrderSummary,
  ShopSummary,
  SmartSearchResponse,
  UserSummary,
} from '@quickpick/shared-types';
import { mobileEnv } from '../config/env';

export class MobileApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'MobileApiError';
  }
}

interface RequestOptions extends RequestInit {
  token?: string | null;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { token, headers, ...rest } = options;
  const response = await fetch(`${mobileEnv.apiUrl}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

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
    throw new MobileApiError(message, response.status);
  }

  return (await response.json()) as T;
}

export function loginUser(email: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function registerCustomer(
  fullName: string,
  email: string,
  password: string,
): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register/customer', {
    method: 'POST',
    body: JSON.stringify({ fullName, email, password }),
  });
}

export function fetchMe(token: string): Promise<UserSummary> {
  return request<UserSummary>('/auth/me', { token });
}

export function fetchCities(): Promise<CitySummary[]> {
  return request<CitySummary[]>('/cities');
}

export function fetchShops(params: {
  cityId?: string;
  category?: string;
  search?: string;
  isOpen?: boolean;
  lat?: number;
  lng?: number;
  sort?: 'distance' | 'rating' | 'prep';
} = {}): Promise<ShopSummary[]> {
  const qs = new URLSearchParams();
  if (params.cityId) qs.set('cityId', params.cityId);
  if (params.category && params.category !== 'All') qs.set('category', params.category);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.isOpen !== undefined) qs.set('isOpen', String(params.isOpen));
  if (params.lat !== undefined) qs.set('lat', String(params.lat));
  if (params.lng !== undefined) qs.set('lng', String(params.lng));
  if (params.sort) qs.set('sort', params.sort);
  const query = qs.toString();
  return request<ShopSummary[]>(`/shops${query ? `?${query}` : ''}`);
}

export function fetchShopById(
  shopId: string,
  coords?: { lat?: number; lng?: number },
): Promise<ShopSummary> {
  const qs = new URLSearchParams();
  if (coords?.lat !== undefined) qs.set('lat', String(coords.lat));
  if (coords?.lng !== undefined) qs.set('lng', String(coords.lng));
  const query = qs.toString();
  return request<ShopSummary>(
    `/shops/${encodeURIComponent(shopId)}${query ? `?${query}` : ''}`,
  );
}

export function smartSearchCatalog(payload: {
  query: string;
  cityId?: string;
  category?: string;
  openOnly?: boolean;
  lat?: number;
  lng?: number;
}): Promise<SmartSearchResponse> {
  return request<SmartSearchResponse>('/ai/smart-search', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createCustomerOrder(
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

export function fetchMyOrders(token: string): Promise<OrderSummary[]> {
  return request<OrderSummary[]>('/orders/my', { token });
}

export function fetchOrderById(token: string, orderId: string): Promise<OrderSummary> {
  return request<OrderSummary>(`/orders/${encodeURIComponent(orderId)}`, { token });
}
