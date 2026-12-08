export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  MERCHANT = 'MERCHANT',
  ADMIN = 'ADMIN',
}

export enum ShopStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  SUSPENDED = 'SUSPENDED',
}

export enum OrderStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  PREPARING = 'PREPARING',
  READY_FOR_PICKUP = 'READY_FOR_PICKUP',
  PICKED_UP = 'PICKED_UP',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

export interface CitySummary {
  id: string;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  neighborhoods: string[];
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: UserSummary;
}

export interface ProductSummary {
  id: string;
  shopId: string;
  name: string;
  category: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  stockCount: number;
  isAvailable: boolean;
  unitLabel: string;
  badge: string | null;
  imageUrl?: string | null;
}

export interface ShopSummary {
  id: string;
  ownerId: string;
  cityId: string;
  name: string;
  neighborhood: string;
  category: string;
  tagline: string;
  description: string | null;
  address: string;
  latitude: number;
  longitude: number;
  status: ShopStatus;
  isOpen: boolean;
  rating: number;
  reviewCount: number;
  prepMinutesMin: number;
  prepMinutesMax: number;
  openHours: string;
  pickupInstructions: string;
  accentGradient: string;
  createdAt: string;
  distanceKm?: number;
  products?: ProductSummary[];
  availableProductCount?: number;
  startingPriceMinor?: number;
}

export interface OrderItemSummary {
  id: string;
  orderId: string;
  productId: string;
  productNameSnapshot: string;
  unitPriceMinor: number;
  quantity: number;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  shopId: string;
  shopName?: string;
  shopAddress?: string;
  pickupInstructions?: string;
  status: OrderStatus;
  pickupCode: string;
  pickupWindowLabel: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  totalMinor: number;
  notes: string | null;
  createdAt: string;
  items: OrderItemSummary[];
}

export interface MerchantDashboardSummary {
  totalOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  preparingOrders: number;
  readyForPickupOrders: number;
  completedOrders: number;
  cancelledOrRejectedOrders: number;
  todayOrdersCount: number;
  todaySalesMinor: number;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
}
