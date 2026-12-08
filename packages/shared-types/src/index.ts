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

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface ShopSummary {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  address: string;
  latitude: number;
  longitude: number;
  status: ShopStatus;
  isOpen: boolean;
  createdAt: string;
}

export interface ProductSummary {
  id: string;
  shopId: string;
  name: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  stockCount: number;
  isAvailable: boolean;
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
  shopId: string;
  status: OrderStatus;
  pickupCode: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  totalMinor: number;
  createdAt: string;
  items: OrderItemSummary[];
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
}
