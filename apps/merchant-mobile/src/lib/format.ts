import { OrderStatus, ProductModerationStatus, ShopStatus } from '@quickpick/shared-types';
import { normalizePhoneNumber } from '@quickpick/validation';

export function formatPriceMinor(amountMinor: number, currency = 'INR'): string {
  const major = amountMinor / 100;
  if (currency === 'INR') {
    return Number.isInteger(major) ? `₹${major}` : `₹${major.toFixed(2)}`;
  }
  return `${currency} ${major.toFixed(2)}`;
}

export function formatShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'warning' | 'brand' | 'success' | 'danger' | 'neutral' }
> = {
  [OrderStatus.PENDING]: { label: 'Waiting for Acceptance', tone: 'warning' },
  [OrderStatus.CONFIRMED]: { label: 'Accepted', tone: 'brand' },
  [OrderStatus.PREPARING]: { label: 'Preparing', tone: 'brand' },
  [OrderStatus.READY_FOR_PICKUP]: { label: 'Ready for Pickup', tone: 'success' },
  [OrderStatus.PICKED_UP]: { label: 'Picked Up', tone: 'success' },
  [OrderStatus.CANCELLED]: { label: 'Cancelled', tone: 'danger' },
  [OrderStatus.REJECTED]: { label: 'Rejected', tone: 'danger' },
};

export const SHOP_STATUS_META: Record<
  ShopStatus,
  { label: string; tone: 'warning' | 'brand' | 'success' | 'danger' }
> = {
  [ShopStatus.APPROVED]: { label: 'Approved Shop', tone: 'success' },
  [ShopStatus.PENDING_APPROVAL]: { label: 'Pending Admin Approval', tone: 'warning' },
  [ShopStatus.SUSPENDED]: { label: 'Suspended by Admin', tone: 'danger' },
  [ShopStatus.REJECTED]: { label: 'Application Rejected', tone: 'danger' },
};

export const PRODUCT_MODERATION_META: Record<
  ProductModerationStatus,
  { label: string; tone: 'warning' | 'success' | 'danger' }
> = {
  [ProductModerationStatus.APPROVED]: { label: 'Approved', tone: 'success' },
  [ProductModerationStatus.PENDING]: { label: 'Pending Review', tone: 'warning' },
  [ProductModerationStatus.REJECTED]: { label: 'Rejected by Admin', tone: 'danger' },
};

export const MERCHANT_ORDER_FILTERS: Array<{ label: string; value: 'ALL' | OrderStatus }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Pending', value: OrderStatus.PENDING },
  { label: 'Confirmed', value: OrderStatus.CONFIRMED },
  { label: 'Preparing', value: OrderStatus.PREPARING },
  { label: 'Ready', value: OrderStatus.READY_FOR_PICKUP },
  { label: 'Completed', value: OrderStatus.PICKED_UP },
  { label: 'Rejected', value: OrderStatus.REJECTED },
];

export interface ProductEditorInput {
  name: string;
  category: string;
  description: string;
  priceRupees: string;
  stockCount: string;
  unitLabel: string;
  badge: string;
  imageUrl: string;
  isAvailable: boolean;
}

export interface ValidatedProductPayload {
  name: string;
  category: string;
  description?: string;
  priceMinor: number;
  stockCount: number;
  unitLabel?: string;
  badge?: string;
  imageUrl?: string;
  isAvailable: boolean;
}

/**
 * Validates merchant product editor form fields against backend CreateProductDto / UpdateProductDto rules.
 */
export function validateProductEditorInput(
  input: ProductEditorInput,
): { valid: true; payload: ValidatedProductPayload } | { valid: false; error: string } {
  const name = input.name.trim();
  const category = input.category.trim();
  if (name.length < 2) {
    return { valid: false, error: 'Product name must be at least 2 characters.' };
  }
  if (!category) {
    return { valid: false, error: 'Category is required.' };
  }

  const parsedRupees = Number(input.priceRupees.trim());
  if (!Number.isFinite(parsedRupees) || parsedRupees < 1) {
    return { valid: false, error: 'Price must be at least ₹1.' };
  }
  const priceMinor = Math.round(parsedRupees * 100);
  if (priceMinor < 100) {
    return { valid: false, error: 'Price must be at least ₹1 (100 paise).' };
  }

  const stockRaw = Number(input.stockCount.trim());
  if (!Number.isInteger(stockRaw) || stockRaw < 0) {
    return { valid: false, error: 'Stock quantity must be a whole number (0 or higher).' };
  }

  const description = input.description.trim();
  const unitLabel = input.unitLabel.trim();
  const badge = input.badge.trim();
  const imageUrl = input.imageUrl.trim();
  if (imageUrl.length > 500) {
    return { valid: false, error: 'Image URL must be 500 characters or fewer.' };
  }
  if (imageUrl && !/^https?:\/\/.+/i.test(imageUrl)) {
    return { valid: false, error: 'Image URL must start with http:// or https://.' };
  }

  return {
    valid: true,
    payload: {
      name,
      category,
      description: description || undefined,
      priceMinor,
      stockCount: stockRaw,
      unitLabel: unitLabel || undefined,
      badge: badge || undefined,
      imageUrl: imageUrl || undefined,
      isAvailable: input.isAvailable,
    },
  };
}

export const MERCHANT_SIGNUP_CATEGORIES = [
  'Food & Tiffins',
  'Sweets & Snacks',
  'Bakery',
  'Coffee',
  'Grocery',
  'Produce',
  'Pharmacy',
  'Stationery & Daily Needs',
  'Specialty',
] as const;

export interface MerchantSignupInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  shopName: string;
  shopCategory: string;
  cityId: string;
  shopAddress: string;
  neighborhood?: string;
}

export interface ValidatedMerchantSignupPayload {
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

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates merchant owner + storefront registration inputs against backend RegisterMerchantDto rules.
 */
export function validateMerchantSignupInput(
  input: MerchantSignupInput,
): { valid: true; payload: ValidatedMerchantSignupPayload } | { valid: false; error: string } {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const phone = normalizePhoneNumber(input.phone);
  const password = input.password;
  const shopName = input.shopName.trim();
  const shopCategory = input.shopCategory.trim();
  const cityId = input.cityId.trim();
  const shopAddress = input.shopAddress.trim();
  const neighborhood = input.neighborhood?.trim() ?? '';

  if (fullName.length < 2 || fullName.length > 100) {
    return { valid: false, error: 'Owner full name must be between 2 and 100 characters.' };
  }
  if (!phone) {
    return {
      valid: false,
      error: 'Enter a valid 10-digit Indian mobile number or E.164 phone number.',
    };
  }
  if (!SIMPLE_EMAIL_REGEX.test(email)) {
    return { valid: false, error: 'Enter a valid business email address.' };
  }
  if (password.length < 6 || password.length > 72) {
    return { valid: false, error: 'Password must be between 6 and 72 characters.' };
  }
  if (password !== input.confirmPassword) {
    return { valid: false, error: 'Passwords do not match.' };
  }
  if (shopName.length < 2 || shopName.length > 120) {
    return { valid: false, error: 'Shop name must be between 2 and 120 characters.' };
  }
  if (shopCategory.length < 2 || shopCategory.length > 60) {
    return { valid: false, error: 'Select a valid shop category.' };
  }
  if (cityId.length < 2) {
    return { valid: false, error: 'Select the city where your shop operates.' };
  }
  if (shopAddress.length < 5 || shopAddress.length > 240) {
    return { valid: false, error: 'Shop address must be at least 5 characters.' };
  }

  return {
    valid: true,
    payload: {
      fullName,
      phone,
      email,
      password,
      shopName,
      shopCategory,
      cityId,
      shopAddress,
      ...(neighborhood ? { neighborhood } : {}),
    },
  };
}
