import {
  ActivityLogRecord,
  AdminAnalyticsData,
  AdminOrderRecord,
  AdminOverviewMetrics,
  AdminPaymentRecord,
  AdminProductRecord,
  AdminShopDetail,
  AdminShopRecord,
  AdminUserDetail,
  AdminUserRecord,
  AuthResponse,
  CatalogSuggestionItem,
  CitySummary,
  MerchantDashboardSummary,
  NotificationSummary,
  OrderStatus,
  OrderSummary,
  PaginatedResponse,
  PaymentMethod,
  PaymentStatus,
  ProductModerationStatus,
  ProductSummary,
  RequestOtpResponse,
  ScheduleMode,
  ShopStatus,
  ShopSummary,
  SmartSearchResponse,
  SupportTicketRecord,
  SupportTicketStatus,
  UserRole,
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

export function fetchProductSuggestions(
  params: {
    q: string;
    cityId?: string;
    shopId?: string;
    lat?: number;
    lng?: number;
    radiusKm?: number;
  },
  signal?: AbortSignal,
): Promise<CatalogSuggestionItem[]> {
  const qs = new URLSearchParams();
  qs.set('q', params.q);
  if (params.cityId && params.cityId !== 'all') qs.set('cityId', params.cityId);
  if (params.shopId) qs.set('shopId', params.shopId);
  if (params.lat !== undefined) qs.set('lat', String(params.lat));
  if (params.lng !== undefined) qs.set('lng', String(params.lng));
  if (params.radiusKm !== undefined) qs.set('radiusKm', String(params.radiusKm));
  return request<CatalogSuggestionItem[]>(`/products/suggestions?${qs.toString()}`, {
    signal,
  });
}

export function registerCustomer(payload: {
  email: string;
  phone?: string;
  password: string;
  fullName: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register/customer', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: {
  email?: string;
  identifier?: string;
  password: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function requestCustomerOtp(payload: {
  identifier: string;
  fullName?: string;
}): Promise<RequestOtpResponse> {
  return request<RequestOtpResponse>('/auth/otp/request', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyCustomerOtp(payload: {
  identifier: string;
  otp: string;
  fullName?: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchMe(token: string): Promise<UserSummary> {
  return request<UserSummary>('/auth/me', { token });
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

export function createOrder(
  token: string,
  payload: {
    shopId: string;
    items?: Array<{ productId: string; quantity: number; customText?: string }>;
    customItems?: Array<{
      customText: string;
      quantity?: number;
      requestedQuantityText?: string;
    }>;
    scheduleMode?: ScheduleMode;
    requestedTime?: string;
    pickupWindowLabel?: string;
    pickupOffsetMinutes?: number;
    paymentMethod?: PaymentMethod;
    notes?: string;
  },
): Promise<OrderSummary> {
  return request<OrderSummary>('/orders', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function simulateOrderDemoPayment(
  token: string,
  orderId: string,
  outcome: 'APPROVE' | 'FAIL',
): Promise<OrderSummary> {
  return request<OrderSummary>(`/orders/${encodeURIComponent(orderId)}/demo-payment`, {
    method: 'POST',
    token,
    body: JSON.stringify({ outcome }),
  });
}

export function fetchNotifications(token: string): Promise<{
  items: NotificationSummary[];
  unreadCount: number;
}> {
  return request<{ items: NotificationSummary[]; unreadCount: number }>('/notifications', {
    token,
  });
}

export function markNotificationRead(
  token: string,
  notificationId: string,
): Promise<NotificationSummary> {
  return request<NotificationSummary>(
    `/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'PATCH', token },
  );
}

export function markAllNotificationsRead(token: string): Promise<{ updatedCount: number }> {
  return request<{ updatedCount: number }>('/notifications/read-all', {
    method: 'PATCH',
    token,
  });
}

export function createSupportTicket(
  token: string,
  payload: { subject: string; message: string; orderId?: string },
): Promise<SupportTicketRecord> {
  return request<SupportTicketRecord>('/support/tickets', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchMySupportTickets(token: string): Promise<SupportTicketRecord[]> {
  return request<SupportTicketRecord[]>('/support/tickets/my', { token });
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

export function cancelCustomerOrder(
  token: string,
  orderId: string,
): Promise<OrderSummary> {
  return request<OrderSummary>(`/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'PATCH',
    token,
  });
}

export function registerMerchant(payload: {
  email: string;
  phone: string;
  password: string;
  fullName: string;
  shopName: string;
  shopCategory: string;
  shopAddress: string;
  cityId: string;
  neighborhood?: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register/merchant', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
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

export function createMerchantShop(
  token: string,
  payload: {
    cityId: string;
    name: string;
    neighborhood: string;
    category: string;
    tagline?: string;
    description?: string;
    address: string;
    latitude: number;
    longitude: number;
    isOpen?: boolean;
    prepMinutesMin?: number;
    prepMinutesMax?: number;
    openHours?: string;
    pickupInstructions?: string;
  },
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
  payload: {
    name?: string;
    category?: string;
    neighborhood?: string;
    tagline?: string;
    description?: string;
    address?: string;
    prepMinutesMin?: number;
    prepMinutesMax?: number;
    openHours?: string;
    pickupInstructions?: string;
  },
): Promise<ShopSummary> {
  return request<ShopSummary>(`/shops/${encodeURIComponent(shopId)}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchMerchantSummary(
  token: string,
  shopId?: string,
): Promise<MerchantDashboardSummary> {
  const qs = shopId ? `?shopId=${encodeURIComponent(shopId)}` : '';
  return request<MerchantDashboardSummary>(`/orders/merchant/summary${qs}`, {
    token,
  });
}

export function fetchMerchantOrders(
  token: string,
  params: { status?: OrderStatus; shopId?: string } = {},
): Promise<OrderSummary[]> {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.shopId) qs.set('shopId', params.shopId);
  const query = qs.toString();
  return request<OrderSummary[]>(
    `/orders/merchant${query ? `?${query}` : ''}`,
    { token },
  );
}

export function updateMerchantOrderStatus(
  token: string,
  orderId: string,
  payload: { status: OrderStatus; pickupCode?: string; rejectionReason?: string },
): Promise<OrderSummary> {
  return request<OrderSummary>(
    `/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(payload),
    },
  );
}

export function verifyMerchantPickupCode(
  token: string,
  payload: { pickupCode: string; shopId?: string },
): Promise<OrderSummary> {
  return request<OrderSummary>('/orders/merchant/verify-pickup', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function createMerchantProduct(
  token: string,
  shopId: string,
  payload: {
    name: string;
    category: string;
    description?: string;
    priceMinor: number;
    stockCount: number;
    isAvailable?: boolean;
    unitLabel?: string;
    badge?: string;
    imageUrl?: string;
  },
): Promise<ProductSummary> {
  return request<ProductSummary>(
    `/shops/${encodeURIComponent(shopId)}/products`,
    {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    },
  );
}

export function updateMerchantProduct(
  token: string,
  productId: string,
  payload: {
    name?: string;
    category?: string;
    description?: string;
    priceMinor?: number;
    stockCount?: number;
    isAvailable?: boolean;
    unitLabel?: string;
    badge?: string | null;
    imageUrl?: string | null;
  },
): Promise<ProductSummary> {
  return request<ProductSummary>(
    `/products/${encodeURIComponent(productId)}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(payload),
    },
  );
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      qs.set(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function fetchAdminOverview(token: string): Promise<AdminOverviewMetrics> {
  return request<AdminOverviewMetrics>('/admin/overview', { token });
}

export function fetchAdminAnalytics(token: string): Promise<AdminAnalyticsData> {
  return request<AdminAnalyticsData>('/admin/analytics', { token });
}

export function fetchAdminShops(
  token: string,
  params: {
    search?: string;
    status?: ShopStatus;
    category?: string;
    cityId?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PaginatedResponse<AdminShopRecord>> {
  return request<PaginatedResponse<AdminShopRecord>>(
    `/admin/shops${buildQuery(params)}`,
    { token },
  );
}

export function fetchAdminShopDetail(
  token: string,
  shopId: string,
): Promise<AdminShopDetail> {
  return request<AdminShopDetail>(
    `/admin/shops/${encodeURIComponent(shopId)}`,
    { token },
  );
}

export function updateAdminShopStatus(
  token: string,
  shopId: string,
  status: ShopStatus,
): Promise<AdminShopRecord> {
  return request<AdminShopRecord>(
    `/admin/shops/${encodeURIComponent(shopId)}/status`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status }),
    },
  );
}

export function fetchAdminUsers(
  token: string,
  params: {
    search?: string;
    role?: UserRole;
    status?: 'ACTIVE' | 'SUSPENDED';
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PaginatedResponse<AdminUserRecord>> {
  return request<PaginatedResponse<AdminUserRecord>>(
    `/admin/users${buildQuery(params)}`,
    { token },
  );
}

export function fetchAdminUserDetail(
  token: string,
  userId: string,
): Promise<AdminUserDetail> {
  return request<AdminUserDetail>(
    `/admin/users/${encodeURIComponent(userId)}`,
    { token },
  );
}

export function updateAdminUserStatus(
  token: string,
  userId: string,
  isActive: boolean,
): Promise<AdminUserRecord> {
  return request<AdminUserRecord>(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify({ isActive }),
    },
  );
}

export function fetchAdminOrders(
  token: string,
  params: {
    search?: string;
    status?: OrderStatus;
    shopId?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PaginatedResponse<AdminOrderRecord>> {
  return request<PaginatedResponse<AdminOrderRecord>>(
    `/admin/orders${buildQuery(params)}`,
    { token },
  );
}

export function fetchAdminProducts(
  token: string,
  params: {
    search?: string;
    moderationStatus?: ProductModerationStatus;
    shopId?: string;
    category?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PaginatedResponse<AdminProductRecord>> {
  return request<PaginatedResponse<AdminProductRecord>>(
    `/admin/products${buildQuery(params)}`,
    { token },
  );
}

export function moderateAdminProduct(
  token: string,
  productId: string,
  payload: {
    moderationStatus?: ProductModerationStatus;
    isAvailable?: boolean;
  },
): Promise<AdminProductRecord> {
  return request<AdminProductRecord>(
    `/admin/products/${encodeURIComponent(productId)}/moderation`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(payload),
    },
  );
}

export function smartSearchCatalog(
  payload: {
    query: string;
    cityId?: string;
    category?: string;
    openOnly?: boolean;
    lat?: number;
    lng?: number;
    radiusKm?: number;
    allCities?: boolean;
  },
  signal?: AbortSignal,
): Promise<SmartSearchResponse> {
  return request<SmartSearchResponse>('/ai/smart-search', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function fetchAdminPayments(
  token: string,
  params: {
    search?: string;
    paymentMethod?: PaymentMethod;
    paymentStatus?: PaymentStatus;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PaginatedResponse<AdminPaymentRecord>> {
  return request<PaginatedResponse<AdminPaymentRecord>>(
    `/admin/payments${buildQuery(params)}`,
    { token },
  );
}

export function fetchAdminActivityLogs(
  token: string,
  params: { search?: string; page?: number; pageSize?: number } = {},
): Promise<PaginatedResponse<ActivityLogRecord>> {
  return request<PaginatedResponse<ActivityLogRecord>>(
    `/admin/activity${buildQuery(params)}`,
    { token },
  );
}

export function fetchAdminSupportTickets(
  token: string,
  params: {
    search?: string;
    status?: SupportTicketStatus;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<PaginatedResponse<SupportTicketRecord>> {
  return request<PaginatedResponse<SupportTicketRecord>>(
    `/admin/support-tickets${buildQuery(params)}`,
    { token },
  );
}

export function updateAdminSupportTicket(
  token: string,
  ticketId: string,
  payload: { status?: SupportTicketStatus; adminNotes?: string },
): Promise<SupportTicketRecord> {
  return request<SupportTicketRecord>(
    `/admin/support-tickets/${encodeURIComponent(ticketId)}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(payload),
    },
  );
}
