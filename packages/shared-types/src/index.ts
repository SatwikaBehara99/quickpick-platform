export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  MERCHANT = 'MERCHANT',
  ADMIN = 'ADMIN',
}

export enum ShopStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  SUSPENDED = 'SUSPENDED',
  REJECTED = 'REJECTED',
}

export enum ProductModerationStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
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

export enum ScheduleMode {
  READY_BY = 'READY_BY',
  PICKUP_AT = 'PICKUP_AT',
}

export enum ScheduleNegotiationStatus {
  NONE = 'NONE',
  CONFIRMED = 'CONFIRMED',
  ALTERNATIVE_PROPOSED = 'ALTERNATIVE_PROPOSED',
  CUSTOMER_ACCEPTED = 'CUSTOMER_ACCEPTED',
}

export enum PaymentMethod {
  CASH_AT_SHOP = 'CASH_AT_SHOP',
  UPI_DEMO = 'UPI_DEMO',
}

export enum PaymentStatus {
  PAY_AT_SHOP = 'PAY_AT_SHOP',
  DEMO_PENDING = 'DEMO_PENDING',
  DEMO_PAID = 'DEMO_PAID',
  DEMO_FAILED = 'DEMO_FAILED',
  VOIDED = 'VOIDED',
}

export enum OrderItemKind {
  CATALOG = 'CATALOG',
  CUSTOM_TEXT = 'CUSTOM_TEXT',
}

export enum OrderItemApprovalStatus {
  CONFIRMED = 'CONFIRMED',
  PENDING_MERCHANT = 'PENDING_MERCHANT',
  AVAILABLE_QUOTED = 'AVAILABLE_QUOTED',
  UNAVAILABLE = 'UNAVAILABLE',
  CUSTOMER_REMOVED = 'CUSTOMER_REMOVED',
}

export enum SupportTicketStatus {
  OPEN = 'OPEN',
  IN_REVIEW = 'IN_REVIEW',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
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
  phone?: string | null;
  fullName: string;
  addressLine?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  profileNote?: string | null;
  role: UserRole;
  isActive?: boolean;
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
  moderationStatus?: ProductModerationStatus;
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
  productId: string | null;
  productNameSnapshot: string;
  unitPriceMinor: number;
  quantity: number;
  itemKind?: OrderItemKind;
  customText?: string | null;
  requestedQuantityText?: string | null;
  approvalStatus?: OrderItemApprovalStatus;
  merchantNote?: string | null;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string | null;
  shopId: string;
  shopName?: string;
  shopAddress?: string;
  pickupInstructions?: string;
  status: OrderStatus;
  pickupCode: string;
  pickupWindowLabel: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  scheduleMode?: ScheduleMode;
  requestedTime?: string | null;
  confirmedTime?: string | null;
  proposedTime?: string | null;
  proposedWindowLabel?: string | null;
  scheduleStatus?: ScheduleNegotiationStatus;
  scheduleProposalReason?: string | null;
  requiresCustomerConfirmation?: boolean;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentReference?: string | null;
  paymentSimulatedNotice?: string | null;
  totalMinor: number;
  notes: string | null;
  rejectionReason?: string | null;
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

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminOverviewMetrics {
  totalCustomers: number;
  totalMerchants: number;
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  totalShops: number;
  pendingShops: number;
  approvedShops: number;
  suspendedShops: number;
  rejectedShops: number;
  totalProducts: number;
  approvedProducts: number;
  rejectedProducts: number;
  pendingProducts: number;
  disabledProducts: number;
  totalOrders: number;
  todayOrdersCount: number;
  activeOrdersCount: number;
  completedOrdersCount: number;
  cancelledOrRejectedOrdersCount: number;
  platformOrderTotalMinor: number;
  pickedUpOrderTotalMinor: number;
  todayOrderTotalMinor: number;
  paymentModel: 'PAY_AT_PICKUP';
}

export interface AdminShopRecord extends ShopSummary {
  ownerName: string;
  ownerEmail: string;
  ownerIsActive: boolean;
  cityName: string;
  productCount: number;
  orderCount: number;
}

export interface AdminShopDetail extends AdminShopRecord {
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    status: OrderStatus;
    totalMinor: number;
    createdAt: string;
  }>;
}

export interface AdminUserRecord extends UserSummary {
  isActive: boolean;
  shopCount: number;
  orderCount: number;
}

export interface AdminUserDetail extends AdminUserRecord {
  shops: Array<{
    id: string;
    name: string;
    category: string;
    status: ShopStatus;
    isOpen: boolean;
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    shopName: string;
    status: OrderStatus;
    totalMinor: number;
    createdAt: string;
  }>;
}

export interface AdminOrderRecord extends OrderSummary {
  shopStatus?: ShopStatus;
}

export interface AdminProductRecord extends ProductSummary {
  moderationStatus: ProductModerationStatus;
  shopName: string;
  shopStatus: ShopStatus;
  merchantName: string;
  merchantEmail: string;
  createdAt: string;
}

export interface AdminAnalyticsData {
  ordersOverTime: Array<{
    date: string;
    label: string;
    orders: number;
    completedOrders: number;
    orderTotalMinor: number;
  }>;
  statusDistribution: Array<{
    status: OrderStatus;
    count: number;
  }>;
  shopPerformance: Array<{
    shopId: string;
    shopName: string;
    category: string;
    status: ShopStatus;
    totalOrders: number;
    completedOrders: number;
    orderTotalMinor: number;
    pickedUpTotalMinor: number;
  }>;
  topProducts: Array<{
    productId: string;
    productName: string;
    shopName: string;
    unitsOrdered: number;
    grossOrderTotalMinor: number;
  }>;
  totalsNote: string;
}

export type SmartSearchSource = 'gemini' | 'fallback';

export interface SmartSearchIntent {
  rawQuery: string;
  productQuery: string;
  keywords: string[];
  requestedItems?: string[];
  quantity: number | null;
  unit: string | null;
  category: string | null;
  cityId: string | null;
  cityName: string | null;
  locationPreference: string | null;
  radiusKm?: number | null;
  pickupPreference: string | null;
  pickupSlotId: string | null;
  openOnly: boolean;
  confidence: number;
  needsClarification: boolean;
  clarificationPrompt: string | null;
}

export interface SmartSearchShopMatch {
  shop: ShopSummary;
  relevanceScore: number;
  matchedProducts: ProductSummary[];
  matchReasons: string[];
  matchedItemTerms?: string[];
  missingItemTerms?: string[];
}

export interface SmartSearchProductMatch {
  product: ProductSummary;
  shopId: string;
  shopName: string;
  shopNeighborhood: string;
  shopCityId: string;
  shopIsOpen: boolean;
  distanceKm?: number;
  relevanceScore: number;
  matchReason: string;
}

export interface SmartSearchResponse {
  query: string;
  source: SmartSearchSource;
  aiAvailable: boolean;
  notice: string | null;
  model: string | null;
  intent: SmartSearchIntent;
  shops: SmartSearchShopMatch[];
  products: SmartSearchProductMatch[];
  totalMatchedShops: number;
  totalMatchedProducts: number;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
}

export interface ParsedShoppingListItem {
  id: string;
  rawText: string;
  normalizedName: string;
  shopHint?: string | null;
  quantity: number;
  unit: string | null;
  attributes: string | null;
  orderQuantity: number;
}

export interface CatalogSuggestionItem {
  product: ProductSummary;
  shopId: string;
  shopName: string;
  shopNeighborhood: string;
  shopCityId: string;
  shopIsOpen: boolean;
  distanceKm?: number;
}

export interface RequestOtpResponse {
  message: string;
  identifier: string;
  channel: 'EMAIL' | 'PHONE';
  mode: 'DEMO_LOCAL' | 'DISABLED';
  expiresInSeconds: number;
  demoOtp?: string;
}

export interface NotificationSummary {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  orderId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: UserRole | null;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  orderId: string | null;
  orderNumber?: string | null;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPaymentRecord {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  shopId: string;
  shopName: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string | null;
  totalMinor: number;
  isSimulated: boolean;
  simulatedLabel: string;
  orderStatus: OrderStatus;
  createdAt: string;
}
